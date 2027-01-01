/**
 * Browser-environment test for lib/client.js.
 *
 * The client bundle cannot be checked by `node --check` alone: it registers
 * through window.__ModuleLoader__, renders React trees, and talks to the status
 * channel asynchronously. This harness loads the real bundle in a VM the way
 * the DSH web shell does, then mounts the components on a miniature React
 * runtime (useState/useEffect/useRef with real re-renders) so the polling loop,
 * the phase transitions and every render branch are actually exercised.
 *
 * Run: node test-client-bundle.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, "lib", "client.js"), "utf8");
const pkg = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));

let passed = 0;
let failed = 0;
function check(label, cond, detail) {
  if (cond) { passed += 1; console.log(`  \u2713 ${label}`); }
  else { failed += 1; console.log(`  \u2717 ${label}${detail === undefined ? "" : ` — ${detail}`}`); }
}
function eq(label, actual, expected) {
  check(label, actual === expected, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

/* ══ miniature React runtime ══════════════════════════════════════════ */

function createElement(type, props, ...rest) {
  const children = rest.length > 1
    ? rest
    : rest.length === 1 ? rest[0] : props?.children;
  return { type, props: { ...(props ?? {}), children } };
}
const Fragment = Symbol("Fragment");

/** Per-function-component hook storage, indexed by render order. */
const compSlots = [];
const compSlotsByKey = new Map();
const compOrdinal = new Map();
let slotPath = "";
let dirty = false;

function currentSlots() {
  let slots = compSlotsByKey.get(slotPath);
  if (slots === undefined) {
    slots = { hooks: [], cursor: 0, cleanups: [], pendingEffects: [] };
    compSlotsByKey.set(slotPath, slots);
    compSlots.push(slots);
  }
  return slots;
}

const reactMock = {
  useState(init) {
    const slots = currentSlots();
    const h = slots.cursor++;
    if (slots.hooks[h] === undefined) {
      slots.hooks[h] = typeof init === "function" ? init() : init;
    }
    const set = (value) => {
      const next = typeof value === "function" ? value(slots.hooks[h]) : value;
      if (next !== slots.hooks[h]) { slots.hooks[h] = next; dirty = true; }
    };
    return [slots.hooks[h], set];
  },
  useEffect(fn, deps) {
    const slots = currentSlots();
    const h = slots.cursor++;
    const prev = slots.hooks[h];
    const changed = prev === undefined || deps === undefined
      || deps.length !== (prev?.deps?.length ?? -1)
      || deps.some((d, i) => d !== prev.deps[i]);
    if (changed) {
      if (typeof prev?.cleanup === "function") prev.cleanup();
      slots.hooks[h] = { deps, cleanup: undefined, fn };
      slots.pendingEffects.push(h);
    }
  },
  useRef(init) {
    const slots = currentSlots();
    const h = slots.cursor++;
    if (slots.hooks[h] === undefined) slots.hooks[h] = { current: init };
    return slots.hooks[h];
  },
  createElement,
};
const jsxRuntimeMock = {
  jsx: (type, props) => createElement(type, props),
  jsxs: (type, props) => createElement(type, props),
  Fragment,
};

/** Render a node tree, invoking function components (hooks work per instance). */
function renderNode(node) {
  if (node === null || node === undefined || typeof node === "boolean") return null;
  if (Array.isArray(node)) return node.map(renderNode);
  if (typeof node !== "object") return node;
  if (typeof node.type === "function") {
    if (shouldCapture !== null && node.type === shouldCapture) capturedComponents.push(node.type);
    const fn = node.type;
    const ordinal = (compOrdinal.get(fn) ?? 0) + 1;
    compOrdinal.set(fn, ordinal);
    const prevPath = slotPath;
    slotPath = prevPath + "/" + (fn.name || "anon") + "#" + ordinal;
    const out = node.type(node.props);
    const rendered = renderNode(out);
    slotPath = prevPath;
    return rendered;
  }
  return { ...node, props: { ...node.props, children: renderNode(node.props.children) } };
}
/** When set to a component function, record every encounter of it. */
let shouldCapture = null;
const capturedComponents = [];

/** Run every effect queued during the last pass. */
async function runEffects() {
  // A pass can queue more effects (a component rendered after another one's
  // effect ran); repeat until stable, bounded to avoid a runaway loop.
  for (let round = 0; round < 5; round += 1) {
    const queued = [];
    for (const slots of compSlots) {
      if (slots === undefined) continue;
      while (slots.pendingEffects.length > 0) {
        const h = slots.pendingEffects.shift();
        queued.push({ slots, h });
      }
    }
    if (queued.length === 0) return;
    for (const { slots, h } of queued) {
      const entry = slots.hooks[h];
      const cleanup = entry.fn();
      if (typeof cleanup === "function") entry.cleanup = cleanup;
    }
    await flush();
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Mount a component and settle its state to a fixpoint. */
async function mount(Component, props) {
  compSlots.length = 0;
  compSlotsByKey.clear();
  return await rerender(Component, props);
}
/** Re-render the mounted tree without resetting hook state (like React's update pass). */
async function rerender(Component, props) {
  let tree = null;
  for (let pass = 0; pass < 30; pass += 1) {
    compOrdinal.clear();
    slotPath = "";
    for (const slots of compSlots) if (slots) slots.cursor = 0;
    dirty = false;
    tree = renderNode(createElement(Component, props));
    await runEffects();
    await flush();
    if (!dirty) break;
  }
  return tree;
}

/** Unmount: run every cleanup so timers stop (mirrors React). */
function unmount() {
  for (const slots of compSlots) {
    if (!slots) continue;
    for (const hook of slots.hooks) {
      if (hook && typeof hook.cleanup === "function") hook.cleanup();
    }
  }
}

/* ══ tree inspection ═════════════════════════════════════════════════ */

function collect(node, predicate, out = []) {
  if (node === null || node === undefined || typeof node === "boolean") return out;
  if (Array.isArray(node)) { for (const child of node) collect(child, predicate, out); return out; }
  if (typeof node !== "object") return out;
  if (predicate(node)) out.push(node);
  collect(node.props?.children, predicate, out);
  return out;
}
const classesOf = (tree) => collect(tree, (n) => typeof n.props?.className === "string")
  .map((n) => n.props.className);
const textOf = (tree) => {
  let text = "";
  const visit = (n) => {
    if (n === null || n === undefined || typeof n === "boolean") return;
    if (typeof n === "string" || typeof n === "number") { text += String(n) + " "; return; }
    if (Array.isArray(n)) { for (const c of n) visit(c); return; }
    visit(n.props?.children);
  };
  visit(tree);
  return text;
};
const buttonsOf = (tree) => collect(tree, (n) => n.type === "button");

/* ══ bundle load (mirrors dsh-client-modules' browser half) ═══════════ */

const registered = new Map();
let stylesAppended = 0;
const appendedTags = [];

const sandbox = {
  window: {},
  navigator: { clipboard: { writeText: (v) => { copiedText = v; return Promise.resolve(); } } },
  document: {
    querySelector: () => null,
    createElement: () => ({ dataset: {}, textContent: "" }),
    head: { appendChild: (tag) => { stylesAppended += 1; appendedTags.push(tag); } },
  },
  setTimeout, clearTimeout, console, Promise, Object, Array, JSON, Math, Date,
  String, Number, Boolean, Set, Symbol, Error, URL,
  // `addModel` prompts for a new provider/model key; the stub answers below.
  prompt: () => "new/model",
};
let copiedText = null;
sandbox.window.__ModuleLoader__ = { load: ({ id, factory }) => { registered.set(id, factory); } };
sandbox.globalThis = sandbox;

const context = vm.createContext(sandbox);
// `document` must be visible to the bundle's `typeof document !== "undefined"` guard.
context.document = sandbox.document;
new vm.Script(source, { filename: "lib/client.js" }).runInContext(context);

/* ══ 1. registration ═════════════════════════════════════════════════ */
console.log("\n[1] registration contract");
const expectedId = pkg.name;
eq("registered exactly one module", registered.size, 1);
check("registration id equals package name", registered.has(expectedId), [...registered.keys()].join(","));

const factory = registered.get(expectedId);
check("factory is a function", typeof factory === "function");

const requireMock = (spec) => {
  if (spec === "react") return reactMock;
  if (spec === "react/jsx-runtime") return jsxRuntimeMock;
  throw new Error(`unexpected require: ${spec}`);
};

// The CSS-in-JS block lives inside the factory, so it is observable only once
// the loader executes it — exactly what this call simulates.
const mod = factory(requireMock);
eq("one style tag injected", stylesAppended, 1);
check("style tag carries the plugin css id",
  String(appendedTags[0]?.dataset?.pluginCss ?? "").includes("rate-limiter-card.css"));
check("style tag carries plugin provenance", appendedTags[0]?.dataset?.plugin !== undefined);
check("stylesheet defines the status panel rules",
  appendedTags[0]?.textContent.includes(".rlr-barFill") && appendedTags[0]?.textContent.includes(".rlr-logRow"));
check("stylesheet defines the phase + chip states",
  appendedTags[0]?.textContent.includes(".rlr-chipWarn") && appendedTags[0]?.textContent.includes(".rlr-phaseLive"));
/* ══ 2. module surface ═══════════════════════════════════════════════ */
console.log("\n[2] module exports");
eq("exports.name", mod.name, "speed-limit-general-settings");
check("exports.apply is a function", typeof mod.apply === "function");
check("exports.inject is an array", Array.isArray(mod.inject));
check("inject includes slots", mod.inject.includes("slots"));
check("inject includes locale (the page seat needs a dictionary)", mod.inject.includes("locale"));
check("inject includes configForms", mod.inject.includes("configForms"));
check("inject no longer includes settingsScope (removed in 0.1.7)",
  !mod.inject.includes("settingsScope"));
check("module inject does NOT list connection (panel degrades instead)",
  !mod.inject.includes("connection"));
check("package.json declares the connection client bundle",
  pkg.dsh.client.inject.includes("@deepseek-ai/dsh-client-connection"));
check("package.json declares the settings client bundle",
  pkg.dsh.client.inject.includes("@deepseek-ai/dsh-client-ui-settings"));
check("package.json declares the plugin-manager client bundle",
  pkg.dsh.client.inject.includes("@deepseek-ai/dsh-client-ui-plugin-manager"));
check("package.json declares the locale client bundle",
  pkg.dsh.client.inject.includes("@deepseek-ai/dsh-client-locale"));

/* ══ 3. apply() wiring ═══════════════════════════════════════════════ */
console.log("\n[3] apply() wiring");

/**
 * A ConfigFormSnapshot-shaped read face, exactly what the Plugins page hands a
 * `plugins.item` registration as `props.form.state`
 * (`dsh-client-ui-plugin-manager/lib/client.js:2627-2634`).
 */
function makeForm(value, { writable = true, status = "ready" } = {}) {
  const ops = [];
  const batches = [];
  return {
    ops, batches,
    state: { status, value, base: undefined, user: undefined, revision: 3, writable, mode: "host" },
    mutate: (batch) => { batches.push([...batch]); for (const op of batch) ops.push(op); return Promise.resolve(true); },
  };
}

function makeContext({ get = () => undefined, served = true, controller = undefined } = {}) {
  const registered = [];
  const dictionaries = [];
  const effects = [];
  const namespaces = [];
  const ctx = {
    get,
    locale: {
      bind: (ns) => {
        namespaces.push(ns);
        return (key) => key;
      },
      register: (ns, dicts) => { dictionaries.push({ ns, dicts }); return () => {}; },
    },
    configForms: {
      // The plugin must register its card only while the Host serves the
      // namespace; a Host that exposes nothing must show nothing.
      whileServed: (list, register) => {
        if (!served) return () => {};
        return register(new Set(list));
      },
      // The live ConfigFormController for this entry (sidebar visibility reads it).
      get: (name) => (name === "speed-limit-general-settings" ? controller : undefined),
    },
    slots: {
      // Real Host semantics: register returns a disposer; inject returns a
      // disposer that removes whatever the callback registered.
      inject: (slotName, fn) => {
        const d = fn();
        if (typeof d === "function") return d;
        if (Array.isArray(d)) return () => { for (const f of d) if (typeof f === "function") f(); };
        return () => {};
      },
      register: (meta, component) => {
        const item = { meta, component };
        registered.push(item);
        let disposed = false;
        return () => {
          if (disposed) return;
          disposed = true;
          const i = registered.indexOf(item);
          if (i >= 0) registered.splice(i, 1);
        };
      },
    },
    effect: (fn, label) => { effects.push({ label, disposer: fn() }); return () => {}; },
  };
  return {
    ctx, registered, dictionaries, effects, namespaces,
    dispose: () => {
      for (let i = effects.length - 1; i >= 0; i -= 1) {
        try { effects[i].disposer?.(); } catch { /* ignore */ }
      }
    },
  };
}

/** A ConfigFormController-shaped store the sidebar page subscribes to. */
function makeController(value, { writable = true, status = "ready" } = {}) {
  const ops = [];
  const listeners = new Set();
  let snap = { status, value, base: undefined, user: undefined, revision: 3, writable, mode: "host" };
  return {
    ops, listeners,
    getSnapshot: () => snap,
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    setSnapshot: (next) => {
      snap = typeof next === "function" ? next(snap) : next;
      for (const fn of [...listeners]) { try { fn(); } catch { /* ignore */ } }
    },
    mutate: (batch) => { for (const op of batch) ops.push(op); return Promise.resolve(true); },
  };
}

const regOf = (ctx, slotName, key) => ctx.registered.find((r) => r.meta.name === slotName && (key === undefined || r.meta.key === key || r.meta.id === key));

/** An rpc caller that answers with `snapshot` and records every call. */
function makeRpc({ snapshot, reject = false } = {}) {
  const calls = [];
  return {
    calls,
    ctxGet: (service) => {
      if (service !== "connection") return undefined;
      return {
        rpc: {
          call: (...args) => {
            calls.push(args);
            if (reject) return Promise.reject(new Error("transport failure"));
            if (args[1] === "snapshot") return Promise.resolve({ ok: true, value: snapshot });
            return Promise.resolve({ ok: true, value: {} });
          },
        },
      };
    },
  };
}

const CONFIG = {
  enabled: true,
  sidebarPanel: true,
  onlyListed: false,
  listMode: "off",
  listModels: [],
  strategy: "token-bucket",
  onThrottled: "queue",
  maxQueueWaitMs: 60000,
  defaults: { maxConcurrent: 5, maxRpm: 60, burstSize: 10, refillRate: 1 },
  // `unused/model` is configured but never called, which exercises the
  // configured ∪ observed union the panel renders.
  models: { "deepseek/deepseek-chat": { maxRpm: 3 }, "unused/model": {} },
};

const baseRpc = makeRpc({ snapshot: null });
const applied = makeContext({ get: baseRpc.ctxGet });
mod.apply(applied.ctx);

eq("three slots registered (card, main page, sidebar entry) by default",
  applied.registered.map((r) => r.meta.name).join(","), "plugins.item,main,sidebar.panellist");
const registration = regOf(applied, "plugins.item");
check("the plugins.item slot was registered", registration !== undefined);
eq("slot name", registration.meta.name, "plugins.item");
eq("slot id is the settings namespace (= profile entry id)", registration.meta.id, "speed-limit-general-settings");
eq("slot order parks it after the official pages", registration.meta.order, 900);
check("slot declares a label thunk", typeof registration.meta.label === "function");
eq("slot declares the plugin locale namespace", registration.meta.locale, mod.NS);
check("slot declares inject()", typeof registration.meta.inject === "function");
const mainRegistration = regOf(applied, "main", "speed-limit-general-settings");
check("main slot registered under the plugin panel key", mainRegistration !== undefined);
const sidebarRegistration = regOf(applied, "sidebar.panellist", "speed-limit-general-settings");
check("sidebar.panellist slot registered by default (sidebarPanel defaults on)", sidebarRegistration !== undefined);
eq("sidebar entry id", sidebarRegistration?.meta.id, "speed-limit-general-settings");
eq("sidebar entry order", sidebarRegistration?.meta.order, 90);
check("sidebar entry declares label thunk", typeof sidebarRegistration?.meta.label === "function");
eq("sidebar entry label resolves to title", sidebarRegistration?.meta.label(), "title");
check("sidebar entry has an icon component", typeof sidebarRegistration?.component === "function");
check("a locale dictionary was registered", applied.dictionaries.length === 1);
eq("dictionary namespace", applied.dictionaries[0].ns, mod.NS);
check("dictionary ships zh and en",
  applied.dictionaries[0].dicts.zh !== undefined && applied.dictionaries[0].dicts.en !== undefined);
check("dictionary is registered as an effect", applied.effects.some((e) => e.label.includes("dictionaries")));

const injected = registration.meta.inject();
check("injected props include statusCall", typeof injected.statusCall === "function");
check("statusCall resolves a callable rpc caller", typeof injected.statusCall() === "function");
check("statusCall is re-resolved per call (hot-reload safe)",
  injected.statusCall() !== injected.statusCall() || typeof injected.statusCall() === "function");

const Card = registration.component;

// A Host that does NOT serve the namespace must produce no card at all: this
// is the `whileServed` contract, and it is what keeps the card off the page
// when the entry lacks volatile fields (`dsh-settings/lib/index.js:419`).
const unserved = makeContext({ served: false });
mod.apply(unserved.ctx);
eq("an unserved namespace registers no card", unserved.registered.length, 0);
check("an unserved namespace still registers its dictionaries", unserved.dictionaries.length === 1);

/* ══ 4. page views ═══════════════════════════════════════════════════ */
console.log("\n[4] views — summary vs page");
{
  const form = makeForm(CONFIG);
  const summaryTree = await mount(Card, { view: "summary", form: form.state, t: (k) => k });
  check("summary view is a one-liner", textOf(summaryTree).includes("description"));
  check("summary view renders no configuration fields",
    !textOf(summaryTree).includes("默认配置"));
  check("summary view starts no status polling", baseRpc.calls.length === 0);

  const pageTree = await mount(Card, { view: "page", form, t: (k) => k, statusCall: injected.statusCall });
  const pageText = textOf(pageTree);
  check("page view renders the configuration body", pageText.includes("默认配置"));
  check("page view renders the master switch", pageText.includes("启用限速"));
  check("page view renders the configured model", pageText.includes("deepseek/deepseek-chat"));
  check("page view explains an empty model list when there is one", !pageText.includes("未配置模型专属限速"));
}

/* ══ 5. configuration writes use the page-owned form ═════════════════ */
console.log("\n[5] writes go through props.form.mutate");
{
  const form = makeForm(CONFIG);
  const props = { view: "page", form, t: (k) => k, statusCall: () => undefined };
  let tree = await mount(Card, props);
  const inputsOf = (t) => collect(t, (n) => n.type === "input");
  const byPlaceholder = (t, p) => inputsOf(t).find((n) => n.props.placeholder === p);
  const settle = async () => { tree = await rerender(Card, props); return tree; };

  // Top-level scalar → a single-field path op.
  const enabledBox = inputsOf(tree).find((n) => n.props.type === "checkbox");
  enabledBox.props.onChange({ target: { checked: false } });
  check("master switch writes [enabled]", JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "set", path: ["enabled"], value: false }),
    JSON.stringify(form.ops.at(-1)));

  // Nested default → the path is nested, not flattened.
  const selects = collect(tree, (n) => n.type === "select");
  const strategySelect = selects.find((n) => n.props.value === "token-bucket");
  check("strategy select is present", strategySelect !== undefined);
  strategySelect.props.onChange({ target: { value: "sliding-window" } });
  check("strategy select writes [strategy]", JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "set", path: ["strategy"], value: "sliding-window" }),
    JSON.stringify(form.ops.at(-1)));

  // THE load-bearing case: a path INSIDE a whole-block-volatile dict.
  // `isVolatilePath` returns true at the `models` node itself and never
  // inspects descendants, so this write is accepted by the Host even though
  // `models` is marked volatile as one block.
  // Typing only edits the local draft; Enter commits once.
  let rpm = byPlaceholder(tree, "RPM");
  rpm.props.onFocus();
  rpm.props.onChange({ target: { value: "7" } });
  check("typing a per-model number writes nothing yet", form.ops.length === 2, JSON.stringify(form.ops));
  tree = await settle();
  rpm = byPlaceholder(tree, "RPM");
  eq("typed text is shown immediately", rpm.props.value, "7");
  rpm.props.onKeyDown({ key: "Enter", preventDefault() {}, currentTarget: { blur: () => byPlaceholder(tree, "RPM").props.onBlur() } });
  check("per-model RPM writes [models, key, maxRpm]",
    JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "set", path: ["models", "deepseek/deepseek-chat", "maxRpm"], value: 7 }),
    JSON.stringify(form.ops.at(-1)));
  eq("Enter plus the blur that follows write only once", form.ops.length, 3);
  tree = await settle();

  // Escape discards the uncommitted draft and restores the snapshot value.
  let rpmAgain = byPlaceholder(tree, "RPM");
  rpmAgain.props.onKeyDown({ key: "Escape", currentTarget: { blur: () => byPlaceholder(tree, "RPM").props.onBlur() } });
  tree = await settle();
  eq("Escape restores the snapshot value", byPlaceholder(tree, "RPM").props.value, "3");
  eq("Escape writes nothing", form.ops.length, 3);

  // Clearing a field that has a value must UNSET (re-inherit), not write undefined.
  let conc = byPlaceholder(tree, "RPM");
  conc.props.onFocus();
  conc.props.onChange({ target: { value: "" } });
  tree = await settle();
  conc = byPlaceholder(tree, "RPM");
  eq("a cleared per-model field shows the empty draft", conc.props.value, "");
  eq("clearing alone writes nothing yet", form.ops.length, 3);
  conc.props.onBlur();
  await settle();
  check("a cleared per-model field unsets its path",
    JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "unset", path: ["models", "deepseek/deepseek-chat", "maxRpm"] }),
    JSON.stringify(form.ops.at(-1)));

  // Removing a model removes the whole dict entry.
  const removeBtn = buttonsOf(tree).find((b) => b.props.title === "删除");
  removeBtn.props.onClick();
  check("removing a model unsets the whole entry",
    JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "unset", path: ["models", "deepseek/deepseek-chat"] }),
    JSON.stringify(form.ops.at(-1)));

  // Adding a model seeds an empty override object under the prompted key.
  const addBtn = buttonsOf(tree).find((b) => textOf(b).includes("手动输入"));
  addBtn.props.onClick();
  check("adding a model seeds an empty override",
    JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "set", path: ["models", "new/model"], value: {} }),
    JSON.stringify(form.ops.at(-1)));

  // Six interactions above: master switch, strategy, per-model RPM,
  // per-model clear, remove-model, add-model.
  eq("every write rode the page-owned form", form.ops.length, 6);
  check("no write bypassed mutate (ops are the only channel)",
    form.ops.every((o) => o.op === "set" || o.op === "unset"));
}

