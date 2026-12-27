---
description: "在 mise.toml 中声明 macOS LaunchAgent 和 LaunchDaemon，然后使用 launchctl 写入和加载。"
socialDescription: "在 mise.toml 中声明 macOS LaunchAgent 和 LaunchDaemon，并用 launchctl 加载。"
---

# macOS LaunchAgent 和 LaunchDaemon {#macos-launchagents-and-launchdaemons}

在 `[bootstrap.macos.launchd.agents]` 中为 macOS 用户声明 LaunchAgent。运行 [`mise bootstrap`](/bootstrap.html) 或 [`mise bootstrap macos launchd-agents apply`](/cli/bootstrap/macos/launchd-agents/apply.html) 后，每个代理都会写入 `~/Library/LaunchAgents/dev.mise.<name>.plist` 并加载到当前登录会话。

若要用同一份声明在 macOS、Linux 和 Windows 后台运行程序，请改用[用户服务](/bootstrap/services.html#user-services)。需要日历计划、启动事件、队列目录、进程类型或资源限制等 launchd 功能时，请使用 LaunchAgent。两个位置不能声明相同名称，因为它们会写入同一个 plist。

如果程序要在开机时以 root 或服务账户运行，且无需任何人登录，请声明一个 [LaunchDaemon](#launchdaemons)。

## 示例 {#example}

请先安装程序并创建所需的日志目录。示例中的 `my-sync` 代表你自己的程序：

```toml
[bootstrap.macos.launchd.agents.my-sync]
program = "~/.local/bin/my-sync"
args = ["--watch"]
run_at_load = true
keep_alive_on_failure = true
environment = { PATH = "/opt/homebrew/bin:/usr/bin:/bin" }
working_directory = "~"
stdout_path = "~/Library/Logs/my-sync.log"
stderr_path = "~/Library/Logs/my-sync.err.log"
```

请以代理的所有者身份运行应用命令。如果该用户已登录 macOS 桌面，代理会加载到其 `gui/<uid>` launchd 域。

没有桌面登录的用户（例如服务账户或仅通过 SSH 访问的账户）没有 `gui/<uid>` 域。对此，mise 会将代理加载到后台 `user/<uid>` 域，并按 launchd 的要求在 plist 中添加 `LimitLoadToSessionType = Background`。代理会立即运行，但重启后 launchd 可能要等用户登录才会再次启动它，应用时会给出相应警告。用户登录桌面后，下次应用会重写 plist，并将代理移到 `gui/<uid>`。

```sh
mise bootstrap macos launchd-agents apply --dry-run
mise bootstrap macos launchd-agents apply
```

mise 会写入 `~/Library/LaunchAgents/dev.mise.my-sync.plist`，并使用 `launchctl bootstrap gui/<uid>` 加载它（没有桌面登录时使用 `user/<uid>`）。代理会立即启动，发生故障后由 launchd 重启。`gui/<uid>` 中的代理每次登录桌面时也会启动；在没有桌面登录时安装的代理，需要像上文所述先通过应用操作移到 `gui/<uid>`，之后才会在登录时启动。

代理使用 launchd 的环境，而不是 shell 环境，因此不会自动获得 mise 激活环境或 `[tools]` 中工具所在的 `PATH`。请使用绝对路径，并声明程序所需的环境变量。`program` 和 `args` 会直接组成参数列表，不经过 shell；若需管道或重定向，请运行 `/bin/sh -c '...'` 或使用包装脚本。

## 按计划运行 {#run-on-a-schedule}

`start_interval` 每隔指定秒数启动一次代理。`start_calendar_interval` 则在指定日历时间启动代理，可使用 `minute`（0-59）、`hour`（0-23）、`day`（1-31）、`weekday`（0-7，其中 0 和 7 表示星期日）和 `month`（1-12）字段。省略字段表示匹配所有值。若需设置多个计划，请使用数组：

```toml
[bootstrap.macos.launchd.agents.daily-sync]
program = "~/.local/bin/my-sync"
start_calendar_interval = [{ hour = 3, minute = 0 }, { hour = 12, minute = 0, weekday = 1 }]
```

此配置会在每天 03:00 和每周一 12:00 运行。如果同时设置 `start_interval` 和 `start_calendar_interval`，任一计划都可以启动代理。

只要 `queue_directories` 列出的目录中有一个非空，launchd 就会启动代理，并预期代理会清空这些目录。每个条目都必须是绝对路径、`~` 或以 `~/` 开头的路径。

## 挂载文件系统时启动 {#start-on-mount}

`start_on_mount = true` 会写入 launchd 的 `StartOnMount`，使代理在每次挂载文件系统时启动，例如插入 SD 卡时：

```toml
[bootstrap.macos.launchd.agents.card-sync]
program = "~/.local/bin/card-sync"
start_on_mount = true
```

launchd 不会告诉程序挂载了哪个卷，且磁盘映像和网络共享也会触发启动，因此程序应检查所需的卷是否存在，不存在就退出。

## 在启动事件时运行 {#start-on-launch-events}

`launch_events` 会写入 launchd 的 `LaunchEvents` 字典。按事件流嵌套配置表，再按自选的事件名称嵌套。每个事件中的属性必须使用 launchd 原有名称，且区分大小写：

```toml
[bootstrap.macos.launchd.agents.usb-handler]
program = "~/.local/bin/device-handler"

[bootstrap.macos.launchd.agents.usb-handler.launch_events."com.apple.iokit.matching".apple-usb]
IOProviderClass = "IOUSBHostDevice"
idVendor = 1452
IOMatchLaunchStream = true
```

此配置会订阅匹配的 Apple USB 设备。程序必须通过 `xpc_set_event_stream_handler` 接收事件流；`LaunchEvents` 不是在收到通知时运行任意命令的通用机制。请使用支持所选事件流的处理程序。

事件属性会保留字符串、布尔值、整数、实数、数组和嵌套表。TOML 日期时间值不受支持。事件流名称中包含点号时请加引号，以便 TOML 将其视为单个键。字符串值支持模板，但事件属性中的 `~` 会原样传递。

## Keep a program running

- `run_at_load = true` 会在代理加载时启动程序，包括 apply 时和用户登录时。
- `keep_alive = true` 会在程序每次退出后重新启动。
- `keep_alive_on_failure = true` 只会在程序以错误状态退出后重新启动。`keep_alive` 和 `keep_alive_on_failure` 最多只能设置一个。
- `keep_alive_crashed = true` 表示只在程序崩溃后重启。它不能与 `keep_alive` 同时使用。
- `keep_alive_path_state` 可让程序在文件存在（`true`）或不存在（`false`）时保持运行。不能与 `keep_alive` 同时使用。
- `throttle_interval` 是两次启动之间的最短间隔秒数（launchd 默认为 10）。
- `kickstart = true` 会在加载后运行 `launchctl kickstart`；如果程序尚未运行，该命令会启动它。

### 仅在崩溃后重启 {#restart-only-after-a-crash}

`keep_alive_crashed = true` 会写入 launchd 的 `KeepAlive.Crashed`。当 `SIGSEGV` 或 `SIGABRT` 等崩溃信号终止程序时，launchd 会重启它。退出时若返回错误码，程序将保持停止，因此程序即使因配置文件有误而拒绝启动，也不会被反复拉起：

```toml
[bootstrap.macos.launchd.agents.redis]
program = "/opt/homebrew/bin/redis-server"
args = ["/opt/homebrew/etc/redis.conf"]
run_at_load = true
keep_alive_crashed = true
```

`keep_alive_on_failure = true` 已涵盖崩溃，因此同时设置两项会在任何故障后重启程序。`false` 与省略该配置键等效。

### 在文件存在时运行 {#run-while-a-file-exists}

`keep_alive_path_state` 会写入 launchd 的 `KeepAlive.PathState`。每个键都是绝对路径或以 `~/` 开头的路径。launchd 只检查指定的路径，不检查其所在目录。若希望另一个进程创建标记文件发出请求时程序才运行，就可以使用此设置：

```toml
[bootstrap.macos.launchd.agents.reply-watch]
program = "~/.local/bin/reply-watch"
args = ["run"]
keep_alive_path_state = { "~/.local/state/reply-watch/active" = true }
```

文件出现时，launchd 会启动监视程序。只要文件仍在，监视程序每次退出都会重新启动。文件消失后，监视程序退出就会保持停止状态。

launchd 加载带有 `KeepAlive` 条件的任务时也会启动任务一次，无论在应用配置还是登录时，也无论文件是否存在。如果程序没有标记文件时应保持停止，就必须在启动时检查该文件，缺少时退出；launchd 等到文件出现后才会再次启动它。如果还设置了 `keep_alive_on_failure = true` 或 `keep_alive_crashed = true`，任务也会在失败或崩溃后重启；只要任何一个条件成立，launchd 就会维持任务运行。路径是表的配置键，mise 不会将其渲染为模板；但由 [`[bootstrap.repeat]`](/bootstrap/repeat.html) 块生成的副本会渲染每个键。

## 设置代理优先级 {#set-the-agent's-priority}

`process_type` 用于设置 launchd 的调度级别：`Background`、`Standard`、`Adaptive` 或 `Interactive`。对于应让出资源的后台工作，请使用 `Background`；launchd 会限制其 CPU 和磁盘 I/O。值区分大小写。若使用其他值，mise 会发出警告并跳过该代理，因为 launchd 会静默忽略不认识的 `ProcessType`，导致任务以默认级别运行。

`nice` 用于设置进程的 nice 值，范围为 -20 到 20。值越大，进程优先级越低。

```toml
[bootstrap.macos.launchd.agents.indexer]
program = "~/.local/bin/indexer"
start_interval = 3600
process_type = "Background"
nice = 10
```

`low_priority_io = true` 仅按 launchd 处理后台工作的方式限制任务的磁盘 I/O，CPU 优先级保持原值。如果任务需要保留 CPU 份额，同时减少对其他任务磁盘访问的影响，可以启用此项。

## 让后台工作在任务退出后继续运行 {#keep-background-work-running-after-the-job-exits}

任务退出时，launchd 会终止其进程组中剩余的所有进程，因此它启动的后台工作也会中止。`abandon_process_group = true` 可让这些进程继续运行。可将它用于启动长时间任务后便退出的短时轮询程序：

```toml
[bootstrap.macos.launchd.agents.pr-poll]
program = "~/.local/bin/pr-poll"
start_interval = 300
abandon_process_group = true
```

## 提高资源限制 {#raise-resource-limits}

launchd 默认以最多打开 256 个文件的软限制启动代理，持有大量连接的服务器可能会超过此值。`soft_resource_limits` 用于设置程序启动时的限制，`hard_resource_limits` 用于设置程序无法提升到的上限。两者均为表，可设置 `core`、`cpu`、`data`、`file_size`、`memory_lock`、`number_of_files`、`number_of_processes`、`resident_set_size` 和 `stack`，并分别写入 plist 中 launchd 的 `SoftResourceLimits` 和 `HardResourceLimits`。请仅设置需要的限制，其余值保持 launchd 默认值。大小以字节为单位，`cpu` 以秒为单位；同一键的软限制不能高于硬限制。

```toml
[bootstrap.macos.launchd.agents.proxy]
program = "~/.local/bin/proxy"
run_at_load = true
keep_alive = true
soft_resource_limits = { number_of_files = 10240 }
hard_resource_limits = { number_of_files = 65536 }
```

## 使用模板 {#templates}

字符串值可以使用 [Tera 模板](/templates.html)，并在声明该代理的配置上下文中渲染。`args`、`environment` 和 `queue_directories` 中的条目也支持模板：

```toml
[bootstrap.macos.launchd.agents.my-sync]
program = "{{ config_root }}/bin/sync"
working_directory = "{{ config_root }}"
stdout_path = "{{ config_root }}/log/sync.log"
```

这里的 <code v-pre>{{ config_root }}</code> 是声明该代理的配置根目录：项目配置对应项目目录；全局配置对应 `MISE_GLOBAL_CONFIG_ROOT`（默认为 `$HOME`）。它不会随运行 mise 时所在的目录而改变。不含模板语法的值会原样写入；渲染后仍会展开 `~`。此处无法使用 `exec()`；参见 [bootstrap 中的模板](/bootstrap.html#templates)。

## 配置合并方式 {#how-configs-combine}

代理会按名称跨[配置层级](/configuration.html#configuration-hierarchy)合并。更接近项目的配置会整体替换该名称对应的声明；mise 不会跨文件逐键合并。如果某代理校验失败或模板渲染失败，mise 会发出警告并跳过它，其他代理仍会照常应用。

要让继承的代理或守护进程保持原样，请设置 [`skip = true`](/bootstrap.html#skip)。

mise 只管理 `~/Library/LaunchAgents` 中标签以 `dev.mise.` 开头的 plist，其余代理会保持原状。`/Library/LaunchDaemons` 中的守护进程需要[单独声明](#launchdaemons)。

## 移除代理 {#remove-an-agent}

删除声明不会卸载代理，也不会删除其文件。若要卸载代理并删除 plist，请运行 [`mise bootstrap services remove`](/cli/bootstrap/services/remove.html)：

```sh
mise bootstrap services remove my-sync
```

无论代理是否仍有声明，该命令都能运行；如果仍有声明，下次运行 `mise bootstrap` 时会重新安装代理。不使用 mise 时，请运行 `launchctl bootout gui/$(id -u)/dev.mise.my-sync`，然后删除 `~/Library/LaunchAgents/dev.mise.my-sync.plist`。

## 预览和应用 {#preview-and-apply}

请使用 [`mise bootstrap macos launchd-agents status`](/cli/bootstrap/macos/launchd-agents/status.html) 检查各代理，并在应用前预览命令：

```sh
mise bootstrap macos launchd-agents status            # state of each agent
mise bootstrap macos launchd-agents status --json     # the same, as JSON
mise bootstrap macos launchd-agents status --missing  # exit 1 if any agent is not loaded
mise bootstrap macos launchd-agents apply --dry-run   # print the commands
mise bootstrap macos launchd-agents apply             # apply after a confirmation prompt
mise bootstrap macos launchd-agents apply --yes       # apply without prompting
```

`launchd` 是 `launchd-agents` 的简写别名。

状态命令会将每个代理报告为 `loaded`、`unloaded`、`differs`（磁盘上的 plist 与声明不匹配）或 `missing`。apply 会更改所有非 `loaded` 状态的代理：写入 plist；若旧任务已加载则先卸载；再使用 `launchctl bootstrap` 加载新任务，通过 `launchctl enable` 启用，并在 `kickstart = true` 时运行 `launchctl kickstart`。卸载代理会停止其运行中的进程。

## 参考 {#reference}

| Key                       | plist key                                | Notes                                                                                                                               |
| ------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `program`                 | `ProgramArguments[0]`                    | Required; `~` expanded                                                                                                              |
| `args`                    | `ProgramArguments[1..]`                  | Passed as written                                                                                                                   |
| `run_at_load`             | `RunAtLoad`                              | Start when loaded                                                                                                                   |
| `keep_alive`              | `KeepAlive`                              | Restart after any exit                                                                                                              |
| `keep_alive_on_failure`   | `KeepAlive = { SuccessfulExit = false }` | Restart after a failure; not with `keep_alive`                                                                                      |
| `keep_alive_crashed` | `KeepAlive = { Crashed = true }` | 崩溃后重启；不能和 `keep_alive` 同时使用 |
| `keep_alive_path_state` | `KeepAlive = { PathState = { ... } }` | 将路径映射到 `true`（路径存在时运行）或 `false` 的表，不能与 `keep_alive` 同用 |
| `start_interval`          | `StartInterval`                          | Seconds                                                                                                                             |
| `start_calendar_interval` | `StartCalendarInterval`                  | Table or array of tables with `minute`, `hour`, `day`, `weekday`, `month`                                                           |
| `queue_directories`       | `QueueDirectories`                       | Absolute paths or `~/` paths                                                                                                        |
| `start_on_mount` | `StartOnMount` | 每次挂载文件系统时启动 |
| `launch_events`           | `LaunchEvents`                           | 按事件流和事件名称组织配置表；属性保留原始大小写 |
| `throttle_interval`       | `ThrottleInterval`                       | Minimum seconds between launches                                                                                                    |
| `process_type`            | `ProcessType`                            | `Background`, `Standard`, `Adaptive`, or `Interactive`                                                                              |
| `nice`                    | `Nice`                                   | -20 to 20                                                                                                                           |
| `low_priority_io` | `LowPriorityIO` | 仅限制磁盘 I/O |
| `abandon_process_group` | `AbandonProcessGroup` | 任务退出后仍保留它启动的进程 |
| `soft_resource_limits`    | `SoftResourceLimits`                     | 表，可设置 `number_of_files`、`stack`、`core` 等；见上文                  |
| `hard_resource_limits`    | `HardResourceLimits`                     | 键相同；各软限制不能高于对应硬限制                                        |
| `environment`             | `EnvironmentVariables`                   | Table of variables                                                                                                                  |
| `working_directory`       | `WorkingDirectory`                       | `~` expanded                                                                                                                        |
| `stdout_path`             | `StandardOutPath`                        | `~` expanded                                                                                                                        |
| `stderr_path`             | `StandardErrorPath`                      | `~` expanded                                                                                                                        |
| `kickstart`               | Not written to the plist                 | Run `launchctl kickstart` after loading                                                                                             |
| `restart_when` | 不写入 plist | mise 重新加载正在运行的任务前必须通过的检查；见[仅在安全时重启](/bootstrap/services.html#restart-when) |

Agent names may contain letters, numbers, `.`, `_`, and `-`. Each agent's label
is `dev.mise.<name>`.

## On Linux and Windows

其他平台会忽略此配置段，因此可以在多台机器上共用一份配置。`status` 将每个代理列为已跳过，`apply` 和完整的 `mise bootstrap` 都不会应用它们。

## Troubleshooting

To see why an agent is loaded but not running, inspect it with launchd and read
its output files:

```sh
launchctl print gui/$(id -u)/dev.mise.my-sync
tail ~/Library/Logs/my-sync.err.log
```

如果用户未登录桌面，请查看 `user/$(id -u)/dev.mise.my-sync`。`launchctl print` 会显示任务状态、上次退出状态，以及 launchd 运行的程序和参数。如果程序能在终端运行却在这里失败，通常需要使用绝对路径，或在 `environment` 中设置变量。

## LaunchDaemons

LaunchDaemon 在 launchd 的系统域运行：launchd 开机时就会加载它，无须任何人登录，并以 root 或 `user` 指定的账户执行程序。只有设置了 `run_at_load`（或 `keep_alive`）时程序才会在开机时启动；否则会等待 `start_interval` 等触发条件。它适合无人登录的 Mac 上的服务器或 CI 运行器。请在 `[bootstrap.macos.launchd.daemons]` 中声明它，用与代理相同的键，并可额外设置 `user`、`group` 和 `requires_paths`：

```toml
[bootstrap.macos.launchd.daemons."ci.actions-runner"]
user = "mise-ci"
group = "mise-ci"
program = "/opt/mise-ci/actions-runner/run.sh"
working_directory = "/opt/mise-ci/actions-runner"
environment = { HOME = "/opt/mise-ci/home", PATH = "/usr/local/bin:/usr/bin:/bin" }
run_at_load = true
keep_alive = true
stdout_path = "/opt/mise-ci/log/actions-runner.log"
stderr_path = "/opt/mise-ci/log/actions-runner.log"
# load it only once the runner is registered
requires_paths = ["/opt/mise-ci/actions-runner/.runner"]
```

[`mise bootstrap`](/bootstrap.html) 或 [`mise bootstrap macos launchd-daemons apply`](/cli/bootstrap/macos/launchd-daemons/apply.html) 会将 `/Library/LaunchDaemons/dev.mise.ci.actions-runner.plist` 写为 `root:wheel` 所有，权限模式为 `0644`（launchd 拒绝加载其他用户可写入的守护进程 plist），再用 `launchctl bootstrap system` 加载。写入 plist 和运行 `launchctl` 需要 root 权限，因此 mise 会在守护进程确实需要变更时使用 `sudo`，已加载且 plist 匹配的守护进程不受影响。mise 通过与 [`[bootstrap.files]`](/bootstrap/files.html) 相同的特权辅助程序写入 plist。

```sh
mise bootstrap macos launchd-daemons status            # state of each daemon
mise bootstrap macos launchd-daemons status --json     # the same, as JSON
mise bootstrap macos launchd-daemons status --missing  # exit 1 if any daemon differs from the config
mise bootstrap macos launchd-daemons apply --dry-run   # print the commands
mise bootstrap macos launchd-daemons apply             # apply after a confirmation prompt
```

状态会将每个守护进程报告为 `loaded`、`unloaded`、`differs`（plist 的内容、所有者或权限模式不匹配）、`missing` 或 `waiting`（见下文）。launchd 只在加载任务时读取 plist，因此 plist 变更后，应用会先运行 `launchctl bootout system/<label>`，等任务退出，再写入 plist 并重新加载。如果运行中途停止，守护进程会保持卸载状态，直到下次运行加载它。未加载的守护进程会通过 `launchctl enable` 启用，并通过 `launchctl bootstrap` 加载，`kickstart = true` 会在此后执行 `launchctl kickstart`。卸载会终止正在运行的守护进程。若要等待其工作结束，例如让 CI 运行器跑完当前任务，请设置 [`restart_when`](/bootstrap/services.html#restart-when)。

### 运行账户 {#who-it-runs-as}

`user` 和 `group` 会分别写入 `UserName` 和 `GroupName`。省略 `user` 时守护进程以 root 身份运行；省略 `group` 时使用用户的主组。mise 加载守护进程前，该账户必须已经存在；否则应用和试运行都会停止并在错误中指出守护进程。[`[bootstrap.users]` 和 `[bootstrap.groups]`](/bootstrap/accounts.html) 仅在 Linux 上创建账户，因此在 macOS 上应提前创建服务账户，例如通过软件包安装之前运行的[钩子](/bootstrap.html#hooks)。

守护进程不会获得你的环境或主目录。它的 `program`、`working_directory`、`stdout_path`、`stderr_path`、`queue_directories` 以及 `keep_alive_path_state` 中的路径都必须是绝对路径。mise 不会为守护进程展开 `~`，并会拒绝以 `~` 开头的值或相对路径。

能够创建或删除守护进程的 `keep_alive_path_state` 文件或其上级目录的人，就能决定 launchd 何时启动该守护进程，而它可能以 root 身份运行。请将文件放在只有预期发送信号的账户才能写入的目录中，避免使用 `/tmp` 等共享目录。

### 等待文件就绪后再加载 {#requires-paths}

如果设置了 `keep_alive = true` 的守护进程还没有安装程序，它就会不断重启。`requires_paths` 列出必须全部存在的绝对路径，之后 mise 才会写入并加载守护进程。在此之前，状态显示 `waiting for <path>`，应用会跳过它，`--missing` 也不将其视为缺失。路径就绪后请重新应用，例如在安装程序的脚本末尾执行。只有需要变更的守护进程才会通过 `sudo` 检查当前用户看不到的路径，已加载且 plist 匹配的守护进程会直接报告为 `loaded`。

`requires_paths` 仅由 mise 检查，且不会写入 plist。守护进程加载后，即使其中某个路径消失，launchd 也会继续运行它。

如果要运行多个守护进程副本，例如按主机指定数量、每个槽位运行一个 CI 运行器，可在 [`[bootstrap.repeat]`](/bootstrap/repeat.html) 块中声明一次。

### 移除守护进程 {#remove-a-daemon}

删除声明后，守护进程仍会保持安装和加载状态，`mise bootstrap unapply` 也不会将其移除。要移除守护进程：

```sh
sudo launchctl bootout system/dev.mise.ci.actions-runner
sudo rm /Library/LaunchDaemons/dev.mise.ci.actions-runner.plist
```

与代理一样，守护进程的声明会跨配置文件合并、渲染模板，并在其他平台上跳过。如果守护进程没有运行，可以通过 `sudo launchctl print system/dev.mise.ci.actions-runner` 查看原因。

| Key              | plist key     | Notes                                                                |
| ---------------- | ------------- | -------------------------------------------------------------------- |
| `user` | `UserName` | 账户名，不接受数字 UID。未设置时为 root |
| `group` | `GroupName` | 组名，不接受数字 GID。未设置时为该用户的主组 |
| `requires_paths` | 不写入 | 必须在 mise 加载守护进程前存在的绝对路径 |
| 任意代理键 | 与代理相同 | 不展开 `~` |

## 另请参阅 {#see-also}

- [机器初始化](/bootstrap.html#how-it-runs)介绍了代理和守护进程在运行顺序中的位置。
- [服务](/bootstrap/services.html)：了解如何用一份声明在各平台运行后台程序。
- [macOS 默认设置](/bootstrap/macos-defaults.html)：管理用户偏好设置。
