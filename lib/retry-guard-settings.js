/**
 * Bridge between this plugin's settings UI and @dongasai/dsh-llm-retry-guard.
 *
 * The retry-guard plugin ships no browser UI and no schema form. Its real
 * configuration lives in the DSH profile patch and is validated by its own
 * `resolveConfig`. We therefore never read or write cordis.patch.yml directly:
 * every read comes from the profile entry and every write goes through the
 * framework's `configEditor.editRow()`, which persists, validates and reloads
 * the target plugin through the normal Loader path.
 *
 * This module is deliberately independent of the host runtime so it can be
 * driven by a mock editor in the test suite.
 */

const RETRY_GUARD_ID = "llm-retry-guard";
const RETRY_GUARD_PACKAGE = "@dongasai/dsh-llm-retry-guard";
const RETRY_GUARD_REPO = "https://github.com/dongasai/dsh-llm-retry-guard#readme";
const MAX_SAFE_DELAY_MS = 60 * 60 * 1000;
const DEFAULT_CODE_BUDGETS = Object.freeze({ MALFORMED_RESPONSE: 4 });

const PLUGIN_INFO = Object.freeze({
  id: RETRY_GUARD_ID,
  packageName: RETRY_GUARD_PACKAGE,
  repoUrl: RETRY_GUARD_REPO,
});

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function codedError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function fail(message) {
  throw codedError("speed-limit-general-settings/retry-guard-invalid", `llm-retry-guard: ${message}`);
}

function listEntries(editor) {
  if (typeof editor?.entries === "function") {
    try {
      const entries = editor.entries();
      if (Array.isArray(entries)) return entries;
    } catch {
      // Fall through to configuration() below.
    }
  }
  if (typeof editor?.configuration === "function") {
    const rows = editor.configuration();
    if (Array.isArray(rows)) return rows.map((row) => row?.entry).filter(Boolean);
  }
  return [];
}

function matchesRetryGuard(entry) {
  const options = entry?.options;
  if (!isRecord(options)) return false;
  return options.id === RETRY_GUARD_ID
    || options.name === RETRY_GUARD_PACKAGE
    || (typeof options.name === "string" && options.name.endsWith("/dsh-llm-retry-guard"));
}

/** Find the active profile row of dsh-llm-retry-guard, or undefined. */
function findRetryGuardEntry(editor) {
  try {
    return listEntries(editor).find(matchesRetryGuard);
  } catch {
    return undefined;
  }
}

function rawConfigOf(entry) {
  const raw = entry?.options?.config;
  return isRecord(raw) ? raw : {};
}

/**
 * Form-friendly effective values shown in the UI. Missing or malformed raw
 * fields fall back to retry-guard's documented defaults so the form is always
 * editable; `raw` is returned separately and is what conflict detection uses.
 */
function displayConfig(raw) {
  const config = isRecord(raw) ? raw : {};
  const maxRetries = Number.isSafeInteger(config.maxRetries) && config.maxRetries >= 0 ? config.maxRetries : 5;
  const finite = (value, fallback) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
  const strings = (value) => (Array.isArray(value) ? value.filter((item) => typeof item === "string") : []);
  if (!isRecord(config.maxRetriesByCode)) {
    return {
      salvage: typeof config.salvage === "boolean" ? config.salvage : true,
      maxRetries,
      initialDelayMs: finite(config.initialDelayMs, 3000),
      maxDelayMs: finite(config.maxDelayMs, 60000),
      jitterRatio: finite(config.jitterRatio, 0.2),
      retryCodes: strings(config.retryCodes),
      maxRetriesByCode: {},
      extraPatterns: strings(config.extraPatterns),
      mountFile: typeof config.mountFile === "string" ? config.mountFile : "",
      decisionFile: typeof config.decisionFile === "string" ? config.decisionFile : "",
    };
  }
  return {
    salvage: typeof config.salvage === "boolean" ? config.salvage : true,
    maxRetries,
    initialDelayMs: finite(config.initialDelayMs, 3000),
    maxDelayMs: finite(config.maxDelayMs, 60000),
    jitterRatio: finite(config.jitterRatio, 0.2),
    retryCodes: strings(config.retryCodes),
    maxRetriesByCode: Object.fromEntries(
      Object.entries(config.maxRetriesByCode)
        .filter(([code, budget]) => typeof code === "string" && code.length > 0 && Number.isSafeInteger(budget) && budget >= 0),
    ),
    extraPatterns: strings(config.extraPatterns),
    mountFile: typeof config.mountFile === "string" ? config.mountFile : "",
    decisionFile: typeof config.decisionFile === "string" ? config.decisionFile : "",
  };
}

/**
 * Validate and normalize the payload coming from the browser form.
 * Rules mirror @dongasai/dsh-llm-retry-guard resolveConfig so users get the
 * same bounds; the target plugin still re-validates on reload.
 */
