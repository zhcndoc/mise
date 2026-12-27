---
description: "为 Claude Code、Codex 或其他为每条命令启动新进程的代理设置 Shell 钩子。"
---

# 代理的 Shell 设置 {#agent-shell-setup}

为 Claude Code、Codex 或其他为每条命令启动新进程的代理设置 Shell 钩子。

交互式 Shell 通常在显示提示符时更新 PATH。新启动的非交互式 Shell 可能从不运行该钩子。对于单条命令，试用 `mise exec -- node --version`。若使用较长的会话，请在启动命令的进程中求值 Shell 钩子的输出。[Shim](/dev-tools/shims.html)需要在命令的工作目录中有一个选定的版本。

## Claude Code {#claude-code}

### 安装插件 {#claude-code-plugin}

`mise` 插件会为本机的所有项目配置 Claude Code。在 Claude Code 会话中添加 mise 的插件市场，再从中安装插件：

```text
/plugin marketplace add https://mise.jdx.dev/claude-code/marketplace.json
/plugin install mise@mise
```

在终端中，使用相同的参数运行 `claude plugin`。钩子在会话启动时运行，因此之后请开启新会话。

插件由两部分组成，均使用你已安装的 mise：

- [下一节](/agents/shells.html#claude-code-hook)介绍的钩子，适用于 bash 和 zsh。如果 Claude 所用 Shell 的 `PATH` 中找不到 `mise`，钩子就不会执行任何操作。这时请将 mise 所在目录添加到 `PATH`，或使用绝对路径手动配置钩子。
- 一个简短的技能，引导 Claude 使用 [mise 内置的技能](/agents/skill.html#mise-skill)，使指令与你的版本相符。如果全局配置用另一个名为 `mise` 的技能替换了它，Claude 就会读取那个技能。你无须再为 Claude Code 执行 `mise skills sync`。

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

Codex runs commands through your login shell by default, so the tools in your
login profile apply. Add [shims to your login profile](/dev-tools/shims.html#how-to-add-mise-shims-to-path)
and run `mise install` in the project. Shims are weaker than the Claude Code
setup: they put a project's `[env]` variables only on the tool they launch and
its children, so `echo "$FOO"` in the shell still sees nothing, and a tool the
current directory's config does not select fails with `No version is set for
shim`. Check
Codex's own documentation for how it selects the shell, because mise cannot
change that. This setup has not been tested here the way the Claude Code hook
has.

## 其他代理 {#other-agents}

如果代理在每次执行命令前会加载某个文件，或允许为其 Shell 指定 rc 文件，就可以使用同一行。只在会话开始时运行一次的命令无法满足要求，因为它只会更改自身和子进程，后续命令不会继承。所以 Claude Code 的钩子会写入文件，而不是自行运行 `hook-env`。如果代理两种方式都不支持，则可以在登录配置中[将 Shim 加入 `PATH`](/ide-integration.html#adding-shims-to-path-default-shell)。它们需要在工作目录中有一个选定的版本。

返回[编程代理](/agents.html)。
