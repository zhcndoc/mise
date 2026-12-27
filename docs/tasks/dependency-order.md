---
description: "查看 depends、depends_post 和 wait_for 接受的形式、默认值，以及任务失败时的行为。"
---

# 任务依赖字段 {#order-tasks}

编写任务定义时请参考本文。要判断该用哪个字段，请[比较顺序控制选项](/tasks/architecture.html#choose-a-dependency-type)。

## Ordering

三个字段都默认为空列表，都接受单个字符串或条目列表。除非条目设置了 `optional = true`，否则任务不存在时会报错。

| 字段 | 示例 | 效果 |
| ----------------------------------------------------------- | ---------------------------- | ------------------------------------------------ |
| [`depends`](#depends) | `depends = "build"` | 要求先成功构建。 |
| [`wait_for`](/tasks/dependency-order.html#wait-for) | `wait_for = ["build"]` | 仅在本次运行已包含构建时等待。 |
| [`depends_post`](/tasks/dependency-order.html#depends-post) | `depends_post = ["cleanup"]` | 在此任务完成后调度清理任务。 |

涉及参数时，请区分两个依赖（`depends = ["build", "test"]`）与一个带参数的命令（`depends = [["build", "--release"]]`）。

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

#### 向依赖任务传递环境变量 {#passing-environment-variables-to-dependencies}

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

#### 向依赖任务传递父任务参数 {#passing-parent-task-arguments-to-dependencies}

Forward this task's arguments to a dependency with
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

#### 可选依赖项 {#optional-dependencies}

在表条目中设置 `optional = true` 后，匹配到的任务存在时会运行；名称或模式未匹配到任务时不会失败。但无效模式仍会报错。

```toml
[tasks.test]
depends = [
  { task = "//...:test", optional = true },
  { task = "//...:test:*", optional = true },
]
```

#### 按标签添加依赖 {#dependencies-by-tag}

在表条目中使用 `tag`，可以依赖已加载配置中带有相应[标签](/tasks/task-configuration.html#tags)的所有任务，无论任务叫什么。mise 不会加载 monorepo 中的其他项目来查找带该标签的任务。远程任务只读取 `mise.toml` 条目中的标签，文件的 `#MISE` 文件头不参与。使用列表时，只要任务带有其中任一标签就会选中。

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

同时指定 `task` 时，条目只保留任务名匹配且带有该标签的任务，效果类似于 `mise run --tag lint 'check:*'`。未选中任何任务时会失败，除非设置 `optional = true`。任务自身不会成为依赖，因此标签为 `lint` 的任务也可以设置 `{ tag = "lint" }`。`tag` 同样适用于 [`depends_post`](/tasks/dependency-order.html#depends-post) 和 [`wait_for`](/tasks/dependency-order.html#wait-for)。

### `depends_post`

类型：与 [`depends`](/tasks/dependency-order.html#depends) 相同。

在当前任务完成后运行的任务，条目形式与 [`depends`](/tasks/dependency-order.html#depends) 相同（支持参数、环境变量、标签和 `optional`）：

```mise-toml
[tasks.test]
run = "npm test"
depends_post = ["stop-services"]
```

只要当前任务已经启动，无论成功还是失败都会运行后置依赖。如果当前任务的某项 `depends` 先失败，后置依赖就会被跳过。后置依赖自身的 `depends` 也会等待当前任务。如果其中一项失败，除非设置了 `--continue-on-error`，否则会跳过该后置依赖（参见[任务失败时](/tasks/running-tasks.html#when-a-task-fails)）。同时列在 `depends` 和 `depends_post` 中的任务会运行两次，分别在当前任务前后各一次。参见 [`depends_post`](/tasks/architecture.html#depends-post)。

### `wait_for`

类型：与 [`depends`](/tasks/dependency-order.html#depends) 相同。

等待列出的任务完成后再运行，但不将它们添加到本次运行中。条目形式（`args`、`env`、`tag`、`optional`）与 [`depends`](/tasks/dependency-order.html#depends) 相同。参见 [`wait_for`](/tasks/architecture.html#wait-for)。

```mise-toml
[tasks.lint]
wait_for = ["render"] # render writes JS files; if it is running, wait for it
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

返回[任务配置](/tasks/task-configuration.html)。
