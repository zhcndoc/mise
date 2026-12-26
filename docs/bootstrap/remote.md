---
description: "通过 SSH 根据主机清单或临时指定的主机，在其他机器上应用 bootstrap 配置。"
socialDescription: "通过 SSH 在其他机器上应用 bootstrap 配置。"
---

# 远程主机

`mise bootstrap remote` 通过 SSH 将 bootstrap 项目发送到其他机器，在每台机器上暂存 mise 并运行 `mise bootstrap`。目标主机来自配置中的清单，或通过命令行 `--host` 指定。

| 主题 | 章节 |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| 移交最初仅有 root 账户的新服务器（`--initial-user`） | [最初只有 root 的主机](#hosts-that-start-with-only-root) |
| 声明主机、标签和各主机的模板值 | [清单](#inventory-configuration)和[各主机的值](#per-host-values) |
| 在多台主机上并行运行或按带健康检查的批次运行 | [多台主机](#several-hosts)和[滚动应用](#rolling-apply) |
| 在主机之间安全转发 sudo 密码 | [Sudo](#sudo) |
| 在整个运行或单台主机的处理前后执行本地命令 | [在运行前后于本机执行命令](#controller-hooks) |
| 在主机上安装配置或设置仓库（`--adopt`） | [在主机上接管配置仓库](#private-configuration-repositories) |
| 检查主机连通性、mise 版本和配置偏差（`remote status`） | [检查主机](#remote-status) |
| 在多台主机上执行临时命令（`remote exec`） | [在主机上执行命令](#remote-exec) |
| 让主机定时拉取已签名的提交 | [改由主机主动拉取](#pull-mode) |
| 在运行期间共享本地 GitHub 凭据 | [借用 GitHub 访问权限](#borrow-github-access) |

## 要求

- 运行命令的机器（Linux、macOS 或 Windows）需要安装 OpenSSH 的 `ssh` 和 `tar`。
- 每台主机都需要 POSIX shell 以及 `cksum`、`mktemp`、`tar` 和 `uname`。精简系统镜像可能需要先安装这些工具。
- 暂不支持使用原生 SSH 和 PowerShell 的 Windows 主机。

## 首次运行

请使用已检查过 bootstrap 配置的项目，并选择一台当前已能通过 SSH 访问的主机。将 `devbox` 替换为你的 SSH 主机名或别名：

```sh
ssh devbox uname -s
mise bootstrap remote --host devbox --dry-run
mise bootstrap remote --host devbox
```

`--source <DIR>` 用于指定要发送的项目目录。默认值为当前目录，或者主机清单中该主机的 `source`。远程试运行仍会建立连接、发送项目、暂存 mise 并检查主机；它只会跳过 bootstrap 的更改，因此不是离线计划。

mise 会为它在主机上执行的每个步骤打印一行，随后显示主机上的 `mise bootstrap` 输出，包括其中的提示：

```text
mise bootstrap remote devbox (you@devbox)
mise devbox: uploading /home/you/project/.
mise devbox: staging mise
mise devbox: using mise 2026.11.0 linux-x64 (2026-11-20)
mise devbox: running mise bootstrap
```

添加 `-v`（或设置 `MISE_VERBOSE=1`）还可查看 mise 内部运行的每条 `ssh` 命令。某条命令失败时，错误会列出该命令及其输出。

::: warning 主机不会保留 mise
默认情况下，mise 会在临时暂存目录中运行，之后再删除该目录。主机会保留安装在 `~/.local/share/mise` 下的工具，但不会保留 mise 本身。如果配置会写入 shell 激活设置、运行用户服务，或需要在主机上再次执行，请添加 `--install-mise`。参见[在主机上保留 mise](#leaving-mise-installed-on-the-host)。
:::

如果仓库中包含本地密钥或生成的数据，请先检查项目实际发送的内容；参见[发送哪些内容](#what-gets-sent)。

### 最初只有 root 的主机 {#hosts-that-start-with-only-root}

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

## 主机清单 {#inventory-configuration}

在 `[bootstrap.remote.hosts]` 下声明主机，以便按名称或标签选择：

```toml
[bootstrap.remote]
source = "."
exclude = [".env.local", "artifacts"]
mise_env = ["linux", "server"]

[bootstrap.remote.hosts.cache]
host = "cache.example.com"
user = "ubuntu"
tags = ["cache", "production"]
mise_env = ["linux", "cache"]
```

| 键                  | 配置位置                       | 说明                                                                        |
| ------------------- | ------------------------------ | --------------------------------------------------------------------------- |
| `host`              | 主机条目                       | SSH 主机名或别名（必填）                                                    |
| `user`              | 主机条目                       | SSH 用户                                                                    |
| `port`              | 主机条目                       | SSH 端口                                                                    |
| `identity_file`     | 主机条目                       | SSH 私钥                                                                    |
| `ssh_options`       | 主机条目                       | OpenSSH `-o` 选项，例如 `ServerAliveInterval=30`                            |
| `tags`              | 主机条目                       | 供 `--tag` 选择的标签                                                       |
| `vars` | `[bootstrap.remote]` 或某台主机 | 主机模板使用的值，详见[各主机的值](#per-host-values) |
| `source`            | `[bootstrap.remote]` 或主机条目 | 要发送的本地项目目录                                                        |
| `exclude`           | `[bootstrap.remote]` 或主机条目 | 从发送内容中排除的匹配模式                                                 |
| `copy_link`         | `[bootstrap.remote]` 或主机条目 | 将指定符号链接作为其目标发送                                                |
| `copy_links`        | `[bootstrap.remote]` 或主机条目 | 将所有符号链接都作为其目标发送                                              |
| `mise_env`          | `[bootstrap.remote]` 或主机条目 | 在主机上加载的[配置环境](/configuration/environments.html)                  |
| `install_mise`      | `[bootstrap.remote]` 或主机条目 | 在主机上保留 mise：`true`、`false` 或可执行文件路径                         |
| `mise_bin`          | 主机条目                       | 要上传的本地 mise 可执行文件                                                |
| `remote_mise`       | 主机条目                       | 主机上已安装的 mise                                                         |
| `bootstrap_command` | 主机条目                       | 用于在主机上安装 mise 的 shell 命令                                         |
| `forward` | `[bootstrap.remote]` | 在本机解析并转发的机密输入 |

各主机的最终设置遵循以下规则：

- 相对路径形式的 `source`、`identity_file` 和 `mise_bin`，相对于声明它们的配置文件解析。
- 顶层的 `source`、`mise_env`、`install_mise`、`copy_link` 和 `copy_links` 是同一配置文件中所声明主机的默认值。除 `copy_link` 会在默认值上追加外，主机自身的值会替换默认值。设置 `install_mise = false` 可让某台主机不采用默认值。
- 顶层 `vars` 为同一配置文件中声明的主机提供默认值。主机的 `vars` 会逐键覆盖默认值。
- 每个已加载配置文件中的顶层 `exclude` 模式都会应用于所有主机，包括 `--host` 指定的目标。因此，即使主机清单位于全局配置中，项目也可以添加用于排除密钥文件的模式。主机自己的 `exclude` 会在这些规则上追加。
- 如果两个配置文件声明了同名主机，则以位置更靠近项目的配置为准。
- `mise_env` 会作为 `MISE_ENV` 传给主机上的 `mise bootstrap`。`--remote-env <ENV>` 会覆盖所有选定主机的这个值。若两者都未设置，mise 会清除主机继承的 `MISE_ENV`、`MISE_PROFILE` 和 `MISE_ENVIRONMENT`，由主机自己的 [miserc](/configuration/environments.html) 选择环境。显式设置 `mise_env = []` 表示不选择任何环境。
- mise 只检查你选中的主机，并会在建立任何连接之前，应用命令行覆盖项后检查所有目标。未选中的过期条目不会阻止运行；被选中的无效条目也不会导致部分主机已经执行、部分主机尚未执行的情况。

主机上运行的 `mise bootstrap` 会忽略 `[bootstrap.remote]`，因此主机不会继续对其他主机执行 bootstrap。

## 各主机的值 {#per-host-values}

主机上的 bootstrap 模板可以通过 <code v-pre>{{ bootstrap.host }}</code> 读取当次运行对应的清单条目，使同一份配置能针对不同机器采用不同值。以下两台 Mac mini 使用不同的登录用户，各自的 SSH 守护进程只允许相应用户登录：

```toml
[bootstrap.remote.hosts.mini-1]
host = "mini-1.lan"
user = "admin"
tags = ["ci"]

[bootstrap.remote.hosts.mini-2]
host = "mini-2.lan"
user = "jdx"
tags = ["ci"]
vars = { ssh_port = 2222 }

[bootstrap.files."/etc/ssh/sshd_config.d/100-ci.conf"]
template = true
mode = "0644"
owner = "root"
content = """
AllowUsers {{ bootstrap.host.user }}
{% if bootstrap.host.vars.ssh_port is defined %}Port {{ bootstrap.host.vars.ssh_port }}
{% endif %}"""
```

| 值 | 在远程主机上 | 在本机运行 `mise bootstrap` |
| --------------------------------------------------------- | ----------------------------------------------- | --------------------------- |
| <code v-pre>{{ bootstrap.host.name }}</code> | 清单名称或 `--host` 指定的目标 | 本机主机名 |
| <code v-pre>{{ bootstrap.host.host }}</code> | 清单中的 `host` | 本机主机名 |
| <code v-pre>{{ bootstrap.host.hostname }}</code> | 远程主机自己的主机名 | 本机主机名 |
| <code v-pre>{{ bootstrap.host.user }}</code> | 清单中的 `user` 或运行 mise 的用户 | 运行 mise 的用户 |
| <code v-pre>{{ bootstrap.host.port }}</code> | 已设置的 SSH 端口 | 未设置 |
| <code v-pre>{{ bootstrap.host.tags }}</code> | 清单中的 `tags` | 空列表 |
| <code v-pre>{{ bootstrap.host.vars.&lt;name&gt; }}</code> | 主机 `vars` 覆盖顶层 `vars` 后的值 | 未设置 |
| <code v-pre>{{ bootstrap.host.remote }}</code>            | `true`                                          | `false`                     |

命令行上的 `--port` 也会覆盖表中来自清单的端口。使用 `--host` 指定的目标没有标签或 `vars`。`vars` 可以保存任何 TOML 值。模板读取主机缺少的变量时会渲染失败。如果配置还要在本机或缺少该变量的主机上运行，请通过 `is defined` 判断变量是否存在，或通过 `default(value=...)` 提供默认值。

`bootstrap.host` 可用于所有[初始化模板](/bootstrap.html#templates)，包括设置了 `template = true` 的文件内容、钩子、单元、代理、Compose 项目、仓库路径、点文件模板和[主机名](/bootstrap/host.html#templates)，因此可以按清单中的条目名为各台主机命名。构建到 [OCI 镜像](/dev-tools/mise-oci.html)层中的点文件除外，因为镜像会在构建机器以外的机器上运行，所以没有 `bootstrap.host`。主机上的 `mise bootstrap` 还会通过 `MISE_BOOTSTRAP_HOST` 环境变量接收 JSON 格式的条目，便于钩子和 `bootstrap` 任务从环境读取，例如使用 `jq -r .user`。

若各主机需要数量不同的同类条目，例如每个槽位一个 CI 运行器，可在 [`[bootstrap.repeat]`](/bootstrap/repeat.html) 块中使用 `vars` 取得数量。

mise 将清单作为远程命令中的单个带引号参数发送，主机上的 shell 因此不会解析其中的值。初始化运行期间，主机的进程列表可以看到这些值。凭据请使用[密钥输入](/bootstrap/secrets.html)。

## 选择主机 {#selecting-hosts}

单独运行 `mise bootstrap remote` 不会选择任何主机，因此即使输错命令，也不会触达清单中的所有服务器。请明确指定目标主机：

```sh
# 按名称选择一个或多个清单主机
mise bootstrap remote cache

# 选择清单中的所有主机，或带有任一指定标签的主机
mise bootstrap remote --all
mise bootstrap remote --tag cache --tag canary

# 选择清单之外的服务器
mise bootstrap remote --host ubuntu@cache.example.com \
  --identity-file ~/.ssh/mise-cache \
  --source ./infra/mise-cache
```

这些选项可以组合使用。首先按命令行顺序启动点名指定的主机，然后按清单顺序启动 `--all` 或 `--tag` 选中的其他主机，最后按命令行顺序启动 `--host` 指定的目标。参见[多台主机](#several-hosts)，了解并行运行、失败后停止及跨主机使用 sudo 的方式。

命令行选项会应用于所有选中的主机。`--port` 和 `-i` 会替换主机清单中的对应值。`--ssh-option` 会追加到主机的 `ssh_options` 后面传入；OpenSSH 会使用每个选项收到的第一个值，因此无法覆盖清单中已经设置的选项。

| 选项                      | 作用                                                                         |
| ------------------------- | --------------------------------------------------------------------------- |
| `--port <PORT>`           | SSH 端口                                                                      |
| `-i`, `--identity-file`   | SSH 私钥                                                                      |
| `--ssh-option <OPTION>`   | 一个 OpenSSH `-o` 选项，例如 `ProxyJump=bastion`；可重复指定多个               |
| `--connect-timeout <SEC>` | 每次连接的 OpenSSH `ConnectTimeout`；默认 10 秒                                |

mise 会先于上述选项传入自己的 `ConnectTimeout`，因此在 `--ssh-option` 或 `ssh_options` 中设置 `ConnectTimeout` 不会生效；请改用 `--connect-timeout`。

mise 也会读取常规的 `~/.ssh/config`，并保留 OpenSSH 的主机密钥检查。

## 多台主机 {#several-hosts}

默认情况下，mise 逐台初始化主机。一台主机失败后，会继续处理剩余主机，并在最后汇报所有失败。各主机彼此独立，一台主机失败不会影响下一台主机的变更安全，也不会因某台主机不可达而阻塞其余主机。要先在少数主机上试行变更，可给它们添加标签，再先运行 `--tag canary`，通过后运行 `--all`。

| 选项                      | 作用                                                                         |
| ---------------------- | --------------------------------------------------------------------- |
| `--parallel <N>` | 同时运行最多 N 台主机，按上述顺序启动 |
| `--max-failures <N>` | 达到 N 台失败后停止启动后续主机，已启动的主机继续运行至结束 |
| `--fail-fast` | 等同于 `--max-failures 1` |
| `--rolling` | 分批应用并执行健康检查（见[滚动应用](#rolling-apply)） |
| `--ask-sudo-password` | 提前询问每台主机的 sudo 密码，各询问一次（见 [sudo](#sudo)） |
| `--sudo-askpass <CMD>` | 从本地命令取得每台主机的 sudo 密码（见 [sudo](#sudo)） |

```sh
mise bootstrap remote --tag ci --ask-sudo-password --parallel 4 --max-failures 2
```

有多台主机时，每台主机输出的每一行都以主机名开头，并填充空格使各行对齐（`mac-mini-1 | ...`）。全部完成后，mise 会打印汇总表，列出每台主机的结果（`ok`、`failed`、因 `--max-failures` 限制而未启动时的 `skipped`，或[滚动应用](#rolling-apply)后的 `unhealthy`）、耗时和 `Changes`。

`Changes` 根据主机上次应用的记录（与 `mise bootstrap status` 读取的记录相同）报告本次运行计划创建、更新或移除的资源数量。它只统计初始化计划中的资源，不包括点文件、工具或 `bootstrap` 任务。对失败的主机、试运行或 mise 不写入此类记录的主机，会显示 `-`。

`--parallel` 大于 1 时，SSH 还会使用 `BatchMode=yes`，避免多个连接同时在终端中询问密钥口令或要求确认新主机密钥。请使用 `ssh-agent`，并提前连接每台主机一次（不带 `--parallel` 运行即可），以便识别其主机密钥。

输出带前缀时，主机不会获得你的终端。多台主机以大于 1 的 `--parallel`、`--ask-sudo-password` 或 `--sudo-askpass` 运行时，或者终端无人值守时，都会这样。此时主机无法显示交互提示：sudo 会使用 mise 收集的密码，否则立即失败，且会拒绝 `--prompt-secrets`。若在终端中依次运行多台主机且未使用这些选项，每台主机会像单台主机一样依次获得终端，并输出不带前缀的内容。

### sudo {#sudo}

对于 sudo 需要密码的主机，以前有人值守的运行也会多次询问密码：运行某个钩子时会问，文件步骤会问，每条任务命令又会问。sudo 只在一个终端会话中记住密码，而 mise 会在独立的会话中运行各个钩子和任务命令，所以之前输入的密码无法沿用。

`--ask-sudo-password` 会在更改主机之前询问该主机的密码，且只询问一次：

1. 启动任何主机前，mise 依次连接每台主机并运行 `sudo -k -n -v`。sudo 无需密码的主机不会询问（该账户的每条规则都是 `NOPASSWD`，或根本没有 sudo）。若主机 sudoers 将 `verifypw` 设为 `any` 或 `never`，任一规则为 `NOPASSWD` 就会通过此项检查，而运行时需要密码的 sudo 命令会失败。
2. 对于其余主机，mise 依次提示 `sudo password on <host>`，并通过 SSH 将输入交给主机上的 `sudo -k -S -v` 检查。如果 sudo 拒绝密码，最多会再次询问三次。即使设置了 `--parallel`，提示也不会交错。
3. 然后开始处理各主机；如果请求并行，主机会并行运行。每台主机上的初始化会优先在 `PATH` 中找到一个小型 `sudo` 包装程序，它会添加 `-A` 并移除 sudo 自身的 `-n`（该选项会拒绝使用提供的密码）；传入 `-S` 的调用仍从自己的标准输入读取。`SUDO_ASKPASS` 指定辅助程序，它通过 SSH 转发到本机 mise 的套接字读取密码。运行期间的每次 sudo 调用，无论来自钩子、步骤还是任务命令，都会从那里取得密码。

mise 安装到主机之后才开始提供密码，因此它涵盖了使用 `--adopt` 接管仓库及 `mise bootstrap` 运行的一切操作，但更早执行、用于将 mise 安装到主机的 [`bootstrap_command`](#provisioning-mise-itself) 除外。在主机没有终端的运行中，需要 sudo 的 `bootstrap_command` 必须获准免密执行（`NOPASSWD`）；单台主机有人值守时仍可用终端输入密码。

如果无法检查一台主机，或它拒绝所有输入，就会在更改前报告该主机失败，并立即计入 `--max-failures`。达到检查失败上限后，mise 不会再询问其他主机。此前已检查的主机会优先运行，其中第一台失败后，mise 不再继续启动后续主机。`--dry-run` 不做任何变更，因此不会询问密码。各主机分别询问，mise 不会在另一台主机上试用某台主机的密码。

对于定时任务等没有终端的运行，`--sudo-askpass <CMD>` 从本机命令获取密码。对于 sudo 需要密码的每台主机，mise 都会通过 `sh -c` 运行该命令一次，将 `MISE_REMOTE_HOST` 设为清单中的名称，并将 `MISE_REMOTE_DESTINATION` 设为 `[user@]host`，然后使用它输出的第一行：

```sh
mise bootstrap remote --tag ci --yes \
  --sudo-askpass 'op read "op://ci/$MISE_REMOTE_HOST/sudo-password"'
```

即使没有这两个选项，没有终端的运行也不会卡在 sudo 上：SSH 使用 `BatchMode=yes`，主机没有终端，sudo 会立即失败并显示 `a terminal is required` 或 `a password is required`。mise 自己的步骤会更早在 `sudo -n true` 检查处停止，并显示应手动运行的命令。

#### 密码的暴露范围 {#what-the-password-is-exposed-to}

运行期间，密码保留在本机的 mise 内存中（mise 完成后会清零自己的副本），不会出现在主机上的命令行、环境、日志或文件中。密码以两种方式传入主机：验证时通过 `sudo -k -S -v` 的标准输入传入一次，然后在每次 sudo 询问时通过转发的套接字读取。套接字位于主机的私有暂存目录中，只有 mise 用于登录的账户和 root 能连接，运行结束后即关闭。

这样做的代价是，在运行期间，主机上以该账户身份运行的任何进程都能从套接字读取密码，包括 sudo、任务命令和本次运行安装的工具。

其他进程较难读取终端中的 sudo 提示，但在运行期间以该账户身份执行的代码已能借助相同的应答使用 sudo，还可以替换 `PATH` 上的 `sudo`，影响之后的交互式登录。因此额外暴露的是密码本身，尤其是在与其他主机或服务共用密码时。如果无法接受这一风险，请为该主机上的账户使用独立密码，或为初始化执行的命令设置 `NOPASSWD` 规则。

`--sudo-askpass` 还涉及命令本身的暴露风险：其输出就是密码，因此请把密码保存在密码管理器或只有你能读取的文件里，避免直接回显。主机上的辅助程序是暂存的 mise（`mise ssh --sudo-askpass`），因此主机上需要此版本或更高版本的 mise 才能应答 sudo；除非将 `remote_mise` 或 `bootstrap_command` 指定为较旧的版本，否则这一条件通常已满足。

### 滚动应用 {#rolling-apply}

错误的变更若同时到达所有主机，可能导致整个集群宕机。滚动应用会分批变更主机（默认一次一台），并在每台主机应用后运行健康检查。当前批次全部主机应用成功且通过检查之后，才会启动下一批。若某台主机应用失败或检查不通过，发布会在当前批次结束后停止，并报告已完成、失败和未启动的主机：

```toml
[bootstrap.remote.rollout]
batch_size = 1
# on this machine: are the host's GitHub runners online again?
health_check = { local = "./scripts/runners-online.sh \"$MISE_REMOTE_HOST\"", timeout = "10m", interval = "15s" }

[bootstrap.remote.hosts.mac1]
host = "mac1.example.com"
tags = ["mac-ci"]

[bootstrap.remote.hosts.mac2]
host = "mac2.example.com"
tags = ["mac-ci"]
# on the host itself, over SSH; replaces the rollout's check for this host
health_check = { host = "launchctl print system/dev.mise.ci.actions-runner | grep -q 'state = running'" }
```

```text
rolling apply stopped after batch 1 of 2
  done: none
  failed: mac1 (health check `./scripts/runners-online.sh "$MISE_REMOTE_HOST"` did not pass within 10m00s (40 attempt(s)): exit status: 1)
  not started: mac2
```

健康检查是一个 Shell 命令，退出状态为 0 表示健康。它可在以下两个位置之一运行：

- `local`：在本机的当前目录中通过 `sh -c` 运行（Windows 上使用 `cmd /C`，变量以 `%MISE_REMOTE_HOST%` 等形式读取），适用于通过 GitHub API 等其他服务查询主机状态的检查。`MISE_REMOTE_HOST` 是主机的清单名称，`MISE_REMOTE_DESTINATION` 是其 `[user@]host`。
- `host`：通过 SSH 在主机上运行，并设置 `MISE_REMOTE_HOST`。与应用时一样，仅在有人值守且同时只运行一台主机时，才可能询问密钥口令或主机密钥。其他情况下 SSH 使用 `BatchMode=yes`。

检查失败时，mise 每隔 `interval`（默认 `10s`）重试，直到检查通过或超过 `timeout`（默认 `5m`，最长 7 天）。超时后会将主机记为 `unhealthy`，错误中会附上检查输出的末尾。最后一次等待会缩短，以便在截止时间再尝试一次。最后一次尝试和距截止不到一秒时启动的尝试仍有一秒钟（若 `timeout` 更短则按该值），在这段时间内通过仍然有效：主机最迟可以在 `timeout` 后一秒被判定为健康。

检查超时时，mise 会停止该次尝试及 `local` 检查启动的所有进程。对于 `host` 检查，mise 会停止 SSH 客户端，但 SSH 无终端运行命令，因此主机上的命令可能继续运行直到自行退出。可能挂起的命令需要在主机上设定时限，例如 `timeout 30 ./check.sh`。

主机自己的 `health_check` 会覆盖滚动应用中的检查；两者都未设置的主机只需应用配置。较接近项目的配置文件中，`[bootstrap.remote.rollout]` 下的每个键都会覆盖较远配置文件中的同名键。

此配置表会为每次读取该文件的 `mise bootstrap remote` 启用滚动应用。以下选项只影响当次运行：

| 选项                      | 作用                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------- |
| `--rolling` | 即使没有 `[bootstrap.remote.rollout]`，也进行滚动应用 |
| `--batch-size <N>` | 每批同时对 N 台主机应用配置（隐含 `--rolling`） |
| `--health-check-local <CMD>` | 在本机对每台主机运行此项检查，覆盖配置的检查 |
| `--health-check-host <CMD>` | 在每台主机上运行此检查，覆盖配置的检查 |
| `--health-check-timeout <DURATION>` | 每台主机的检查可重试的时长 |
| `--health-check-interval <DURATION>` | 各次尝试之间的等待时间 |
| `--no-rolling` | 关闭滚动应用；`--parallel` 和 `--max-failures` 恢复生效 |

```sh
# try one host first, then the rest two at a time
mise bootstrap remote mac1 --ask-sudo-password
mise bootstrap remote --tag mac-ci --batch-size 2 --ask-sudo-password
```

`--parallel`、`--max-failures` 和 `--fail-fast` 对滚动应用无效，它始终在首个出现失败的批次结束后停止。`--dry-run` 会打印应用顺序和每台主机的检查方式，并预览所有批次；由于未应用变更，不会执行检查。使用 `--ask-sudo-password` 或 `--sudo-askpass` 时，第一批开始前会检查每台主机的 sudo，只要一台主机未通过便会在任何变更前停止。

使用 [`[bootstrap.remote.hooks]`](#controller-hooks) 时，主机的 `post-host` 钩子会在应用之后、健康检查之前运行。对 `post-run` 而言，健康检查不通过的主机也计为失败（`MISE_BOOTSTRAP_REMOTE_OUTCOME` 为 `failure`）。

## 在本机上于运行前后执行命令 {#controller-hooks}

`[bootstrap.remote.hooks]` 在执行 `mise bootstrap remote` 的机器上运行命令：整个运行前后各一次，每台主机的处理前后也各一次。可用它们在变更期间让主机退出服务，并在之后恢复。例如，在初始化自托管的 Mac mini 时让托管运行器处理 CI 作业：

```toml
[bootstrap.remote.hooks]
pre-run = "gh variable set MACOS_SELF_HOSTED --body false"

[bootstrap.remote.hooks.post-run]
description = "Send macOS jobs back to the self-hosted runners"
run = '''
if [ "$MISE_BOOTSTRAP_REMOTE_OUTCOME" = success ]; then
  gh variable set MACOS_SELF_HOSTED --body true
else
  echo "left MACOS_SELF_HOSTED off: $MISE_BOOTSTRAP_REMOTE_FAILED_HOSTS failed" >&2
fi
'''
```

[`[bootstrap.hooks]`](/bootstrap.html#hooks) 是另一类钩子，会作为 `mise bootstrap` 的一部分在每台主机上运行。

| 阶段 | 何时运行 | 失败时的行为 |
| ----------- | ---------------------------------------------------------------------------- | ---------------------------------------------------- |
| `pre-run` | 第一台主机开始前运行一次 | 不会启动任何主机；`post-run` 仍会运行 |
| `pre-host` | 在每台主机应用前 | 不应用配置，该主机计为失败 |
| `post-host` | 在每台主机应用后，即使应用或 `pre-host` 失败也会运行 | 该主机计为失败；已经失败的主机仍为失败 |
| `post-run` | 全部主机处理完成后运行一次，主机失败或按下 Ctrl-C 时也会运行 | 命令在报告主机错误后以失败退出 |

阶段可接受命令字符串、命令数组，或包含 `run` 及可选 `description` 的配置表。设置描述时，mise 会显示描述而不是命令。数组中的命令依次运行，首条失败的命令会使钩子停止。多个配置文件设置同一阶段时，先运行全局配置中的命令。

每条命令都会在当前目录中使用 [`unix_default_inline_shell_args`](/configuration/settings.html#unix_default_inline_shell_args) 指定的 Shell 运行，并收到以下变量：

| 变量 | 阶段 | 值 |
| ------------------------------------- | ----------------------- | ------------------------------------------------- |
| `MISE_BOOTSTRAP_REMOTE_PHASE` | 全部 | `pre-run`、`post-run`、`pre-host` 或 `post-host` |
| `MISE_BOOTSTRAP_REMOTE_HOSTS` | 全部 | 所选主机的名称，以空格分隔 |
| `MISE_BOOTSTRAP_REMOTE_HOST` | `pre-host`、`post-host` | 主机在清单中的名称 |
| `MISE_BOOTSTRAP_REMOTE_DESTINATION`   | `pre-host`, `post-host` | `[user@]host`                                     |
| `MISE_BOOTSTRAP_REMOTE_TAGS` | `pre-host`、`post-host` | 主机的标签，以空格分隔 |
| `MISE_BOOTSTRAP_REMOTE_OUTCOME` | `post-host`、`post-run` | `success` 或 `failure` |
| `MISE_BOOTSTRAP_REMOTE_ERROR` | `post-host` | 主机失败时的错误 |
| `MISE_BOOTSTRAP_REMOTE_FAILED_HOSTS` | `post-run` | 失败的主机，以空格分隔 |
| `MISE_BOOTSTRAP_REMOTE_SKIPPED_HOSTS` | `post-run` | 未启动的主机 |

任一主机失败、`pre-run` 失败或运行中断时，`post-run` 会报告 `failure`；如果是中断，两份主机列表都为空。在即将启动主机时才会运行钩子：配置错误或所有主机都未通过 [sudo 检查](#sudo)时，会在 `pre-run` 之前结束。主机未通过 sudo 检查，或因达到 `--max-failures` 而未启动时，均不会执行其 `pre-host` 或 `post-host` 钩子。

各主机钩子随其主机运行，所以 `--parallel` 会并行运行多台主机的钩子，输出会加主机前缀。输出带前缀时，钩子没有终端输入。`--dry-run` 会打印每个钩子的命令，无须执行。

### 信号与中断 {#signals-and-interrupts}

Ctrl-C、SIGTERM 或 SIGHUP 会中止运行，不再启动其他主机的操作或 `pre-*` 钩子。正在运行的钩子会收到信号，并与其启动的命令一起获得最多 10 秒的退出时间。超时后 mise 会强制终止它们，避免与清理钩子同时执行。

信号的传播方式取决于钩子是否占用终端：

- 输出带前缀的钩子与任务一样在独立进程组中运行，因此 mise 会向其中的每个命令发送信号并等待它们结束。如果 mise 本身在某个 mise 任务内运行，钩子会留在该任务的进程组内，停止任务也会停止钩子。
- 占用终端的钩子会留在终端的进程组中以便读取输入。Ctrl-C 会传给它的所有命令，而仅发送给 mise 的 SIGTERM 或 SIGHUP 只会转发给钩子的 Shell。
- 每按一次 Ctrl-C，各钩子只接收一次 SIGINT，以免清理用的 trap 被第二个信号提前中断。

正在运行的钩子退出后，已启动的主机对应的 `post-host` 钩子和 `post-run` 仍会运行。再次按 Ctrl-C 也可以停止这些钩子。若钩子因上述信号之一被终止，或以 129、130、143 退出，也会以相同方式中止运行。

这些命令来自你的配置并在本机运行，因此遵循与任务相同的信任规则：mise 仅从[受信任](/cli/trust.html)的配置文件读取 `[bootstrap]`。[安全模式](/security.html#safe-mode)和 `MISE_NO_HOOKS=1` 会像处理 `[bootstrap.hooks]` 一样跳过这些命令，并发出警告。

## 发送哪些内容

mise 会将源目录打包后发送给每台主机，并排除 `.git`、`target` 和 `node_modules`。对于本地密钥和生成文件，请添加 `exclude` 条目或 `--exclude` 选项。`--keep-staging` 会在主机上保留暂存目录用于调试，并打印该目录路径。

源目录不能是你的主目录或 `/`。排除文件应用后，如果源目录超过 512 MiB 或包含 100,000 个文件，mise 会停止并列出占用最大的条目，供你将其排除或选择范围更窄的 `--source`。传入 `--yes` 可继续发送此类目录。

从 Mac 发起运行时不会发送扩展属性，因此文件传到主机后不带隔离标记，也不含 macOS 附加的其他属性。

符号链接默认以链接形式发送。要发送链接目标，请在 `copy_link` 中填写相对于源目录的链接路径，或传入 `--copy-link <PATH>`。目录链接会被复制为真实目录，但其中的链接仍保持为链接，因此可以共享指定模块或 playbook，而不更改其他链接。主机级 `copy_link` 条目会追加到顶层列表中，命令行条目则会同时追加到两处。

`copy_links = true` 或 `--copy-links` 会像 `rsync --copy-links` 一样将所有链接替换为目标内容。这可能会连带复制大型 vendor 目录、生成目录或依赖目录，以及源目录之外的文件。使用此选项后，mise 也会忽略 `copy_link`。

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

安装 mise 不会将其目录加入主机的 `PATH`。初始化会用完整路径调用已安装的可执行文件，因此无需这一步，但在新终端中按名称运行 `mise`、通过 `ssh host mise` 调用，或使用 [`[bootstrap.mise_shell_activate]`](/bootstrap/shell.html) 配置时需要设置 `PATH`。许多 Linux 发行版默认将 `~/.local/bin` 加入 `PATH`，macOS 默认没有。

mise 不会为此修改主机的 shell 启动文件。初始化结束后，它会从 SSH 用户的登录 shell 读取 `PATH`。如果本次运行安装或替换了 mise，而该 `PATH` 缺少安装目录，mise 会发出警告，并为 shell 首先读取的启动文件提供一个 [`[dotfiles]` 单行条目](/dotfiles/edits.html#lines)。在默认使用 zsh 的 Mac 上：

```text
WARN  /Users/admin/.local/bin/mise is not on mac-mini's login PATH, so `mise` by name does not find it there; add /Users/admin/.local/bin to PATH in the login shell's startup file, for example with this entry in the bootstrap config:
[dotfiles]
"~/.zshenv/mise-path" = { line = 'export PATH="$HOME/.local/bin:$PATH"' }
```

将该条目加入远程主机使用的配置。下一次运行会在检查前应用它，警告随之消失。如果发现同一个可执行文件已安装，mise 只在调试输出中报告缺少的目录，因此每次安装只会发出一次警告。对于 bash，条目使用登录 shell 实际读取的 `~/.bash_profile`、`~/.bash_login` 或 `~/.profile`。对于 fish，使用 `~/.config/fish/config.fish`。当这些文件的位置受 `ZDOTDIR` 或 `XDG_CONFIG_HOME` 影响，或路径包含条目无法引用的字符时，警告只会指出要添加的目录。手写同样的条目可参考[先将 mise 加入 PATH](/bootstrap/shell.html#put-mise-on-path-first)。

## 选项与密钥 {#bootstrap-controls-and-secrets}

远程运行支持与 [`mise bootstrap`](/bootstrap.html#choose-what-runs) 相同的 `--dry-run`、`--yes`、`--update`、`--only`、`--skip`、`--force-dotfiles` 和 `--prompt-secrets` 选项，还支持用于选择主机配置环境的 `--remote-env`：

```sh
mise bootstrap remote cache --dry-run
mise bootstrap remote cache --yes --update
mise bootstrap remote cache --only packages,files,services,compose
mise bootstrap remote cache --skip tools,task
mise bootstrap remote cache --force-dotfiles
mise bootstrap remote cache --prompt-secrets
mise bootstrap remote cache --remote-env linux,server
```

mise 不会将你的本地环境复制到主机。使用本地 `-E` 只影响 mise 读取哪些本地配置文件；主机会加载 `mise_env` 或 `--remote-env` 指定的环境，均未设置时会加载主机自己的 miserc 中的 `env`。本机设置的[机密输入](/bootstrap/secrets.html)也需要通过 [`[bootstrap.remote.forward]`](/bootstrap/secrets.html#forward-to-remote-hosts) 转发才能在主机上使用：mise 会从本机环境或 `gh api ...` 等本地命令解析值，再传给目标主机的初始化过程，不会放入命令行。也可在有人值守时使用 `--prompt-secrets`，或直接在主机上提供这些值。

## 检查主机 {#remote-status}

`mise bootstrap remote status` 检查清单中的主机，无须更改它们。对于每台主机，它会显示 SSH 能否连接、主机与你的 mise 版本、主机的[最近应用记录](/bootstrap.html#last-applied)，以及主机状态是否偏离配置：

```sh
mise bootstrap remote status                 # every inventory host
mise bootstrap remote status --tag mac-ci
mise bootstrap remote status mac2 --json
```

<!-- cli: skip -->

```text
Host  SSH  mise                         Last applied                Drift
mac1  ok   2026.11.4 (local 2026.11.5)  bfb7b1f 2h ago by me@laptop  2 pending (package 1, service 1)
mac2  ok   2026.11.5                    bfb7b1f 2h ago by me@laptop  clean; unknown: file 1 (needs sudo)
```

偏离列来自在目标主机上使用即将发送的源运行 `mise bootstrap plan` 的结果，范围与[计划](/bootstrap.html#plan-declarative-resources)相同：账户、软件包、文件和目录、服务、防火墙、Compose 项目及仓库。dotfiles、工具等计划未涵盖的部分不检查。与实际运行一样，`status` 会上传源并将 mise 暂存到每台主机的临时目录中，然后移除该目录。它像未传入 `--yes` 的运行一样先检查各个源，并拒绝主目录或超过大小上限的源。

`status` 不会询问密码。SSH 使用 `BatchMode=yes`，计划以 `--unprivileged` 运行：对于只有 root 能检查的文件、目录或防火墙，除非主机能执行 `sudo -n`，否则显示为 `unknown (needs sudo)`。默认同时检查四台主机，可用 `--jobs` 更改。

如有主机不可达、无法检查或存在待处理更改，退出状态为 1，便于定时任务发出提醒。仅有 `unknown` 资源的主机不计为失败。传入 `--no-fail` 可在任何主机结果下都以 0 退出；开始检查前发生的错误（例如本机缺少 `ssh` 或 `tar`）仍会导致失败。处理时间超过 `--timeout` 秒（默认 600 秒）的主机会计为失败。

## 在主机上接管配置仓库 {#private-configuration-repositories}

使用 `--adopt` 可在每台主机上安装配置仓库，而不是发送项目。它接受与[本地接管](/bootstrap/from-repository.html)相同的两种仓库格式：

```sh
mise bootstrap remote --host devbox --install-mise --adopt you/mise-config
```

`OWNER/REPO` expands to `https://github.com/OWNER/REPO.git`. HTTPS and SSH URLs,
本机上的本地路径也可使用。相对路径请写成 `./OWNER/REPO`：如果当前目录中也存在同名的 `OWNER/REPO`，mise 会拒绝不带 `./` 的写法。

Other transports and custom Git helpers are rejected, and clones do not follow
HTTP redirects, so use the repository's canonical URL. `--adopt` cannot be
combined with `--source`, `--copy-link`, `--copy-links`, or `--exclude`. Hosts
still come from `--host` or the inventory, never from the adopted repository's
inventory.

mise fetches the repository once on this machine, with this machine's Git
credentials, pins that commit for every selected host, and sends it to each one
as a Git bundle over SSH. It does not change this machine's global config or
copy its Git configuration, and a private repository needs no extra flags. Add
`--install-mise` when the host does not have mise yet.

You do not need the [GitHub relay](/bootstrap/github-relay.html) for this
transfer. Add `--github-relay-read-only --github-relay-repo OWNER/REPO` only
when the bootstrap that follows needs other private GitHub content, such as a
private `[bootstrap.repos]` entry or a private release, and repeat
`--github-relay-repo` for each repository.

### Global configuration

A repository of global mise config becomes a checkout in the host's global
config directory, with the original credential-free origin, branch, and
upstream. The checkout stays after the run. On the host:

- An existing checkout with the same origin is reused, and `--update`
  fast-forwards it.
- Uncommitted changes, a different origin, conflicting files, or repository
  files ending in `.local.toml` stop the run for you to fix.
- A non-empty directory that is not a Git checkout can be adopted after you
  confirm, and its existing files and local overrides are kept.

With `--dry-run`, mise does everything except change the host: it fetches,
connects, stages, runs every check, and reports whether it would clone,
fast-forward, or adopt, with the number of new files. If the host already has a
global config, the bootstrap that follows is previewed too.

### Setup repository

For a setup repository, one connected with `mise dot origin set`, the host
restores your tracked files instead of checking the repository out, then records
the origin. Track the mise config and template sources the bootstrap needs on
your first machine; a file that is only referenced is not included. If that
config declares the history watcher, bootstrap installs it like any other user
service. If a file already on the host differs, setup stops before bootstrap
runs.

```sh
mise bootstrap remote --host devbox --install-mise --adopt you/setup --dry-run
```

使用 `--dry-run` 时，主机会显示将要写入的文件和等待处理的文件，但不会记录任何信息。setup 预览可能会暂存已解密的受跟踪配置，因此请将通过 `--keep-staging` 保留的目录视为敏感数据。

如果 setup 成功后主机无法自行访问仓库以继续同步，bootstrap 会告知你。请为主机配置自己的凭据，例如在主机上运行 `gh auth login` 和 `gh auth setup-git`，或者通过 `mise dot origin set` 设置 SSH URL。

## 让主机主动拉取 {#pull-mode}

`mise bootstrap remote` 在你运行时应用配置，终端可用来应答 sudo。若需让整个集群在没有人员值守的情况下保持与配置一致，可通过[拉取模式](/bootstrap/pull.html)逐台设置。届时，主机上的 root 服务会定时获取配置仓库，并应用获准使用的 SSH 密钥所签名的新提交。主机备有 root 所有的 mise 和允许签名者文件之后，只需通过 SSH 运行一条命令即可设置：

```sh
ssh -t devbox sudo /usr/local/libexec/mise bootstrap pull install \
  --repo https://github.com/example/fleet.git \
  --allowed-signers /etc/mise/allowed_signers
```

<a id="borrow-github-access"></a>

## 使用本机的 GitHub 访问权限

`mise bootstrap remote` 接受与 [`mise ssh`](/cli/ssh.html) 相同的 `--github-relay-*` 选项，使主机上的 Git 和 mise 可以在本次运行期间使用本机凭据读取私有 GitHub 仓库。参见 [GitHub 中继](/bootstrap/github-relay.html)。

## 在主机上运行命令 {#remote-exec}

`mise bootstrap remote exec` 在清单中的主机上执行一条命令，无须初始化。主机的选择和连接方式与 `mise bootstrap remote` 一样：可按名称、`--tag`、`--all` 或 `--host` 选择，采用各主机的 `user`、`port`、`identity_file` 和 `ssh_options`，并可用 `--port`、`-i`、`--ssh-option` 和 `--connect-timeout` 覆盖。没有文件上传，主机上也无需安装 mise。

```sh
# one host
mise bootstrap remote exec mac1 -- uptime

# every host tagged mac-ci, through sudo
mise bootstrap remote exec --tag mac-ci --sudo -- \
  launchctl print system/dev.mise.ci.actions-runner

# a terminal on the host, so sudo can ask for a password
mise bootstrap remote exec mac1 --sudo -t -- softwareupdate --install --all

# a secret on stdin, never in the command line
gh auth token | mise bootstrap remote exec mac1 -- \
  sh -c 'umask 077; rm -f ~/.runner-token; cat > ~/.runner-token'
```

命令放在 `--` 之后。mise 会按远程 POSIX Shell 的规则引用每个词，因此包含空格、引号或 `$` 的参数会原样传入；要使用管道、重定向或由主机展开的变量，请自行运行 `sh -c '...'`。`--sudo` 会以 `sudo -- <command>` 执行命令。

未指定 `-t` 时，sudo 无法提示输入密码。无人值守时，mise 会像初始化时一样设置 `BatchMode=yes`，使提示直接失败，无须等待。多台主机使用 `--parallel` 时也会设置该项，以免多个 SSH 口令和主机密钥提示争用同一个终端。标准错误流为终端时，`-t` 会要求 OpenSSH 分配终端（`-tt`）。

主机按[选择主机](#selecting-hosts)所述顺序逐台运行。`--parallel` 会同时运行所有主机，不能与 `-t` 组合。只有一台主机时，会直接连接其标准输入、标准输出和标准错误，mise 会使用命令的退出状态。多台主机时：

- 除非指定 `-t`，否则每行输出以主机名开头；
- 通过管道提供的标准输入只读取一次，并发送到每台主机。使用 `--parallel` 时，读取速度取决于正在运行且接收最慢的主机。mise 会将输入保存在临时文件中供后续启动的主机使用，最大 1 GiB；超过上限会失败，请改为一次发送到一台主机。若标准输入来自终端，逐台运行时会依次交给各台主机，使用 `--parallel` 时不会交给任何主机；
- 一台主机失败后，其他主机仍会运行。随后 mise 会列出各个主机的退出状态，任一失败则以状态码 1 退出。状态码 255 通常表示 SSH 自身失败，例如主机不可达。
- 如果输入无法保留或重放，主机收到的内容可能不完整，因此 mise 会在列出各主机状态后报告该情况并以失败退出。

`exec` 是子命令名称，因此 `mise bootstrap remote exec` 不会初始化清单中名为 `exec` 的主机。

```text
$ mise bootstrap remote exec --tag mac-ci -- sw_vers -productVersion
mac1 | 15.1
mac2 | 15.1
```

## 远程运行流程 {#transport-and-staging}

对于每台主机，mise 会执行以下步骤：

1. 使用常规 SSH 配置和主机密钥策略建立 OpenSSH 连接。
2. 使用 `mktemp` 创建私有的 `/tmp/mise-bootstrap.*` 暂存目录。
3. 在本机打包源目录并解压到暂存目录；如果使用 `--adopt`，则发送仓库 bundle。
4. 按上述说明暂存或安装 mise。
5. 将所有[转发的机密输入](/bootstrap/secrets.html#forward-to-remote-hosts)发送到暂存目录中的私有文件，在 mise 启动前读取并移除该文件（试运行时跳过）。
6. 从暂存项目或已接管的配置运行 `mise bootstrap`。从暂存项目运行时，配置搜索到暂存目录为止，因此不会加载其他用户留在目标主机 `/tmp` 中的 `mise.toml`。钩子和任务从只有 SSH 用户可读取的暂存项目启动，见[以其他账户运行命令](#run-commands-as-another-account)。使用 `--adopt` 实际运行时，改从主机的全局配置目录启动。
7. 除非传入 `--keep-staging`，否则移除暂存目录，即使初始化失败也会移除。

远程 `mise bootstrap` 还会收到源的 Git 提交和你的 `user@host`，并将其写入[最近应用记录](/bootstrap.html#last-applied)。对于本地源，它还会收到检出是否存在未提交的改动；使用 `--adopt` 时会收到接管的修订版，不含未提交改动的标记。不会发送本机的其他信息。

在 Unix 上，对同一台主机执行的所有命令共用一个 OpenSSH 控制连接。终端无人值守时，mise 会设置 `BatchMode=yes`，使密码提示直接失败，无须等待。终端有人值守时，单台主机的初始化，或未使用 sudo 选项的顺序运行中的各台主机，都会获得 TTY，因此 SSH、sudo、确认及 `--prompt-secrets` 提示均可使用；其他情况见[多台主机](#several-hosts)。mise 不会放宽 OpenSSH 的主机密钥检查。

### 以其他账户运行命令 {#run-commands-as-another-account}

暂存目录仅对 SSH 用户开放（权限模式为 `0700`）。未使用 `--adopt` 时，钩子和 `bootstrap` 任务从其中的暂存项目启动。使用 `--adopt` 时，正式运行会从主机的全局配置目录启动它们，该目录通常也只对 SSH 用户开放。当钩子或任务以其他账户执行命令（例如 `sudo -u mise-ci ...`）时，该账户无法读取命令的起始目录，许多程序会因此失败。在 macOS 上，`rustup-init` 会停止并显示：

```text
error: Unable to proceed. Could not locate working directory.: Permission denied (os error 13)
```

切换账户前，先进入对方可读取的目录。在钩子中先运行 `cd`：

```toml
[bootstrap.hooks.post-tools]
run = "cd / && sudo -u mise-ci -H rustup-init -y"
```

任务也可设置 [`dir`](/tasks/task-configuration.html#dir)：

```toml
[tasks.bootstrap]
dir = "/"
run = "sudo -u mise-ci -H rustup-init -y"
```

如果命令需要读取项目文件，例如任务运行的脚本，切换后的账户也无法读取它们。可以复制所需文件到该账户有权读取的位置，或以 SSH 用户身份运行命令。

mise 将暂存目录设为私有。它位于主机的共享 `/tmp` 下，存放暂存配置及其使用的文件、可能包含解密后配置的初始化预览，以及钩子和任务在运行时写入项目的内容。如果开放暂存目录，主机上的所有账户都能访问这些内容。`--exclude` 可以从归档中排除文件，但无法排除初始化期间写入该目录的内容。
