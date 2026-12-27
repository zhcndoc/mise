---
description: "限制 mise exec 和 mise run 启动的命令可以访问的文件、网络和环境变量。"
socialDescription: "限制 mise exec 和 mise run 启动的命令可访问的文件、网络和环境变量。"
---

# 沙箱 {#sandboxing}

[`mise exec`](/cli/exec.html) 和 [`mise run`](/cli/run.html) 可以限制启动命令能够读取和写入的文件、访问的网络地址，以及可见的环境变量。添加 `--deny-*` 或 `--allow-*` 标志，也可以在任务中设置对应属性。

沙箱只约束该命令。mise 加载配置、安装工具和运行钩子时不受其限制。若要加载未经审查的配置，请改用[安全模式](/security.html#safe-mode)。

## 平台支持 {#platform-support}

| 限制                                                                              | Linux                                   | macOS                                   | Windows          |
| --------------------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------- | ---------------- |
| 文件读写（`--deny-read`、`--deny-write`、`--allow-read`、`--allow-write`） | Landlock，Linux 5.13（写入限制需 6.2） | Seatbelt (`sandbox-exec`)               | 不强制执行     |
| All network access (`--deny-net`)                                                 | seccomp, on x86_64 and arm64               | Seatbelt                                | Not enforced     |
| 按端口限制出站 TCP（`--allow-connect-port`） | Landlock 6.7+，x86_64 和 arm64 上的 seccomp | 报错 | 报错 |
| Access to particular hosts (`--allow-net`)                                        | Not supported; mise exits with an error    | Not supported; mise exits with an error | Not enforced     |
| Unix 套接字连接（`--deny-unix`、`--allow-unix`） | Landlock，Linux 7.1。旧版内核会失败 | 不支持，mise 报错退出 | 不强制执行 |
| Environment variables (`--deny-env`, `--allow-env`)                               | Filtered by mise                           | Filtered by mise                        | Filtered by mise |

在 Windows 上，mise 会过滤环境变量，并警告文件、网络和进程限制不受支持，随后不应用这些限制直接运行命令。在容器中，Landlock 和 seccomp 由宿主机内核提供；如果 Landlock 不可用，命令会失败，而不会不受限制地运行。详见[平台详情](#platform-details)。

## 快速开始 {#quick-start}

<a id="run-untrusted-script-with-no-filesystem-writes"></a>

```sh
# Block network access
mise exec --deny-net -- npm run build

# Run a script that must not write files outside /tmp
mise exec --deny-write -- bash script.sh

# Write only to ./dist (on Linux it must already exist)
mkdir -p dist
mise exec --allow-write=./dist -- npm run build

# Deny everything, then allow reading the project and writing ./dist
mise exec --deny-all --allow-read=. --allow-write=./dist -- node build.js

# Pass only MYAPP_* variables, plus the essential ones
mise exec --allow-env='MYAPP_*' -- node app.js
```

`--deny-all` 仍会保留程序启动所需的[隐式访问权限](#implicit-access)，例如访问系统库和 `/tmp`。请将命令使用的缓存目录（例如 `~/.npm`）加入允许路径。在 Linux 上，允许路径必须在命令启动前存在（[原因](#linux)）。

## 标志和任务属性 {#cli-flags}

大多数参数适用于 `mise exec` 和 `mise run`，并有对应的任务属性。若要允许多个值，可重复传入同一 `--allow-*` 参数。

| 标志                   | 任务属性           | 说明                                                                                              |
| ----------------------------- | ------------------ | ------------------------------------------------------------------------------------------------ |
| `--deny-all`                  | `deny_all`         | Turn on the read, write, network and environment restrictions                                    |
| `--deny-read`                 | `deny_read`        | Block reads, except the [implicit paths](#implicit-access)                                       |
| `--deny-write`                | `deny_write`       | Block writes, except to `/tmp` and `/dev`                                                        |
| `--deny-net`           | `deny_net`         | 禁止网络套接字和 io_uring；Unix 套接字仍可使用（见 `--deny-unix`） |
| `--deny-env`                  | `deny_env`         | Pass only the [essential variables](#environment-variables)                                      |
| `--allow-read=<path>`         | `allow_read`       | Allow reads under a path, and block other reads                                                  |
| `--allow-write=<path>`        | `allow_write`      | Allow reads and writes under a path, and block other writes                                      |
| `--deny-unix` | `deny_unix` | 阻止连接未获允许的 Unix 套接字（Linux 7.1 或更新版本） |
| `--allow-unix=<path>` | `allow_unix` | 允许连接指定套接字或目录下的所有套接字，并阻止连接其他套接字 |
| `--allow-env=<var>`           | `allow_env`        | Pass a variable or a `*` pattern, and block other variables                                      |
| `--allow-net=<host>`          | `allow_net`        | Does not work on any platform; see [access to particular hosts](#access-to-particular-hosts)     |
| `--allow-connect-port=<port>` | | 在 Linux 上通过 `mise exec` [按端口允许出站 TCP](#access-to-particular-tcp-ports-on-linux) |
|                               | `pass_through_env` | Experimental. Pass a variable without adding it to the task cache key; does not filter by itself |

## 对所有命令启用沙箱 {#default-restrictions}

`sandbox.*` 设置会将拒绝规则应用于每个 `mise exec` 和 `mise run` 命令：

```toml
[settings]
sandbox.deny_net = true
```

可用的设置包括 [`sandbox.deny_all`](/configuration/settings.html#sandbox.deny_all)、`sandbox.deny_read`、`sandbox.deny_write`、`sandbox.deny_net` 和 `sandbox.deny_env`，也可使用 `MISE_SANDBOX_DENY_NET` 等环境变量。将这些设置放在项目的 `mise.toml` 中，可应用于所有运行该项目任务的用户；也可以放在全局配置中。任务和标志仍可允许特定路径和环境变量，但无法允许特定主机。

## 任务沙箱 {#task-sandboxing}

Declare restrictions next to the command:

```mise-toml
[tasks.build]
run = "npm run build"
deny_net = true
allow_write = ["./dist"]

[tasks.lint]
run = "npm run lint"
deny_write = true

[tasks.test]
run = "npm test"
deny_net = true
allow_write = ["./coverage", "./node_modules/.cache"]
allow_env = ["NODE_*", "npm_*"]
```

在 Linux 上，首次运行前请先创建 `dist`、`coverage` 和 `node_modules/.cache`。允许 `NODE_*` 和 `npm_*` 也会传递这些名称下的所有凭据或运行时选项；若要收紧规则，请逐一列出确切名称。

设置、任务属性和标志会合并生效。任一处都可以启用限制，任务与标志中的允许列表也会合并，因此标志只是添加例外，不会替换任务列表。`mise run` 上的标志会应用于该命令运行的所有任务，包括依赖任务。

任务中的相对路径以任务工作目录为基准，标志中的相对路径则以运行 mise 的目录为基准。路径可以以 `~` 开头，任务路径还可以使用 <code v-pre>{{config_root}}</code> 等模板。空路径或渲染为空的模板不会允许任何路径，但仍会阻止其他读取或写入。各属性详见[任务配置参考](/tasks/task-configuration.html)。

对于使用构件缓存的任务，也可以让 mise 根据 `sources` 和 `outputs` 推导允许的路径，详见[在 Linux 上拒绝未声明的输入](/tasks/caching.html#cache-sandbox)。

项目通常包含你要放入沙箱的代码，而检出目录也可能将 `dist` 设置为指向 `/` 的符号链接。因此，如果允许路径经过当前目录、项目根目录或任务目录中的符号链接，且链接指向其所在目录之外，mise 会报错退出，而不会放行链接目标。错误示例如 `sandbox: ./dist leads out of <directory> through the symlink ...`。若仍要允许目标路径，请直接指定该路径。其他位置的符号链接（包括直接位于主目录中的链接，例如指向另一磁盘的 `~/.npm`）仍会像以前一样跟随。

## Implicit access

When filesystem restrictions are on, these paths stay available so that programs
can start.

### Always readable

- Linux: `/usr`, `/lib`, `/lib64`, `/bin`, `/sbin`, `/etc`, `/dev`, `/proc`,
  `/sys`, `/tmp`, `/nix`, `/snap`, `/home/linuxbrew`, and the file
  `/etc/resolv.conf` points to
- macOS: `/System`, `/Library`, `/usr`, `/bin`, `/sbin`, `/dev`, `/etc`,
  `/var/run`, `/tmp`, `/private/tmp`, `/private/etc`, `/private/var/run`,
  `/opt/homebrew`, `/nix`
- mise's data directory (`MISE_DATA_DIR`), so installed tools can run. On Linux
  this also covers `MISE_INSTALLS_DIR` when it is outside the data directory.

`--allow-read` 会在这些路径之外额外允许读取，不会替换它们。允许写入的路径也同时可读。

### Always writable

- `/tmp`, and `/private/tmp` on macOS
- `/dev`, for `/dev/null`, `/dev/tty` and similar files

命令仍可写入终端，但在 Linux 上无法向终端注入输入。当启用了文件、网络或进程限制时，可能使命令在退出后向 shell 键入命令的 `TIOCSTI` 和 `TIOCLINUX` ioctl 会以 `Operation not permitted` 失败。

### 环境变量 {#environment-variables}

启用环境变量过滤后，命令只能获得 `PATH`、`HOME`、`USER`、`SHELL`、`TERM`、`COLORTERM` 和 `LANG`，以及你明确允许的变量。除非另行允许，`[env]` 中设置的变量也会被移除。`PATH` 仍会包含 mise 添加的工具路径。任务还会保留 `pass_through_env` 中指定的变量，以及缓存 `env` 中的变量。Windows 上还会保留几个额外变量，详见 [Windows](#windows)。

过滤器决定命令收到的变量，但不会隐藏其他进程持有的变量。在 Linux 中，`mise run` 会阻止命令通过 mise 的 `/proc/<pid>/environ` 重新读取完整环境：运行受环境过滤限制的任务时，mise 会将自身标记为不可转储，这也能阻止该命令用 ptrace 附加到 mise。`mise exec` 会以该命令替换自身，因此不会留下持有这些变量的 mise 进程。两者都不涵盖启动 mise 的 Shell 或其他进程；在那里导出的变量仍可被同一用户运行的命令读取。这些限制对以 root 身份运行的命令不适用。如果不信任某个命令，还可以用 `--deny-write` 或 `--deny-all` 限制写入。在 Linux 上，受到读取或写入限制的命令会在 Landlock 域中运行，无法读取域外进程的环境。在 macOS 上，受到环境过滤或读写限制的命令无法读取沙箱外进程的环境，详情见 [macOS](#macos)。

## When the sandbox blocks something

被阻止的操作会在命令内部失败，具体输出由命令决定。它会收到常规错误，例如 `Permission denied` 或 `Operation not permitted`；DNS 查询被阻止时通常会显示 `Could not resolve host`。mise 不会报告这些错误。

mise 会在命令运行前报告影响沙箱的问题：Linux 上允许路径不存在时会发出警告；`--allow-net`、允许路径经过项目符号链接指向项目之外，以及 Landlock 不可用时都会报错。

## 访问特定主机 {#access-to-particular-hosts}

`--allow-net` 和任务属性 `allow_net` 无法将网络访问限制到特定主机：

- 在 Linux 和 macOS 上，mise 会在运行命令前报错退出：`per-host network filtering (--allow-net=<host>) is not supported on Linux`（或 `on macOS`）。Landlock 和 seccomp 无法指定主机，而 Seatbelt 的网络主机仅接受 `*` 或 `localhost`。
- 在 Windows 上，mise 会发出警告，然后不应用网络限制直接运行命令。

如果命令只能访问指定主机，请在 mise 之外使用防火墙。Linux 上，mise 也可以[按端口允许出站 TCP](#access-to-particular-tcp-ports-on-linux)。

## 在 Linux 上访问指定 TCP 端口 {#access-to-particular-tcp-ports-on-linux}

使用 `mise exec --allow-connect-port=<port> -- <command>` 将出站 TCP 连接限制在指定的目标端口。重复传入可允许多个端口。此功能需要 Landlock ABI 4（Linux 6.7 或更新版本），并且 x86_64 或 arm64 平台需要支持 seccomp。如果 mise 无法实施限制，命令不会启动。此参数与 `--deny-net`、`--deny-all` 和 `--allow-net` 冲突，包括由配置提供的禁止设置。

允许的端口对**任何 IPv4 或 IPv6 地址**均可访问，包括远程主机。可用外部防火墙或网络隔离将目标地址限制为本地代理。沙箱会禁止显式绑定 TCP 端口、创建 UDP 等其他 IP 套接字，以及使用 io_uring。Unix 套接字由 `--deny-unix` 和 `--allow-unix` 单独控制。如果命令只应使用该策略下自己创建的连接，请在启动时确保它没有继承网络套接字。

## 平台详情 {#platform-details}

### Linux

文件系统规则使用从 Linux 5.13 开始提供的 [Landlock](https://landlock.io/)。限制写入需要 Linux 6.2 或更高版本，因为更旧的内核无法阻止命令截断文件；在此类内核上，`--deny-write`、`--allow-write` 和 `--deny-all` 会直接失败，不会以较弱的沙箱运行。如果 Landlock 不可用或无法应用规则，命令也会失败。

`--deny-net` 使用 [seccomp-bpf](https://www.kernel.org/doc/html/latest/userspace-api/seccomp_filter.html) 过滤器，允许 Unix 和 netlink 套接字，阻止其他套接字族。它也会阻止能创建过滤器看不到的套接字的 io_uring，因此需要 io_uring 的程序无法在 `--deny-net` 下运行。它支持 x86_64 和 arm64，在其他架构上使用 `--deny-net` 会报错。

在 `--deny-net` 下，命令也在 Landlock 域中运行。如果命令有文件限制，两者使用同一个域。该域拒绝绑定或连接 TCP，包括命令接收到的套接字，也阻止命令附加到沙箱外进程或读取其内存，从而无法借用外部进程打开套接字。Landlock 域还拒绝 `mount`。Landlock 从 Linux 6.7 开始处理网络访问。内核较旧时，该域不会拒绝 TCP，使用 `--deny-net` 而无文件限制的命令也不会获得该域。

Linux 沙箱启用文件、网络或进程限制时会安装 seccomp 过滤器，同时拒绝注入终端输入，参见[始终可写](#always-writable)。过滤器会阻止进程发起其他架构的系统调用，所以在这些限制下无法运行 32 位 x86 程序。x86_64 和 arm64 之外的架构会在没有该过滤器的情况下实施文件限制。

命令启动时，每条允许路径都必须存在。Landlock 会将规则绑定到已打开的文件，因此路径不存在时，mise 会丢弃该规则并发出警告：`sandbox: <path> does not exist, so its rule was dropped`。若要让任务创建 `node_modules`，请改为允许其已存在的父目录：

```mise-toml
[tasks.install]
run = "npm install"
allow_write = [".", "~/.npm"] # node_modules does not exist yet
```

允许某个目录，即允许其下所有内容。

#### Unix 套接字 {#unix-sockets}

`--deny-net` 不限制 Unix 套接字，读写限制也无法阻止命令连接它不能写入的套接字，例如 SSH 代理、密码管理器或容器运行时的套接字。`--deny-unix` 使用 Landlock 限制这类连接，需要 Linux 7.1 或更新版本。内核较旧时，mise 会报错退出。

使用 `--deny-unix` 时，命令无法连接具有路径的套接字（如 `/run/user/1000/ssh-agent.sock`），除非 `--allow-unix` 指定该套接字或其上级目录。它也无法连接在沙箱外创建的抽象套接字，但命令启动的进程仍可连接彼此创建的抽象套接字。抽象套接字不能逐个放行。

The allowed socket must exist when the command starts, like any other allowed
path. A socket the command creates itself is not reachable unless its directory
is allowed, so allow that directory too. Programs that talk to a local daemon
through a socket, such as `nscd`, `systemd-resolved` or `syslog` in `/dev/log`, stop working
unless it is allowed. `--deny-all` does not turn on `--deny-unix`.

```mise-toml
[tasks."agent:omp"]
run = "omp"
allow_write = ["."]
deny_unix = true
allow_unix = ["/run/user/1000/allowed-service.sock"]
```

### macOS

mise 会将规则写入 Seatbelt 配置文件，并通过 `sandbox-exec` 运行命令。Seatbelt 规则使用路径模式，因此允许路径可以暂时不存在。

`$TMPDIR` 通常指向 `/var/folders` 下的目录，而该位置不在可写列表中。如果程序需要在那里写入临时文件，请使用 `--allow-write="$TMPDIR"` 允许访问。

限制读取时，沙箱中的程序仍可列出 `/` 下一级目录的名称，并查找通往各允许路径的目录；许多运行时需要这些权限来定位自身。但程序不能列出这些目录的内容，也不能读取其中的其他内容。

只要环境变量、读取或写入受到限制，命令就无法读取沙箱外进程的环境。进程 ID 和名称仍然可见，macOS 自带的部分程序仍会显示它们的参数，因此请勿通过参数传递密钥。命令仍可查询自己的进程。

受限命令只有在两者使用相同规则时才能启动另一个受限命令，因为 macOS 会拒绝规则不同的第二层沙箱。请为两者设置相同的读取、写入、网络和进程限制。如果不限制读取或写入，两者必须同时限制环境变量，或均不限制环境变量。允许的变量可以不同。例如，设置了 `deny_env = true` 的任务无法运行仅设置了 `deny_net = true` 的任务；如果两个任务都只设置了 `deny_net = true`，但其中仅一个还设置了 `deny_env` 或 `allow_env`，内层任务也不会启动。

### Windows

Windows 不提供文件系统、网络或进程沙箱。请求其中任一限制时，mise 会发出警告并在不应用该限制的情况下运行命令，因此带这些标志的命令成功运行并不能证明策略已生效。

环境变量过滤与其他平台相同。除常规变量外，`--deny-env` 还会保留 Windows 程序启动所需的变量：`SystemRoot`、`SystemDrive`、`windir`、`ComSpec`、`PATHEXT`、`TEMP`、`TMP`、`USERPROFILE` 和 `USERNAME`。变量名称匹配时不区分大小写。
