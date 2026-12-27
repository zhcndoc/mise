---
description: "将项目的 mise 工具和环境变量加入编程代理的非交互式 shell 的 PATH，并提供经过测试的 Claude Code 钩子。"
socialDescription: "让编程代理直接使用项目的 mise 工具，无需为每条命令添加 mise x。"
---

# 编程代理 {#coding-agents}

如果项目命令在终端中正常运行，在编程代理中却失败，请检查两处的工作目录和可执行文件。对于受信任的 Node 项目，请在两个会话中分别从项目根目录运行以下命令。

```sh
mise ls --current node
mise which node
node -p process.execPath
mise exec -- node -p process.execPath
```

首先比较选中的版本和配置文件。如果有差异，请[追踪配置](/diagnose.html)。如果只有直接运行 `node` 失败或显示的路径不同，可能是代理 Shell 启动时未加载交互式配置。可以试用 `mise exec -- node --version` 或运行项目任务。最后在新的代理 Shell 中重跑原命令，确认问题已解决。

- [设置代理的 Shell](/agents/shells.html)，在每次运行命令时加载环境。
- 当代理从新检出的副本开始时，请[准备沙箱或工作树](/agents/sandbox.html)。
- [给代理提供内置文档](#mise-skill)，对应当前安装的版本。

## mise 在项目中负责哪些工作 {#mise-status}

如果代理只把 mise 当作版本管理器，就可能使用 direnv、Makefile 目标或设置脚本来完成项目已经交给 mise 的工作。`mise status` 会显示当前目录下的项目声明了哪些内容：

```sh
mise status
```

```text
mise 2026.12.9 in ~/src/app

Config files (lowest precedence first; `mise config ls`)
  ~/.config/mise/config.toml  (global)
  ~/src/app/mise.toml

Tools (`mise ls --current`)
  node    24.11.0 (requested 24)
  python  3.13.1  missing
  and 4 tools from global config

Tasks (`mise run <task>`; `mise tasks ls`)
  build  Build the app
  test   Run the tests

Environment (names only; `mise env` prints values)
  sets: NODE_ENV, DATABASE_URL
  loads: .env

Lockfile
  ~/src/app/mise.lock

Next
  `mise install` installs the missing tools.
```

它不会打印环境变量的值，只会列出不受信任的配置，既不加载也不提示信任，因此可以在未经审查的检出目录中安全运行。版本解析只使用已安装的内容和缓存，无须联网。`mise status --json` 可向脚本提供相同的摘要。

使用 mise 的项目可将以下工作交给它：

| 原有工具 | 对应功能 |
| --------------------------------------------- | ----------------------------------------------------------------- |
| nvm、pyenv、asdf | `[tools]` 和 [`mise use`](/cli/use.html) |
| direnv 和 `.envrc` | `[env]` 和 [`mise set`](/cli/set.html) |
| Makefile 目标、`justfile` 配方、脚本 | `[tasks]` 和 [`mise run`](/cli/run.html) |
| Renovate 或 Dependabot | [`mise upgrade --pr`](/dev-tools/upgrade-prs.html)（实验性） |

项目依赖包仍由 npm、uv、cargo 等包管理器安装，mise 提供运行它们所需的工具。加上 `--deps` 后，`mise upgrade` 还会在同一个拉取请求中，按照清单规定的版本范围更新已有的 Cargo、npm 和 uv 锁文件。已经统一使用 make 或 direnv 的项目可以继续沿用，直到决定迁移。

要在 `AGENTS.md` 或 `CLAUDE.md` 中引导代理查看这些信息，只需一行：

```md
This project uses mise for its tools, environment variables and tasks. Run
`mise status` before adding a version manager, an `.envrc`, or a Makefile target.
```

[`mise skills sync --agents-md`](/cli/skills/sync.html) 会自动将这一行追加到 `AGENTS.md` 末尾。如果只有 `CLAUDE.md`，就追加到该文件中。如果两者都不存在，则新建 `AGENTS.md`。如果文件已提及 `mise status`，它不会写入任何内容。若 `CLAUDE.md` 链接到 `AGENTS.md`，它会跟随链接写入，确保这行内容只出现一次。加载技能的代理无需这一行，也能从 [mise 技能](#mise-skill)获得相同的指引。

## mise 技能 {#mise-skill}

运行 `mise skills ls`，找到内置的 `mise` 技能。它包含如何使用项目的说明，以及一份本地文档。请参阅[内置技能](/agents/skill.html)，了解安装方式、发行制品以及如何以 Markdown 格式读取指定页面。

## mise 在智能体中如何调整输出 {#agent-detection}

mise 通过 `CLAUDECODE` 或 `CODEX_SANDBOX` 等环境变量识别编程智能体，也支持通用的 `AI_AGENT`。识别结果只影响输出方式，命令获得的工具和变量保持原样：

- 与 CI 一样，进度会逐行追加输出，无需反复重绘进度条。
- 输出长度不受终端宽度限制。
- 隐藏提示和新版本通知。

## 相关内容 {#related}

[给代理提供 Python 检查命令](/mise-cookbook/team.html#agents)，验证其运行时，并运行与 CI 相同的测试。

- [AI 助手（MCP）](/mcp.html)介绍如何通过 `mise mcp` 让助手读取项目的任务和配置并运行任务。
- [Shims](/dev-tools/shims.html)介绍 shims 与通过 `PATH` 激活环境的取舍。
