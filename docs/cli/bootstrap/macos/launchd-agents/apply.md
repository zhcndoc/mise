---
description: "从 `[bootstrap.macos.launchd.agents]` 安装并加载 LaunchAgents"
---

<!-- 由 usage-cli 根据 usage spec 生成 -->
# `mise bootstrap macos launchd-agents apply`

- **Usage:** `mise bootstrap macos launchd-agents apply [FLAGS]`
- **效果：** 修改状态
- **源代码：** [`src/cli/bootstrap.rs`](https://github.com/jdx/mise/blob/main/src/cli/bootstrap.rs)

从 `[bootstrap.macos.launchd.agents]` 安装并加载 LaunchAgents

## Flags
- **`-n --dry-run`** — Show what would change without changing anything
- **`-y --yes`** — Skip the confirmation prompt
- **`--force-restart`** — Skip `restart_when` checks: restart services that need it without waiting
- **`-h --help`** — Print help

<!-- 生成的参考文档导航 -->

## 相关文档

- [LaunchAgents](/bootstrap/launchd.html)。
- [`mise bootstrap macos launchd-agents <SUBCOMMAND>`](/cli/bootstrap/macos/launchd-agents.html)。
- [全局标志和参数语法](/cli/#global-flags)。
