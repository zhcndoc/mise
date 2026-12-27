---
description: 在多个 Git worktree 中同时运行相同的守护进程，并为每个 worktree 分配独立 ID、端口和稳定的 HTTPS 主机名。
socialDescription: 为每个 Git worktree 分配独立的守护进程 ID、端口和 HTTPS 主机名。
---

# Ports, URLs, and worktrees <Badge type="warning" text="experimental" />

在同一项目的多个 Git worktree 中同时运行相同的 daemon。每个检出目录都有独立的 daemon ID、端口和数据；pitchfork 代理还会为每个 HTTP daemon 分配固定主机名，即使端口发生变化也不会改变。

::: warning 实验性功能
Daemon 功能仍处于实验阶段。请在 `[settings]` 下设置 `experimental = true` 启用；详见[要求](/daemons.html#requirements)。
:::

| 主题 | 涵盖内容 |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [命名空间](#namespaces) | 可预测的守护进程 ID、父级继承和各工作树的后缀 |
| [跨工作树共享一个守护进程](#share-one-daemon-across-worktrees) | 使用 `main_checkout = true` 在主检出目录中运行一个资源开销较大的服务实例 |
| [端口](#ports) | 各工作树的固定、具名和自动分配端口，导出的变量以及端口冲突 |
| [每个工作树的稳定 URL](#stable-urls-per-worktree) | pitchfork HTTPS 代理主机名、标签、按需启动和空闲超时 |

With `namespace = "shop"` and `port = { auto = true, base = 3000 }`, an `api`
daemon looks like this in the primary checkout and in a linked worktree:

|                | 主检出目录 `~/src/shop`         | 链接的 worktree `~/src/shop-pr-42`       |
| -------------- | ----------------------------- | --------------------------------------- |
| Daemon ID      | `shop/api`                    | `shop-<hash>/api`                       |
| 端口           | `3000`                        | 根据路径分配 `3001` 至 `3511` 之一      |
| URL            | `https://api.shop.localhost`  | `https://api.shop-pr-42.shop.localhost` |
| 状态与数据     | 独立目录                      | 独立目录                                |

[同时运行 Web 应用和 API](/tasks/web-api.html#ports)，了解同一项目的两个服务器如何使用各自的端口范围。

## 命名空间 {#namespaces}

Daemon 的完整 ID 格式为 `<namespace>/<name>`。如果项目未设置命名空间，也没有自己的 pitchfork 配置文件，mise 会根据项目目录名称和路径哈希生成命名空间，以区分不同检出目录（具体优先顺序见下文）。设置 `namespace` 可为 daemon 指定可预测的 ID，供其他项目在 `depends` 中引用：

```toml
[daemons_settings]
namespace = "services"

[daemons.db]
preset = "postgres"
version = "18"
```

在主检出目录中，数据库 ID 为 `services/db`。数据库向 pitchfork 注册后，其他项目中的 daemon 可以设置 `depends = ["services/db"]`。如果还需要 mise 加载并注册另一个项目的配置，请使用 [`project` 引用](/daemons/sharing.html#use-a-daemon-from-another-project)。

命名空间遵循与 daemon 名称相同的规则：只能使用 ASCII 字母、数字、`.`、`_` 和 `-`；不能为空或仅为 `.`，不能以 `-` 开头或结尾，也不能包含 `..` 或 `--`。

mise 按以下优先顺序选择命名空间：

1. `[daemons_settings]` 中的 `namespace`；在链接的 worktree 中会添加[后缀](#namespaces-in-git-worktrees)，除非设置 `namespace_per_worktree = false`。
2. 项目自己的 pitchfork 配置中的 `namespace`，按以下顺序检查：`pitchfork.local.toml`、`pitchfork.toml`、`.config/pitchfork.local.toml`，然后是 `.config/pitchfork.toml`。
3. 如果上述某个文件存在但没有 `namespace`，则使用项目目录名称。
4. 其他情况下使用 `<directory>-<hash>`。

更改项目命名空间前，请先停止该项目的 daemon。下次启动时会采用新命名空间，并从 mise 状态中移除旧 ID。

### 命名空间继承 {#namespace-inheritance}

`[daemons_settings]` 会在配置文件之间逐键合并，因此如果只在 `mise.local.toml` 中设置 `namespace_per_worktree`，就会保留 `mise.toml` 中的 `namespace`。全局配置和系统配置不能设置 `[daemons_settings]`，mise 遇到时会发出警告并忽略它。

子项目从父级配置继承命名空间时：

- 请为各项目的守护进程指定不同的名称（或为每个项目设置独立的 `namespace`）。mise 会拒绝已加载项目中的重复 ID，但无法检测与该层级及其引用之外的无关项目之间的冲突。
- mise 会向 pitchfork 注册父目录（如果父级配置位于 Git 仓库的上级目录，则各项目注册自己的目录）。这样，所有继承该配置的项目就会共享同一个代理项目名称（例如 `http://api.shop.localhost`），而各守护进程仍在各自的项目目录中运行。
- 进入一个项目时，只会启动该项目自己的 `auto = ["start"]` 守护进程，不会启动同一命名空间内其他项目的守护进程。这些进程由 mise 启动，因此请在 Shell 中激活 mise，不能只依赖 pitchfork 的 Shell 钩子。
- pitchfork 2.39.0 及更早版本无法将已注册的命名空间移到其他目录。已有注册仍可在原位置使用，而 mise 会警告，在启动同一命名空间内的其他项目前需要升级 pitchfork。升级后，请停止该项目中正在运行的守护进程，然后重新启动以迁移注册信息。

### Git worktree 中的命名空间 {#namespaces-in-git-worktrees}

链接的 Git worktree 会为 `[daemons_settings]` 中的命名空间添加后缀；从 pitchfork 文件读取的命名空间则在所有 worktree 中保持不变。设置 `namespace = "services"` 时，主检出目录使用 `services`，链接的 worktree 使用 `services-<hash>`，其中 `<hash>` 是该 worktree 中项目根路径的十六进制哈希（最多 16 个字符）。每个检出目录都有独立的 daemon ID 和状态。

对 `services/db` 的直接依赖始终指向这个确切 ID，不会跟随当前 worktree 的后缀。如果依赖应在特定检出目录内解析，请使用本地 daemon 名称或 `project` 引用。

若要让多个 worktree 共用一个命名空间，请关闭后缀：

```toml
[daemons_settings]
namespace = "services"
namespace_per_worktree = false
```

仅在确实需要共享守护进程 ID 时才这样做。此时，从多个工作树同时启动相同的守护进程会引发冲突。如果想让所有工作树共用一个守护进程，请改用 [`main_checkout`](#share-one-daemon-across-worktrees)。

## 跨工作树共享一个守护进程 {#share-one-daemon-across-worktrees}

某些守护进程的开销太大，不适合为每个工作树各运行一个实例，例如恢复了大型数据集的数据库。设置 `main_checkout = true`，即可在主检出目录中为整个仓库运行一个实例：

```toml
[daemons.postgres]
preset = "postgres"
version = "18"
port = "auto"
main_checkout = true

[daemons.api]
run = "exec npm run dev -- --port $API_PORT"
port = { auto = true, base = 3000 }
depends = ["postgres"]
```

在主检出目录中，`postgres` 按声明运行。链接工作树使用主检出目录的同一个守护进程，共用 ID、进程、端口和数据目录。`api` 仍会在每个工作树中分别运行。

- `mise daemons start`、`stop`、`restart`、`status` 和 `logs` 操作的都是主检出目录中的守护进程，因此在任一工作树中执行 `mise daemons stop` 会让所有工作树都失去该服务。`depends`、任务的 `daemons` 和 [`[daemon_groups]`](/daemons.html#groups) 仍可照常使用它的名称。
- 工作树会获得与主检出目录相同的变量（例如 `PGPORT` 和 `DATABASE_URL`），以及预设指定的工具。
- 实际运行使用主检出目录中的声明，包括其 `mise.local.toml` 中的所有覆盖项。主检出目录必须声明同名守护进程，且其配置必须[受信任](/cli/trust.html)。
- 在 `git worktree remove` 之后执行 `mise daemons prune` 会让该守护进程继续运行。
- 裸仓库的工作树没有主检出目录，因此 mise 会发出警告，并单独为该工作树运行守护进程。

为了在共享服务器上分隔各工作树的数据，请在自己的配置中按检出目录命名，例如用作数据库名或键前缀。[`postgres`、`cockroachdb` 和 `nats` 提供程序](/daemons/sharing.html#shared-server-providers)会自动完成此操作。

使用 [`auto`](/daemons.html#automatic-start-and-stop) 时，链接工作树中的 Shell 也会启动守护进程。如果主检出目录中自动启动的所有守护进程都按这种方式共享，工作树的 Shell 就会被视为主检出目录的 Shell，停止时也一样。否则，它只会启动共享的守护进程，以便主检出目录中的其他守护进程保持停止状态。`auto = ["stop"]` 也不会计入该 Shell，因此最后一个 Shell 离开主检出目录时，守护进程可能会停止。从主检出目录进入工作树的 Shell 是个例外。它会一直计入，直到进入不共享任何这些守护进程的位置，以免切换到工作树时停止该工作树需要的服务。

### 位于主检出目录内的工作树 {#worktrees-inside-the-main-checkout}

位于主检出目录内部的工作树（例如 `.claude/worktrees/fix`）也会读取主检出目录的 `mise.toml`，因为它是[父目录的配置](/configuration.html)。工作树会继承其中的工具、环境变量和任务，但不继承守护进程。主检出目录的守护进程保存着自己的数据，如果继承，未声明相应守护进程的分支就会对这些数据执行测试或迁移。

工作树可使用自身配置声明的守护进程，以及主检出目录中设置了 `main_checkout = true` 的守护进程。主检出目录上级配置中的守护进程和 [`project`](/daemons/sharing.html) 引用仍会照常继承。多个配置声明相同的守护进程时，以最近的声明为准，因此主检出目录中 `mise.local.toml` 的覆盖项也需要设置 `main_checkout = true`。来自主检出目录的[分组](/daemons.html#groups)仅保留该工作树可以访问的成员，如果 `default` 组不再有任何成员，就不会启动任何进程。

继承的任务在主检出目录中运行，因此会使用主检出目录的守护进程并获取其变量。在工作树中运行的任务（例如设置了 `dir = "{{cwd}}"`）只能要求使用该工作树的守护进程。

## 端口 {#ports}

### 固定端口 {#fixed-ports}

若要让所有检出目录使用相同端口，请将 `port` 设为整数。mise 不会搜索空闲端口或自动更换端口，因此 daemon 启动时配置的端口必须全部可用。自定义 daemon 也接受 pitchfork 的结构化 `port` 表格，mise 会原样传递；预设则只接受整数或[自动端口](#automatic-ports)。

### 命名端口 {#named-ports}

有多个监听端口的预设会使用命名端口，具体见[预设表格](/daemons/presets.html)。可以使用 `ports.<name>` 覆盖其中一个端口，也可以同时覆盖主端口：

```toml
[daemons.crdb]
preset = "cockroachdb"
version = "26"
port = 26258
ports.http_port = 8081
```

A daemon's primary port and named ports must all differ. With `port = "auto"`,
the named ports move with the primary port, so each checkout keeps a complete
set. 设为整数的命名端口会按原样使用。

若要为命名端口指定独立范围，可像主端口一样按工作树分配，并设置自己的 `base`：

```toml
[daemons.cockroach]
preset = "cockroachdb"
version = "26"
port = { auto = true, base = 26258 }
ports.http_port = { auto = true, base = 27000 }
```

主检出目录会使用 `27000`；每个关联工作树会像主端口一样加上相同的槽位，因此无论主端口的 `base` 如何设置，每个检出目录都会获得独立的 HTTP 端口。省略 `base` 时会从预设为该端口设置的默认值开始（本例为 `8080`）。即使主端口是固定整数，也可以使用此方式；此时槽位取自项目根目录。与[自动端口](#automatic-ports)一样，`stride` 用于拉开槽位间距，默认值为 `1`。未设置 `auto` 的命名端口仍为整数或预设默认值，因此不会影响现有配置。

When mise loads the config it rejects an allocated named port that resolves to
a port another daemon in the same project uses, or that runs past 65535 in a
worktree. That check covers one project in one checkout. Ranges that overlap can still
collide across checkouts: slots run up to 511 times the `stride`, so one
daemon's `27000` in a worktree can equal another daemon's `27000 + n` in a
different checkout. Give each daemon, and each named port, a `base` at least 512
ports (more with a larger `stride`) away from the others.

mise warns when a worktree's slot moves one of a custom daemon's ports onto the
number the primary checkout uses for another of its ports, for example `app`
at `5173` and `db` at `5432` in a worktree on slot 259, because both cannot run
at once. When you start a daemon, mise also checks its named ports against the
daemons other checkouts are running, as it does for `port`; the error names the
daemon, the port and the checkout holding it.

mise 会将每个命名端口导出为 `<NAME>_<PORT_NAME>`，daemon 名称按[端口变量](#port-variables)中的规则转换：使用 `cockroachdb` 预设的 `crdb` daemon 会导出 `CRDB_HTTP_PORT`，名为 `authz` 的 `spicedb` daemon 则会导出 `AUTHZ_HTTP_PORT` 和 `AUTHZ_METRICS_PORT`。这些变量的值就是 daemon 使用的端口，因此请直接读取，而不要自行增加偏移量：

```toml
[daemons.crdb]
preset = "cockroachdb"
version = "26"
port = "auto"

[env]
COCKROACH_CONSOLE = "http://127.0.0.1:{{ env.CRDB_HTTP_PORT }}"
```

### 自定义 daemon 的命名端口 {#named-ports-on-custom-daemons}

`run` 或 `task` daemon 可以声明自己的多个端口，例如会发布多个端口的 Docker Compose 服务栈。每个端口都需要名称；自动分配端口还必须设置 `base`，因为自定义 daemon 没有可供采用的预设默认端口：

```toml
[daemons.stack]
run = "docker compose up"
ports.app = { auto = true, base = 8080 }
ports.db = { auto = true, base = 5432 }
```

主检出目录使用 `8080` 和 `5432`；每个关联 worktree 都会为两个端口加上相同的槽位偏移。mise 会在 daemon 启动前将它们导出为 `STACK_APP_PORT` 和 `STACK_DB_PORT`，因此 `mise env` 和 `mise exec` 都能读取；你也可以将它们映射为服务栈使用的变量名：

```toml
[env]
APP_PORT = "{{ env.STACK_APP_PORT }}"
DB_PORT = "{{ env.STACK_DB_PORT }}"
```

命名端口与预设中的端口采用相同的冲突检测。

### 自动端口 {#automatic-ports}

如果项目能在两个检出副本中运行，请[为每个工作树分配端口](/mise-cookbook/services.html#ports)。

设置 `port = "auto"`，即可在主检出目录和链接的 worktree 中运行同一守护进程，无需手动分配端口：

```toml
[daemons.postgres]
preset = "postgres"
version = "18"
port = "auto"
```

主检出目录使用预设默认端口 `5432`。在链接的 worktree 中，mise 会根据项目根路径计算并加上偏移量。`PGPORT` 和 `DATABASE_URL` 等连接变量会采用解析后的端口，应用配置因此可直接用于各检出目录。

mise 加载配置时就会解析自动端口，因此守护进程启动前，`mise env` 和 `mise exec` 已会显示这些端口。mise 不会查找空闲端口，也不会在端口被占用时更换端口，详见[端口冲突](#port-conflicts)。

自定义守护进程没有默认端口，因此请使用表形式并指定 `base`：

```toml
[daemons.api]
run = "exec npm run dev -- --port $API_PORT"
port = { auto = true, base = 3000 }
```

mise 会将解析后的端口导出为 `API_PORT`，详见[端口变量](#port-variables)。此示例假设应用的 `dev` 脚本接受 `--port` 参数。主检出目录使用 `3000`，链接的 worktree 使用 `3001` 至 `3511` 范围内的端口。固定的 `ready_port` 不会随自动端口变化，可以省略它，或使用读取解析后端口的就绪检查。

| 选项 | 含义 | 默认值 |
| -------- | ----------------------------------------- | ------------------------------------------------------ |
| `auto` | 启用自动端口，必须为 `true`。 | 表形式中必填 |
| `base` | 主检出目录使用的端口 | 使用预设默认端口，自定义守护进程必填 |
| `stride` | worktree 槽位之间的间隔 | `1` |

共有 511 个 worktree 槽位。使用默认间隔时，链接的 worktree 中 PostgreSQL 使用 `5433` 到 `5943`，Redis 使用 `6380` 到 `6890`。如果服务会绑定一段连续端口，请将 `stride` 设置为该范围的大小，例如 `port = { auto = true, base = 3000, stride = 10 }`。不同槽位会间隔 10 个端口，两个项目仍可能分配到同一槽位。若解析后的端口会超过 `65535`，则加载配置失败。

如果服务器并非由 mise 作为守护进程运行，可用 [`worktree_slot` 模板过滤器](/templates.html#worktree-slot)获取目录的槽位，即在 `[env]` 中使用 <span v-pre>`{{ config_root | worktree_slot }}`</span>。对于守护进程，请使用它导出的端口变量。

### 端口变量 {#port-variables}

带有整数或自动 `port` 的自定义守护进程会导出 `<NAME>_PORT`。mise 会将守护进程名转为大写，并将标点替换为下划线。`[daemons.api]` 导出 `API_PORT`，`[daemons.web-ui]` 导出 `WEB_UI_PORT`。预设使用解析后的端口导出自己的连接变量，例如 `PGPORT` 和 `REDIS_URL`。可通过 `mise env`、`mise exec` 及守护进程自身的环境读取这些变量。显式设置的 `[env]` 值优先。

If a daemon name starts with a digit, or two names fold to the same variable
(`web-ui` and `web_ui`), mise warns and exports no `<NAME>_PORT` or
`<NAME>_URL` for them. The daemons still run, and pitchfork still sets `$PORT`
in the process. A preset's own variables win over a derived one, so a custom
daemon whose `<NAME>_PORT` matches a preset's named-port variable gives way to
the preset.

### 项目布局与端口稳定性 {#project-layout-and-port-stability}

即使 `mise.toml` 位于 `packages/api` 之类的子目录中，mise 也会找到所属的检出目录。链接的 worktree 中的每个项目根目录都会获得自己的槽位。子模块沿用其所属检出目录的设置：在链接的 worktree 中使用偏移端口，在主检出目录中使用基准端口。

独立克隆（包括使用 `git clone --separate-git-dir` 的克隆）以及 Git 仓库之外的项目都会使用基准端口。裸仓库的所有 worktree 都会使用偏移端口，因为它没有主检出目录。若要为某个检出目录指定固定端口，请在已加入 gitignore 的 `mise.local.toml` 中使用整数 `port`[重新声明 daemon](/daemons.html#override-a-daemon)。

Daemon 注册后，即使升级 mise 也会保留其自动端口。更改 `base` 或 `stride` 会分配新端口；之后请重启 daemon。`mise daemons ls --json` 会显示每个 daemon 的 `port`；自动端口的 `port_auto` 值为 `true`。

### 端口冲突 {#port-conflicts}

同一项目中的两个 daemon 不能共用一个端口。mise 加载配置时会报告冲突，而不是等第二个 daemon 绑定失败。一个预设的两个实例通常会触发此问题，因为它们使用相同的基准端口。请为第二个实例单独设置 `port`；若两者都使用 `port = "auto"`，则为其指定不同的 `base`：

```toml
[daemons]
postgres = "18"

[daemons.analytics]
preset = "postgres"
version = "18"
port = { auto = true, base = 5500 }
```

自动端口根据路径计算，因此不同项目可能会获得相同端口。如果另一个 mise 项目已有 daemon 正在使用该端口，启动会失败，并报告 daemon 名称及其项目根目录。请更改其中一个项目的 `base`，或停止另一个 daemon，然后重试。

已停止的 daemon 不会占用端口。检查只针对正在启动的 daemon，因此本项目 PostgreSQL 端口冲突不会阻止 `mise daemons start redis`。固定端口和自动端口都会执行此检查。

此检查不会预留端口，也无法查看所有监听进程。未受管理的进程、无法连接的 supervisor，或两个项目同时启动，仍可能造成普通的端口绑定失败。mise 会保留选定的端口，而不会尝试其他端口，因此已打开的 shell 会继续使用相同连接设置。

如果端口已被占用，pitchfork 会启动失败。对于自动端口，mise 会发出警告，指出 daemon、端口及该端口是基准端口还是 worktree 偏移端口。若要在此检出目录中使用其他端口，请在已加入 gitignore 的 `mise.local.toml` 中重新声明该 daemon，指定固定 `port` 或不同的 `base`，并重复其余所需键：

```toml
# mise.local.toml
[daemons.api]
run = "exec npm run dev -- --port $API_PORT"
port = 3100
```

### 无法按工作树拆分的资源 {#resources-worktrees-cannot-split}

一些资源在机器上只有一份，例如测试未隔离的数据库、测试套件写死的端口、模拟器或设备。给使用这类资源的任务设定 [`lock`](/tasks/resource-locks.html#lock)，以便不同工作树中的任务依次运行，避免互相冲突。

## Stable URLs per worktree

不同的端口意味着每项服务都必须知道其他服务的位置。对于 HTTP 服务，pitchfork 反向代理可以省去此步骤：它会将固定主机名路由到 daemon 绑定的端口，而 mise 加载配置时也会生成相同的主机名。必须在 pitchfork 中启用代理；请参阅开发环境指南中的[开始之前](/daemons/development-stack.html#before-you-start)。

如果 daemon 设置了 `port` 且没有设置 `proxy = false`，它就会获得主机名：

```text
<daemon>.<project>.<tld>              主检出目录
<daemon>.<worktree>.<project>.<tld>   链接的 Git worktree
```

守护进程部分取自进程名称。项目部分优先采用已设置的 [`[daemons_settings] label`](#share-a-label-between-projects) 或 `namespace`，否则使用主检出目录的名称（参见[选择主机名标签](#choose-hostname-labels)）。链接工作树还会加入自己独有的一段。假设项目设置了 `namespace = "shop"`，检出到 `~/src/shop`，则其 `api` 守护进程的地址为 `https://api.shop.localhost`，位于 `~/src/shop-pr-42` 的链接工作树中相应的地址为 `https://api.shop-pr-42.shop.localhost`。两者可以同时运行，端口变化也不会改变 URL。

mise 会按与 `<NAME>_PORT` 相同的命名规则导出 `<NAME>_URL`，因此其他服务无需知道端口即可使用该 URL：

```toml
[daemons.api]
run = "exec npm run dev -- --port $API_PORT"
port = { auto = true, base = 3000 }

[env]
APP_BASE_URL = "{{ env.API_URL }}"
```

如果所有 HTTP 服务都通过这种方式访问彼此，同一项目的多个 worktree 就能同时运行，无需维护端口表。数据库仍使用 `port = "auto"`：代理处理的是 HTTP，而数据库客户端不使用 HTTP，因此所有预设都不会使用代理，并继续导出自身的连接变量，例如 `PGPORT`、`DATABASE_URL` 和 `REDIS_URL`。

未设置 `port` 或设置了 `proxy = false` 的守护进程不会获得主机名或这类 `<NAME>_URL`。`mise daemons urls` 仍会列出该进程和已有的端口，URL 列留空。也可以为守护进程声明实际响应的 URL，详见[声明 URL](#declare-a-url)。

### 在项目间共享标签 {#share-a-label-between-projects}

分布在多个仓库中的系统可以使用同一个名称提供各个守护进程，例如 `api.billing.localhost` 和 `web.billing.localhost`。在各项目中设置相同的 `label`：

```toml
# billing-api/mise.toml; billing-web sets namespace = "billing-web"
[daemons_settings]
namespace = "billing-api" # daemon IDs: billing-api/api
label = "billing"         # hostname: api.billing.localhost
```

`label` 只替换主机名和 `<NAME>_URL` 中的项目部分。守护进程 ID 仍使用命名空间，因此请为各项目指定不同的命名空间，或不设置 `namespace`。此功能需要 pitchfork 2.41.0 或更高版本。

mise 通过 `pitchfork config add --label billing --shared` 注册项目。标签下的所有项目都必须共享该标签，因此请在每个项目中设置 `label`，不要手动注册单个项目。添加或更改项目的标签后，请启动一次该项目的守护进程以完成注册。

The projects share one set of hostnames. If two daemons take the same daemon
component, from their names or their `proxy` keys, pitchfork routes neither.
mise reads one project at a time, so it still prints the URL; `pitchfork proxy
status` lists the conflict. Set a different `proxy` label on one of them. If any
project sets [`primary_label`](#choose-hostname-labels), set the same one in all
of them, or the URLs mise prints for some of them do not route.

从父级配置继承同一命名空间的项目共用一个标签，请在该 `namespace` 旁设置 `label`。

### 单个 daemon 的代理设置 {#per-daemon-proxy-settings}

Daemon 可以使用不同的主机名标签，也可以不分配主机名：

```toml
# https://front.shop.localhost，而不是 https://web.shop.localhost
[daemons.web]
run = "exec npm run dev"
port = 5173
proxy = "front"

# 不分配主机名或 WORKER_URL，只能通过端口访问。
[daemons.worker]
run = "exec npm run worker"
port = 9000
proxy = false
```

对于不使用 HTTP 的自定义 daemon，请设置 `proxy = false`。代理处理 HTTP，因此名为 `redis` 的自定义 Redis daemon 如果不关闭代理，就会获得 `https://` 主机名以及指向该主机名的 `REDIS_URL`，而 Redis 客户端无法使用这种配置。

`proxy = true` 会为预设分配主机名，并使用 daemon 名称作为标签。预设仍不会导出 `<NAME>_URL`。

`proxy = "@"` 让守护进程直接使用其检出目录的地址，不附加守护进程标签。这适合应用入口，或从主机名的第一个标签读取租户的应用：

```toml
# https://shop.localhost, and https://shop-pr-42.shop.localhost in a worktree
[daemons.web]
run = "exec npm run dev"
port = 3000
proxy = "@"
```

`WEB_URL` 就是该地址。启用 pitchfork 的 `proxy.wildcard`（默认开启）后，该地址下未被其他守护进程占用的名称也会路由到此守护进程，例如 `acme.shop.localhost`。此时该守护进程会取代 pitchfork 在此地址上的页面，因此 `mise daemons urls` 列出该地址的守护进程时会省略该页面。每个检出目录只能有一个守护进程占用此地址，如果两个进程同时申请，两者都无法获得 URL。此功能需要 pitchfork 2.39.0 或更高版本。

`proxy_tls` 用于设置代理如何处理 TLS。默认值 `"terminate"` 会在代理处提供 HTTPS，并向 daemon 转发普通 HTTP。如果 daemon 自己提供 TLS，且连接需要端到端保持不变，请使用 `"passthrough"`：

```toml
[daemons.api]
run = "exec npm run dev:https"
port = 3000
proxy_tls = "passthrough"
```

`proxy_tls` 只适用于由代理路由的守护进程。与 `proxy = false` 同时使用会报错，守护进程未设置 `port` 时也会报错。

这两个键都需要 pitchfork 2.26.0 或更高版本。旧版仍会启动守护进程，但不会为其主机名提供服务。

### 声明 URL {#declare-a-url}

代理未提供服务的守护进程没有主机名，因此调用方无法得知地址和协议。可使用 `url` 声明地址，模板可访问守护进程的 `port`、`ports` 和 `name`：

```toml
[daemons.cache]
run = "exec redis-server --port $PORT"
port = 6380
proxy = false
url = "redis://127.0.0.1:{{ port }}/0"

[env]
REDIS_ENDPOINT = "{{ env.CACHE_URL }}"
```

mise 会将 `CACHE_URL` 导出为 `redis://127.0.0.1:6380/0`，pitchfork 在自身模板中通过 <code v-pre>{{ daemons.cache.url }}</code> 提供同一个地址。代理提供服务的守护进程会保留主机名。`url` 仅在没有主机名时生效，例如设置了 `proxy = false`、因主机名冲突而撤销了主机名，或守护进程未指定 `port`。指向设有 `url` 的守护进程的 `project` 引用，会以引用名导出 `<NAME>_URL`。

<code v-pre>{{ port }}</code> 是守护进程配置的端口。使用 `auto` 时取解析后的值。mise 只渲染 `port`、`ports` 和 `name`。如果 `url` 读取 `namespace` 等其他变量，pitchfork 的模板仍能处理，但 mise 会发出警告且不会导出 `<NAME>_URL`。`url` 需要 pitchfork 2.36.0 或更高版本。

### 选择主机名标签 {#choose-hostname-labels}

- 项目标签：优先使用已设置的 `[daemons_settings] label`，其次是去掉工作树后缀的 `namespace`，最后是主检出目录的名称（不使用从 pitchfork 文件读取的命名空间）。mise 注册时会将该标签传给 pitchfork。如果旧版 pitchfork 不接受标签，请设置 `namespace` 并保持 `label` 未设置，确保 URL 能正确路由。
- 工作树标签：默认为链接工作树的目录名。可在该工作树内的 pitchfork 配置文件中覆盖（`pitchfork.local.toml`，除模板外均由 Git 忽略，以便每个工作树使用自己的标签）：

<!-- schema: skip -->

```toml
# worktree 中的 pitchfork.local.toml
worktree_label = "pr-42"
```

- 主检出目录标签：默认没有独立标签，除非在 pitchfork 配置文件中设置 `primary_label`（需要 pitchfork 2.39.0 或更高版本）。例如设置 `primary_label = "main"` 后，地址为 `https://api.main.shop.localhost`（设置 `proxy = "@"` 时为 `https://main.shop.localhost`）。若已有链接工作树使用该名称，就由工作树保留它，主检出目录不使用标签。

标签解析细节：

- `worktree_label` 和 `primary_label` 均接受 [pitchfork 模板](https://pitchfork.jdx.dev/guides/port-management.html)（使用 pitchfork 的模板函数，不使用 mise 的函数，因此不能运行命令或读取文件）。mise 先从检出根目录读取，再从嵌套的项目目录读取。如果一个检出目录中有多个项目，请在检出根目录设置，以使 mise 和 pitchfork 保持一致。
- 在未设置 `[daemons_settings] namespace` 的检出目录中添加第一个 pitchfork 文件，会将命名空间从 `<directory>-<hash>` 改为其目录名（见[命名空间](#namespaces)的第 3 步）。添加文件前请先停止其中的守护进程。
- 标签会被规范化为小写字母、数字和 `-`。若两个守护进程、工作树或项目规范化后得到相同的主机名，pitchfork 不会为它们提供路由，mise 会发出警告且不导出 URL，但守护进程仍会在各自的端口上运行。如果恰有一个申请者是 `project` 引用，则由它所属的项目注册并使用该主机名，本地守护进程不会获得 URL。
- 裸仓库的工作树没有主检出目录，因此各自以目录名为标签，不含工作树部分（使用 `api.main.localhost`，而非 `api.main.shop.localhost`）。请勿在受版本控制的配置中设置共享的 `namespace`，否则它们会争用同一主机名（`worktree_label` 无法将其区分）。请在 Git 忽略的 `mise.local.toml` 中为每个工作树单独设置命名空间：

```toml
# 裸仓库某个 worktree 中的 mise.local.toml
[daemons_settings]
namespace = "shop-pr-42"
```

### 注册以便按需启动 {#register-for-on-demand-startup}

在每个检出目录中运行 [`mise daemons register`](/cli/daemons/register.html)，安装缺失的工具，验证定义和依赖（包括 `default` 组之外的守护进程及引用的项目），并向 pitchfork 注册项目。此操作不会启动或重启守护进程，也不会初始化数据库数据。

注册并启用代理后，首次请求守护进程的 URL 时就会启动它及其依赖。具体过程参见[通过 URL 打开](/daemons/development-stack.html#open-it-by-url)。列出 URL 不会注册项目。

### 列出 URL {#list-urls}

[`mise daemons urls`](/cli/daemons/urls.html) 会按项目根目录分组，列出每个 daemon 的主机名和绑定端口，最后列出 pitchfork 为整个服务栈提供的页面。以下配置位于 `~/src/shop-pr-42` 链接 worktree 中，并使用上方设置的 `worktree_label = "pr-42"`：

```toml
[daemons_settings]
namespace = "shop"

[daemons.api]
run = "exec npm run dev -- --port $API_PORT"
port = { auto = true, base = 3000 }
proxy_tls = "passthrough"

[daemons.web]
run = "exec npm run dev"
port = { auto = true, base = 5173 }
proxy = "front"

[daemons.postgres]
preset = "postgres"
version = "18"
port = "auto"
```

```text
~/src/shop-pr-42
Daemon                          URL                                 Port  Proxy        Status
shop-33110356f24e9076/api       https://api.pr-42.shop.localhost    3187  passthrough  running
shop-33110356f24e9076/web       https://front.pr-42.shop.localhost  5360  terminate    running
shop-33110356f24e9076/postgres  -                                   5619  off          running
  stack:   https://pr-42.shop.localhost
  project: https://shop.localhost
```

ID 后缀是 worktree 的[命名空间哈希](#namespaces-in-git-worktrees)，三个 daemon 使用相同的 worktree 槽位 187。Proxy 列显示 daemon 的 `proxy_tls` 模式；没有主机名时显示 `off`。数据库仍会列出其端口。主检出目录不会打印 stack 页面，因为它的服务栈就是项目本身。`mise daemons ls --json` 会在 `host`、`url` 和 `proxy` 字段中提供相同信息。

### 停止空闲 daemon {#stop-idle-daemons}

默认情况下，代理启动的守护进程会保持运行。为各守护进程设置 `proxy_idle_timeout`（或按[通过 URL 打开](/daemons/development-stack.html#open-it-by-url)中的示例设置 pitchfork 全机生效的 `proxy.idle_timeout`），即可自动停止空闲的服务栈：

```toml
[daemons.web]
run = "exec npm run dev"
port = 5173
depends = ["db"]
proxy_idle_timeout = "30m"

[daemons.db]
preset = "postgres"
version = "18"
```

| `proxy_idle_timeout`     | 效果                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| 未设置                   | 使用触发该 daemon 启动的请求所属 daemon 的超时时间；否则使用 pitchfork 的 `proxy.idle_timeout`（未设置时默认为关闭）           |
| `"30m"`、`"1h"`、`"90s"` | 代理流量中断指定时长后停止 daemon                                                                                          |
| `false` 或 `"0"`        | 不会因空闲而停止 daemon，即使它是设有超时的 daemon 的依赖项或设置了 `proxy.idle_timeout`                                   |

空闲关闭规则：

- 只有代理启动的守护进程才会这样停止。通过 `mise daemons start`、Shell 钩子或 `boot_start` 启动的守护进程及其依赖会继续运行。已在运行的依赖会保留启动时的超时设置。
- 正在处理的响应、WebSocket、流式响应和 TLS 透传连接均视为活动。直接发往守护进程端口的流量不算，因此对于客户端直接访问的守护进程，请设置 `proxy_idle_timeout = false`。
- pitchfork 按 `general.interval` 指定的间隔检查，只有在没有运行中的依赖方守护进程或受跟踪的 Shell 会话需要该进程时才会停止它，因此实际运行时间可能略超出超时限制。设置 `PITCHFORK_PROXY_IDLE_TIMEOUT` 或在 pitchfork 的用户配置中设置 `[settings.proxy] idle_timeout`，可为所有服务栈指定默认值。参见 pitchfork 的[空闲关闭](https://pitchfork.jdx.dev/guides/port-management#idle-shutdown)规则。

### URL 协议与端口的来源 {#where-the-scheme-and-port-come-from}

mise 会按照 pitchfork 相同的规则生成 URL：协议由 `proxy.https` 决定，顶级域由 `proxy.tld` 决定，只有非标准端口才会显示在 URL 中。mise 从 `/etc/pitchfork/config.toml`、用户文件 `~/.config/pitchfork/config.toml`（如果设置了该变量，则使用 `$PITCHFORK_CONFIG_DIR/config.toml`）和 `PITCHFORK_PROXY_*` 环境变量中读取这些设置；环境变量优先级最高。pitchfork 文件中项目自己的 `[settings.proxy]` 会被忽略。在 pitchfork 的 LAN 模式下（`proxy.lan = true` 或设置了 `proxy.lan_ip`），顶级域为 `local`。

请在 Shell 或 pitchfork 配置文件中设置 `PITCHFORK_PROXY_*` 变量，避免放在项目的 `[env]` 中。所有项目共用一个监督进程，它在启动时读取这些变量，因此如果取值来自 `[env]`，mise 打印的地址可能不在代理服务范围内。

如果没有任何 pitchfork 配置，mise 会使用 pitchfork 默认值：通过 `https://` 和 443 端口访问 `.localhost` 域名。因此即使尚未启用代理，`mise env` 也会导出 URL。请参阅 pitchfork 的[端口管理指南](https://pitchfork.jdx.dev/guides/port-management)启用代理并信任其证书。

## 后续步骤 {#next-steps}

- [搭建开发技术栈](/daemons/development-stack.html)提供启用代理并使用这些端口和 URL 的完整示例。
- [跨项目共享守护进程](/daemons/sharing.html)介绍如何让各 worktree 共用一个进程或数据库服务器。
- [数据与清理](/daemons/data.html)介绍如何清理已移除的 worktree 遗留的状态。
