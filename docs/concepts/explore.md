---
aside: false
sidebar: false
pageClass: playground-page
description: "切换示例配置文件，比较版本请求、环境变量、PATH 和锁定安装。"
---

# 探索项目 {#explore-a-project}

<script setup>
import ProjectExplorer from '/components/project-explorer.vue'
</script>

关闭 `mise.local.toml`，看看最终选中了哪个 Node 版本。再切换到 `~/app/site`，看看 `GUEST` 来自哪里。此示例在浏览器中运行。

<ProjectExplorer />

## 在本机追踪结果 {#trace-the-result-on-your-machine}

1. **文件。**运行 `mise config`。在示例中，项目覆盖全局默认值。本地文件更改 Node 请求，同时继承项目的 `GUEST`。[全局覆盖](/configuration.html#override-file)等设置可能会改变你机器上的顺序。
2. **请求。**使用 `mise ls --current` 查看。如果请求是 `24`，且同系列中只安装了 24.10.0，普通运行可使用 24.10.0。如果锁文件记录的是 24.11.0，`mise install --locked` 就会安装那个确切的版本。缺少条目时，严格安装会停止。[其他后端](/dev-tools/versions.html)各有自己的版本规则。
3. **环境。**使用 `mise exec -- node -p process.env.GUEST` 仅查看示例变量。诊断时避免输出私有值。
4. **PATH。**在 POSIX Shell 中比较 `mise which node` 和 `command -v node`。[Shim](/dev-tools/shims.html)负责分派命令，因此其路径与最终可执行文件不同。`mise doctor path --full` 会显示 mise 构造的 PATH。

如需查看任务依赖，可以[在交互试验场中编辑任务图](/configuration/playground.html)。如果实际运行的命令与你预期不同，请[诊断差异](/diagnose.html)。