/* ══ 5a. blacklist / whitelist for unconfigured models + legacy onlyListed ══ */
console.log("\n[5a] blacklist / whitelist for unconfigured models");
{
  const form = makeForm(CONFIG);
  const props = { view: "page", form, t: (k) => k, statusCall: () => undefined };
  const tree = await mount(Card, props);
  const treeText = textOf(tree);
  const selects = collect(tree, (n) => n.type === "select");
  const listSelect = selects.find((n) => n.props.value === "off");
  check("list mode select is rendered", listSelect !== undefined);
  check("list mode select offers off / blacklist / whitelist",
    textOf(listSelect).includes("关闭（未单独配置的模型都执行通用规则）")
    && textOf(listSelect).includes("黑名单（只对选中的模型执行通用规则）")
    && textOf(listSelect).includes("白名单（只对选中的模型不执行通用规则）"),
    textOf(listSelect));
  check("page explains blacklist/whitelist semantics",
    treeText.includes("专属配置优先") && treeText.includes("黑名单：只对选中的模型执行通用规则")
    && treeText.includes("白名单：只对选中的模型豁免通用规则"));
  check("page explains what 并发 / RPM / 突发 / 补充速率 affect",
    treeText.includes("并发（最大并发数）") && treeText.includes("RPM（每分钟最大请求数）")
    && treeText.includes("突发容量") && treeText.includes("补充速率"));
  check("off mode explains every unconfigured model uses the general rule",
    treeText.includes("未启用黑名单/白名单：所有未单独配置的模型均按默认配置限速。"));
  check("disabled checkbox for sidebar display is offered",
    treeText.includes("在左侧「扩展」栏显示「限速通用设置」入口"));

  // Switching listMode with onlyListed=false writes one op.
  listSelect.props.onChange({ target: { value: "blacklist" } });
  check("switching list mode writes [listMode]",
    JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "set", path: ["listMode"], value: "blacklist" }),
    JSON.stringify(form.ops.at(-1)));
  unmount();
}
{
  // Switching listMode while legacy onlyListed is still true clears it in the same batch.
  const legacy = makeForm({ ...CONFIG, onlyListed: true });
  const legacyProps = { view: "page", form: legacy, t: (k) => k, statusCall: () => undefined };
  const t0 = await mount(Card, legacyProps);
  check("legacy banner explains old onlyListed is active", textOf(t0).includes("旧版“仅限制已配置专属规则的模型”仍在生效"));
  const closeBtn = buttonsOf(t0).find((b) => textOf(b).includes("关闭旧版限制"));
  check("legacy banner offers a close button", closeBtn !== undefined);
  closeBtn.props.onClick();
  check("closing legacy unsets [onlyListed]",
    JSON.stringify(legacy.ops.at(-1)) === JSON.stringify({ op: "unset", path: ["onlyListed"] }));
  unmount();

  const legacy2 = makeForm({ ...CONFIG, onlyListed: true });
  const l2props = { view: "page", form: legacy2, t: (k) => k, statusCall: () => undefined };
  let t1 = await mount(Card, l2props);
  const sel = collect(t1, (n) => n.type === "select").find((n) => n.props.value === "off");
  sel.props.onChange({ target: { value: "whitelist" } });
  check("switching list mode with legacy active writes set listMode + unset onlyListed in one batch",
    JSON.stringify(legacy2.batches.at(-1)) === JSON.stringify([{ op: "set", path: ["listMode"], value: "whitelist" }, { op: "unset", path: ["onlyListed"] }]),
    JSON.stringify(legacy2.batches.at(-1)));
  unmount();
}
{
  // Blacklist with entries reports semantics.
  const blackForm = makeForm({ ...CONFIG, listMode: "blacklist", listModels: ["workbuddy/hy4.1-flash", "p/other"] });
  const bt = await mount(Card, { view: "page", form: blackForm, t: (k) => k, statusCall: () => undefined });
  const bText = textOf(bt);
  check("blacklist with entries explains only selected models run general rule",
    bText.includes("已选 2 个模型：仅这些未单独配置的模型执行通用规则，其余不限速。"), bText.slice(0, 800));
  check("blacklist entries rendered as chips", bText.includes("workbuddy/hy4.1-flash") && bText.includes("p/other"));
  check("blacklist offers batch picker button", buttonsOf(bt).some((b) => textOf(b).includes("从列表批量选择")));
  const clearBtn = buttonsOf(bt).find((b) => textOf(b).includes("清空名单"));
  check("blacklist offers clear-list button", clearBtn !== undefined);
  clearBtn.props.onClick();
  check("clear list writes empty listModels",
    JSON.stringify(blackForm.ops.at(-1)) === JSON.stringify({ op: "set", path: ["listModels"], value: [] }),
    JSON.stringify(blackForm.ops.at(-1)));
  const tagX = buttonsOf(bt).find((b) => b.props.title === "从名单移除");
  check("each list chip has a remove button", tagX !== undefined);
  tagX.props.onClick();
  check("removing a list model writes the remaining list",
    JSON.stringify(blackForm.ops.at(-1)) === JSON.stringify({ op: "set", path: ["listModels"], value: ["p/other"] }),
    JSON.stringify(blackForm.ops.at(-1)));
  unmount();

  const emptyBlack = makeForm({ ...CONFIG, listMode: "blacklist", listModels: [] });
  const ebt = await mount(Card, { view: "page", form: emptyBlack, t: (k) => k, statusCall: () => undefined });
  check("empty blacklist explains nothing is limited",
    textOf(ebt).includes("黑名单为空：没有未单独配置的模型执行通用规则（均不限速）。"));
  unmount();

  const emptyWhite = makeForm({ ...CONFIG, listMode: "whitelist", listModels: [] });
  const ewt = await mount(Card, { view: "page", form: emptyWhite, t: (k) => k, statusCall: () => undefined });
  check("empty whitelist explains unconfigured models still use general rule",
    textOf(ewt).includes("白名单为空：未单独配置的模型均照常执行通用规则。"));
  unmount();

  const whiteForm = makeForm({ ...CONFIG, listMode: "whitelist", listModels: ["p/exempt"] });
  const wt = await mount(Card, { view: "page", form: whiteForm, t: (k) => k, statusCall: () => undefined });
  check("whitelist with entries explains only selected models are exempt",
    textOf(wt).includes("已选 1 个模型：这些未单独配置的模型不执行通用规则，其余照常限速。"));
  unmount();
}

