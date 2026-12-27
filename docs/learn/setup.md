---
description: "选择操作系统、Shell 和语言，获取安装步骤及可下载的 mise.toml。"
---

# 设置项目 {#set-up-your-project}

<script setup>
import SetupPlanner from "../components/setup-planner.vue"
</script>

选择操作系统、Shell 和工具，获取两部分设置。激活语句属于你的个人 Shell 配置文件。生成的 `mise.toml` 应放在项目目录中，便于与团队共享。将命令复制到终端后，它才会运行。

如果已经有团队配置，请[从该文件开始](/learn/join.html)。

<SetupPlanner />

## 检查每项改动 {#check-each-change}

1. 确认 mise 已安装。运行 macOS 或 Linux 安装程序后，用 `~/.local/bin/mise --version` 检查；在 Windows 上，请在新终端里运行 `mise --version`。如果失败，请[检查安装位置](/installing-mise.html)。
2. 打开一个新终端，运行 `mise doctor` [检查激活状态](/diagnose.html#activation)。
3. 在保存 `mise.toml` 的目录中运行 `mise config`，查找该路径。信任文件之前请先审阅。
4. 安装完成后，将 `mise ls --current` 与任务打印出的版本相比较。像 `24` 这样的请求可以匹配完整版本，例如 `24.10.0`。

## Next steps

- 偏好使用软件包管理器？请参阅[所有安装方式](/installing-mise.html)，然后用实际安装路径完成 [Shell 设置](/shell-setup.html)。
- 要将工具添加到现有项目，请用 `mise use node@24` 或 `mise use python@3.14`，再用 `mise ls --current` 确认选择的版本。
- 如果要体验带源码和测试的项目，可以[下载入门项目](/learn/starters.html)，或[逐步构建 Hello](/learn/run.html)。
