---
description: "在 mise 配置中声明并应用整机设置：软件包、文件、服务、代码仓库、dotfiles 和工具。"
socialDescription: "用 mise 配置声明整机设置，并通过一条命令应用。"
---

# 机器初始化 {#bootstrap}

`mise bootstrap` 会根据 mise 配置初始化机器，包括主机软件包、系统文件、服务、Git 仓库、dotfiles、shell 激活、工具以及 `bootstrap` 任务。当机器需要配置 `[tools]` 以外的内容时，请使用此命令。

mise 不会自动应用 `[bootstrap]`。只有运行 `mise bootstrap` 或某一部分的 `apply` 子命令（例如 `mise bootstrap packages apply`）时才会执行。声明状态的部分会跳过已经符合配置的项目，因此每次更改配置后都可以再次运行。

## 快速开始 {#quick-start}

将以下内容写入全局配置 `~/.config/mise/config.toml`，即可将其作为当前机器的设置：

```toml
[bootstrap.mise_shell_activate]
zsh = true

[tools]
node = "24"

[tasks.bootstrap]
run = "node --version"
```

对于 Bash，请改用 `bash = true`。对于 fish，请设置 `fish = "auto"`，这样会在提示符出现时激活 mise，并在脚本中使用 shims；参见 [shell 激活](/bootstrap/shell.html)。先预览运行内容，再应用设置并检查结果：

```sh
mise bootstrap --dry-run
mise bootstrap
mise bootstrap status
```

试运行会列出每一部分将要更改的内容，并打印 `bootstrap` 任务而不是实际运行：

```text
mise bootstrap: shell activation
edit ~/.zprofile (block:activate)
edit ~/.zshrc (block:activate)
mise bootstrap: tools
mise node@24.x.x  ⇢ would install
mise bootstrap: running `bootstrap` task
[bootstrap] $ node --version
```

实际运行会写入激活配置块、安装 Node.js 并执行任务。添加 `--yes` 可跳过确认提示并直接应用；mise 修改 shell 启动文件后，请重新打开 shell。

