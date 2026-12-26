---
description: "将项目的 mise 工具和环境变量加入编程代理的非交互式 shell 的 PATH，并提供经过测试的 Claude Code 钩子。"
socialDescription: "让编程代理直接使用项目的 mise 工具，无需为每条命令添加 mise x。"
---

# 编程代理

Claude Code 或 Codex 等编程代理会在非交互式 shell 中运行每条命令。因此，`.zshrc` 或 `.bashrc` 中的 `mise activate` 不会在这些 shell 里运行，代理也就无法使用项目工具或 `[env]`，除非它用 [`mise x --`](/cli/exec.html) 包装命令，或 shell 能在 `PATH` 中找到 [shims](/dev-tools/shims.html)。

这两种方式都可行，但各有代价。包装每条命令很繁琐，代理也容易忘记。shims 会根据命令运行时所在目录解析工具；如果当前目录的配置没有选择某个工具，就会报错 `No version is set for shim`。

`mise activate` 在每次显示提示符前运行 `mise hook-env`，这个命令也可以在没有提示符的环境中运行。让智能体在每条命令前运行它，就能获得与已激活的交互式 shell 相同的 `PATH` 和环境变量。

## Claude Code {#claude-code}

### 安装插件 {#claude-code-plugin}

`mise` 插件会为本机的所有项目配置 Claude Code。在 Claude Code 会话中添加 mise 的插件市场，再从中安装插件：

```text
/plugin marketplace add https://mise.jdx.dev/claude-code/marketplace.json
/plugin install mise@mise
```

在终端中，使用相同的参数运行 `claude plugin`。钩子在会话启动时运行，因此之后请开启新会话。

插件由两部分组成，均使用你已安装的 mise：

