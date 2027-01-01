/**
 * Host-side integration test for the v0.2.0 status channel.
 *
 * Unlike test-status-rpc.mjs (which drives the handler in isolation), this
 * boots the REAL plugin `apply()` against a fake Cordis-like context that
 * records what the plugin registers, then exercises the registered channel
 * handler end-to-end: interception of `llm/stream` → counters → snapshot.
 *
 * It proves the wiring between lib/index.js and lib/status-rpc.js — the part a
 * unit test of either half cannot see: that the same numbers the interceptor
 * increments are the numbers the channel serves.
 *
 * Run: node test-host-integration.mjs
 */
import { apply, name, SETTINGS_NS } from "./lib/index.js";
import { Config } from "./lib/types/config.js";
import { CHANNEL } from "./lib/status-rpc.js";

let passed = 0;
let failed = 0;
function check(label, cond, detail) {
  if (cond) { passed += 1; console.log(`  \u2713 ${label}`); }
  else { failed += 1; console.log(`  \u2717 ${label}${detail === undefined ? "" : ` — ${detail}`}`); }
}
function eq(label, actual, expected) {
  check(label, actual === expected, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

/* ── a Cordis-shaped context that records registrations ─────────────── */
function makeContext({ withSettings = true, withConnection = true, config, configEditor = null, sessions, sessionTitle } = {}) {
  const waterfallListeners = [];
  const effects = [];
  const channels = new Map();
  const services = new Map();
  const logs = [];

  const rawConfig = config ?? {
    enabled: true,
    strategy: "token-bucket",
    onThrottled: "queue",
    maxQueueWaitMs: 5000,
    defaults: { maxConcurrent: 5, maxRpm: 60, burstSize: 10, refillRate: 1 },
    models: {},
  };

  // Build the parsed Config exactly as Cordis does: schema validation turns
  // every `.volatile()` field into a live reference exposing `.get()`.
  const validated = Config["~standard"].validate(rawConfig);
  if (validated.issues) throw new Error(`bad test config: ${JSON.stringify(validated.issues)}`);
  const cfgRefs = validated.value;

  const ctx = {
    logger: () => ({
      info: (...a) => logs.push(["info", a]),
      warn: (...a) => logs.push(["warn", a]),
    }),
    // Real Cordis exposes injected services as properties on the scoped context
    // (`scopedCtx.settings`, `scopedCtx.get("connection")`). The plugin uses
    // both forms, so the mock must offer both.
    // DSH 0.1.7's settings seam: presentation policy only (the plugin's own
    // Config is the configuration source). The plugin names its own fiber.
    fiber: {},
    settings: withSettings ? { configure: () => () => {} } : undefined,
    sessions,
    sessionTitle,
    // The plugin calls ctx.inject(deps, cb): run cb when every dep is present.
    inject: (deps, cb) => {
      const available = deps.every((d) =>
        (d === "settings" && withSettings)
        || (d === "connection" && withConnection)
        || d === "webServer"
        || (d === "configEditor" && configEditor !== null));
      if (!available) return;
      services.set("__injected", true);
      cb(ctx);
    },
    get: (service) => {
      if (service === "settings") return withSettings ? ctx.settings : undefined;
      if (service === "configEditor") return configEditor ?? undefined;
      if (service === "connection") {
        if (!withConnection) return undefined;
        return { rpc: { handle: (channel, handler) => {
          if (channels.has(channel)) throw new Error(`channel already registered: ${channel}`);
          channels.set(channel, handler);
          return () => channels.delete(channel); // the fiber disposer
        } } };
      }
      if (service === "webServer") return { register: () => () => {} };
      return undefined;
    },
    on: (event, listener) => {
      if (event !== "llm/stream") throw new Error(`unexpected event: ${event}`);
      waterfallListeners.push(listener);
      return () => {
        const i = waterfallListeners.indexOf(listener);
        if (i >= 0) waterfallListeners.splice(i, 1);
      };
    },
    effect: (fn, label) => {
      const disposer = fn();
      effects.push({ label, disposer });
      return () => {};
    },
  };

  return {
    ctx, cfgRefs, channels, waterfallListeners, effects, logs,
    /** Run every registered effect disposer (mirrors host shutdown). */
    dispose: () => {
      for (const { disposer } of effects) {
        if (typeof disposer === "function") { try { disposer(); } catch { /* ignore */ } }
      }
      effects.length = 0;
    },
    /** Drive the interceptor: `next` yields the given chunks. */
    run: async (options, chunks = [{ type: "text", text: "hi" }], signalOverride) => {
      const listener = waterfallListeners[0];
      const signal = signalOverride ?? options.signal;
      const next = async function* () { for (const c of chunks) yield c; };
      const out = [];
      for await (const chunk of listener({ ...options, signal }, next)) out.push(chunk);
      return out;
    },
  };
}

/**
 * Track every context so the process can shut them all down at the end —
 * the strategies hold refill intervals, and a leaked timer would keep Node
 * alive forever after the assertions have finished.
 */
const liveContexts = [];
function boot(options) {
  const h = makeContext(options);
  apply(h.ctx, h.cfgRefs);
  liveContexts.push(h);
  return h;
}

/* ══ 1. registration ═════════════════════════════════════════════════ */
console.log("\n[1] plugin registration");
eq("plugin name unchanged", name, "speed-limit-general-settings");
eq("settings namespace unchanged", SETTINGS_NS, "speed-limit-general-settings");
eq("channel constant", CHANNEL, "/speed-limit-general-settings");

const h = boot();
check("llm/stream interceptor registered", h.waterfallListeners.length === 1);
check("status channel registered", h.channels.has(CHANNEL), [...h.channels.keys()].join(","));
check("channel handler is callable", typeof h.channels.get(CHANNEL) === "function");
check("an effect was registered (fiber-owned cleanup)",
  h.effects.some((e) => e.label.includes("status rpc channel")), JSON.stringify(h.effects.map((e) => e.label)));
check("teardown effect registered", h.effects.some((e) => e.label.includes("dispose llm/stream")));

const handler = h.channels.get(CHANNEL);

/* ══ 2. snapshot before any traffic ══════════════════════════════════ */
console.log("\n[2] snapshot — idle");
{
  const r = await handler("snapshot", {});
  eq("snapshot ok", r.ok, true);
  eq("requests start at 0", r.value.totals.requests, 0);
  eq("granted starts at 0", r.value.totals.granted, 0);
  eq("events start empty", r.value.events.length, 0);
  eq("rev starts at 0", r.value.rev, 0);
  eq("enabled reflects config", r.value.enabled, true);
  eq("strategy reflected", r.value.strategy, "token-bucket");
  eq("onThrottled reflected", r.value.onThrottled, "queue");
  eq("no models observed yet", Object.keys(r.value.models).length, 0);
}

/* ══ 3. a passing call is counted and observable ═════════════════════ */
console.log("\n[3] instrumentation — passing call");
{
  const out = await h.run({ provider: "deepseek", model: "deepseek-chat" });
  check("interceptor forwarded the stream", out.length === 1 && out[0].text === "hi");

  const r = await handler("snapshot", {});
  eq("requests counted", r.value.totals.requests, 1);
  eq("granted counted", r.value.totals.granted, 1);
  eq("no rejections", r.value.totals.rejected, 0);
  check("model row present", "deepseek/deepseek-chat" in r.value.models);
  const m = r.value.models["deepseek/deepseek-chat"];
  eq("model strategy reported", m.strategy, "token-bucket");
  eq("token consumed (9 of 10 left)", m.tokens, 9);
  eq("burst size reported", m.burstSize, 10);
  eq("slot released after the call", m.concurrent, 0);
  eq("maxConcurrent reported", m.maxConcurrent, 5);
  check("granted event recorded", r.value.events.some((e) => e.event === "granted" && e.model === "deepseek/deepseek-chat"));
  check("completed event recorded", r.value.events.some((e) => e.event === "completed"));
  check("rev advanced", r.value.rev > 0, String(r.value.rev));
  check("every event carries ts", r.value.events.every((e) => typeof e.ts === "number"));
}

/* ══ 4. reject mode counts rejections ════════════════════════════════ */
console.log("\n[4] instrumentation — reject mode");
{
  const r = boot({ config: {
    enabled: true, strategy: "token-bucket", onThrottled: "reject", maxQueueWaitMs: 1000,
    defaults: { maxConcurrent: 1, maxRpm: 60, burstSize: 1, refillRate: 0.1 },
    models: {},
  } });
  const rh = r.channels.get(CHANNEL);

  // First call consumes the single token and (in reject mode) the single slot.
  const first = await r.run({ provider: "p", model: "m" });
  check("first call passes", !first.some((c) => c.reason?.failure?.code === "RATE_LIMIT"));

  // Second call has no token left → rejected immediately.
  const second = await r.run({ provider: "p", model: "m" });
  const rejected = second.find((c) => c.reason?.failure?.code === "RATE_LIMIT");
  check("second call rejected with RATE_LIMIT", rejected !== undefined, JSON.stringify(second));
  eq("reject terminal kind is error", rejected?.reason?.kind, "error");

  const snap = await rh("snapshot", {});
  eq("requests counted", snap.value.totals.requests, 2);
  eq("granted counted", snap.value.totals.granted, 1);
  eq("rejected counted", snap.value.totals.rejected, 1);
  check("rejected event recorded", snap.value.events.some((e) => e.event === "rejected"));
}

/* ══ 5. abort while queued counts as aborted ═════════════════════════ */
console.log("\n[5] instrumentation — abort while queued");
{
  const a = boot({ config: {
    enabled: true, strategy: "token-bucket", onThrottled: "queue", maxQueueWaitMs: 30_000,
    defaults: { maxConcurrent: 1, maxRpm: 60, burstSize: 1, refillRate: 0.1 },
    models: {},
  } });
  const ah = a.channels.get(CHANNEL);

  // Occupy the only concurrent slot with a call that never finishes.
  const slowSignal = new AbortController();
  const slow = a.run({ provider: "p", model: "m", signal: slowSignal.signal }, [{ type: "text", text: "x" }]);

  // Park a second call behind it, then abort it while it waits.
  const abort = new AbortController();
  const parked = a.run({ provider: "p", model: "m" }, [{ type: "text", text: "y" }], abort.signal);
  await new Promise((res) => setTimeout(res, 30));
  abort.abort();

  const parkedOut = await parked;
  const abortedChunk = parkedOut.find((c) => c.reason?.kind === "aborted");
  check("queued call finished aborted", abortedChunk !== undefined, JSON.stringify(parkedOut));

  await slow; // let the first call finish so the snapshot is stable
  const snap = await ah("snapshot", {});
  check("aborted counted", snap.value.totals.aborted >= 1, JSON.stringify(snap.value.totals));
  check("aborted event recorded", snap.value.events.some((e) => e.event === "aborted"));
}

/* ══ 6. disabled config bypasses instrumentation ═════════════════════ */
console.log("\n[6] disabled bypass");
{
  const d = boot({ config: {
    enabled: false, strategy: "token-bucket", onThrottled: "queue", maxQueueWaitMs: 1000,
    defaults: { maxConcurrent: 5, maxRpm: 60, burstSize: 10, refillRate: 1 }, models: {},
  } });
  const dh = d.channels.get(CHANNEL);
  await d.run({ provider: "p", model: "m" });
  const snap = await dh("snapshot", {});
  eq("no requests counted while disabled", snap.value.totals.requests, 0);
  eq("enabled=false surfaced to the panel", snap.value.enabled, false);
  eq("no models registered while disabled", Object.keys(snap.value.models).length, 0);
}

/* ══ 7. per-model opt-out bypasses instrumentation ═══════════════════ */
console.log("\n[7] per-model opt-out");
{
  const o = boot({ config: {
    enabled: true, strategy: "token-bucket", onThrottled: "queue", maxQueueWaitMs: 1000,
    defaults: { maxConcurrent: 5, maxRpm: 60, burstSize: 10, refillRate: 1 },
    models: { "skipper/model": { enabled: false } },
  } });
  const oh = o.channels.get(CHANNEL);
  await o.run({ provider: "skipper", model: "model" });
  const snap = await oh("snapshot", {});
  eq("opted-out model not counted", snap.value.totals.requests, 0);
  eq("opted-out model not in the snapshot", Object.keys(snap.value.models).length, 0);
}

/* ══ 8. reset over the channel ═══════════════════════════════════════ */
console.log("\n[8] reset");
{
  const r = boot();
  const rh = r.channels.get(CHANNEL);

  await r.run({ provider: "p", model: "m" });
  await r.run({ provider: "p", model: "m" });
  const before = await rh("snapshot", {});
  eq("two requests before reset", before.value.totals.requests, 2);

  const resetResult = await rh("reset", {});
  eq("reset ok", resetResult.ok, true);
  const after = await rh("snapshot", {});
  eq("requests zeroed", after.value.totals.requests, 0);
  eq("granted zeroed", after.value.totals.granted, 0);
  eq("events cleared", after.value.events.length, 0);
  check("rev still advanced (client highlight cursor keeps moving)",
    after.value.rev > before.value.rev, `${before.value.rev} -> ${after.value.rev}`);
  // A limiter that was already created stays in the map, so its live status is
  // still reported after a reset — only the counters are statistics.
  check("limiter state survives a reset", "p/m" in after.value.models);
}

/* ══ 9. unknown endpoint over the real channel ═══════════════════════ */
console.log("\n[9] unknown endpoint");
{
  const r = boot();
  const rh = r.channels.get(CHANNEL);
  const res = await rh("does-not-exist", {});
  eq("unknown endpoint ok=false", res.ok, false);
  eq("unknown endpoint code", res.error.code, "speed-limit-general-settings/unknown-endpoint");
}

/* ══ 10. absent services degrade silently ════════════════════════════ */
console.log("\n[10] absent services");
{
  const noConn = makeContext({ withConnection: false });
  let threw = false;
  try { apply(noConn.ctx, noConn.cfgRefs); } catch { threw = true; }
  liveContexts.push(noConn);
  check("apply() survives a host without connection", !threw);
  eq("no channel registered", noConn.channels.size, 0);
  eq("interceptor still registered (rate limiting works)", noConn.waterfallListeners.length, 1);
  await noConn.run({ provider: "p", model: "m" });
  check("rate limiting still functions without a channel", noConn.waterfallListeners.length === 1);

  const noSettings = makeContext({ withSettings: false });
  threw = false;
  try { apply(noSettings.ctx, noSettings.cfgRefs); } catch { threw = true; }
  liveContexts.push(noSettings);
  check("apply() survives a host without settings", !threw);
  check("channel still registered without settings", noSettings.channels.has(CHANNEL));

  const neither = makeContext({ withSettings: false, withConnection: false });
  threw = false;
  try { apply(neither.ctx, neither.cfgRefs); } catch { threw = true; }
  liveContexts.push(neither);
  check("apply() survives a host with neither service", !threw);
  eq("nothing registered when neither service exists", neither.channels.size, 0);
  eq("interceptor still registered", neither.waterfallListeners.length, 1);
}

/* ══ 11. snapshot is JSON-safe with real strategy output ═════════════ */
console.log("\n[11] JSON safety with real strategies");
{
  for (const strategy of ["token-bucket", "sliding-window"]) {
    const r = boot({ config: {
      enabled: true, strategy, onThrottled: "queue", maxQueueWaitMs: 1000,
      defaults: { maxConcurrent: 5, maxRpm: 60, burstSize: 10, refillRate: 1 }, models: {},
    } });
    const rh = r.channels.get(CHANNEL);
    await r.run({ provider: "prov", model: `m-${strategy}` });
    const snap = await rh("snapshot", {});
    let roundTrip;
    try { roundTrip = JSON.parse(JSON.stringify(snap)); check(`${strategy}: snapshot round-trips`, true); }
    catch (err) { check(`${strategy}: snapshot round-trips`, false, err.message); continue; }
    const bad = (function scan(v) {
      if (typeof v === "function" || v === undefined) return true;
      if (v !== null && typeof v === "object") return Object.values(v).some(scan);
      return false;
    })(roundTrip);
    check(`${strategy}: no functions/undefined in the payload`, !bad);
    const m = roundTrip.value.models[`prov/m-${strategy}`];
    check(`${strategy}: strategy field correct`, m?.strategy === strategy, JSON.stringify(m));
    check(`${strategy}: concurrency fields present`,
      typeof m?.concurrent === "number" && typeof m?.maxConcurrent === "number");
    check(`${strategy}: queued field present`, typeof m?.queued === "number");
  }
}

/* ══ 12. many models stay bounded ════════════════════════════════════ */
console.log("\n[12] bounded payload");
{
  const r = boot();
  const rh = r.channels.get(CHANNEL);
  for (let i = 0; i < 20; i += 1) await r.run({ provider: "p", model: `m${i}` });
  const snap = await rh("snapshot", {});
  eq("all 20 models reported", Object.keys(snap.value.models).length, 20);
  check("events capped at configured logRetention (32) despite 40 events", snap.value.events.length === 32, String(snap.value.events.length));
  eq("snapshot reports logRetention", snap.value.logRetention, 32);
  const bytes = Buffer.byteLength(JSON.stringify(snap));
  check("snapshot stays bounded (< 16 KB)", bytes < 16384, `${bytes} bytes`);

  // Custom retention: shrink to 3, then disable completely with 0.
  const WRITE = Symbol.for("cosmokit.volatile.write");
  r.cfgRefs.logRetention[WRITE](3);
  const snap3 = await rh("snapshot", {});
  eq("custom logRetention=3 applied", snap3.value.events.length, 3);
  await r.run({ provider: "p", model: "m0" });
  const snap3b = await rh("snapshot", {});
  eq("custom logRetention=3 stays capped", snap3b.value.events.length, 3);
  r.cfgRefs.logRetention[WRITE](0);
  const snap0 = await rh("snapshot", {});
  eq("logRetention=0 clears events", snap0.value.events.length, 0);
  await r.run({ provider: "p", model: "m0" });
  const snap0b = await rh("snapshot", {});
  eq("logRetention=0 records no events", snap0b.value.events.length, 0);
}

/* ══ 13. volatile references are read in place (no remount) ══════════ */
console.log("\n[13] volatile in-place update");
{
  const h = boot();
  const rh = h.channels.get(CHANNEL);

  // Flip the global switch through the SAME reference object the plugin
  // already holds — exactly what the loader's `_commitVolatile()` does
  // (`cordis-plugin-loader/lib/index.js:393`) when a settings write lands
  // and only volatile values changed: the reference is mutated in place and
  // the plugin is never remounted.
  const WRITE = Symbol.for("cosmokit.volatile.write");
  const next = Config["~standard"].validate({
    enabled: false, strategy: "token-bucket", onThrottled: "queue",
    maxQueueWaitMs: 5000,
    defaults: { maxConcurrent: 5, maxRpm: 60, burstSize: 10, refillRate: 1 },
    models: {},
  }).value;
  h.cfgRefs.enabled[WRITE](next.enabled.get());

  const snap = await rh("snapshot", {});
  eq("in-place reference update reaches the snapshot", snap.value.enabled, false);

  await h.run({ provider: "p", model: "m" });
  const after = await rh("snapshot", {});
  eq("disabled after the in-place update → no traffic counted", after.value.totals.requests, 0);
  eq("interceptor still registered (no remount happened)", h.waterfallListeners.length, 1);
}

/* ══ 14. allow-list mode: unlisted models pass through ═══════════════ */
console.log("\n[14] onlyListed allow-list mode");
{
  const w = boot({ config: {
    enabled: true, onlyListed: true, strategy: "token-bucket", onThrottled: "reject",
    maxQueueWaitMs: 1000,
    defaults: { maxConcurrent: 1, maxRpm: 60, burstSize: 1, refillRate: 0.1 },
    models: { "workbuddy/hy4.1-flash": { maxConcurrent: 1, maxRpm: 24, burstSize: 1 } },
  } });
  const wh = w.channels.get(CHANNEL);

  // A model not listed in `models` bypasses the limiter entirely — even with
  // reject mode and an empty bucket it is never rejected and never counted.
  const other1 = await w.run({ provider: "workbuddy", model: "other-model" });
  const other2 = await w.run({ provider: "workbuddy", model: "other-model" });
  check("unlisted model 1 passes", !other1.some((c) => c.reason?.failure?.code === "RATE_LIMIT"));
  check("unlisted model 2 passes (not limited)", !other2.some((c) => c.reason?.failure?.code === "RATE_LIMIT"));

  const listed1 = await w.run({ provider: "workbuddy", model: "hy4.1-flash" });
  check("listed model 1 passes", !listed1.some((c) => c.reason?.failure?.code === "RATE_LIMIT"));
  const listed2 = await w.run({ provider: "workbuddy", model: "hy4.1-flash" });
  check("listed model 2 is limited (rejected)", listed2.some((c) => c.reason?.failure?.code === "RATE_LIMIT"));

  const snap = await wh("snapshot", {});
  eq("onlyListed reflected in snapshot", snap.value.onlyListed, true);
  eq("only listed model calls counted", snap.value.totals.requests, 2);
  eq("one listed call rejected", snap.value.totals.rejected, 1);
  check("unlisted model has no limiter instance", !("workbuddy/other-model" in snap.value.models));
  check("listed model has a limiter instance", "workbuddy/hy4.1-flash" in snap.value.models);
}

/* ══ 15. unconfigured models: blacklist executes general rule only on selected ══ */
console.log("\n[15] listMode=blacklist — only selected unconfigured models obey general rule");
{
  const w = boot({ config: {
    enabled: true, onlyListed: false, listMode: "blacklist", listModels: ["p/selected", "p/ded"],
    sidebarPanel: false,
    strategy: "token-bucket", onThrottled: "reject", maxQueueWaitMs: 1000,
    defaults: { maxConcurrent: 1, maxRpm: 60, burstSize: 1, refillRate: 0.1 },
    models: { "p/ded": { maxConcurrent: 1, maxRpm: 1, burstSize: 1 } },
  } });
  const wh = w.channels.get(CHANNEL);
  const rejected = (out) => out.some((c) => c.reason?.failure?.code === "RATE_LIMIT");

  const sel1 = await w.run({ provider: "p", model: "selected" });
  const sel2 = await w.run({ provider: "p", model: "selected" });
  check("blacklisted(selected) model 1 passes", !rejected(sel1));
  check("blacklisted(selected) model 2 hits general rule (rejected)", rejected(sel2));

  const other1 = await w.run({ provider: "p", model: "other" });
  const other2 = await w.run({ provider: "p", model: "other" });
  check("unselected unconfigured model passes", !rejected(other1) && !rejected(other2));

  const ded1 = await w.run({ provider: "p", model: "ded" });
  const ded2 = await w.run({ provider: "p", model: "ded" });
  check("dedicated override model 1 passes", !rejected(ded1));
  check("dedicated override model 2 uses its own rule (rejected), unaffected by list", rejected(ded2));

  const snap = await wh("snapshot", {});
  eq("snapshot exposes listMode", snap.value.listMode, "blacklist");
  eq("snapshot exposes listModels", JSON.stringify(snap.value.listModels), JSON.stringify(["p/selected", "p/ded"]));
  eq("snapshot exposes sidebarPanel", snap.value.sidebarPanel, false);
  check("unselected model has no limiter instance", !("p/other" in snap.value.models));
  check("selected unconfigured model has a limiter instance", "p/selected" in snap.value.models);
}

/* ══ 16. unconfigured models: whitelist exempts only selected ═══════════ */
console.log("\n[16] listMode=whitelist — only selected unconfigured models skip general rule");
{
  const w = boot({ config: {
    enabled: true, listMode: "whitelist", listModels: ["p/exempt", "p/ded"],
    strategy: "token-bucket", onThrottled: "reject", maxQueueWaitMs: 1000,
    defaults: { maxConcurrent: 1, maxRpm: 60, burstSize: 1, refillRate: 0.1 },
    models: { "p/ded": { maxConcurrent: 1, maxRpm: 1, burstSize: 1 } },
  } });
  const wh = w.channels.get(CHANNEL);
  const rejected = (out) => out.some((c) => c.reason?.failure?.code === "RATE_LIMIT");

  const ex1 = await w.run({ provider: "p", model: "exempt" });
  const ex2 = await w.run({ provider: "p", model: "exempt" });
  check("whitelisted unconfigured model 1 passes", !rejected(ex1));
  check("whitelisted unconfigured model 2 passes too (exempt)", !rejected(ex2));

  const other1 = await w.run({ provider: "p", model: "other" });
  const other2 = await w.run({ provider: "p", model: "other" });
  check("unselected unconfigured model 1 passes", !rejected(other1));
  check("unselected unconfigured model 2 hits general rule (rejected)", rejected(other2));

  const ded1 = await w.run({ provider: "p", model: "ded" });
  const ded2 = await w.run({ provider: "p", model: "ded" });
  check("dedicated override model 1 passes", !rejected(ded1));
  check("dedicated override model 2 still limited by its own rule despite whitelist", rejected(ded2));

  const snap = await wh("snapshot", {});
  check("whitelisted unconfigured model has no limiter instance", !("p/exempt" in snap.value.models));
  check("unselected model has a limiter instance", "p/other" in snap.value.models);
  check("dedicated override model has a limiter instance", "p/ded" in snap.value.models);
}

/* ══ 17. cross-plugin retry-guard settings through configEditor ══════ */
console.log("\n[17] retry-guard settings wiring");
{
  const noEditor = makeContext({ withSettings: false, configEditor: null });
  apply(noEditor.ctx, noEditor.cfgRefs);
  liveContexts.push(noEditor);
  const noEditorRpc = noEditor.channels.get(CHANNEL);
  const unavailable = await noEditorRpc("retry-guard", {});
  check("no configEditor -> read returns unavailable view", unavailable.ok === true && unavailable.value?.available === false, JSON.stringify(unavailable));
  eq("no configEditor -> reason editor-unavailable", unavailable.value?.reason, "editor-unavailable");
  const unavailableSave = await noEditorRpc("retry-guard-save", { config: {}, base: {} });
  eq("no configEditor -> save returns unavailable error", unavailableSave.error?.code, "retry-guard-unavailable");
}
{
  const retryEntry = {
    options: {
      id: "llm-retry-guard",
      name: "@dongasai/dsh-llm-retry-guard",
      config: { maxRetries: 5, salvage: true, retryCodes: ["STREAM_CLOSED"] },
    },
    fiber: { state: 2 },
  };
  const editCalls = [];
  const configEditor = {
    entries: () => [retryEntry],
    editRow: async (entry, change) => {
      editCalls.push(entry);
      const current = structuredClone(entry.options.config ?? {});
      const next = change(current, {});
      entry.options.config = next;
    },
  };
  const wired = makeContext({ withSettings: false, configEditor });
  apply(wired.ctx, wired.cfgRefs);
  liveContexts.push(wired);
  const rpc = wired.channels.get(CHANNEL);

  const read = await rpc("retry-guard", {});
  check("retry-guard read succeeds", read.ok === true, JSON.stringify(read));
  eq("read view is available", read.value?.available, true);
  eq("read view reports plugin package", read.value?.plugin?.packageName, "@dongasai/dsh-llm-retry-guard");
  eq("read view shows plugin active", read.value?.plugin?.active, true);
  eq("read view fills default initialDelayMs", read.value?.config?.initialDelayMs, 3000);
  eq("read view includes raw maxRetries", read.value?.raw?.maxRetries, 5);
  const base = read.value.raw;

  const saved = await rpc("retry-guard-save", {
    config: {
      salvage: false, maxRetries: 7, initialDelayMs: 1000, maxDelayMs: 30000, jitterRatio: 0.1,
      retryCodes: ["STREAM_CLOSED", "STREAM_CLOSED", "NEW_CODE"], maxRetriesByCode: { MALFORMED_RESPONSE: 3 },
      extraPatterns: ["gateway busy"], mountFile: "", decisionFile: "",
    },
    base,
  });
  check("retry-guard save succeeds through host wiring", saved.ok === true, JSON.stringify(saved));
  eq("editRow called exactly once", editCalls.length, 1);
  eq("editRow targeted retry-guard entry", editCalls[0], retryEntry);
  eq("saved entry maxRetries", retryEntry.options.config.maxRetries, 7);
  eq("saved entry salvage", retryEntry.options.config.salvage, false);
  check("saved entry retryCodes normalized", JSON.stringify(retryEntry.options.config.retryCodes) === JSON.stringify(["STREAM_CLOSED", "NEW_CODE"]));
  eq("saved entry converts empty mountFile to false", retryEntry.options.config.mountFile, false);
  eq("saved response reflects new config", saved.value?.config?.maxRetries, 7);

  const stale = await rpc("retry-guard-save", {
    config: { ...read.value.config, maxRetries: 9 },
    base,
  });
  check("stale baseline rejected with conflict", stale.ok === false && stale.error?.code === "retry-guard-conflict", JSON.stringify(stale));
  eq("conflict leaves saved config untouched", retryEntry.options.config.maxRetries, 7);
}

/* ══ 18. billing variants are independent models: exact config only, own counters ══ */
console.log("\n[18] billing-variant rules are exact per provider/model");
{
  const w = boot({ config: {
    enabled: true, onlyListed: true, listMode: "off",
    strategy: "token-bucket", onThrottled: "reject", maxQueueWaitMs: 1000,
    defaults: { maxConcurrent: 1, maxRpm: 60, burstSize: 10, refillRate: 1 },
    models: {
      "workbuddy/hy4.1-flash": { maxConcurrent: 1, maxRpm: 24, burstSize: 1, refillRate: 0.1 },
      "workbuddy-global/hy4.1-flash-paid": { maxConcurrent: 1, maxRpm: 24, burstSize: 1, refillRate: 0.1 },
    },
  } });
  const wh = w.channels.get(CHANNEL);
  const rejected = (out) => out.some((c) => c.reason?.failure?.code === "RATE_LIMIT");

  const base1 = await w.run({ provider: "workbuddy", model: "hy4.1-flash" });
  const base2 = await w.run({ provider: "workbuddy", model: "hy4.1-flash" });
  check("configured x0.00 base first call passes", !rejected(base1));
  check("configured x0.00 base second call hits its own dedicated rule", rejected(base2));

  const paid1 = await w.run({ provider: "workbuddy", model: "hy4.1-flash-paid" });
  const paid2 = await w.run({ provider: "workbuddy", model: "hy4.1-flash-paid" });
  check("unconfigured domestic paid variant stays unlimited under onlyListed", !rejected(paid1) && !rejected(paid2));

  const free1 = await w.run({ provider: "workbuddy", model: "hy4.1-flash-free" });
  const free2 = await w.run({ provider: "workbuddy", model: "hy4.1-flash-free" });
  check("unconfigured -free id does not inherit anything either", !rejected(free1) && !rejected(free2));

  const globalBase1 = await w.run({ provider: "workbuddy-global", model: "hy4.1-flash" });
  const globalBase2 = await w.run({ provider: "workbuddy-global", model: "hy4.1-flash" });
  check("unconfigured global x0.00 base stays unlimited", !rejected(globalBase1) && !rejected(globalBase2));

  const globalPaid1 = await w.run({ provider: "workbuddy-global", model: "hy4.1-flash-paid" });
  const globalPaid2 = await w.run({ provider: "workbuddy-global", model: "hy4.1-flash-paid" });
  check("configured global x0.03 paid variant first call passes", !rejected(globalPaid1));
  check("configured global x0.03 paid variant second call limited independently", rejected(globalPaid2));

  const snap = await wh("snapshot", {});
  check("only exactly configured models have limiter instances",
    "workbuddy/hy4.1-flash" in snap.value.models && "workbuddy-global/hy4.1-flash-paid" in snap.value.models
    && !("workbuddy/hy4.1-flash-paid" in snap.value.models) && !("workbuddy/hy4.1-flash-free" in snap.value.models)
    && !("workbuddy-global/hy4.1-flash" in snap.value.models));
  check("configured base and global paid use separate limiter instances",
    snap.value.models["workbuddy/hy4.1-flash"] !== snap.value.models["workbuddy-global/hy4.1-flash-paid"]);
  eq("configured global paid burstSize", snap.value.models["workbuddy-global/hy4.1-flash-paid"].burstSize, 1);
  eq("configured global paid refillRate", snap.value.models["workbuddy-global/hy4.1-flash-paid"].refillRate, 0.1);
  eq("base bucket exhausted", snap.value.models["workbuddy/hy4.1-flash"].tokens, 0);
  eq("global paid bucket exhausted independently", snap.value.models["workbuddy-global/hy4.1-flash-paid"].tokens, 0);
}
{
  const w = boot({ config: {
    enabled: true, listMode: "blacklist", listModels: ["p/m-paid", "p/other"],
    strategy: "token-bucket", onThrottled: "reject", maxQueueWaitMs: 1000,
    defaults: { maxConcurrent: 1, maxRpm: 60, burstSize: 1, refillRate: 0.1 },
    models: {
      "p/m": { maxConcurrent: 1, maxRpm: 30, burstSize: 1, refillRate: 0.1 },
      "p/m-paid": { maxConcurrent: 1, maxRpm: 120, burstSize: 2, refillRate: 1 },
      "p/m-free": { enabled: false },
    },
  } });
  const wh = w.channels.get(CHANNEL);
  const rejected = (out) => out.some((c) => c.reason?.failure?.code === "RATE_LIMIT");

  const paid1 = await w.run({ provider: "p", model: "m-paid" });
  const paid2 = await w.run({ provider: "p", model: "m-paid" });
  const paid3 = await w.run({ provider: "p", model: "m-paid" });
  check("exact variant entry: burst 2 lets first two pass", !rejected(paid1) && !rejected(paid2));
  check("exact variant entry: third call limited by its own burst 2", rejected(paid3));

  const free1 = await w.run({ provider: "p", model: "m-free" });
  const free2 = await w.run({ provider: "p", model: "m-free" });
  check("variant with its own enabled:false is unlimited", !rejected(free1) && !rejected(free2));

  const base1 = await w.run({ provider: "p", model: "m" });
  const base2 = await w.run({ provider: "p", model: "m" });
  check("base exact rule still applies independently with burst 1", !rejected(base1) && rejected(base2));

  const unlisted1 = await w.run({ provider: "p", model: "m-other" });
  const unlisted2 = await w.run({ provider: "p", model: "m-other" });
  check("blacklisted-by-base-name suffix is not guessed", !rejected(unlisted1) && !rejected(unlisted2));

  const snap = await wh("snapshot", {});
  eq("exact variant uses its own refillRate", snap.value.models["p/m-paid"].refillRate, 1);
  eq("exact variant uses its own burstSize", snap.value.models["p/m-paid"].burstSize, 2);
  eq("base bucket exhausted", snap.value.models["p/m"].tokens, 0);
  eq("variant bucket exhausted independently", snap.value.models["p/m-paid"].tokens, 0);
  check("disabled variant has no limiter instance", !("p/m-free" in snap.value.models));
}

/* ── shutdown: run every effect disposer so no strategy timer keeps Node alive ── */
console.log("\n[15] unlimited-with-dedicated, dedicated priority and pause");
{
  const u = boot({ config: {
    enabled: true,
    strategy: "unlimited-with-dedicated",
    onThrottled: "reject",
    listMode: "whitelist",
    listModels: ["p/whitelisted"],
    defaults: { maxConcurrent: 5, maxRpm: 60, burstSize: 2, refillRate: 0.001 },
    models: {
      "p/dedicated": { maxConcurrent: 5, maxRpm: 60, burstSize: 1, refillRate: 0.001 },
      "p/paused": { enabled: false, maxConcurrent: 5, maxRpm: 60, burstSize: 1, refillRate: 0.001 },
    },
  } });
  const uh = u.channels.get(CHANNEL);
  const rejected = (out) => out.some((c) => c.reason?.failure?.code === "RATE_LIMIT");

  const d1 = await u.run({ provider: "p", model: "dedicated" });
  const d2 = await u.run({ provider: "p", model: "dedicated" });
  check("dedicated rule enforced even when general strategy is unlimited", !rejected(d1) && rejected(d2));

  // Whitelist exemption must NOT override a dedicated rule.
  u.cfgRefs.listModels[Symbol.for("cosmokit.volatile.write")](["p/dedicated"]);
  const d3 = await u.run({ provider: "p", model: "dedicated" });
  check("dedicated rule has priority over the whitelist", rejected(d3));

  for (let i = 0; i < 6; i += 1) {
    const out = await u.run({ provider: "p", model: "general" });
    check("unconfigured model passes general unlimited", !rejected(out));
  }
  const paused = await u.run({ provider: "p", model: "paused" });
  check("paused dedicated rule passes through", !rejected(paused));

  const snap = await uh("snapshot", {});
  check("dedicated limiter exists", "p/dedicated" in snap.value.models);
  check("general unlimited model has no limiter", !("p/general" in snap.value.models));
  check("paused model has no limiter", !("p/paused" in snap.value.models));
  check("events carry rule tags", snap.value.events.some((e) => e.rule === "dedicated" && e.model === "p/dedicated"));
  check("general unlimited events tagged", snap.value.events.some((e) => e.rule === "general-unlimited"));
  check("paused event recorded", snap.value.events.some((e) => e.rule === "dedicated-paused" && e.event === "paused"));
  check("events carry provider", snap.value.events.every((e) => e.provider === "p"));
}

console.log("\n[16] legacy strategy=unlimited with dedicated models enforces dedicated rules");
{
  const u = boot({ config: {
    enabled: true,
    strategy: "unlimited",
    onThrottled: "reject",
    defaults: { maxConcurrent: 5, maxRpm: 60, burstSize: 1, refillRate: 0.001 },
    models: { "p/dedicated": { maxConcurrent: 5, maxRpm: 60, burstSize: 1, refillRate: 0.001 } },
  } });
  const rejected = (out) => out.some((c) => c.reason?.failure?.code === "RATE_LIMIT");
  const out1 = await u.run({ provider: "p", model: "dedicated" });
  const out2 = await u.run({ provider: "p", model: "dedicated" });
  check("legacy unlimited enforces dedicated rule", !rejected(out1) && rejected(out2));
  const out3 = await u.run({ provider: "p", model: "general" });
  check("legacy unlimited still passes unconfigured model", !rejected(out3));
  const snap = await u.channels.get(CHANNEL)("snapshot", {});
  check("legacy unlimited reports effective strategy", snap.value.strategy === "unlimited-with-dedicated", String(snap.value.strategy));
}

console.log("\n[17] strictUnlimited:true bypasses dedicated rules");
{
  const u = boot({ config: {
    enabled: true,
    strategy: "unlimited",
    strictUnlimited: true,
    onThrottled: "reject",
    defaults: { maxConcurrent: 5, maxRpm: 60, burstSize: 1, refillRate: 0.001 },
    models: { "p/dedicated": { maxConcurrent: 5, maxRpm: 60, burstSize: 1, refillRate: 0.001 } },
  } });
  const rejected = (out) => out.some((c) => c.reason?.failure?.code === "RATE_LIMIT");
  for (let i = 0; i < 4; i += 1) {
    const out = await u.run({ provider: "p", model: "dedicated" });
    check("strict unlimited passes dedicated model", !rejected(out));
  }
}

/* ── 18. live events carry the source conversation title ── */
console.log("\n[18] conversation title recorded on events");
{
  const session = { id: "sess-1" };
  const u = boot({
    sessions: { get: (id) => id === "sess-1" ? session : undefined },
    sessionTitle: { get: (s) => s === session ? { title: "限流插件实测对话" } : undefined },
  });
  await u.run({ provider: "p", model: "m1", sessionId: "sess-1", messages: [{ role: "user", content: "ignored when title exists" }] });
  await u.run({ provider: "p", model: "m2", messages: [{ role: "user", content: "无标题时回退首条用户消息" }] });
  const snap = await u.channels.get(CHANNEL)("snapshot", {});
  const evs = snap.value.events;
  check("session title projection used when available", evs.some((e) => e.conversation === "限流插件实测对话"));
  check("first user message used as fallback", evs.some((e) => e.conversation === "无标题时回退首条用户消息"));
  check("all events stay JSON-safe", evs.every((e) => typeof e.conversation === "string" || e.conversation === undefined));
}

/* ── shutdown: run every effect disposer so no strategy timer keeps Node alive ── */
for (const h of liveContexts) h.dispose();

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;
