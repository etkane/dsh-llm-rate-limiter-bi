/**
 * Unit tests for the cross-plugin settings bridge to
 * @dongasai/dsh-llm-retry-guard (lib/retry-guard-settings.js).
 *
 * Run: node test-retry-guard-settings.mjs
 *
 * A mock ConfigEditor mimics the framework contract: entries() returns the
 * profile rows, editRow(entry, change) derives the next raw config from the
 * current one, validates, persists and returns only after reconciliation.
 */
import {
  DEFAULT_CODE_BUDGETS,
  PLUGIN_INFO,
  RETRY_GUARD_ID,
  RETRY_GUARD_PACKAGE,
  RETRY_GUARD_REPO,
  deepEqual,
  displayConfig,
  findRetryGuardEntry,
  normalizeRetryGuardInput,
  readRetryGuardView,
  saveRetryGuardConfig,
} from "./lib/retry-guard-settings.js";

let passed = 0;
let failed = 0;
function check(label, cond, detail) {
  if (cond) { passed += 1; console.log(`  \u2713 ${label}`); }
  else { failed += 1; console.log(`  \u2717 ${label}${detail === undefined ? "" : ` — ${detail}`}`); }
}
function eq(label, actual, expected) {
  check(label, actual === expected, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function throws(label, fn, expected) {
  try {
    fn();
    check(label, false, "did not throw");
  } catch (error) {
    const ok = typeof expected === "string" ? String(error.message).includes(expected)
      : expected.test(String(error.message));
    check(label, ok, `message: ${error.message}`);
  }
}
async function rejects(label, fn, expectedCode, expectedMessage) {
  try {
    await fn();
    check(label, false, "did not reject");
  } catch (error) {
    const ok = (expectedCode === undefined || error.code === expectedCode)
      && (expectedMessage === undefined || String(error.message).includes(expectedMessage));
    check(label, ok, `code=${error.code} message=${error.message}`);
  }
}

const VALID = Object.freeze({
  salvage: true,
  maxRetries: 5,
  initialDelayMs: 3000,
  maxDelayMs: 60000,
  jitterRatio: 0.2,
  retryCodes: ["STREAM_CLOSED"],
  maxRetriesByCode: { MALFORMED_RESPONSE: 4 },
  extraPatterns: ["gateway busy"],
  mountFile: false,
  decisionFile: false,
});

function makeEntry(config = {}, overrides = {}) {
  return {
    options: { id: RETRY_GUARD_ID, name: RETRY_GUARD_PACKAGE, config, ...overrides },
    fiber: { state: "active" },
  };
}

function makeEditor(entry = makeEntry()) {
  const calls = [];
  return {
    calls,
    entry,
    entries: () => [entry],
    editRow: async (target, change) => {
      calls.push({ target, change });
      const next = change(target.options.config ?? {}, {});
      target.options.config = next;
    },
  };
}

console.log("\n[1] plugin attribution constants");
{
  eq("id", RETRY_GUARD_ID, "llm-retry-guard");
  eq("package", RETRY_GUARD_PACKAGE, "@dongasai/dsh-llm-retry-guard");
  eq("repo", RETRY_GUARD_REPO, "https://github.com/dongasai/dsh-llm-retry-guard#readme");
  eq("plugin info id", PLUGIN_INFO.id, RETRY_GUARD_ID);
  eq("plugin info package", PLUGIN_INFO.packageName, RETRY_GUARD_PACKAGE);
  eq("built-in malformed-response budget", DEFAULT_CODE_BUDGETS.MALFORMED_RESPONSE, 4);
}

console.log("\n[2] displayConfig fills retry-guard defaults");
{
  const shown = displayConfig({});
  eq("salvage default", shown.salvage, true);
  eq("maxRetries default", shown.maxRetries, 5);
  eq("initialDelayMs default", shown.initialDelayMs, 3000);
  eq("maxDelayMs default", shown.maxDelayMs, 60000);
  eq("jitterRatio default", shown.jitterRatio, 0.2);
  check("retryCodes default []", Array.isArray(shown.retryCodes) && shown.retryCodes.length === 0);
  check("maxRetriesByCode default {} (user overrides only)", deepEqual(shown.maxRetriesByCode, {}));
  check("extraPatterns default []", Array.isArray(shown.extraPatterns) && shown.extraPatterns.length === 0);
  eq("mountFile default ''", shown.mountFile, "");
  eq("decisionFile default ''", shown.decisionFile, "");

  const custom = displayConfig({
    salvage: false, maxRetries: 8, initialDelayMs: 1000, maxDelayMs: 20000, jitterRatio: 0.5,
    retryCodes: ["A", 3, "B"], maxRetriesByCode: { MALFORMED_RESPONSE: 5, BAD: -1, "": 2 },
    extraPatterns: ["x", null], mountFile: "/tmp/mount.json", decisionFile: "/tmp/decision.jsonl",
  });
  eq("salvage custom", custom.salvage, false);
  eq("maxRetries custom", custom.maxRetries, 8);
  eq("initialDelayMs custom", custom.initialDelayMs, 1000);
  eq("maxDelayMs custom", custom.maxDelayMs, 20000);
  eq("jitterRatio custom", custom.jitterRatio, 0.5);
  check("retryCodes filters non-strings", deepEqual(custom.retryCodes, ["A", "B"]));
  check("maxRetriesByCode filters invalid entries", deepEqual(custom.maxRetriesByCode, { MALFORMED_RESPONSE: 5 }));
  check("extraPatterns filters non-strings", deepEqual(custom.extraPatterns, ["x"]));
  eq("mountFile string", custom.mountFile, "/tmp/mount.json");
  eq("decisionFile string", custom.decisionFile, "/tmp/decision.jsonl");

  const bad = displayConfig({ maxRetries: "oops", initialDelayMs: null, mountFile: false });
  eq("malformed maxRetries falls back", bad.maxRetries, 5);
  eq("malformed initialDelayMs falls back", bad.initialDelayMs, 3000);
  eq("false mountFile displays as empty", bad.mountFile, "");
  check("null input tolerated", deepEqual(displayConfig(null).maxRetries, 5));
}

console.log("\n[3] normalizeRetryGuardInput validation");
{
  const normalized = normalizeRetryGuardInput({
    ...VALID,
    retryCodes: [" STREAM_CLOSED ", "STREAM_CLOSED", "RATE_LIMIT"],
    maxRetriesByCode: { " MALFORMED_RESPONSE ": 4 },
    extraPatterns: ["a", "a", "b.*"],
  });
  eq("salvage", normalized.salvage, true);
  eq("maxRetries", normalized.maxRetries, 5);
  eq("initialDelayMs", normalized.initialDelayMs, 3000);
  eq("maxDelayMs", normalized.maxDelayMs, 60000);
  eq("jitterRatio", normalized.jitterRatio, 0.2);
  check("retryCodes trimmed, deduped, empties dropped", deepEqual(normalized.retryCodes, ["STREAM_CLOSED", "RATE_LIMIT"]));
  check("maxRetriesByCode keys trimmed", deepEqual(normalized.maxRetriesByCode, { MALFORMED_RESPONSE: 4 }));
  check("extraPatterns deduped", deepEqual(normalized.extraPatterns, ["a", "b.*"]));
  eq("mountFile false stays false", normalized.mountFile, false);
  eq("decisionFile false stays false", normalized.decisionFile, false);
  eq("exactly the ten known fields", Object.keys(normalized).join(","),
    "salvage,maxRetries,initialDelayMs,maxDelayMs,jitterRatio,retryCodes,maxRetriesByCode,extraPatterns,mountFile,decisionFile");

  const withPaths = normalizeRetryGuardInput({ ...VALID, mountFile: "/x/mount.json", decisionFile: "/x/dec.ndjson" });
  eq("mountFile string kept", withPaths.mountFile, "/x/mount.json");
  eq("decisionFile string kept", withPaths.decisionFile, "/x/dec.ndjson");
  eq("null mountFile disables", normalizeRetryGuardInput({ ...VALID, mountFile: null }).mountFile, false);
  eq("empty decisionFile disables", normalizeRetryGuardInput({ ...VALID, decisionFile: "" }).decisionFile, false);

  throws("input must be an object", () => normalizeRetryGuardInput(null), "配置必须是对象");
  throws("salvage must be boolean", () => normalizeRetryGuardInput({ ...VALID, salvage: "yes" }), "salvage 必须是布尔值");
  throws("maxRetries non-negative integer", () => normalizeRetryGuardInput({ ...VALID, maxRetries: -1 }), "maxRetries 必须是非负整数");
  throws("maxRetries rejects float", () => normalizeRetryGuardInput({ ...VALID, maxRetries: 1.5 }), "maxRetries 必须是非负整数");
  throws("initialDelayMs must be > 0", () => normalizeRetryGuardInput({ ...VALID, initialDelayMs: 0 }), "initialDelayMs 必须是");
  throws("initialDelayMs max bound", () => normalizeRetryGuardInput({ ...VALID, initialDelayMs: 3600001 }), "initialDelayMs 必须是");
  throws("maxDelayMs must be > 0", () => normalizeRetryGuardInput({ ...VALID, maxDelayMs: -1 }), "maxDelayMs 必须是");
  throws("initialDelayMs <= maxDelayMs", () => normalizeRetryGuardInput({ ...VALID, initialDelayMs: 5000, maxDelayMs: 1000 }), "initialDelayMs 不能大于 maxDelayMs");
  throws("jitterRatio lower bound", () => normalizeRetryGuardInput({ ...VALID, jitterRatio: -0.1 }), "jitterRatio 必须在 [0, 1] 内");
  throws("jitterRatio upper bound", () => normalizeRetryGuardInput({ ...VALID, jitterRatio: 1.1 }), "jitterRatio 必须在 [0, 1] 内");
  throws("retryCodes must be string array", () => normalizeRetryGuardInput({ ...VALID, retryCodes: "STREAM" }), "retryCodes 必须是");
  throws("retryCodes rejects empty items", () => normalizeRetryGuardInput({ ...VALID, retryCodes: [""] }), "retryCodes 必须是");
  throws("budget must be object", () => normalizeRetryGuardInput({ ...VALID, maxRetriesByCode: [] }), "maxRetriesByCode 必须是");
  throws("budget code non-empty", () => normalizeRetryGuardInput({ ...VALID, maxRetriesByCode: { "": 1 } }), "maxRetriesByCode 的键必须是非空失败码");
  throws("budget non-negative integer", () => normalizeRetryGuardInput({ ...VALID, maxRetriesByCode: { A: 1.5 } }), "必须是非负整数");
  throws("budget cannot exceed global maxRetries", () => normalizeRetryGuardInput({ ...VALID, maxRetriesByCode: { A: 6 } }), "超过全局 maxRetries = 5");
  throws("extraPatterns must be string array", () => normalizeRetryGuardInput({ ...VALID, extraPatterns: [null] }), "extraPatterns 必须是");
  throws("invalid regex rejected", () => normalizeRetryGuardInput({ ...VALID, extraPatterns: ["("] }), "extraPatterns 中的正则无效");
  throws("mountFile wrong type", () => normalizeRetryGuardInput({ ...VALID, mountFile: 42 }), "mountFile 必须是非空字符串路径");
  throws("decisionFile whitespace-only rejected", () => normalizeRetryGuardInput({ ...VALID, decisionFile: "   " }), "decisionFile 必须是非空字符串路径");
}

console.log("\n[4] deepEqual");
{
  check("primitives", deepEqual(1, 1) && !deepEqual(1, "1"));
  check("objects ignore key order", deepEqual({ a: 1, b: [2, { c: 3 }] }, { b: [2, { c: 3 }], a: 1 }));
  check("detects missing keys", !deepEqual({ a: 1 }, { a: 1, b: 2 }));
  check("detects array order", !deepEqual([1, 2], [2, 1]));
}

console.log("\n[5] readRetryGuardView states");
{
  check("no editor -> unavailable", deepEqual(readRetryGuardView(null), {
    available: false, reason: "editor-unavailable", plugin: PLUGIN_INFO,
  }));
  check("editor without editRow -> unavailable", readRetryGuardView({ entries: () => [] }).reason === "editor-unavailable");

  const emptyEditor = { entries: () => [], editRow: async () => {} };
  check("missing entry -> not-installed", deepEqual(readRetryGuardView(emptyEditor), {
    available: false, reason: "not-installed", plugin: PLUGIN_INFO,
  }));

  const raw = { maxRetries: 7, retryCodes: ["X"] };
  const editor = makeEditor(makeEntry(raw));
  const view = readRetryGuardView(editor);
  eq("available", view.available, true);
  eq("plugin id", view.plugin.id, RETRY_GUARD_ID);
  eq("plugin package", view.plugin.packageName, RETRY_GUARD_PACKAGE);
  eq("plugin repo", view.plugin.repoUrl, RETRY_GUARD_REPO);
  eq("plugin active from fiber", view.plugin.active, true);
  eq("display maxRetries", view.config.maxRetries, 7);
  eq("display default initialDelayMs", view.config.initialDelayMs, 3000);
  check("raw is a detached copy", deepEqual(view.raw, raw) && view.raw !== raw);
  view.raw.maxRetries = 99;
  eq("mutating view.raw does not touch entry", editor.entry.options.config.maxRetries, 7);

  const nameMatch = { entries: () => [{ options: { id: "other", name: RETRY_GUARD_PACKAGE, config: {} }, fiber: null }], editRow: async () => {} };
  check("entry matched by package name", findRetryGuardEntry(nameMatch) !== undefined);
  const suffixMatch = { entries: () => [{ options: { id: "x", name: "foo/dsh-llm-retry-guard" } }] };
  check("entry matched by module suffix", findRetryGuardEntry(suffixMatch) !== undefined);
  const configurationFallback = {
    entries: () => { throw new Error("no entries"); },
    configuration: () => [{ entry: makeEntry() }],
  };
  check("falls back to configuration() rows", findRetryGuardEntry(configurationFallback) !== undefined);
  const inactive = makeEditor(makeEntry({}, {}));
  inactive.entry.fiber = null;
  eq("inactive plugin flagged", readRetryGuardView(inactive).plugin.active, false);
  const activeFlag = makeEditor(makeEntry({}, {}));
  activeFlag.entry.fiber = undefined;
  activeFlag.entry.active = true;
  eq("active flag fallback", readRetryGuardView(activeFlag).plugin.active, true);
  eq("raw config non-object treated as {}", deepEqual(readRetryGuardView(makeEditor({ options: { id: RETRY_GUARD_ID, config: null } })).raw, {}), true);
}

console.log("\n[6] saveRetryGuardConfig rejects invalid input before editing");
{
  const editor = makeEditor(makeEntry({ maxRetries: 5 }));
  await rejects("no editor -> unavailable", () => saveRetryGuardConfig(null, { config: VALID, base: {} }), "retry-guard-unavailable");
  const noEntry = { entries: () => [], editRow: async () => { throw new Error("must not run"); } };
  await rejects("missing plugin -> not-installed", () => saveRetryGuardConfig(noEntry, { config: VALID, base: {} }), "retry-guard-not-installed");
  await rejects("payload must be object", () => saveRetryGuardConfig(editor, null), "speed-limit-general-settings/retry-guard-invalid");
  await rejects("base required", () => saveRetryGuardConfig(editor, { config: VALID }), "speed-limit-general-settings/retry-guard-invalid", "缺少配置基线");
  await rejects("invalid config never reaches editRow", () => saveRetryGuardConfig(editor, { config: { ...VALID, jitterRatio: 2 }, base: { maxRetries: 5 } }), "speed-limit-general-settings/retry-guard-invalid", "jitterRatio 必须在 [0, 1] 内");
  eq("editRow not called on validation failure", editor.calls.length, 0);
  eq("entry config unchanged", editor.entry.options.config.maxRetries, 5);
}

console.log("\n[7] saveRetryGuardConfig conflict detection");
{
  const editor = makeEditor(makeEntry({ maxRetries: 5 }));
  await rejects("stale base is rejected", () => saveRetryGuardConfig(editor, { config: { ...VALID, maxRetries: 6 }, base: { maxRetries: 4 } }), "retry-guard-conflict", "配置已被其他位置修改");
  eq("conflict happened inside editRow", editor.calls.length, 1);
  eq("entry config unchanged after conflict", editor.entry.options.config.maxRetries, 5);
  let error;
  try {
    await saveRetryGuardConfig(editor, { config: { ...VALID, maxRetries: 6 }, base: { maxRetries: 5 } });
  } catch (caught) { error = caught; }
  check("current config is valid base and saves", error === undefined);
  eq("saved maxRetries", editor.entry.options.config.maxRetries, 6);
  eq("saved initialDelayMs default made explicit", editor.entry.options.config.initialDelayMs, 3000);
}

console.log("\n[8] saveRetryGuardConfig success and returned view");
{
  const editor = makeEditor(makeEntry({ maxRetries: 5, mountFile: "/old/path" }));
  const next = {
    ...VALID,
    salvage: false,
    maxRetries: 8,
    initialDelayMs: 1500,
    maxDelayMs: 30000,
    jitterRatio: 0.1,
    retryCodes: ["STREAM_CLOSED"],
    maxRetriesByCode: { MALFORMED_RESPONSE: 4, RATE_LIMIT: 2 },
    extraPatterns: ["gateway busy"],
    mountFile: false,
    decisionFile: "/var/log/rg.ndjson",
  };
  const view = await saveRetryGuardConfig(editor, { config: next, base: { maxRetries: 5, mountFile: "/old/path" } });
  eq("editRow called once", editor.calls.length, 1);
  eq("targeted entry is the retry-guard row", editor.calls[0].target, editor.entry);
  const saved = editor.entry.options.config;
  eq("saved salvage", saved.salvage, false);
  eq("saved maxRetries", saved.maxRetries, 8);
  eq("saved initialDelayMs", saved.initialDelayMs, 1500);
  eq("saved maxDelayMs", saved.maxDelayMs, 30000);
  eq("saved jitterRatio", saved.jitterRatio, 0.1);
  check("saved retryCodes", deepEqual(saved.retryCodes, ["STREAM_CLOSED"]));
  check("saved maxRetriesByCode", deepEqual(saved.maxRetriesByCode, { MALFORMED_RESPONSE: 4, RATE_LIMIT: 2 }));
  check("saved extraPatterns", deepEqual(saved.extraPatterns, ["gateway busy"]));
  eq("saved mountFile false", saved.mountFile, false);
  eq("saved decisionFile", saved.decisionFile, "/var/log/rg.ndjson");
  eq("returned view available", view.available, true);
  eq("returned mountFile displayed empty", view.config.mountFile, "");
  eq("returned maxRetries", view.raw.maxRetries, 8);
  check("returned raw detached from entry", view.raw !== saved);
}

console.log("\n[9] editor error propagation");
{
  const editor = makeEditor(makeEntry({ maxRetries: 5 }));
  editor.editRow = async () => {
    const error = new Error("retry-guard reload failed");
    error.code = "config-rejected";
    throw error;
  };
  await rejects("editor error surfaces code and message", () => saveRetryGuardConfig(editor, { config: VALID, base: { maxRetries: 5 } }), "config-rejected", "retry-guard reload failed");
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
