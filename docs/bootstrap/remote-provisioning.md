---
description: "以 root 身份连接新服务器，交接给普通账号，并选择如何在主机上安装 mise。"
---

# 预配远程主机 {#provision-a-remote-host}

以 root 身份连接新服务器，交接给普通账号，并选择如何在主机上安装 mise。

## 最初只有 root 的主机 {#hosts-that-start-with-only-root}

租用的服务器和云镜像通常只有 `root` 或 `ubuntu` 等单个账户，而你的配置会创建用于维护主机的账户，并禁止其他所有人通过 sshd 登录：

```toml
[bootstrap.remote.hosts.web1]
host = "203.0.113.10"
user = "ops"

[bootstrap.groups.ops]

[bootstrap.users.ops]
group = "ops"
shell = "/bin/bash"

[bootstrap.ssh.authorized_keys.ops]
key_files = ["keys/ops.pub"]

[bootstrap.files."/etc/sudoers.d/90-ops"]
content = "ops ALL=(ALL) NOPASSWD:ALL\n"
mode = "0440"

[bootstrap.files."/etc/ssh/sshd_config.d/010-mine.conf"]
content = "PermitRootLogin no\nAllowUsers ops\n"
notify = ["ssh"]

[bootstrap.services.ssh]
state = "running"
on_change = "reload"
```

首次运行之前，`ops` 无法登录。如果首次以 `root` 身份运行，就会将各用户专属部分（工具、用户服务、`~` 下的文件）全部放到 root 的主目录中，然后在执行中途将 root 锁在外面。请改用 `--initial-user` 指定主机最初提供的账户：

```sh
mise bootstrap remote web1 --initial-user root --dry-run
mise bootstrap remote web1 --initial-user root
```

mise 会分步移交主机，任一步骤失败都会立即停止：

