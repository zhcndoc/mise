---
description: "通过 mise bootstrap 将 mise 激活命令写入 bash、zsh 和 fish 启动文件，并设置登录 shell。"
socialDescription: "将 mise 激活命令写入 shell 启动文件，并设置登录 shell。"
---

# Shell 激活与登录 shell

`[bootstrap.mise_shell_activate]` 会将 mise 激活配置写入 Shell 启动文件，`[bootstrap.user]` 则设置登录 Shell。`mise bootstrap` 会同时应用两者，因此新机器只需运行一次即可配置好 Shell。

## 在 Shell 中激活 mise

对于 zsh，只需设置一个键：

```toml
[bootstrap.mise_shell_activate]
zsh = true
```

`zsh = true` 会将 shims 写入 `~/.zprofile`，并将激活配置写入 `~/.zshrc`。对于 Bash，可设置 `bash = true`，写入 `~/.bash_profile` 和 `~/.bashrc`。对于 fish，可设置 `fish = "auto"`，将配置写入 `~/.config/fish/config.fish`；详见[fish：交互式 Shell 中激活，其他情况下使用 shims](#fish-activation-interactively-shims-otherwise)。可以单独应用此部分，也可以在完整运行中一并应用：

```sh
mise bootstrap mise-shell-activate apply
mise bootstrap
```

这些配置块与[Shell 设置](/shell-setup.html)中手动添加激活配置时使用的内容相同。

### 先将 mise 加入 PATH

配置块会直接通过命令名调用 `mise`，因此启动文件运行时 `mise` 必须已经位于 `PATH` 中。通过 Homebrew 等软件包管理器安装时会自动处理这一点。若通过 [mise.run](/installing-mise.html) 安装到 `~/.local/bin`，请在运行配置块前先将该目录加入 `PATH`，例如在 zsh 最先读取的 `~/.zshenv` 中添加一条 [`[dotfiles]` 行条目](/dotfiles/edits.html)：

```toml
[dotfiles]
"~/.zshenv/local-bin" = { line = 'export PATH="$HOME/.local/bin:$PATH"' }
```

对于 Bash，请在 `~/.bash_profile` 和 `~/.bashrc` 中使用 `position = "prepend"` 添加相同行，使其位于配置块之前。对于 fish，请在 `~/.config/fish/config.fish` 中前置一行，将 `~/.local/bin` 加入 `PATH`。`mise bootstrap` 会先应用 `[dotfiles]`，再配置 Shell 激活，因此一次运行即可写入两者。

### 登录文件为何使用 shims

激活命令运行时会应用环境，之后则在每次显示提示符或切换目录时通过钩子更新环境。编辑器或其他程序启动时只会读取一次登录配置文件，并保留当时的环境；因此，如果在登录配置文件中执行完整激活，工具版本就会固定为登录 Shell 启动目录对应的版本。Shims 则会在每次运行工具时根据当前目录选择版本。因此，登录文件 `~/.zprofile` 和 `~/.bash_profile` 使用 shims，而交互式 Shell 读取的 `~/.zshrc` 和 `~/.bashrc` 使用完整激活。fish 只有一个启动文件 `config.fish`，所以 `fish = "auto"` 会区分两种情况：交互式 Shell 使用完整激活，其他情况下使用 shims。两者的对比请参阅 [Shims](/dev-tools/shims.html#overview)。

Bash 登录 Shell 会读取 `~/.bash_profile`，但不会读取 `~/.bashrc`。如果 `~/.bash_profile` 未加载 `~/.bashrc`，交互式登录 Shell 就只会获得 shims，而不会激活 mise。

## 选择文件和模式

每个键对应一种 Shell 或一个启动文件。Shell 键是该 Shell 默认文件的快捷设置，文件键则指定单个文件：

| 键             | Shell | 文件                         | 默认模式     | 默认模式下写入的配置块                 |
| -------------- | ----- | ---------------------------- | ------------ | -------------------------------------- |
| `bash_profile` | bash  | `~/.bash_profile`            | `shims`      | `eval "$(mise activate bash --shims)"` |
| `bashrc`       | bash  | `~/.bashrc`                  | `activate`   | `eval "$(mise activate bash)"`         |
| `zprofile`     | zsh   | `~/.zprofile`                | `shims`      | `eval "$(mise activate zsh --shims)"`  |
| `zshrc`        | zsh   | `~/.zshrc`                   | `activate`   | `eval "$(mise activate zsh)"`          |
| `zshenv`       | zsh   | `~/.zshenv`                  | `shims`      | `eval "$(mise activate zsh --shims)"`  |
| `fish`         | fish  | `~/.config/fish/config.fish` | `activate`   | `mise activate fish \| source`         |

另一种模式会添加或移除 `--shims`。`bash` 和 `zsh` 快捷设置会涵盖上表中的登录和交互式启动文件，但不会写入 zsh 每次运行脚本都会读取的 `~/.zshenv`；若要配置该文件，请显式设置 `zshenv`。

Every key takes one of these values:

| 值                                   | 效果                                                 |
| ------------------------------------ | ----------------------------------------------------- |
| `true`                               | 使用默认模式启用                                      |
| `false`                              | 禁用，即使更宽范围的配置已启用                         |
| `"activate"` 或 `"shims"`            | 使用指定模式启用；设置 Shell 键时应用于所有文件        |
| `"auto"`                             | 仅用于 fish：交互式时激活，其他情况使用 shims          |
| `{ enabled = true, mode = "shims" }` | 以表格形式指定相同设置；`enabled` 为必填项             |

For example, this puts shims in both zsh files:

```toml
[bootstrap.mise_shell_activate]
zsh = "shims"
```

Within one config file, shell keys apply before file keys, so `zsh = true` with
`zshrc = false` writes only `~/.zprofile`. Across config files, the most local
value for each file wins, so a project config can turn off one file that your
global config enables without changing the others.

These files are fixed paths in your home directory and ignore `ZDOTDIR`. If you
set `ZDOTDIR`, set `zsh = false` and add the blocks with
[`[dotfiles]` edits](/dotfiles/edits.html) on the files in that directory:

```toml
[dotfiles]
"~/.config/zsh/.zprofile/activate" = { block = 'eval "$(mise activate zsh --shims)"' }
"~/.config/zsh/.zshrc/activate" = { block = 'eval "$(mise activate zsh)"' }
```

此处仅支持 bash、zsh 和 fish。对于 PowerShell、Nushell 或其他 Shell，请按照[Shell 设置](/shell-setup.html)中的说明，通过 `[dotfiles]` 编辑项添加对应的 `mise activate` 行。

### fish：交互式 Shell 中激活，其他情况下使用 shims

交互式 Shell 和脚本都会读取 fish 的 `config.fish`。若要在命令提示符中完整激活，并在其他情况下使用 shims，请设置仅 fish 支持的 `auto` 模式：

```toml
[bootstrap.mise_shell_activate]
fish = "auto"
```

It writes this block:

```fish
if status is-interactive
    mise activate fish | source
else
    mise activate fish --shims | source
end
```

bash 和 zsh 已经通过登录与交互式启动文件区分了这两种情况，因此对这两种 Shell 设置 `auto` 会被忽略并显示警告。

## 已有启动文件

mise 只管理标记之间的内容，文件其余部分保持不变。标记格式与 [`[dotfiles]` 编辑项](/dotfiles/edits.html)使用的格式相同：

```sh
# >>> mise:activate >>> managed by mise — do not edit between markers
eval "$(mise activate zsh)"
# <<< mise:activate <<<
```

如果标记外已经有一行 `eval "$(mise activate zsh)"`，请将其删除，否则激活会运行两次。应用更改后，请打开新的 Shell 并运行 `mise doctor`；修改启动文件不会影响已在运行的 Shell。mise 只会在运行 `mise bootstrap` 或 `mise bootstrap mise-shell-activate apply` 时编辑这些文件。

如果 `[dotfiles]` 已覆盖某个文件，mise 会跳过该文件的配置块，且不显示警告：

- 将整个文件部署到相同路径的条目。
- 在相同路径使用 `activate` ID 的编辑项，例如 `"~/.zshrc/activate"`。

如果文件使用 `mode = "track"` 或 `mode = "track-local"` 进行跟踪，mise 仍会写入配置块，因为跟踪只记录文件历史，不会写入文件。若要写入自定义配置块，请使用 `[dotfiles]` 编辑项，如上方 `ZDOTDIR` 示例所示。

## 预览并应用

```sh
mise bootstrap mise-shell-activate status            # show each block's state
mise bootstrap mise-shell-activate status --missing  # exit 1 if a block is missing or differs
mise bootstrap mise-shell-activate apply --dry-run   # print the edits
mise bootstrap mise-shell-activate apply --yes       # apply without a prompt
```

`mise bootstrap shell` 是较短的别名。`status --json` 会为每个文件返回一个条目，包含 `target`、`shell`、`path`、`mode` 和 `state`。状态可以是 `missing`、`applied` 或 `differs`；若状态为 `differs`，还会包含 `reason`。

## 设置登录 Shell {#set-your-login-shell}

`[bootstrap.user]` 用于设置当前用户的登录 Shell。以下配置会通过 Homebrew 安装 fish，并在 Apple Silicon Mac 上将其设为登录 Shell：

```toml
[bootstrap.packages]
"brew:fish" = "latest"

[bootstrap.user]
login_shell = "/opt/homebrew/bin/fish"
```

`mise bootstrap` installs packages before it changes the login shell, so one run
does both. When you run `mise bootstrap user apply` on its own, install the
请先安装 Shell。该值可以是绝对路径（例如 `/bin/zsh`），也可以是单独的 Shell 名称，详见[下文](#use-a-shell-name)。如果设置相对路径（例如 `bin/zsh`），mise 会发出警告并忽略。

### 使用 Shell 名称 {#use-a-shell-name}

如果各台机器上的 Shell 安装路径不同，可填写可执行文件名称而不是路径，以便共享同一份配置：

```toml
[bootstrap.packages]
"brew:fish" = "latest"

[bootstrap.user]
login_shell = "fish"
```

mise 会在检查或应用设置时解析名称，此时 `bootstrap.packages` 已安装 shell。它先搜索 `PATH`（跳过 mise 的 shims 目录），再按顺序检查包管理器常用位置（`~/.linuxbrew/bin`、`/opt/homebrew/bin`、`/usr/local/bin`、`/home/linuxbrew/.linuxbrew/bin`、`/usr/bin`、`/bin`），并使用找到的第一个可执行文件。解析出的路径将写入 `/etc/shells`、传给 `chsh`，也会显示在 `mise bootstrap user status` 中（`--json` 输出中的 `resolved`）。

完整运行 `mise bootstrap` 时，[软件包管理器插件](/bootstrap/packages/plugins.html)提供的 Shell 会在设置登录 Shell 的阶段之后安装（详见[运行顺序](/bootstrap.html#how-it-runs)），因此首次运行时找不到名称；使用绝对路径也无法避免这一问题。请先运行 `mise bootstrap --skip user` 安装插件软件包，再运行 `mise bootstrap user apply`。

如果未找到可执行文件，`status` 会报告 `not installed`；`apply` 会失败，但不会修改 `/etc/shells` 或用户账户；`apply --dry-run` 则会说明安装后才能解析路径。

许多系统只接受 `/etc/shells` 中列出的 Shell，因此当路径不在其中时，mise 会先将其添加进去。随后，如果账户当前的 Shell 不同，mise 会用 `chsh` 修改它。

`/etc/shells` is usually owned by root. When mise cannot write it directly, it
uses sudo, which can prompt for a password in an interactive terminal; otherwise
mise needs passwordless sudo, and it never elevates when
[`system_packages.sudo`](/configuration/settings.html#system_packages.sudo) is
`false`.

在 Linux 和 macOS 上，即使 sudo 不需要密码，以你的身份运行 `chsh -s /opt/homebrew/bin/fish` 仍会询问账户密码。没有终端可供询问时，命令会失败。root 执行 `chsh` 则无须回答任何问题。因此，允许使用 sudo 时，mise 会先尝试以 root 身份执行 `chsh`：

- mise 会运行 `sudo -n chsh -s /opt/homebrew/bin/fish <user>`。使用 `-n` 后，sudo 不会询问密码，只会执行 `chsh` 或拒绝执行。如果存在适用于 `chsh` 的 `NOPASSWD` 规则，或 sudo 还记得你在本次运行中先前输入的密码，就能执行该命令。
- 如果没有终端但有 `SUDO_ASKPASS` 辅助程序（包括使用 [`--ask-sudo-password`](/bootstrap/remote-fleet.html#sudo) 的情况），mise 会改用 `sudo -A chsh -s /opt/homebrew/bin/fish <user>`，由辅助程序提供密码。
- 如果 sudo 拒绝执行，mise 会告知你，并以你的身份运行 `chsh -s /opt/homebrew/bin/fish`。该命令会在终端中要求输入密码，没有终端就会失败。sudo 会在日志中记录被拒绝的命令。
- 如果没有安装 sudo，或已通过 `system_packages.sudo = false` 禁用它，mise 会直接以你的身份运行 `chsh`，不会尝试 sudo。此步骤不使用 `doas` 或 `run0`。

如果 `chsh` 本身报错，例如 `/etc/passwd` 已锁定，此步骤就会结束。

以 root 身份运行的 `chsh` 即使遇到不存在或账户无权执行的 Shell，也只会警告并继续设置，导致该账户无法再登录。因此，mise 只会将你的账户有权执行的文件传给通过 sudo 运行的 `chsh`。仅其他用户具有执行权限并不算数，例如你自己的文件权限模式为 `0641`。对于其他路径，mise 会询问 sudo 是否允许执行 `chsh`。如果允许，此步骤会失败，登录 Shell 保持不变。如果不允许，路径会交给你自己的 `chsh`，由它拒绝。mise 本身以 root 身份运行（`sudo mise ...`）时不会进行此检查。

`apply --dry-run` 不执行任何操作，因此无法实际尝试 sudo。它会询问 sudo 能否免密执行该命令（`sudo -n -l chsh -s /opt/homebrew/bin/fish <user>`），如果可以就打印 `sudo -n chsh ...`，否则打印 `chsh ...`。如果有 `SUDO_ASKPASS` 辅助程序但没有终端，就会打印 `sudo -A chsh ...`，不调用辅助程序。sudo 的回答可能与实际运行情况不同：

- 如果其他命令有 `NOPASSWD` 规则，sudo 可能回答可以，但执行 `chsh` 时仍需要密码。此时实际运行最终会使用你自己的 `chsh`。
- 如果 sudoers 中有 `Defaults listpw=always`，列出权限也需要密码，sudo 就会对 `NOPASSWD` 规则允许执行的命令回答不可以。实际运行时仍会先尝试 sudo，并通过它更改 Shell。
- 在 sudo 需要密码的主机上，完整的 `mise bootstrap --dry-run` 会显示普通的 `chsh`，但实际运行时，之前的步骤已经询问过 sudo 密码，因此 `sudo -n chsh` 可以成功执行。

This changes only the account's login shell. It does not affect the shell you
are in, so `mise bootstrap` ends with a follow-up reminding you to start a new
login session. It also does not set up [activation](#activate-mise-in-your-shell)
in the new shell.

`login_shell` is a template, so it can use `[vars]` and the other
[template variables](/templates.html), such as
<code v-pre>login_shell = "{{ vars.brew_prefix }}/bin/zsh"</code>. mise renders it without
`exec()`.

A project config can override a global `login_shell`; the most local value
wins. mise changes the login shell only when you run `mise bootstrap` or
`mise bootstrap user apply`. When mise itself runs under `sudo`, it checks and
changes the shell of `SUDO_USER` rather than root, while a plain root session,
such as a container, changes root's shell. On Windows, or where `chsh` is
missing, mise skips the setting and `status` reports it as skipped.

```sh
mise bootstrap user status            # show the login shell state
mise bootstrap user status --missing  # exit 1 if the shell differs or is not listed
mise bootstrap user apply --dry-run   # print the commands instead
mise bootstrap user apply --yes       # apply without a prompt
```

## 另请参阅

- 这些部分在执行顺序中的位置，请参阅 [Bootstrap](/bootstrap.html#how-it-runs)。
- 若要手动激活 mise 或设置 Shell 补全，请参阅 [Shell 设置](/shell-setup.html)。
- 若要添加自定义配置块和行，请参阅[编辑文件的一部分](/dotfiles/edits.html)。
