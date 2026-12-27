---
description: "通过 SSH 根据主机清单或临时指定的主机，在其他机器上应用 bootstrap 配置。"
socialDescription: "通过 SSH 在其他机器上应用 bootstrap 配置。"
---

# 远程主机 {#remote-hosts}

`mise bootstrap remote` 通过 SSH 将 bootstrap 项目发送到其他机器，在每台机器上暂存 mise 并运行 `mise bootstrap`。目标主机来自配置中的清单，或通过命令行 `--host` 指定。

| 主题 | 章节 |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 移交最初仅有 root 账户的新服务器（`--initial-user`） | [最初只有 root 的主机](/bootstrap/remote-provisioning.html#hosts-that-start-with-only-root) |
| 声明主机、标签和各主机的模板值 | [清单](#inventory-configuration)和[各主机的值](#per-host-values) |
| 在多台主机上并行运行或按带健康检查的批次运行 | [多台主机](/bootstrap/remote-fleet.html#several-hosts)和[滚动应用](/bootstrap/remote-fleet.html#rolling-apply) |
| 在主机之间安全转发 sudo 密码 | [Sudo](/bootstrap/remote-fleet.html#sudo) |
| 在整个运行或单台主机的处理前后执行本地命令 | [在运行前后于本机执行命令](/bootstrap/remote-fleet.html#controller-hooks) |
| 在主机上安装配置或设置仓库（`--adopt`） | [在主机上接管配置仓库](#private-configuration-repositories) |
| 检查主机连通性、mise 版本和配置偏差（`remote status`） | [检查主机](#remote-status) |
| 在多台主机上执行临时命令（`remote exec`） | [在主机上执行命令](#remote-exec) |
| 让主机定时拉取已签名的提交 | [改由主机主动拉取](#pull-mode) |
| 在运行期间共享本地 GitHub 凭据 | [借用 GitHub 访问权限](#borrow-github-access) |

## 要求 {#requirements}

- 运行命令的机器（Linux、macOS 或 Windows）需要安装 OpenSSH 的 `ssh` 和 `tar`。
- 每台主机都需要 POSIX shell 以及 `cksum`、`mktemp`、`tar` 和 `uname`。精简系统镜像可能需要先安装这些工具。
- 暂不支持使用原生 SSH 和 PowerShell 的 Windows 主机。

## 首次运行 {#first-run}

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
默认情况下，mise 会在临时暂存目录中运行，之后再删除该目录。主机会保留安装在 `~/.local/share/mise` 下的工具，但不会保留 mise 本身。如果配置会写入 shell 激活设置、运行用户服务，或需要在主机上再次执行，请添加 `--install-mise`。参见[在主机上保留 mise](/bootstrap/remote-provisioning.html#leaving-mise-installed-on-the-host)。
:::

如果仓库中包含本地密钥或生成的数据，请先检查项目实际发送的内容；参见[发送哪些内容](#what-gets-sent)。

## 预配远程主机 {#provision-a-remote-host}

以 root 身份连接新服务器，交接给普通账号，并选择如何在主机上安装 mise。请参阅[预配远程主机](/bootstrap/remote-provisioning.html)。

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

这些选项可以组合使用。首先按命令行顺序启动点名指定的主机，然后按清单顺序启动 `--all` 或 `--tag` 选中的其他主机，最后按命令行顺序启动 `--host` 指定的目标。参见[多台主机](/bootstrap/remote-fleet.html#several-hosts)，了解并行运行、失败后停止及跨主机使用 sudo 的方式。

命令行选项会应用于所有选中的主机。`--port` 和 `-i` 会替换主机清单中的对应值。`--ssh-option` 会追加到主机的 `ssh_options` 后面传入；OpenSSH 会使用每个选项收到的第一个值，因此无法覆盖清单中已经设置的选项。

| 选项                      | 作用                                                                         |
| ------------------------- | --------------------------------------------------------------------------- |
| `--port <PORT>`           | SSH 端口                                                                      |
| `-i`, `--identity-file`   | SSH 私钥                                                                      |
| `--ssh-option <OPTION>`   | 一个 OpenSSH `-o` 选项，例如 `ProxyJump=bastion`；可重复指定多个               |
| `--connect-timeout <SEC>` | 每次连接的 OpenSSH `ConnectTimeout`；默认 10 秒                                |

mise 会先于上述选项传入自己的 `ConnectTimeout`，因此在 `--ssh-option` 或 `ssh_options` 中设置 `ConnectTimeout` 不会生效；请改用 `--connect-timeout`。

mise 也会读取常规的 `~/.ssh/config`，并保留 OpenSSH 的主机密钥检查。

## 向多台主机部署 {#roll-out-to-several-hosts}

从清单中选择主机、转发 sudo 凭据，并在分批部署时执行健康检查。请参阅[向多台主机部署](/bootstrap/remote-fleet.html)。

## 发送哪些内容 {#what-gets-sent}

mise 会将源目录打包后发送给每台主机，并排除 `.git`、`target` 和 `node_modules`。对于本地密钥和生成文件，请添加 `exclude` 条目或 `--exclude` 选项。`--keep-staging` 会在主机上保留暂存目录用于调试，并打印该目录路径。

源目录不能是你的主目录或 `/`。排除文件应用后，如果源目录超过 512 MiB 或包含 100,000 个文件，mise 会停止并列出占用最大的条目，供你将其排除或选择范围更窄的 `--source`。传入 `--yes` 可继续发送此类目录。

从 Mac 发起运行时不会发送扩展属性，因此文件传到主机后不带隔离标记，也不含 macOS 附加的其他属性。

符号链接默认以链接形式发送。要发送链接目标，请在 `copy_link` 中填写相对于源目录的链接路径，或传入 `--copy-link <PATH>`。目录链接会被复制为真实目录，但其中的链接仍保持为链接，因此可以共享指定模块或 playbook，而不更改其他链接。主机级 `copy_link` 条目会追加到顶层列表中，命令行条目则会同时追加到两处。

`copy_links = true` 或 `--copy-links` 会像 `rsync --copy-links` 一样将所有链接替换为目标内容。这可能会连带复制大型 vendor 目录、生成目录或依赖目录，以及源目录之外的文件。使用此选项后，mise 也会忽略 `copy_link`。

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
and local paths on this machine, work too. Write a relative path as
`./OWNER/REPO`: mise refuses a bare `OWNER/REPO` that also exists in the current
directory.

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

## Borrow GitHub access

`mise bootstrap remote` accepts the same `--github-relay-*` flags as
[`mise ssh`](/cli/ssh.html), which let Git and mise on the host read private
GitHub repositories with this machine's credentials for the length of the run.
See [GitHub relay](/bootstrap/github-relay.html).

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
4. 提供 mise，可以[临时放置或安装](/bootstrap/remote-provisioning.html#provisioning-mise-itself)。
5. 将所有[转发的机密输入](/bootstrap/secrets.html#forward-to-remote-hosts)发送到暂存目录中的私有文件，在 mise 启动前读取并移除该文件（试运行时跳过）。
6. 从暂存项目或已接管的配置运行 `mise bootstrap`。从暂存项目运行时，配置搜索到暂存目录为止，因此不会加载其他用户留在目标主机 `/tmp` 中的 `mise.toml`。钩子和任务从只有 SSH 用户可读取的暂存项目启动，见[以其他账户运行命令](#run-commands-as-another-account)。使用 `--adopt` 实际运行时，改从主机的全局配置目录启动。
7. 除非传入 `--keep-staging`，否则移除暂存目录，即使初始化失败也会移除。

远程 `mise bootstrap` 还会收到源的 Git 提交和你的 `user@host`，并将其写入[最近应用记录](/bootstrap.html#last-applied)。对于本地源，它还会收到检出是否存在未提交的改动；使用 `--adopt` 时会收到接管的修订版，不含未提交改动的标记。不会发送本机的其他信息。

在 Unix 上，对同一台主机执行的所有命令共用一个 OpenSSH 控制连接。终端无人值守时，mise 会设置 `BatchMode=yes`，使密码提示直接失败，无须等待。终端有人值守时，单台主机的初始化，或未使用 sudo 选项的顺序运行中的各台主机，都会获得 TTY，因此 SSH、sudo、确认及 `--prompt-secrets` 提示均可使用；其他情况见[多台主机](/bootstrap/remote-fleet.html#several-hosts)。mise 不会放宽 OpenSSH 的主机密钥检查。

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