function normalizeRetryGuardInput(input) {
  if (!isRecord(input)) fail("配置必须是对象");
  const {
    salvage,
    maxRetries,
    initialDelayMs,
    maxDelayMs,
    jitterRatio,
    retryCodes,
    maxRetriesByCode,
    extraPatterns,
    mountFile,
    decisionFile,
  } = input;

  if (typeof salvage !== "boolean") fail("salvage 必须是布尔值（默认 true）");
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0) fail("maxRetries 必须是非负整数");
  if (typeof initialDelayMs !== "number" || !Number.isFinite(initialDelayMs) || initialDelayMs <= 0 || initialDelayMs > MAX_SAFE_DELAY_MS) {
    fail(`initialDelayMs 必须是 (0, ${MAX_SAFE_DELAY_MS}] 内的有限数`);
  }
  if (typeof maxDelayMs !== "number" || !Number.isFinite(maxDelayMs) || maxDelayMs <= 0 || maxDelayMs > MAX_SAFE_DELAY_MS) {
    fail(`maxDelayMs 必须是 (0, ${MAX_SAFE_DELAY_MS}] 内的有限数`);
  }
  if (initialDelayMs > maxDelayMs) fail("initialDelayMs 不能大于 maxDelayMs");
  if (typeof jitterRatio !== "number" || !Number.isFinite(jitterRatio) || jitterRatio < 0 || jitterRatio > 1) {
    fail("jitterRatio 必须在 [0, 1] 内");
  }

  if (!Array.isArray(retryCodes) || retryCodes.some((code) => typeof code !== "string" || code.length === 0)) {
    fail("retryCodes 必须是失败码字符串数组");
  }
  const codes = [...new Set(retryCodes.map((code) => code.trim()).filter(Boolean))];

  if (!isRecord(maxRetriesByCode)) fail("maxRetriesByCode 必须是「失败码 → 次数」对象");
  const budgets = {};
  for (const [code, budget] of Object.entries(maxRetriesByCode)) {
    const trimmed = code.trim();
    if (trimmed.length === 0) fail("maxRetriesByCode 的键必须是非空失败码");
    if (!Number.isSafeInteger(budget) || budget < 0) fail(`maxRetriesByCode["${trimmed}"] 必须是非负整数`);
    if (budget > maxRetries) fail(`maxRetriesByCode["${trimmed}"] = ${budget} 超过全局 maxRetries = ${maxRetries}（按码只能更保守）`);
    budgets[trimmed] = budget;
  }

  if (!Array.isArray(extraPatterns) || extraPatterns.some((pattern) => typeof pattern !== "string" || pattern.length === 0)) {
    fail("extraPatterns 必须是正则源码字符串数组");
  }
  for (const pattern of extraPatterns) {
    try {
      new RegExp(pattern, "i");
    } catch (error) {
      fail(`extraPatterns 中的正则无效：${pattern}（${error instanceof Error ? error.message : String(error)}）`);
    }
  }

  const path = (value, field) => {
    if (value === false || value === undefined || value === null || value === "") return false;
    if (typeof value !== "string" || value.trim().length === 0) fail(`${field} 必须是非空字符串路径（或 false 关闭）`);
    return value;
  };

  return {
    salvage,
    maxRetries,
    initialDelayMs,
    maxDelayMs,
    jitterRatio,
    retryCodes: codes,
    maxRetriesByCode: budgets,
    extraPatterns: [...new Set(extraPatterns)],
    mountFile: path(mountFile, "mountFile"),
    decisionFile: path(decisionFile, "decisionFile"),
  };
}

function deepEqual(left, right) {
  if (left === right) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    return left.every((item, index) => deepEqual(item, right[index]));
  }
  if (isRecord(left) && isRecord(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]));
  }
  return false;
}

/**
 * Read the current retry-guard configuration through configEditor.
 * @param {object | null | undefined} editor - DSH configEditor service.
 */
function readRetryGuardView(editor) {
  if (!editor || typeof editor.editRow !== "function") {
    return { available: false, reason: "editor-unavailable", plugin: { ...PLUGIN_INFO } };
  }
  const entry = findRetryGuardEntry(editor);
  if (!entry) {
    return { available: false, reason: "not-installed", plugin: { ...PLUGIN_INFO } };
  }
  const raw = rawConfigOf(entry);
  return {
    available: true,
    plugin: { ...PLUGIN_INFO, active: Boolean(entry.fiber || entry.active) },
    config: displayConfig(raw),
    raw: JSON.parse(JSON.stringify(raw)),
  };
}

/**
 * Validate, persist and hot-reload the retry-guard configuration.
 * @param {object | null | undefined} editor - DSH configEditor service.
 * @param {{ config: object, base: object }} payload - form values plus the raw
 *   configuration the user saw when opening the form (for conflict detection).
 */
async function saveRetryGuardConfig(editor, payload) {
  if (!editor || typeof editor.editRow !== "function") {
    throw codedError("retry-guard-unavailable", "当前 DSH 未提供 configEditor 服务，无法修改 dsh-llm-retry-guard 的配置。");
  }
  const entry = findRetryGuardEntry(editor);
  if (!entry) {
    throw codedError("retry-guard-not-installed", "未在当前 profile 中检测到 @dongasai/dsh-llm-retry-guard，请先安装并启用该插件。");
  }
  if (!isRecord(payload) || !isRecord(payload.config)) {
    throw codedError("speed-limit-general-settings/retry-guard-invalid", "llm-retry-guard: 配置必须是对象");
  }
  if (!isRecord(payload.base)) {
    throw codedError("speed-limit-general-settings/retry-guard-invalid", "缺少配置基线，请重新读取后再保存。");
  }
  const normalized = normalizeRetryGuardInput(payload.config);
  let conflict = false;
  try {
    await editor.editRow(entry, (current) => {
      if (!deepEqual(current, payload.base)) {
        conflict = true;
        throw codedError("retry-guard-conflict", "配置已被其他位置修改，请重新读取后再保存。");
      }
      return { ...normalized };
    });
  } catch (error) {
    if (conflict || error?.code === "retry-guard-conflict") {
      throw codedError("retry-guard-conflict", "配置已被其他位置修改，请重新读取后再保存。");
    }
    throw error;
  }
  const next = readRetryGuardView(editor);
  if (next.available) {
    next.config = displayConfig(normalized);
    next.raw = JSON.parse(JSON.stringify(normalized));
  }
  return next;
}

export {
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
};
