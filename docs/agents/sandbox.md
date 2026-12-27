---
description: "为代理准备开发环境，并检查哪些配置会带入另一工作树。"
---

# 沙箱设置与工作树 {#sandbox-setup-and-worktrees}

为代理准备开发环境，并检查哪些配置会带入另一工作树。

## 配置沙箱 {#sandbox-provisioning}

运行配置沙箱的命令前，请先审查检出的代码及其 mise 配置。配置可以加载脚本、求值模板并运行钩子。需要时，使用[显式信任](/cli/trust.html)批准已审查的配置文件。在普通模式下，`CI=1` 和 `--yes` 可能让 mise 自动信任配置，即使只是预览安装也一样。请勿用它们检查未经审查的代码。[严格配置模式](/paranoid.html)要求将信任与内容绑定，且不会继承主工作树的信任。

审查检出的代码并确认已提交的锁文件涵盖沙箱平台后，在项目目录中运行适用的命令链。每条命令链都会在首次失败时停止，避免后续检查掩盖安装失败。

对于未配置 monorepo 根目录的项目：

```sh
mise install --locked --include-lazy &&
  mise doctor --json &&
  mise doctor project --json
```

这会配置 `[tools]` 中声明的立即安装和延迟安装工具。如果沙箱要求固定所有工具的版本，请在此处声明所有必需工具，包括任务使用的工具，并避免在任务中覆盖为其他版本。还要检查沙箱的[全局覆盖文件](/configuration.html#override-file)，因为覆盖项可以替换项目固定的版本，且不受 `--locked` 约束。对于必须与项目锁文件一致的工具，请使用不含相应覆盖项的沙箱配置。没有锁文件时，请省略 `--locked`。

对于已配置的 monorepo，请改在 monorepo 根目录中运行以下命令链：

```sh
mise install --locked --include-lazy &&
  mise install --locked --include-lazy --monorepo &&
  mise doctor --json &&
  mise doctor project --json
```

[`--monorepo`](/cli/install.html) 会为每个已声明的配置根目录安装实际生效的工具。如果某个子项目替换了根目录的工具，其他子项目也都没有继承它，仅执行 monorepo 安装可能会漏掉根目录的版本。

若还要安装仅在 `[tasks.<name>.tools]` 中声明的工具，请添加 [`--include-task-tools`](/cli/install.html)。这样可以安装工具而不运行任务，但即使使用 `--locked`，任务专用工具也可能在没有匹配锁文件条目的情况下完成解析。必需的工具仍应在 `[tools]` 中声明。

每项检查的用途各不相同：

- 使用相同的安装选项运行 [`mise install --dry-run-code`](/cli/install.html) 可预览待安装项。状态码 1 可能表示需要安装，也可能表示命令失败。该命令不会验证现有可执行文件能否正常工作。
- [`mise doctor --json`](/cli/doctor.html) 会报告 mise 的诊断信息，包括缺失的安装项。安装目录中即使有文件，也可能缺少可执行文件。同样，[`--locked`](/dev-tools/verify-tools.html#restored-caches) 只检查下载内容，不检查安装目录中已有的文件。
- [`mise doctor project --json`](/configuration/project-diagnostics.html) 会运行你声明的检查。对于代理依赖的工具，请检查可执行文件及其版本是否符合预期，仅确认 `PATH` 上的同名命令运行成功还不够。请为系统库或服务等先决条件添加检查。这些检查会运行项目代码，mise 不会将其置于沙箱中。

特定安装项损坏时，建议使用干净的沙箱或新的私有安装目录。强制重新安装可能在新版本安装成功前移除旧版本。[`mise reshim`](/cli/reshim.html) 用于修复过时的垫片，无法补回缺失的二进制文件。请勿自动运行 `mise prune` 来修复共享存储，因为 [`mise ls --prunable --json`](/cli/ls.html) 根据跟踪的配置和运行中的进程列出未使用的版本，考虑的范围不限于当前检出目录。

## Worktrees {#worktrees}

代理经常在 Git worktree 中工作，例如 `.claude/worktrees/<name>`。`hook-env` 无需针对每个 worktree 单独设置，因为它会读取命令实际运行目录中的配置。shims 更容易在这里遇到问题：worktree 通常使用自己的配置解析工具，因此更容易出现 `No version is set for shim`。

已安装的工具位于 mise 数据目录中，而不是 worktree 里，因此新 worktree 无需重新安装工具。

返回[编程代理](/agents.html)。
