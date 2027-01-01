# 限速通用设置 / dsh-speedlimitgeneralsettings-bi

[![npm](https://img.shields.io/npm/v/dsh-speedlimitgeneralsettings-bi.svg)](https://www.npmjs.com/package/dsh-speedlimitgeneralsettings-bi)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![DSH 0.1.0+](https://img.shields.io/badge/DSH-0.1.0%2B-brightgreen.svg)
[![Cordis 4.x](https://img.shields.io/badge/Cordis-%3E%3D4.0.0-brightgreen.svg)](package.json)
[![Tests](https://img.shields.io/badge/tests-946%20passing-brightgreen.svg)](test-config-schema.mjs)

English | [中文](README.zh.md)

> **Upstream attribution / 原插件引用声明**：This is a derivative fork by **BiCang** of
> **[Leafyezi233/dsh-llm-rate-limiter](https://github.com/Leafyezi233/dsh-llm-rate-limiter)**
> (baseline `0.7.0`, npm package `@leaf233/dsh-llm-rate-limiter`, MIT License;
> Copyright (c) 2025 **Leafyezi233**, who retains all copyright in the original program).
> See [NOTICE](NOTICE) and [RELEASE-发布说明.md](RELEASE-发布说明.md) for the full attribution.

Per-model LLM call rate limiter for [DeepSeek Harness](https://github.com/deepseek-ai/dsh) with queue/reject support and interactive GUI configuration.

---


## Four tabs & third-party plugin settings (v1.0.0)

![Four tabs](assets/four-tabs.svg)

The settings UI is organised into four tabs: **实时展示 / Live**, **限速设置 / Limits**,
**dsh-llm-retry-guard 设置**, and **auto-retry 设置**. The last two tabs edit
**separate third-party plugins**, not this plugin's rate-limit rules; each card
states the owning plugin's name, what it does, and where to install it:

- `@dongasai/dsh-llm-retry-guard` — stream-interruption / malformed-sample salvage
  retries and tool-argument repair; install from the DSH plugin market or
  https://github.com/dongasai/dsh-llm-retry-guard.
- `dsh-auto-retry` (Mark930209/GoDSH) — automatic retry on failed requests and
  automatic session continuation on failure; install from the DSH plugin market or
  https://github.com/Mark930209/GoDSH/tree/main/plugins/auto-retry.

## Features

- **Per-model rate limiting** — independent concurrency, RPM, and burst limits for each `provider/model`
- **Billing variants by visible name** — free and paid variants of the same model are shown with the catalogue's visible price label (e.g. `Hy4.1 flash · x0.00` and `Hy4.1 flash · x0.03`), with the raw `provider/model` key alongside; each variant has an exact, independent rule and counters (v0.7.0)
- **Three general modes** — Token Bucket (allows bursts), Sliding Window (smooth, strict RPM), and **Unlimited (with dedicated rules)** which bypasses general rules while still enforcing enabled per-model rules; the classic **Unlimited (without dedicated rules)** bypasses everything. Legacy configs with `strategy: "unlimited"` plus dedicated models are automatically upgraded to the effective "Unlimited (with dedicated rules)" mode (v0.7.1); set `strictUnlimited: true` only when you want the classic bypass-everything behaviour
- **Dedicated rules take priority** — a per-model rule overrides general rules even when the general mode is unlimited; pause any dedicated rule with `models.<key>.enabled: false` without deleting it (v0.7.0)
- **Queue mode** — throttled requests wait in queue and are released when a slot opens
- **Reject mode** — throttled requests fail immediately (integrates with `dsh-llm-retry` for auto-backoff)
- **Interactive GUI** — collapsible card in DSH Settings → Plugins → Configurable; the "+ Choose from list" model picker opens as a fixed modal above the settings page, so it stays visible and clickable on any scroll position (v0.7.1)
- **Left sidebar entry** — shows an "LLM Rate Limiter" title under Extensions (on by default; toggle off in the config page)
- **Model catalog multi-select** — open a searchable model list and batch-add models, or keep typing `provider/model` manually
- **Blacklist / whitelist** — applies to models **without their own override**: blacklist runs the general rules only for listed models; whitelist skips the general rules only for listed models
- **Plain-language parameter notes** — the config page explains concurrency, RPM, burst capacity and refill rate
- **Live status panel** — real-time counters, per-model progress bars, configurable log retention (`logRetention`, v0.7.0), rule-coloured log rows, one-click copy of `provider/model` and one-click "Set as dedicated" (v0.7.0)
- **Rule hints with colours** — every active model shows the rule in force: dedicated (violet), blacklist (amber), whitelist (green), general default (blue), exempt/disabled (grey), with a legend (v0.5.0)
- **Refreshed standalone page** — the left-sidebar page scrolls, adapts to narrow windows, and uses clear cards and controls (v0.5.0)
- **Retry-guard configuration bridge** — read, validate and save `@dongasai/dsh-llm-retry-guard` settings from this plugin's configuration page, persisted and hot-reloaded through DSH `configEditor` (v0.6.0)
- **Hot-reload** — settings changes take effect immediately, no restart needed
- **Every request checked** — intercepts `llm/stream` waterfall, covering every LLM call in every agent turn

---

## Status Panel (v0.2.0)

Expanding the card shows a live panel at the top of its body:

```
📊 实时状态                          ● 实时   [清零]
 请求 42 · 通过 38 · 拒绝 2 · 超时 1 · 中止 1 · 平均等待 214ms
 deepseek/deepseek-chat   [令牌桶]  ▓▓▓▓▓▓▓░░░ 7.5/10   并发 2/5   排队 1
 openai/gpt-4o            [滑动窗口] ▓▓▓▓▓▓▓▓▓▓ 3/3 rpm  并发 1/5
 12:00:03  timeout   openai/gpt-4o              等待 1m
 12:00:01  rejected  openai/gpt-4o
 12:00:00  granted   deepseek/deepseek-chat     等待 4.2s
```

| Aspect | Behaviour |
|--------|-----------|
| Data channel | Channel `/llm-rate-limiter` — authenticated (401/403 fence), POST+JSON, auto-cleaned with the plugin fiber |
| Carrier | Prefers the framework's `connection.rpc.handle()`; falls back to a self-registered prefix route that reuses `connection.requestRejection()` when the framework path is broken (see below) |
| Cadence | 1 s polling while the card is expanded; backs off 2 s → 4 s → 8 s after failures |
| Collapsed card | The panel unmounts, so **no polling runs at all** |
| Endpoints | `snapshot` (live counters) and `reset` (zero the statistics) |
| Without a channel | Shows "状态通道不可用" and leaves the rest of the card fully functional |
| Counters | `requests` / `granted` / `rejected` / `timeouts` / `aborted` / `totalWaitMs`, plus the last 8 events (ring buffer of 64) |
| Progress bars | Token bucket shows `tokens/burstSize`; sliding window shows `countInWindow/maxRpm`; both turn amber as the limit approaches |
| Rule hints | Each model row carries a coloured rule pill/accent: dedicated (violet), blacklist (amber), whitelist (green), general default (blue), exempt/disabled (grey); hover a pill for its explanation |
| Page layout | The standalone page constrains content width, adapts to narrow screens, uses card sections, and scrolls both the page and the event log (v0.5.0) |

### Carrier fallback (DSH 0.1.5-rc.3 onward)

DSH 0.1.5-rc.3 changed `@deepseek-ai/dsh-client-connection`'s own `inject` from
`["webServer", "credentials"]` to `["credentials"]`, but its
`HostConnectionService.register()` still dereferences `owner.webServer`.
Cordis rebinds a cross-fiber service's `ctx` to the *reader's* fiber, so
`connection.rpc.handle()` throws: **still present in 0.1.7-rc.1** — see below.

```
cannot get property "webServer" without inject
```

The plugin now detects that and mounts the same channel itself:

| Path | When | How |
|------|------|-----|
| 1 (preferred) | `connection.rpc.handle()` works | The framework owns the route, request validation, and fiber-scoped withdrawal |
| 2 (fallback) | Path 1 throws | The plugin registers a `kind: "prefix"` route on its own fiber (which *can* see `webServer`) and reuses `connection.requestRejection()` for the 403/401 fence |

Both carriers speak the identical wire protocol, so **the browser half is
unchanged** — the panel cannot tell which one is live. If
`connection.requestRejection()` is unavailable, the plugin refuses to mount
rather than publishing an unauthenticated route.


---

## Cross-plugin configuration: dsh-llm-retry-guard (v0.6.0)

`@dongasai/dsh-llm-retry-guard` is a separate retry-protection plugin that ships no browser UI or schema form. This plugin adds a **"Retry protection settings (dsh-llm-retry-guard)"** card to its configuration page:

- **Read**: uses DSH's `configEditor` service to read the `llm-retry-guard` entry of the active profile. Missing or malformed fields are shown with the target plugin's documented defaults; the raw object is kept separately for conflict detection.
- **Save**: goes through `configEditor.editRow()`, so the framework validates, persists into the profile's Cordis patch and hot-reloads the target plugin. This plugin never edits `cordis.patch.yml` directly.
- **Conflict protection**: Save is enabled only when the form is dirty. If the stored config changed elsewhere since the form was opened, the save is rejected, the draft is kept, and the user can Re-read or discard changes.
- **Availability**: requires a DSH build providing `configEditor` and the target plugin installed in the active profile; otherwise the card explains why and disables saving.
- The `/llm-rate-limiter` status channel gains `retryGuardRead` / `retryGuardSave` actions (wrapped by `statusCall`).

### Editable fields

| Field | Description |
|-------|-------------|
| `salvage` | Boolean: salvage partial output from malformed responses (default `true`) |
| `maxRetries` | Max retries per step, non-negative integer (default `5`); original DSH error is rethrown when exhausted |
| `initialDelayMs` | Initial backoff delay in ms, `(0, 3600000]`, default `3000` |
| `maxDelayMs` | Max backoff delay in ms, `(0, 3600000]`, must be ≥ `initialDelayMs`, default `60000` |
| `jitterRatio` | Jitter ratio in `[0, 1]`, default `0.2` (`0` = no jitter) |
| `retryCodes` | Extra failure codes appended after the built-in list, one per line, deduplicated |
| `maxRetriesByCode` | Per-code retry budget, one `CODE=times` or `CODE: times` per line; times must be **≤ global `maxRetries`** |
| `extraPatterns` | Extra error-matching regex sources, one per line; validated before saving |
| `mountFile` / `decisionFile` | Optional file paths; leave empty to disable |

Config shape (`llm-retry-guard.config`):

```yaml
llm-retry-guard:
  salvage: true
  maxRetries: 5
  initialDelayMs: 3000
  maxDelayMs: 60000
  jitterRatio: 0.2
  retryCodes:
    - STREAM_CLOSED
  maxRetriesByCode:
    MALFORMED_RESPONSE: 4
  extraPatterns: []
  mountFile: false
  decisionFile: false
```

> The target plugin still re-validates on reload with its own `resolveConfig`; the checks here mirror its bounds so users get readable errors early. See [@dongasai/dsh-llm-retry-guard](https://github.com/dongasai/dsh-llm-retry-guard#readme).

---

## Installation

### Option 1: npm (recommended)

```bash
dsh plugin add <your-profile> dsh-speedlimitgeneralsettings-bi
# or, inside the profile directory:
pnpm add dsh-speedlimitgeneralsettings-bi
```

### Option 2: local path (development)

```bash
dsh plugin add <your-profile> ./path/to/dsh-llm-rate-limiter
# or
dsh plugin add ./path/to/dsh-llm-rate-limiter   # default profile
```

> The plugin must be added as a dependency in the profile's `package.json`.
> The bundle entry (`cordis.patch.yml`) is auto-detected by `reconcilePlugins`.
>
> **0.4.0 relaxes the DSH requirement: DSH 0.1.0+ can install and run the core limiter.** The full graphical settings page needs DSH 0.1.7+ and the sidebar entry needs DSH 0.4.0+; unsupported UI surfaces are skipped at runtime without affecting host-side limiting. Verified on DSH 0.4.0-rc.1. See the [compatibility table](#compatibility).

### Option 3: from GitHub

```bash
dsh plugin add <your-profile> github:etkane/dsh-speedlimitgeneralsettings-bi
```

> ⚠️ **Important**: Git-hosted plugins are blocked by pnpm's `allowBuilds` restriction on first install. If the install fails, check the error message for the exact key pnpm suggests, then add it to your profile's `pnpm-workspace.yaml`:
>
> ```yaml
> pnpm:
>   allowBuilds:
>     - 'dsh-speedlimitgeneralsettings-bi'
> ```
>
> Then re-run the install command.

---

## Configuration

### Via GUI

1. Open DSH Web UI (`dsh web`)
2. Go to **Settings → Plugins** and open the **Official** group
3. Find the **LLM 调用限速** card (`data-plugin-item="llm-rate-limiter"`) and open it
4. Configure defaults, per-model overrides, and throttle behavior — changes save
   through the page's own form, so the live status panel is right there

> The card lives in the **Official** group because DSH lists every `plugins.item`
> registrant there; the plugin's order is `900`, so it follows the five official
> settings pages.

### Via file

Changes persist into the profile's Cordis patch, in the entry's own `config`
(0.1.7 reads configuration from the entry's exported `Config`; a legacy
`settings.yaml` is imported by DSH once at first start and then renamed). The shape is:

```yaml
llm-rate-limiter:
  enabled: true
  sidebarPanel: true           # show the "LLM Rate Limiter" entry in the left sidebar
  onlyListed: false            # legacy allow-list (kept for compatibility)
  listMode: blacklist          # "off" | "blacklist" | "whitelist", only for models without their own override
  listModels:                  # models used by listMode
    - "workbuddy/hy4.1-flash"
  strategy: token-bucket       # "token-bucket" | "sliding-window" | "unlimited-with-dedicated" | "unlimited"
  defaults:
    maxConcurrent: 5
    maxRpm: 60
    burstSize: 10               # token-bucket only
    refillRate: 1               # token-bucket only (tokens/sec)
  models:
    "deepseek/deepseek-chat":
      maxConcurrent: 8
      maxRpm: 120
    "openai/gpt-4o":
      maxConcurrent: 2
      maxRpm: 10
      burstSize: 3
    "anthropic/claude-3-5-sonnet":
      enabled: false            # skip rate limiting for this model
  onThrottled: queue            # "queue" | "reject"
  maxQueueWaitMs: 60000
  logRetention: 32              # live event log rows kept (0–1000)
```

> **Billing variants (v0.7.0)**: one provider may expose free and paid quota as
> distinct model ids, e.g. `workbuddy-global/hy4.1-flash` (free, `x0.00`) and
> `workbuddy-global/hy4.1-flash-paid` (paid, `x0.03`). The UI shows the
> catalogue's visible price label first. Each variant is an exact independent
> `provider/model` key: no suffix guessing or implicit inheritance — add every
> billable variant you want to limit separately.

---

## Settings Reference

| Field | Default | Description |
|-------|---------|-------------|
| `enabled` | `true` | Global on/off switch. When off, zero overhead bypass. |
| `sidebarPanel` | `true` | Show the "LLM Rate Limiter" entry in the left Extensions sidebar; takes effect immediately. |
| `onlyListed` | `false` | Legacy allow-list: when `true`, only models with an override in `models` are limited. New configs should use `listMode`. |
| `listMode` | `"off"` | General-rule list mode, only for models **without** a per-model override: `"off"` disabled; `"blacklist"` limits only listed models and lets others pass; `"whitelist"` lets listed models skip the general rules and limits others. |
| `listModels` | `[]` | Model keys (`provider/model`) used by `listMode`. |
| `strategy` | `"token-bucket"` | `"token-bucket"` (allows bursts), `"sliding-window"` (smooth, strict RPM), `"unlimited-with-dedicated"` (general rules off, enabled dedicated rules still apply), or `"unlimited"` (everything bypassed) |
| `defaults.maxConcurrent` | `5` | Max simultaneous requests per model |
| `defaults.maxRpm` | `60` | Max requests per minute per model |
| `defaults.burstSize` | `10` | Token bucket capacity — how many requests can burst at once |
| `defaults.refillRate` | `1` | Tokens refilled per second (token-bucket). Auto-derived from `maxRpm / 60` if not set. |
| `models.<key>.maxConcurrent` | — | Per-model concurrency override |
| `models.<key>.maxRpm` | — | Per-model RPM override |
| `models.<key>.burstSize` | — | Per-model burst capacity override |
| `models.<key>.refillRate` | — | Per-model refill rate override |
| `models.<key>.enabled` | — | Set `false` to skip rate limiting for this specific model |
| `models.<key>.strategy` | — | Per-model strategy override (`token-bucket` / `sliding-window` / `unlimited` / `unlimited-with-dedicated`) |
| `onThrottled` | `"queue"` | What happens when a request hits the limit: `"queue"` (wait) or `"reject"` (fail immediately) |
| `maxQueueWaitMs` | `60000` | Max time (ms) a request waits in queue before being rejected |
| `logRetention` | `32` | Maximum number of live event-log rows kept (0–1000) |

> **Note:** When a model overrides `maxRpm` without explicitly setting `refillRate`, the refill rate is automatically derived as `maxRpm / 60` (tokens per second). This ensures "set maxRpm=3" actually limits to 3 requests per minute.

---

## Algorithm Comparison

| | Token Bucket | Sliding Window |
|---|---|---|
| **Burst** | Yes (controlled by `burstSize`) | No — strictly smooth |
| **Recovery** | Tokens refill at `refillRate`/sec | Window slides continuously |
| **Best for** | Tolerating request spikes | APIs with hard per-minute limits |
| **GUI label** | 令牌桶 (Token Bucket) | 滑动窗口 (Sliding Window) |

---

## How It Works

```
Agent Turn
  → LLM Call (e.g. deepseek/deepseek-chat)
    → ctx.on("llm/stream") interceptor
      → Resolve rate limiter for this provider/model
      → Token bucket: has tokens + concurrency room?
      → If YES: consume token, acquire slot, forward to API
      → If NO (reject mode): return RATE_LIMIT error immediately
      → If NO (queue mode): park in waiters[], wait for token refill
    → Request completes → release slot → drain waiting requests
  → dsh-llm-retry catches RATE_LIMIT → exponential backoff → retry
```

---

## Development

```bash
# Clone
git clone https://github.com/Leafyezi233/dsh-llm-rate-limiter.git
cd dsh-llm-rate-limiter

# Install deps
pnpm install

# Run the full suite (759 assertions across 7 files)
pnpm test

# Individual suites
node test-strategies.mjs       # 19 — rate-limit algorithms
node test-status-rpc.mjs       # 73 — channel handler + counters (incl. retry-guard action dispatch)
node test-retry-guard-settings.mjs # 117 — retry-guard read/normalize/conflict-safe save
node test-client-bundle.mjs    # 313 — real client bundle on a miniature React runtime
node test-host-integration.mjs # 127 — real apply(ctx, config) wiring + volatile refs
node test-status-route.mjs     # 66 — self-registered route + the 0.1.5 regression
node test-config-schema.mjs    # 44 — Config volatile contract the settings page needs

# Live HTTP proof against a real DSH install (real socket, real webserver)
pnpm run verify:live           # 19 — exits 2 (skipped) when DSH is absent

# Run E2E rate-limit test
node test-3rpm.mjs

# Install into a DSH profile for testing
dsh plugin add <your-profile> .
```

The plugin uses a live symlink when installed via `link:` — edits to `lib/` take effect on browser hard-refresh (`Ctrl+Shift+R`) without reinstalling.

---

## Compatibility

| DSH Version | Plugin version | Status | Notes |
|-------------|----------------|--------|-------|
| 0.1.2-rc.1 | 0.2.x | ✅ Tested | Original target; `connection.rpc` carrier |
| 0.1.5-rc.3 | 0.2.x | ✅ Tested | Requires the carrier fallback; verified over real HTTP |
| 0.1.7-rc.1+ | 0.4.x / 0.6.x | ✅ Tested (historical) | Full graphical config UI (`configForms` + `plugins.item`); sidebar entry skipped automatically where `sidebar.panellist` is absent |
| **0.4.0-rc.1** | **0.6.x** | ✅ **Tested** | Everything: config page, catalogue multi-select, blacklist/whitelist, left sidebar entry, coloured rule hints, scrollable page, retry-guard bridge (`configEditor`) |
| 0.1.0+ (incl. 0.1.5) | 0.6.x | ⚠️ Core only | Installs and runs host-side limiting; no graphical page/sidebar (configure the Cordis entry `config`); retry-guard card reports unavailable without `configEditor` |
| 0.2.x / 0.3.x | 0.6.x | ⚠️ Untested | Package compatibility gate relaxed; sidebar skipped automatically when the slot is missing |
| Cordis 5+ | — | ⚠️ Untested | Major version change likely requires rewrite |

### Breaking change in 0.3.0

DSH 0.1.7 removed the two client services this plugin used for its settings UI:

| 0.1.5 | 0.1.7 |
|-------|-------|
| `settingsScope` service | `configForms` service |
| `settings.plugin.item` slot | `plugins.item` slot |
| host `ctx.settings.register(ns, schema, { base })` | the entry's own exported `Config` schema |
| host `scope.get()` / `scope.watch()` | `.volatile()` references, read with `.get()` |

**0.3.0 introduced the `configForms` graphical UI; 0.4.0 relaxed the package gate to `engines.dsh >=0.1.0-0`; 0.5.0 refreshed the UI and added coloured rule hints; 0.6.0 added the `@dongasai/dsh-llm-retry-guard` configuration bridge; 0.6.1 fixed retry-guard hot-reload saves; 0.7.0 added visible billing-variant names, exact per-variant rules, "unlimited (with dedicated rules)", dedicated pause, configurable log retention and rule-coloured log actions.**

The four breakpoints this migration rests on are documented inline in
`lib/index.js` and `lib/types/config.js`, and the reasoning is recorded in
[CHANGELOG.md](CHANGELOG.md) under `[0.3.0]`.

---

## License

[MIT](LICENSE)
