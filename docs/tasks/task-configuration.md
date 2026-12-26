---
description: "查阅 mise 任务的所有属性、task_config 选项、任务环境变量和相关设置。"
socialDescription: "查阅 mise 任务的所有属性、task_config 选项和相关设置。"
---

# 任务配置参考

`[tasks.<name>]` 属性、`[task_config]` 选项及影响任务运行方式的设置参考。入门请先阅读 [TOML 任务](/tasks/toml-tasks.html)或[文件任务](/tasks/file-tasks.html)。

在 `mise.toml` 中的 `[tasks.<name>]` 表、[引入的 TOML 任务文件](/tasks/task-discovery.html#included-toml-files)或文件任务顶部的 `#MISE` 注释中设置任务属性。要在多个任务间共享属性，请使用[任务模板](/tasks/templates.html)。

::: warning 实验性功能
标记为实验性的属性和选项需要启用以下设置。否则任务使用它们时，mise 会报错。

```toml
[settings]
experimental = true
```

:::

## 任务属性

| 类别                                                      | 属性                                                                                                                                                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Command](#command)                                       | [`run`](#run), [`run_windows`](/tasks/task-configuration.html#run-windows), [`file`](#file), [`shell`](#shell), [`dir`](#dir), [`usage`](#usage), [`raw_args`](/tasks/task-configuration.html#raw-args), [`extends`](#extends)                                                       |
| [描述与可见性](#description-and-visibility)              | [`description`](#description), [`alias`](#alias), [`tags`](#tags), [`hide`](#hide), [`confirm`](#confirm)                                                                                                                      |
| [Ordering](#ordering)                                     | [`depends`](#depends), [`depends_post`](/tasks/task-configuration.html#depends-post), [`wait_for`](/tasks/task-configuration.html#wait-for), [`daemons`](/tasks/task-configuration.html#daemons)                                                                                     |
| [环境和工具](#environment-and-tools) | [`mise_env`](/tasks/task-configuration.html#mise-env)、[`env`](#env)、[`vars`](#task-vars)、[`secrets`](/tasks/task-configuration.html#secrets)、[`tools`](#tools)、[`enable_tools`](/tasks/task-configuration.html#enable-tools)、[`matrix`](/tasks/task-configuration.html#matrix) |
| [Skipping work](#skipping-work)                           | [`skip_if`](/tasks/task-configuration.html#skip-if), [`sources`](#sources), [`outputs`](#outputs), [`watch`](#watch), [`cache`](/tasks/task-configuration.html#cache)                                                                                                                |
| [执行](#execution) | [`timeout`](#timeout)、[`retry`](/tasks/task-configuration.html#retry)、[`shard`](/tasks/task-configuration.html#shard)、[`lock`](#lock)、[`raw`](#raw)、[`interactive`](#interactive) |
| [Output](#output-properties)                              | [`output`](#output), [`quiet`](#quiet), [`silent`](#silent)                                                                                                                                                                                                                          |
| [Sandbox](#sandbox)                                       | `deny_all`, `deny_read`, `deny_write`, `deny_net`, `deny_env`, `deny_unix`, `allow_read`, `allow_write`, `allow_net`, `allow_unix`, `allow_env`, `pass_through_env`                                                                                                                  |
| [Deprecated](#deprecated)                                 | [`rust_cache`](/tasks/task-configuration.html#rust-cache)                                                                                                                                                                                                                            |

本页其余部分介绍 [`[task_config]` 选项](#task-config-options)、[相关参考](#related-reference)和[设置](#settings)。

### 文件任务头 {#file-task-headers}

文件任务中的 `#MISE` 文件头接受与 `[tasks.<name>]` 表相同的属性和值，并遵循以下规则：

- 文件头中的 `run`、`run_windows`、`file` 和 `usage` 不生效（脚本就是命令，参数通过 `#USAGE` 行定义），mise 会发出警告并忽略它们。
- 文件头中的值类型错误时，会发出警告并跳过该属性，避免一个有问题的脚本阻止其他任务加载。
- 但 `confirm`、`lock`、`cache`、`extends`、`deny_*` 或 `allow_*` 的值无效时会报错，以免拼写错误导致丢失确认提示、锁或沙箱限制（包括 `cache.sandbox` 和启用相应禁止项的允许列表）。
- 如果文件头中的某一行不是有效的 TOML，例如没有值的 `#MISE deny_net=`，则无论涉及哪个属性都会报错。

## Command

### `run`

类型：`string | (string | { task: string, args?: string[], env?: { [key]: string } } | { tasks: string[] } | { parallel: string[] })[]`。

要运行的命令。字符串表示运行一个脚本；数组中的条目按顺序运行，遇到第一个失败项时停止。

```mise-toml
[tasks.test]
run = "cargo test"

[tasks.ci]
run = ["cargo fmt --check", "cargo clippy", "cargo test"]
```

数组条目也可以运行其他任务。`{ task = "name" }` 运行一个任务，可选传 `args` 和 `env`。`{ tasks = [...] }` 则并行运行多个任务。每个被引用的任务都会连同自身的依赖一起运行。关于这些步骤和 `depends` 在调度及 `mise tasks deps` 中的差异，请参见[按顺序运行步骤](/tasks/architecture.html#run-steps-in-order)。

```mise-toml
[tasks.release]
run = [
  { task = "build", args = ["--release"], env = { RUSTFLAGS = "-C opt-level=3" } },
  { tasks = ["test", "lint"] }, # 并行运行
  "./scripts/publish.sh",
]
```

运行步骤不会改变[默认输出样式](/tasks/running-tasks.html#output-in-run-groups)，因此在这里并行运行的任务可能会打印没有标签的行。

`{ parallel = [...] }` 可并行运行内联脚本，无须为每个脚本单独定义任务：

```mise-toml
[tasks.check]
run = [
  { parallel = ["cargo fmt --check", "cargo clippy"] },
  { parallel = ["cargo test", "cargo doc"] },
]
```

各并行脚本继承任务的目录、`env`、`tools`、`shell`、`secrets`、[`usage`](#usage) 值和 [`cache.sandbox`](/tasks/caching.html#cache-sandbox)，并共用任务的 `sources` 检查和缓存条目。采用带标签的输出样式时，脚本会以数字编号标记（例如 `[check#1]`）。并发数受 [`jobs`](/configuration/settings.html#jobs) 限制。除非设置了 `--continue-on-error`，否则一旦有脚本失败，所有脚本都会停止。没有 `usage` 规范的任务不会向并行脚本追加额外的 CLI 参数。

任务可以用 [`file`](#file) 替代 `run`、通过 [`extends`](#extends) 从模板继承 `run`，或省略 `run`，只使用 `depends` 或 `daemons`。只需 `run` 的任务可以写成一行，例如 `tasks.lint = "eslint ."` 或 `tasks.ci = ["cargo fmt --check", "cargo test"]`。

### `run_windows`

类型：与 [`run`](#run) 相同。

在 Windows 上，mise 会运行此项，而不是 `run`。它接受与 `run` 相同的格式；未设置时，Windows 会运行 `run`。

将其设为空列表可让 Windows 跳过此任务：

```mise-toml
[tasks.enable-linger]
run = "loginctl enable-linger"
run_windows = []
```

```mise-toml
[tasks.build]
run = "cargo build"
run_windows = "cargo build --features windows"
```

文件任务不支持 `run_windows`；如何为脚本提供 Windows 版本，请参阅 [Windows](/tasks/file-tasks.html#windows)。

### `file`

类型：`string`。

运行脚本文件，而不是内联的 `run` 命令。mise 会以任务的配置根目录为基准解析相对路径；对于
`~/src/myproj/.config/mise.toml`，该目录为 `~/src/myproj`，也是默认的 [`dir`](#dir)。路径支持 Tera 模板。

```toml
[tasks.release]
description = "Cut a new release"
file = "scripts/release.sh"
```

`file` 也接受 HTTP(S) URL 和 [`git::` URL](/tasks/task-discovery.html#git-url-syntax)。缓存与安全说明见[远程任务](/tasks/toml-tasks.html#remote-tasks)。

### `shell`

类型：`string`。默认值：如果设置了 [`task_config.shell`](#task_config.shell)，则使用该值，否则使用 [`unix_default_inline_shell_args`](/configuration/settings.html#unix_default_inline_shell_args) 或 [`windows_default_inline_shell_args`](/configuration/settings.html#windows_default_inline_shell_args) 设置。

运行任务 `run` 脚本的解释器命令及其参数：

```mise-toml
[tasks.lint]
shell = "bash -c"
run = "[[ -f Cargo.lock ]] && cargo clippy"
```

`run` 脚本首行的 [shebang](/tasks/toml-tasks.html#shell-shebang) 也可选择解释器，并让编辑器正确高亮脚本。

`shell = "mise"` 使用 mise 的[内置 Shell](/tasks/builtin-shell.html) <Badge type="warning" text="实验性" /> 运行脚本。它支持 `sh` 的部分语法，自带 `rm`、`cp` 和 `mkdir`，无须 bash 即可在 Windows、macOS 和 Linux 上以相同的方式运行。

当 Shell 为 PowerShell（`pwsh` 或 `powershell`）时，mise 会传入 `-NoProfile`，不加载 PowerShell 配置文件，与 `sh -c` 的非交互行为一致。
这样可以避免修改 `PATH` 的配置（例如 mise 激活片段）覆盖任务所用的工具。如果任务依赖配置文件，请将
[`windows_powershell_no_profile`](/configuration/settings.html#windows_powershell_no_profile)
设为 `false`。

mise 会直接运行可执行文件，因此只有在 mise 自行启动解释器时，`shell` 才适用于文件任务或 `file` 脚本，例如 Windows 上的脚本，
或设置了
[`use_file_shell_for_executable_tasks`](/configuration/settings.html#use_file_shell_for_executable_tasks)
为 `true` 时。

### `dir`

类型：`string`。默认值：如果设置了 [`task_config.dir`](#task_config.dir)，则使用该值，否则使用项目目录 <code v-pre>{{ config_root }}</code>（对于 `~/src/myproj/.config/mise.toml`，即 `~/src/myproj`）。

任务运行的目录。此值支持 Tera 模板。将它设为
<code v-pre>{{ cwd }}</code>，即可在运行 mise 时所在的目录中执行任务：

```mise-toml
[tasks.test]
dir = "{{ cwd }}"
run = "cargo test"
```

运行 mise 时所在的目录也会通过 `MISE_ORIGINAL_CWD` 提供给每个任务。

### `usage`

类型：`string`。

用于声明任务参数和标志的 [usage 规范](/tasks/task-arguments.html)。mise 会解析这些声明，在 `--help` 和补全中显示它们，
并将每个值作为 `$usage_<name>` 和 <code v-pre>{{ usage.name }}</code> 提供。文件任务则通过 `#USAGE` 注释行声明参数。

```mise-toml
[tasks.test]
usage = '''
arg "<file>" help="要测试的文件" default="src/main.rs"
'''
run = 'cargo test ${usage_file?}'
```

参数或标志可以通过 `env="..."` 从环境变量获取值；详见[环境变量绑定](/tasks/task-arguments.html#environment-variable-backing)。

### `raw_args`

类型：`bool`。默认值：`false`。

设为 `true` 时，mise 完全不解析任务参数。所有参数（包括 `--help` 和 `-h`）都会原样传给命令。适用于包装了自带参数解析器的工具，
例如 `next build`、Django 的 `manage.py`，或使用 `argparse` 的 Python 脚本：

```mise-toml
[tasks.manage]
raw_args = true
run = "python manage.py"
```

```sh
mise run manage --help          # forwarded to manage.py
mise run manage migrate --fake  # every flag reaches manage.py unchanged
```

未启用 `raw_args` 时，mise 会用任务自身的帮助信息响应 `--help`。单次运行时，也可使用 `mise run task -- --help`，让 `--help` 和 `-h` 跳过
mise 的参数解析器。分隔符后的参数属于任务，因此 `mise run task -- -- --help` 会转发 `-- --help`。

### `extends`

类型：`string`。

要继承属性的[任务模板](/tasks/templates.html)名称。任务中设置的属性会依照[合并规则](/tasks/templates.html#merge-semantics)覆盖模板中的属性。

```mise-toml
[task_templates."python:test"]
run = "uv run pytest"
tools = { python = "3.14", uv = "latest" }

[tasks.test]
extends = "python:test"
env = { PYTHONPATH = "src" }
```

文件任务通过 `#MISE extends="python:test"` 指定模板。

<a id="description-and-visibility"></a>

## 说明与可见性

### `description`

类型：`string`。

会显示在 `mise tasks ls`、`mise run` 选择器、任务的 `--help` 和 Shell 补全中。

```mise-toml
[tasks.build]
description = "构建 CLI"
run = "cargo build"
```

### `alias`

类型：`string | string[]`。

运行该任务的其他名称：

```mise-toml
[tasks.build]
alias = "b" # mise run b
run = "cargo build"
```

任务名称优先于别名。因此，如果存在名为 `b` 的任务，`mise run b` 会运行该任务，即使别名来自父目录的配置也是如此。

### `tags`

类型：`string | string[]`。

用于说明任务类别的标签词，例如 `build`、`test`、`lint`、`format` 或 `slow`。`mise run --tag lint` 会运行所有带有 `lint` 标签的任务，`mise tasks ls --tag lint` 会列出这些任务，而 `mise tasks ls --json` 会在每项任务中包含 `tags`，让 CI 脚本和其他工具无需从任务名称猜测即可找到项目检查项。

```mise-toml
[tasks."lint:eslint"]
tags = "lint"
run = "eslint ."

[tasks."test:e2e"]
tags = ["test", "slow"]
run = "./e2e/run"
```

mise 不会为任何标签指定内置含义。文件任务可通过 `#MISE tags=["test"]` 设置标签；[任务模板](/tasks/templates.html)会将自身标签附加到每个继承该模板的任务。参见[按标签选择任务](/tasks/running-tasks.html#select-tasks-by-tag)。

### `hide`

类型：`bool`。默认值：`false`。

从帮助输出、补全和 `mise tasks ls` 中隐藏任务，例如用于内部任务或已弃用的任务。`mise tasks ls --hidden` 会列出隐藏任务，
`mise run` 仍可运行它们。

```mise-toml
[tasks.internal]
hide = true
run = "echo my internal task"
```

### `confirm`

类型：`string | { message: string, default?: "yes" | "no", yes?: string, no?: string }`。

在任务自身命令运行前显示的确认提示，适用于具有破坏性或运行时间较长的任务。此时任务的 [`depends`](#depends) 已运行。
若要先询问再运行依赖项，请在依赖任务本身设置 `confirm`，或将它们作为 `run = [{ task = "..." }]` 步骤运行，这些步骤会在提示之后执行。

```mise-toml
[tasks.deploy]
confirm = { message = "Deploy to production?", yes = "Deploy", no = "Cancel", default = "no" }
run = "./deploy.sh"
```

`yes` 和 `no` 可更改两个选项的标签，`default` 设置默认选项（未指定时为 `yes`）。通过管道输入的回答
（`echo y | mise run deploy`）仍接受 `y` 和 `n`。设置 `mise --yes` 或 `MISE_YES=1` 可跳过确认。没有可供提问的终端且未通过管道提供答案时，任务会失败。

提示内容和选项标签支持 Tera 模板，也可以使用任务参数：

```mise-toml
[tasks.deploy]
usage = '''
arg "<environment>" help="Environment to deploy to"
flag "--force" help="Force deployment"
'''
confirm = "Deploy to {{ usage.environment }}?{% if usage.force %} (forced){% endif %}"
run = "./deploy.sh ${usage_environment}"
```

<a id="ordering"></a>

## 执行顺序

关于 mise 如何调度任务、为共享的前置任务去重和检查依赖图，请参见[依赖和执行顺序](/tasks/architecture.html)。

### `depends`

类型：`string | (string | string[] | { task?: string, tag?: string | string[], args?: string[], env?: { [key]: string }, optional?: bool })[]`（表条目必须指定 `task`、`tag` 或同时指定两者）。

当前任务运行之前必须成功完成的任务。每个条目可以是任务名、别名或 `lint:*` 等[模式](/tasks/running-tasks.html#wildcards)，可选择携带参数。可以写成单个字符串（`"build --release"`）、数组（`["build", "--release"]`）或表（`{ task = "build", args = ["--release"] }`）。在 monorepo 中使用 `//path:task` 或 `^task` 名称，参见 [Monorepo 任务](/tasks/monorepo.html)和[上游任务依赖](/tasks/workspace-graph.html#upstream-task-dependencies)。

```mise-toml
[tasks.build]
run = "cargo build"

[tasks.test]
depends = ["build", "lint:*"]
run = "cargo test"
```

只有任务名、参数和 `env` 完全一致时，两个条目才会共用一次运行。要对不同依赖方的调用去重，请为每个引用传入相同的参数（例如 `depends = ['build {% if usage.release %}--release{% endif %}']`）。参见 [mise 如何调度一次运行](/tasks/architecture.html#how-mise-schedules-a-run)。

#### 向依赖任务传递环境变量

可通过 `VAR=value` 前缀或 `env` 表为单个依赖任务设置变量。这些变量只对该依赖生效，不会传递给当前任务或其他依赖：

```mise-toml
[tasks.test]
depends = [
  "NODE_ENV=test setup",
  { task = "build", args = ["--release"], env = { RUSTFLAGS = "-C opt-level=3" } },
]
run = "npm test"
```

当前任务负责渲染这些值中的模板，依赖任务按文本接收结果。例如，<code v-pre>"{{ cwd }}"</code> 解析为目录名，即使目录名看起来像模板，也不会再次解析。`run` 条目的 `env`，以及任务传给其 `run` 条目所启动任务的环境，也遵循这一规则。`VAR=value` 前缀或条目的 `env` 表中的 `$VAR` 引用只会展开一次，由接收它们的任务展开。

#### 向依赖任务传递父任务参数

使用 <code v-pre>{{ usage.name }}</code> 模板将当前任务的参数转发给依赖任务。两个任务都需要用 `usage` 规范声明各自接受的参数：

```mise-toml
[tasks.build]
usage = 'arg "<app>"'
run = 'echo "building {{ usage.app }}"'

[tasks.deploy]
usage = 'arg "<app>"'
depends = [{ task = "build", args = ["{{ usage.app }}"] }]
run = 'echo "deploying {{ usage.app }}"'
```

`mise run deploy myapp` 会将 `myapp` 同时传给 `deploy` 和它的 `build` 依赖。字符串格式
（<code v-pre>depends = ["build {{ usage.app }}"]</code>）也可使用，标志参数同理
（<code v-pre>args = ["--target", "{{ usage.target }}"]</code>）。调用链中的每个任务都可以将自己解析后的参数转发给依赖任务。

#### 可选依赖项

在表条目中设置 `optional = true` 后，匹配到的任务存在时会运行；名称或模式未匹配到任务时不会失败。但无效模式仍会报错。

```toml
[tasks.test]
depends = [
  { task = "//...:test", optional = true },
  { task = "//...:test:*", optional = true },
]
```

#### 按标签添加依赖 {#dependencies-by-tag}

在表条目中使用 `tag`，可以依赖已加载配置中带有相应[标签](#tags)的所有任务，无论任务叫什么。mise 不会加载 monorepo 中的其他项目来查找带该标签的任务。远程任务只读取 `mise.toml` 条目中的标签，文件的 `#MISE` 文件头不参与。使用列表时，只要任务带有其中任一标签就会选中。

```toml
[tasks.clippy]
tags = "lint"
run = "cargo clippy"

[tasks.shellcheck]
tags = "lint"
run = "shellcheck scripts/*.sh"

[tasks.ci]
depends = [{ tag = "lint" }, { tag = ["test", "slow"] }]
```

同时指定 `task` 时，条目只保留任务名匹配且带有该标签的任务，效果类似于 `mise run --tag lint 'check:*'`。未选中任何任务时会失败，除非设置 `optional = true`。任务自身不会成为依赖，因此标签为 `lint` 的任务也可以设置 `{ tag = "lint" }`。`tag` 同样适用于 [`depends_post`](/tasks/task-configuration.html#depends-post) 和 [`wait_for`](/tasks/task-configuration.html#wait-for)。

### `depends_post`

类型：与 [`depends`](#depends) 相同。

在当前任务完成后运行的任务，条目形式与 [`depends`](#depends) 相同（支持参数、环境变量、标签和 `optional`）：

```mise-toml
[tasks.test]
run = "npm test"
depends_post = ["stop-services"]
```

只要当前任务已经启动，无论成功还是失败都会运行后置依赖。如果当前任务的某项 `depends` 先失败，后置依赖就会被跳过。后置依赖自身的 `depends` 也会等待当前任务。如果其中一项失败，除非设置了 `--continue-on-error`，否则会跳过该后置依赖（参见[任务失败时](/tasks/running-tasks.html#when-a-task-fails)）。同时列在 `depends` 和 `depends_post` 中的任务会运行两次，分别在当前任务前后各一次。参见 [`depends_post`](/tasks/architecture.html#depends-post)。

### `wait_for`

类型：与 [`depends`](#depends) 相同。

等待列出的任务完成后再运行，但不将它们添加到本次运行中。条目形式（`args`、`env`、`tag`、`optional`）与 [`depends`](#depends) 相同。参见 [`wait_for`](/tasks/architecture.html#wait-for)。

```mise-toml
[tasks.lint]
wait_for = ["render"] # render 会写入 JS 文件；如果它正在运行，就等待它完成
run = "eslint ."
```

匹配方式取决于条目指定的内容：

- `wait_for = ["setup"]` 按名称匹配 `setup`，不考虑参数或环境（包括通过 `depends = ["DEBUG=1 setup"]` 启动的 `setup`）。
- `wait_for = ["setup arg1"]` 或 `wait_for = ["DEBUG=1 setup"]` 只会匹配使用完全相同参数或环境变量运行的 `setup`。
- 使用 `optional = true` 可允许名称或模式不匹配任何已配置的任务。

### `daemons` <Badge type="warning" text="experimental" />

类型：`bool | string | { name: string, stop?: "after" } | (string | { name: string, stop?: "after" })[]`。默认值：`false`。

任务启动前必须已经运行并就绪的[项目守护进程](/daemons.html#tasks-that-require-daemons)。需要 pitchfork 2.25.0 或更高版本。可以传入单个名称（`"postgres"`）、由名称或 `{ name, stop = "after" }` 表组成的列表、表示项目配置中所有守护进程的 `true`，或表示不需要守护进程的 `false`：

```mise-toml
[daemons]
postgres = "18"

[tasks.test]
daemons = "postgres"
run = "npm test"
```

生命周期规则和 `stop = "after"` 示例参见[任务前启动守护进程](/daemons.html#tasks-that-require-daemons)及[运行结束后停止守护进程](/daemons.html#stop-after-the-run)。

名称必须匹配任务自身项目的配置层级中的 `[daemons]` 条目（或[共享守护进程](/daemons/sharing.html#use-a-daemon-from-another-project)）。在 monorepo 中，其他项目的依赖任务会在其所属项目而非调用方项目的配置中解析名称。未知名称会使运行失败。`--skip-deps` 和 `task.skip_depends` 会跳过守护进程启动。`--dry-run` 会验证名称和实验性设置，但不启动守护进程。安全模式会阻止任务启动守护进程。通过 `run = [{ task = "..." }]` 调用的子任务不会启动自身的 `daemons`，请在直接调用的任务上声明它们。

<a id="environment-and-tools"></a>

## 环境与工具

### `mise_env`

类型：`string`。

为此任务提供 `env`、`vars` 和 `tools` 的文件所属的[配置环境](/configuration/environments.html)，运行任务时无须再传入 `-E`：

```mise-toml [mise.toml]
[tasks.test]
mise_env = "test"
run = "rspec"
```

```mise-toml [mise.test.toml]
[env]
RAILS_ENV = "test"

[tools]
ruby = "3.4"
```

`mise run test` 为 `run` 和 `skip_if` 提供与 `mise -E test run test` 相同的环境，包括 `MISE_ENV=test`。多个环境用逗号分隔，例如 `"ci,test"`。该值不支持模板。与使用 `-E` 一样，在项目根目录运行的 monorepo 任务（从该目录使用 `dir = "{{cwd}}"`）从当前目录的配置获取 `env` 和 `vars`，从自身配置获取工具。

`mise_env` 会替换通过 `-E` 或 `MISE_ENV` 选择的所有环境。它仅作用于设置它的任务，[`depends`](#depends) 及其他任务保留各自的环境。它不会改变有哪些任务或如何定义它们，因此不会应用 `mise.test.toml` 中的任务及 `[settings]`，也不会应用其中 [`[tool_alias]`](/dev-tools/aliases.html) 的 `backend`。工具名称代表哪个后端，对所有任务都由本次调用决定。

在任务的 [`env`](#env) 中设置 `MISE_ENV` 效果不同。此时已选定配置文件，因此该值只会传给命令及由它启动的 `mise`。

对于文件任务，请在脚本的 `#MISE` 文件头中设置。如果改为通过 `[tasks.<name>]` 块将其添加到文件任务，`run`、`skip_if` 和 `dir` 会使用它，但在加载脚本时渲染的字段（例如 `description` 和 `sources`）仍会使用本次调用的值。

### `env`

类型：`{ [key]: string | int | bool | directive }`，使用与顶层 [`[env]`](/environments/) 相同的值形式，包括 `{ required = true }` 等指令表和 `_.file` 或 `_.path` 指令。

此任务命令使用的环境变量。它们不会传给 `depends` 任务。通过 `run` 启动的任务（例如下例中的 `mise run other-task`）
会像任何子进程一样继承这些变量。

```mise-toml
[tasks.test]
env.TEST_ENV_VAR = "ABC"
run = [
  "echo $TEST_ENV_VAR",
  "mise run other-task",
]
```

值可以通过 <code v-pre>{{ secrets.NAME }}</code> 引用密钥
<Badge type="warning" text="experimental" />。任务启动时 mise 会合成该值，并将此引用视为授予当前任务访问该密钥的权限。详见
[组合值](/environments/secrets/fnox.html#compose-values)。如需在任务输出中隐藏值，请参阅[隐藏敏感值](/environments/secrets/#redaction)。

### `vars` {#task-vars}

类型：`{ [key]: string | int | bool | directive }`。

mise 渲染此任务时，可通过 <code v-pre>{{ vars.NAME }}</code> 使用这些值。顶层 [`[vars]`](/configuration/vars.html) 对所有任务可用；
任务本地值会覆盖顶层值以及从任务模板继承的变量。vars 不会导出为环境变量；若要让任务进程读取某个值，请使用 [`env`](#env)。

```mise-toml
[vars]
mode = "headless"

[tasks.test]
vars = { mode = "headed" }
run = "echo --mode={{ vars.mode }}"
```

`mise run test` 会输出 `--mode=headed`。除非其他任务另行覆盖，否则仍使用配置值 `headless`。

覆盖值会应用于任务模板字段中的引用，包括继承的字段，但不会重新计算加载配置时已经解析的顶层 vars。示例见
[变量解析](/configuration/vars.html#what-a-task-local-var-can-change)；若要让不同任务使用不同值来共享命令，请参阅
[任务模板变量](/tasks/templates.html#parameterizing-a-template-with-vars)。值指令见[配置变量](/configuration/vars.html#value-directives)。

### `secrets` <Badge type="warning" text="experimental" />

类型：`string | string[]`。

此任务启动时可从项目的[密钥来源](/environments/secrets/fnox.html)（`[secrets.fnox]`）获取的密钥键。只有此任务能获取它们；依赖、后置依赖以及
`run = [{ task = "..." }]` 子任务只会收到各自列表中指定的密钥。

```mise-toml
[secrets.fnox]

[tasks.deploy]
secrets = ["DEPLOY_KEY", "DATABASE_URL"]
run = "./deploy.sh"
```

`secrets` 需要 mise 2026.10.4 或更新版本。如果有旧客户端读取配置，请设置 `min_version = "2026.10.4"`。

mise 会从任务输出中隐藏这些值，并对该任务忽略 `--raw`。如果 mise 在终端中运行，且希望任务直接使用该终端，可在任务本身设置
[`raw`](#raw) 或 [`interactive`](#interactive)；此时任务输出不会被隐藏。接收密钥的任务会跳过[制品缓存](/tasks/caching.html)，
因为缓存日志或输出可能包含密钥，但新鲜度检查仍会进行。

任务模板和 `monorepo.task_defaults` 中不能使用 `secrets`。远程任务，以及由钩子、`watch_files`、守护进程或 `mise bootstrap` 启动的任务也无法使用它。要为远程任务单次授予密钥，可使用 `mise run --secrets KEY` 或 `mise run --secrets-all`。

### `tools`

类型：`{ [key]: string | { version | path | prefix | ref: string, ...tool options } }`。

仅为此任务安装并启用的工具，不会应用于其依赖任务。

```mise-toml
[tasks.build]
tools.rust = "1.95"
run = "cargo build"
```

表中必须且只能设置 `version`、`path`、`prefix` 或 `ref` 之一，并可像 [`[tools]`](/dev-tools/) 一样添加工具选项。

运行 [`mise lock`](/dev-tools/mise-lock.html) 可解析任务工具并将结果写入所属配置的锁文件。该命令只读取任务定义，不会运行任务或安装工具。

运行 `mise install --include-task-tools` 可安装当前范围内所有任务所需的工具，而不运行任何任务。可用它准备 CI 缓存或容器镜像；添加 `--monorepo` 可包含所有已配置的 monorepo 根目录。

### `enable_tools`

类型：`string[]`。

运行任务时只使用配置中的这些工具，不使用 `[tools]` 中的全部工具。其他工具不会出现在任务的 `PATH` 上，也不会计入[缓存键](/tasks/caching.html#what-goes-into-the-cache-key)，因此任务不使用的工具发布新版本时，缓存结果仍然有效。定义任务的文件本身也会计入缓存键，所以应将工具版本放在另一个文件中，例如 `conf.d` 文件或 `.tool-versions`。

```mise-toml
[tools]
go = "1.25"
shellcheck = "0.11.0"

[tasks.lint-shell]
enable_tools = ["shellcheck"]
run = "shellcheck scripts/*.sh"
```

版本仍来自 `[tools]`。任务自身的 [`tools`](#tools)（包括其 [`matrix`](/tasks/task-configuration.html#matrix) 中的工具）始终包含在内，通过 `mise run --tool` 指定的工具也一样，在此指定的版本会覆盖配置中的版本。工具名必须与 `[tools]` 中的写法一致，例如 `shellcheck` 无法匹配列为 `aqua:koalaman/shellcheck` 的工具。若名称没有匹配项，mise 会发出警告。其他名称匹配规则与 [`enable_tools` 设置](/configuration/settings.html#enable_tools)相同，此选项会进一步缩小范围，已被该设置排除的工具仍会排除。还必须列出其他后端运行所需的工具，例如 `npm:prettier` 需要的 `node`。此选项不影响任务的依赖。

限制只针对 mise 添加到任务 `PATH` 中的工具。原本就在 mise 继承的 `PATH` 上，或通过 mise 垫片可访问的工具仍能运行，也不会计入缓存键。

### `matrix` <Badge type="warning" text="实验性" />

类型：`{ [tool]: string[] }`。

针对这些工具版本的每种组合分别运行一次任务。每次运行都使用任务的 `tools`，并替换为该组合指定的版本。

```mise-toml
[tasks.test]
run = "npm test"
matrix = { node = ["20", "22", "24"] }
```

关于各组合如何运行、如何缓存以及如何为每个组合启动一个 CI 作业，参见[矩阵运行](/tasks/matrix.html)。

<a id="skipping-work"></a>

## 跳过工作

### `skip_if`

类型：`string`。

mise 会在任务运行前执行的 Shell 命令。如果命令以 0 退出，mise 会跳过任务、打印 `skip_if condition met, skipping`，并将任务视为成功；
其他退出状态则会继续运行任务。可用于依赖文件未记录状态的操作，例如检查另一项工具是否已配置：

```mise-toml
[tasks.setup]
skip_if = "examplectl workspace show"
run = "examplectl workspace init"
```

该命令会在任务目录中使用任务的 Shell、环境和沙箱运行，时间在 [`depends`](#depends) 之后、[`confirm`](#confirm) 之前。
其输出会被丢弃，也不会接收 stdin，因此无法进行交互提示。它不会获得任务的 [`secrets`](/tasks/task-configuration.html#secrets)，因为 mise 只会为实际运行的任务解析密钥。
命令无法启动、超时（与任务共用 [`timeout`](#timeout)）或被信号终止时，任务会失败。与 `confirm` 一样，它支持 Tera 模板和任务参数；文件任务可使用
`#MISE skip_if="..."`。`mise run --force` 会跳过此检查直接运行任务，`mise run --dry-run` 则只打印命令而不执行。

被跳过的任务不算已完成工作，因此其依赖任务即使 [`sources`](#sources) 仍是最新状态也会跳过。若缺少某项内容时应让任务失败而非跳过，
请在 `run` 中检查，例如
`examplectl auth status || { echo "run examplectl login first" >&2; exit 1; }`.

### `sources`

类型：`string | string[]`。

任务读取的文件的路径或 glob 模式，用于新鲜度检查、[制品缓存](/tasks/caching.html)、[`mise watch`](/cli/watch.html)、[`mise run --affected`](/tasks/workspace-graph.html#affected-tasks) 和 [`task_source_files()`](/templates.html#task-source-files)。关于新鲜度规则、基于哈希的检查和 `--force`，参见[什么情况下任务会过期](/tasks/caching.html#what-makes-a-task-stale)。

```mise-toml
[tasks.build]
run = "cargo build"
sources = ["Cargo.toml", "src/**/*.rs"]
outputs = ["target/debug/mycli"]
```

条目接受 glob 模式（`src/**/*.rs`）和花括号备选项（`src/**/*.{js,ts}`）。模式匹配不到文件时，mise 会打印警告。请尽量缩小匹配范围，避免新鲜度检查扫描大型目录。

相对路径以任务的 [`dir`](#dir)（未设置时为配置根目录）为起点，可用 `..` 访问上级文件：

```mise-toml
[tasks.build]
dir = "packages/web"
run = "npm run build"
sources = ["src/**/*.ts", "../../node_modules/**"]
outputs = ["dist"]
```

`sources` 和 `outputs` 可以使用任务已解析的 [`usage`](#usage) 参数，在检查新鲜度或缓存之前完成渲染：

```mise-toml
[tasks.compile]
usage = 'arg "<target>"'
run = "compile {{ usage.target }} --output dist/{{ usage.target }}"
sources = ["src/{{ usage.target }}/**"]
outputs = ["dist/{{ usage.target }}"]
```

条目可通过 `@group:<name>`（[`task_config.input_groups`](#task_config.input_groups)）引用具名分组，[`task_config.global_inputs`](#task_config.global_inputs) 则为配置根目录下的每个任务添加模式。

#### 上游项目的源文件 {#upstream-sources}

在[工作区项目图](/tasks/workspace-graph.html)中，为 glob 模式加上 `^` 前缀（或使用 `!^` 排除），即可将其应用于当前任务所属项目依赖的所有上游项目。参见[上游源文件](/tasks/workspace-graph.html#upstream-sources)。

`mise run --affected` 使用 gitignore 规则将更改的文件与 `sources` 匹配。在 monorepo 根目录中，`go.mod` 等不带路径的名称可匹配任意子目录中的文件，而 `./go.mod`（或在项目中使用 `../../go.mod`）只匹配指定的那个文件。

<a id="excluding-sources"></a>

#### 排除源

`sources` 中以 `!` 开头的条目会被排除，遵循 gitignore、watchexec 和 rsync 的惯例。排除项会影响新鲜度检查、
`task_source_files()` 的结果以及 `mise watch` 监视的文件。

```mise-toml
[tasks.build]
sources = ["src/**/*.ts", "!src/**/*.test.ts", "!src/**/*.spec.ts", "tsconfig.json"]
run = "npm run build"
```

mise 会按顺序检查条目，以最后一个匹配项为准，因此后续条目可以重新包含先前由 `!` 排除的文件。例如，
`["src/**/*.ts", "!src/**/*.test.ts", "src/keep.test.ts"]` 会排除除 `src/keep.test.ts` 以外的所有 `*.test.ts` 文件。
若要匹配以 `!` 开头的字面路径，请将其转义为 `\!`（在 TOML 基本字符串中写作 `"\\!important.txt"`）。

为加快新鲜度检查，如果某个目录中不可能有源文件，mise 就不会进入该目录。例如，目录不匹配模式开头的某一部分（`packages/*/src/**/*` 模式下的 `packages/*/node_modules`），或者被以 `/**` 结尾的 `!` 条目排除（`!**/node_modules/**`），或被 [`!@gitignore`](#excluding-files-git-ignores) 忽略。此优化采用保守策略，只要 `!` 条目之后有任何正向匹配条目，即使与之无关，也会取消跳过。`task_source_files()` 仍会遍历已排除的目录。不以 `/**` 结尾的条目（例如 `!**/node_modules`）仅排除直接匹配的路径，其下的文件仍可能是源文件，因此 mise 仍会遍历。

#### 排除 Git 忽略的文件 {#excluding-files-git-ignores}

`!@gitignore` 条目会从前面各条目匹配到的文件中排除被 Git 忽略的内容，例如已安装的依赖、构建输出和编辑器缓存。与 `!` 模式一样，它按顺序计算，后续条目可以重新包含已忽略的路径。一个任务忽略的输出是另一个任务的输入时，这一点尤其重要：

```mise-toml
[tasks.build]
sources = ["pkg/**", "!@gitignore", "pkg/dist/**"]
run = "npm run build"
```

在这里，`pkg/` 下的文件只要未被 Git 忽略就是源文件。即使 `.gitignore` 列出了 `dist/`，`pkg/dist/` 下的每个文件仍是源文件。Git 跟踪的文件即使匹配了忽略规则，也依然是源文件。对 [`--affected`](/tasks/running-tasks.html#affected-tasks) 而言，这还包括已删除的文件。如果任务的 `sources` 匹配它，该任务仍会受到影响。

mise 读取仓库自身的规则，包括工作树中的所有 `.gitignore` 和 `.git/info/exclude`。它不使用全局排除文件（`core.excludesFile`），因此每台机器上都会将相同的文件视为源文件。与 Git 一样，子模块内使用该子模块自己的规则和受跟踪文件。在 Git 工作树或克隆仓库中运行的任务使用相应仓库的规则，即使它位于外层仓库忽略的文件夹中也一样。`.git` 内的文件始终会被排除。在 Git 工作树之外，此条目不会排除任何内容。

如果 `!@gitignore` 后面没有正向匹配条目，mise 就会像 `git ls-files` 和 ripgrep 一样，不进入 Git 忽略的目录。因此，即使旁边有一个被忽略的大型 `node_modules` 目录，`["**/*.png", "!@gitignore"]` 仍能快速执行。包含 Git 跟踪文件的目录不视为被忽略，仍会遍历。如果在 `!@gitignore` 之后添加正向匹配条目，mise 就会重新遍历被忽略的目录，之后再排除其中的文件。可添加 `!**/node_modules/**` 来跳过大型目录。`mise watch` 本就会忽略 Git 忽略的内容，参见 [`watch`](#watch)。

#### 依赖失效

带有 `sources` 的依赖任务运行或恢复其输出时，所有依赖它的任务也会运行；详见[依赖关系](/tasks/caching.html#dependencies)。

### `outputs`

类型：`string | string[] | { auto: true }`。默认值：`{ auto = true }`。

任务创建的文件或目录，用于新鲜度检查和[制品缓存](/tasks/caching.html)。条目支持 glob 模式、花括号备选项（`dist/{client,server}/**`）、按顺序求值的 `!` 排除项，以及用 `\!` 转义开头的 `!`：

```mise-toml
[tasks.build]
run = "npm run build"
sources = ["src/**"]
outputs = ["dist", "!dist/**/*.map", "!dist/.vite/**"]
```

新鲜度检查会忽略排除的文件，制品缓存条目不会包含这些文件，从缓存恢复制品时也不会改动磁盘上的这些文件。关于 `{ auto = true }`、显式路径和 `outputs = []` 的行为，参见[输出](/tasks/caching.html#outputs)。制品缓存的输出规则参见[要求](/tasks/caching.html#requirements)。

### `watch`

类型：`{ no_vcs_ignore: bool }`。默认值：`{ no_vcs_ignore = false }`。

通过 [`mise watch`](/cli/watch.html) 运行任务的选项。默认情况下，即使 `sources` 中列出了被忽略的路径，`mise watch` 也会遵守
`.gitignore` 等版本控制系统的忽略文件。如果任务需要监视有意不纳入版本控制的生成文件，请设置 `watch.no_vcs_ignore`：

```mise-toml
[tasks.generate]
run = "process generated/output.json"
sources = ["generated/output.json"]
watch = { no_vcs_ignore = true }
```

这相当于向 watchexec 传入 `--no-vcs-ignore`。watchexec 会将忽略选项应用于整个监视进程，因此同时监视多个任务时，只要有一个任务设置此选项，
所有任务都会忽略 VCS 规则。请将 `sources` 范围控制得较小；关闭 VCS 忽略后监视大型构建、发布或依赖目录会增加大量文件系统扫描。

### `cache` <Badge type="warning" text="experimental" />

类型：`{ enabled?: bool, audit?: bool, sandbox?: bool, env?: string[], command_inputs?: string[] }`。默认值：如果设置了 [`task_config.cache`](#task_config.cache)，则使用该值，否则为 `{ enabled = false, audit = false, sandbox = false, env = [], command_inputs = [] }`。

缓存成功运行任务的输出和日志，并在相同输入再次出现时恢复。缓存要求、设置和调试方法见[任务缓存](/tasks/caching.html)；
若要在机器间共享结果，请参阅[远程任务缓存](/tasks/remote-cache.html)。

- `enabled`：存储并恢复此任务的结果。
- `env`：将其值纳入缓存键的继承环境变量名称。
- `command_inputs`：将命令输出纳入缓存键。
- `audit`：在 Linux 上搭配 `strace` 使用时，报告任务读取或写入但未列入 sources 和 outputs 的项目文件。
- `sandbox`：在 Linux 上，让任务在[根据其来源和输出推导的沙箱](/tasks/caching.html#cache-sandbox)中运行，超出范围的读写会失败。

```mise-toml
[tasks.build]
run = "npm run build"
sources = ["src/**", "package.json", "pnpm-lock.yaml"]
outputs = ["dist"]
cache = { enabled = true, env = ["NODE_ENV"], command_inputs = ["node --version"] }
```

<a id="execution"></a>

## 执行

### `timeout`

类型：`string`。默认值：未设置。

任务中每条命令的最长运行时间，使用 `30s`、`5m` 或 `1h` 等时长表示。此值支持 Tera 模板。任何命令超过时限仍未结束时，任务都会失败，
即使命令被停止后以成功状态退出也一样。时限会分别应用于 `run` 中的每个脚本条目（以及文件任务的脚本），因此包含多条命令的任务总耗时可以更长。
`{ task = ... }` 和 `{ tasks = [...] }` 步骤使用被引用任务自己的超时设置。

```mise-toml
[tasks.integration-test]
run = "./scripts/integration-test.sh"
timeout = "10m"
```

若要限制整次运行，请使用 [`mise run --timeout`](/cli/run.html) 或 [`task.timeout`](/configuration/settings.html#task.timeout) 设置。
同时设置整次运行和单个任务的时限时，取较短者；`--timeout` 优先于设置值。在 Unix 上，超时会先向任务进程发送 SIGTERM，5 秒后再发送 SIGKILL。
在 Windows 上，单任务超时会发送 Ctrl+C，并在 5 秒后结束整个进程树；这也能停止忽略 Ctrl+C 的程序，例如停在
`Terminate batch job (Y/N)?` 提示处的批处理文件。整次运行的超时会立即结束 Windows 上的进程树，但不会停止 [`raw`](#raw) 任务的进程。

### `retry` <Badge type="warning" text="实验性" />

类型：`integer`。默认值：`0`。

任务命令失败后可重新运行的次数。如果测试套件中有不稳定的测试，第二次尝试时可能会通过，从而避免 CI 作业失败：

```mise-toml
[tasks.test]
run = "cargo test"
retry = 2 # up to 3 attempts in all
```

如果任务先失败后通过，就会标记为不稳定。输出会指出第几次尝试通过，运行结束时会列出该任务，[运行报告](/tasks/running-tasks.html#run-report)中其状态为 `flaky`。不稳定任务视为通过，因此依赖它的任务会继续运行，整次运行也会成功。[`mise run --retry N`](/cli/run.html) 可在一次运行中覆盖所有任务各自的 `retry`，`--retry 0` 则关闭重试。

每次尝试都会从第一条命令开始重新运行任务的全部命令，使用相同的环境、密钥和 [`lock`](#lock)。任务的 [`timeout`](#timeout) 会在每次尝试时对命令重新计时，命令超时视为失败，会触发重试。依赖此任务的任务会等待其最后一次尝试完成。由于重试发生在同一次运行中，[`mise run --timeout`](/cli/run.html) 限制的是所有尝试的总时间。

以下情况下，mise 不会重试任务：

- 任务被中止，例如按下 Ctrl-C、达到 `mise run --timeout` 限制，或其他任务失败导致整个运行正在停止（未指定 `--continue-on-error`）。
- 任务是 [`interactive`](#interactive) 类型，终端前的用户能看到失败并自行重试。
- 任务的 `run` 通过 `{ task = ... }`、`{ tasks = [...] }` 或 `{ parallel = [...] }` 条目启动其他任务。被启动的任务按各自的 `retry` 重试，`parallel` 脚本按所属任务的 `retry` 重试。

[`raw`](#raw) 任务会重试，输出直接发送到终端。设置了 [`cache`](/tasks/task-configuration.html#cache) 的任务在某次尝试通过后会保存结果，并且像首次通过时一样只保存该次尝试的输出。本次运行的[任务日志](/tasks/running-tasks.html#read-the-output-of-the-last-run)会保留每次尝试的输出。

### `shard` <Badge type="warning" text="实验性" />

类型：`string | string[]`。默认值：`[]`。

[`mise run --shard K/N`](/tasks/running-tasks.html#sharding) 要在 N 个 CI 作业间拆分的文件。模式与 [`sources`](#sources) 一样相对于任务目录匹配，以 `!` 开头的模式会排除文件。每个分片的任务通过 `MISE_SHARD_FILES` 接收其文件，每行一个：

```mise-toml
[tasks.test]
shard = ["tests/**/*.test.ts", "!tests/fixtures/**"]
run = "vitest run $MISE_SHARD_FILES"
```

未指定 `--shard` 时，任务照常运行，也不会设置 `MISE_SHARD_FILES`。不加引号的 `$MISE_SHARD_FILES` 也会按空格拆分。对于可能包含空格的路径，参见[将任务拆分到多个 CI 作业](/tasks/running-tasks.html#sharding)。

### `lock`

类型：`bool | string | { name, count?, if_pool? } | (string | { name, count?, if_pool? })[]`。默认值：未设置。

任务运行命令期间持有的资源锁。如果某次运行需要的锁正被另一次运行持有，它会等待锁释放，让共享资源的任务依次执行，避免冲突。多个代理或终端在不同工作树中同时运行相同任务时，这项功能尤其有用。

```mise-toml
[tasks.test]
run = "pytest"
lock = "test-db"

[tasks."e2e:ios"]
run = "./scripts/e2e-ios.sh"
lock = ["ios-simulator", "test-db"]

[tasks.migrate]
run = "./scripts/migrate.sh"
lock = true
```

- 某个名称会在本机所有项目中被使用该名称的任务间共享。请使用具体名称，例如 `shop-test-db`，而不是 `db`。
- 锁名称可以使用[模板](/templates.html)，例如 <code v-pre>lock = "{{config_root}}/package-lock.json"</code> 会只在该项目的任务间共享，而不是在机器上的所有项目间共享。
- 设为 `true` 时，同一仓库的所有 worktree 中，同一任务同时只能运行一次。其他仓库中的同名任务不受影响。
- 对于锁数量超过 1 的情况，`{ name = "...", count = N }` 可以一次获取该锁的 N 个槽位，适用于 CPU 或内存等有容量上限而非唯一的资源。参见[具有多个槽位的锁](#locks-with-several-slots)。
- 设为 `{ name = "...", if_pool = true }` 时，仅在机器的 [`task.lock_pools`](/configuration/settings.html#task.lock_pools) 声明了该名称时获取锁，其他机器直接运行。这样，有 `xcode = "2"` 等锁池的机器可使用锁池，其他机器无需等待同一个排他锁。可与 `count` 一起使用。
- 设为 `false` 或空列表时不获取锁，可用于关闭模板设置的锁。

锁名不能包含逗号，也不能以 `:` 加数字结尾，因为 `MISE_TASK_LOCKS` 用逗号连接名称，并用冒号加数字表示锁的槽位编号。

任务在依赖全部完成、且 mise 确定它必须运行后获取锁。被 `skip_if` 或仍为最新的 `sources` 跳过，以及从[缓存](/tasks/task-configuration.html#cache)恢复的任务都无需等待。锁会保留到最后一条命令（包括其 `run` 条目启动的任务）结束，无论如何结束都会释放。多个锁按名称排序获取。同一次 `mise run` 中指定同一锁的两个任务也会依次运行。

锁以文件形式保存在 `$MISE_STATE_DIR/task-locks` 下，并使用操作系统文件锁。因此，持有锁的 mise 进程一旦退出（即使被强制结束），锁就会释放。任务在后台遗留的命令不会继续持有锁。

如果每个工作树都可以拥有各自的资源副本，优先采用这种方式而不是加锁：[守护进程](/daemons/worktrees.html)会为每个工作树分配独立端口和数据。

#### 等待锁 {#waiting-for-a-lock}

任务等待时会让出 `--jobs` 槽位，使同次运行中的其他任务可以继续。mise 会显示当前锁的持有者：

```text
[test] waiting for lock test-db, held by test in ~/src/shop-pr-42 (pid 4121, for 2m10s)
[test] got lock test-db after 3m02s
```

任务的 [`timeout`](#timeout) 从取得所有锁后开始计时。若要限制等待时长，请设置 [`task.lock_timeout`](/configuration/settings.html#task.lock_timeout) 或传入 `mise run --lock-timeout 5m`。超时后任务会失败并指出持有者。

任务会一次性获取锁、`--jobs` 名额和终端使用权，并持有到任务结束。其 `{ task = ... }` 和 `{ tasks = [...] }` 条目启动的任务会在同一名额下运行，不会另行获取锁。因此，持有锁的运行不会等待同一次运行中另一个任务持有的资源，而那个任务又在等待该锁。未设置 [`interactive`](#interactive) 的锁定任务会与其他任务共享终端，因此它启动的任务无法提示输入[密钥](/tasks/task-configuration.html#secrets)，而由它启动的交互任务会失败；请改为在锁定任务上设置 `interactive = true`。

#### 嵌套任务中的锁 {#locks-in-nested-tasks}

任务命令可通过 `MISE_TASK_LOCKS` 查看当前持有的锁。通过嵌套 `mise run` 或 `{ task = ... }` 条目启动的子任务已继承这些锁，不会等待父任务。子任务只能再获取排序位置晚于继承锁的锁；否则会失败，并提示你将该锁添加到父任务，从而避免两个运行各持有对方正在等待的锁。

#### 具有多个槽位的锁

锁是一个槽位池。默认情况下每个名称只有一个槽位，因此同一时间只有一次运行可持有它。可在每台机器上通过 [`task.lock_pools`](/configuration/settings.html#task.lock_pools) 为名称配置多个槽位，再由任务按需获取：

```toml
# ~/.config/mise/config.toml
[settings.task.lock_pools]
cpu = "8"
```

```toml
[tasks.lint]
run = "..."
lock = "cpu" # one slot

[tasks.test]
run = "..."
lock = [{ name = "cpu", count = 4 }, "test-db"]
```

这里，只要 `lint` 和 `test` 合计需要的槽位不超过 8 个，就可以同时运行。槽位不足的运行会等待。任务会一次性获取全部 `count` 个槽位，或一个也不获取，因此不会有两个等待任务各占一部分槽位并互相等待。槽位不足的任务也会给需求更小的任务留出空间。`count` 超过锁池大小时会占用整个锁池。等待中的任务不排队，因此持续到来的小任务可能让大任务一直等下去。需要避免这种情况时，可让大任务获取整个锁池。

`MISE_TASK_LOCKS` 会列出任务持有的槽位，例如 `cpu,cpu:2,cpu:5,cpu:6`：第一个槽位使用裸名称，其余槽位追加 `:N`。任务可利用这些编号选择其他运行任务未占用的资源，例如测试数据库或端口。嵌套任务若需要的槽位数不超过父任务持有的数量，会共享父任务的槽位；若需要更多槽位则会失败，因为多个父任务可能分别等待对方占用的槽位。

请在每台机器的同一处配置槽位数量，通常使用全局配置，不要在每个项目中分别设置：如果不同运行对同一池使用不同容量，实际并发可能超过较小的配置值。

### `raw`

类型：`bool`。默认值：`false`。

将任务的每条命令直接连接到终端的 stdin、stdout 和 stderr。mise 不会为输出添加前缀、捕获输出或[隐藏敏感值](/environments/secrets/#redaction)，
且此任务会跳过[制品缓存](/tasks/caching.html)。

raw 命令运行期间，mise 不会启动其他命令，因此无需担心其他任务干扰。锁按单条命令持有，所以当前任务的不同命令之间仍可运行其他任务。
若要让整个任务不被打断，请使用 [`interactive = true`](#interactive)，它会在任务脚本命令执行期间持有独占锁。运行
`{ task = ... }` 或 `{ tasks = [...] }` 步骤时会释放此锁。

### `interactive`

类型：`bool`。默认值：`false`。

在整个任务运行期间将终端交给任务。与 [`raw`](#raw) 一样，它会直接连接 stdin、stdout 和 stderr；不同之处在于，mise 会从任务的第一条脚本命令到最后一条命令
一直持有独占锁，因此期间不会运行其他任务的命令。其他任务仍可在此任务之前或之后并行运行。与 `raw` 一样，mise 不会[隐藏敏感值](/environments/secrets/#redaction)，
且此任务会跳过[制品缓存](/tasks/caching.html)。`mise run --raw` 的范围更广：它会让所有任务都以 raw 方式运行，并一次只运行一个任务。

## 输出 {#output-properties}

### `output`

类型：`"prefix" | "interleave" | "keep-order" | "replacing" | "summary" | "timed" | "quiet" | "silent"`。默认值：[`task.output`](/configuration/settings.html#task.output) 设置的值。

The output style for this task, the per-task form of `task.output`. Styles
combine freely with the [`quiet`](#quiet) and [`silent`](#silent) properties,
which control how much is shown: `output = "prefix"` with `quiet = true` keeps
the task-name prefixes and hides mise's own messages. The `quiet` and `silent`
values bundle a style with that verbosity and remain for compatibility.

::: warning Deprecated
`quiet` 输出值已弃用。使用时 mise 会发出警告，并将在 mise `2027.9.3` 中移除。请改用 `output = "interleave"` 和 `quiet = true`。若要设置全局默认值，请在 `[settings]` 下设置 `task.output = "interleave"` 和 `task.quiet = true`。
:::

### `quiet`

类型：`bool`。默认值：`false`。

隐藏 mise 为任务输出的内容，例如命令行提示（`[build] $ cargo build`），只显示任务自身的输出。若也要隐藏任务的输出，请使用 [`silent`](#silent)。
`quiet` 不会更改 [`output`](#output) 样式。

### `silent`

类型：`bool | "stdout" | "stderr"`。默认值：`false`。

隐藏任务的所有输出。设为 `"stdout"` 或 `"stderr"` 时，只隐藏对应的数据流。

<a id="sandbox"></a>

## 沙箱

这些属性限制任务命令可读取、写入、访问的网络内容，以及可从环境继承的变量。设置 `allow_*` 列表也会启用对应的限制。
相对路径以任务工作目录为基准解析。各平台支持情况及默认例外不同，详见[沙箱](/sandboxing.html)。

| 属性                                                            | 类型       | 效果                                                                                                                                                      |
| --------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deny_all`                                                      | `bool`     | 禁止文件系统读写、网络访问和继承环境变量。`allow_*` 条目可添加例外。                                                                                      |
| `deny_read`                                                     | `bool`     | 禁止读取文件系统，但保留任务运行所需的系统路径和 mise 路径。                                                                                               |
| `deny_write`                                                    | `bool`     | 禁止写入文件系统，但保留临时目录等默认可写路径。                                                                                                           |
| `deny_net`                                                      | `bool`     | 禁止网络访问；Unix socket 仍可连接，参见 `deny_unix`。                                                                                                     |
| `deny_env`                                                      | `bool`     | 丢弃继承的环境变量，仅保留 `PATH`、`HOME`、`USER`、`SHELL`、`TERM`、`COLORTERM` 和 `LANG`。                                                               |
| `deny_unix`                                                     | `bool`     | 禁止连接 Unix socket，但允许 `allow_unix` 中列出的 socket。抽象 socket 在沙箱内创建时仍可访问。需要 Linux 7.1 或更高版本；旧版内核和 macOS 会在任务启动前失败，Windows 会发出警告并在不限制 socket 的情况下运行任务。 |
| `allow_read`                                                    | `string[]` | 允许读取这些路径，并禁止读取其他路径。                                                                                                                    |
| `allow_write`                                                   | `string[]` | 允许写入这些路径（它们也会变为可读），并禁止写入其他路径。                                                                                                 |
| `allow_net`                                                     | `string[]` | 尚不支持：Linux 和 macOS 上设置此项会导致任务在运行前失败。详见[访问特定主机](/sandboxing.html#access-to-particular-hosts)。                              |
| `allow_unix`                                                    | `string[]` | 允许连接这些 socket，或允许连接这些目录下的所有 socket，并禁止连接其他 Unix socket。平台支持与 `deny_unix` 相同。                                       |
| `allow_env`                                                     | `string[]` | 保留这些继承变量（支持 `MYAPP_*` 等 `*` 通配符），并丢弃其他变量。                                                                                        |
| `pass_through_env` <Badge type="warning" text="experimental" /> | `string[]` | 禁止继承环境变量时，仍保留这些继承变量（支持 `*` 通配符），但不会将其值加入任务缓存键。                                                                  |

`deny_*` 属性的默认值为 `false`，列表的默认值为 `[]`。

```mise-toml
[tasks.lint]
run = "eslint ."
deny_all = true
allow_read = ["."]
allow_write = ["./node_modules/.cache"]
allow_env = ["NODE_*"]
```

只有通过 `deny_env`、`deny_all`、`allow_env` 或相应的 CLI 标志或设置启用了环境沙箱，`pass_through_env` 才会生效。
适合用它传递不应影响缓存键的短期凭据；不要用于会改变生成结果或日志的值。若变量变化应使缓存失效，请改用
[`cache.env`](/tasks/task-configuration.html#cache)。详见[环境变量与缓存键](/tasks/caching.html#environment-variables-and-cache-keys)。

<a id="deprecated"></a>

## 已弃用

### `rust_cache` <Badge type="danger" text="deprecated" />

类型：`bool | { enabled?: bool, verify?: bool }`。默认值：`false`。

此项已不起作用。启用时会打印迁移警告，mise 2027.8.14 将移除此字段。请删除它，并改用
[Mr Boxington](https://mr-boxington.jdx.dev/getting-started) (`mbx`) 运行 Cargo。如果由 mise 管理 Rust，请运行
`mise use --tool-option mr_boxington=true rust mr-boxington`；详见[使用 Mr Boxington 共享 Cargo 构建](/lang/rust.html#share-cargo-builds-with-mr-boxington)。
否则，请配置 [`cargo` 命令包装器](/dev-tools/shims.html#command-wrappers)。

## `[task_config]` 选项 {#task-config-options}

顶层 `[task_config]` 表中的选项为同一配置根目录下的任务设置默认值，包括配置文件中定义的任务、包含的任务文件，以及默认任务目录中的文件任务。
例如，`~/src/myproject/mise.toml` 中的 `[task_config]` 也适用于文件任务 `~/src/myproject/mise-tasks/build`。
设置 `cascade = true` 后，此表也会应用于下级配置根目录。

### `task_config.cascade` {#task_config.cascade}

类型：`bool`。默认值：`false`。

将此配置的 `[task_config]` 值应用于下级配置根目录。下级值会覆盖继承的单个字段；下级配置也可以设置 `cascade = false`，停止继承此表。

```toml
[task_config]
cascade = true
shell = "bash -c"
```

级联适用于 `dir`、`shell`、`cache`、`global_env`、`global_pass_through_env`、`global_inputs`、`input_groups`、`includes`、`excludes` 和已弃用的
`rust_cache`。继承的 include 路径和任务输入仍以定义它们的配置根目录为基准。

下级配置中非空的 `global_inputs` 会替换继承值。下级 `input_groups` 会按名称与继承分组合并；同名时采用最近一层的定义。
继承的 `global_inputs` 中引用分组时也遵循此规则。每个分组仍以定义它的配置根目录为基准。

### `task_config.dir` {#task_config.dir}

类型：`string`。默认值：<code v-pre>{{ config_root }}</code>。

此配置根目录下任务的默认 [`dir`](#dir)。任务自身设置的 `dir` 或从模板继承的 `dir` 优先级更高。

```toml
[task_config]
dir = "{{ cwd }}"
```

### `task_config.shell` {#task_config.shell}

类型：`string`。默认值：[`unix_default_inline_shell_args`](/configuration/settings.html#unix_default_inline_shell_args) 或 [`windows_default_inline_shell_args`](/configuration/settings.html#windows_default_inline_shell_args) 设置的值。

此配置根目录下任务的默认 [`shell`](#shell)。任务自身设置的 `shell`（包括从任务模板继承的值）优先级更高。

```toml
[task_config]
shell = "bash -c"
```

与仅限全局使用的内联 Shell 设置不同，此默认值仅适用于项目任务，不会更改 hook、工具安装或其他配置根目录中任务所用的解释器。

`shell = "mise"` 使用[内置 Shell](/tasks/builtin-shell.html) 运行此根目录下的任务。在 Linux 和 macOS 上，可执行文件任务仍会直接运行，除非设置了 `use_file_shell_for_executable_tasks`。

### `task_config.project_tools_only` {#task_config.project_tools_only}

类型：`bool`。默认值：`false`。

只向任务提供项目配置文件和任务自身的 `tools` 声明的工具，排除仅在全局或系统配置中声明的工具。这样一来，如果脚本调用了你全局安装但未在项目中声明的工具，就会像在未安装该工具的用户机器上一样失败：

```toml [mise.toml]
[tools]
node = "22"

[task_config]
project_tools_only = true

[tasks.build]
run = "./build.sh" # can't use a `cargo` that only your global config declares
```

此类任务中的垫片、`mise x` 和 `mise env` 会排除相同的工具，并保留任务声明的工具。你的 Shell 以及全局或系统配置中定义的任务均不受影响。无论任务在 `daemons` 中列出守护进程，还是运行 `mise daemons`，守护进程也不受限制。`mise.local.toml` 等本地配置文件算作项目配置，因此其中声明的工具仍可用。对于已安装但未在项目中声明的工具，也无法通过 [`shims.fallback_to_installed`](/configuration/settings.html#shims.fallback_to_installed) 或留在 `PATH` 上的工具安装目录访问。

以设置了该选项的最近项目配置为准，因此子目录中的配置可以将其改回 `false`。在全局配置中设置无效。

仅限制工具：

- 仍可找到 `/usr/bin/git` 等在 mise 之外安装的程序。
- 全局配置中的 `[env]` 和设置仍然生效。
- 如果一个工具需要另一个工具才能运行，例如 `npm:` 工具需要 `node`，项目也必须声明后者。

要将单个任务限制为只能使用一组工具，请参见 [`enable_tools`](/tasks/task-configuration.html#enable-tools)。

### `task_config.includes` {#task_config.includes}

类型：`string[]`。默认值：[默认任务目录](/tasks/task-discovery.html#default-task-directories)。

为此配置根目录加载的 TOML 任务文件和任务目录。该列表会替换默认任务目录。条目可以使用路径、通配模式、`git::` URL、`oci::` 引用或 `zip::` URL，mise 会按 Tera 模板渲染它们。

```toml
[task_config]
includes = [
  "tasks.toml", # TOML 任务文件
  "mytasks",    # 任务文件目录
]
```

[任务发现与优先级](/tasks/task-discovery.html#include-task-files-and-directories)介绍了采用哪个列表以及如何覆盖包含的任务。远程包含项的详情见 [Git](/tasks/task-discovery.html#remote-git-includes)、[OCI](/tasks/task-discovery.html#remote-oci-includes) 和 [ZIP](/tasks/task-discovery.html#remote-zip-includes)。

### `task_config.excludes` {#task_config.excludes}

类型：`string[]`。默认值：`[]`。

相对于配置根目录、在任务发现时跳过的路径或 glob 模式。排除规则适用于默认任务目录，也适用于 `includes` 选中的路径。

```toml
[task_config]
excludes = [".mise/tasks/python/pyproject.toml", ".mise/tasks/generated"]
```

最近一层设置 `excludes` 的配置会替换继承的排除规则。详见[从发现结果中排除路径](/tasks/task-discovery.html#exclude-paths-from-discovery)。

### `task_config.cache` <Badge type="warning" text="experimental" /> {#task_config.cache}

类型：与 [`cache`](/tasks/task-configuration.html#cache) 相同。默认值：未设置。

此配置根目录下任务的默认制品缓存配置。只有符合缓存条件的任务会继承它：即设置了 sources，且指定了输出路径或 `outputs = []` 的任务。
任务自身或模板中的 `cache`（包括 `cache = { enabled = false }`）优先级更高。

```toml
[task_config.cache]
enabled = true
env = ["NODE_ENV", "CI"]
command_inputs = ["node --version"]
```

### `task_config.global_inputs` <Badge type="warning" text="experimental" /> {#task_config.global_inputs}

类型：`string[]`。默认值：`[]`。

mise 会将这些源路径和 glob 模式（均相对于配置根目录）添加到此配置根目录下的每个任务。可用它指定会使所有任务缓存失效的仓库级配置和锁文件，
无需在每个任务的 `sources` 中重复声明。条目可通过 `@group:<name>` 引用[输入分组](#task_config.input_groups)。

```toml
[task_config]
global_inputs = ["mise.toml", ".github/tool-versions", "@group:lockfiles"]

[task_config.input_groups]
lockfiles = ["Cargo.lock", "pnpm-lock.yaml"]
```

没有自行设置 `sources` 的任务也会使用这些输入，并将 `outputs` 设为 `{ auto = true }`；全局输入未变时，mise 会跳过该任务。
运行 `mise run --force` 可强制执行。

### `task_config.input_groups` <Badge type="warning" text="experimental" /> {#task_config.input_groups}

类型：`{ [name]: string[] }`。默认值：`{}`。

命名的源模式列表，任务可在 `sources` 或 `global_inputs` 中通过 `@group:<name>` 引用。分组可以引用其他分组；引用不存在的分组或形成循环都会导致配置错误。

```mise-toml
[task_config.input_groups]
toolchain = ["rust-toolchain.toml", "Cargo.lock"]
rust = ["Cargo.toml", "src/**/*.rs", "@group:toolchain"]

[tasks.build]
run = "cargo build"
sources = ["@group:rust"]
outputs = ["target/debug/mycli"]
```

分组条目以定义它们的文件所在配置根目录为基准解析，即使任务设置了不同的 `dir` 也如此。直接写在任务 `sources` 中的条目仍以任务目录为基准。

模板条目只有在任务的项目受信任后才能访问该任务的 `vars` 和 `env`。对于无需信任即可加载的任务，例如位于受信任的父级项目向下传递分组的子项目中，mise 会在没有这两个值的情况下渲染；需要它们的条目会按原样保留，因此列出任务时不会执行该任务定义的内容。

### `task_config.global_env` <Badge type="warning" text="experimental" /> {#task_config.global_env}

类型：`string[]`。默认值：`[]`。

mise 会将这些继承环境变量的名称添加到此配置根目录下所有设置了 [`cache`](/tasks/task-configuration.html#cache) 的任务缓存键中。
它们会追加到每个任务的 `cache.env`，而不是替换该值。

```toml
[task_config]
global_env = ["CI", "NODE_ENV"]
```

### `task_config.global_pass_through_env` <Badge type="warning" text="experimental" /> {#task_config.global_pass_through_env}

类型：`string[]`。默认值：`[]`。

禁止继承环境变量时，为此配置根目录下每个任务保留的继承变量；这些变量值不会加入缓存键。它们会追加到各任务的 [`pass_through_env`](#sandbox) 中。

```toml
[task_config]
global_pass_through_env = ["CI_JOB_TOKEN"]
```

### `task_config.rust_cache` <Badge type="danger" text="deprecated" /> {#task_config.rust_cache}

类型：`bool | { enabled?: bool, verify?: bool }`。默认值：`false`。

此项已不起作用。请删除它，改用 [Mr Boxington 共享 Cargo 构建](/lang/rust.html#share-cargo-builds-with-mr-boxington)；
详见 [`rust_cache`](/tasks/task-configuration.html#rust-cache)。

## 相关参考 {#related-reference}

### Monorepo 任务 {#monorepo-support}

`//projects/frontend:build` 等任务路径要求在仓库根目录的 `mise.toml` 中设置 `monorepo_root = true` 和 `[monorepo].config_roots`。参见 [Monorepo 任务](/tasks/monorepo.html)和[工作区项目图](/tasks/workspace-graph.html)。

### mise 设置的环境变量 {#environment-variables-mise-sets}

除 `[env]` 和任务自身的 `env` 外，mise 还会为每个任务设置 `MISE_TASK_NAME`、`MISE_CONFIG_ROOT` 和 `MISE_TASK_COLOR` 等变量。启用 [OpenTelemetry](/tasks/opentelemetry.html#trace-propagation) 导出时，还会设置 `TRACEPARENT` 和 `TRACESTATE`。完整列表参见[任务环境](/tasks/running-tasks.html#task-environment)。

<a id="settings"></a>

## 设置

以下设置会改变任务的运行方式。将它们放在 `~/.config/mise/config.toml` 的 `[settings]` 下；并非仅限全局的设置也可放入项目的 `mise.toml`。
类型、默认值和对应的环境变量见[设置](/configuration/settings.html)。

| 设置                                                                                                                                                                                                                                                                  | 效果                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [`jobs`](/configuration/settings.html#jobs)                                                                                                                                                                                                                           | 并行运行的任务数量。                                                                     |
| [`task.output`](/configuration/settings.html#task.output)                                                                                                                                                                                                             | 默认输出样式。                                                                          |
| [`task.quiet`](/configuration/settings.html#task.quiet)                                                                                                                                                                                                               | 隐藏每个任务中 mise 自身的输出。                                                         |
| [`task.timings`](/configuration/settings.html#task.timings)                                                                                                                                                                                                           | 每个任务结束时打印其耗时。                                                               |
| [`task.show_full_cmd`](/configuration/settings.html#task.show_full_cmd)                                                                                                                                                                                               | 打印完整命令行，而不截断。                                                               |
| [`task.timeout`](/configuration/settings.html#task.timeout)                                                                                                                                                                                                           | 限制整次 `mise run` 的运行时间。                                                        |
| [`task.lock_pools`](/configuration/settings.html#task.lock_pools) | 各命名 [`lock`](#lock) 的槽位数。 |
| [`task.lock_timeout`](/configuration/settings.html#task.lock_timeout) | 任务等待锁的最长时间，超时后失败。 |
| [`task.history`](/configuration/settings.html#task.history)、[`task.history_limit`](/configuration/settings.html#task.history_limit) | 是否为 [`mise tasks history`](/cli/tasks/history.html)记录运行及保留记录数。 |
| [`task.logs`](/configuration/settings.html#task.logs) | 为 [`mise tasks log`](/cli/tasks/log.html)保留各任务上次运行的输出。 |
| [`task.skip`](/configuration/settings.html#task.skip)                                                                                                                                                                                                                 | `mise run` 要跳过的任务。                                                               |
| [`task.skip_depends`](/configuration/settings.html#task.skip_depends)                                                                                                                                                                                                 | 只运行指定任务，不运行其依赖项。                                                         |
| [`task.run_auto_install`](/configuration/settings.html#task.run_auto_install)                                                                                                                                                                                         | 任务运行前安装缺失的工具。                                                               |
| [`task.source_freshness_hash_contents`](/configuration/settings.html#task.source_freshness_hash_contents)                                                                                                                                                             | 比较源文件内容而非时间戳。                                                               |
| [`task.source_freshness_equal_mtime_is_fresh`](/configuration/settings.html#task.source_freshness_equal_mtime_is_fresh)                                                                                                                                               | 将源文件与输出的相同时间戳视为最新状态。                                                 |
| [`task.disable_paths`](/configuration/settings.html#task.disable_paths)                                                                                                                                                                                               | mise 不会在其中查找任务的路径。                                                         |
| [`task.remote_no_cache`](/configuration/settings.html#task.remote_no_cache)                                                                                                                                                                                           | 每次运行都获取远程任务文件和 include。                                                  |
| [`task.disable_spec_from_run_scripts`](/configuration/settings.html#task.disable_spec_from_run_scripts)                                                                                                                                                               | 仅从 `usage` 读取参数，不从 `run` 脚本推断。                                             |
| [`raw`](/configuration/settings.html#raw)                                                                                                                                                                                                                             | 如同 `mise run --raw`，将每个任务直接连接到终端。                                        |
| [`unix_default_inline_shell_args`](/configuration/settings.html#unix_default_inline_shell_args), [`windows_default_inline_shell_args`](/configuration/settings.html#windows_default_inline_shell_args)                                                                | `run` 脚本所用的 Shell。                                                                |
| [`unix_default_file_shell_args`](/configuration/settings.html#unix_default_file_shell_args), [`windows_default_file_shell_args`](/configuration/settings.html#windows_default_file_shell_args)                                                                        | mise 自行启动文件任务时所用的 Shell。                                                   |
| [`use_file_shell_for_executable_tasks`](/configuration/settings.html#use_file_shell_for_executable_tasks)                                                                                                                                                             | 通过 Shell 启动可执行文件任务，而不是直接运行。                                         |
| [`windows_executable_extensions`](/configuration/settings.html#windows_executable_extensions)                                                                                                                                                                         | 在 Windows 上将文件识别为任务的扩展名。                                                |
| [`windows_powershell_no_profile`](/configuration/settings.html#windows_powershell_no_profile)                                                                                                                                                                         | mise 启动 PowerShell 时不加载其配置文件。                                              |
| [`task.cache_dir`](/configuration/settings.html#task.cache_dir), [`task.cache_max_age`](/configuration/settings.html#task.cache_max_age), [`task.cache_max_size`](/configuration/settings.html#task.cache_max_size)                                                   | 制品缓存的位置和条目保留期限（实验性）。                                                |
| [`task.cache.remote_url`](/configuration/settings.html#task.cache.remote_url) 和其他 `task.cache.*` 设置                                                                                                                                                              | [远程任务缓存](/tasks/remote-cache.html)（实验性）。                                   |
| [`task.monorepo_depth`](/configuration/settings.html#task.monorepo_depth), [`task.monorepo_exclude_dirs`](/configuration/settings.html#task.monorepo_exclude_dirs), [`task.monorepo_respect_gitignore`](/configuration/settings.html#task.monorepo_respect_gitignore) | 已弃用的自动 monorepo 发现；仅在未设置 `[monorepo].config_roots` 时使用。              |
| [`task.auto_infer`](/configuration/settings.html#task.auto_infer)                                                                                                                                                                                                     | mise 推断任务时使用的 workspace 提供方。                                                |
| [`otel.enabled`](/configuration/settings.html#otel.enabled), [`otel.logs`](/configuration/settings.html#otel.logs)                                                                                                                                                    | [OpenTelemetry](/tasks/opentelemetry.html) 导出（实验性）。                            |
