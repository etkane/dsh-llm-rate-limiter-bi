/**
 * Bridge between this plugin's settings UI and `dsh-auto-retry`.
 *
 * `dsh-auto-retry` is a host-only resilience plugin without its own browser UI.
 * Its configuration lives in the DSH profile patch row (`id: auto-retry`,
 * `name: dsh-auto-retry`) and its own `resolveOptions()` supplies the defaults
 * and bounds. We never touch cordis.patch.yml directly: reads come from the
 * profile entry and writes go through DSH's `configEditor.editRow()`, which
 * persists, validates and reloads the target plugin through the normal Loader.
 *
 * This module has no host runtime dependency so a mock editor drives it in
 * tests exactly as real DSH drives it in production.
 */
import { deepEqual } from "./retry-guard-settings.js";

const AUTO_RETRY_ID = "auto-retry";
const AUTO_RETRY_PACKAGE = "dsh-auto-retry";
const AUTO_RETRY_REPO = "https://github.com/Mark930209/GoDSH/tree/main/plugins/auto-retry";

const PLUGIN_INFO = Object.freeze({
  id: AUTO_RETRY_ID,
  packageName: AUTO_RETRY_PACKAGE,
  repoUrl: AUTO_RETRY_REPO,
});

/** Defaults mirror dsh-auto-retry@1.0.2 resolveOptions(). */
const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  maxRequestRetries: 6,
  initialRetryDelayMs: 2000,
  maxRetryDelayMs: 60000,
  jitterRatio: 0.2,
  resumeAfterFailure: true,
  maxConsecutiveResumes: 5,
  initialResumeDelayMs: 5000,
  maxResumeDelayMs: 120000,
  pauseOnUserInput: true,
  continuationPrompt: "",
});

const LIMITS = Object.freeze({
  maxRequestRetries: [0, 50],
  initialRetryDelayMs: [0, 600000],
  maxRetryDelayMs: [0, 3600000],
  maxConsecutiveResumes: [0, 100],
  initialResumeDelayMs: [0, 3600000],
  maxResumeDelayMs: [0, 7200000],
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
  throw codedError("speed-limit-general-settings/auto-retry-invalid", `auto-retry: ${message}`);
}

function listEntries(editor) {
  if (typeof editor?.entries === "function") {
    try {
      const entries = editor.entries();
      if (Array.isArray(entries)) return entries;
    } catch {
      // Fall through to configuration().
    }
  }
  if (typeof editor?.configuration === "function") {
    const rows = editor.configuration();
    if (Array.isArray(rows)) return rows.map((row) => row?.entry).filter(Boolean);
  }
  return [];
}

function matchesAutoRetry(entry) {
  const options = entry?.options;
  if (!isRecord(options)) return false;
  return options.id === AUTO_RETRY_ID
    || options.name === AUTO_RETRY_PACKAGE
    || (typeof options.name === "string" && options.name.endsWith("/dsh-auto-retry"));
}

/** Find the active profile row of dsh-auto-retry, or undefined. */
function findAutoRetryEntry(editor) {
  try {
    return listEntries(editor).find(matchesAutoRetry);
  } catch {
    return undefined;
  }
}

function rawConfigOf(entry) {
  const raw = entry?.options?.config;
  return isRecord(raw) ? raw : {};
}

/** Form-friendly effective values; missing fields fall back to plugin defaults. */
function displayConfig(raw) {
  const config = isRecord(raw) ? raw : {};
  const bool = (key) => (typeof config[key] === "boolean" ? config[key] : DEFAULT_CONFIG[key]);
  const int = (key) => {
    const value = config[key];
    const [min, max] = LIMITS[key];
    return Number.isSafeInteger(value) && value >= min && value <= max ? value : DEFAULT_CONFIG[key];
  };
  const ratio = typeof config.jitterRatio === "number" && Number.isFinite(config.jitterRatio)
    && config.jitterRatio >= 0 && config.jitterRatio <= 1 ? config.jitterRatio : DEFAULT_CONFIG.jitterRatio;
  return {
    enabled: bool("enabled"),
    maxRequestRetries: int("maxRequestRetries"),
    initialRetryDelayMs: int("initialRetryDelayMs"),
    maxRetryDelayMs: int("maxRetryDelayMs"),
    jitterRatio: ratio,
    resumeAfterFailure: bool("resumeAfterFailure"),
    maxConsecutiveResumes: int("maxConsecutiveResumes"),
    initialResumeDelayMs: int("initialResumeDelayMs"),
    maxResumeDelayMs: int("maxResumeDelayMs"),
    pauseOnUserInput: bool("pauseOnUserInput"),
    continuationPrompt: typeof config.continuationPrompt === "string" ? config.continuationPrompt : "",
  };
}

/** Validate browser form values against dsh-auto-retry's documented bounds. */
function normalizeAutoRetryInput(input) {
  if (!isRecord(input)) fail("配置必须是对象");
  const bool = (key) => {
    if (typeof input[key] !== "boolean") fail(`${key} 必须是布尔值`);
    return input[key];
  };
  const int = (key) => {
    const [min, max] = LIMITS[key];
    const value = input[key];
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      fail(`${key} 必须是 [${min}, ${max}] 内的整数`);
    }
    return value;
  };
  const jitterRatio = input.jitterRatio;
  if (typeof jitterRatio !== "number" || !Number.isFinite(jitterRatio) || jitterRatio < 0 || jitterRatio > 1) {
    fail("jitterRatio 必须在 [0, 1] 内");
  }
  if (typeof input.continuationPrompt !== "string") fail("continuationPrompt 必须是字符串");

  const initialRetryDelayMs = int("initialRetryDelayMs");
  const maxRetryDelayMs = int("maxRetryDelayMs");
  if (initialRetryDelayMs > maxRetryDelayMs) fail("initialRetryDelayMs 不能大于 maxRetryDelayMs");
  const initialResumeDelayMs = int("initialResumeDelayMs");
  const maxResumeDelayMs = int("maxResumeDelayMs");
  if (initialResumeDelayMs > maxResumeDelayMs) fail("initialResumeDelayMs 不能大于 maxResumeDelayMs");

  return {
    enabled: bool("enabled"),
    maxRequestRetries: int("maxRequestRetries"),
    initialRetryDelayMs,
    maxRetryDelayMs,
    jitterRatio,
    resumeAfterFailure: bool("resumeAfterFailure"),
    maxConsecutiveResumes: int("maxConsecutiveResumes"),
    initialResumeDelayMs,
    maxResumeDelayMs,
    pauseOnUserInput: bool("pauseOnUserInput"),
    continuationPrompt: input.continuationPrompt,
  };
}

