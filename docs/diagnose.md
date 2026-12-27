---
description: "逐项检查运行时、Shell、配置、CI、任务和安装问题。"
---

# 引导式诊断 {#guided-diagnosis}

<script setup>
import Diagnosis from '/components/diagnosis.vue'
</script>

从出现问题的目录开始。选择最符合的症状。检查在你的终端运行，无需将输出粘贴到这里。

<Diagnosis />

## 检查运行时和项目 {#check-the-runtime-and-project}

在出问题的目录运行 `mise ls --current`，将来源列与 `mise config` 的结果对照。检查是否存在本地覆盖、意外启用了[配置环境](/configuration/environments.html)，或禁用了[版本文件](/dev-tools/versions.html#idiomatic-version-files)。

比较通过 mise 和直接运行时选用的运行时。例如，使用 `mise exec -- python --version` 和 `python --version`。Go 用 `go version`，Rust 用 `rustc --version`，Java 用 `java -version`。

在 CI 中，检出后在故障步骤的同一工作目录重复检查。如果锁定安装失败，请[检查锁文件是否包含执行器的平台](/dev-tools/lock-ci.html#checking-the-lockfile)。

## 检查 Shell 激活 {#activation}

如果 `mise doctor` 报告未激活或缺少 Shim，请按命令需要运行的场景选择排查步骤。

- **交互式终端。**按 [Shell 设置](/shell-setup.html)操作，打开新终端后再运行 `mise doctor`。在 PowerShell 中用 `Get-Command node` 查看实际选中哪个命令；在 POSIX Shell 中用 `command -v node`。
- **编辑器。**[比较调试器和终端的路径](/ide-integration.html#diagnose-an-editor-mismatch)。重启编辑器，让它继承新的 PATH。
- **脚本或 CI。**运行 `mise exec -- node --version`，或[直接运行任务](/continuous-integration.html)。无需提示符钩子。

比较 `mise ls --current`、`mise which node` 和 `node --version`。如果前两项与项目配置不符，请[追踪配置优先级](/concepts/explore.html)。如果只有最后一项不同，请[检查 PATH 顺序](/troubleshooting.html#the-wrong-version-of-a-tool-is-being-used)。

## 检查安装和任务错误 {#check-installation-and-task-errors}

- **安装失败。**在 `mise install --verbose` 中查找第一个失败原因。请检查[锁文件条目](/errors.html#not-in-lockfile)、[HTTP 错误](/errors.html#http-403)或[安装程序日志](/errors.html#failed-to-install)。
- **缺少任务。**比较 `mise tasks ls` 和 `mise tasks --all`。检查[任务发现](/tasks/task-discovery.html)和 [monorepo 的任务命名方式](/tasks/monorepo.html)。
- **任务失败。**用 `mise tasks info test` 查看定义（将 `test` 替换成任务名称），再寻找[第一条失败的命令](/errors.html#command-failed)。

在同一目录和 Shell 中重新运行原命令。如果终端中已正常运行，但 CI 或编辑器中仍会失败，请比较这两个场景中的工作目录和可执行文件路径。

还没解决？请查找[具体错误消息](/errors.html)，或[收集诊断信息](/troubleshooting.html#mise-is-failing-or-not-working-right)。分享日志之前请移除密钥和私有路径。
