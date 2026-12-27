---
description: 使用 mise 和 pitchfork 为项目运行数据库、消息代理和开发服务器。
---

# Daemons <Badge type="warning" text="experimental" />

Daemon 是会在多条命令之间持续运行的进程，例如数据库、消息代理或开发服务器。在 `mise.toml` 中声明 daemon 后，mise 会安装所需工具并提供项目环境；[pitchfork](https://pitchfork.jdx.dev/) 则负责监管进程和检查其就绪状态。

守护进程属于项目。可以通过 `mise daemons start` 启动，任务也可以启动所需的进程，每个 worktree 都可以有独立实例。如果希望程序从登录时就开始在机器上运行，不受当前项目影响，请在 `[bootstrap.services]` 中声明[用户服务](/bootstrap/services.html#user-services)。

::: warning 实验性功能
Daemon 功能可能在任何版本中发生变化。请在 `[settings]` 下设置 `experimental = true` 启用。
:::

## 快速开始 {#quick-start}

在项目的 `mise.toml` 中声明守护进程。下面用[服务预设](/daemons/presets.html)配置 PostgreSQL 数据库：

```toml
[settings]
experimental = true

[daemons]
postgres = "18"
```

在项目目录中启动：

```sh
mise daemons start
```

如果缺少 PostgreSQL 或 pitchfork，mise 会先安装它们，随后启动数据库并等待就绪。`mise daemons` 会列出项目的守护进程及其状态。预设会将 `DATABASE_URL` 等连接变量提供给 `mise env`、`mise exec` 和任务，并在运行之间保留数据库数据。

要让任务按需启动数据库，请在任务中添加 `daemons`：

```toml
[tools]
node = "24"

[tasks.dev]
daemons = "postgres"
run = "npm run dev"
```

`mise run dev` 会在 PostgreSQL 尚未运行时启动它，等待就绪，再执行应用的 `dev` 脚本。

任务退出后 PostgreSQL 会继续运行，后续运行会复用它。不再需要时，运行 `mise daemons stop postgres` 停止；也可以[随 shell 自动启动和停止](#automatic-start-and-stop)。

## 要求 {#requirements}

- 在 `[settings]` 下设置 `experimental = true`，或设置 `MISE_EXPERIMENTAL=1`。
- pitchfork 2.25.0 或更高版本。如果 `[tools]` 指定了版本，`mise daemons start`、`restart`、`register`，以及对带 `daemons` 的任务执行的 `mise run`，都会在缺少此版本时安装它。否则会使用 `PATH` 上的 pitchfork，或 mise 已安装工具的 bin 目录中的 pitchfork，例如通过 `cargo install pitchfork-cli`（使用系统或 mise 管理的 Rust）或 Homebrew 安装的版本。只有未找到任何版本时才会安装最新发行版。
- 项目配置文件。`mise daemons` 命令必须在项目目录中运行。
- 关闭[安全模式](/security.html#safe-mode)。安全模式会忽略项目 daemon 声明，并阻止运行 `mise daemons` 命令。

随 shell [自动启动和停止](#automatic-start-and-stop)所需的其他条件见对应章节。

部分功能需要更新版本的 pitchfork：

| 功能                                                                                                          | pitchfork 最低版本 |
| -------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Daemon、服务预设及设置 `daemons` 的任务                                                                         | 2.25.0            |
| [稳定 URL](/daemons/worktrees.html#stable-urls-per-worktree)（`proxy`、`proxy_tls`）                           | 2.26.0            |
| [`proxy_idle_timeout`](/daemons/worktrees.html#stop-idle-daemons)                                                    | 2.27.0            |
| [以任务运行的 daemon](#daemons-that-run-a-task)                                                                  | 2.28.0            |
| 在 [Windows](/daemons/presets.html#windows) 上正常停止 PostgreSQL                                                | 2.29.0            |
| 在 [`run`](#use-env-and-vars-in-run) 中使用 <code v-pre>{{ env.NAME }}</code> 和 <code v-pre>{{ vars.NAME }}</code> | 2.30.0            |
| [项目引用](/daemons/sharing.html#environment-and-lifecycle)的 <code v-pre>{{ daemons.NAME.url }}</code> | 2.36.0 |

## 声明 daemon {#declare-a-daemon}

`[daemons]` 下的每个条目都会声明一个 daemon。根据要运行的服务选择对应写法：

| 声明                                         | 运行内容                                                                                       |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `postgres = "18"` under `[daemons]`        | The [service preset](/daemons/presets.html) named like the entry, at that version               |
| `preset = "postgres"` and `version = "18"` | A named instance of a preset, with optional overrides                                           |
| `run = "exec npm run dev"`                 | A shell command                                                                                 |
| `task = "dev:core"`                        | A [mise task](#daemons-that-run-a-task), with optional `args`                                   |
| `image = "postgres:18"` | 由 Docker、Podman 或 wslc 运行的[容器](/daemons/containers.html) |
| `project = "../services"`                  | A daemon declared in [another project](/daemons/sharing.html#use-a-daemon-from-another-project) |
| `provider = "local-postgres"`              | A database on a [shared server](/daemons/sharing.html#shared-server-providers)                  |

例如，声明一个开发服务器和第二个 PostgreSQL 实例：

```toml
[daemons.api]
run = "exec npm run dev"
ready_port = 3000

[daemons.analytics]
preset = "postgres"
version = "18"
port = 5433
```

`run` 命令会在项目工具环境中运行，因此请在 `[tools]` 中声明它所需的工具；预设会自行安装其工具。请用 `exec` 启动长时间运行的命令，使其能直接接收停止信号。

请设置在服务可以接受工作时通过的就绪检查，例如 `ready_port` 或 `ready_cmd`；上例会等待 3000 端口。任务和依赖此服务的守护进程会等待检查通过。自定义守护进程的检查默认无期限，可用 `ready_cmd = { run = "curl -fsS localhost:3000", timeout = "2m" }` 一类配置指定期限；[预设会设置自己的期限](/daemons/presets.html#declare-a-preset)。如需固定端口，请将 `port` 设为数字。要[为每个工作树分配自己的端口](/daemons/worktrees.html#automatic-ports)，请为自定义守护进程设置 `port = { auto = true, base = 3000 }`；单独使用 `port = "auto"` 仅适用于会提供基准端口的预设。

Daemon 名称可以包含 ASCII 字母、数字、`.`、`_` 和 `-`，但不能以 `-` 开头或结尾，也不能包含 `..` 或 `--`。

### 覆盖 daemon {#override-a-daemon}

在优先级更高的文件（例如 `mise.local.toml`）中声明 daemon 会替换整个定义，因此请重复写出所需的每个键。父目录配置中声明的 daemon 也会应用于子项目，并继续使用父项目的根目录和命名空间。

### 在 `run` 中使用 `[env]` 和 `[vars]` {#use-env-and-vars-in-run}

::: v-pre
`run` 命令可以读取 [`[env]`](/environments/) 中的 `{{ env.NAME }}` 和 [`[vars]`](/configuration/vars.html) 中的 `{{ vars.NAME }}`，并使用 mise [模板](/templates.html)过滤器（例如 `quote`）。pitchfork 自身的变量（例如 `{{ port }}` 和 `{{ url }}`）也可使用。这些值会在 daemon 启动时渲染，因此 `[env]` 的值不会写入生成的 pitchfork 文件。只有 `run` 会以此方式渲染。
:::

```toml
[env]
AUDIENCE = "world"

[vars]
greeting = "hello"

[daemons.hello]
run = "exec echo {{ vars.greeting | quote }} {{ env.AUDIENCE | quote }}"
```

## 守护进程模板 {#daemon-templates}

多个守护进程共用一些键时，可在 `[daemon_templates.<name>]` 下定义守护进程模板。每个守护进程用 `extends` 指定模板，只需覆盖不同的部分。模板本身不会作为守护进程启动任何程序：

```toml
[daemon_templates.registry]
port = { auto = true, base = 5432 }
proxy = false
env = { POSTGRES_PASSWORD = "dev" }
init = "{{ runtime }} image inspect {{ image }} >/dev/null 2>&1 || {{ runtime }} pull {{ image }}"
ready_cmd = "{{ runtime }} exec {{ container }} pg_isready -U postgres"

[daemons.db]
extends = "registry"
image = "registry.example.com/team/db:3"
data_mount = "/var/lib/postgresql"

[daemons.reporting]
extends = "registry"
image = "registry.example.com/team/reporting:7"
port = { auto = true, base = 5532 }
env = { POSTGRES_DB = "reporting" }
```

除 `extends`、`project`、`provider` 和 `resource` 外，模板接受的键与守护进程相同。守护进程中设置的键会替换模板中的同名键（包括 `init` 和 `runtime_args` 等列表），但 `env`、`ports` 和 `options` 按键合并。容器的 `init` 命令可以使用[容器变量](/daemons/containers.html#variables)。

守护进程可以继承本项目、父目录或全局配置中的模板。多个文件定义同名模板时，以优先级最高的文件为准。关于全局模板、路径解析和各仓库间的端口间隔，请参见[跨项目复用声明](/daemons/sharing.html#reuse-a-declaration-across-projects)。

## Daemon 配置键 {#daemon-keys}

| Key                    | Forms                           | Meaning                                                                                                                                                                                                                                          |
| ---------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `extends` | 自定义、任务、容器、预设 | 用于继承配置键的[守护进程模板](#daemon-templates)。 |
| `run`                  | custom, preset                  | Shell command for the long-running process. On a preset, it replaces the preset's command.                                                                                                                                                       |
| `task`, `args`         | task                            | A mise task to run as the process, and the arguments passed to it. See [Run a task as a daemon](#daemons-that-run-a-task).                                                                                                                       |
| `image` | 容器 | 使用 Docker、Podman 或 wslc 运行的容器镜像。参见[容器守护进程](/daemons/containers.html)，其中还介绍了 `command`、`container_port`、`ports`、`volumes`、`data_mount`、`runtime` 和 `runtime_args`。 |
| `preset`, `version`    | preset                          | A [service preset](/daemons/presets.html) and the version request for its tool.                                                                                                                                                                  |
| `tool`                 | preset                          | Installs the server from a different tool than the preset's default.                                                                                                                                                                             |
| `options`              | preset                          | [Preset options](/daemons/presets.html#preset-options), such as `options.database`.                                                                                                                                                              |
| `port` | 自定义、任务、容器、预设 | 固定端口、`"auto"` 或 `{ auto = true, base = 3000 }`。单独使用 `"auto"` 仅适用于预设，其他类型使用自动端口时需要 `base`。详见[端口](/daemons/worktrees.html#ports)。 |
| `ports`                | custom, task, preset, container | 覆盖预设的[命名端口](/daemons/worktrees.html#named-ports)、容器的[映射端口](/daemons/containers.html#several-ports)，或自定义 daemon 的[命名端口](/daemons/worktrees.html#named-ports-on-custom-daemons)。 |
| `init`                 | custom, task, container, preset | 进程启动前运行的[设置命令](#setup-before-the-process-starts)。 |
| `mise`                 | custom, task, container         | 设为 `false` 时，进程及其初始化命令不会使用项目工具环境。 |
| `data_dir`             | preset, container               | 预设数据的存放位置，详见[在检出目录中保留数据](/daemons/data.html#keep-data-in-the-checkout)。对于容器，此项是 `data_mount` 在主机上的路径。 |
| `proxy`                | custom, task, container, preset | 守护进程的主机名标签；设为 `false` 时不使用主机名。详见[按守护进程配置代理](/daemons/worktrees.html#per-daemon-proxy-settings)。 |
| `proxy_tls`            | custom, task, container, preset | `"terminate"` 或 `"passthrough"`：由代理还是守护进程处理 TLS。 |
| `proxy_idle_timeout`   | custom, task, container, preset | 代理启动的守护进程空闲多久后停止。详见[停止空闲守护进程](/daemons/worktrees.html#stop-idle-daemons)。 |
| `project`, `name`      | reference                       | Another project's directory, and the daemon's name there. See [Use a daemon from another project](/daemons/sharing.html#use-a-daemon-from-another-project).                                                                                      |
| `provider`, `resource` | provider                        | A shared server, and the database or account to use on it. See [Shared server providers](/daemons/sharing.html#shared-server-providers).                                                                                                         |

守护进程的 `depends` 可以指定父级配置声明的守护进程，例如在 monorepo 根目录中声明的守护进程：

```toml
# in a subproject, where the root declares [daemons.postgres]
[daemons.api]
run = "npm start"
depends = ["postgres"]
```

其他键（如 `ready_port`、`ready_cmd`、`depends`、`auto`、[`hooks`](#hooks) 或 `boot_start`）会传给 pitchfork。mise 会调整两类配置。对于指向 [`project` 引用](/daemons/sharing.html#use-a-daemon-from-another-project)或从父级配置继承的守护进程的 `depends` 条目，它会将其改写为对应守护进程的完整 ID。除非守护进程设置了 `mise = false`，否则 mise 会通过 `mise x` 执行 `ready_cmd` 和 `health_cmd`，使它们可以使用项目的工具和 `[env]`。两者也都可以写成参数数组，pitchfork 2.30.0 及更高版本会直接执行，无须 Shell。参见 pitchfork 的[配置参考](https://pitchfork.jdx.dev/reference/configuration)。`project` 引用只接受 `project` 和 `name`，`provider` 引用只接受 `provider` 和 `resource`。

## Start daemons before a task {#tasks-that-require-daemons}

如需完整测试环境示例，请参阅[为 npm 测试启动 PostgreSQL 和 Redis](/mise-cookbook/services.html#databases)。

Add `daemons` to a task to start its services before any task body runs:

```toml
[daemons]
postgres = "18"
redis = "8"

[tasks.test]
daemons = ["postgres", "redis"]
run = "npm test"
```

`mise run test` 会启动所需的守护进程，并等待 pitchfork 报告它们已就绪。已经运行的守护进程会被复用，除非你要求[停止它们](#stop-after-the-run)，否则任务退出后它们会继续运行。这样就无须通过前置任务启动和轮询后台进程。

只有 `daemons` 而没有 `run` 的任务只负责启动守护进程：

```toml
[tasks."db:start"]
daemons = ["postgres", "redis"]
```

单个 daemon 使用字符串，多个 daemon 使用列表；设置为 `true` 则启动任务所属项目声明的所有 daemon。任务也可以按本地名称或完整 ID 指定[其他项目中的 daemon](/daemons/sharing.html#use-a-daemon-from-another-project)；`true` 不包含这些 daemon。启动 daemon 会被视为依赖项，因此 `--skip-deps` 会跳过启动。

### 运行结束后停止守护进程 {#stop-after-the-run}

如果服务器只用于一次测试，就应随测试结束而停止。请将条目写成表并设置 `stop = "after"`：

```toml
[daemons]
postgres = "18"

[daemons.api]
run = "cargo run --bin api-server"
port = 50051

[tasks."test:api"]
daemons = [{ name = "api", stop = "after" }, "postgres"]
run = "cargo test --test api"
```

`mise run test:api` 会启动两者，并在运行结束时停止 `api`，无论运行成功、失败、达到 `--timeout` 限制，还是被 Ctrl-C 中断。`postgres` 会继续运行。

- 只会停止本次运行启动的守护进程。如果 `api` 已在运行，就会直接使用，不会重启，也会让它继续运行。
- 守护进程会等到包括 `depends_post` 任务在内的整次运行结束时才停止，不会在请求它的单个任务完成后立即停止。
- 如果同一次运行中的其他任务也需要该守护进程且未设置 `stop = "after"`，或者某个将继续运行的守护进程依赖它，它就会继续运行。
- 它通过 `depends` 依赖的守护进程会继续运行。若要一并停止某个依赖，请显式列出它并设置 `stop = "after"`。
- 如果在第一次运行期间启动第二个 `mise run`，后者会复用该守护进程，但第一次运行结束时仍会将它停止。
- 强制终止 mise（`SIGTERM` 或 `SIGKILL`）会让守护进程继续运行。

此功能需要 mise 2026.12.16 或更高版本。旧版本不接受表形式的条目。

只有运行开始前解析出的任务（即你指定的任务及其 `depends`）会启动对应 daemon。通过 `run = [{ task = "..." }]` 调用的任务不会启动 daemon。关于 monorepo 中的名称解析、`--dry-run` 和安全模式，请参阅 [`daemons` 任务选项](/tasks/dependency-order.html#daemons)；运行 `mise tasks info <task>` 可查看任务关联的 daemon。

## 将任务作为 daemon 运行 {#daemons-that-run-a-task}

如果长时间运行的命令已经定义为 mise 任务，请使用 `task`：

```toml
[tasks."dev:core"]
run = "cargo run --bin core --"

[daemons.core]
task = "dev:core"
args = ["--verbose"]
ready_port = 8080
```

使用 `mise daemons start core` 启动。`args` 用于向任务传递参数；此处 Cargo 会将 `--verbose` 转发给 `core` 程序。请在 `[daemons.core]` 中配置就绪检查，而不是写在任务上。

`task` 不能与 `run` 或 `preset` 组合，`args` 需要 `task`。注册守护进程时，任务必须已存在。在单体仓库中，任务名按守护进程所在项目的 `mise run` 写法指定：`dev:core` 或 `:dev:core` 表示当前项目的任务，`//other/project:dev:core` 表示其他项目的任务。

Daemon 会通过 `mise run` 运行任务，因此任务可以使用工具环境，并像从命令行运行时一样先执行其 `depends`。mise 不通过 shell 启动任务，因此所有平台都会将 `args` 原样传递给任务。如果 daemon 还设置了 [`init`](#setup-before-the-process-starts)，初始化命令和任务会共用一个 shell。

任务自身的 `daemons` 要求会被跳过，因为处理它会再次启动此 daemon。请通过 daemon 的 `depends` 启动任务所需服务，或单独启动这些服务。

A daemon's task runs without mise [secrets](/tasks/task-configuration.html#secrets).
If that task, or a task it depends on, lists `secrets` or uses
<code v-pre>{{ secrets.* }}</code>, the run fails with an error when the daemon
starts. Run such a task directly with `mise run` instead.

## 先运行初始化命令 {#setup-before-the-process-starts}

如果启动进程前必须完成初始化，请使用 `init`。它接受单条命令或命令列表，并适用于 `run`、`task` 和预设：

```toml
[daemons.api]
init = ["npm ci", "npm run migrate"]
run = "exec npm start"
ready_port = 3000
```

每条命令都必须成功，下一条才会运行。初始化命令与长时间运行的命令共用一个 shell，因此导出的变量或 `cd` 目录切换会影响后续命令。任务型 daemon 仍会应用任务自己的环境和工作目录。初始化命令会在项目工具环境中运行；设置 `mise = false` 会同时为初始化和进程关闭该环境。

每次启动和重启时都会运行 `init`，包括自动重启，因此每条命令都应可安全重复执行，例如 `npm ci` 或会跳过已应用迁移的迁移工具。

就绪检查会在初始化之后开始，因此等待此 daemon 的任务和其他 daemon 也会等待 `init` 完成。对于预设，即使覆盖了 `run`，预设自身的数据初始化仍会先于你的 `init` 命令运行。

## 守护进程就绪时运行命令 {#hooks}

pitchfork 的[生命周期钩子](https://pitchfork.jdx.dev/guides/lifecycle-hooks)适用于 mise 守护进程，mise 会原样传递 `hooks` 表。使用 `on_ready` 可执行需要守护进程端口的操作，例如将端口写入各个 [Git 工作树](/daemons/worktrees.html)中编辑器的数据源文件：

```toml
[daemons.postgres]
preset = "postgres"
version = "18"
port = "auto"
hooks = { on_ready = "mise run ide:datasource" }

[tasks."ide:datasource"]
shell = "sh -c"
run = ''': "${PGPORT:?}" && test -r .idea/dataSources.xml && perl -pi -e 's#(jdbc:postgresql://localhost:)\d+#$1$ENV{PGPORT}#g' .idea/dataSources.xml'''
```

此示例需要 Unix Shell 和 Perl。它会重写文件中所有已包含端口的 `localhost` PostgreSQL URL 的端口。未指定端口的 URL（例如 `jdbc:postgresql://localhost/mydb`）及其他数据源保持原样。如果 `PGPORT` 为空，任务会失败且不触碰文件。如果文件缺失或不可读，任务也会失败。请勿用于符号链接文件，因为 `perl -pi` 会将链接替换为普通文件。

任务可以读取守护进程导出的变量，本例中为 `PGPORT`。钩子命令本身还会获得 `PITCHFORK_PORT`，即守护进程的第一个端口。

`on_ready` 会在守护进程每次启动并通过就绪检查时运行，因此请确保命令可以安全地重复执行。守护进程已经运行时不会触发。钩子在后台运行，`mise daemons start` 和[需要该守护进程](#tasks-that-require-daemons)的任务不会等待它，钩子失败也不会导致启动失败。钩子的输出会被丢弃。

## 管理 daemon {#manage-running-daemons}

这些命令中的 daemon 名称可以是简写（`api`）或完整 ID（`shop/api`）。其他标志会传递给 pitchfork。

| 命令                                                        | 功能                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`mise daemons start [NAME…]`](/cli/daemons/start.html)     | 安装缺失工具、向 pitchfork 注册项目、启动 daemon 及其 `depends` 依赖项，并等待它们就绪。不指定名称时，如果项目声明了 [`default` 组](#groups)则启动该组，否则启动项目中的所有 daemon。 |
| [`mise daemons stop [NAME…]`](/cli/daemons/stop.html)       | 停止 daemon。不指定名称时，停止项目注册的所有 daemon。                                                                                                                                                                                                 |
| [`mise daemons restart [NAME…]`](/cli/daemons/restart.html) | 重启 daemon；选择范围与 `start` 相同。                                                                                                                                                                                                                  |
| [`mise daemons ls [--json]`](/cli/daemons/ls.html)          | 列出 daemon 及其状态，不注册任何内容，也不启动 supervisor。单独运行 `mise daemons` 的效果相同。                                                                                                                                                         |
| [`mise daemons status [NAME…]`](/cli/daemons/status.html)   | 显示 pitchfork 中每个 daemon 的状态。                                                                                                                                                                                                                  |
| [`mise daemons logs [NAME…]`](/cli/daemons/logs.html)       | 显示 daemon 输出。                                                                                                                                                                                                                                      |
| [`mise daemons urls [--json]`](/cli/daemons/urls.html)      | [列出主机名和端口](/daemons/worktrees.html#list-urls)。                                                                                                                                                                                                |
| [`mise daemons register`](/cli/daemons/register.html)       | 注册所有 daemon 但不启动，以便[按需启动](/daemons/worktrees.html#register-for-on-demand-startup)。                                                                                                                                                      |
| [`mise daemons prune`](/cli/daemons/prune.html)             | [删除已移除项目遗留的状态](/daemons/data.html#clean-up-deleted-projects)。                                                                                                                                                                              |
| [`mise daemons tui`](/cli/daemons/tui.html)                 | 打开 pitchfork 控制面板。                                                                                                                                                                                                                              |
| [`mise daemons providers`](/cli/daemons/providers.html)     | 管理[共享服务器](/daemons/sharing.html#shared-server-providers)。                                                                                                                                                                                      |

`logs` 和 `tui` 要求监督进程正在运行，否则会失败。请先启动一个守护进程。对守护进程声明的更改在下次启动或重启时生效。一个项目的守护进程一次只能在一个 [`MISE_ENV`](/configuration/environments.html) 配置环境下运行。切换配置环境前，请停止项目的守护进程并退出其 Shell 会话。

## 随 shell 自动启动和停止 {#automatic-start-and-stop}

要在 `cd` 进入项目时启动 daemon，并在最后一个 shell 离开时停止它，请设置 pitchfork 的 `auto` 键：

```toml
[daemons.postgres]
preset = "postgres"
version = "18"
auto = ["start", "stop"]
```

使用此功能需要：

- Bash、Zsh 或 Fish 中已启用 [shell 集成](/shell-setup.html)。
- 已安装 pitchfork，例如运行 `mise use -g pitchfork`。Shell hook 不会安装工具。
- 在全局配置中设置 `experimental = true`，例如运行 `mise settings experimental=true`。在关闭 `experimental` 的目录中，mise 不会再更新 daemon 会话。如果只在项目的 `mise.toml` 中设置此项，离开项目时不会结束 shell 会话，因此直到 shell 进入启用了该设置的目录或退出前，`auto = ["stop"]` 都不会触发。

`postgres = "18"` 简写形式无法设置 `auto`；请改用表格形式。Hook 会在后台启动 daemon，因此命令提示符不会等待它们。只要还有 shell 位于项目中，daemon 就会继续运行。离开项目进入其他目录时，该 shell 会释放自己的会话，即使新目录没有 daemon 也是如此。此方式只会启动当前项目自己的 daemon；请使用 `mise daemons start` 启动[其他项目中的 daemon](/daemons/sharing.html#use-a-daemon-from-another-project)。

如果启动失败，hook 会输出错误，并在下次目录或配置发生变化时重试。若要立即重试，请使用当前 shell 的 PID 运行 hook：

```sh
eval "$(mise hook-env --force --shell-pid $$ -s zsh)"   # use -s bash in Bash
mise hook-env --force --shell-pid $fish_pid -s fish | source   # Fish
```

与 `mise daemons start` 一样，强制运行钩子也会重新挂接已通过 pitchfork 分离的生成配置。安全模式下或停用钩子时，守护进程不会启动。如果 mise 打印 `[daemons] auto lifecycle requires updated shell activation`，请重启 shell。

拥有自身 `auto` 设置的 pitchfork daemon 也会共用这些 shell 会话。详见 pitchfork 的 [shell hook 指南](https://pitchfork.jdx.dev/guides/shell-hook)。

## 对 daemon 分组 {#groups}

在 `[daemon_groups]` 中为一组 daemon 命名，然后在所有接受 daemon 名称的位置使用组名。不带名称运行 `mise daemons start` 或 `restart` 时，会启动名为 `default` 的组。

```toml
[daemon_groups]
default = ["postgres", "api"]
full = ["default", "worker", "search"]
```

```sh
mise daemons start           # postgres and api
mise daemons start full      # all four
mise daemons start --all     # every daemon in this project
mise daemons stop            # every daemon this project has registered
mise daemons stop --group full
```

成员必须是在同一项目中声明的 daemon 或组；嵌套组会在原位置展开。mise 加载配置时会检查成员，因此组不会选择项目外的 daemon，包括父项目或子项目中同名的 daemon。每个组至少需要一个成员，且不能与同一项目中的 daemon 同名。也可以使用与 pitchfork 语法一致的表格形式：

```toml
[daemon_groups.full]
daemons = ["default", "worker", "search"]
```

`--group NAME` selects only a `[daemon_groups]` group, never a daemon of that
name, and rejects a group defined only in pitchfork's own config, because such
a group can include daemons outside the project. Use pitchfork directly for
those. `--all` on `start`, `stop`, or `restart` covers every daemon in this
project, including those a `default` group leaves out. Unlike pitchfork's own
`--all`, it never reaches other projects' daemons, and it cannot be combined
with names or `--group`.

从配置中删除组不会停止该组启动的 daemon。`mise daemons ls` 仍会列出它们；不带名称运行 `mise daemons stop` 则会将其停止。

### 嵌套项目中的组 {#groups-in-nested-projects}

在嵌套项目中，每个项目会自行解析名称：若存在同名组则使用该组，否则使用同名 daemon。每个项目也会单独应用自己的 `default` 组，因此一个项目中的 `default` 组不会限制其他项目启动的内容。

如果子项目[重新定义](#override-a-daemon)了父级组中列出的 daemon，该组会启动子项目中的定义，因此仍只会运行一个进程。例如，父项目声明 `default = ["postgres", "api"]`，子项目重新定义 `postgres` 时，从子项目启动会运行子项目的 `postgres` 和父项目的 `api`。

### pitchfork 中的组 {#groups-in-pitchfork}

mise 会将组及其完整 daemon ID 写入生成的 pitchfork 配置，因此 `pitchfork start --group full` 也能正常工作。pitchfork 组名在整个配置中全局有效，因此直接运行 pitchfork 时，请为不同项目使用不同的组名。

## Windows

在 Windows 上，pitchfork 使用 `cmd /C` 运行 `run` 和 `init` 命令。请按 cmd 语法编写：省略 cmd 不支持的 `exec`，并注意 `quote` 过滤器会按 cmd 而非 POSIX shell 的规则处理引号。没有 `init` 的[任务型 daemon](#daemons-that-run-a-task)无需 shell，因此其 `args` 无需改动；使用 `init` 时，请将初始化步骤写成 cmd 命令。

[服务预设](/daemons/presets.html#windows)在 Windows 上有各自的限制，[容器守护进程](/daemons/containers.html#windows)通过 `mise daemons __container` 运行，[共享服务器提供程序](/daemons/sharing.html#shared-server-providers)不支持 Windows。通过 Shell 启停需要 Bash、Zsh 或 Fish。

## 后续步骤 {#next-steps}

- [搭建开发环境](/daemons/development-stack.html)：运行多项服务，为每个 worktree 分配 URL，并配置登录时启动的 supervisor。
- [服务预设](/daemons/presets.html)：PostgreSQL、Redis、CockroachDB、NATS 和 SpiceDB 及其选项。
- [容器守护进程](/daemons/containers.html)：使用 Docker、Podman 或 wslc，让容器镜像与项目守护进程一起运行。
- [端口、URL 与 worktree](/daemons/worktrees.html)：在多个 Git worktree 中同时运行相同的 daemon。
- [在项目间共享 daemon](/daemons/sharing.html)：启动其他仓库的 daemon，或共用一台数据库服务器。
- [数据与清理](/daemons/data.html)：查找、重置和清理 daemon 数据。