1. 它会以 `ops` 身份连接。如果 `ops` 能登录并免密使用 sudo，就无须移交，运行照常继续，因此可以放心地在脚本中保留该选项。若 sudo 权限来自之前运行遗留的授权（见下文），则会保留至本次运行结束，随后移除。
2. 它以 `root` 身份连接，仅应用 [`[bootstrap.users]` 和 `[bootstrap.groups]`](/bootstrap/accounts.html) 以及 [`[bootstrap.ssh.authorized_keys]`](/bootstrap/ssh.html#authorized-keys)，跳过其中针对 `root` 自身的声明，以及 `root` 所属且被声明为不存在的组，因为更改执行此步骤的账户可能导致连接中断。其他内容均不会以 `root` 身份应用，包括文件、服务和防火墙。
3. 它会建立新连接，检查 `ops` 能否登录并免密使用 sudo。如果 `ops` 还没有此权限，mise 会通过 `/etc/sudoers.d/mise-first-run` 为本次运行临时授权，写入前先用 `visudo` 校验，然后再次检查。如果该路径已经存在并非 mise 写入的文件，则保留原文件并停止运行。
4. 它以 `ops` 身份执行完整的 `mise bootstrap`，随后移除 `/etc/sudoers.d/mise-first-run`。此时，配置声明的 sudo 规则（例如上面的 `/etc/sudoers.d/90-ops`）已就位。mise 随后会检查 `ops` 是否仍能免密使用 sudo，如果不能，就会发出警告，提示后续运行需要 `--ask-sudo-password`。

如果第 2 步或第 3 步失败，可能导致 `root` 无法登录的操作都还没有执行，`root` 仍可登录。请修复配置后重新运行命令。

此授权仅在本次运行中有效。写入授权后，无论因何停止，mise 都会将其移除，包括出现错误、第 4 步初始化失败或运行中断时。如果无法移除（例如连接断开），运行会失败并报告遗留文件。下次在主机上执行 `mise bootstrap` 时，会在结束时将其移除（需要时先使用），下次使用 `--initial-user` 运行时也会先保留再移除。`mise bootstrap status` 会一直报告该授权，直到移除为止。

mise 根据确切的内容（一行标记注释和一条规则）识别授权。如果该路径下存在其他文件，它只会报告，不会移除。一次只能从一台机器发起主机移交。两个并发的 `--initial-user` 运行会共享授权，先完成的那个会将其移除。如果第 4 步在配置写入自身的 sudo 规则前失败，`ops` 就只能登录，无法使用 sudo，因此下次使用 `--initial-user` 运行时会重新移交。

初始账户必须是 root 或拥有免密 sudo 权限，主机的清单条目（或 `--host user@host`）必须指定目标用户。第 1 步和第 3 步只使用密钥登录，不使用密码（交互式终端仍可能提示输入密钥口令）。试运行会显示第 2 步的计划并说明后续操作，只有账户存在后才能预览其余步骤。

`--initial-user` 不能与 `--adopt`、`--ask-sudo-password` 或 `--sudo-askpass` 同用，使用 `--only` 或 `--skip` 时必须保留 `accounts` 和 `ssh`。mise 会自行选择各步骤的账户，因此 `ssh_options` 和 `--ssh-option` 不能设置 `User`。第 2 步始终自行上传 mise，忽略 `remote_mise`、`bootstrap_command` 和 `install_mise`，因为这些设置会为 `root` 安装 mise。

## 在主机上准备 mise {#provisioning-mise-itself}

默认情况下，mise 会为每台主机提供与本机相同版本的 mise，这样主机就会像本机一样读取配置。如果当前 mise 可执行文件能在主机上运行，mise 会直接上传它；否则会下载适用于主机平台的该版本官方发行版（Linux x64、arm64 或 armv7，使用 glibc 或 musl；macOS x64 或 arm64），验证其签名和校验和，然后上传。同一平台的主机会共用一次下载。开始 bootstrap 前，mise 会在主机上运行 `mise version`，确认可执行文件能正常工作。

只有当前版本本身是官方发行版时，mise 才会替换为官方发行版。调试构建、带有本地更改的源码构建，或由 Linux 发行版打包的 mise 都不能替换；不在上述列表中的平台，或 mise 无法识别 libc 的 Linux 主机也不能替换。遇到这些情况时，请选择以下一种方式：

| 配置键或选项                               | 作用                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `mise_bin`、`--mise-bin`                   | 上传自行构建的 mise，例如适用于没有官方发行版架构的构建                                          |
| `remote_mise`、`--remote-mise`             | 使用主机上已经安装的 mise                                                                         |
| `bootstrap_command`、`--bootstrap-command` | 在主机上运行安装 mise 的 shell 命令，例如通过包管理器或站点安装程序安装                           |

```toml
[bootstrap.remote.hosts.arm-lab]
host = "arm-lab.example.com"
mise_bin = "./artifacts/mise-linux-armv5"

[bootstrap.remote.hosts.nix-builder]
host = "builder.example.com"
bootstrap_command = "nix profile install nixpkgs#mise"
```

每台主机只能设置其中一种；如果命令行指定了选项，则会替换主机清单中的设置。

`remote_mise` 是可执行文件名称或路径，不是 shell 表达式。单独的名称会通过主机的登录 `PATH` 查找；以 `~/` 开头的路径使用主机的主目录；绝对路径按原样使用。`./bin/mise` 等相对路径会在暂存的项目目录内解析，不能指向项目之外。

`bootstrap_command` 会在登录 shell 中运行。之后 mise 会启动新的登录 shell 来查找 `mise`，并优先选择该命令运行前不存在或已发生变化的可执行文件，避免 `PATH` 中较早出现的旧版本遮蔽新版本。如果无法判断哪个可执行文件是新安装的，mise 会停止并要求设置 `remote_mise`。试运行不会执行此命令：它会使用主机上已有的 mise，否则停止并要求设置 `remote_mise` 或 `mise_bin`。

::: details mise 如何判断当前可执行文件能否在主机上运行
mise 会检测主机的操作系统、架构，以及 Linux 上的 libc 系列。在 Linux 上，它还会读取可执行文件的 ELF 解释器。静态链接的可执行文件无需检查 libc。动态链接的可执行文件要求主机上具有相同的解释器路径和 libc 系列。对于 glibc，主机的加载器必须提供可执行文件所需的最高 `GLIBC_*` 符号版本；对于 musl，主机上的加载器版本不能低于本机。最终以主机上运行 `mise version` 的结果为准。

在为其他平台下载发行版之前，mise 会检查当前可执行文件是否与其官方发行版的某个签名校验和匹配。它会使用 minisign 签名和 mise 内置的发行密钥验证发行版的 `SHASUMS256.txt`，然后验证下载文件的 SHA-256 校验和。
:::

### 在主机上保留 mise {#leaving-mise-installed-on-the-host}

设置 `install_mise`，以便 mise 在运行结束后仍保留在主机上：

```toml
[bootstrap.remote]
install_mise = true

[bootstrap.remote.hosts.cache]
host = "cache.example.com"
install_mise = "/usr/local/bin/mise"
```

设为 `true` 时会安装到 `~/.local/bin/mise`，与 [mise.run](https://mise.run) 的安装位置相同。字符串值用于指定其他可执行文件路径。该路径必须是绝对路径或以 `~/` 开头，且不能是已存在的目录。命令行也支持相同的选项：

```sh
mise bootstrap remote cache --install-mise
mise bootstrap remote cache --install-mise=/usr/local/bin/mise
mise bootstrap remote cache --no-install-mise
```

指定路径时必须使用 `=`，因此单独的 `--install-mise` 不会误将主机名当作路径。`--install-mise` 会替换清单中设置的 `remote_mise` 或 `bootstrap_command`。在配置中，`install_mise` 可以与 `mise_bin` 配合使用，但不能与 `remote_mise` 或 `bootstrap_command` 同时使用，因为后两者已经会在主机上提供 mise。如果希望主机通过自己的包管理器管理安装，请使用 `bootstrap_command`。

mise 会安装原本只在暂存目录使用的可执行文件，再用它运行初始化，使目标主机最终使用与你运行的版本相同的版本。可以安全替换正在运行的 mise，相同的可执行文件不会再次上传。试运行会报告 mise 是否已安装在指定路径；如果本应安装，试运行会使用临时副本。

::: warning 保护安装目录
mise 不会使用 sudo 安装自身，因此 SSH 用户必须对安装路径具有写入权限；例如，要安装到 `/usr/local/bin/mise`，该用户必须拥有对应目录。其他拥有目录写入权限的人也可以替换该用户使用的 `mise`，因此应确保只有该用户可以写入目录。仅当主机上有 `sha256sum` 或 `shasum` 时，mise 才会检查已安装文件的摘要，而且检查无法覆盖之后发生的更改。若不设置 `install_mise`，mise 会改为暂存到私有的 `mktemp -d` 目录中。
:::

Installing mise does not put its directory on the host's `PATH`. The run
itself does not need it, because mise calls the installed executable by its
full path, but `mise` by name in a new terminal or over `ssh host mise` does,
and so do the [`[bootstrap.mise_shell_activate]`](/bootstrap/shell.html)
blocks. `~/.local/bin` is on `PATH` by default on many Linux distributions,
but not on macOS.

mise 不会为此修改主机的 shell 启动文件。初始化结束后，它会从 SSH 用户的登录 shell 读取 `PATH`。如果本次运行安装或替换了 mise，而该 `PATH` 缺少安装目录，mise 会发出警告，并为 shell 首先读取的启动文件提供一个 [`[dotfiles]` 单行条目](/dotfiles/edits.html#lines)。在默认使用 zsh 的 Mac 上：

```text
WARN  /Users/admin/.local/bin/mise is not on mac-mini's login PATH, so `mise` by name does not find it there; add /Users/admin/.local/bin to PATH in the login shell's startup file, for example with this entry in the bootstrap config:
[dotfiles]
"~/.zshenv/mise-path" = { line = 'export PATH="$HOME/.local/bin:$PATH"' }
```

将该条目加入远程主机使用的配置。下一次运行会在检查前应用它，警告随之消失。如果发现同一个可执行文件已安装，mise 只在调试输出中报告缺少的目录，因此每次安装只会发出一次警告。对于 bash，条目使用登录 shell 实际读取的 `~/.bash_profile`、`~/.bash_login` 或 `~/.profile`。对于 fish，使用 `~/.config/fish/config.fish`。当这些文件的位置受 `ZDOTDIR` 或 `XDG_CONFIG_HOME` 影响，或路径包含条目无法引用的字符时，警告只会指出要添加的目录。手写同样的条目可参考[先将 mise 加入 PATH](/bootstrap/shell.html#put-mise-on-path-first)。

返回[远程主机](/bootstrap/remote.html)。
