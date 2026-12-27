---
description: "为开发环境和 Linux CI 锁定 Hello 的工具链，再演练一次升级。"
---

# 7. 锁定并升级 {#_7-lock-and-upgrade}

请求 `24` 允许匹配多个 Node 发行版。要让[工作流](/learn/ci.html)和本机使用同一版本，请在原项目中生成锁文件。包括 CI 平台和本机平台。本示例涵盖 Linux x64 与 Apple Silicon。

```sh
mise lock --platform linux-x64,macos-arm64
mise install --locked
mise run check
```

检查 `mise.lock` 是否记录了具体的 Node 版本及各平台下载地址。将它和 `mise.toml` 一起提交，并包含在 `.mise/locks/` 中生成的所有共享文件。[不要将个人锁文件纳入 Git](/dev-tools/mise-lock.html#local-lockfiles)，例如 `mise.local.lock` 和 `.mise/locks/mise.local/`。[GitHub Action](/continuous-integration.html#github-actions) 会检测已提交的锁文件，并自动使用 `--locked` 安装。

[审查一次真实的 Node 更新](/dev-tools/review-lock.html)，了解哪些行应当变化，以及如何重新试用旧版本。

**试一试。**运行 `mise lock --bump node`，然后查看 `git diff -- mise.lock`。如果锁文件已经是最新的，差异为空是正常的。发生变化后，先重新进行锁定安装和检查，再接受这次更新。其他平台和应用依赖请参阅[锁文件](/dev-tools/mise-lock.html)。

[下一步 · 添加子项目](/learn/monorepo.html)