同样的配置也适用于项目中的 `mise.toml`。mise 会直接读取全局配置，项目配置则需先用 [`mise trust`](/cli/trust.html) 授予信任。不受信任的项目任务也可能阻止 `bootstrap` 任务运行，详见 [bootstrap 任务](#the-bootstrap-task)。

## 可声明的内容 {#what-goes-where}

每个配置部分都有单独的说明页面，大多数部分也有自己的 `status` 和 `apply` 子命令。

| 配置                                                                      | 用途                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`[bootstrap.packages]`](/bootstrap/packages/)                            | 通过 apt、dnf、pacman、Homebrew、WinGet 等包管理器安装主机软件包                             |
| [`[bootstrap.apt.sources]`](/bootstrap/packages/apt.html#sources)         | `apt:` 软件包使用的 apt 软件源和 PPA                                                       |
| [`[bootstrap.plugins]`](/bootstrap/packages/plugins.html)                 | 用于添加更多软件源的包管理器插件                                                            |
| [`[bootstrap.users]`, `[bootstrap.groups]`](/bootstrap/accounts.html) | Linux 和 macOS 的用户和用户组 |
| [`[bootstrap.files]`, `[bootstrap.directories]`](/bootstrap/files.html)   | 系统文件和目录，以及其内容、所有者和权限                                                    |
| [`[bootstrap.ssh]`](/bootstrap/ssh.html) | 各用户获准使用的 SSH 公钥，以及 `~/.ssh/config` 中的客户端 Host 条目 |
| [`[bootstrap.secrets]`](/bootstrap/secrets.html)                          | `[bootstrap.files]` 和 `[dotfiles]` 模板从环境中读取的密钥值                                |
| [`[bootstrap.services]`](/bootstrap/services.html)                        | Linux、macOS 和 Windows 上的用户服务，以及已有的 Linux 系统服务                             |
| [`[bootstrap.linux.firewall]`](/bootstrap/firewall.html)                  | Linux 主机防火墙策略和规则                                                                  |
| [`[bootstrap.macos.firewall]`](/bootstrap/firewall.html#macos) | macOS 应用程序防火墙设置及按应用划分的规则 |
| [`[bootstrap.compose]`](/bootstrap/compose.html)                          | Docker Compose 项目                                                                        |
| [`[bootstrap.repos]`](/bootstrap/repos.html)                              | 在应用 dotfiles 前克隆的 Git 仓库                                                          |
| [`[dotfiles]`](/dotfiles.html)，[`requires_tools = true`](/dotfiles/lifecycle.html#requires-tools) 的条目除外 | 点文件：就地跟踪文件、从源创建文件，以及编辑内容块或行 |
| [`[dotfile_groups]`, `[bootstrap] dotfile_groups`](/dotfiles/groups.html) | dotfiles 目录树，以及机器要应用的目录树                                                     |
| [`[bootstrap.mise_shell_activate]`](/bootstrap/shell.html)                | 在 shell 启动文件中激活 mise                                                               |
| [`[bootstrap.user]`](/bootstrap/shell.html#set-your-login-shell)          | 登录 shell                                                                                 |
| [`[bootstrap.settings.host]`](/bootstrap/host.html) | 机器的主机名和时区 |
| [`[bootstrap.settings.git]`](/bootstrap/git-config.html) | Git 全局配置中的键，例如 `user.email` 和 `safe.directory` |
| [`[bootstrap.settings.macos]`](/bootstrap/macos-defaults.html) | macOS 的 Dock、Finder、键盘、触控板、登录项及任意 `defaults write` 域的用户偏好设置，以及 Spotlight 索引；另见[电源设置、整机偏好设置与主机检查](/bootstrap/macos-host.html) |
| [`[bootstrap.settings]`](/bootstrap/settings-plugins.html)                | 通过 bootstrap 设置插件应用设置，例如 Linux 桌面外观                                        |
| [`[bootstrap.macos.launchd.agents]`](/bootstrap/launchd.html)             | 使用 `launchctl` 写入并加载 macOS LaunchAgents                                              |
| [`[bootstrap.macos.launchd.daemons]`](/bootstrap/launchd.html#launchdaemons) | 在开机时运行而无需登录的 macOS LaunchDaemon，由 `launchctl` 写入和加载 |
| [`[bootstrap.linux.systemd.units]`](/bootstrap/systemd.html)              | 使用 `systemctl --user` 管理 systemd 用户单元                                               |
| [`[bootstrap.repeat]`](/bootstrap/repeat.html) | 声明一次并对每项应用一次的条目，例如为每个 CI 运行器配置一个 LaunchDaemon 和一个目录，数量由该主机的 `vars` 指定 |
| [`[tools]`](/dev-tools/)                                                  | 由 mise 安装和管理的工具                                                                   |
| [`[bootstrap.tools]`](/bootstrap/account-tools.html) | mise 以其他账户的身份安装的工具，例如 CI 运行器的服务账户 |
| [`[bootstrap.hooks]`](#hooks)                                             | 在运行流程中指定时点执行的命令                                                              |
| [`[tasks.bootstrap]`](#the-bootstrap-task)                                | 上述配置部分未涵盖的设置                                                                    |
| [`[bootstrap.remote]`](/bootstrap/remote.html)                            | 供 `mise bootstrap remote` 使用的 SSH 主机                                                  |

## 从仓库开始 {#starting-from-a-repository}

如果要根据 Git 中保存的配置设置机器，请将仓库传给 `mise bootstrap`。对于与自身配置分离的设置项目（例如团队的工作站仓库），请使用 `--from`；对于要成为当前机器自身配置的仓库，请使用 `--adopt`：

```sh
# bootstrap 项目：mise.toml 及其使用的文件
mise bootstrap --from https://github.com/you/workstation.git
# 全局 mise 配置：以 Git 仓库形式克隆到 ~/.config/mise
mise bootstrap --adopt you/mise-config
# 来自 `mise dot origin set` 的 setup 仓库：受跟踪文件会还原到各自路径
mise bootstrap --adopt you/setup
```

[从仓库进行 Bootstrap](/bootstrap/from-repository.html) 介绍不同类型仓库的用途、`--adopt` 如何区分它们、引用和 `--update`。 [设置机器](/bootstrap/setup.html) 提供接管 setup 仓库的操作步骤。

## 执行顺序 {#how-it-runs}

mise 在进行任何更改前，会解析 `[bootstrap.files]` 模板与设置了 `mode = "template"` 的 `[dotfiles]` 条目使用的 [`[bootstrap.secrets]`](/bootstrap/secrets.html) 输入，并渲染这些模板。如果缺少某个值，首次更改之前就会停止。[等待工具安装](/dotfiles/lifecycle.html#requires-tools)的点文件例外：mise 在第 20 步才渲染它们，此时缺少值会使流程停止，之前应用的步骤仍然有效。

随后，`mise bootstrap` 按顺序执行以下步骤。第二列中的部分名称可用于 `--only` 和 `--skip`。各部分的钩子只在执行该部分时运行。括号内的旧名称仍可使用，但会打印弃用警告，计划在 mise 2027.10.4 中移除。

| 步骤 | 部分（`--only`、`--skip`）          | 应用内容                                                                                                                                              | 钩子                            |
| ---- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1 | `settings` | [`[bootstrap.settings.host]`](/bootstrap/host.html)：主机名和时区 | |
| 2 | `accounts` | [`[bootstrap.users]` 和 `[bootstrap.groups]`](/bootstrap/accounts.html) | |
| 3    | `plugins`                          | [`[bootstrap.plugins]`](/bootstrap/packages/plugins.html)                                                                                                                                       |                                 |
| 4 | `files` | 设置了 [`phase = "pre-packages"`](/bootstrap/files.html) 的文件和目录 | |
| 5 | `packages` | 先处理 [`[bootstrap.apt.sources]`](/bootstrap/packages/apt.html#sources)，再处理内置包管理器提供的 [`[bootstrap.packages]`](/bootstrap/packages/) | `pre-packages`、`post-packages` |
| 6 | `files` | 其余的 [`[bootstrap.files]` 和 `[bootstrap.directories]`](/bootstrap/files.html) | |
| 7 | `ssh` | [`[bootstrap.ssh]`](/bootstrap/ssh.html) 授权密钥和 `~/.ssh/config` 中的 Host 条目 | |
| 8 | `services` | [`[bootstrap.services]`](/bootstrap/services.html)，不含设置了 `requires_tools = true` 的用户服务 | |
| 9 | `firewall` | [`[bootstrap.linux.firewall]`](/bootstrap/firewall.html) 和 [`[bootstrap.macos.firewall]`](/bootstrap/firewall.html#macos) | |
| 10   | `compose`                          | [`[bootstrap.compose]`](/bootstrap/compose.html)                                                                                                                                                |                                 |
| 11   | `repos`                            | [`[bootstrap.repos]`](/bootstrap/repos.html)                                                                                                                                                    | `pre-repos`, `post-repos`       |
| 12   | `dotfiles`                         | [`[dotfiles]`](/dotfiles.html)                                                                                                                                                                  | `pre-dotfiles`, `post-dotfiles` |
| 13   | `mise-shell-activate` (`shell`)    | [`[bootstrap.mise_shell_activate]`](/bootstrap/shell.html)                                                                                                                                      |                                 |
| 14   | `macos-defaults` (`defaults`)      | [`[bootstrap.settings.macos]`](/bootstrap/macos-defaults.html)                                                                                                                                  | `pre-defaults`, `post-defaults` |
| 15   | `macos-launchd-agents` (`launchd`) | [`[bootstrap.macos.launchd.agents]`](/bootstrap/launchd.html)                                                                                                                                   |                                 |
| 16   | `macos-launchd-daemons`            | [`[bootstrap.macos.launchd.daemons]`](/bootstrap/launchd.html#launchdaemons)                                                                                                                    |                                 |
| 17   | `linux-systemd-units` (`systemd`)  | [`[bootstrap.linux.systemd.units]`](/bootstrap/systemd.html)                                                                                                                                    |                                 |
| 18   | `user`                             | [`[bootstrap.user]`](/bootstrap/shell.html#set-your-login-shell)                                                                                                                                | `pre-user`, `post-user`         |
| 19 | `tools` | 像 `mise install` 一样处理 `[tools]`，再为其他账户处理 [`[bootstrap.tools]`](/bootstrap/account-tools.html) | `pre-tools`、`post-tools` |
| 20 | `dotfiles` | 设置了 `requires_tools = true` 的 `[dotfiles]` 条目 | |
| 21 | `packages` | 来自[软件包管理器插件](/bootstrap/packages/plugins.html)的软件包 | |
| 22 | `settings` | 由[初始化设置插件](/bootstrap/settings-plugins.html)处理的 [`[bootstrap.settings]`](/bootstrap/settings-plugins.html) 和 [`[bootstrap.settings.git]`](/bootstrap/git-config.html) | |
| 23 | `services` | 设置了 `requires_tools = true` 的用户服务 | |
| 24 | `task` | [`bootstrap` 任务](#the-bootstrap-task)（如果存在） | |
| 25   | `final-hook`                       |                                                                                                                                                                                                 | `final`                         |

在第 5 步中，`pre-packages` 钩子会在 mise 添加 apt 源之前运行。

`post-packages` 钩子在第 5 步后立即运行，除非 `[bootstrap.packages]` 中有软件包来自软件包管理器插件。这种情况下，它会在第 21 步安装完这些软件包后运行。即使使用 `--skip tools`，也仍会执行第 20 步和第 23 步。

### 重复运行与失败处理 {#reruns-and-failures}

声明式配置部分会将机器当前状态与配置对比，只更改不一致的内容。钩子和 `bootstrap` 任务每次都会运行，因此请确保它们可重复执行。整个运行流程是一系列步骤，而非事务：如果后续步骤失败，前面已完成的更改仍会保留。请修复报告的问题，然后再次运行 `mise bootstrap`。

### 历史检查点 {#history-checkpoints}

至少有一个文件被[跟踪](/dotfiles/history.html)或已有历史记录后，每次更改内容的运行都会在运行前后为受跟踪文件创建检查点，供 [`mise dot undo`](/cli/dotfiles/undo.html) 撤销本次运行对这些文件所做的更改。适用命令包括 `mise bootstrap`、每个 `mise bootstrap <part> apply`，以及原位更改文件或 bootstrap 配置的其他命令，例如 `mise dot add`、`mise dot edit`、`mise bootstrap packages use` 和 `mise bootstrap unapply`。没有跟踪文件时，bootstrap 不会创建历史记录；试运行不会记录更改；设置 [`history.enabled = false`](/configuration/settings.html#history.enabled) 可关闭记录。

## 选择运行内容 {#choose-what-runs}

`--only` 只运行指定部分，`--skip` 则运行除指定部分外的所有内容。两者使用[执行顺序](#how-it-runs)中的部分名称，可重复指定或用逗号分隔，但不能同时使用：

```sh
mise bootstrap --only dotfiles,tools --dry-run
mise bootstrap --only dotfiles,tools
mise bootstrap --skip tools,task
```

请选中更改所依赖的所有部分。`--only services` 不会安装这些服务所需的软件包或单元文件；要将新建账户设为文件所有者，则需同时选择 `accounts` 和 `files`。

以下选项会改变选中部分的行为：

| 标志               | 作用                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--update`         | 快进更新[全局配置检出目录](/bootstrap/from-repository.html)，刷新软件包元数据，并更新[声明的仓库](/bootstrap/repos.html) |
| `--upgrade` | 在软件包固定版本和工具版本范围内升级已安装的包和工具，效果与 `mise bootstrap packages upgrade` 及 `mise upgrade` 一致 |
| `--self-update` | 先运行 `mise self-update`，再用新版本进行初始化。若更新失败，则跳过整个应用过程 |
| `--force-dotfiles` | 替换与 `[dotfiles]` 整文件条目冲突的现有文件，并保留[备份](/dotfiles/managed.html#backups) |
| `--prune-dotfiles` | 移除由 dotfile 组部署、且当前没有活动条目继续部署的文件，类似于 `mise dot apply --prune`                                                                          |
| `--skip-dirty`     | 跳过存在本地更改的 `[bootstrap.repos]` 检出目录，而不是报错                                                                                                      |
| `--prompt-secrets` | 提示输入环境中缺少的[密钥输入](/bootstrap/secrets.html)                                                                                                         |
| `--prompt-vars`    | 提示输入尚无已保存答案的 [`[vars]` `prompt`](/configuration/vars.html#prompt)                                                                                  |
| `--save-env`       | 将 `-E` 或 `MISE_ENV` 指定的环境保存到 `miserc.local.toml`，让后续运行无需 `-E` 即可选中这些环境 |
| `-y`, `--yes`      | 无需确认提示，直接应用配置                                                                                                                                      |

`--update` 如何刷新软件包元数据取决于包管理器，部分包管理器无需刷新。详见[应用或记录软件包](/bootstrap/packages/#apply-or-record-packages)。`--upgrade` 的范围不包括 mise 本身、代码仓库或容器镜像，也不会重启服务。`--dry-run` 会跳过 `--self-update`。

## 跳过继承的条目 {#skip}

设置 `skip = true` 可忽略低优先级配置声明的某个条目，例如多台机器共享 `~/.config/mise/config.toml`，但其中一台只需应用部分配置时。在 `~/.config/mise/config.local.toml` 中写入：

```toml
[bootstrap.packages]
"apt:docker.io" = { skip = true }

[bootstrap.files."/etc/nginx/nginx.conf"]
skip = true

[bootstrap.services.nginx]
skip = true
```

mise 随后不会对该条目指定的对象执行任何操作，既不安装、创建或更改，也不启动、停止或删除。状态和计划输出也会省略该条目。相比之下，`state = "absent"` 会移除对象。mise 之前配置好的内容会保持原样，`mise bootstrap packages prune` 也会保留跳过的软件包。显式指定被跳过的软件包时，例如执行 `mise bootstrap packages apply apt:docker.io`，仍会安装它。

`skip` 适用于以下表，无须指定条目中的其他键：

- `[bootstrap.packages]`
- `[bootstrap.files]` 和 `[bootstrap.directories]`
- `[bootstrap.repos]`
- `[bootstrap.services]`
- `[bootstrap.compose]`
- `[bootstrap.linux.systemd.units]`
- `[bootstrap.macos.launchd.agents]` 和 `[bootstrap.macos.launchd.daemons]`

对已跳过条目的引用会被忽略，不会导致应用失败。文件或目录不会通过 `notify` 通知已跳过的服务，Compose 项目也不会等待 `depends_on` 中已跳过的条目。跳过某个条目不会自动跳过依赖它的条目，因此也要一并跳过后者。

被跳过的 systemd 单元或 LaunchAgent 仍会占用原有名称。用户作用域的 `[bootstrap.services]` 仍不能声明同名条目，以免覆盖已安装的内容。

对于软件包，请使用与继承条目相同的键。带前缀的键（如 `"apt:jq"`）也会跳过原本要通过 `apt` 安装的不带前缀的 `jq` 条目。跳过条目会保留它所替换的低优先级条目的 `names`。如果直接替换某个包的唯一声明，请在跳过条目中保留其 `names`，以便清理时仍能识别应保留的包。对于文件、目录和软件包，如果跳过条目指定了 `os`（软件包还可指定 `env`），则仅在选择器匹配时生效。在命令行中指定软件包时，例如执行 `mise bootstrap packages apply apt:jq`，仍会安装它。

## Preview and inspect {#previewing-changes}

`mise bootstrap --dry-run` previews the selected parts. It lists the changes each
part would make, and it prints hook commands and the `bootstrap` task instead of
running them. It does not render `[dotfiles]` templates, but it does render
`[bootstrap.files]` content templates (`template = true`) to compare them with
the files on disk, so an `exec()` call in one of them runs during the dry run,
as it does for `mise bootstrap plan` and `mise bootstrap status`. See
[Templates that run commands](#templates-that-run-commands).

### Plan declarative resources

`mise bootstrap plan` 按依赖顺序列出声明式资源的变更：账户、软件包（包括来自插件的软件包）、系统文件和目录、系统及用户服务、防火墙策略和规则、Compose 项目以及 Git 仓库（`create` 表示克隆，`update` 表示拉取）。由于无法比较命令的差异，`[bootstrap.hooks]` 中的命令会以 `run` 操作和 `hook_phase` 列出；这些命令在每次初始化时都会运行，因此不计入变更。计划不涵盖 dotfiles、Shell 激活、macOS 默认设置、LaunchAgent 和 LaunchDaemon、systemd 用户单元、登录 Shell、工具及 `bootstrap` 任务。使用 `mise bootstrap --dry-run` 预览这些内容。

```sh
mise bootstrap plan
mise bootstrap plan --json
mise bootstrap plan --detailed-exitcode
mise bootstrap plan --unprivileged   # never ask for sudo; root-only state is unknown
```

使用 `--detailed-exitcode` 时，退出码会说明规划结果：

| 退出码    | 含义                                        |
| --------- | ------------------------------------------- |
| 0         | 无更改                                      |
| 2         | 计划包含更改                                |
| 1         | 规划失败，或某项资源状态为 `unknown`        |

如果 mise 无法自行达到资源声明的状态，该资源就会标记为 `unknown`。例如，当前平台没有对应的软件包管理器、无法安装请求的版本，或仓库存在本地修改（bootstrap 会拒绝操作；`--skip-dirty` 会保留并跳过此仓库）。mise 会报告此项而不是跳过它，以便你手动处理。

### 检查状态 {#inspecting-state}

```sh
mise bootstrap status
mise bootstrap status --missing   # exit 1 if anything differs from the config
mise bootstrap status --json
mise bootstrap status --last-applied   # only the record of the last apply
```

`status` 会列出所有已配置的部分、`[tools]` 中的工具，以及已安装工具所需的系统依赖。`--missing` 同样会列出所有内容，只改变退出状态码，适用于 CI。各部分也有各自的 `status` 子命令，例如 `mise bootstrap packages status`。[`mise dot status`](/cli/dotfiles/status.html) 用于检查 dotfiles 及其历史记录。`[bootstrap.settings]` 中的插件配置节只能用 [`mise bootstrap settings status`](/bootstrap/settings-plugins.html) 检查。

### 最近一次应用 {#last-applied}

每次 `mise bootstrap` 应用变更并顺利完成后，都会写下一条简短的运行记录，包括通过 [`mise bootstrap remote`](/bootstrap/remote.html) 发起的运行。`mise bootstrap status` 会在输出末尾展示此记录，使用 `--last-applied` 可仅查看该记录：

```sh
mise bootstrap status --last-applied
mise bootstrap status --last-applied --json
```

<!-- cli: skip -->

```text
2h ago (2026-11-28T21:03:00Z) by me@laptop with mise 2026.11.5, env mac-ci, commit bfb7b1f: 3 changed, 41 unchanged
```

记录中包含 mise 版本、时间、执行应用操作的用户、所选配置环境、运行结束时配置文件的哈希值（含点文件步骤写入的文件）、`--only` 或 `--skip` 指定的部分，以及运行前生成的计划中各类资源的数量（有变化、无变化和未知）。远程运行还会记录源仓库的 Git 提交、本地检出目录是否有未提交的更改，以及发起运行的 `user@host`。

生成该计划会渲染模板，为避免重复执行模板中的命令，如果跳过了 `files`、配置文件调用了 `exec()`，或 `[bootstrap.files]` 中的条目是模板，本次运行就不会统计资源数量。记录中绝不包含密钥或文件内容。试运行、运行失败或用户拒绝确认时，不会写入记录。

mise 会在无需询问密码时将记录写入 root 所有的文件，也就是以 root 身份运行或可以使用 `sudo -n` 时（例如本次运行刚使用过 sudo）：

| 平台 | 位置 |
| -------- | ------------------------------------------- |
| macOS    | `/var/db/mise/bootstrap/last-applied.json`  |
| Linux    | `/var/lib/mise/bootstrap/last-applied.json` |

其余情况下，记录会写入 `$MISE_STATE_DIR/bootstrap/last-applied.json`，通常是 `~/.local/state/mise/bootstrap/last-applied.json`。读取时会显示两者中较新的记录。

写入记录时没有输出，sudo 拒绝写入而改用用户自己的文件时也是如此。`MISE_DEBUG=1` 会显示 mise 通过 `sudo -n` 运行的命令以及 sudo 的返回信息。

### 后续处理事项 {#follow-up-items}

若运行结束后仍有操作需要你完成，例如更换登录 Shell 后开启新的登录会话，或处理 mise 在当前机器上跳过的部分，`mise bootstrap` 会在末尾输出 `bootstrap: follow-up` 清单。试运行会输出 `bootstrap: follow-up if applied`。即使后续步骤失败，mise 仍会打印清单。其他操作系统的配置段会被忽略，也不会列出，例如 macOS 上的 `[bootstrap.linux.systemd.units]`。

## 钩子 {#hooks}

钩子会在运行流程中的指定时点执行命令。可以将某个阶段设为命令字符串、命令数组或包含 `run` 的表：

```toml
[bootstrap.hooks]
post-defaults = "killall Dock || true"

[bootstrap.hooks.post-tools]
run = [
  "mise exec -- node --version",
  "mise exec -- python --version",
]

[bootstrap.hooks.final]
run = "mise exec -- gh auth status"
```

在 Windows 上，`run_windows` 会取代 `run`。如果表中只设置了 `run_windows`，其他平台不会执行该 hook：

```toml
[bootstrap.hooks.post-tools]
run = "mise exec -- node --version"
run_windows = "mise exec -- node.exe --version"
```

配置表还可以设置 `description`。`mise bootstrap` 会显示该说明，而不是命令本身；当命令是较长脚本时，这很有用：

```toml
[bootstrap.hooks.final]
description = "Remove the root copy of pam_reattach if Homebrew removed the module"
run = '''
copy=/usr/local/lib/pam/pam_reattach.so
if [ ! -e /opt/homebrew/lib/pam/pam_reattach.so ] && [ -e "$copy" ]; then
  sudo rm -f "$copy"
fi
'''
```

如果没有 `description`，mise 会像处理[任务](/tasks/)一样打印 `$` 和命令首行，超出终端宽度的部分会截断。`run` 为数组时，描述只会在第一条命令前打印一次。`--verbose` 和 `--dry-run` 都会打印完整命令，后者用于预览实际会执行的内容。配置文件及其[包含](/configuration.html#include)的文件如果都定义了同一阶段的钩子，mise 会先执行被包含文件中的命令，再执行当前文件中的命令，两者均省略描述。

阶段包括 `pre-packages`、`post-packages`、`pre-repos`、`post-repos`、`pre-dotfiles`、`post-dotfiles`、`pre-defaults`、`post-defaults`、`pre-user`、`post-user`、`pre-tools`、`post-tools` 和 `final`。[执行顺序](#how-it-runs)展示了每个阶段的运行位置。所有配置文件中的 hook 都会合并，并优先使用全局配置，因此全局配置可以设置整台机器，而项目配置可以添加自己的命令。

hook 会在 `mise bootstrap` 期间运行。`pre-dotfiles` 和 `post-dotfiles` hook 也会在 [`mise dot apply`](/cli/dotfiles/apply.html) 前后运行。其他分区子命令（例如 `mise bootstrap repos apply`）不会运行 hook；`--no-hooks`、`MISE_NO_HOOKS=1` 和[安全模式](/security.html#safe-mode)会跳过所有 hook。

与内联任务一样，每条命令都使用 [`unix_default_inline_shell_args`](/configuration/settings.html#unix_default_inline_shell_args)（或 [`windows_default_inline_shell_args`](/configuration/settings.html#windows_default_inline_shell_args)）指定的 Shell 执行。钩子失败会中止运行。试运行只打印各条命令，不会执行。试运行从不调用 `exec()`，所以如果钩子的模板调用了 `exec()` 或读取了用它计算的变量，就会按原样打印钩子，并附上渲染错误。

钩子在 mise 自身的环境中运行，因此需要使用 `[tools]` 中工具的命令应像上例那样通过 `mise exec --` 执行，或移到 [`bootstrap` 任务](#the-bootstrap-task)中。同理，钩子中不会设置 `[env]` 的值。钩子启动的 `mise` 会使用通过 `-E` 或 `MISE_ENV` 选择的环境，钩子中的 `MISE_ENV` 列出当前启用的环境。

Hook commands are [Tera templates](/templates.html) rendered with the declaring
config's context, such as <code v-pre>{{ config_root }}</code>,
<code v-pre>{{ xdg_config_home }}</code>, and <code v-pre>{{ vars.name }}</code>.

这些钩子会在执行初始化的机器上运行，因此[远程运行](/bootstrap/remote.html)时会在每台目标主机上运行。若需在发起端机器上运行命令，可通过 [`[bootstrap.remote.hooks]`](/bootstrap/remote-fleet.html#controller-hooks) 在整个远程运行或每台主机的处理前后执行。

## The bootstrap task

After the other parts, `mise bootstrap` runs the task named `bootstrap` if one
exists, such as a `[tasks.bootstrap]` table. It runs like any other
[task](/tasks/), with the tools from `[tools]` available.

Use the declarative sections when mise can check and apply the state. Use the
task for setup they do not cover, such as checking authentication or seeding
local data:

```toml
[tasks.bootstrap]
run = [
  "install -d -m 700 ~/.ssh",
  "gh auth status",
]
```

每次运行 `mise bootstrap` 都会执行此任务，因此请为只应执行一次的步骤添加判断条件。对于共享[setup 仓库](/bootstrap/setup.html)的机器，接管配置时会在文件还原后运行一次任务。通过 `mise dot pull` 或监视器还原的共享更改不会触发任务；请运行 `mise bootstrap` 以应用更改并运行任务。使用 `--skip task` 可跳过任务。

只含 `[tasks]` 的项目文件无须信任即可加载，其中的任务可能替换你的同名任务。因此，只有当 `bootstrap` 任务及其直接或间接调用的所有任务（包括 `depends` 和 `run` 条目指定的任务）都来自全局配置或可信项目时，mise 才会运行它。项目中的其他任务不受影响。

任务文件的归属取决于 mise 发现它的位置。项目中的文件即使是指向 `~/.config/mise/tasks` 的符号链接，也属于项目任务。如果任务或其依赖项不受信任，运行会在此步骤停止，并报错指出不受信任的文件。请信任该项目、从其他目录运行 `mise bootstrap`，或传入 `--skip task`。

## 模板 {#templates}

`[bootstrap]` 下的值并非全部都是 [Tera 模板](/templates.html)。以下内容会进行渲染：

| 位置                                                          | 渲染内容                                                              |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [`[bootstrap.linux.systemd.units]`](/bootstrap/systemd.html)  | 单元中的所有字符串值                                                  |
| [`[bootstrap.macos.launchd.agents]`](/bootstrap/launchd.html) | 代理中的所有字符串值                                                  |
| [`[bootstrap.macos.launchd.daemons]`](/bootstrap/launchd.html#launchdaemons) | 守护进程中的每个字符串值 |
| [`[bootstrap.compose]`](/bootstrap/compose.html)              | Compose 项目中的文本值和列表值；不包括 `state` 等字段                  |
| [`[bootstrap.hooks]`](#hooks)                                 | 钩子命令                                                              |
| [`[bootstrap.settings.host]`](/bootstrap/host.html) | 主机名和时区 |
| [`[bootstrap.files]`](/bootstrap/files.html)                  | 文件内容，仅当 `template = true` 时                                   |
| [`[dotfiles]`](/dotfiles.html)                                | 文件内容，仅当 `mode = "template"` 或 `template = "tera"` 时         |
| [`[bootstrap.repeat]`](/bootstrap/repeat.html) | 每个键和字符串均可使用 `repeat.item`；文件内容的规则同上 |

其他内容（包括配置部分的键、软件包规格、仓库路径和 macOS 默认设置）都会按原样使用。

渲染使用声明该条目的配置文件的模板上下文，因此 <code v-pre>{{ config_root }}</code> 不受运行 `mise bootstrap` 的位置影响。对于单元、代理、Compose 项目和钩子，它是配置根目录，即项目目录，全局配置则使用 `MISE_GLOBAL_CONFIG_ROOT`（默认为 `$HOME`）。对于 `[bootstrap.files]` 内容模板，它是声明该条目的文件所在的目录，详见[将内容渲染为模板](/bootstrap/files.html#render-content-as-a-template)。

A managed file's content template also gets <code v-pre>{{ target }}</code>.
Every bootstrap template gets <code v-pre>{{ bootstrap.host }}</code>, the
machine being set up, with the inventory values and `vars` of a
[remote host](/bootstrap/remote.html#per-host-values). `[bootstrap.files]` templates and
`[dotfiles]` entries with `mode = "template"` can call
<code v-pre>{{ secret(name="...") }}</code>; block, line, and merge edits with
`template = "tera"` cannot.

不包含模板语法的值会跳过渲染器，因此单元、代理或 Compose 项目中的字面值 `%h`、`%i` 或 `$HOME` 会原样保留在生成文件中。各部分文档中说明的 `~` 展开仍会在之后进行。

### 会运行命令的模板 {#templates-that-run-commands}

<code v-pre>{{ exec(...) }}</code> 可以用于 `[bootstrap.hooks]` 和文件内容模板，但不能用于单元、代理或 Compose 值。单元、代理和 Compose 值在运行 `status`、`plan`、`--dry-run` 和 `apply` 时都会以相同方式渲染，因此 mise 会禁止它们调用 `exec()`，避免这些命令执行任何操作。文件内容模板没有此限制：mise 会渲染模板并将结果与磁盘上的文件比较，因此其中的 `exec()` 会在此时运行：

| 模板                         | 会渲染模板的只读命令                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `[bootstrap.files]` 内容     | `mise bootstrap status`、`mise bootstrap plan` 和 `mise bootstrap --dry-run`                                             |
| `[dotfiles]` 内容            | `mise bootstrap status` 和 `mise dot status`，但不包括试运行                                                             |
| `[bootstrap.hooks]` 命令     | 试运行时不会执行 `exec()`；若钩子调用了它或读取依赖于它的变量，则会原样打印钩子并附上说明                              |

## 后续步骤 {#next-steps}

- [设置机器](/bootstrap/setup.html) 介绍如何跟踪 dotfiles、声明工具和软件包，以及将第二台机器配置为相同状态。
- [机器模块](/bootstrap/modules.html) 介绍如何将可选设置分组到配置环境中，供每台机器自行选择，并通过 `mise bootstrap unapply` 移除模块资源。
- [远程主机](/bootstrap/remote.html) 介绍如何通过 SSH 将相同配置应用到其他机器。
- 若要更改 mise 部署的 dotfile，请参见[接管文件并记录修改](/dotfiles/managed.html#capturing-changes)。若要从命令行添加软件包，请参见 [`mise bootstrap packages use`](/cli/bootstrap/packages/use.html)。
