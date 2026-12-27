---
description: "在 Hello 仓库之外预览机器设置，并决定哪些内容属于个人配置。"
---

# 9. 设置机器 {#_9-set-up-a-machine}

现在，[仓库](/learn/monorepo.html)已完整记录项目配置。Shell 则由你自己选择。在安装了 mise 和 Zsh 的新机器上，在 Hello 之外为个人设置创建独立目录。将以下内容保存为该目录中的 `mise.toml`。

```toml [mise.toml]
[bootstrap.mise_shell_activate]
zsh = true

[tools]
node = "24"

[tasks.bootstrap]
run = "node --version"
```

审阅文件，然后在该目录运行 `mise bootstrap --dry-run`。注意在未激活时 mise 会编辑哪些 Shell 启动文件，以及它会运行哪条 Node 命令。试运行不会更改 Shell 文件。

**试一试。**移除激活配置表，再比较两份方案。练习到此为止。确实要配置机器时，请先阅读[初始化指南](/bootstrap/setup.html)，再用 `mise bootstrap` 应用方案。它可以修改项目之外的文件。

## 将学习成果用于自己的仓库 {#take-it-to-your-own-repository}

选择团队反复使用的一条命令，将它改为任务。用[与 Hello 相同的步骤](/learn/team.html)在干净的检出副本中验证。接下来选择一份[语言指南](/core-tools.html)或[示例方案](/mise-cookbook/)，继续完成下一项改动。