/** Read the current auto-retry configuration through configEditor. */
function readAutoRetryView(editor) {
  if (!editor || typeof editor.editRow !== "function") {
    return { available: false, reason: "editor-unavailable", plugin: { ...PLUGIN_INFO } };
  }
  const entry = findAutoRetryEntry(editor);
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

/** Validate, persist and hot-reload the auto-retry configuration. */
async function saveAutoRetryConfig(editor, payload) {
  if (!editor || typeof editor.editRow !== "function") {
    throw codedError("auto-retry-unavailable", "当前 DSH 未提供 configEditor 服务，无法修改 dsh-auto-retry 的配置。");
  }
  const entry = findAutoRetryEntry(editor);
  if (!entry) {
    throw codedError("auto-retry-not-installed", "未在当前 profile 中检测到 dsh-auto-retry，请先安装并启用该插件。");
  }
  if (!isRecord(payload) || !isRecord(payload.config)) {
    throw codedError("speed-limit-general-settings/auto-retry-invalid", "auto-retry: 配置必须是对象");
  }
  if (!isRecord(payload.base)) {
    throw codedError("speed-limit-general-settings/auto-retry-invalid", "缺少配置基线，请重新读取后再保存。");
  }
  const normalized = normalizeAutoRetryInput(payload.config);
  let conflict = false;
  try {
    await editor.editRow(entry, (current) => {
      if (!deepEqual(current, payload.base)) {
        conflict = true;
        throw codedError("auto-retry-conflict", "配置已被其他位置修改，请重新读取后再保存。");
      }
      return { ...normalized };
    });
  } catch (error) {
    if (conflict || error?.code === "auto-retry-conflict") {
      throw codedError("auto-retry-conflict", "配置已被其他位置修改，请重新读取后再保存。");
    }
    throw error;
  }
  const next = readAutoRetryView(editor);
  if (next.available) {
    next.config = displayConfig(normalized);
    next.raw = JSON.parse(JSON.stringify(normalized));
  }
  return next;
}

export {
  AUTO_RETRY_ID,
  AUTO_RETRY_PACKAGE,
  AUTO_RETRY_REPO,
  DEFAULT_CONFIG,
  PLUGIN_INFO,
  displayConfig,
  findAutoRetryEntry,
  normalizeAutoRetryInput,
  readAutoRetryView,
  saveAutoRetryConfig,
};
