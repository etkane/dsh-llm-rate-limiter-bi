# 发布流程 / Publishing

> **【来源】程序**：本 `-bi` 衍生版基于 [Leafyezi233/dsh-llm-rate-limiter](https://github.com/Leafyezi233/dsh-llm-rate-limiter) 0.7.0（MIT）。
> 发布账号为 **BiCang / etkane**，不复用上游作者的 npm 账号与 token。

| 渠道 / Channel | 目标 / Target |
|---|---|
| 成品目录 | `D:\work\dsh-speedlimitgeneralsettings-bi` |
| GitHub | `https://github.com/etkane/dsh-speedlimitgeneralsettings-bi` |
| npm | `dsh-speedlimitgeneralsettings-bi@0.7.1-bi.1` |
| DSH 插件市场 | `awesome-dsh-plugin/awesome-dsh-plugin` → `data/plugins/etkane__dsh-speedlimitgeneralsettings-bi.yml` |

## 1. 发布前校验

```bash
cd D:/work/dsh-speedlimitgeneralsettings-bi
npm test
```

预期：`931 passed, 0 failed`（8 个测试文件）。

## 2. GitHub

```bash
gh repo create etkane/dsh-speedlimitgeneralsettings-bi --public --source=. --remote=origin --push
```

打标签 `v0.7.1-bi.1` 并创建 Release（说明正文取 `RELEASE-发布说明.md`）。

## 3. npm

```bash
npm publish --access public --registry=https://registry.npmjs.org
```

> 本机 `~/.npmrc` 带 `//registry.npmjs.org/:_authToken=`，必须显式指定官方 registry，避免打到本地只读镜像。

## 4. DSH 插件市场

向 `awesome-dsh-plugin/awesome-dsh-plugin` 提交单个 YAML 文件：

```yaml
url: https://github.com/etkane/dsh-speedlimitgeneralsettings-bi
name: etkane/dsh-speedlimitgeneralsettings-bi
category: model
description:
  en: 'Per-model LLM call rate limiter for DeepSeek Harness with dedicated-rule priority, billing-variant rules and live status logs.'
  zh: 'DeepSeek Harness 按模型 LLM 调用限速插件，支持专属规则优先、按可见计费变体区分与实时状态日志。'
```

官方市场索引 `https://cdn.dsh.so/market/index.json` 从该目录构建；合入后即出现在 DSH 插件市场。详见 [contributing.md](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)。
