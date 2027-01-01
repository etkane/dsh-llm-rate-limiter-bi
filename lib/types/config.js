/**
 * Rate limiter configuration schema.
 *
 * The plugin's Config is the profile entry's own schema: Cordis validates the
 * entry's `config` against it, so the host reads values from the references
 * this schema produces rather than from a settings namespace.
 *
 * Fields marked `.volatile()` become separately addressable live references
 * (`config.enabled.get()`). Only volatile fields appear in the settings form
 * (`dsh-settings`'s `volatileForm()`), and an entry whose Config has NO
 * volatile field is dropped from the form list entirely — so the set of
 * `.volatile()` marks below IS the settings UI's field list.
 *
 * @module dsh-speed-limit-general-settings/types/config
 */

import Schema from "@deepseek-ai/schemastery";

/**
 * Per-model overrides — key is `"provider/model"` (e.g. `"deepseek/deepseek-chat"`).
 * Every field is optional; omitted fields inherit from `defaults`.
 *
 * This sub-schema deliberately carries NO `.volatile()`: it is the `inner`
 * of a `dict`, and two volatile layers on one path are rejected
 * (`volatile fields require a fixed object path without an enclosing volatile
 * field`, `schemastery/lib/index.mjs:246`). The whole `models` dict is made
 * volatile instead — see below.
 */
const ModelOverride = Schema.object({
  maxConcurrent: Schema.number().step(1).min(0).description("Max concurrent requests for this model (0 = unlimited)"),
  maxRpm: Schema.number().step(1).min(0).description("Max requests per minute for this model (0 = unlimited)"),
  burstSize: Schema.number().step(1).min(0).description("Burst capacity for this model (token-bucket, 0 = unlimited)"),
  refillRate: Schema.number().min(0).description("Tokens refilled per second (token-bucket, 0 = unlimited)"),
  enabled: Schema.boolean().description("Enable/disable rate limiting for this model"),
});

/**
 * Per-model defaults — applied to every model unless overridden.
 * The object is volatile AS A WHOLE so `config.defaults.get()` yields one
 * plain object and the settings form edits `["defaults", field]` paths.
 */
const Defaults = Schema.object({
  maxConcurrent: Schema.number().step(1).min(0).default(5).description("Max concurrent requests (0 = unlimited)"),
  maxRpm: Schema.number().step(1).min(0).default(60).description("Max requests per minute (0 = unlimited)"),
  burstSize: Schema.number().step(1).min(0).default(10).description("Burst capacity (token-bucket, 0 = unlimited)"),
  refillRate: Schema.number().min(0).default(1).description("Tokens per second (token-bucket, 0 = unlimited)"),
});

export const Config = Schema.object({
  /** Master switch */
  enabled: Schema.boolean().default(true).volatile().description("Enable the rate limiter globally"),

  /** Legacy allow-list mode: only models listed in `models` are rate limited */
  onlyListed: Schema.boolean().default(false).volatile().description("Legacy: only rate-limit models listed in the per-model overrides; other models pass through"),

  /** Show the plugin entry in the left sidebar Extensions section */
  sidebarPanel: Schema.boolean().default(true).volatile().description("Show the LLM rate limiter entry in the left sidebar"),

  /** General-rule list mode for models WITHOUT a per-model override */
  listMode: Schema.union([
    Schema.const("off").description("No general-rule list; every unlisted-by-override model uses the defaults"),
    Schema.const("blacklist").description("Only listed models without their own override use the defaults"),
    Schema.const("whitelist").description("Listed models without their own override skip the general rules"),
  ]).default("off").volatile().description("Blacklist / whitelist mode for models without per-model overrides"),

  /** Model keys ("provider/model") used by listMode */
  listModels: Schema.array(Schema.string()).default([]).volatile().description("Model keys for the general-rule blacklist / whitelist"),

  /** Default strategy */
  strategy: Schema.union([
    Schema.const("unlimited").description("Unlimited — no concurrency or frequency limits; every request passes through"),
    Schema.const("unlimited-with-dedicated").description("Unlimited general rule, but active per-model dedicated rules still apply"),
    Schema.const("token-bucket").description("Token Bucket — allows bursts up to burstSize"),
    Schema.const("sliding-window").description("Sliding Window — smooth, fixed requests-per-minute"),
  ]).default("unlimited").volatile().description("Rate limiting algorithm (default: unlimited; legacy configs with dedicated models enforce them)"),

  /**
   * Explicit strict unlimited: skips dedicated rules too.
   * Volatile so the settings form can read and write it when the user switches
   * between "全不限制" (true) and "只限专属" (false). Legacy configs with
   * `strategy: unlimited` and per-model rules omit this flag, so their
   * dedicated rules are enforced automatically.
   */
  strictUnlimited: Schema.boolean().default(false).volatile().description("When strategy is 'unlimited', skip per-model dedicated rules too"),

  /** Global defaults — applied to every model unless overridden */
  defaults: Defaults.default({}).volatile().description("Default limits applied to all models"),

  /**
   * Per-model overrides — key is "provider/model".
   *
   * WHOLE-BLOCK volatile: `dict(inner).volatile()`, never
   * `dict(inner.volatile())`. The latter marks the dict's `inner` while the
   * `sKey`/`inner` nodes are "blocked" (`schemastery/lib/index.mjs:249-250`),
   * which throws at validation time.
   *
   * Because `isVolatilePath` (`dsh-settings/lib/index.js:153-158`) returns
   * true on reaching ANY volatile node without inspecting its descendants,
   * paths such as `["models", "provider/model", "maxRpm"]` remain writable
   * through the settings form under this whole-block mark.
   */
  models: Schema.dict(ModelOverride).default({}).volatile().description("Per-model rate limit overrides"),

  /** Queue behaviour when a request is throttled */
  onThrottled: Schema.union([
    Schema.const("queue").description("Wait in queue until a slot opens"),
    Schema.const("reject").description("Immediately return an error"),
  ]).default("queue").volatile().description("What happens when a request exceeds the limit"),

  /** Maximum time a request waits in queue before being rejected */
  maxQueueWaitMs: Schema.number().step(1).min(1000).default(60_000).volatile().description("Max queue wait (ms)"),

  /** Number of live log events retained for the status panel (0 = no log) */
  logRetention: Schema.number().step(1).min(0).max(1000).default(32).volatile().description("Number of live log events retained (0 = disabled)"),
}).description("LLM call rate limiter settings");