- [下一节](#claude-code-hook)介绍的钩子，适用于 bash 和 zsh。如果 Claude 所用 Shell 的 `PATH` 中找不到 `mise`，钩子就不会执行任何操作。这时请将 mise 所在目录添加到 `PATH`，或使用绝对路径手动配置钩子。
- 一个简短的技能，引导 Claude 使用 [mise 内置的技能](#mise-skill)，使指令与你的版本相符。如果全局配置用另一个名为 `mise` 的技能替换了它，Claude 就会读取那个技能。你无须再为 Claude Code 执行 `mise skills sync`。

插件不会安装 mise 或项目工具，也不会将配置标记为可信。如果之前手动添加过钩子，请将其从 `settings.json` 中移除。在 Windows 上，钩子需要 Git Bash。

只有在 `/plugin` 中为此市场开启自动更新，Claude Code 才会自动更新其中的插件。运行 `claude plugin update mise@mise` 可手动更新此插件。

### 在云端会话中使用插件 {#claude-code-cloud}

[云端会话](https://code.claude.com/docs/en/claude-code-on-the-web)从你的 claude.ai 账户加载插件，不会使用本机的插件或仓库 `.claude/settings.json` 中指定的市场：

1. 在 [claude.ai](https://claude.ai/customize/plugins) 上将 `jdx/mise` 添加为插件市场，再从中添加 `mise` 插件。这里不能使用上面的地址，因为 claude.ai 需要指定仓库，且云环境默认允许的域名不包括 `mise.jdx.dev`。
2. 在云环境的设置脚本中安装 mise：

   ```sh
   npm install -g mise
   ```

3. 启动新会话，如果项目配置[需要信任](/security.html#configuration-trust)，请让 Claude 运行 `mise trust`。在此之前，`node` 等命令可能因信任错误而失败。

### 手动设置钩子 {#claude-code-hook}

Claude Code 会在运行每条 Bash 命令前加载 `$CLAUDE_ENV_FILE` 指定的文件。只有 `SessionStart`、`Setup`、`CwdChanged` 和 `FileChanged` 钩子可以写入该文件。将以下内容加入 `~/.claude/settings.json` 或项目的 `.claude/settings.json`：

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "[ -n \"$CLAUDE_ENV_FILE\" ] && echo 'eval \"$(mise hook-env -s bash)\"' >> \"$CLAUDE_ENV_FILE\"; true"
          }
        ]
      }
    ]
  }
}
```

钩子会追加一行：

```sh
eval "$(mise hook-env -s bash)"
```

如果 Claude Code 使用 zsh 运行命令，请改用 `-s zsh`。每条命令运行前都会执行这一行，因此会根据命令开始时代理所在的目录更新环境：代理运行 `cd subproject` 后，下一条命令就能使用该项目的工具；离开后，这些工具也会从环境中移除。它不会在一条命令执行过程中刷新，因此 `cd subproject && node --version` 中的 `node` 仍使用父项目的环境。如果上条命令之后没有变化，`hook-env` 不会输出内容，耗时只有几毫秒。

这行命令必须能找到 `mise`。安装程序可能没有将 `~/.local/bin` 加入未运行 `mise activate` 的 shell 的 `PATH`，代理使用的 shell 就属于这种情况。如果其中的 `command -v mise` 失败，请在钩子中写入绝对路径，例如 `eval "$(~/.local/bin/mise hook-env -s bash)"`。

如果希望整个会话都使用固定环境，也可以改为将 [`mise env`](/cli/env.html) 的输出写入文件。它会在会话开始时、会话启动所在目录中求值，之后不会跟随 `cd`：

```sh
mise env -s bash >> "$CLAUDE_ENV_FILE"
```

采用任一方式后，代理都可以直接运行 `node`、`cargo` 或 `python`，项目的 `[env]` 变量也会设置好。

mise 不会在这里自动安装缺失的工具。请先在项目中运行 [`mise install`](/cli/install.html)，或让代理运行该命令。mise 不会加载尚未[信任](/cli/trust.html)的配置。

## Codex {#codex}

Codex 默认通过登录 shell 运行命令，因此登录配置文件中的工具设置会生效。将 [shims 添加到登录配置文件](/dev-tools/shims.html#how-to-add-mise-shims-to-path)并在项目中运行 `mise install`。这种方式不如 Claude Code 的设置完整：它只会将项目的 `[env]` 变量添加到 shim 启动的工具及其子进程中，因此 shell 中运行 `echo "$FOO"` 仍看不到变量；当前目录配置没有选择的工具也会报错 `No version is set for shim`。请查阅 Codex 自身的文档，了解它如何选择 shell，因为 mise 无法更改这项行为。这里没有像 Claude Code 钩子那样对这种配置进行测试。

## 其他代理

凡是会在每条命令前加载文件，或允许你为 shell 指定 rc 文件的代理，都可以使用同一行命令。仅在会话启动时运行一次的命令本身并不足够，因为它只会更改该进程及其子进程的环境，后续命令不会继承。因此 Claude Code 钩子会把命令写入文件，而不是直接运行 `hook-env`。如果代理不支持这两种方式，可在登录配置文件中采用备用方案：[将 shims 加入 `PATH`](/ide-integration.html#adding-shims-to-path-default-shell)，并接受上述限制。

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

mise 自带一个名为 `mise` 的代理技能，与当前运行的版本相匹配。其 `SKILL.md` 会指引代理向 mise 查询合并后的配置，避免自行解析 `mise.toml`，并列出容易误判的规则。例如，`[vars]` 的值不能是由自定义键组成的表，遇到未知配置节时只会发出警告。旁边的 `docs/` 以 Markdown 格式保存本文档的所有页面，并提供索引和按节拆分的 [`mise.toml` 参考](/configuration/reference.html)，方便代理离线查询配置键、设置或命令。技能已编译进二进制文件，因此无论以何种方式安装，都与你的 mise 匹配：

```sh
mise skills ls
```

```text
Skill  Tool  Version    Path
mise   mise  2026.12.9  ~/.local/share/mise/builtin-skills/mise
```

在主目录下创建链接，让代理在所有项目中都能找到它：

```sh
mise skills sync --global
```

这会将技能链接到 `~/.agents/skills`，如果只有 `~/.claude/skills` 则链接到该目录，也可以链接到你[选择的目录](/dev-tools/skills.html#choose-a-skill-directory)。要仅在一个项目中使用，请指定目录，例如 `mise skills sync --dir .agents/skills`。直接运行 `mise skills sync` 只会链接项目自身工具的技能，对此技能的处理方式与全局工具的技能相同。开启 [`skills.auto_sync`](/configuration/settings.html#skills.auto_sync) 后，mise 会在下次安装后在主目录中创建链接。

链接指向的目录由 mise 原地重写，因此升级 mise 后链接依然有效。下次列出技能或安装工具时，mise 会更新其中的文件。

如果 [`[skills]`](/dev-tools/skills.html#declared-skills) 声明了名为 `mise` 的技能，或当前启用的工具提供了同名技能，就会用它替代内置技能。将 [`skills.builtin`](/configuration/settings.html#skills.builtin) 设为 `false` 即可排除内置技能。

### mise 发行版中的技能 {#mise-skill-packslip}

mise 的 [packslip](/dev-tools/backends/packslip.html) 也声明了同一技能，它以名为 `mise.skill.tar.gz` 的独立签名压缩包随 GitHub 发行版一起发布。任何能读取 packslip 的工具都可以链接该技能，无须运行随附的二进制程序。

这也包括用 mise 安装 mise 的情况：

```toml [mise.toml]
[tools]
"packslip:github.com/jdx/mise" = "latest"
```

该工具启用时，`mise skills ls` 会在该工具下列出一个 `mise` 技能，来自已安装的发行版。它描述的是该版本，可能与你正在运行的 mise 不同。由于它属于工具，`skills.builtin = false` 不会将它排除。为该工具设置 [`skills = false`](/dev-tools/skills.html#leave-out-a-tools-skills) 则会排除它，并重新列出内置技能。安装不含 `mise.skill.tar.gz` 的发行版时，也会使用内置技能。

## 以 Markdown 格式阅读文档 {#docs-as-markdown}

未安装技能的代理也能从网站读取相同的页面。将页面地址中的 `.html` 换成 `.md` 即可获取 Markdown 副本，例如 <https://mise.jdx.dev/configuration.md>。各节的首页是 `index.md`，例如 <https://mise.jdx.dev/tasks/index.md>。这些副本无需运行脚本，设置和 `mise.toml` 参考均已完整写出。

- <https://mise.jdx.dev/llms.txt> 列出所有页面，并为每页提供一行简介。其中的 CLI 概览链接到各个命令页面。
- <https://mise.jdx.dev/llms-full.txt> 将所有页面合并在一个文件中，大小约为 4 MB。

网站介绍最新发行版，技能介绍你安装的 mise 版本。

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
- [`mise doctor --json`](/cli/doctor.html) 会报告 mise 的诊断信息，包括缺失的安装项。安装目录中即使有文件，也可能缺少可执行文件。同样，[`--locked`](/dev-tools/mise-lock.html#restored-caches) 只检查下载内容，不检查安装目录中已有的文件。
- [`mise doctor project --json`](/configuration/project-diagnostics.html) 会运行你声明的检查。对于代理依赖的工具，请检查可执行文件及其版本是否符合预期，仅确认 `PATH` 上的同名命令运行成功还不够。请为系统库或服务等先决条件添加检查。这些检查会运行项目代码，mise 不会将其置于沙箱中。

特定安装项损坏时，建议使用干净的沙箱或新的私有安装目录。强制重新安装可能在新版本安装成功前移除旧版本。[`mise reshim`](/cli/reshim.html) 用于修复过时的垫片，无法补回缺失的二进制文件。请勿自动运行 `mise prune` 来修复共享存储，因为 [`mise ls --prunable --json`](/cli/ls.html) 根据跟踪的配置和运行中的进程列出未使用的版本，考虑的范围不限于当前检出目录。

## Worktrees {#worktrees}

代理经常在 Git worktree 中工作，例如 `.claude/worktrees/<name>`。`hook-env` 无需针对每个 worktree 单独设置，因为它会读取命令实际运行目录中的配置。shims 更容易在这里遇到问题：worktree 通常使用自己的配置解析工具，因此更容易出现 `No version is set for shim`。

已安装的工具位于 mise 数据目录中，而不是 worktree 里，因此新 worktree 无需重新安装工具。

## mise 在智能体中如何调整输出 {#agent-detection}

mise 通过 `CLAUDECODE` 或 `CODEX_SANDBOX` 等环境变量识别编程智能体，也支持通用的 `AI_AGENT`。识别结果只影响输出方式，命令获得的工具和变量保持原样：

- 与 CI 一样，进度会逐行追加输出，无需反复重绘进度条。
- 输出长度不受终端宽度限制。
- 隐藏提示和新版本通知。

## 相关内容

- [AI 助手（MCP）](/mcp.html)介绍如何通过 `mise mcp` 让助手读取项目的任务和配置并运行任务。
- [Shims](/dev-tools/shims.html)介绍 shims 与通过 `PATH` 激活环境的取舍。
