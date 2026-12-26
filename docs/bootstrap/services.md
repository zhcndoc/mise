---
description: "在后台运行自己的程序和 mise 内置服务，或启动并启用现有的 Linux 系统级和用户级 unit。"
socialDescription: "为当前用户运行后台服务，或管理现有的 Linux unit。"
---

# 服务

使用 `[bootstrap.services]` 可在 Linux、macOS 和 Windows 上以当前用户身份在后台运行程序，
也可启动、停止或启用软件包安装的 Linux systemd 单元。多个 bootstrap 配置段都能在后台运行
程序，请根据用途选择：

| 需求                                                                  | 使用                                                          |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Run one program in the background on Linux, macOS, and Windows        | A [user service](#user-services) (`scope = "user"`)                          |
| Save dotfile edits or update tools in the background                  | A [built-in service](#built-in-services)                                     |
| Start, stop, or enable a unit that a package or managed file provides | A [system service](#system-services)                                         |
| 启动、停止或启用软件包提供的 systemd 用户级 unit | [现有用户级 unit](#existing-user-units) |
| Use systemd features such as timers, dependencies, or hardening       | [`[bootstrap.linux.systemd.units]`](/bootstrap/systemd.html)                 |
| Use launchd features such as calendar schedules or queue directories  | [`[bootstrap.macos.launchd.agents]`](/bootstrap/launchd.html)                |
| 在 macOS 开机时以 root 或服务账户身份运行程序 | [`[bootstrap.macos.launchd.daemons]`](/bootstrap/launchd.html#launchdaemons) |
| Run containers                                                        | [`[bootstrap.compose]`](/bootstrap/compose.html)                             |
| 在处理项目期间运行数据库或开发服务器 | [`[daemons]`](/daemons.html) |

<a id="user-services"></a>

## 用户服务

用户服务以当前用户身份运行程序，在登录时启动，并在程序失败后重新启动。mise 会写入平台服务管理器
所需的服务定义，不需要 root 权限。

### 运行自己的程序 {#run-your-own-program}

设置 `scope = "user"` 及要运行的命令，然后使用
[`mise bootstrap services apply`](/cli/bootstrap/services/apply.html) 应用配置，再使用
[`mise bootstrap services status`](/cli/bootstrap/services/status.html) 检查状态。
此例假设 `my-agent` 已安装在该路径：

```toml
[bootstrap.services.my-agent]
scope = "user"
command = "~/.local/bin/my-agent --serve"
```

```sh
mise bootstrap services apply
mise bootstrap services status
```

mise 会为当前平台创建服务定义并启动服务：

| 平台     | 服务定义                                                                                 | 管理工具           |
| -------- | ---------------------------------------------------------------------------------------- | ------------------ |
| Linux    | `~/.config/systemd/user/dev.mise.<name>.service`                                         | `systemctl --user` |
| macOS    | `~/Library/LaunchAgents/dev.mise.<name>.plist`                                           | `launchctl`        |
| Windows  | 计划任务 `mise\<name>`，定义文件位于 `$MISE_STATE_DIR/user-services/`                    | `schtasks`         |

mise runs `command` directly, not through a shell, so pipes, redirection, and
globs do not work there; put such a command in a script or run `sh -c '...'`.
A leading `~/` in the program path is expanded.

在 Linux 上，命令会成为单元的 `ExecStart=` 行，因此 systemd 会展开 `$VAR`、`${VAR}` 和
`%h` 等说明符；要表示字面值 `$` 或 `%`，请写成 `$$` 或 `%%`。macOS 上的 launchd 会原样
接收命令各部分，因此要同时兼容两个平台的命令，不应依赖 `$VAR` 或 `%` 说明符；请直接填写
具体值，或通过 `environment` 设置程序读取的变量。

服务不会继承 Shell 中 mise 的激活状态，因此 `[tools]` 中的工具不会出现在服务的 `PATH` 中。
请使用绝对路径，或通过
[`mise exec`](/cli/exec.html) 运行工具，并添加 `requires_tools = true`，使完整的
`mise bootstrap` 流程先安装工具，再启动服务。

[搭建开发环境](/daemons/development-stack.html#keep-the-supervisor-available-at-login)提供了
完整示例：使用用户服务在登录时启动并持续运行 Pitchfork 管理进程。

### 升级后重启服务器 {#restart-after-upgrade}

`mise up` 升级工具后，正在运行的进程仍使用旧版本，而工具的 `postinstall` [执行得太早，无法在此时重启进程](/hooks.html#preinstall-postinstall-hook)。如果希望只运行 `mise up`，可将服务器作为 [pitchfork](https://pitchfork.jdx.dev/) 守护进程运行，监视工具的 `latest` 目录。假设你在[全局配置](/configuration.html#global-config)中将工具声明为 `"github:acme/my-server" = "latest"`：

<!-- schema: skip -->

```toml [~/.config/pitchfork/config.toml]
[daemons.my-server]
run = "my-server serve"
mise = true
boot_start = true
watch = ["~/.local/share/mise/installs/github-acme-my-server/latest"]
```

使用 `pitchfork start my-server` 启动一次，之后开机时由 `boot_start` 负责启动。

`mise up` 安装完成后会将 `latest` 指向新版本，此时 pitchfork 会重启守护进程。这需要 pitchfork 2.39 或更高版本，且其监督进程必须在运行，例如作为上面的用户服务运行。

监视的路径是 `installs/` 下工具目录中的 `latest`。目录名来自工具名称，但不一定完全相同，因此请列出 `~/.local/share/mise/installs/` 中的内容以查找对应目录。如果你移动了[安装目录](/directories.html#local-share-mise-installs)，请改用新路径。不要根据 [`mise where`](/cli/where.html) 构造路径，使用[按标识安装的布局](/dev-tools/install-layout.html)时，该命令可能打印其他位置的目录。若要在新进程每次就绪时运行命令，请使用 pitchfork 的 [`on_ready` 钩子](https://pitchfork.jdx.dev/guides/lifecycle-hooks#on_ready)。

### 现有用户级 unit {#existing-user-units}

某些软件包会安装 systemd 用户级 unit，例如 `gnome-keyring` 提供的 `gnome-keyring-daemon`。若要启动并启用现有 unit，而不编写自己的定义，请设置 `scope = "user"`，并省略 `command` 和 `builtin`：

```toml
[bootstrap.packages]
"pacman:gnome-keyring" = "latest"

[bootstrap.services.gnome-keyring-daemon]
scope = "user"
state = "running"
enabled = true
```

mise 会针对已有 unit 运行 `systemctl --user`，无需 root，也不会写入 `dev.mise.*` unit。不带后缀的名称会补上 `.service`；`gnome-keyring-daemon.socket` 等 socket 和 timer 也适用。`state`、`enabled` 和 `masked` 的行为与[系统服务](#system-service-options)相同。`command`、`builtin`、`description`、`restart`、`environment`、`working_directory`、`requires_tools` 和 `state = "absent"` 都用于配置服务定义，因此此处不接受这些选项；若要定义服务，请改为添加 `command`。

此功能仅适用于 Linux。如果 unit 不存在或用户级管理器不可用（例如容器中没有登录会话），mise 不会猜测处理：状态和计划会将服务报告为 `unknown`，apply 则会失败。`mise bootstrap` 会先应用软件包，再处理服务，因此同一份配置可以安装软件包并启动其 unit。受管理文件无法对用户级 unit 使用 [`notify`](/bootstrap/files.html#restart-a-service-after-a-change)。

### Built-in services

内置服务会运行 mise 本身。通过 `builtin` 指定服务类型，此设置也隐含
`scope = "user"`：

```toml
[bootstrap.services.mise-history]
builtin = "history-watch"
```

| `builtin`         | 功能                                                                               | 指南                                                         |
| ----------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `"history-watch"` | 运行 `mise dot watch`，在跟踪的文件发生编辑时自动保存                              | [自动保存](/dotfiles/history.html#automatic-saves)            |
| `"tool-update"`   | 每小时检查启用 `auto_update` 的工具，并更新符合条件的工具                          | [自动更新工具](/dev-tools/#automatic-tool-updates)            |

这两种服务都以较低优先级运行，在失败后会重新启动，且不需要 `command`。由于它们作用于整个用户
账户而非单个项目，请在全局配置 `~/.config/mise/config.toml` 中声明。内置服务会在
`mise bootstrap` 的服务步骤中启动，早于工具安装，因为它只依赖 mise。

### 将 mise 安装到固定路径 {#durable-executable}

内置服务会运行 mise，因此服务定义会记录一个设置完成后仍须保留在原位置的 mise 二进制绝对路径。
除非当前运行的二进制位于临时目录或远程暂存目录中，否则 mise 会使用当前二进制；若它位于这类
目录中，则会改用 `PATH` 中固定位置的 `mise`。如果找不到固定位置的二进制，状态会显示
`unknown: no durable mise executable; install mise on this host first`，且 mise 不会写入服务
定义。请先在主机上安装 mise，再重新应用配置；执行[远程 bootstrap](/bootstrap/remote.html)时，
请传入 `--install-mise`。

### 用户服务选项 {#user-service-options}

| 键                   | 取值                                                                                     | 默认值                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `scope`             | `"user"` 或 `"system"`                                                                  | 使用 `builtin` 时为 `"user"`，否则为 `"system"` |
| `command`           | 要运行的命令行                                                                          | 未设置 `builtin` 时必需                       |
| `builtin`           | `"history-watch"` 或 `"tool-update"`                                                    |                                               |
| `description`       | 服务管理器显示的文本                                                                    |                                               |
| `restart`           | `"on-failure"`、`"always"` 或 `"never"`                                                | `"on-failure"`                                |
| `environment`       | 环境变量表，例如 `{ LOG_LEVEL = "info" }`                                               |                                               |
| `working_directory` | 运行服务的目录；`~` 会展开                                                              |                                               |
| `state`             | `"running"`、`"stopped"`（已安装但未运行）或 `"absent"`                              | `"running"`                                   |
| `enabled`           | 设为 `true` 后，服务会在登录时启动                                                       | `true`                                        |
| `requires_tools`    | 设为 `true` 后，服务会在 `mise bootstrap` 安装 `[tools]` 和插件包之后启动                | `false`                                       |
| `restart_when` | mise 重启运行中的服务前必须通过的检查；见[仅在安全时重启](#restart-when) | |

`command`、`builtin`、`description`、`restart`、`environment`、
`working_directory`、`requires_tools` 和 `state = "absent"` 只适用于用户服务。错误信息提到
这些选项之一时，通常表示该条目缺少 `scope = "user"`。用户服务不能设置 `masked` 或
`on_change`；托管文件中的
[`notify`](/bootstrap/files.html#restart-a-service-after-a-change) 只对系统服务生效。

名称只能包含字母、数字、`.`、`_` 和 `-`。同一个名称不能同时出现在
`[bootstrap.linux.systemd.units]` 或 `[bootstrap.macos.launchd.agents]` 中，否则两处配置会
写入同一个服务定义。

### 平台差异 {#platform-differences}

在 Linux 上，用户服务由 systemd 用户管理器运行；该管理器会在你登录时启动，并在最后一个会话
结束时停止。若要在没有登录会话的服务器上持续运行服务，请执行一次
`sudo loginctl enable-linger $USER` 启用 lingering；mise 不会替你执行此操作。`restart` 会
映射到 systemd 的 `Restart=`，每次重试间隔五秒。

在 macOS 上，`restart` 会映射到 launchd 的 `KeepAlive`；`"on-failure"` 对应
`{ SuccessfulExit = false }`。`enabled` 控制 `RunAtLoad`。launchd 也会将 `KeepAlive` 视为
加载时启动服务的请求，因此对于已停止的服务，mise 会省略 `RunAtLoad`；当 `enabled = false`
时则会省略 `KeepAlive`。`enabled = false` 的运行中服务在应用配置时会启动一次，退出后会保持
停止，直到你再次启动或启用它。

在 Windows 上，`"always"` 和 `"on-failure"` 都会在运行失败时每隔一分钟重试一次，最多三次。
设置 `enabled = true` 后，任务也会在登录时启动。程序成功退出后，任务会保持停止状态，因此
需要持续运行的程序必须自行循环。任务计划程序无法设置环境变量，所以配置了 `environment` 的
服务会通过 mise 运行：mise 先应用变量，再直接启动 `command`，不经过 `cmd.exe`。变量值和命令
会按原样传递，包括 `%`、`&` 和 `|` 等字符。变量名不能为空或包含 `=`，名称和值都不能包含
NUL 字符。此功能要求 mise 安装在[固定路径](#durable-executable)；否则服务状态会显示为
`unknown`。未设置 `environment` 时，命令会直接运行。

任务计划程序会在独立控制台中启动控制台程序。对于内置服务和为应用 `environment` 而通过 mise 运行的服务，mise 会隐藏该控制台。它们启动的控制台程序会继承控制台，无需另开窗口。经典控制台宿主窗口会被隐藏。在 Windows 11 24H2、Windows Server 2025 及更新版本上，Windows Terminal 控制台会被替换为无窗口控制台。启动时可能短暂显示终端窗口，直到 mise 替换它。如果终端配置会保留已关闭的标签页，Windows Terminal 也会保留断开连接的标签页。在较早的 Windows 上，Windows Terminal 窗口可能仍然可见。从交互式 shell 启动的监视程序会继续使用该 shell 的控制台。

### 移除用户服务 {#remove-and-disable}

`state = "absent"` 会移除已安装的单元、agent 或任务，并在该条目保持此状态期间持续移除。
删除配置声明则会让服务继续保留；要移除一次，请运行
[`mise bootstrap services remove`](/cli/bootstrap/services/remove.html):

```sh
mise bootstrap services remove my-agent
```

无论服务是否仍有声明，此命令都可运行。如果声明仍然存在，下次运行 `mise bootstrap` 时会重新安装服务。
[`mise bootstrap unapply`](/bootstrap/modules.html#remove-a-module-s-resources) 也会移除机器模块声明的用户服务。

### 用户服务故障排除

如果平台服务管理器不可用，例如容器中没有 systemd 用户管理器，mise 会将用户服务状态报告为
`unknown`，并发出警告后跳过；`mise bootstrap` 会在后续摘要中再次列出此警告。mise 不会写入任何内容。

内置服务设有启动次数限制，以便在发生崩溃循环时停止重试：Linux 上的 systemd 在五分钟内允许
启动三次，之后不再重试；macOS 上的 launchd 至少等待五分钟才会再次启动。这些限制适用于两种
内置服务，不适用于通过 `command` 自定义的服务。请运行 `mise doctor` 并查看服务日志，修复原因后
重新运行 `mise bootstrap services apply` 或 `mise bootstrap`；这会重置限制并启动服务。在 Linux 上，
也可以直接重启服务：

```sh
systemctl --user reset-failed dev.mise.mise-history.service
systemctl --user start dev.mise.mise-history.service
```

请将 `mise-history` 替换为你的服务名称。如果历史记录监视器正在运行但没有保存文件，请参阅
[检查监视器状态](/dotfiles/history.html#health)。

<a id="system-services"></a>

## 系统服务

系统服务可以启动、停止、启用或屏蔽软件包或[托管文件](/bootstrap/files.html)提供的 systemd
单元。系统服务仅适用于 Linux，且需要 root 权限：只有确实需要更改时，mise 才会使用 `sudo`；若
[`system_packages.sudo`](/configuration/settings.html#system_packages.sudo) 设为 `false`，则会禁止使用 sudo。
`mise bootstrap` 会先应用软件包和文件，并在文件发生更改后重新加载 systemd，
因此可以通过同一份配置安装并启动单元：

```toml
[bootstrap.packages]
"apt:docker.io" = "latest"

[bootstrap.services.docker]
state = "running"
enabled = true
```

未带单元后缀的名称会自动添加 `.service`。也支持
`postgresql@16-main.service` 这类完整单元名、socket 和 timer。如果单元由同一份配置中的软件包
或文件提供，请使用完整的 `mise bootstrap --dry-run` 预览；单独运行
`mise bootstrap services apply` 不会先安装软件包或写入文件。

### 系统服务选项 {#system-service-options}

| 键           | 取值                                                         | 默认值                |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `state`           | `"running"`、`"stopped"` 或 `"unchanged"`                                                | `"running"`                                |
| `enabled`   | 设为 `true` 后，单元会在系统启动时运行                       | `true`                |
| `masked`    | 设为 `true` 后，完全禁止启动该单元                           | `false`               |
| `on_change` | `"reload_or_restart"`、`"reload"`、`"restart"` 或 `"none"` | `"reload_or_restart"` |
| `restart_when` | mise 重新加载、重启或停止活动单元前必须通过的检查；见[仅在安全时重启](#restart-when) | |

### 文件更改时重新加载服务 {#reload-a-service-when-its-files-change}

托管文件或目录可以在 mise 更改内容时通过 `notify` 通知系统服务；[更改后重启服务](/bootstrap/files.html#restart-a-service-after-a-change)
介绍了文件侧的配置方式以及通知时会运行的命令。服务的 `on_change` 值决定运行中的单元如何处理：

| `on_change`           | 命令                          |
| --------------------- | ----------------------------- |
| `"reload_or_restart"` | `systemctl reload-or-restart` |
| `"reload"`            | `systemctl reload`            |
| `"restart"`           | `systemctl restart`           |
| `"none"`              | 无                            |

```toml
[bootstrap.services.docker]
on_change = "restart"
```

在更改任何系统服务之前，mise 会运行一次 `systemctl daemon-reload`。只有当同一次运行通过
`[bootstrap.files]` 将单元文件（或其 `name@.service` 模板）写入 `/etc/systemd/system` 等
systemd 单元目录，并且该文件条目的 `notify` 列出了此服务，mise 才会接受尚不存在的单元。

### 启用服务但暂不启动 {#enable-without-starting}

`state = "unchanged"` 只设置单元是否在开机时启动，不会启动或停止单元。适用于稍后才应接管的单元，例如会取代当前配置控制台的登录管理器：

```toml
[bootstrap.services.greetd]
state = "unchanged"
enabled = true
```

如果单元尚未启用，mise 会运行 `systemctl enable greetd.service`。已经启用时，无论 greetd 是否运行都无需执行命令。受管理文件通过 `notify` 通知该服务时，也不会重新加载或重启它。此行为同样适用于[现有用户单元](#existing-user-units)，例如尚未启动的图形会话所属的单元。`"unchanged"` 不能与 `masked = true` 结合使用，因为屏蔽会停止单元。通过 `command` 或 `builtin` 定义的用户服务不支持该状态。

### 停止并禁用服务 {#stop-and-disable-a-service}

删除声明不会改变单元当前状态。若要停止单元并防止它再次启动，请保留一条声明。已屏蔽的单元
还必须停止并禁用：

```toml
[bootstrap.services.old-worker]
state = "stopped"
enabled = false
masked = true
```

如果单元缺失、systemd 不可用，或单元无法启用（例如 static 单元），mise 不会猜测该如何处理。
状态和计划会将服务报告为 `unknown`；应用操作也会失败，而不会运行可能不安全的命令。

### 根据自身条件跳过启动的单元 {#skipped-by-condition}

有些单元在不适用的主机上会放弃启动。例如 smartmontools 设置了 `ConditionVirtualization=no`，因此在虚拟机上 systemd 会跳过它（“start condition unmet”），使其保持非活动状态，但不标记为失败。如果 `state = "running"` 单元上次启动时因不满足 `Condition*=` 设置或 `ExecCondition=` 命令以 1 到 254 退出而被跳过，mise 就不会再次启动它。状态会显示 `inactive; enabled; skipped by its own condition (start condition unmet)`，不视为偏差。如果还需要启用单元或解除屏蔽，mise 会在完成这些操作后启动它，因为启用时执行的 `daemon-reload` 会让 systemd 忘记曾跳过启动，再次启动可重新记录此状态，下次查看时就会显示已符合预期。通过 `notify` 通知该单元的托管文件也会再次启动它，因为更改的内容可能正是条件检查的对象。未通过 `Assert*=` 检查或因错误退出的单元仍视为有偏差，应用时会再次启动。

## 仅在安全时重启 {#restart-when}

应用已更改的服务设置会重新启动其进程，中断正在进行的工作：CI 运行器会丢失作业，队列工作进程会丢失消息。`restart_when` 指定一条命令，在 mise 重启、重载或停止运行中的服务之前必须以 0 退出。mise 会重复执行检查直到通过，再应用服务设置：

```toml
[bootstrap.macos.launchd.daemons."ci.actions-runner"]
user = "mise-ci"
program = "/opt/mise-ci/actions-runner/run.sh"
run_at_load = true
keep_alive = true
# the runner runs Runner.Worker only while it has a job
restart_when = { run = "! pgrep -f '^/opt/mise-ci/actions-runner/bin/Runner.Worker'", timeout = "15m", on_timeout = "skip" }
```

| 键           | 取值                                                         | 默认值                |
| ------------ | ------------------------------------------------------------------------ | -------- |
| `run` | 可以重启服务时以 0 退出的 Shell 命令 | 必填 |
| `timeout` | 持续检查的时长，例如 `"15m"` 或 `"1h"` | `"15m"` |
| `interval` | 各次检查之间的等待时间 | `"10s"` |
| `on_timeout` | `"fail"` 或 `"skip"`：到期仍未通过检查时的处理方式 | `"fail"` |

只有应用条目会中断正在运行的进程时才进行检查，包括使用 `state = "absent"` 移除运行中的服务。未运行或首次安装的服务会立即应用。其余各条目优先应用，系统服务会等待未设置 `requires_tools` 的用户服务应用完毕；设置了 `requires_tools` 的用户服务会在等待结束后，于后续步骤中应用。如果应用用户服务失败，mise 会立即报告错误，继续应用等待中的系统服务，再以失败退出。各项等待中的检查并行运行，每个服务在自己的检查通过后便会重启，运行缓慢或繁忙的服务不会拖住其他服务。服务逐个重启：如果某项检查通过后另一个服务先重启了，mise 会重新执行这项检查，以免打断其间接到新工作的服务。

超时后，mise 会保留服务原状，按旧定义继续运行。使用 `on_timeout = "fail"` 时，应用会在其他条目应用后以失败退出。使用 `"skip"` 时，mise 会发出警告，在 `mise bootstrap` 末尾的摘要中列出该服务，并成功退出。两种情况下，状态都会将该服务报告为已变更，因此下次应用时会再次检查。

如需跳过检查，可向 `mise bootstrap`、`mise bootstrap remote` 或对应配置段的 `apply` 命令传入 `--force-restart`。本次运行中需重启或停止的服务会立即变更，其中的工作也会中断；无需变更的服务不会重启：

```sh
mise bootstrap --force-restart
mise bootstrap macos launchd-daemons apply --force-restart
```

`--dry-run` 不执行检查。它会在服务命令前打印等待信息，例如 ``wait until `true` exits 0 (every 10s, up to 15m, then fail) before restarting docker.service``，而 [`mise bootstrap plan`](/cli/bootstrap/plan.html) 会在服务的期望状态中添加 `a restart waits until ...`。

命令由运行 mise 的用户通过 `sh -c`（Windows 上为 `cmd /C`）执行，所以 LaunchDaemon 的检查只能访问该用户有权访问的内容，不会使用 root 或服务账户的权限；`pgrep` 和多数健康检查接口不要求特权。输出会被丢弃，`MISE_DEBUG=1` 会记录退出状态。超时时仍在运行的检查会与其启动的进程一起终止，该服务视为超时。

`restart_when` 除了支持 `[bootstrap.services]`（用户服务、系统服务和现有用户单元），也支持 [`[bootstrap.linux.systemd.units]`](/bootstrap/systemd.html) 中的服务（定时器除外），以及 [`[bootstrap.macos.launchd.agents]` 和 `.daemons`](/bootstrap/launchd.html)。如果受管理的文件[通知](/bootstrap/files.html#restart-a-service-after-a-change)某个系统服务重载，但该服务在本次运行中没有重载，例如检查超时且设置了 `on_timeout = "skip"` 或 `"fail"`，或应用失败，mise 会保持重载为待处理状态。即使文件不再变更，下次应用也会重载。

## 配置如何合并 {#how-configs-combine}

服务会按照名称在[配置层级](/configuration.html#configuration-hierarchy)中合并。更接近项目的
配置会完整替换同名服务的声明；mise 不会合并不同文件中的键。

要让继承的服务保持原样，请设置 [`skip = true`](/bootstrap.html#skip)。

## 预览并应用 {#preview-and-apply}

`mise bootstrap services` 同时涵盖这两种作用范围：

```sh
mise bootstrap services status            # state of each service
mise bootstrap services status --json     # the same, as JSON
mise bootstrap services status --missing  # exit 1 if any service would change
mise bootstrap services apply --dry-run   # print the commands
mise bootstrap services apply             # apply after a confirmation prompt
mise bootstrap services apply --yes       # apply without prompting
mise bootstrap services apply <name>...   # apply only the named services
mise bootstrap services remove <name>     # remove an installed user service
```

指定服务名称后，`apply` 及其 `--dry-run` 仅处理这些条目，其余已声明的服务无论是否与配置一致都保持原样。指定 `[bootstrap.services]` 未声明的名称时，会在进行任何更改之前失败。macOS 和 Windows 不支持 systemd 单元，如果配置同时声明了 Linux 单元，可通过指定用户服务名称来应用这些服务。不带名称的 `apply` 会拒绝该配置。如果两个条目指向同一个单元（例如 `docker` 和 `docker.service`，或一个用户服务及其运行所用的 `dev.mise.<name>` 单元条目），请同时指定两者。

`mise bootstrap status` 和 `mise bootstrap plan` 会以 `user-service:<name>` 的格式列出用户服务。
`mise bootstrap status --json` 会在 `user_services` 下包含每项用户服务生成的定义，供你在应用前检查。

## macOS 和 Windows 上的行为 {#on-macos-and-windows}

用户服务支持全部三个平台。系统服务仅支持 Linux：在 macOS 和 Windows 上，`mise bootstrap`、`mise bootstrap status` 和 `mise bootstrap plan` 会忽略系统服务，而声明了系统服务时，`mise bootstrap services status` 和 `apply` 会失败。请将系统服务放在只有 Linux 机器加载的配置中，例如[机器模块](/bootstrap/modules.html)。如需在 macOS 开机时运行程序，请声明 [LaunchDaemon](/bootstrap/launchd.html#launchdaemons)。

## 另请参阅

- [Bootstrap](/bootstrap.html#how-it-runs)：了解服务在运行顺序中的位置。
- [系统文件和目录](/bootstrap/files.html)：了解单元文件及 `notify` 监视的配置。
- [systemd 用户单元](/bootstrap/systemd.html)和 [macOS LaunchAgent](/bootstrap/launchd.html)：
  了解平台专属功能。