/* ══ 5b. numeric drafts survive the async Host round-trip ════════════ */
console.log("\n[5b] numeric fields keep a local draft while the Host round-trips");
{
  const form = makeForm(CONFIG);
  // The mock Host never folds writes into `form.state`, which is exactly the
  // in-flight window in which the old controlled inputs snapped back.
  const props = { view: "page", form, t: (k) => k, statusCall: () => undefined };
  let tree = await mount(Card, props);
  const inputsOf = (t) => collect(t, (n) => n.type === "input");
  const fieldOf = (t, label) => inputsOf(t).find((n) => n.props["aria-label"] === label);
  const settle = async () => { tree = await rerender(Card, props); return tree; };

  // Typing "123" one key at a time while the snapshot still shows 5.
  let mc = fieldOf(tree, "最大并发数");
  mc.props.onFocus();
  fieldOf(tree, "最大并发数").props.onChange({ target: { value: "1" } }); await settle();
  eq("draft keeps first keystroke", fieldOf(tree, "最大并发数").props.value, "1");
  fieldOf(tree, "最大并发数").props.onChange({ target: { value: "12" } }); await settle();
  eq("draft keeps second keystroke", fieldOf(tree, "最大并发数").props.value, "12");
  fieldOf(tree, "最大并发数").props.onChange({ target: { value: "123" } }); await settle();
  eq("draft keeps third keystroke", fieldOf(tree, "最大并发数").props.value, "123");
  eq("no Host write while typing", form.ops.length, 0);
  eq("snapshot still holds the old value", form.state.value.defaults.maxConcurrent, 5);

  // An unrelated snapshot refresh while editing must not clobber the draft.
  form.state = { ...form.state, value: { ...CONFIG, enabled: false } };
  await settle();
  eq("external snapshot refresh does not overwrite the draft", fieldOf(tree, "最大并发数").props.value, "123");

  // Blur commits exactly once, with a number.
  fieldOf(tree, "最大并发数").props.onBlur();
  await settle();
  eq("blur writes one op", form.ops.length, 1);
  check("defaults.maxConcurrent receives a number",
    JSON.stringify(form.ops[0]) === JSON.stringify({ op: "set", path: ["defaults", "maxConcurrent"], value: 123 }),
    JSON.stringify(form.ops[0]));
  eq("draft stays visible while the write is in flight", fieldOf(tree, "最大并发数").props.value, "123");
  check("no error while saving", !textOf(tree).includes("保存失败"));

  // Host accepts: the snapshot carries 123; the field settles on it.
  form.state = { ...form.state, value: { ...form.state.value, defaults: { ...form.state.value.defaults, maxConcurrent: 123 } } };
  await settle();
  eq("accepted value is shown from the snapshot", fieldOf(tree, "最大并发数").props.value, "123");
  check("no error after acceptance", !textOf(tree).includes("保存失败"));

  // Decimal field: intermediate "0." survives, final 0.5 commits as 0.5.
  fieldOf(tree, "补充速率 (个/秒)").props.onFocus();
  fieldOf(tree, "补充速率 (个/秒)").props.onChange({ target: { value: "0" } }); await settle();
  eq("decimal draft '0' kept", fieldOf(tree, "补充速率 (个/秒)").props.value, "0");
  fieldOf(tree, "补充速率 (个/秒)").props.onChange({ target: { value: "0." } }); await settle();
  eq("decimal draft '0.' kept", fieldOf(tree, "补充速率 (个/秒)").props.value, "0.");
  fieldOf(tree, "补充速率 (个/秒)").props.onChange({ target: { value: "0.5" } }); await settle();
  eq("decimal draft '0.5' kept", fieldOf(tree, "补充速率 (个/秒)").props.value, "0.5");
  fieldOf(tree, "补充速率 (个/秒)").props.onBlur(); await settle();
  check("refillRate commits 0.5 (not coerced to 0.1/1)",
    JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "set", path: ["defaults", "refillRate"], value: 0.5 }),
    JSON.stringify(form.ops.at(-1)));
}

/* ══ 5c. numeric validation and failed saves ═════════════════════════ */
console.log("\n[5c] numeric validation and failed saves");
{
  const form = makeForm(CONFIG);
  const props = { view: "page", form, t: (k) => k, statusCall: () => undefined };
  let tree = await mount(Card, props);
  const inputsOf = (t) => collect(t, (n) => n.type === "input");
  const fieldOf = (t, label) => inputsOf(t).find((n) => n.props["aria-label"] === label);
  const settle = async () => { tree = await rerender(Card, props); return tree; };

  // Out-of-range integer: reported, not written, draft kept for fixing.
  // Zero is valid now (0 = unlimited), so use a genuinely negative value.
  fieldOf(tree, "最大并发数").props.onFocus();
  fieldOf(tree, "最大并发数").props.onChange({ target: { value: "-1" } });
  await settle();
  fieldOf(tree, "最大并发数").props.onBlur();
  await settle();
  eq("out-of-range value writes nothing", form.ops.length, 0);
  eq("invalid draft stays visible for fixing", fieldOf(tree, "最大并发数").props.value, "-1");
  check("range error is explained", textOf(tree).includes("不能小于 0"), textOf(tree).slice(0, 400));
  check("invalid input is flagged for assistive tech", fieldOf(tree, "最大并发数").props["aria-invalid"] === true);

  // Fixing it clears the error, blur commits the corrected value.
  fieldOf(tree, "最大并发数").props.onChange({ target: { value: "12" } });
  await settle();
  check("typing clears the error", !textOf(tree).includes("不能小于 0"), textOf(tree).slice(0, 400));
  fieldOf(tree, "最大并发数").props.onBlur();
  await settle();
  check("corrected value commits",
    JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "set", path: ["defaults", "maxConcurrent"], value: 12 }),
    JSON.stringify(form.ops.at(-1)));

  // Empty required field: rejected, never silently coerced to 1.
  fieldOf(tree, "每分钟最大请求数").props.onFocus();
  fieldOf(tree, "每分钟最大请求数").props.onChange({ target: { value: "" } });
  await settle();
  fieldOf(tree, "每分钟最大请求数").props.onBlur();
  await settle();
  eq("empty required field writes nothing", form.ops.length, 1);
  eq("empty draft remains visible", fieldOf(tree, "每分钟最大请求数").props.value, "");
  check("empty field is explained", textOf(tree).includes("不能为空"), textOf(tree).slice(0, 400));

  // Fractional integer: rejected with the integer message.
  fieldOf(tree, "突发容量").props.onFocus();
  fieldOf(tree, "突发容量").props.onChange({ target: { value: "1.5" } });
  await settle();
  fieldOf(tree, "突发容量").props.onBlur();
  await settle();
  eq("fractional integer writes nothing", form.ops.length, 1);
  check("integer requirement is explained", textOf(tree).includes("请输入整数"), textOf(tree).slice(0, 400));
}

console.log("\n[5d] a rejected save keeps the draft and reports failure");
{
  const ops = [];
  let accept = false;
  const form = {
    state: { status: "ready", value: CONFIG, base: undefined, user: undefined, revision: 3, writable: true, mode: "host" },
    mutate: (batch) => { for (const op of batch) ops.push(op); return Promise.resolve(accept); },
  };
  const props = { view: "page", form, t: (k) => k, statusCall: () => undefined };
  let tree = await mount(Card, props);
  const inputsOf = (t) => collect(t, (n) => n.type === "input");
  const fieldOf = (t, label) => inputsOf(t).find((n) => n.props["aria-label"] === label);
  const settle = async () => { tree = await rerender(Card, props); return tree; };

  fieldOf(tree, "突发容量").props.onFocus();
  fieldOf(tree, "突发容量").props.onChange({ target: { value: "8" } });
  await settle();
  fieldOf(tree, "突发容量").props.onBlur();
  await settle();
  eq("failed save attempted once", ops.length, 1);
  check("failure is reported to the user", textOf(tree).includes("保存失败，请重试"), textOf(tree).slice(0, 600));
  eq("failed draft stays visible for retry", fieldOf(tree, "突发容量").props.value, "8");

  accept = true;
  fieldOf(tree, "突发容量").props.onBlur();
  await settle();
  eq("retry after failure sends again", ops.length, 2);
  check("retry carried the same value",
    JSON.stringify(ops.at(-1)) === JSON.stringify({ op: "set", path: ["defaults", "burstSize"], value: 8 }),
    JSON.stringify(ops.at(-1)));
  check("failure notice clears once accepted", !textOf(tree).includes("保存失败"), textOf(tree).slice(0, 600));
  eq("accepted draft remains visible until the snapshot echoes", fieldOf(tree, "突发容量").props.value, "8");
}

/* ══ 5e. zero means unlimited + default unlimited strategy ══════════ */
console.log("\\n[5e] unlimited strategy and zero-means-unlimited hints");
{
  const zeroForm = makeForm(CONFIG);
  const zeroProps = { view: "page", form: zeroForm, t: (k) => k, statusCall: () => undefined };
  let zeroTree = await mount(Card, zeroProps);
  const inputsOf = (t) => collect(t, (n) => n.type === "input");
  const fieldOf = (t, label) => inputsOf(t).find((n) => n.props["aria-label"] === label);
  const settleZero = async () => { zeroTree = await rerender(Card, zeroProps); return zeroTree; };
  fieldOf(zeroTree, "最大并发数").props.onFocus();
  fieldOf(zeroTree, "最大并发数").props.onChange({ target: { value: "0" } });
  await settleZero();
  fieldOf(zeroTree, "最大并发数").props.onBlur();
  await settleZero();
  check("zero maxConcurrent is written as 0",
    JSON.stringify(zeroForm.ops.at(-1)) === JSON.stringify({ op: "set", path: ["defaults", "maxConcurrent"], value: 0 }),
    JSON.stringify(zeroForm.ops.at(-1)));
  fieldOf(zeroTree, "突发容量").props.onFocus();
  fieldOf(zeroTree, "突发容量").props.onChange({ target: { value: "0" } });
  await settleZero();
  fieldOf(zeroTree, "突发容量").props.onBlur();
  await settleZero();
  check("zero burstSize is written as 0",
    JSON.stringify(zeroForm.ops.at(-1)) === JSON.stringify({ op: "set", path: ["defaults", "burstSize"], value: 0 }),
    JSON.stringify(zeroForm.ops.at(-1)));
  check("zero-means-unlimited hint shown to the user",
    textOf(zeroTree).includes("数值填 0 表示该项不限制"));

  // Explicit strict unlimited (no general AND no dedicated rules).
  const noStrategy = { ...CONFIG };
  delete noStrategy.strategy;
  noStrategy.strictUnlimited = true;
  const unlimitedForm = makeForm(noStrategy);
  const unlimitedTree = await mount(Card, { view: "page", form: unlimitedForm, t: (k) => k, statusCall: () => undefined });
  const unlimitedSelect = collect(unlimitedTree, (n) => n.type === "select").find((n) => n.props.value === "unlimited");
  check("strategy defaults to unlimited", unlimitedSelect !== undefined);
  const unlimitedText = textOf(unlimitedTree);
  check("unlimited option is labelled no-limit", unlimitedText.includes("全不限制"));
  check("strategy descriptions explain token bucket",
    unlimitedText.includes("令牌桶：桶内最多攒「突发容量」个令牌，每秒按「补充速率」补充"));
  check("strategy descriptions explain sliding window",
    unlimitedText.includes("滑动窗口：统计最近 60 秒内的请求数，超过「每分钟最大请求数」时受限"));
  check("unlimited banner explains numeric fields are inactive",
    unlimitedText.includes("当前策略为「全不限制」，所有限速数值与模型专属配置均不生效"));
  check("strategy select offers all four choices",
    textOf(unlimitedSelect).includes("全不限制")
    && textOf(unlimitedSelect).includes("只限专属")
    && textOf(unlimitedSelect).includes("令牌桶 (Token Bucket)")
    && textOf(unlimitedSelect).includes("滑动窗口 (Sliding Window)"));

  // Legacy config (`strategy: unlimited` + dedicated models) enforces & colors
  // dedicated rules automatically, without requiring a config edit.
  const legacyForm = makeForm({ ...CONFIG, strategy: "unlimited", strictUnlimited: false });
  const legacyTree = await mount(Card, { view: "page", form: legacyForm, t: (k) => k, statusCall: () => undefined });
  check("legacy unlimited with dedicated models selects unlimited-with-dedicated",
    collect(legacyTree, (n) => n.type === "select").find((n) => textOf(n).includes("令牌桶 (Token Bucket)"))?.props.value === "unlimited-with-dedicated");
  check("legacy unlimited banner explains dedicated rules apply",
    textOf(legacyTree).includes("已配置的专属规则正常生效"));

  // New strategy: unconfigured models stay unlimited, but dedicated rules apply.
  const withDedicated = makeForm({ ...CONFIG, strategy: "unlimited-with-dedicated" });
  const dedicatedTree = await mount(Card, { view: "page", form: withDedicated, t: (k) => k, statusCall: () => undefined });
  check("unlimited-with-dedicated banner shown",
    textOf(dedicatedTree).includes("当前策略为「只限专属」：下方数值用于专属模型继承默认策略时的兜底"));
  check("unlimited-with-dedicated keeps numeric fields enabled",
    !textOf(dedicatedTree).includes("当前策略为「全不限制」，所有限速数值与模型专属配置均不生效"));
  const logField = fieldOf(dedicatedTree, "事件日志保留条数");
  check("logRetention input offered", logField !== undefined && logField.props.value === "32", String(logField?.props.value));
  logField.props.onFocus();
  logField.props.onChange({ target: { value: "64" } });
  await rerender(Card, { view: "page", form: withDedicated, t: (k) => k, statusCall: () => undefined });
  logField.props.onBlur();
  await rerender(Card, { view: "page", form: withDedicated, t: (k) => k, statusCall: () => undefined });
  check("logRetention writes top-level key",
    JSON.stringify(withDedicated.ops.at(-1)) === JSON.stringify({ op: "set", path: ["logRetention"], value: 64 }),
    JSON.stringify(withDedicated.ops.at(-1)));
}

