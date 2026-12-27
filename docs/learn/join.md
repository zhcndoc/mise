---
description: "从新检出的副本开始，成功运行第一个任务，同时保留项目已有的工具版本。"
---

# 加入使用 mise 的项目 {#join-a-project-that-uses-mise}

使用团队选定的版本。只有准备[更改这些选择](/walkthrough.html)时，才使用 `mise use`。

[安装 mise](/installing-mise.html) 并打开仓库根目录。运行项目命令前，先检查 mise 在当前目录及其上级目录中找到了哪些配置。

```sh
mise trust --show
```

阅读 README、项目的 `mise.toml`、本地覆盖和父目录中的配置。检查引入的文件、环境文件、脚本和下载源。钩子、模板和任务都可以运行代码。如果遇到不熟悉的内容，先询问团队再继续。

默认信任范围包含整个项目，并可从主检出副本延伸到其 Git 工作树。交互命令也可以自动授予信任。[偏执模式](/paranoid.html)可以要求分别批准各个配置、环境文件和脚本。信任路径前先逐一审阅。

## 安装项目要求的工具 {#install-what-the-project-asks-for}

审阅后，指定要[信任](/cli/trust.html)的配置。对于顶层有 `mise.toml` 的检出副本，请运行以下命令。

```sh
mise trust ./mise.toml
mise config
mise install
mise ls --current
```

如果项目提交了锁文件并要求精确版本，请用 `mise install --locked` 替代安装步骤。如果失败，请[检查锁定的平台和版本请求](/dev-tools/lock-ci.html)。如果工具来自全局或系统配置，请[检查锁定范围](/dev-tools/lock-ci.html#locking-selected-scopes)。在来源列中查找项目配置。父目录或本地文件也可能提供工具。缺少工具时，先核对来源路径并[诊断请求](/diagnose.html)，再安装其他版本。

## 找到第一个命令 {#find-the-first-command}

```sh
mise tasks ls
```

在 README 中查找设置说明。如果项目定义了 `test` 任务，先用 `mise tasks info test` 查看，再运行 `mise run test`。仅安装运行时不会安装应用依赖。提示模块缺失通常意味着还需要执行项目的软件包安装步骤。

没有任务？把 README 中的命令放在 `mise exec --` 后面，例如 `mise exec -- npm test`。两种方式都无需更改 Shell 启动文件。

如果运行时能够启动但缺少软件包，请[复现测试失败并修复检出副本](/learn/first-failure.html)。如果现有项目配置了[诊断检查](/configuration/project-diagnostics.html)，先运行 `mise doctor project`，按提示操作后再重试。

## 检查交接结果 {#check-the-handoff}

运行 `git status --short`，查找意外的已跟踪文件改动。如果通过 mise 能运行命令，但直接运行会失败，请[激活 Shell](/shell-setup.html)或[配置编辑器](/ide-integration.html)。如果版本不对，请[开始诊断](/diagnose.html)。
