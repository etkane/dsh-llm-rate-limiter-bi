# dsh-speedlimitgeneralsettings-bi 发布说明 / Release Notes

> **作者 / Author**：BiCang  
> **日期 / Date**：2026-12-31  
> **版本 / Version**：`1.0.0`  
> **适用 / Applies to**：DeepSeek Harness（DSH）0.1.0+  
> **成品目录 / Folder**：`D:\work\dsh-speedlimitgeneralsettings-bi`  
> **仓库 / Repo**：https://github.com/etkane/dsh-speedlimitgeneralsettings-bi  
> **npm 包 / Package**：`dsh-speedlimitgeneralsettings-bi`

> **【来源】程序 / Upstream attribution**：本项目衍生自 **[Leafyezi233/dsh-llm-rate-limiter](https://github.com/Leafyezi233/dsh-llm-rate-limiter)**
> （基线版本 `0.7.0`，npm 包名 `@leaf233/dsh-llm-rate-limiter`，MIT 许可；
> Copyright (c) 2025 **Leafyezi233**，原作者保留原程序的全部版权；
> 详见 [NOTICE](NOTICE) 与 [LICENSE](LICENSE)）。
> 项目名加后缀 `-bi` 以示区别，衍生关系详见 [NOTICE](NOTICE) 与 [LICENSE](LICENSE)。

> **v0.7.0-bi.2 修订**：修正 `cordis.patch.yml` 的 `name` 为 `dsh-speedlimitgeneralsettings-bi`（与包名一致），保留稳定的插件 `id: llm-rate-limiter`，使安装校验与作为独立衍生包加载均通过。
> **v0.7.1-bi.1 修订 / Revision**：旧配置 `strategy: "unlimited"` + 专属模型自动按 `unlimited-with-dedicated` 生效并染色，修复 `workbuddy-global/hy4.1-flash` 等专属规则未生效问题；显式选择「不含模型专属设置」写入 `strictUnlimited: true` 才全部放行；「+ 从列表选择」模型选择器改为 `position: fixed` 置顶模态弹窗，修复点不开问题。`npm test`：**931 passed, 0 failed**。
> **v0.7.1-bi.2 修订 / Revision**：实时状态面板全面中文化（事件、命中规则、滑动窗口速率）；模型键中的 `-paid` / `-free` 后缀在界面显示为「收费变体」/「免费变体」，不再露出英文 `paid`，鼠标悬停可查看真实键，复制与「设为专属」仍使用精确真实键。`npm test`：**936 passed, 0 failed**。
> **v0.7.1-bi.3 修订 / Revision**：策略名称简化为「全不限制」（`unlimited` + `strictUnlimited: true`，可真正选中并持久化）与「只限专属」（`unlimited-with-dedicated`，仅专属规则生效）；实时状态徽章显示当前全局真实规则，颜色仍表示是否受限/有专属规则；事件与模型行增加来源对话标题（优先 `ctx.sessionTitle`，回退首条用户消息）。`npm test`：**941 passed, 0 failed**。
> **v0.7.1-bi.4 修订 / Revision**：在 README（中/英文）、CHANGELOG、LICENSE 与发布说明中补齐原插件引用声明（原项目、基线版本、原作者版权、MIT 许可与 NOTICE 链接），并把 README 徽章/安装命令更正为 `dsh-speedlimitgeneralsettings-bi`。`npm test`：**941 passed, 0 failed**。
> **v0.7.1-bi.5 修订 / Revision**：「颜色说明」下方的模型行精简为紧凑单行，增加用途说明，缩小行高与间距，隐藏副键（悬停显示，真实键仍在 title/data-key）；未调用模型不再单独占一整行参数说明。`npm test`：**943 passed, 0 failed**。
> **v1.0.0 修订 / Revision**：程序更名为「限速通用设置」，包名改为 `dsh-speedlimitgeneralsettings-bi`，GitHub 仓库更名为 `etkane/dsh-speedlimitgeneralsettings-bi`，npm 旧包撤回后重发、插件市场旧提交撤回后重发。设置页改为四个选项卡（实时展示／限速设置／dsh-llm-retry-guard 设置／auto-retry 设置），新增 `dsh-auto-retry` 配置桥接，第三方插件卡片均注明安装渠道与功能简介，简介页保留原插件来源声明。`npm test`：**946 passed, 0 failed**；`verify-install`：**33 passed, 0 failed**。

> **v0.7.1-bi.6 修订 / Revision**：修复 DSH 0.4.1 升级后「连接中断，重试中… / 读取失败：transport failure for /llm-rate-limiter/retry-guard: HTTP 405」。插件读取器注入 `["connection", "webServer"]` 以复用 `rpc.handle` 的 `auth:"required"` 通道，无旧版 `connection.requestRejection` 时改用 `connection.admit` 兜底鉴权；在真实 `dsh-client-connection@0.4.1-alpha.1` 拓扑下验证通道挂载成功。`npm test`：**946 passed, 0 failed**。

---

## 一、中文说明

### 0. 四个选项卡与第三方插件归属

![四个选项卡](assets/four-tabs.svg)

「实时展示」「限速设置」为本插件自身功能；「dsh-llm-retry-guard 设置」与「auto-retry 设置」分别编辑 `@dongasai/dsh-llm-retry-guard`（流中断与坏采样兜底重试、工具参数修补，DSH 插件市场 / https://github.com/dongasai/dsh-llm-retry-guard）与 `dsh-auto-retry`（请求失败自动重试与会话失败自动续跑，DSH 插件市场 / https://github.com/Mark930209/GoDSH/tree/main/plugins/auto-retry）的配置，保存时经 DSH 配置编辑器写入当前 profile 并重载目标插件，不改限速配置。

本衍生版在保留原版「按模型独立并发 / RPM / 突发限流、排队与拒绝、图形化配置、实时状态面板」的基础上，重点修复了**规则优先级**与**同模型多计费变体识别**两类实际使用问题，并补齐日志可配置与中文提示。

### 1. 专属规则优先 + 可暂停 + 两种「不限制」

![规则优先级](assets/rule-priority.svg)

- 专属规则（模型单独配置）**始终高于**通用模式；即使通用模式为「不限制」，只要专属规则未暂停，就继续限流。
- 通用模式新增 **「不限制（含模型专属设置）」**（默认，`strategy: unlimited`），与原有 **「不限制（不含模型专属设置）」**（`strategy: unlimited-exclusive`）区分；设置数值为 `0` 即表示不限制，界面同步提示。
- 专属规则新增暂停开关 `models.<provider/model>.enabled: false`，暂停后保留参数、不删除配置。
- 三个专属输入框（最大并发、每分钟请求数 RPM、突发容量）逐项增加中文说明，并提示留空/0 的含义。

### 2. 按用户可见的计费变体名区分模型

![按可见计费变体区分](assets/billing-variants.svg)

- 同一供应商下同名模型可能有免费/收费多个计费档位（例如 `Hy4.1 flash · x0.00` 与 `Hy4.1 flash · x0.03`）。插件优先读取模型目录里的**用户可见名称（含倍率后缀）**展示；模型键中的 `-paid` / `-free` 后缀改为中文「收费变体」/「免费变体」，不再露出英文 `paid`，真实键保留在悬停提示与 `data-key`，复制与「设为专属」仍使用精确真实键。
- 每个变体按**精确 `provider/model` 键**独立匹配规则与独立计数，不再通过猜测 `-paid` / `-free` 后缀继承，避免免费与收费档位串用同一条限流规则。
- 本机实测配置 4 个变体：`workbuddy-global/hy4.1-flash`、`workbuddy-global/hy4.1-flash-paid`、`workbuddy/hy4.1-flash`、`workbuddy/hy4.1-flash-paid`，均生效。

### 3. 实时状态、日志与快捷操作

![实时状态与日志](assets/live-panel.svg)

- 实时状态显示中文摘要（已配置专属规则数、生效/暂停数、实际调用模型数），并说明「未调用」仅表示尚无请求，不代表限速未生效。
- 新增 `logRetention` 配置项，用户可自行选择实时运行日志保留条数（默认 32）。
- 日志按实际生效规则染色（紫=专用、橙=黑名单、绿=白名单、蓝=通用默认、灰=豁免/已禁用），每条日志直接显示**模型提供方键**，可一键复制或「设为专属」，无需手工查键。
- 从模型列表选择功能已修复弹层无法实际弹出的问题。

### 4. 跨插件配置桥接与保存修复

- 设置页挂载 `dsh-llm-retry-guard` 配置卡片（注明对应插件），通过 DSH `configEditor` 读取、校验并保存，保存后热重载目标插件，不直接改写 YAML。
- 修复热重载短暂断连被误判为保存失败的问题。

### 5. 验证与安装

- 全量测试：`npm test` → **817 passed, 0 failed**（策略、模型规则、RPC、重试保护、客户端 bundle、Host 集成、状态路由、配置 Schema）。
- 安装校验：`node tools/verify-install.mjs` → **39 passed, 0 failed**。
- v0.7.1-bi.2 回归：`npm test` → **936 passed, 0 failed**（含全中文提示、付费/免费变体中文显示、真实键复制与一键专属断言）。
- v0.7.1-bi.3 回归：`npm test` → **941 passed, 0 failed**（含「全不限制/只限专属」可选中持久化、徽章与真实规则一致、来源对话标题）。
- v0.7.1-bi.5 回归：`npm test` → **943 passed, 0 failed**（含紧凑单行模型行、用途说明、悬停真实键与未调用态精简断言）。
- v0.7.1-bi.6 回归：`npm test` → **946 passed, 0 failed**（含真实 `dsh-client-connection@0.4.1-alpha.1` 拓扑下 `/llm-rate-limiter` 通道挂载、webServer 鉴权委派与 `admit` 兜底围栏断言）。

```bash
# npm 安装（推荐）
dsh plugin add <your-profile> dsh-speedlimitgeneralsettings-bi

# GitHub 安装
dsh plugin add <your-profile> github:etkane/dsh-speedlimitgeneralsettings-bi
```

> 内部服务标识 `llm-rate-limiter`、HTTP 路径与配置字段保持与原版兼容，可与原版方案对照使用。

---

## 二、English Release Notes

This `-bi` derivative builds on **Leafyezi233/dsh-llm-rate-limiter** (`0.7.0`, MIT) and keeps its per-model concurrency / RPM / burst limiting, queue/reject strategies, GUI configuration and live status panel. This release fixes rule priority and multi-billing-variant model identification, and adds configurable logs and clearer Chinese hints.

### 1. Dedicated rules first, pausable, two "Unlimited" modes

- A dedicated per-model rule always outranks the general mode. Even when the general mode is **Unlimited**, active dedicated rules still limit their models.
- General mode now offers **Unlimited (with dedicated rules)** (`strategy: unlimited`, default) alongside **Unlimited (without dedicated rules)** (`strategy: unlimited-exclusive`). Setting a numeric limit to `0` means no limit, with an explicit UI hint.
- Dedicated rules can be paused with `models.<provider/model>.enabled: false` without deleting their parameters.
- All three dedicated inputs (max concurrency, RPM, burst capacity) have inline explanations.

### 2. Billing variants by visible model name

- Multiple billing tiers of the same model from one provider (e.g. `Hy4.1 flash · x0.00` and `Hy4.1 flash · x0.03`) are shown by their catalogue-visible name plus the raw `provider/model` key.
- Each variant matches an exact `provider/model` key with independent rules and counters; no implicit `-paid` / `-free` suffix inheritance.

### 3. Live status, logs and shortcuts

- Chinese status summary counts configured / active / paused dedicated rules and actually called models, clarifying that "not called" does not mean "not limited".
- `logRetention` controls how many live log rows are kept (default 32).
- Log rows are coloured by the rule actually in force and show the Chinese variant label (real key on hover, copied / used by "Set as dedicated" verbatim), with one-click "Copy" and "Set as dedicated".

### 4. Cross-plugin settings bridge

- A `dsh-llm-retry-guard` configuration card (clearly labelled with the target plugin) reads, validates and saves via DSH `configEditor` and hot-reloads the target plugin; a transient disconnect during reload no longer reports a false save failure.

### 5. Verification and installation

- `npm test`: **817 passed, 0 failed**; `node tools/verify-install.mjs`: **39 passed, 0 failed**.
- v0.7.1-bi.2 regression: `npm test` **936 passed, 0 failed** (Chinese status hints, Chinese variant labels, exact real key for copy / one-click dedicated rule).
- v0.7.1-bi.3 regression: `npm test` **941 passed, 0 failed** (selectable & persistent "全不限制" / "只限专属", badge matches effective global rule, source conversation title).
- v0.7.1-bi.5 regression: `npm test` **943 passed, 0 failed** (compact single-line model rows, purpose hint, hover real key, compact idle state).
- v0.7.1-bi.6 regression: `npm test` **946 passed, 0 failed** (real `dsh-client-connection@0.4.1-alpha.1` topology: `/llm-rate-limiter` channel mounted, webServer auth delegation and `admit` fallback fence).

```bash
dsh plugin add <your-profile> dsh-speedlimitgeneralsettings-bi
# or
dsh plugin add <your-profile> github:etkane/dsh-speedlimitgeneralsettings-bi
```

Internal service id `llm-rate-limiter`, HTTP routes and config fields remain compatible with the upstream plugin.

---

**作者 / Author**：BiCang · **许可 / License**：MIT · **来源 / Upstream**：[Leafyezi233/dsh-llm-rate-limiter](https://github.com/Leafyezi233/dsh-llm-rate-limiter)
