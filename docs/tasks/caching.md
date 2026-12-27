---
description: "跳过输入未变化的任务，或从 mise 的实验性制品缓存中恢复先前结果。"
socialDescription: "跳过输入未变化的任务，或从实验性制品缓存中恢复先前结果。"
---

# 任务缓存 {#task-caching}

当任务输入未变化时，mise 可以通过两种方式跳过任务。新鲜度检查比较文件修改时间，只需要配置 `sources` 和 `outputs`。制品缓存还可以恢复已删除的输出，以及较早输入对应的结果，例如切回此前已经构建过的分支时。

| 机制             | 比较内容                                       | 输入未变化时的行为                            | 状态         |
| ---------------- | ---------------------------------------------- | --------------------------------------------- | ------------ |
| 新鲜度检查       | 来源文件和输出文件的修改时间                   | 跳过任务并保留其输出                          | 稳定         |
| 制品缓存         | 来源内容及其他缓存键输入                       | 恢复输出并重放任务日志                        | 实验性       |

若要在 CI 与开发机器之间共享制品缓存结果，请参阅[远程任务缓存](/tasks/remote-cache.html)。

试试[共享构建](/tasks/web-api.html)，了解一个源文件变化后，如何重跑两个其他任务依赖的构建。

## Skip up-to-date tasks

为任务配置 `sources` 和 `outputs`：

```mise-toml
[tasks.build]
run = "cargo build"
sources = ["Cargo.toml", "src/**/*.rs"]
outputs = ["target/debug/mycli"]
```