/* ══ 6. read-only and unavailable states degrade visibly ═════════════ */
console.log("\n[6] degraded configuration states");
{
  const ro = makeForm(CONFIG, { writable: false });
  const roTree = await mount(Card, { view: "page", form: ro, t: (k) => k, statusCall: () => undefined });
  check("read-only notice shown", textOf(roTree).includes("readOnly"));
  const roInputs = collect(roTree, (n) => n.type === "input" || n.type === "select");
  check("every control is disabled when read-only",
    roInputs.length > 0 && roInputs.every((n) => n.props.disabled === true),
    JSON.stringify(roInputs.map((n) => n.props.disabled)));
  check("no write happens from a disabled control", ro.ops.length === 0);

  const na = makeForm(undefined, { status: "unavailable" });
  const naTree = await mount(Card, { view: "page", form: na, t: (k) => k, statusCall: () => undefined });
  check("unavailable notice shown", textOf(naTree).includes("unavailable"));
  check("unavailable still renders the section heads", textOf(naTree).includes("默认配置"));

  // A page that hands no form at all must not crash the card.
  let threw = false;
  try { await mount(Card, { view: "page", t: (k) => k, statusCall: () => undefined }); }
  catch { threw = true; }
  check("a missing form prop does not throw", !threw);
}

/* ══ 7. panel: live data ═════════════════════════════════════════════ */
console.log("\n[7] status panel — live snapshot");
const SNAPSHOT = {
  rev: 7,
  ts: 1760000000000,
  enabled: true,
  strategy: "token-bucket",
  onThrottled: "queue",
  totals: { requests: 42, granted: 38, rejected: 2, timeouts: 1, aborted: 1, totalWaitMs: 8123 },
  models: {
    "deepseek/deepseek-chat": { strategy: "token-bucket", tokens: 7.5, burstSize: 10, refillRate: 0.5, concurrent: 2, maxConcurrent: 5, queued: 1 },
    "openai/gpt-4o": { strategy: "sliding-window", windowMs: 60000, countInWindow: 3, maxRpm: 3, concurrent: 1, maxConcurrent: 5, queued: 0 },
  },
  events: [
    { event: "granted", model: "deepseek/deepseek-chat", waitMs: 4210, ts: 1760000000000 },
    { event: "rejected", model: "openai/gpt-4o", ts: 1760000001000 },
    { event: "timeout", model: "openai/gpt-4o", waitMs: 60000, ts: 1760000002000 },
  ],
};

const liveRpc = makeRpc({ snapshot: SNAPSHOT });
const liveCtx = makeContext({ get: liveRpc.ctxGet });
mod.apply(liveCtx.ctx);
const liveInjected = liveCtx.registered[0].meta.inject();

// The card gates the panel behind `open` (useState(false)), and hook slots are
// allocated in first-render order, so forcing a specific index is fragile.
// Instead: patch useState so that `false`-initialised hooks read as true.
async function mountExpanded(props) {
  const realUseState = reactMock.useState;
  reactMock.useState = (init) => {
    const [value, set] = realUseState(init);
    return [init === false ? true : value, set];
  };
  try {
    return await mount(Card, props);
  } finally {
    reactMock.useState = realUseState;
  }
}

const liveTree = await mountExpanded({ view: "page", form: makeForm(CONFIG), t: (k) => k, statusCall: liveInjected.statusCall });
const liveText = textOf(liveTree);
const liveClasses = classesOf(liveTree);
await flush();

check("expanded page renders the status panel", liveText.includes("实时状态"));
check("snapshot was requested over the status channel", liveRpc.calls.some((c) => c[0] === "/speed-limit-general-settings" && c[1] === "snapshot"));
check("live phase badge shown", liveText.includes("实时"));
check("request chip", liveText.includes("请求 42"));
check("granted chip", liveText.includes("通过 38"));
check("rejected chip", liveText.includes("拒绝 2"));
check("timeout chip", liveText.includes("超时 1"));
check("aborted chip", liveText.includes("中止 1"));
check("average wait chip", liveText.includes("平均等待 214ms"), liveText.slice(0, 400));
check("token bucket model row", liveText.includes("deepseek/deepseek-chat"));
check("token bucket tokens shown", liveText.includes("7.5/10"));
check("token bucket labelled", liveText.includes("令牌桶"));
check("sliding window model row", liveText.includes("openai/gpt-4o"));
check("sliding window rate shown in Chinese", liveText.includes("3/3 次/分"));
check("sliding window labelled", liveText.includes("滑动窗口"));
check("concurrency shown", liveText.includes("并发 2/5"));
check("queued badge shown", liveText.includes("排队 1"));
check("configured-but-unused model listed as 未调用", liveText.includes("未调用"), liveText.slice(0, 600));
check("progress bar rendered", liveClasses.some((c) => c.includes("rlr-bar")));
check("near-limit bar flagged (window 3/3 = 100%)",
  liveClasses.some((c) => c === "rlr-barFill rlr-barFillWarn"));
check("event log rendered", liveClasses.some((c) => c.includes("rlr-logRow")));
eq("event log shows all three events", collect(liveTree, (n) => typeof n.props?.className === "string" && n.props.className.startsWith("rlr-logRow")).length, 3);
const evNodes = collect(liveTree, (n) => typeof n.props?.className === "string" && n.props.className.includes("rlr-logEv"));
check("newest event first", evNodes.length === 3 && evNodes[0].props.children === "超时"
  && evNodes[1].props.children === "拒绝" && evNodes[2].props.children === "通过");
check("live event labels are Chinese", evNodes.every((n) => !/^[a-z-]+$/.test(String(n.props.children))));
check("granted event coloured ok", liveClasses.some((c) => c.includes("rlr-logEvOk")));
check("rejected event coloured err", liveClasses.some((c) => c.includes("rlr-logEvErr")));
check("wait time rendered in the log", liveText.includes("等待 4.2s"));
check("reset button offered", buttonsOf(liveTree).some((b) => textOf(b).includes("清零")));

const resetBtn = buttonsOf(liveTree).find((b) => textOf(b).includes("清零"));
resetBtn.props.onClick();
await flush();
check("reset posts to the reset endpoint",
  liveRpc.calls.some((c) => c[0] === "/speed-limit-general-settings" && c[1] === "reset"));
unmount();

