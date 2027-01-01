# 限速通用设置 / dsh-speedlimitgeneralsettings-bi

[![npm](https://img.shields.io/npm/v/dsh-speedlimitgeneralsettings-bi.svg)](https://www.npmjs.com/package/dsh-speedlimitgeneralsettings-bi)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![DSH 0.1.0+](https://img.shields.io/badge/DSH-0.1.0%2B-brightgreen.svg)
[![Cordis 4.x](https://img.shields.io/badge/Cordis-%3E%3D4.0.0-brightgreen.svg)](package.json)
[![Tests](https://img.shields.io/badge/tests-946%20passing-brightgreen.svg)](test-config-schema.mjs)

[English](README.md) | 中文

> **【原插件引用声明 / Upstream attribution】**：本插件是 **BiCang** 基于
> **[Leafyezi233/dsh-llm-rate-limiter](https://github.com/Leafyezi233/dsh-llm-rate-limiter)**
> （基线版本 `0.7.0`，npm 包名 `@leaf233/dsh-llm-rate-limiter`，MIT 许可；
> Copyright (c) 2025 **Leafyezi233**，原作者保留原程序的全部版权）制作的衍生版。
> 完整衍生关系与版权声明见 [NOTICE](NOTICE) 与 [RELEASE-发布说明.md](RELEASE-发布说明.md)。

[DeepSeek Harness](https://github.com/deepseek-ai/dsh) 的**按模型 LLM 调用限速插件**，支持排队/拒绝两种节流策略，并带交互式图形配置界面。

---


## 四个选项卡与第三方插件设置（v1.0.0）

![四个选项卡](assets/four-tabs.svg)

设置页分为四个选项卡：**实时展示**、**限速设置**、**dsh-llm-retry-guard 设置**、**auto-retry 设置**。
后两项用于编辑**独立的第三方插件**配置，不属于本插件的限速参数；每张卡片均注明归属插件、功能简介与安装渠道：

- `@dongasai/dsh-llm-retry-guard` —— 流中断、坏采样时的兜底重试与工具参数修补；可在 DSH 插件市场或
  https://github.com/dongasai/dsh-llm-retry-guard 安装。
- `dsh-auto-retry`（Mark930209/GoDSH）—— 请求失败自动重试与会话失败自动续跑；可在 DSH 插件市场或
  https://github.com/Mark930209/GoDSH/tree/main/plugins/auto-retry 安装。

## 功能

- **按模型限速** —— 每个 `provider/model` 独立的并发数、RPM 与突发容量限制
- **按用户可见名称区分计费变体** —— 免费与收费变体优先显示模型目录里的可见价格名（如「Hy4.1 flash · x0.00」与「Hy4.1 flash · x0.03」），并同时保留原始 `provider/model`；每个变体独立精确配置与独立计数（v0.7.0 起）
- **三种通用模式** —— 令牌桶（允许突发）、滑动窗口（平滑、严格 RPM），以及「只限专属」（`unlimited-with-dedicated`：跳过通用规则但仍执行已启用的专属规则）；「全不限制」（`unlimited` + `strictUnlimited: true`）则全部放行。旧配置 `strategy: "unlimited"` 且已配专属规则时自动按「只限专属」生效并染色，无需改配置；显式选择「全不限制」会写入 `strictUnlimited: true` 彻底全部放行（v0.7.1-bi.3 起，策略名称简化）。
- **专属规则优先且可暂停** —— 即使通用模式为不限速，未暂停的专属规则依然生效；通过 `models.<key>.enabled: false` 暂停单条专属规则而不必删除（v0.7.0 起）
- **排队模式** —— 被限流的请求排队等待，有槽位空出时放行
- **拒绝模式** —— 被限流的请求立即失败（可与 `dsh-llm-retry` 配合自动退避重试）
- **交互式界面** —— DSH 设置 → 插件页内的可展开配置卡片；「+ 从列表选择」模型选择器改为置顶模态弹窗，任意滚动位置都可正常打开与操作（v0.7.1 起）
- **左侧扩展栏入口** —— 在左侧「扩展」区显示「LLM 调用限速」标题（默认显示；配置页可勾选关闭）
- **模型目录多选** —— 设置页可打开模型目录列表，搜索并批量添加模型，也可继续手动输入 `provider/model`
- **黑白名单** —— 对**未单独配置**的模型生效：黑名单只对名单内模型执行通用规则，白名单只对名单内模型跳过通用规则
- **名词与策略说明** —— 设置页直接解释并发、RPM、突发容量、补充速率等参数含义
- **实时状态面板** —— 实时计数器、按模型的进度条、可配置日志保留条数（`logRetention`，v0.7.0 起）、按规则染色的日志行、一键复制 `provider/model` 与一键「设为专属」（v0.7.0 起）
- **模型规则提示与染色** —— 每个运行中的模型标注其生效规则：专用规则（紫）、黑名单（橙）、白名单（绿）、通用默认（蓝）、豁免/停用（灰），并带规则图例（v0.5.0 起）
- **优化的独立页面** —— 左侧入口打开的页面支持滚动、响应式布局、分区卡片与更清晰的表单控件（v0.5.0 起）
- **重试保护配置桥接** —— 在本插件的配置页里直接读取、校验并保存 `@dongasai/dsh-llm-retry-guard` 的配置，经 DSH `configEditor` 持久化并热重载目标插件（v0.6.0 起）
- **热更新** —— 配置改动立即生效，无需重启
- **全量检查** —— 拦截 `llm/stream` waterfall，覆盖每个 agent 轮次里的每一次 LLM 调用

---

## 状态面板（v0.2.0）

打开卡片后，其正文顶部会显示实时面板：

```
📊 实时状态                          ● 实时   [清零]
 请求 42 · 通过 38 · 拒绝 2 · 超时 1 · 中止 1 · 平均等待 214ms
 deepseek/deepseek-chat   [令牌桶]  ▓▓▓▓▓▓▓░░░ 7.5/10   并发 2/5   排队 1
 openai/gpt-4o            [滑动窗口] ▓▓▓▓▓▓▓▓▓▓ 3/3 rpm  并发 1/5
 12:00:03  timeout   openai/gpt-4o              等待 1m
 12:00:01  rejected  openai/gpt-4o
 12:00:00  granted   deepseek/deepseek-chat     等待 4.2s
```

| 方面 | 行为 |
|------|------|
| 数据通道 | 通道 `/llm-rate-limiter` —— 带认证（401/403 栅栏），POST+JSON，随插件 fiber 自动清理 |
| 载体 | 优先用框架的 `connection.rpc.handle()`；框架路径失效时，退回到插件自注册的前缀路由并复用 `connection.requestRejection()`（见下文） |
| 轮询节奏 | 卡片展开时 1 秒轮询；连续失败后退避 2 秒 → 4 秒 → 8 秒 |
| 折叠状态 | 面板卸载，因此**完全不轮询** |
| 端点 | `snapshot`（实时计数）与 `reset`（清零统计） |
| 通道不可用时 | 显示「状态通道不可用」，卡片其余部分功能不受影响 |
| 计数器 | `requests` / `granted` / `rejected` / `timeouts` / `aborted` / `totalWaitMs`，外加最近 8 条事件（环形缓冲为 64） |
| 进度条 | 令牌桶显示 `tokens/burstSize`；滑动窗口显示 `countInWindow/maxRpm`；接近上限时变琥珀色 |
| 规则提示 | 模型行带规则标签与色条：专用规则（紫）、黑名单（橙）、白名单（绿）、通用默认（蓝）、豁免/停用（灰）；悬停标签可看规则说明 |
| 页面布局 | 独立页面限制内容宽度并自适应窄屏，卡片分区，页面与事件日志均可滚动（v0.5.0 起） |

### 载体兜底（DSH 0.1.5-rc.3 起）

DSH 0.1.5-rc.3 把 `@deepseek-ai/dsh-client-connection` **这个框架插件自身**的 `inject` 从
`["webServer", "credentials"]` 改成了 `["credentials"]`，但其
`HostConnectionService.register()` 仍然解引用 `owner.webServer`。
Cordis 会把跨 fiber 读取的 service 的 `ctx` 重绑定到**读取者**的 fiber，因此
`connection.rpc.handle()` 会抛错：**在 0.1.7-rc.1 中依然存在** —— 见下文。

```
cannot get property "webServer" without inject
```

插件会检测到该错误，并自行挂载同一条通道：

| 路径 | 触发条件 | 做法 |
|------|---------|------|
| 1（首选） | `connection.rpc.handle()` 正常 | 由框架持有路由、请求校验与 fiber 级撤销 |
| 2（兜底） | 路径 1 抛错 | 插件在**自己的 fiber**（能看到 `webServer`）注册 `kind: "prefix"` 路由，并复用 `connection.requestRejection()` 作为 403/401 栅栏 |

两条载体使用逐字相同的 wire 协议，因此**浏览器端无需改动** —— 面板也分辨不出
当前是哪一条。若 `connection.requestRejection()` 不可用，插件会**拒绝挂载**，
而不是发布一条未鉴权的路由。

---

## 跨插件配置：dsh-llm-retry-guard（v0.6.0）

`@dongasai/dsh-llm-retry-guard` 是独立的重试保护插件，本身不带浏览器界面和 schema 表单。
本插件在配置页新增 **「重试保护配置（dsh-llm-retry-guard）」** 卡片，用于查看、修改并保存它的配置：

- **读取**：通过 DSH 的 `configEditor` 服务读取当前 profile 中 `llm-retry-guard` 条目的配置；缺失或非法的字段按目标插件的默认值展示，原始配置对象单独保留用于冲突检测。
- **保存**：走 `configEditor.editRow()`，由框架校验并写入当前 profile 的 Cordis patch，再热重载目标插件；本插件**不会**直接改写 `cordis.patch.yml`。
- **冲突保护**：「保存」按钮在表单有改动时才可用。若配置在别处被修改（当前配置与打开表单时的基线不一致），保存会被拒绝并提示冲突，草稿保留；可「重新读取」或「放弃修改」。
- **可用性**：需要当前 DSH 提供 `configEditor` 服务，且目标插件已安装并存在于当前 profile。否则卡片给出明确提示并禁用保存。
- 状态通道 `/llm-rate-limiter` 新增 `retryGuardRead` / `retryGuardSave` 两个 action（`statusCall` 封装），分别为读取与保存。

### 可编辑字段

| 字段 | 说明 |
|------|------|
| `salvage` | 布尔值，是否从异常响应中抢救已生成内容（默认 `true`） |
| `maxRetries` | 同一步最大兜底重试次数，非负整数（默认 `5`）；用尽后交回 DSH 原错误 |
| `initialDelayMs` | 首次退避延迟（毫秒），`(0, 3600000]`，默认 `3000` |
| `maxDelayMs` | 最大退避延迟（毫秒），`(0, 3600000]`，且不小于 `initialDelayMs`，默认 `60000` |
| `jitterRatio` | 抖动比例，`[0, 1]`，默认 `0.2`；`0` 表示不抖动 |
| `retryCodes` | 追加到内置词表之外的失败码列表，每行一个，自动去重 |
| `maxRetriesByCode` | 按失败码覆盖重试预算，每行 `失败码=次数` 或 `失败码: 次数`；次数只能 **小于等于** 全局 `maxRetries` |
| `extraPatterns` | 追加的错误匹配正则源码，每行一个；保存前校验正则合法 |
| `mountFile` / `decisionFile` | 可选文件路径；留空表示关闭 |

对应配置文件形状（`llm-retry-guard.config`）：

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

> 目标插件在重载时仍会用自身的 `resolveConfig` 重新校验配置；本页校验规则与它保持一致，以保证尽早给出可读的错误提示。详见 [@dongasai/dsh-llm-retry-guard](https://github.com/dongasai/dsh-llm-retry-guard#readme)。

---

## 安装

### 方式 1：npm（推荐）

```bash
dsh plugin add <your-profile> dsh-speedlimitgeneralsettings-bi
# 或在该 profile 目录内：
pnpm add dsh-speedlimitgeneralsettings-bi
```

### 方式 2：本地路径（开发）

```bash
dsh plugin add <your-profile> ./path/to/dsh-llm-rate-limiter
# 或
dsh plugin add ./path/to/dsh-llm-rate-limiter   # 默认 profile
```

> 插件必须被加入该 profile 的 `package.json` 依赖中。
> bundle 入口（`cordis.patch.yml`）由 `reconcilePlugins` 自动识别。
>
> **0.4.0 已放宽 DSH 版本要求：DSH 0.1.0+ 可安装并运行核心限速。** 完整图形配置界面需要 DSH 0.1.7+，左侧扩展栏入口需要 DSH 0.4.0+；缺失的界面能力由插件在运行时自动跳过，不影响 Host 端限速。当前已在 DSH 0.4.0-rc.1 上验证。见[兼容性表](#兼容性)。

### 方式 3：从 GitHub 安装

```bash
dsh plugin add <your-profile> github:etkane/dsh-speedlimitgeneralsettings-bi
```

> ⚠️ **重要**：从 Git 安装的插件在首次安装时会被 pnpm 的 `allowBuilds` 限制拦下。
> 若安装失败，请查看报错信息中 pnpm 给出的确切键名，然后加入该 profile 的
> `pnpm-workspace.yaml`：
>
> ```yaml
> pnpm:
>   allowBuilds:
>     - 'dsh-speedlimitgeneralsettings-bi'
> ```
>
> 然后重新执行安装命令。

---

## 配置

### 通过图形界面

1. 打开 DSH Web UI（`dsh web`）
2. 进入**设置 → 插件**，展开 **Official** 分组
3. 找到 **LLM 调用限速** 卡片（`data-plugin-item="llm-rate-limiter"`）并打开
4. 配置全局默认值、按模型覆盖与节流行为 —— 改动经页面自带的表单保存，
   实时状态面板就在同一页

> 卡片出现在 **Official** 分组里，是因为 DSH 把所有 `plugins.item` 的注册者
> 都列在那里；本插件的 `order` 为 `900`，因此排在五个官方设置页之后。

### 通过配置文件

改动会被持久化到该 profile 的 Cordis patch 中该条目的 `config` 里
（0.1.7 起，插件以自己的 `Config` 作为配置来源；旧版 `settings.yaml` 由
DSH 在首次启动时导入一次并改名）。形状如下：

```yaml
llm-rate-limiter:
  enabled: true
  sidebarPanel: true           # 是否在左侧扩展栏显示「LLM 调用限速」入口
  onlyListed: false            # 旧版白名单（兼容保留）：true = 只限速 models 中列出的模型
  listMode: blacklist          # "off" | "blacklist" | "whitelist"，仅作用于未单独配置的模型
  listModels:                  # 黑白名单的模型列表
    - "workbuddy/hy4.1-flash"
  strategy: token-bucket       # "token-bucket" | "sliding-window" | "unlimited-with-dedicated" | "unlimited"
  defaults:
    maxConcurrent: 5
    maxRpm: 60
    burstSize: 10               # 仅令牌桶
    refillRate: 1               # 仅令牌桶（每秒补充的令牌数）
  models:
    "deepseek/deepseek-chat":
      maxConcurrent: 8
      maxRpm: 120
    "openai/gpt-4o":
      maxConcurrent: 2
      maxRpm: 10
      burstSize: 3
    "anthropic/claude-3-5-sonnet":
      enabled: false            # 对该模型跳过限速
  onThrottled: queue            # "queue" | "reject"
  maxQueueWaitMs: 60000
  logRetention: 32              # 实时事件日志保留条数（0–1000）
```

> **计费变体（v0.7.0）**：同一供应商可能把免费与收费额度暴露为不同模型 id，
> 例如 `workbuddy-global/hy4.1-flash`（x0.00 免费）与
> `workbuddy-global/hy4.1-flash-paid`（x0.03 收费）。界面优先显示模型目录中的
> 可见价格名。每个变体都是精确的独立 `provider/model` 键，不按 `-paid` / `-free`
> 后缀猜测归属，也不隐式继承基础规则；需要限速的收费变体请分别添加。

---

## 设置项参考

| 字段 | 默认值 | 说明 |
|------|--------|------|
| `enabled` | `true` | 全局总开关。关闭时零开销直接放行。 |
| `sidebarPanel` | `true` | 是否在左侧扩展栏显示「LLM 调用限速」入口，修改后即时生效。 |
| `onlyListed` | `false` | 旧版白名单（兼容保留）：设为 `true` 后只限速 `models` 中单独配置过的模型；新配置请用 `listMode`。 |
| `listMode` | `"off"` | 通用规则名单模式，仅作用于**未单独配置**的模型：`"off"` 关闭；`"blacklist"` 黑名单——只限名单内模型，其余放行；`"whitelist"` 白名单——名单内模型跳过通用规则，其余受限。 |
| `listModels` | `[]` | `listMode` 使用的模型列表（`provider/model`）。 |
| `strategy` | `"token-bucket"` | `"token-bucket"`（允许突发）、`"sliding-window"`（平滑、严格 RPM）、`"unlimited-with-dedicated"`（「只限专属」：通用不限速，已启用的专属规则仍生效）或 `"unlimited"`（「全不限制」：全部放行，需 `strictUnlimited: true`） |
| `defaults.maxConcurrent` | `5` | 每个模型的最大同时请求数 |
| `defaults.maxRpm` | `60` | 每个模型每分钟最大请求数 |
| `defaults.burstSize` | `10` | 令牌桶容量 —— 一次最多可突发多少个请求 |
| `defaults.refillRate` | `1` | 每秒补充的令牌数（令牌桶）。未设置时由 `maxRpm / 60` 自动推导。 |
| `models.<key>.maxConcurrent` | — | 该模型的并发数覆盖 |
| `models.<key>.maxRpm` | — | 该模型的 RPM 覆盖 |
| `models.<key>.burstSize` | — | 该模型的突发容量覆盖 |
| `models.<key>.refillRate` | — | 该模型的补充速率覆盖 |
| `models.<key>.enabled` | — | 设为 `false` 可对该模型跳过限速 |
| `models.<key>.strategy` | — | 该模型的策略覆盖（`token-bucket` / `sliding-window` / `unlimited` / `unlimited-with-dedicated`） |
| `onThrottled` | `"queue"` | 请求触限时的行为：`"queue"`（等待）或 `"reject"`（立即失败） |
| `maxQueueWaitMs` | `60000` | 请求在队列中等待多久（毫秒）后放弃并被拒绝 |
| `logRetention` | `32` | 实时事件日志最多保留条数（0–1000） |

> **注意**：当模型覆盖了 `maxRpm` 但未显式设置 `refillRate` 时，补充速率会
> 自动按 `maxRpm / 60`（每秒令牌数）推导。这样才能保证「设 maxRpm=3」真的限制到
> 每分钟 3 个请求。

---

## 算法对比

| | 令牌桶 | 滑动窗口 |
|---|--------|----------|
| **突发** | 允许（由 `burstSize` 控制） | 不允许 —— 严格平滑 |
| **恢复** | 令牌按 `refillRate`/秒补充 | 窗口持续滑动 |
| **最适合** | 容忍请求尖峰 | 有硬性每分钟上限的 API |
| **界面名称** | 令牌桶 (Token Bucket) | 滑动窗口 (Sliding Window) |

---

## 工作原理

```
Agent 轮次
  → LLM 调用（例如 deepseek/deepseek-chat）
    → ctx.on("llm/stream") 拦截器
      → 为该 provider/model 解析对应的限速器
      → 令牌桶：还有令牌且并发未满？
      → 是：消耗令牌、占用槽位、转发到 API
      → 否（拒绝模式）：立即返回 RATE_LIMIT 错误
      → 否（排队模式）：进入 waiters[] 等待令牌补充
    → 请求完成 → 释放槽位 → 唤醒等待中的请求
  → dsh-llm-retry 捕获 RATE_LIMIT → 指数退避 → 重试
```

---

## 开发

```bash
# 克隆
git clone https://github.com/Leafyezi233/dsh-llm-rate-limiter.git
cd dsh-llm-rate-limiter

# 安装依赖
pnpm install

# 跑完整测试套件（7 个文件，759 条断言）
pnpm test

# 单独运行各套件
node test-strategies.mjs       # 19 —— 限速算法
node test-status-rpc.mjs       # 73 —— 通道处理器与计数器（含 retry-guard action 分派）
node test-retry-guard-settings.mjs # 117 —— retry-guard 配置读取/归一化/冲突保存
node test-client-bundle.mjs    # 313 —— 真实客户端 bundle 跑在迷你 React 运行时上
node test-host-integration.mjs # 127 —— 真实 apply(ctx, config) 接线与 volatile 引用
node test-status-route.mjs     # 66 —— 自注册路由与 0.1.5 回归
node test-config-schema.mjs    # 44 —— 设置页所依赖的 Config volatile 契约

# 针对真实 DSH 安装的实机 HTTP 验证（真实 socket、真实 webserver）
pnpm run verify:live           # 19 —— 无 DSH 时以退出码 2 跳过

# 运行端到端限速测试
node test-3rpm.mjs

# 安装到某个 DSH profile 里测试
dsh plugin add <your-profile> .
```

通过 `link:` 安装时，插件走实时符号链接 —— 对 `lib/` 的改动在浏览器硬刷新
（`Ctrl+Shift+R`）后即生效，无需重新安装。

---

## 兼容性

| DSH 版本 | 插件版本 | 状态 | 说明 |
|----------|---------|------|------|
| 0.1.2-rc.1 | 0.2.x | ✅ 已测 | 最初目标；`connection.rpc` 载体 |
| 0.1.5-rc.3 | 0.2.x | ✅ 已测 | 需要载体兜底；已通过实机 HTTP 验证 |
| 0.1.7-rc.1+ | 0.4.x / 0.6.x | ✅ 已测（历史） | 完整图形配置界面（`configForms` + `plugins.item`）；旧版无 `sidebar.panellist` 时侧栏入口自动不显示 |
| **0.4.0-rc.1** | **0.6.x** | ✅ **已测** | 全部功能：配置页、模型多选、黑白名单、左侧扩展栏入口、规则提示染色、可滚动页面、retry-guard 配置桥接（`configEditor`） |
| 0.1.0+（含 0.1.5） | 0.6.x | ⚠️ 仅核心 | 可安装并运行 Host 端限速；无图形配置界面/侧栏，配置需写在 Cordis 条目 `config` 中；无 `configEditor` 时 retry-guard 卡片提示不可用 |
| 0.2.x / 0.3.x | 0.6.x | ⚠️ 未测 | 插件版本校验已放宽，理论可安装；无侧栏 slot 时自动跳过 |
| Cordis 5+ | — | ⚠️ 未测 | 大版本升级多半需要重写 |

### 0.3.0 的破坏性变更

DSH 0.1.7 移除了本插件设置界面所用的两个客户端服务：

| 0.1.5 | 0.1.7 |
|-------|-------|
| `settingsScope` 服务 | `configForms` 服务 |
| `settings.plugin.item` 槽位 | `plugins.item` 槽位 |
| 宿主 `ctx.settings.register(ns, schema, { base })` | 条目自己导出的 `Config` schema |
| 宿主 `scope.get()` / `scope.watch()` | `.volatile()` 引用，用 `.get()` 读取 |

**0.3.0 起提供 `configForms` 图形界面；0.4.0 进一步放宽版本门槛为 `engines.dsh >=0.1.0-0`；0.5.0 优化界面并新增规则提示染色；0.6.0 增加 `@dongasai/dsh-llm-retry-guard` 配置桥接；0.6.1 修复重试保护保存时的热重载断连误报；0.7.0 按可见名称区分计费变体、支持精确独立变体规则、新增「不限制（含模型专属设置）」与专属暂停、可配置日志保留条数及按规则染色日志操作。**

本次迁移所依赖的四个断裂点，已就地写在 `lib/index.js` 与 `lib/types/config.js`
的注释里；完整推理记录在 [CHANGELOG.md](CHANGELOG.md) 的 `[0.3.0]` 段落。

---

## 许可证

[MIT](LICENSE)