首次运行 [`mise run build`](/cli/run.html) 时会执行 `cargo build`。之后只要任务未变为[过期](#what-makes-a-task-stale)，就会输出 `[build] sources up-to-date, skipping`。使用 `mise run --force build` 可强制运行；`--force` 也会重新运行任务依赖项。

[`sources`](/tasks/incremental-builds.html#sources) 和 [`outputs`](/tasks/incremental-builds.html#outputs) 接受 glob、`!` 排除项和 usage 参数；模式语法见任务配置参考。 [`mise watch`](/cli/watch.html) 使用相同的 `sources` 来决定监视哪些文件。

### What makes a task stale

配置了 `sources` 的任务只有在满足以下所有条件时才算最新：

- 每个已声明的输出都存在。
- 最新来源文件的时间早于最新输出文件。
- 来源文件列表，以及每个文件的大小和修改时间，都与 mise 在任务上次成功后记录的值一致。因此，删除来源、添加来源或恢复旧副本都会使任务过期。
- 来源文件的修改时间都不是零（1970-01-01）；部分归档工具会将修改时间设为零。
- 同一次 `mise run` 中，没有任何声明了自身 `sources` 的依赖任务运行或恢复输出，除非本任务将该依赖的输出用作源文件（见[依赖项](#dependencies)）。

mise 会将定义任务的配置文件以及 `file` 指定的脚本加入来源。编辑配置文件（即使只是修改另一个任务）也会使此任务过期。

只提供继承的 `[env]` 值的配置文件不会被添加。在 monorepo 中，更改根 `mise.toml` 里的 `[env]` 后，在 `packages/api/mise.toml` 中定义的任务仍会被视为最新。如果任务依赖此类值，请将 `"../../mise.toml"` 加入其 `sources`，此后对该文件的任何编辑都会使任务过期。

失败的运行不会记录任何内容，因此任务会一直过期，直到运行成功。

### Outputs

- `outputs = ["dist"]` 这样的显式路径或 glob 会按照[新鲜度规则](#what-makes-a-task-stale)进行比较。
- 任务配置了 `sources` 但未配置 `outputs` 时，mise 会使用 `outputs = { auto = true }`。每次成功运行后，它会在状态目录中更新一个标记文件；此后只要来源发生变化，任务就会重新运行。
- `outputs = []` 表示任务不会写入文件，因此新鲜度检查永远不会跳过它。启用[制品缓存](#enable-artifact-caching)后，mise 会改为缓存任务结果和日志。

### Dependencies

配置了 `sources` 的依赖项运行或从制品缓存恢复输出时（包括因 `--force` 而运行），所有依赖它的任务也会运行，即使这些任务自己的来源没有变化：

```mise-toml
[tasks."core:build"]
run = "tsc -p packages/core"
sources = ["packages/core/src/**/*.ts"]
outputs = ["packages/core/dist/**/*.js"]

[tasks."frontend:build"]
run = "tsc -p packages/frontend"
sources = ["packages/frontend/src/**/*.ts"]
outputs = ["packages/frontend/dist/**/*.js"]
depends = ["core:build"]
```

更改 `packages/core/src/` 会运行这两个任务。没有更改时，两个任务都会被跳过。未配置 `sources` 的依赖项每次都会运行，因此不会使依赖它的任务失效。

依赖任务不必在同一次 `mise run` 中运行。mise 会记录任务上次完成时每个带 `sources` 的依赖任务的状态，因此改动后单独运行 `mise run core:build`，仍会让下一次 `mise run frontend:build` 执行 `frontend:build`。从未记录这些状态的 mise 版本升级后，首次运行时这类任务会执行一次。

#### Reading a dependency's outputs

启用 [`task.source_freshness_hash_contents`](/configuration/settings.html#task.source_freshness_hash_contents) 后，任务可将依赖任务的输出列入自己的 `sources`。如果覆盖了该依赖的 `outputs` 所选中的全部文件，就会改按这些文件的内容判断：依赖运行后若写入相同的字节（例如只编辑了注释），任务仍是最新的；如果内容变化，任务就会过期。无论依赖是在同一次 `mise run` 中还是之前运行的，该规则都成立。mise 会在任务启动时记录输出的内容，因此任务运行期间若被另一个 `mise run` 改动了输出，下次仍会重新运行。

```mise-toml
[settings.task]
source_freshness_hash_contents = true

[tasks.lib]
dir = "lib"
run = "zig build"
sources = ["src/**/*.zig", "build.zig"]
outputs = ["zig-out/lib/libfoo.a"]

[tasks.app]
dir = "app"
depends = ["lib"]
run = "pytest"
sources = ["src/**/*.py", "../lib/zig-out/lib/libfoo.a"]
outputs = { auto = true }
```

在以下情况下，依赖仍会按上文所述触发任务：

- 任务的 `sources` 漏掉了任一依赖输出文件；
- 输出包含空目录，或既不是文件也不是目录的对象（例如 FIFO），这些内容无法纳入源文件哈希；
- 输出是 uv 工作区的 `uv.lock` 或根 `pyproject.toml`，而任务只对其部分内容计算哈希（参见 [uv 工作区](#uv-workspaces)）；
- 依赖未设置 `outputs`，或使用了 `outputs = []`、`outputs = { auto = true }`，后者的标记文件没有可比较的内容；
- 任务使用[产物缓存](#enable-artifact-caching)，其键仍随依赖变化；
- `source_freshness_hash_contents` 未启用。此时重写输出会更新其修改时间，无论如何都会让任务过期。

### Inputs shared by every task

[`task_config.global_inputs`](/tasks/task-configuration.html#task_config.global_inputs)
<Badge type="warning" text="experimental" /> adds source patterns to every task
in a config scope, such as lockfiles that should invalidate everything. A task
without its own `sources` then gets those inputs and automatic outputs, so mise
skips it while they are unchanged.

### 新鲜度设置 {#freshness-settings}

- [`task.source_freshness_hash_contents`](/configuration/settings.html#task.source_freshness_hash_contents) 将源内容的 BLAKE3 哈希与上次成功运行后记录的哈希进行比较，忽略修改时间。若输出在上次运行后发生变化，任务也会过期。启用后第一次总会执行任务。产物缓存对[运行时发生变更的源](#sources-changed-during-a-run)也会做内容比较。
- [`task.source_freshness_equal_mtime_is_fresh`](/configuration/settings.html#task.source_freshness_equal_mtime_is_fresh) 会将修改时间相同的来源和输出视为最新。时间戳精度较低的文件系统可启用此设置。

## Enable the artifact cache <Badge type="warning" text="experimental" /> {#enable-artifact-caching}

::: warning 实验性功能
使用制品缓存需要设置 `experimental = true`。
:::

对同时配置了 `sources` 和 `outputs` 的任务设置 `cache = { enabled = true }`。任务成功运行后，mise 会根据任务输入计算缓存键，并保存输出和任务日志。相同输入再次出现时，mise 会恢复缓存，而不运行任务。

```mise-toml
[settings]
experimental = true

[tasks.build]
run = "npm run build"
sources = ["package.json", "src/**"]
outputs = ["dist"]
cache = { enabled = true, env = ["NODE_ENV"] }
```

| 情况                                           | mise 输出                                      | 行为                                                         |
| ---------------------------------------------- | --------------------------------------------- | --------------------------------------------------------- |
| 首次运行                                       | `[build] cache miss: no matching cache entry` | 运行 `npm run build` 并保存 `dist` 和日志                    |
| 再次运行，输入未变化                           | `[build] sources up-to-date, skipping`        | 跳过任务并重放已保存的日志                                   |
| `dist` 已删除                                  | `[build] restored outputs from cache 7ede…`   | 恢复 `dist` 并重放日志，不运行任务                           |
| `src` 更改并构建后又恢复原状                  | `[build] restored outputs from cache 7ede…`   | 找到先前输入对应的条目并恢复                                 |
| `NODE_ENV=production`，此前未见过该值          | `[build] cache miss: no matching cache entry` | 运行任务，并为新值保存第二个条目                             |

对于 lint 或测试等不写入文件的检查，可设置 `outputs = []`，只缓存结果和日志。输入未变化时再次运行会输出 `sources up-to-date, skipping` 并重放日志。恢复较早输入对应的结果时（例如撤销某项更改后），会输出 `restored result from cache <key>`：

```mise-toml
[tasks.lint]
run = "eslint ."
sources = ["package.json", "src/**"]
outputs = []
cache = { enabled = true }
```

### Requirements

- [`experimental`](/configuration/settings.html#experimental) is `true`.
- 任务至少配置一项 `sources`。
- 任务显式设置了 `outputs` 或 `outputs = []`。自动输出无法存储，只含 `!` 排除项的列表不会选中任何文件。
- 每个输出模式（包括 `!` 排除项之后的部分）都必须是任务目录内的相对路径，且任何输出都不能包含来源。

任务设置 `cache.enabled = true` 却不满足这些要求时会失败，例如报错 `task build cache requires at least one source`。

### mise 不使用缓存的情况 {#when-mise-does-not-use-the-cache}

- `mise run --task-cache off` 或 `MISE_TASK_CACHE=off` 会在本次运行中关闭制品缓存，但新鲜度检查仍会生效。
- `mise run --dry-run` 不会读取、写入或计算缓存键，除非同时请求[缓存键说明](#inspect-and-diagnose-cached-results)。
- `mise run --force` 会跳过缓存读取并运行任务，然后保存新结果。
- 接收 [`secrets`](/tasks/task-configuration.html#secrets) 的任务永远不会缓存，因为日志或输出可能包含密钥。mise 会发出警告，但新鲜度检查仍适用。
- `raw` 或 `interactive` 任务，以及通过 `--raw` 运行的任务，会直接使用终端。mise 无法捕获日志，因此不存储或恢复这些任务的结果。mise 仍会计算缓存键。如果缓存键和输出自上次运行后都没变，会跳过任务。否则会发出警告并运行任务。
- 同一次 `mise run` 中，如果依赖项配置了 `sources` 但未启用制品缓存，任务会运行而不会恢复缓存。

### 为项目中所有符合条件的任务启用缓存 {#cache-every-eligible-task-in-a-project}

设置 `task_config.cache` 可为配置范围内的所有任务提供默认 `cache` 值。只有至少配置一个来源，且显式设置输出或 `outputs = []` 的任务会采用该值；其他任务仍不缓存。任务自身的 `cache` 值会完全替代默认值。

```mise-toml
[settings]
experimental = true

[task_config.cache]
enabled = true
env = ["NODE_ENV"]
command_inputs = ["node --version"]

[tasks.build]
run = "npm run build"
sources = ["package.json", "src/**"]
outputs = ["dist"]

[tasks.deploy]
run = "./deploy.sh"
cache = { enabled = false }
```

在 monorepo 中，[`[monorepo.task_defaults]`](/tasks/workspace-graph.html#root-task-defaults) 可为每个项目中的指定任务名称设置 `cache`；Node.js workspace provider 也会从 [`turbo.json`](/tasks/workspace-graph.html#provider-task-suggestions) 读取 `cache`。

## 缓存运行流程 {#artifact-cache-flow}

```mermaid
---
config:
  htmlLabels: false
---
flowchart TB
    accTitle: How mise runs a task that has the artifact cache enabled
    accDescr: mise computes the cache key, skips the task when its outputs are up to date and the key is unchanged, restores a stored entry when one matches, and otherwise runs the task and stores a successful result.
    key["Compute cache key"]
    fresh{"Outputs up to date<br/>and key unchanged?"}
    skip["Skip the task<br/>Replay the log"]
    lookup{"Entry for this key<br/>in the cache?"}
    restore["Restore outputs<br/>Replay the log"]
    run["Run the task"]
    save["Store outputs<br/>and the log"]
    key --> fresh
    fresh -->|Yes| skip
    fresh -->|No| lookup
    lookup -->|Yes| restore
    lookup -->|No| run
    run -->|Success| save
```

mise 会先计算缓存键，因此即使之后跳过任务，`cache.command_inputs` 中的命令仍会运行。只有[新鲜度检查](#what-makes-a-task-stale)通过，且缓存键与上次运行时保存的键一致，任务才会跳过；对于 `outputs = []`，则只由缓存键决定。
查找时会先检查本地缓存；如果配置了[远程缓存](/tasks/remote-cache.html)，随后也会检查远程缓存。失败的运行不会被存储。

任务实际运行而非从缓存恢复时，mise 会在 `cache miss:` 后显示原因：

- `no matching cache entry`
- `cache entry was corrupt`
- `cache entry exceeded its age limit`
- `forced execution`
- `cache reads are disabled`
- `dependency completed without a cache key`

### 运行期间源文件发生变化 {#sources-changed-during-a-run}

如果源文件在任务运行时变化，即使成功也不会缓存结果，因为缓存键描述的是运行前的内容。mise 会发出 `input.txt changed while the task ran; not caching` 警告，依赖此结果的任务也不会缓存命中。新匹配 `sources` 的文件或被移除的源文件都算作变化。

默认情况下，即使源文件的字节相同或已恢复，仅时间戳发生变化也算作变更。启用 [`task.source_freshness_hash_contents`](/configuration/settings.html#task.source_freshness_hash_contents) 后，mise 改为比较文件内容与缓存键中的内容，因此代码生成器用相同字节重写源文件时仍可缓存。在运行中发生过变化又恢复的源文件也可缓存。

## What goes into the cache key

- The paths and contents of the source files, plus the config file that defines
  the task. Paths are relative to the outermost config root, so checkouts at
  different locations share entries.
- 任务定义：任务名称、`run` 项、参数、shell、输出模式、目录，以及它是否作为 `depends_post` 依赖运行。
- 任务自身 `env` 项的值。
- `cache.env` 和 `task_config.global_env` 中指定的变量值，或变量未设置这一状态。
- 任务可见的 mise 变量，包括 `[vars]` 和任务的 `vars`。
- 每条 `cache.command_inputs` 命令的输出。
- 解析出的工具版本以及各工具选项的摘要，例如 `postinstall`、`install_env` 或 `uvx_args` 等后端选项。只用于选择版本的选项（`minimum_release_age`、`prerelease`、`version_order`）、`os`、`depends`、`bump`、`skills`、`auto_update`、卸载钩子以及 `headers` 等凭据不计入摘要。mise 从之前的安装记录而非配置中读回的选项也不计入。对于设置了 [`enable_tools`](/tasks/task-configuration.html#enable-tools) 的任务，缓存键只包含它指名的配置工具，以及任务自身的 `tools`、矩阵工具和通过 `mise run --tool` 指定的工具。即使列表为空，后三类工具也会保留。
- 已缓存依赖项的缓存键。
- 操作系统和体系结构。
- 对于在[派生的沙箱](#cache-sandbox)中运行的任务，键还包含表示这一状态的标记，以及任务通过 `allow_read` 和 `allow_write` 添加的路径。

从 shell 继承或在 `[env]` 中设置的其他环境变量，只有列入 `cache.env` 后才会成为缓存键的一部分。位于最外层配置根目录之外的来源（例如 `../../shared/file`）会使用绝对路径作为键的一部分，因此只有路径相同的检出目录才能共用该条目。

### 来自其他项目的输入 {#inputs-from-other-projects}

任务键只能通过依赖任务的键反映其他项目的变化。[工作区图](/tasks/workspace-graph.html)中的边不会把指向的项目的文件加入任务键，它决定 [`--affected`](/tasks/workspace-graph.html#affected-tasks) 选中哪些项目，以及[上游 `^task` 依赖](/tasks/workspace-graph.html#upstream-task-dependencies)运行哪些任务，但本身不会在任务键中添加内容。

任务读取另一个项目的文件时，请将这些文件列入其 `sources`。这在该项目使用另一种语言且没有可供当前任务依赖的任务时尤其重要。例如，一个 TypeScript 客户端的测试要读取 `apps/api` 中某个 Rust API 的路由契约，就在 `apps/client/mise.toml` 中列出该文件：

```mise-toml
[tasks.test]
run = "pnpm vitest run"
sources = ["src/**", "package.json", "../api/routes.json"]
outputs = []
cache = { enabled = true }
```

当声明了从客户端指向 API 的边，`routes.json` 更改时，`--affected` 会选中客户端，源文件变化会使已缓存的测试结果过期。缺少源文件条目时，mise 会恢复之前的通过结果。

## 外部依赖与锁文件 {#external-dependencies-and-lockfiles}

将依赖清单和锁文件声明为来源，这样依赖项更新时缓存就会失效。可以将它们列入任务的 `sources`，通过输入组共享，或者用 `task_config.global_inputs` 将它们应用于配置范围内的所有任务：

```mise-toml
[settings]
experimental = true

[task_config]
global_inputs = ["@group:node-dependencies"]

[task_config.input_groups]
node-dependencies = ["package.json", "pnpm-lock.yaml"]

[tasks.build]
run = "pnpm build"
sources = ["src/**"]
outputs = ["dist"]
cache = { enabled = true }
```

锁文件描述了已解析的依赖关系图，因此不要将 `node_modules` 之类的已安装依赖目录列入来源。已解析的 mise 工具已包含在缓存键中。

### uv 工作区 {#uv-workspaces}

启用 [`task.source_freshness_hash_contents`](/configuration/settings.html#task.source_freshness_hash_contents) 后，若任务在 uv 工作区成员中运行，并在 `sources` 中列出了工作区的 `uv.lock` 或根 `pyproject.toml`，不会因为无法影响该任务环境的更改而过期：

- 对于 `uv.lock`，只考虑成员自身的条目以及它直接或经其他成员锁定的软件包，加上根项目依赖组指定的软件包、没有任何成员引用的软件包，以及软件包列表之外的所有内容，例如 `requires-python`。为其他成员添加依赖不会让该任务过期。
- 对于根 `pyproject.toml`，除 `[tool.uv.workspace]` 的 `members` 和 `exclude` 外，所有内容均计入。

```mise-toml
# packages/api/mise.toml
[tasks.test]
run = "uv run --frozen pytest"
sources = ["src/**", "tests/**", "pyproject.toml", "../../uv.lock", "^src/**"]
```

其他成员的代码发生变化时，`uv.lock` 不会改变，因此需要用 [`^src/**`](/tasks/workspace-graph.html#upstream-sources) 加入当前成员所依赖的成员的源文件。根配置必须设置 `monorepo_root = true`。

只有从根目录的 `pyproject.toml` 读取设置的任务才应列出该文件，例如其中含有 `[tool.ruff]` 时的 Ruff 任务，或含有 `[tool.pytest]` 或 `[tool.pytest.ini_options]` 时的本任务。对于其他任务，列出该文件会使无关 `[tool.*]` 表的更改触发不必要的重新运行。

对于在工作区根运行的任务，或者项目未列入锁文件或当前未被工作区的 `members` 与 `exclude` 选中时，都会对两个文件计算完整的哈希。文件无法解析时也会对它计算完整哈希。未开启 `source_freshness_hash_contents` 时，任一文件的任何变更都会让任务过期。任务缓存键的行为相同，仍会对两个文件计算完整哈希。

### Command inputs

对于已提交文件无法反映的外部状态（例如软件包注册表选择或编译器包装器版本），可使用 `cache.command_inputs`：

```mise-toml
[tasks.build]
run = "pnpm build"
sources = ["package.json", "pnpm-lock.yaml", "src/**"]
outputs = ["dist"]
cache = { enabled = true, command_inputs = ["pnpm config get registry"] }
```

每条命令都会在查找缓存前运行，并使用任务的 shell（包括命令行上的 `--shell` 覆盖项）、环境、工具、工作目录和沙箱。命令文本、标准输出和标准错误都会成为缓存键的一部分；mise 会对输出进行哈希处理，但不会打印或保留输出内容。

命令输入不能为空，且必须成功退出。它继承任务的 `timeout`，未设超时时使用 30 秒。标准输出和标准错误的总输出量最多为 16 MiB。请让命令输入保持快速、确定且无副作用，因为每次计算键都会运行它，包括处理 `raw` 和 `interactive` 任务时。试运行会跳过这些命令，除非通过 `--task-cache-explain` 或 `--task-cache-explain-json` 请求缓存键说明。

### Environment variables and cache keys

`task_config.global_env` 会将变量名加入配置范围内每个启用了缓存的任务的 `cache.env`，包括自行设置 `cache` 的任务：

```mise-toml
[task_config]
global_env = ["CI", "NODE_ENV"]
```

对于不应影响缓存键的凭据和其他值，可在任务上使用 [`pass_through_env`](/tasks/task-configuration.html#sandbox)，或使用 `task_config.global_pass_through_env` 将其应用于范围内的所有任务：

```mise-toml
[task_config]
global_pass_through_env = ["CI_JOB_TOKEN"]

[tasks.build]
pass_through_env = ["NPM_TOKEN"]
```

通过 `allow_env`、`deny_env`、`deny_all` 或对应的命令行选项启用环境沙箱后，这些列表才会影响任务行为。未启用沙箱时，任务仍会继承整个环境。在沙箱中，启用了缓存的任务仍会收到 `cache.env` 和 `task_config.global_env` 指定的变量；未启用缓存的任务则不会收到这些变量。

透传变量可能在不改变缓存键的情况下改变任务行为，因此不要将会影响输出的值设为透传变量。mise 不会存储透传变量的值，但任务仍可能将其写入日志或输出文件。

## 缓存正确性与确定性任务 {#cache-correctness-and-deterministic-tasks}

启用 `cache` 就意味着相同的缓存键输入始终会产生相同的日志和输出。所有可能改变结果的值都必须纳入缓存键：来源或输入组、已解析的 mise 工具、`cache.env`、`cache.command_inputs`，或已缓存的依赖项。其中包括配置和锁文件、区域设置与功能开关、编译器包装器、生成的输入，以及任务读取的外部服务状态。操作系统和体系结构会自动加入；机器的其他信息不会加入。

启用缓存的任务不得依赖未声明的文件、时钟、随机数、不断变化的网络响应或环境中的其他变量。如果无法可靠地捕获这类输入，就不要缓存该任务。若任务只使用凭据来下载内容，缓存键应包含锁文件或该内容的摘要，而不应包含凭据。

声明的输出必须涵盖缓存命中时需要还原的所有内容。mise 不会重放输出以外的副作用，例如数据库写入、部署、通知或工作区其他位置的变更。只有当任务不会修改后续工作所依赖的任何文件时，`outputs = []` 才是正确的设置。

不确定时，可用 `--task-cache off` 排查，补齐缺失的输入，然后先用 `--force` 运行一次再信任新条目。在 Linux 上，[审计](#find-undeclared-inputs-on-linux)能发现许多未声明的读写，[派生的沙箱](#cache-sandbox)可以拒绝它们。任务是否确定仍需单独确认。

### 在 Linux 上拒绝未声明的输入 {#cache-sandbox}

设置 `cache.sandbox = true` 可让任务在 mise 根据缓存声明推导的[沙箱](/sandboxing.html)中运行。读取缓存键未覆盖的内容会使任务失败，防止这些内容进入缓存结果：

```mise-toml
[tasks.compile]
run = "cc -o build/app src/main.c"
sources = ["src/**"]
outputs = ["build"]
cache = { enabled = true, sandbox = true }
```

| 访问类别 | 任务可访问的内容 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 读取 | `sources` 匹配的文件、定义任务的配置文件、已缓存依赖的输出，以及沙箱的[隐式路径](/sandboxing.html#implicit-access)（`/tmp` 除外） |
| 列出 | 任务目录和匹配来源模式的目录中的文件名，`sources` 之外的文件不能读取内容 |
| 写入 | 存放输出的目录，以及通过 `TMPDIR` 传入且在运行后移除的私有临时目录 |
| 环境 | [必要变量](/sandboxing.html#environment-variables)、任务自己的 `env` 条目，以及 `cache.env`、`task_config.global_env` 和 `pass_through_env` 中的变量 |
| 网络 | 无 |

其他操作都会失败，例如报 `Permission denied`。没有构件缓存的依赖没有缓存键。请在 `sources` 中列出任务从这类依赖读取的文件。任务的所有 `run` 条目共用同一个临时目录。

mise 会在任务启动前创建各输出目录，包括 `allow_write` 已涵盖的目录。如果任务结束时目录为空，会再次移除。输出模式的目录是第一个通配符之前的部分。普通路径的目录默认为父目录，如果父目录包含来源文件，则取该路径本身。Landlock 按目录授予写权限，因此输出不能与来源或配置文件共用目录。符号链接按其指向的目录处理。这类任务会在启动前失败：

```text
task build: cache.sandbox cannot confine writes for output "*.o": ~/project also holds the task's sources. Put the outputs in a directory of their own, or list that directory in allow_write.
```

要允许其他路径，请在任务的 `allow_read` 和 `allow_write` 中列出，或传入 `--allow-read` 和 `--allow-write`。这些路径会成为缓存键的一部分，文件内容不会算入。因此会影响结果的文件应添加到 `sources`。缓存键记录路径实际指向的目录。`--allow-read=lib` 在不同目录运行时指不同路径，同一目录中的 `lib`、`./lib/`、指向它的链接及其绝对路径则相同。以 `/` 结尾的路径指目录，用在文件上不会授予权限。

未通过 mise 安装的工具（例如 `~/.cargo` 中的工具链或项目内的 `shell`）需要添加到 `allow_read`。如果任务运行 `mise` 本身，还需允许读取 `mise` 二进制文件及该命令要读取的所有内容。

沙箱取决于任务声明，`--task-cache off` 不会关闭它。`cache.command_inputs` 中的命令拥有相同的读取权限，但无法使用输出目录或临时目录。在沙箱中生成的条目有独立的缓存键，因此有沙箱的任务不会恢复在沙箱外保存的结果。为文件任务设置 `cache` 的 `[tasks.<name>]` 块会替换脚本 `#MISE` 文件头中的 `cache`，但文件头已启用的 `sandbox` 会继续生效。

沙箱缩小了任务的访问范围。时钟、随机性、`/dev`、mise 安装的工具和系统路径仍然可用，任务依然可能产生不确定的结果。在 macOS 和 Windows 上，mise 会发出警告，并在沙箱外运行任务。

## 按次运行控制缓存访问 {#per-run-cache-access}

`mise run --task-cache <mode>` 或 `MISE_TASK_CACHE` 可控制单次运行的制品缓存：

| 模式                   | 读取缓存结果         | 存储新结果         | 说明                                                         |
| ---------------------- | -------------------- | ------------------ | ------------------------------------------------------------- |
| `read-write`（默认）   | 是                   | 是                 |                                                               |
| `read-only`            | 是                   | 否                 | 适用于不得发布缓存条目的运行，例如拉取请求                   |
| `write-only`           | 否                   | 是                 | 始终运行任务；可用于预热缓存                                  |
| `off`                  | 否                   | 否                 | 新鲜度检查仍然生效                                            |
| `local-only`           | 是                   | 是                 | 仅使用本地缓存，并忽略已配置的远程缓存                        |

```sh
# Do not publish entries from an untrusted pull request
mise run --task-cache read-only test

# Rebuild and store fresh entries without reading existing ones
mise run --task-cache write-only build

# Investigate a task without the cache
mise run --task-cache off --force build
```

`--task-cache` 只影响制品缓存。另一个用途不同的 `--no-cache` 标志会重新获取远程任务文件。

## 检查和诊断缓存结果 {#inspect-and-diagnose-cached-results}

### 说明缓存键 {#explain-a-cache-key}

`mise run --task-cache-explain <task>` 会列出生成缓存键的输入。添加 `--dry-run` 可查看这些输入，而不会运行任务、恢复缓存或存储任何内容：

```sh
mise run --dry-run --task-cache-explain build
```

```text
[build] cache key inputs:
[build]   cache format: 2
[build]   action version: 1
[build]   task definition: included
[build]   sources: 2 files
[build]     source: mise.toml
[build]     source: src/a.txt
[build]   output patterns: 1
[build]     pattern: dist
[build]   resolved outputs: 1
[build]     output: dist
[build]   dependencies: 0 artifact keys
[build]   environment NODE_ENV: unset
[build]   command inputs: 0
[build]   variable: channel
[build]   tools: 0 resolved versions
[build]   platform: linux-x86_64
```

可能包含机密的值只会显示名称或数量：环境变量只显示是否已设置，mise 变量只显示名称，任务定义、来源内容、命令输出、依赖项缓存键和工具版本则只显示数量或 `included`。命令输入仍会运行，因为其输出是缓存键的一部分。

`mise run --dry-run --task-cache-explain-json <task>` 会在标准输出中为每个任务打印一个紧凑 JSON 对象，信息相同且同样会进行脱敏。每个对象都包含不透明的 `cache_key`，因此工具可以区分同一任务的不同运行，而无需看到其参数或环境。

### 统计命中情况 {#measure-hits}

`mise run --task-cache-stats <task>` 会在运行结束后打印摘要：

```text
Task cache: 1/2 hits (50%), 11 B restored, 5.5ms saved
```

该统计会计算制品缓存查找次数、恢复的输出和日志字节数，以及创建每个恢复条目时记录的运行时间。被新鲜度检查跳过的任务不会查找缓存，因此如果所有任务都已是最新状态，会显示 `Task cache: no lookups`。

### 列出和清除条目 {#list-and-clear-entries}

[`mise cache task <task>`](/cli/cache/task.html) 会列出某个任务的所有本地条目，包括其缓存键、是否为当前条目、存储大小和可还原大小、记录的运行时间、上次访问时间以及输出根目录。添加 `--json` 可获得包含每个条目校验和的数组。

[`mise cache clear --task <task>`](/cli/cache/clear.html) 会删除该任务的本地条目和当前条目记录，但会保留工作目录中的输出、其他任务的条目以及远程服务器上的副本。对于无法验证所有者的条目会跳过；不带 `--task` 的 `mise cache clear` 会删除所有内容。

### 在 Linux 上查找未声明的输入 {#find-undeclared-inputs-on-linux}

设置 `cache.audit = true`，让 mise 使用 `strace` 跟踪任务，并对未声明的文件发出警告：

```mise-toml
[tasks.build]
run = "npm run build"
sources = ["package.json", "src/**"]
outputs = ["dist"]
cache = { enabled = true, audit = true }
```

从缓存恢复的任务不会运行，因此请强制运行以执行审计：

```sh
mise run --force build
```

mise 会报告工作区根目录下未匹配任何 `sources` 项的读取，以及任务目录下未匹配任何 `outputs` 项的写入。路径相对于任务目录；对于任务目录上层的读取会使用 `..`，因此可以照抄报告中的路径并将其加入 `sources`。目录读取和这些根目录以外的文件读取（例如系统库）不会报告。审计只会发出警告，不会停止任务，也不会阻止成功结果进入缓存。

审计需要 Linux 环境，并要求 `strace` 位于 `PATH` 中。在其他平台或未安装 `strace` 时，mise 会发出警告并在不审计的情况下运行任务。

控制台每个任务最多显示 20 条路径。若要获取所有路径，可将
[`task.cache.audit_report`](/configuration/settings.html#task.cache.audit_report)
设置为文件路径。mise 会每行写入一个包含 `task`、`kind` 和 `path` 字段的 JSON 对象。每次调用 `mise` 都会替换该文件，而此次调用中每个经过审计的任务都会向文件追加相应行：

```sh
MISE_TASK_CACHE_AUDIT_REPORT=audit.jsonl mise run --force build
```

## Storage, retention, and output replay

mise stores entries in `$MISE_CACHE_DIR/task-artifacts/v2`. Set
[`task.cache_dir`](/configuration/settings.html#task.cache_dir) or
`MISE_TASK_CACHE_DIR` to use another parent directory; mise keeps the entries in
its `v2` subdirectory. `mise cache clear` and cache pruning include the task
cache wherever it lives.

Each entry holds the declared outputs as an archive and the task's stdout and
stderr. mise applies [redactions](/environments/secrets/#redaction) to the log
before storing it, but it does not scan output files or catch a credential it
does not know about. Do not cache a task that prints or writes secrets.

设置 [`task.cache_max_size`](/configuration/settings.html#task.cache_max_size) 可限制缓存的总大小，设置 [`task.cache_max_age`](/configuration/settings.html#task.cache_max_age) 可移除超过指定时间未使用的条目。mise 在存储新条目后执行两项限制，先移除最近使用时间最早的条目，超过时限的条目视为未命中。[`mise cache prune`](/cli/cache/prune.html) 和不定期的自动清理，都会按相同的上次使用时间移除完整条目，以 `task.cache_max_age` 或未设置时的 [`cache_prune_age`](/configuration/settings.html#cache_prune_age) 为上限。仅恢复和保存缓存的作业也可用此方式清理，而无需存入条目。

mise verifies each entry's checksum before restoring it, and concurrent `mise`
processes can share the cache safely. 损坏、不完整、不可读的缓存条目，或包含任务 `outputs` 未选择路径的条目，都会被视为未命中并重新运行任务。读取或写入缓存时出错，不会导致成功的任务变成失败。

mise 使用当前运行的[输出样式](/tasks/running-tasks.html#output)重放恢复的日志，因此 `silent` 等样式和按流静默也像处理实时输出一样生效。

When a task depends on cached tasks, their keys are part of its key, so it can
restore its own entry after its dependencies run, are skipped, or are restored.
