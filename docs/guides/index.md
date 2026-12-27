---
description: "根据项目、团队、编辑器、CI 执行器或开发机器选择工作流。"
---

# 查找指南 {#find-a-guide}

从[可运行的示例](/mise-cookbook/)入手，或直接选择你想进行的更改。首次创建项目时，可以[逐步学习 mise](/learn/)。

## 设置项目 {#set-up-a-project}

| 我想…… | 从这里开始 | 接下来 |
| ----------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| 选择运行时 | [语言指南](/core-tools.html) | [保留现有版本文件](/dev-tools/versions.html#idiomatic-version-files) |
| 添加命令行工具 | [查找工具短名称](/registry.html) | [安装工具](/dev-tools/) |
| 加载项目变量 | [使用环境变量文件](/environments/#env-file) | [保护密钥](/environments/secrets/) |
| 自动运行命令 | [编写任务](/tasks/) | [并行运行检查](/tasks/architecture.html) |
| 启动本地服务 | [开发环境服务栈](/daemons/development-stack.html) | [隔离工作树](/daemons/worktrees.html) |

## 自动更新依赖 {#automate-dependency-updates}

[预览更新拉取请求](/dev-tools/upgrade-prs.html)，涵盖工具、项目软件包、GitHub Actions 和 Docker 镜像。这项实验性功能会在 GitHub 上发布拉取请求。如果已使用机器人，可以[从 Renovate 或 Dependabot 迁移一个分组](/dev-tools/update-migration.html#pilot)，并比较首次变化的锁文件。

## 带领团队上手 {#bring-a-team-on-board}

- [逐步采用 mise](/walkthrough.html)，并[验证新检出的副本](/learn/join.html)。
- [配置编辑器](/ide-integration.html)、[编程代理](/agents.html)和 [MCP](/mcp.html)。
- 为 [CI](/continuous-integration.html) 和 [Docker](/mise-cookbook/docker.html) [锁定版本](/dev-tools/mise-lock.html)。
- [在 monorepo 中共享任务](/tasks/monorepo.html)，并[检查项目要求](/configuration/project-diagnostics.html)。

## 设置电脑 {#set-up-a-computer}

[规划机器设置](/bootstrap/setup.html)、[管理点文件](/dotfiles.html)或[激活 Shell](/shell-setup.html)。对于注册表之外的工具，可以[选择后端](/dev-tools/backends/)或[编写插件](/plugins.html)。