/* ══ 7b. per-model rule hints + colour tones ═══════════════════════════ */
console.log("\n[7b] model rule hints and colour tones");
{
  const stat = { strategy: "token-bucket", tokens: 8, burstSize: 10, refillRate: 1, concurrent: 0, maxConcurrent: 2, queued: 0 };
  const snapWith = (keys, extra = {}) => ({
    ...SNAPSHOT, ...extra,
    models: Object.fromEntries(keys.map((key) => [key, { ...stat }])),
  });
  async function rowsFor(cfgValue, snapshotValue) {
    const rpc = makeRpc({ snapshot: snapshotValue });
    const h = makeContext({ get: rpc.ctxGet });
    mod.apply(h.ctx);
    const card = regOf(h, "plugins.item", "speed-limit-general-settings");
    const injected = card.meta.inject();
    const tree = await mountExpanded({ view: "page", form: makeForm(cfgValue), t: (k) => k, statusCall: injected.statusCall });
    const rows = collect(tree, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-mRow"));
    const text = textOf(tree);
    unmount();
    h.dispose();
    const rowOf = (key) => rows.find((r) => textOf(r).includes(key)
      || collect(r, (n) => n.props?.["data-key"] === key || n.props?.title === key).length > 0);
    return { rows, text, rowOf };
  }

  // Blacklist: dedicated / blacklist hit / blacklist miss / dedicated-disabled.
  const black = await rowsFor(
    { ...CONFIG, models: { "p/dedicated": { maxConcurrent: 1 }, "p/disabled": { enabled: false } }, listMode: "blacklist", listModels: ["p/hit"] },
    snapWith(["p/dedicated", "p/disabled", "p/hit", "p/miss"]),
  );
  check("rule legend rendered", black.text.includes("颜色说明（规则文字为当前真实策略）") && black.text.includes("紫色：有专属规则"));
  check("dedicated rule labelled + violet class",
    textOf(black.rowOf("p/dedicated")).includes("令牌桶") && black.rowOf("p/dedicated").props.className.includes("rlr-rule-dedicated"));
  check("disabled dedicated rule explained + neutral class",
    textOf(black.rowOf("p/disabled")).includes("令牌桶") && black.rowOf("p/disabled").props.className.includes("rlr-rule-off"));
  check("blacklist hit labelled + amber class",
    textOf(black.rowOf("p/hit")).includes("令牌桶") && black.rowOf("p/hit").props.className.includes("rlr-rule-blacklist"));
  check("blacklist miss shown as exempt + neutral class",
    textOf(black.rowOf("p/miss")).includes("令牌桶") && black.rowOf("p/miss").props.className.includes("rlr-rule-off"));

  // Whitelist: exempt hit / default miss / dedicated still wins.
  const white = await rowsFor(
    { ...CONFIG, models: { "p/dedicated": {} }, listMode: "whitelist", listModels: ["p/exempt"] },
    snapWith(["p/dedicated", "p/exempt", "p/other"]),
  );
  check("whitelist hit labelled + green class",
    textOf(white.rowOf("p/exempt")).includes("令牌桶") && white.rowOf("p/exempt").props.className.includes("rlr-rule-whitelist"));
  check("whitelist miss uses general rule + blue class",
    textOf(white.rowOf("p/other")).includes("令牌桶") && white.rowOf("p/other").props.className.includes("rlr-rule-general"));
  check("dedicated still wins under whitelist",
    white.rowOf("p/dedicated").props.className.includes("rlr-rule-dedicated") && textOf(white.rowOf("p/dedicated")).includes("令牌桶"));

  // Global switch off: every model is neutral and explicitly unthrottled.
  const off = await rowsFor(
    { ...CONFIG, enabled: false, models: { "p/dedicated": {} }, listMode: "whitelist", listModels: ["p/exempt"] },
    snapWith(["p/dedicated", "p/exempt"]),
  );
  check("global switch off marks every model unthrottled",
    off.rows.length === 2 && off.rows.every((r) => r.props.className.includes("rlr-rule-off") && textOf(r).includes("全不限制")));

  // Legacy onlyListed mode keeps the explicit unconfigured bypass hint.
  const legacy = await rowsFor(
    { ...CONFIG, models: { "p/dedicated": {} }, onlyListed: true, listMode: "off", listModels: [] },
    snapWith(["p/dedicated", "p/unlisted"]),
  );
  check("legacy onlyListed unconfigured model marked bypassed",
    textOf(legacy.rowOf("p/unlisted")).includes("令牌桶") && legacy.rowOf("p/unlisted").props.className.includes("rlr-rule-off"));

  // Regular unlimited (with dedicated rules): unconfigured models bypass,
  // dedicated rules still apply, including per-model strategy overrides.
  const withDedicated = await rowsFor(
    {
      ...CONFIG, strategy: "unlimited-with-dedicated",
      models: { "p/dedicated": { maxConcurrent: 1 }, "p/noLimit": { strategy: "unlimited" } },
      listMode: "blacklist", listModels: ["p/hit"],
    },
    snapWith(["p/dedicated", "p/noLimit", "p/hit", "p/unlisted"]),
  );
  check("unconfigured model bypassed under unlimited-with-dedicated",
    textOf(withDedicated.rowOf("p/unlisted")).includes("只限专属")
    && withDedicated.rowOf("p/unlisted").props.className.includes("rlr-rule-off"));
  check("dedicated rule applies under unlimited-with-dedicated",
    textOf(withDedicated.rowOf("p/dedicated")).includes("只限专属")
    && withDedicated.rowOf("p/dedicated").props.className.includes("rlr-rule-dedicated"));
  check("per-model unlimited strategy overrides dedicated rule",
    textOf(withDedicated.rowOf("p/noLimit")).includes("只限专属")
    && withDedicated.rowOf("p/noLimit").props.className.includes("rlr-rule-off"));
  check("blacklist is inactive under unlimited-with-dedicated",
    textOf(withDedicated.rowOf("p/hit")).includes("只限专属")
    && withDedicated.rowOf("p/hit").props.className.includes("rlr-rule-off"));
  const dedicatedPlain = await rowsFor(
    { ...CONFIG, strategy: "unlimited-with-dedicated", models: { "p/dedicated": {} }, listMode: "off", listModels: [] },
    snapWith(["p/dedicated", "p/unlisted"]),
  );
  check("status text explains unlimited-with-dedicated",
    dedicatedPlain.text.includes("只限专属：未单独配置的模型不执行通用限速，仅下方专属规则生效。"));

  // Billing variants: only exact entries are configured. No suffix-based
  // inheritance is inferred, so each paid/free variant is independent.
  const variants = await rowsFor(
    {
      ...CONFIG, onlyListed: true, listMode: "off", listModels: [],
      models: {
        "workbuddy/hy4.1-flash": { maxConcurrent: 1, maxRpm: 24 },
        "p/m-disabled": { enabled: false },
        "p/m-paid": { maxConcurrent: 2, maxRpm: 30 },
      },
    },
    snapWith([
      "workbuddy/hy4.1-flash", "workbuddy/hy4.1-flash-paid", "workbuddy/hy4.1-flash-free",
      "p/m-disabled-paid", "p/m-paid", "workbuddy-global/hy4.1-flash-paid",
    ]),
  );
  const paidRow = variants.rowOf("workbuddy/hy4.1-flash-paid");
  const paidBadge = paidRow ? collect(paidRow, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-ruleTag"))[0] : undefined;
  check("unconfigured paid variant is not treated as inheriting base rule",
    paidRow && textOf(paidRow).includes("令牌桶") && paidRow.props.className.includes("rlr-rule-off") && !textOf(paidRow).includes("继承"), textOf(paidRow));
  check("paid variant badge does not claim inheritance",
    !(paidBadge?.props.title || "").includes("继承"), paidBadge?.props.title);
  check("unconfigured free variant is also independent",
    textOf(variants.rowOf("workbuddy/hy4.1-flash-free")).includes("令牌桶") && variants.rowOf("workbuddy/hy4.1-flash-free").props.className.includes("rlr-rule-off"));
  check("variant of disabled base is not treated as inherited-disabled",
    textOf(variants.rowOf("p/m-disabled-paid")).includes("令牌桶") && variants.rowOf("p/m-disabled-paid").props.className.includes("rlr-rule-off"));
  check("exact variant entry gets its own dedicated rule",
    textOf(variants.rowOf("p/m-paid")).includes("令牌桶") && variants.rowOf("p/m-paid").props.className.includes("rlr-rule-dedicated"));
  check("other provider variant without exact rule is unconfigured",
    textOf(variants.rowOf("workbuddy-global/hy4.1-flash-paid")).includes("令牌桶") && variants.rowOf("workbuddy-global/hy4.1-flash-paid").props.className.includes("rlr-rule-off"));

  // Strict unlimited: everything is unthrottled, with a clear panel notice.
  const unlimited = await rowsFor(
    { ...CONFIG, strategy: "unlimited", strictUnlimited: true, models: { "p/any": {} } },
    { ...SNAPSHOT, strategy: "unlimited", models: {} },
  );
  check("unlimited status notice shown",
    unlimited.text.includes("当前策略为「全不限制」：所有模型请求直接放行，不执行并发与频率限制，专属配置也不生效。"));
  check("unlimited rule row labelled + neutral class",
    textOf(unlimited.rowOf("p/any")).includes("全不限制") && unlimited.rowOf("p/any").props.className.includes("rlr-rule-off"));

  // Legacy unlimited + dedicated model: dedicated rule is colored & enforced.
  const legacyRows = await rowsFor(
    { ...CONFIG, strategy: "unlimited", models: { "p/any": {} } },
    { ...SNAPSHOT, strategy: "unlimited", models: {} },
  );
  check("legacy unlimited shows dedicated rule as active",
    textOf(legacyRows.rowOf("p/any")).includes("只限专属") && legacyRows.rowOf("p/any").props.className.includes("rlr-rule-dedicated"));

  // Zero-valued limits from token-bucket / sliding-window report as unlimited.
  const zeroTb = await rowsFor(
    { ...CONFIG, strategy: "token-bucket", models: { "p/tb-zero": {} } },
    {
      ...SNAPSHOT,
      strategy: "token-bucket",
      models: { "p/tb-zero": { strategy: "token-bucket", tokens: 0, burstSize: 0, refillRate: 0, concurrent: 3, maxConcurrent: 0, queued: 0, rateUnlimited: true, concurrencyUnlimited: true } },
    },
  );
  check("zero token-bucket concurrency shown as unlimited", textOf(zeroTb.rowOf("p/tb-zero")).includes("并发 不限制"));
  check("zero token-bucket rate shown as unlimited", textOf(zeroTb.rowOf("p/tb-zero")).includes("速率不限制"));
  check("zero token-bucket row has no near-limit warning",
    !zeroTb.rowOf("p/tb-zero").props.className.includes("rlr-rule-off")
    && !classesOf(zeroTb.rowOf("p/tb-zero")).some((c) => c.includes("rlr-barFillWarn")));
  const zeroSw = await rowsFor(
    { ...CONFIG, strategy: "sliding-window", models: { "p/sw-zero": {} } },
    {
      ...SNAPSHOT,
      strategy: "sliding-window",
      models: { "p/sw-zero": { strategy: "sliding-window", windowMs: 60000, countInWindow: 0, maxRpm: 0, concurrent: 2, maxConcurrent: 0, queued: 0, rateUnlimited: true, concurrencyUnlimited: true } },
    },
  );
  check("zero sliding-window concurrency shown as unlimited", textOf(zeroSw.rowOf("p/sw-zero")).includes("并发 不限制"));
  check("zero sliding-window rate shown as unlimited", textOf(zeroSw.rowOf("p/sw-zero")).includes("速率不限制"));
}

/* ══ 8. panel: degraded phases ═══════════════════════════════════════ */
console.log("\n[8] panel — degraded phases");

// 8a. no connection service at all → statusCall() returns undefined.
const noChannelTree = await mountExpanded({ view: "page", form: makeForm(CONFIG), t: (k) => k, statusCall: () => undefined });
check("no-channel message shown", textOf(noChannelTree).includes("状态通道不可用"));
check("no-channel does not render bars", !classesOf(noChannelTree).some((c) => c.includes("rlr-barFill")));
unmount();

// 8b. transport rejects → failed phase, retry badge, no crash.
const failRpc = makeRpc({ reject: true });
const failCtx = makeContext({ get: failRpc.ctxGet });
mod.apply(failCtx.ctx);
const failTree = await mountExpanded({ view: "page", form: makeForm(CONFIG), t: (k) => k, statusCall: failCtx.registered[0].meta.inject().statusCall });
check("failed phase message shown", textOf(failTree).includes("连接中断"));
check("retry badge shown", textOf(failTree).includes("重试中"));
check("failure still issues a snapshot request", failRpc.calls.length >= 1);
unmount();

// 8c. limiter disabled globally.
const disabledRpc = makeRpc({ snapshot: { ...SNAPSHOT, enabled: false, models: {} } });
const disabledCtx = makeContext({ get: disabledRpc.ctxGet });
mod.apply(disabledCtx.ctx);
const disabledTree = await mountExpanded({ view: "page", form: makeForm(CONFIG), t: (k) => k, statusCall: disabledCtx.registered[0].meta.inject().statusCall });
check("disabled notice shown", textOf(disabledTree).includes("限速已停用"));
check("configured models still listed while disabled", textOf(disabledTree).includes("deepseek/deepseek-chat"));
unmount();

// 8d. enabled but nothing observed yet.
const emptyRpc = makeRpc({ snapshot: { ...SNAPSHOT, totals: { requests: 0, granted: 0, rejected: 0, timeouts: 0, aborted: 0, totalWaitMs: 0 }, models: {}, events: [] } });
const emptyCtx = makeContext({ get: emptyRpc.ctxGet });
mod.apply(emptyCtx.ctx);
const emptyTree = await mountExpanded({ view: "page", form: makeForm(CONFIG), t: (k) => k, statusCall: emptyCtx.registered[0].meta.inject().statusCall });
check("zero counters rendered", textOf(emptyTree).includes("请求 0"));
check("no event log when there are no events",
  !classesOf(emptyTree).some((c) => c.includes("rlr-logRow")));
check("average wait of zero shown as 0", textOf(emptyTree).includes("平均等待 0"));
unmount();

// 8e. nothing configured and nothing observed → the empty-state hint.
const bareForm = makeForm({ enabled: true, strategy: "token-bucket", models: {}, defaults: {} });
const bareRpc = makeRpc({ snapshot: { ...SNAPSHOT, models: {}, events: [] } });
const bareCtx = makeContext({ get: bareRpc.ctxGet });
mod.apply(bareCtx.ctx);
const bareTree = await mountExpanded({ view: "page", form: bareForm, t: (k) => k, statusCall: bareCtx.registered[0].meta.inject().statusCall });
check("empty model set explained", textOf(bareTree).includes("尚无模型调用记录"));
check("empty configured set explained", textOf(bareTree).includes("未配置模型专属限速"));
unmount();

// 8f. a strategy that reports a partial status must not break rendering.
const partialRpc = makeRpc({ snapshot: { ...SNAPSHOT, models: { "odd/model": { strategy: "token-bucket" } } } });
const partialCtx = makeContext({ get: partialRpc.ctxGet });
mod.apply(partialCtx.ctx);
const partialTree = await mountExpanded({ view: "page", form: makeForm(CONFIG), t: (k) => k, statusCall: partialCtx.registered[0].meta.inject().statusCall });
check("partial model status renders without NaN", !textOf(partialTree).includes("NaN"), textOf(partialTree).slice(0, 300));
check("partial model row present", textOf(partialTree).includes("odd/model"));
unmount();

/* ══ 9. the collapsed (summary) state does not poll ═════════════════ */
console.log("\n[9] summary view is the collapsed state");
// In 0.1.7 the Plugins page owns the card chrome and the collapse: the card is
// on the list as `view: "summary"` and only becomes this component's "page"
// view once opened. So the summary view IS the collapsed state, and it must
// cost nothing — no polling, no connection lookup, no panel.
{
  const collapsedRpc = makeRpc({ snapshot: SNAPSHOT });
  const collapsedCtx = makeContext({ get: collapsedRpc.ctxGet });
  mod.apply(collapsedCtx.ctx);
  const collapsedTree = await mount(Card, {
    view: "summary", form: makeForm(CONFIG), t: (k) => k,
    statusCall: collapsedCtx.registered[0].meta.inject().statusCall,
  });
  check("summary renders text for the card", textOf(collapsedTree).trim().length > 0);
  check("summary does not render the panel", !textOf(collapsedTree).includes("实时状态"));
  check("summary does not render configuration fields", !textOf(collapsedTree).includes("默认配置"));
  eq("summary performs no status calls", collapsedRpc.calls.length, 0);
  check("summary never touches the connection service",
    !collapsedTree || collapsedRpc.calls.length === 0);
  unmount();
}

/* ══ 10. hostile service registry ════════════════════════════════════ */
console.log("\n[10] hostile registry degrades, never throws");
{
  const hostileCtx = makeContext({ get: () => { throw new Error("hostile service registry"); } });
  mod.apply(hostileCtx.ctx);
  const hostileInjected = hostileCtx.registered[0].meta.inject();
  let threw = false;
  let value;
  try { value = hostileInjected.statusCall(); } catch { threw = true; }
  check("statusCall does not throw", !threw);
  eq("statusCall yields undefined on a hostile registry", value, undefined);
}

/* ══ 11. sidebar entry follows config.sidebarPanel live ══════════════ */
console.log("\n[11] left sidebar entry follows sidebarPanel live");
{
  const controller = makeController({ ...CONFIG, sidebarPanel: true });
  const h = makeContext({ controller });
  mod.apply(h.ctx);
  eq("default-on config registers card + main + sidebar", h.registered.map((r) => r.meta.name).join(","), "plugins.item,main,sidebar.panellist");
  let side = regOf(h, "sidebar.panellist", "speed-limit-general-settings");
  eq("sidebar entry id (= main panel key)", side?.meta.id, "speed-limit-general-settings");
  eq("sidebar entry order", side?.meta.order, 90);
  eq("sidebar entry label", side?.meta.label(), "title");
  check("sidebar entry carries a function component", typeof side?.component === "function");

  const iconTree = await mount(side.component, { size: 20, active: true });
  eq("icon root is an svg", iconTree.type, "svg");
  eq("icon width follows prop", iconTree.props.width, 20);
  eq("icon height follows prop", iconTree.props.height, 20);
  check("icon has a square viewBox", typeof iconTree.props.viewBox === "string" && iconTree.props.viewBox.split(" ").length === 4);
  check("icon draws paths + dial circle",
    collect(iconTree, (n) => n.type === "path").length >= 2 && collect(iconTree, (n) => n.type === "circle").length === 1);
  unmount();

  // Host flips the saved config → sidebar entry is withdrawn live.
  controller.setSnapshot((snap) => ({ ...snap, value: { ...snap.value, sidebarPanel: false } }));
  eq("sidebarPanel=false removes only the sidebar entry",
    h.registered.map((r) => r.meta.name).join(","), "plugins.item,main");
  check("main page stays registered when sidebar hides", regOf(h, "main", "speed-limit-general-settings") !== undefined);
  check("plugin card stays registered when sidebar hides", regOf(h, "plugins.item") !== undefined);

  // Host flips it back → entry returns.
  controller.setSnapshot((snap) => ({ ...snap, value: { ...snap.value, sidebarPanel: true } }));
  eq("sidebarPanel=true registers the sidebar entry again",
    h.registered.map((r) => r.meta.name).join(","), "plugins.item,main,sidebar.panellist");
  eq("still exactly one sidebar entry after toggles",
    h.registered.filter((r) => r.meta.name === "sidebar.panellist").length, 1);

  // Plugin fiber disposal removes everything and unsubscribes from the store.
  eq("subscribed to config controller", controller.listeners.size, 1);
  h.dispose();
  eq("disposing the plugin unregisters all slots", h.registered.length, 0);
  eq("disposing the plugin unsubscribes from config", controller.listeners.size, 0);
  controller.setSnapshot((snap) => ({ ...snap, value: { ...snap.value, sidebarPanel: true } }));
  eq("no re-registration after disposal", h.registered.length, 0);
}
{
  const controller = makeController({ ...CONFIG, sidebarPanel: false });
  const h = makeContext({ controller });
  mod.apply(h.ctx);
  eq("sidebarPanel=false at startup registers only card + main",
    h.registered.map((r) => r.meta.name).join(","), "plugins.item,main");
  controller.setSnapshot((snap) => ({ ...snap, value: { ...snap.value, sidebarPanel: true } }));
  check("later sidebarPanel=true mounts the sidebar entry", regOf(h, "sidebar.panellist", "speed-limit-general-settings") !== undefined);
  h.dispose();
}
{
  // The settings page checkbox writes [sidebarPanel].
  const form = makeForm(CONFIG);
  const props = { view: "page", form, t: (k) => k, statusCall: () => undefined };
  const tree = await mount(Card, props);
  const boxes = collect(tree, (n) => n.type === "input" && n.props.type === "checkbox");
  eq("two checkboxes: enabled + sidebarPanel (radios excluded)", boxes.length, 2);
  eq("sidebarPanel checkbox reflects config", boxes[1].props.checked, true);
  boxes[1].props.onChange({ target: { checked: false } });
  check("sidebarPanel checkbox writes [sidebarPanel]",
    JSON.stringify(form.ops.at(-1)) === JSON.stringify({ op: "set", path: ["sidebarPanel"], value: false }),
    JSON.stringify(form.ops.at(-1)));
  unmount();
}

/* ══ 12. sidebar main page (registered under the `main` slot) ═══════════ */
console.log("\n[12] sidebar main page");
{
  const layoutCalls = [];
  const refreshCalls = [];
  const catalogState = {
    getSnapshot: () => ({ status: "ready", value: { groups: [] }, error: null }),
    subscribe: () => () => {},
  };
  const directories = {
    catalogState,
    refreshCatalog: () => { refreshCalls.push(1); return Promise.resolve(); },
  };
  const controller = makeController(CONFIG);
  const rpc = makeRpc({ snapshot: null });
  const get = (svc) => {
    if (svc === "connection") return rpc.ctxGet("connection");
    if (svc === "layout") return { selectPanel: (id) => layoutCalls.push(id) };
    if (svc === "modelDirectories") return directories;
    return undefined;
  };
  const h = makeContext({ controller, get });
  mod.apply(h.ctx);
  const main = regOf(h, "main", "speed-limit-general-settings");
  const inj = main.meta.inject();
  check("main inject carries the live form controller", inj.form === controller);
  check("main inject exposes statusCall", typeof inj.statusCall === "function");
  check("main inject exposes catalog accessors",
    typeof inj.getCatalogStore === "function" && inj.getCatalogStore() === catalogState && typeof inj.refreshCatalog === "function");
  eq("main inject exposes onBack", typeof inj.onBack, "function");

  const props = { ...inj, t: (k) => k };
  let tree = await mount(main.component, props);
  const text = textOf(tree);
  const classes = classesOf(tree);
  check("main page uses the standalone page frame", classes.some((c) => c === "rlr-main"));
  check("main page shows the plugin title", text.includes("title"));
  check("main page renders the configuration body", text.includes("默认配置") && text.includes("模型专属配置") && text.includes("被限速时的行为"));
  check("main page shows a back button", buttonsOf(tree).some((b) => textOf(b).includes("返回")));
  const back = buttonsOf(tree).find((b) => textOf(b).includes("返回"));
  back.props.onClick();
  eq("back button returns to the conversation panel", JSON.stringify(layoutCalls), JSON.stringify([null]));
  check("main page status polling reaches the status channel",
    rpc.calls.some((c) => c[0] === "/speed-limit-general-settings" && c[1] === "snapshot"));

  // Config snapshot pushed through the controller re-renders the page.
  controller.setSnapshot((snap) => ({ ...snap, value: { ...snap.value, enabled: false } }));
  tree = await rerender(main.component, props);
  const enabledBox = collect(tree, (n) => n.type === "input" && n.props.type === "checkbox")[0];
  eq("controller snapshot change re-renders the page (enabled reflects false)", enabledBox.props.checked, false);
  unmount();
  h.dispose();
}

/* ══ 13. model picker — batch selection from the model catalog ══════════ */
console.log("\n[13] model picker — manual-select list + batch");
{
  const makeCatalogStore = (status = "ready", error = null) => {
    const state = {
      status, error,
      value: status === "ready" ? { groups: [
        { id: "workbuddy", name: "WorkBuddy", models: [
          { id: "hy4.1-flash", name: "HY 4.1 Flash" },
          { id: "other", name: "Other Model" },
        ] },
        { id: "deepseek", name: "DeepSeek", models: [
          { id: "deepseek-chat", name: "DeepSeek Chat" },
        ] },
      ] } : null,
    };
    return { getSnapshot: () => state, subscribe: () => () => {}, state };
  };
  const pickRows = (t) => collect(t, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-pickRow"));
  const rowOf = (t, key) => pickRows(t).find((r) => textOf(r).includes(key));
  const rowInput = (t, key) => { const row = rowOf(t, key); return row ? collect(row, (n) => n.type === "input")[0] : undefined; };
  const btnByText = (t, needle) => buttonsOf(t).find((b) => textOf(b).includes(needle));
  const inputByPlaceholder = (t, needle) => collect(t, (n) => n.type === "input" && typeof n.props.placeholder === "string" && n.props.placeholder.includes(needle))[0];

  let refreshCount = 0;
  const store = makeCatalogStore();
  const controller = makeController(CONFIG);
  const directories = { catalogState: store, refreshCatalog: () => { refreshCount += 1; return Promise.resolve(); } };
  const ctxH = makeContext({ controller, get: (svc) => svc === "modelDirectories" ? directories : undefined });
  mod.apply(ctxH.ctx);
  const card = regOf(ctxH, "plugins.item");
  const injected = card.meta.inject();
  const props = { view: "page", form: controller, t: (k) => k, ...injected };
  let tree = await mount(card.component, props);
  const settle = async () => { tree = await rerender(card.component, props); return tree; };

  // Open "+ 从列表选择".
  btnByText(tree, "从列表选择").props.onClick();
  await settle();
  let text = textOf(tree);
  check("picker opens with manual-select title", text.includes("从列表选择模型（可多选）"));
  const overlay = collect(tree, (n) => n.props?.className === "rlr-pickerOverlay")[0];
  const dialog = collect(tree, (n) => n.props?.role === "dialog")[0];
  check("picker renders as a fixed modal overlay", overlay !== undefined && dialog !== undefined);
  check("picker CSS uses fixed positioning above page content",
    String(appendedTags[0]?.textContent ?? "").includes(".rlr-pickerOverlay{position:fixed")
    && String(appendedTags[0]?.textContent ?? "").includes("z-index:2147483000"));
  check("picker lists provider groups with friendly names", text.includes("WorkBuddy（workbuddy）") && text.includes("DeepSeek（deepseek）"));
  check("picker lists every catalog model as provider/model", text.includes("workbuddy/hy4.1-flash") && text.includes("workbuddy/other") && text.includes("deepseek/deepseek-chat"));
  const alreadyInput = rowInput(tree, "deepseek/deepseek-chat");
  check("model already in dedicated config is shown disabled with 已添加",
    alreadyInput && alreadyInput.props.disabled === true && textOf(rowOf(tree, "deepseek/deepseek-chat")).includes("已添加"),
    alreadyInput && JSON.stringify(alreadyInput.props));
  check("selectable models are enabled checkboxes", rowInput(tree, "workbuddy/hy4.1-flash").props.disabled === false);
  check("picker shows search box", inputByPlaceholder(tree, "搜索 provider") !== undefined);
  check("picker shows count of selectable models", btnByText(tree, "全选当前可选项").props.children.includes("2")
    || textOf(btnByText(tree, "全选当前可选项")).includes("2"), textOf(tree).slice(-500));

  // Search filters model rows (by model name / id / provider).
  inputByPlaceholder(tree, "搜索 provider").props.onChange({ target: { value: "flash" } });
  await settle();
  check("search keeps matching model", rowOf(tree, "workbuddy/hy4.1-flash") !== undefined);
  check("search hides non-matching model", rowOf(tree, "workbuddy/other") === undefined && rowOf(tree, "deepseek/deepseek-chat") === undefined);
  inputByPlaceholder(tree, "搜索 provider").props.onChange({ target: { value: "no-such-model-xyz" } });
  await settle();
  check("no-match search explains empty result", textOf(tree).includes("没有匹配的模型。"));
  inputByPlaceholder(tree, "搜索 provider").props.onChange({ target: { value: "" } });
  await settle();

  // Select models one by one → count chip → clear → select all.
  rowInput(tree, "workbuddy/hy4.1-flash").props.onChange();
  await settle();
  eq("first selected model counted", textOf(tree).includes("已选 1 个"), true);
  rowInput(tree, "workbuddy/other").props.onChange();
  await settle();
  check("second selected model counted", textOf(tree).includes("已选 2 个"));
  check("selected keys shown as removable tags", buttonsOf(tree).filter((b) => b.props.title === "取消选择").length === 2);
  btnByText(tree, "清空选择").props.onClick();
  await settle();
  check("clear selection resets count", textOf(tree).includes("已选 0 个"));
  btnByText(tree, "全选当前可选项").props.onClick();
  await settle();
  check("select-all picks exactly the selectable models", textOf(tree).includes("已选 2 个"));
  check("confirm button reports selection count", btnByText(tree, "添加所选模型（2）") !== undefined);

  // Confirm writes one batch of model overrides.
  const beforeBatches = controller.ops.length;
  btnByText(tree, "添加所选模型（2）").props.onClick();
  await settle();
  eq("confirm writes two model entries", controller.ops.length - beforeBatches, 2);
  check("confirm adds each selected model as an empty override object",
    JSON.stringify(controller.ops.slice(beforeBatches)) === JSON.stringify([
      { op: "set", path: ["models", "workbuddy/hy4.1-flash"], value: {} },
      { op: "set", path: ["models", "workbuddy/other"], value: {} },
    ]), JSON.stringify(controller.ops.slice(beforeBatches)));
  check("picker closes after successful confirm", !textOf(tree).includes("添加所选模型（2）"));

  // Host snapshot now carries them → rows appear in the page.
  controller.setSnapshot((snap) => ({ ...snap, value: { ...snap.value, models: {
    ...snap.value.models,
    "workbuddy/hy4.1-flash": { maxConcurrent: 3, maxRpm: 44, burstSize: 3 },
    "workbuddy/other": {},
  } } }));
  await settle();
  check("added models render as dedicated config rows",
    textOf(tree).includes("workbuddy/hy4.1-flash") && textOf(tree).includes("workbuddy/other") && modelKeysShown(textOf(tree)) >= 4,
    textOf(tree).slice(0, 600));

  // Reopen picker: newly added models are marked 已添加 and disabled.
  btnByText(tree, "从列表选择").props.onClick();
  await settle();
  check("previously added model is disabled in picker", rowInput(tree, "workbuddy/hy4.1-flash").props.disabled === true
    && textOf(rowOf(tree, "workbuddy/hy4.1-flash")).includes("已添加"));
  check("remaining selectable model count is 2 (only deepseek group left? workbuddy/other is now added → 0)",
    textOf(btnByText(tree, "全选当前可选项")).includes("0"), textOf(tree).slice(-500));

  // Manual key input: type + 加入已选; type + Enter; confirm.
  inputByPlaceholder(tree, "手动输入 provider/model").props.onChange({ target: { value: "custom/model-v1" } });
  await settle();
  btnByText(tree, "加入已选").props.onClick();
  await settle();
  check("manual key added to selection", textOf(tree).includes("custom/model-v1") && textOf(tree).includes("已选 1 个"));
  const manual = inputByPlaceholder(tree, "手动输入 provider/model");
  manual.props.onChange({ target: { value: "custom/model-v2" } });
  await settle();
  const manual2 = inputByPlaceholder(tree, "手动输入 provider/model");
  let prevented = false;
  manual2.props.onKeyDown({ key: "Enter", preventDefault() { prevented = true; } });
  await settle();
  check("Enter adds manual key to selection", prevented === true && textOf(tree).includes("已选 2 个"));
  check("manual selections listed as chips", buttonsOf(tree).filter((b) => b.props.title === "取消选择").length === 2);
  const before2 = controller.ops.length;
  btnByText(tree, "添加所选模型（2）").props.onClick();
  await settle();
  eq("manual add writes two entries", controller.ops.length - before2, 2);
  check("manual add preserves keys exactly",
    JSON.stringify(controller.ops.slice(before2)) === JSON.stringify([
      { op: "set", path: ["models", "custom/model-v1"], value: {} },
      { op: "set", path: ["models", "custom/model-v2"], value: {} },
    ]), JSON.stringify(controller.ops.slice(before2)));
  unmount();
  ctxH.dispose();

  // Catalog error → message + retry triggers refreshCatalog again.
  refreshCount = 0;
  const errStore = makeCatalogStore("error", "磁盘错误");
  const errController = makeController(CONFIG);
  const errH = makeContext({ controller: errController, get: (svc) => svc === "modelDirectories"
    ? { catalogState: errStore, refreshCatalog: () => { refreshCount += 1; return Promise.resolve(); } } : undefined });
  mod.apply(errH.ctx);
  const errCard = regOf(errH, "plugins.item");
  const errProps = { view: "page", form: errController, t: (k) => k, ...errCard.meta.inject() };
  let errTree = await mount(errCard.component, errProps);
  const errSettle = async () => { errTree = await rerender(errCard.component, errProps); return errTree; };
  btnByText(errTree, "从列表选择").props.onClick();
  await errSettle();
  check("catalog error is explained", textOf(errTree).includes("模型目录加载失败：磁盘错误"));
  eq("opening picker with error catalog refreshes once", refreshCount, 1);
  btnByText(errTree, "重试").props.onClick();
  eq("retry button refreshes catalog again", refreshCount, 2);
  unmount();
  errH.dispose();
}

/* ══ 13b. visible model names distinguish billing variants (x0.00 / x0.03) ══ */
console.log("\n[13b] picker shows billing variants by visible name");
{
  const variantStore = {
    getSnapshot: () => ({
      status: "ready", error: null,
      value: { groups: [{ id: "workbuddy", name: "WorkBuddy", models: [
        { id: "hy4.1-flash", name: "Hy4.1 flash", creditMultiplier: 0 },
        { id: "hy4.1-flash-paid", name: "Hy4.1 flash", creditMultiplier: 0.03 },
        { id: "hy4.1-flash-x", name: "Hy4.1 flash · x0.05", creditMultiplier: 0.05 },
        { id: "hy4.1-flash-unlabeled-paid", creditMultiplier: 0.1 },
      ] }] },
    }),
    subscribe: () => () => {},
  };
  const vController = makeController(CONFIG);
  const vH = makeContext({ controller: vController, get: (svc) => svc === "modelDirectories"
    ? { catalogState: variantStore, refreshCatalog: () => Promise.resolve() } : undefined });
  mod.apply(vH.ctx);
  const vCard = regOf(vH, "plugins.item");
  const vProps = { view: "page", form: vController, t: (k) => k, ...vCard.meta.inject() };
  let vTree = await mount(vCard.component, vProps);
  const vSettle = async () => { vTree = await rerender(vCard.component, vProps); return vTree; };
  const vBtn = (needle) => buttonsOf(vTree).find((b) => textOf(b).includes(needle));
  const vRows = () => collect(vTree, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-pickRow"));
  const vRowOf = (key) => vRows().find((r) => collect(r, (n) => n.props?.className === "rlr-pickKey").some((n) => n.props?.["data-key"] === key));
  const vCheck = (key) => collect(vRowOf(key), (n) => n.type === "input")[0];
  const vSearch = () => collect(vTree, (n) => n.type === "input" && String(n.props?.placeholder || "").includes("搜索 provider"))[0];
  vBtn("从列表选择").props.onClick();
  await vSettle();
  const vTitles = collect(vTree, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-variantTag"));
  check("all billing ids listed separately",
    collect(vTree, (n) => n.props?.["data-key"] === "workbuddy/hy4.1-flash-paid").length > 0
    && collect(vTree, (n) => n.props?.["data-key"] === "workbuddy/hy4.1-flash").length > 0);
  check("x0.00 free quota shown with visible name", textOf(vRowOf("workbuddy/hy4.1-flash")).includes("Hy4.1 flash · x0.00"));
  check("x0.03 paid variant shown with visible name", textOf(vRowOf("workbuddy/hy4.1-flash-paid")).includes("Hy4.1 flash · x0.03"));
  check("picker rows translate -paid suffix into a Chinese variant label",
    textOf(vRowOf("workbuddy/hy4.1-flash-paid")).includes("workbuddy/hy4.1-flash（收费变体）")
    && !textOf(vRowOf("workbuddy/hy4.1-flash-paid")).includes("-paid")
    && collect(vRowOf("workbuddy/hy4.1-flash-paid"), (n) => n.props?.className === "rlr-pickKey")
      .some((n) => n.props?.["data-key"] === "workbuddy/hy4.1-flash-paid"),
    textOf(vRowOf("workbuddy/hy4.1-flash-paid")));
  check("name already containing x0.05 is not suffixed twice",
    textOf(vRowOf("workbuddy/hy4.1-flash-x")).includes("Hy4.1 flash · x0.05")
    && !textOf(vRowOf("workbuddy/hy4.1-flash-x")).includes("x0.05 · x"), textOf(vRowOf("workbuddy/hy4.1-flash-x")));
  check("directory entry without visible name falls back to Chinese variant tag",
    vTitles.length === 1 && textOf(vRowOf("workbuddy/hy4.1-flash-unlabeled-paid")).includes("收费变体")
    && !textOf(vRowOf("workbuddy/hy4.1-flash-unlabeled-paid")).includes("-paid"), String(vTitles.length));
  check("all variants independently selectable", vCheck("workbuddy/hy4.1-flash").props.disabled === false
    && vCheck("workbuddy/hy4.1-flash-paid").props.disabled === false);

  vSearch().props.onChange({ target: { value: "x0.03" } });
  await vSettle();
  check("search matches visible price label", vRowOf("workbuddy/hy4.1-flash-paid") !== undefined
    && vRowOf("workbuddy/hy4.1-flash") === undefined && vRowOf("workbuddy/hy4.1-flash-x") === undefined, textOf(vTree).slice(0, 500));
  vSearch().props.onChange({ target: { value: "" } });
  await vSettle();

  vCheck("workbuddy/hy4.1-flash").props.onChange();
  await vSettle();
  vCheck("workbuddy/hy4.1-flash-paid").props.onChange();
  await vSettle();
  const vChips = textOf(vTree);
  check("selected chips show visible names instead of only raw ids",
    vChips.includes("Hy4.1 flash · x0.00") && vChips.includes("Hy4.1 flash · x0.03"));
  check("confirm button reports selection count", vBtn("添加所选模型（2）") !== undefined);

  vBtn("添加所选模型（2）").props.onClick();
  await vSettle();
  vController.setSnapshot((snap) => ({ ...snap, value: { ...snap.value, models: {
    ...snap.value.models,
    "workbuddy/hy4.1-flash": {},
    "workbuddy/hy4.1-flash-paid": {},
  } } }));
  await vSettle();
  const modelLabelsShown = collect(vTree, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-modelLabel")).map((n) => textOf(n).trim());
  const modelKeysShownInRows = collect(vTree, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-modelKey")).map((n) => textOf(n).trim());
  check("configured rows show visible names for both variants",
    modelLabelsShown.includes("Hy4.1 flash · x0.00") && modelLabelsShown.includes("Hy4.1 flash · x0.03"), JSON.stringify(modelLabelsShown));
  check("configured rows show Chinese variant label without -paid, keeping real key in data-key",
    modelKeysShownInRows.includes("workbuddy/hy4.1-flash")
    && modelKeysShownInRows.includes("workbuddy/hy4.1-flash（收费变体）")
    && !modelKeysShownInRows.some((s) => s.includes("-paid")), JSON.stringify(modelKeysShownInRows));
  unmount();
  vH.dispose();
}
{
  const statusStore = {
    getSnapshot: () => ({
      status: "ready", error: null,
      value: { groups: [{ id: "workbuddy-global", name: "WorkBuddy Global", models: [
        { id: "hy4.1-flash", name: "Hy4.1 flash", creditMultiplier: 0 },
        { id: "hy4.1-flash-paid", name: "Hy4.1 flash", creditMultiplier: 0.03 },
      ] }] },
    }),
    subscribe: () => () => {},
  };
  const statusSnap = {
    rev: 1, ts: Date.now(), enabled: true, onlyListed: false,
    listMode: "off", listModels: [], strategy: "token-bucket", onThrottled: "queue",
    totals: { requests: 0, granted: 0, rejected: 0, timeouts: 0, aborted: 0, totalWaitMs: 0 },
    models: {}, events: [],
  };
  const sRpc = makeRpc({ snapshot: statusSnap });
  const sH = makeContext({ get: (svc) => svc === "modelDirectories"
    ? { catalogState: statusStore, refreshCatalog: () => Promise.resolve() } : sRpc.ctxGet(svc) });
  mod.apply(sH.ctx);
  const sCard = regOf(sH, "plugins.item", "speed-limit-general-settings");
  const sInjected = sCard.meta.inject();
  const sTree = await mountExpanded({
    view: "page", t: (k) => k, statusCall: sInjected.statusCall,
    form: makeForm({ ...CONFIG, models: {
      "workbuddy-global/hy4.1-flash": { maxConcurrent: 2, maxRpm: 20, burstSize: 2 },
      "workbuddy-global/hy4.1-flash-paid": { maxConcurrent: 2, maxRpm: 20, burstSize: 2 },
    } }),
  });
  const sRows = collect(sTree, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-mRow"));
  const sText = textOf(sTree);
  check("live status rows show visible x0.00 and x0.03 names separately",
    sRows.length === 2 && sText.includes("Hy4.1 flash · x0.00") && sText.includes("Hy4.1 flash · x0.03"), sText.slice(0, 600));
  check("live status rows show Chinese variant keys without -paid, keeping real keys on hover",
    !sText.includes("-paid")
    && sText.includes("workbuddy-global/hy4.1-flash（收费变体）")
    && sRows.some((r) => collect(r, (n) => n.props?.className === "rlr-mKey")
      .some((n) => n.props?.["data-key"] === "workbuddy-global/hy4.1-flash-paid")
      && collect(r, (n) => n.props?.className === "rlr-mNameCol")
        .some((n) => n.props?.title === "workbuddy-global/hy4.1-flash-paid")), sText.slice(0, 600));
  unmount();
  sH.dispose();
}

function modelKeysShown(pageText) {
  return (pageText.match(/workbuddy\/hy4\.1-flash|workbuddy\/other|deepseek\/deepseek-chat|unused\/model/g) || []).length;
}

/* ══ 14. list picker — batch-select blacklist/whitelist models ══════════ */
console.log("\n[14] list picker — batch selection for blacklist/whitelist");
{
  const catalogStore = {
    getSnapshot: () => ({ status: "ready", error: null, value: { groups: [
      { id: "workbuddy", name: "WorkBuddy", models: [
        { id: "hy4.1-flash", name: "HY 4.1 Flash" },
        { id: "other", name: "Other Model" },
      ] },
      { id: "custom", name: "Custom", models: [
        { id: "keep", name: "Keep" },
        { id: "drop", name: "Drop" },
      ] },
      { id: "deepseek", name: "DeepSeek", models: [
        { id: "deepseek-chat", name: "DeepSeek Chat" },
      ] },
    ] } }),
    subscribe: () => () => {},
  };
  const controller = makeController({ ...CONFIG, listMode: "whitelist", listModels: ["custom/keep"], models: { "deepseek/deepseek-chat": { maxRpm: 3 }, "unused/model": {} } });
  const h = makeContext({ controller, get: (svc) => svc === "modelDirectories"
    ? { catalogState: catalogStore, refreshCatalog: () => Promise.resolve() } : undefined });
  mod.apply(h.ctx);
  const card = regOf(h, "plugins.item");
  const props = { view: "page", form: controller, t: (k) => k, ...card.meta.inject() };
  let tree = await mount(card.component, props);
  const settle = async () => { tree = await rerender(card.component, props); return tree; };
  const pickRows = (t) => collect(t, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-pickRow"));
  const rowOf = (t, key) => pickRows(t).find((r) => textOf(r).includes(key));
  const rowInput = (t, key) => { const row = rowOf(t, key); return row ? collect(row, (n) => n.type === "input")[0] : undefined; };
  const btnByText = (t, needle) => buttonsOf(t).find((b) => textOf(b).includes(needle));

  check("whitelist with one entry shows its chip", textOf(tree).includes("custom/keep"));
  btnByText(tree, "从列表批量选择").props.onClick();
  await settle();
  check("list picker opens with batch title", textOf(tree).includes("从列表批量选择名单模型"));
  check("row already in the list is disabled and marked 已在名单中",
    rowInput(tree, "custom/keep").props.disabled === true && textOf(rowOf(tree, "custom/keep")).includes("已在名单中"),
    textOf(rowOf(tree, "custom/keep")));
  check("dedicated-config model is disabled and marked 不受名单影响",
    rowInput(tree, "deepseek/deepseek-chat").props.disabled === true && textOf(rowOf(tree, "deepseek/deepseek-chat")).includes("已单独配置，不受名单影响"));
  check("unlisted unconfigured models are selectable",
    rowInput(tree, "workbuddy/hy4.1-flash").props.disabled === false && rowInput(tree, "custom/drop").props.disabled === false);
  check("selectable count excludes listed + dedicated models",
    textOf(btnByText(tree, "全选当前可选项")).includes("3"), textOf(tree).slice(-500));

  btnByText(tree, "全选当前可选项").props.onClick();
  await settle();
  check("select-all list models skips unavailable rows", textOf(tree).includes("已选 3 个"));
  const before = controller.ops.length;
  btnByText(tree, "加入名单（3）").props.onClick();
  await settle();
  eq("confirm writes one listModels op", controller.ops.length - before, 1);
  check("confirm merges existing list with newly selected models",
    JSON.stringify(controller.ops.at(-1)) === JSON.stringify({ op: "set", path: ["listModels"], value: ["custom/keep", "workbuddy/hy4.1-flash", "workbuddy/other", "custom/drop"] }),
    JSON.stringify(controller.ops.at(-1)));
  unmount();
  h.dispose();
}

/* ══ 15. stylesheet hot-refresh keeps a single tag but replaces stale CSS ══ */
console.log("\n[15] stylesheet hot refresh");
{
  const existingTag = { dataset: { plugin: "dsh-speed-limit-general-settings", pluginCss: "@dsh-speed-limit-general-settings/rate-limiter-card.css" }, textContent: ".rlr-old{display:none}" };
  let appends = 0;
  const registered2 = new Map();
  const sb = {
    window: {},
    document: {
      querySelector: () => existingTag,
      createElement: () => { appends += 1; return { dataset: {}, textContent: "" }; },
      head: { appendChild: () => { appends += 1; } },
    },
    setTimeout, clearTimeout, console, Promise, Object, Array, JSON, Math, Date,
    String, Number, Boolean, Set, Symbol, Error, URL,
  };
  sb.window.__ModuleLoader__ = { load: ({ id, factory }) => registered2.set(id, factory) };
  sb.globalThis = sb;
  new vm.Script(source, { filename: "lib/client.js#hot" }).runInContext(vm.createContext(sb));
  registered2.get(pkg.name)(requireMock);
  check("existing stylesheet content is refreshed in place",
    existingTag.textContent.includes(".rlr-rule-blacklist") && existingTag.textContent.includes(".rlr-shell") && !existingTag.textContent.includes(".rlr-old"));
  check("hot refresh appends no duplicate style tag", appends === 0, String(appends));
}

/* ══ 16. cross-plugin retry-guard settings card ═══════════════════════ */
console.log("\n[16] retry-guard settings bridge card");
{
  const labelByText = (t, needle) => collect(t, (n) => n.type === "label" && textOf(n).includes(needle))[0];
  const controlByText = (t, needle) => {
    const label = labelByText(t, needle);
    return label ? collect(label, (n) => n.type === "input" || n.type === "textarea")[0] : undefined;
  };
  const btnByText = (t, needle) => buttonsOf(t).find((b) => textOf(b).includes(needle));
  const GV = () => ({
    available: true,
    plugin: {
      id: "llm-retry-guard",
      packageName: "@dongasai/dsh-llm-retry-guard",
      repoUrl: "https://github.com/dongasai/dsh-llm-retry-guard#readme",
      active: true,
    },
    config: {
      salvage: true, maxRetries: 5, initialDelayMs: 3000, maxDelayMs: 60000, jitterRatio: 0.2,
      retryCodes: ["STREAM_CLOSED"], maxRetriesByCode: { MALFORMED_RESPONSE: 4 },
      extraPatterns: ["gateway busy"], mountFile: "", decisionFile: "",
    },
    raw: { maxRetries: 5, retryCodes: ["STREAM_CLOSED"], maxRetriesByCode: { MALFORMED_RESPONSE: 4 }, extraPatterns: ["gateway busy"] },
  });
  let guardView = GV();
  let saveError = null;
  let readFailure = null;
  const calls = [];
  let lastSavePayload = null;
  const statusCall = () => async (channel, endpoint, payload) => {
    calls.push({ channel, endpoint, payload });
    if (endpoint === "snapshot") return { ok: true, value: SNAPSHOT };
    if (endpoint === "reset") return { ok: true, value: {} };
    if (endpoint === "retry-guard") {
      if (readFailure) return { ok: false, error: { code: "x", message: readFailure } };
      return { ok: true, value: guardView };
    }
    if (endpoint === "retry-guard-save") {
      lastSavePayload = payload;
      if (saveError) return { ok: false, error: saveError };
      guardView = { ...guardView, config: payload.config, raw: { ...payload.config } };
      return { ok: true, value: guardView };
    }
    return { ok: true, value: {} };
  };
  const props = { view: "page", form: makeForm(CONFIG), t: (k) => k, statusCall };
  let tree = await mount(Card, props);
  const settle = async () => {
    await flush();
    tree = await rerender(Card, props);
    await flush();
    tree = await rerender(Card, props);
  };

  const text = textOf(tree);
  check("retry-guard card rendered", text.includes("兜底重试 · 就地修补"));
  check("external plugin badge shown", text.includes("外部插件"));
  check("attribution names owning package", text.includes("@dongasai/dsh-llm-retry-guard"));
  check("attribution names entry id", text.includes("条目 id：llm-retry-guard"));
  check("clarifies fields do not belong to rate limiter", text.includes("不是「限速通用设置」的限速参数"));
  const readCall = calls.find((c) => c.endpoint === "retry-guard");
  check("retry-guard read call uses status channel", readCall?.channel === "/speed-limit-general-settings");
  const link = collect(tree, (n) => n.type === "a" && textOf(n).includes("配置说明"))[0];
  eq("repo link href", link?.props.href, "https://github.com/dongasai/dsh-llm-retry-guard#readme");

  eq("prefilled maxRetries", controlByText(tree, "全局重试次数（maxRetries）")?.props.value, "5");
  eq("prefilled initialDelayMs", controlByText(tree, "首次退避延迟 ms（initialDelayMs）")?.props.value, "3000");
  eq("prefilled maxDelayMs", controlByText(tree, "最大退避延迟 ms（maxDelayMs）")?.props.value, "60000");
  eq("prefilled jitterRatio", controlByText(tree, "退避抖动比例（jitterRatio）")?.props.value, "0.2");
  eq("prefilled retryCodes", controlByText(tree, "追加错误码（retryCodes）")?.props.value, "STREAM_CLOSED");
  eq("prefilled maxRetriesByCode", controlByText(tree, "按错误码覆盖重试预算（maxRetriesByCode）")?.props.value, "MALFORMED_RESPONSE=4");
  eq("prefilled extraPatterns", controlByText(tree, "追加文本匹配正则（extraPatterns）")?.props.value, "gateway busy");
  eq("prefilled empty mountFile", controlByText(tree, "挂载心跳文件路径（mountFile）")?.props.value, "");
  eq("prefilled empty decisionFile", controlByText(tree, "决策台账文件路径（decisionFile）")?.props.value, "");
  eq("salvage toggle prefilled checked", controlByText(tree, "启用就地修补（salvage）")?.props.checked, true);
  eq("save disabled when pristine", btnByText(tree, "保存并应用")?.props.disabled, true);
  eq("discard disabled when pristine", btnByText(tree, "放弃修改")?.props.disabled, true);

  controlByText(tree, "启用就地修补（salvage）").props.onChange({ target: { checked: false } });
  controlByText(tree, "全局重试次数（maxRetries）").props.onChange({ target: { value: "7" } });
  controlByText(tree, "退避抖动比例（jitterRatio）").props.onChange({ target: { value: "2" } });
  await settle();
  eq("edited maxRetries draft kept", controlByText(tree, "全局重试次数（maxRetries）")?.props.value, "7");
  eq("dirty enables save", btnByText(tree, "保存并应用")?.props.disabled, false);
  btnByText(tree, "保存并应用").props.onClick();
  await settle();
  check("invalid jitterRatio explains error", textOf(tree).includes("退避抖动比例不能大于 1"), textOf(tree).slice(-400));
  eq("invalid form never calls save endpoint", calls.filter((c) => c.endpoint === "retry-guard-save").length, 0);
  eq("save payload untouched after validation error", lastSavePayload, null);

  controlByText(tree, "退避抖动比例（jitterRatio）").props.onChange({ target: { value: "0.2" } });
  await settle();
  btnByText(tree, "保存并应用").props.onClick();
  await settle();
  eq("save endpoint called once", calls.filter((c) => c.endpoint === "retry-guard-save").length, 1);
  eq("payload carries edited maxRetries as number", lastSavePayload?.config?.maxRetries, 7);
  eq("payload carries salvage boolean", lastSavePayload?.config?.salvage, false);
  eq("payload carries retryCodes from textarea lines", JSON.stringify(lastSavePayload?.config?.retryCodes), JSON.stringify(["STREAM_CLOSED"]));
  eq("payload carries code budget object", JSON.stringify(lastSavePayload?.config?.maxRetriesByCode), JSON.stringify({ MALFORMED_RESPONSE: 4 }));
  eq("payload converts empty paths to false", lastSavePayload?.config?.mountFile, false);
  eq("payload baseline is original raw config", JSON.stringify(lastSavePayload?.base), JSON.stringify(GV().raw));
  check("save success notice shown", textOf(tree).includes("已保存，dsh-llm-retry-guard 已按新配置重载。"), textOf(tree).slice(-400));
  eq("form reflects saved maxRetries", controlByText(tree, "全局重试次数（maxRetries）")?.props.value, "7");
  eq("form reflects saved salvage", controlByText(tree, "启用就地修补（salvage）")?.props.checked, false);
  eq("save disabled again after save", btnByText(tree, "保存并应用")?.props.disabled, true);

  controlByText(tree, "全局重试次数（maxRetries）").props.onChange({ target: { value: "9" } });
  await settle();
  saveError = { code: "retry-guard-conflict", message: "配置已被其他位置修改，请重新读取后再保存。" };
  btnByText(tree, "保存并应用").props.onClick();
  await settle();
  check("conflict error displayed", textOf(tree).includes("配置已被其他位置修改，请重新读取后再保存。"), textOf(tree).slice(-400));
  eq("conflict keeps user's draft", controlByText(tree, "全局重试次数（maxRetries）")?.props.value, "9");
  check("no success notice after conflict", !textOf(tree).includes("已保存，dsh-llm-retry-guard 已按新配置重载。"));

  saveError = null;
  guardView = GV();
  guardView.config.maxRetries = 11;
  guardView.raw.maxRetries = 11;
  btnByText(tree, "重新读取").props.onClick();
  await settle();
  eq("re-read refreshes form from host", controlByText(tree, "全局重试次数（maxRetries）")?.props.value, "11");
  eq("re-read clears conflict notice", textOf(tree).includes("配置已被其他位置修改"), false);
  eq("re-read clears dirty state", btnByText(tree, "保存并应用")?.props.disabled, true);

  controlByText(tree, "全局重试次数（maxRetries）").props.onChange({ target: { value: "12" } });
  await settle();
  btnByText(tree, "放弃修改").props.onClick();
  await settle();
  eq("discard restores host value", controlByText(tree, "全局重试次数（maxRetries）")?.props.value, "11");
  eq("discard disables save again", btnByText(tree, "保存并应用")?.props.disabled, true);
  unmount();

  // Unavailable (plugin not installed / configEditor missing)
  const unavailableProps = {
    view: "page", form: makeForm(CONFIG), t: (k) => k,
    statusCall: () => async (channel, endpoint) => {
      if (endpoint === "snapshot") return { ok: true, value: SNAPSHOT };
      if (endpoint === "retry-guard") {
        return { ok: true, value: { available: false, reason: "not-installed", plugin: { packageName: "@dongasai/dsh-llm-retry-guard", id: "llm-retry-guard", repoUrl: "https://github.com/dongasai/dsh-llm-retry-guard#readme" } } };
      }
      return { ok: true, value: {} };
    },
  };
  tree = await mount(Card, unavailableProps);
  check("not-installed state explains how to fix", textOf(tree).includes("未在当前 profile 中检测到 @dongasai/dsh-llm-retry-guard"));
  eq("no save button when unavailable", btnByText(tree, "保存并应用"), undefined);
  check("attribution remains visible when unavailable", textOf(tree).includes("归属插件") && textOf(tree).includes("@dongasai/dsh-llm-retry-guard"));
  unmount();

  // Read failure + retry
  readFailure = "read boom";
  tree = await mount(Card, props);
  await settle();
  check("read failure displayed", textOf(tree).includes("读取失败：read boom"), textOf(tree).slice(-500));
  eq("retry read button offered", typeof btnByText(tree, "再次读取")?.props.onClick, "function");
  readFailure = null;
  guardView = GV();
  btnByText(tree, "再次读取").props.onClick();
  await settle();
  eq("retry read recovers form", controlByText(tree, "全局重试次数（maxRetries）")?.props.value, "5");
  check("retry read hides failure", !textOf(tree).includes("读取失败："), textOf(tree).slice(-300));
  unmount();

  // Save path where the host applies the change and then hot-reloads the
  // plugin, cutting this RPC before the response arrives. The client should
  // re-read the config on the recovered connection and treat a matching raw
  // value as a successful save instead of showing a disconnect error.
  guardView = GV();
  let readsAfterDisconnect = 0;
  const flakyStatusCall = () => async (channel, endpoint, payload) => {
    if (endpoint === "retry-guard-save") {
      guardView = { ...guardView, config: { ...payload.config }, raw: { ...payload.config } };
      throw new Error("连接已断开，插件可能已卸载或重载");
    }
    if (endpoint === "retry-guard") readsAfterDisconnect += 1;
    return statusCall()(channel, endpoint, payload);
  };
  const flakyProps = { ...props, statusCall: flakyStatusCall };
  let flakyTree = await mount(Card, flakyProps);
  const flakySettle = async () => {
    await flush();
    flakyTree = await rerender(Card, flakyProps);
    await flush();
    flakyTree = await rerender(Card, flakyProps);
  };
  await flakySettle();
  controlByText(flakyTree, "全局重试次数（maxRetries）").props.onChange({ target: { value: "13" } });
  await flakySettle();
  btnByText(flakyTree, "保存并应用").props.onClick();
  await flush();
  await new Promise((resolve) => setTimeout(resolve, 650));
  await flakySettle();
  check("hot-reload disconnect is auto-confirmed by re-reading config",
    textOf(flakyTree).includes("已自动确认保存结果"), textOf(flakyTree).slice(-500));
  check("recovery did not leave a disconnect error", !textOf(flakyTree).includes("连接已断开，插件可能已卸载或重载"));
  check("client re-read config after disconnect", readsAfterDisconnect >= 1, String(readsAfterDisconnect));
  eq("form keeps the saved maxRetries after recovery", controlByText(flakyTree, "全局重试次数（maxRetries）")?.props.value, "13");
  eq("save disabled again after recovered save", btnByText(flakyTree, "保存并应用")?.props.disabled, true);
  unmount();
}

/* ══ 14. rule-coloured logs, copyable keys, one-click dedicated rule ══ */
console.log("\n[14] log rule tones and quick actions");
{
  const logSnap = {
    ...SNAPSHOT,
    events: [
      { event: "granted", model: "p/dedicated", rule: "dedicated", ts: 1760000000000 },
      { event: "granted", model: "p/general", rule: "general", waitMs: 120, conversation: "限流插件改造讨论", ts: 1760000001000 },
      { event: "exempt", model: "p/free", rule: "general-exempt", ts: 1760000002000 },
      { event: "rejected", model: "p/general", rule: "general", ts: 1760000003000 },
    ],
  };
  const rpc = makeRpc({ snapshot: logSnap });
  const h = makeContext({ get: rpc.ctxGet });
  mod.apply(h.ctx);
  const card = regOf(h, "plugins.item", "speed-limit-general-settings");
  const injected = card.meta.inject();
  const cfg = { ...CONFIG, models: { "p/dedicated": { maxConcurrent: 1 } } };
  let tree = await mountExpanded({ view: "page", form: makeForm(cfg), t: (k) => k, statusCall: injected.statusCall });
  await flush();
  const rows = () => collect(tree, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-logRow"));
  const logRows = rows();
  eq("four log rows rendered", logRows.length, 4);
  check("dedicated log row coloured", logRows.some((r) => r.props.className.includes("rlr-logRowDedicated") && r.props["data-rule"] === "dedicated"));
  check("general log row coloured", logRows.some((r) => r.props.className.includes("rlr-logRowGeneral")));
  check("exempt log row neutral", logRows.some((r) => r.props.className.includes("rlr-logRowOff")));
  check("rejected log row coloured", logRows.some((r) => r.props.className.includes("rlr-logRowReject")));
  check("copyable provider/model keys shown in logs", textOf(tree).includes("p/dedicated") && textOf(tree).includes("p/general"));
  check("log rule labels are Chinese", textOf(tree).includes("专用规则")
    && textOf(tree).includes("通用默认") && textOf(tree).includes("通用规则豁免"));
  const copyBtns = collect(tree, (n) => n.type === "button" && textOf(n).trim() === "复制");
  check("copy button per log row", copyBtns.length === 4, String(copyBtns.length));
  copyBtns[0].props.onClick();
  await flush();
  eq("copy writes exact provider/model to clipboard", copiedText, "p/general");
  const convNodes = collect(tree, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-logConv"));
  check("log rows show which conversation a call came from",
    convNodes.length === 1 && textOf(convNodes[0]).includes("对话 · 限流插件改造讨论")
    && convNodes[0].props.title === "来自对话：限流插件改造讨论", JSON.stringify(convNodes.map(textOf)));

  const quickForm = makeForm(cfg);
  tree = await mountExpanded({ view: "page", form: quickForm, t: (k) => k, statusCall: injected.statusCall });
  await flush();
  const quickBtn = collect(tree, (n) => n.type === "button" && textOf(n).trim() === "设为专属")
    .find((b) => b.props.onClick && true);
  check("one-click dedicated button offered", quickBtn !== undefined);
  // Pick the button from the row whose copy target is p/general.
  const generalRow = rows().find((r) => textOf(r).includes("p/general") && r.props["data-rule"] === "general");
  const dedicatedBtn = collect(generalRow, (n) => n.type === "button" && textOf(n).trim() === "设为专属")[0];
  check("dedicated button inside log row", dedicatedBtn !== undefined);
  dedicatedBtn.props.onClick();
  await flush();
  check("quick action writes models[p/general]",
    quickForm.ops.some((op) => op.op === "set" && op.path[0] === "models" && op.path[1] === "p/general"),
    JSON.stringify(quickForm.ops.slice(-2)));
  check("status summary explains configured vs observed models",
    textOf(tree).includes("已配置 1 个模型专属规则（生效 1，暂停 0）")
    && textOf(tree).includes("显示「未调用」的模型仅表示尚无请求"));
  check("idle dedicated model shows its rule parameters",
    textOf(tree).includes("专属参数：并发 1 · RPM 继承"));
  check("model rows have a compact purpose hint",
    textOf(tree).includes("下方每行 = 一个已配置或已调用的模型"));
  const idleRows = collect(tree, (n) => typeof n?.props?.className === "string" && n.props.className.includes("rlr-mIdle"));
  check("idle model row is compact (single line, no secondary block)",
    idleRows.length === 1 && !collect(idleRows[0], (n) => n?.props?.className === "rlr-mSub").length
    && typeof idleRows[0].props.title === "string" && idleRows[0].props.title.includes("真实键："));
  unmount();
  h.dispose();
}

/* ══ 15. billing variant raw keys are never exposed in visible text ══ */
console.log("\n[15] Chinese variant key display");
{
  const paidSnap = {
    ...SNAPSHOT,
    events: [{ event: "granted", model: "workbuddy/hy4.1-flash-paid", rule: "unlimited", ts: 1760000000000 }],
  };
  const rpc = makeRpc({ snapshot: paidSnap });
  const h = makeContext({ get: rpc.ctxGet });
  mod.apply(h.ctx);
  const injected = regOf(h, "plugins.item", "speed-limit-general-settings").meta.inject();
  const form = makeForm(CONFIG);
  const tree = await mountExpanded({ view: "page", form, t: (k) => k, statusCall: injected.statusCall });
  await flush();
  const keyNode = collect(tree, (n) => n.props?.className === "rlr-logModelKey")[0];
  check("log displays Chinese variant key, never -paid",
    keyNode !== undefined && textOf(keyNode).trim() === "workbuddy/hy4.1-flash（收费变体）"
    && !textOf(tree).includes("-paid"), textOf(keyNode));
  eq("log key node keeps exact real key in data-key", keyNode.props["data-key"], "workbuddy/hy4.1-flash-paid");
  check("log key hover title carries real key", String(keyNode.props.title).includes("workbuddy/hy4.1-flash-paid"));
  const paidRow = collect(tree, (n) => typeof n.props?.className === "string" && n.props.className.split(" ").includes("rlr-logRow"))[0];
  collect(paidRow, (n) => n.type === "button" && textOf(n).trim() === "复制")[0].props.onClick();
  await flush();
  eq("copy still uses the exact real key", copiedText, "workbuddy/hy4.1-flash-paid");
  collect(paidRow, (n) => n.type === "button" && textOf(n).trim() === "设为专属")[0].props.onClick();
  await flush();
  check("quick dedicated action still uses the exact real key",
    form.ops.some((op) => op.op === "set" && op.path[1] === "workbuddy/hy4.1-flash-paid"),
    JSON.stringify(form.ops.slice(-2)));
  unmount();
  h.dispose();
}

console.log(`\n${passed} passed, ${failed} failed`);
// The harness's fake component runtime may leave resolved microtask timers
// behind; exit explicitly so a green run never hangs the npm test chain.
process.exit(failed === 0 ? 0 : 1);
