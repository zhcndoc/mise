---
description: "使用 depends、wait_for、depends_post 和 run 步骤安排任务，并了解 mise 的调度过程。"
---

# 依赖关系与执行顺序 {#dependencies-and-execution-order}

`mise run test` 应同时启动 `build` 吗？如果测试要求成功构建，请使用 `depends = ["build"]`。如果测试可以单独运行，但两个任务都已调度时需要等待，请使用 `wait_for = ["build"]`。运行 `mise tasks deps test`，查看 `test` 会将哪些前置任务纳入本次运行。

## 选择依赖类型 {#choose-a-dependency-type}

| 机制                                      | 是否将任务加入运行 | 执行时机                                                              | 在 `mise tasks deps` 中显示 |
| ----------------------------------------- | ------------------------ | --------------------------------------------------------------------- | --------------------------- |
| [`depends`](#depends)                     | Yes                      | Before this task; this task does not start if it fails                | Yes                         |
| [`wait_for`](#wait-for)                   | No                       | Before this task, only when the other task is already in the run      | Only when both are selected |
| [`depends_post`](#depends-post)           | Yes                      | After this task, even if this task fails                              | As `<name> (post)`          |
| `run` 中的[运行步骤](#run-steps-in-order) | 是，作为一个步骤   | 按 `run` 顺序执行；`{ tasks = [...] }` 步骤中的任务会并行运行           | 否                          |

`depends`、`wait_for` 和 `depends_post` 接受任务名称、别名和模式；每个条目还可以向指定任务传递参数和环境变量。完整语法请参阅任务配置参考中的[`depends`](/tasks/dependency-order.html#depends)。

请参阅[Web 应用与 API 如何共享一次构建](/tasks/web-api.html)，其中有可运行的示例。

### `depends`

此任务运行前必须成功完成的前置任务：

```mise-toml [mise.toml]
[tasks.test]
depends = ["lint", "build"]
run = "npm test"
```

`lint` 和 `build` 会并行运行，列表中的先后顺序不影响执行。

在[单体仓库](/tasks/monorepo.html#task-path-syntax)中，可通过任务路径依赖另一个项目的任务，例如 `depends = ["//api:build"]`。

### `depends_post` {#depends-post}

无论此任务成功还是失败，都会在其结束后运行的任务：

```mise-toml [mise.toml]
[tasks.deploy]
depends = ["build", "test"]
depends_post = ["cleanup", "notify"]
run = "kubectl apply -f deployment.yaml"
```

`cleanup`、`notify` 及其自身的依赖会在 `deploy` 完成后运行，即使该任务失败也一样。`deploy` 自身的依赖失败时的行为，请参阅 [`depends_post`](/tasks/dependency-order.html#depends-post)。

### `wait_for` {#wait-for}

只有当其他操作已将这些任务加入本次运行时，才要求它们先完成。`wait_for` 本身不会将这些任务加入运行：

```mise-toml [mise.toml]
[tasks.integration-test]
wait_for = ["start-services"]
run = "npm run test:integration"
```

`mise run integration-test` 只运行 `integration-test`。`mise run start-services ::: integration-test` 会先运行 `start-services`。如果名称没有匹配到任务，仍会报错；除非条目设置了 `optional = true`。详见[`wait_for`](/tasks/dependency-order.html#wait-for)。

### 按顺序运行步骤 {#run-steps-in-order}

`run` 数组可以将其他任务作为步骤调用。每个步骤完成后才会启动下一步；`{ tasks = [...] }` 步骤中的任务则会并行运行：

```mise-toml [mise.toml]
[tasks.example1]
run = "echo example1"

[tasks.example2]
run = "echo example2"

[tasks.example3]
run = "echo example3"

[tasks.one_by_one]
run = [
  { task = "example1" },                # finishes before the next step starts
  { tasks = ["example2", "example3"] }, # these two run in parallel
]
```

`{ parallel = ["...", "..."] }` 步骤以相同方式并行运行脚本，无需为每个脚本创建任务；见 [`run`](/tasks/task-configuration.html#run)。

Use run steps when the order matters. `depends = ["example1", "example2",
"example3"]` would also run all three first, but in parallel, with no order
among them.

运行步骤属于任务本身，而不属于依赖图，因此 `mise tasks deps one_by_one` 会显示 `one_by_one` 没有依赖项。每个步骤中的任务仍会运行自己的 `depends`。步骤可以传递参数和环境变量，例如 `{ task = "build", args = ["--release"] }`；详见[`run`](/tasks/task-configuration.html#run)。

## How mise schedules a run

运行 `mise run deploy` 时，mise 会从所有生效的配置中加载任务，按名称或别名查找 `deploy`（或展开[通配符模式](/tasks/running-tasks.html#wildcards)），将其依赖项加入依赖图，检查并拒绝循环依赖，然后在各任务的前置条件满足后启动任务。在此依赖图中，箭头从前置任务指向依赖它的任务：

```mermaid
graph TD
    A[lint] --> D[test]
    B[format] --> D[test]
    C[build] --> D[test]
    D[test] --> E[package]
    F[docs] --> E[package]
    E[package] --> G[deploy]
```

`lint`, `format`, `build`, and `docs` start together. `test` starts when `lint`,
`format`, and `build` have succeeded, and `package` starts when `test` and
`docs` have. The scheduling rules are:

- 所有前置任务成功后，任务才会启动。
- 依赖图中互不依赖的任务会并行运行，最多达到 `--jobs` 指定的数量（即[`jobs`](/configuration/settings.html#jobs)设置）。
- 多个任务依赖同一个任务时，只要请求的参数和 `env` 相同，它就只运行一次。`build` 和 `build --release` 是两次独立运行。
- 如果依赖图中存在循环，mise 会在任何任务运行前拒绝执行。
- 任务失败会停止本次运行，其依赖任务不会启动；传入 `--continue-on-error` 时除外。详见[任务失败时的处理](/tasks/running-tasks.html#when-a-task-fails)。

mise 会按完整名称、别名或通配符匹配任务；不带扩展名时也会匹配对应文件任务，因此 `mise run build` 可以找到 `build.sh`。mise 不支持部分名称匹配：即使存在 `build`，`mise run bui` 仍会因 `no task bui found` 而失败。

[任务发现和优先级](/tasks/task-discovery.html)介绍 mise 从哪里查找任务，以及两个配置定义同名任务时[哪项定义生效](/tasks/task-discovery.html#which-definition-wins)。

## 在脚本中运行任务 {#run-a-task-from-a-script}

脚本也可以自行调用 `mise run`，例如只在文件缺失时运行某个任务：

```bash [mise-tasks/start]
#!/usr/bin/env bash
#MISE depends=["setup"]
if [ ! -f .env ]; then
  mise run generate-env
fi
npm start
```

嵌套调用的 `mise run` 会启动一次独立运行，不会加入当前依赖图，也不会出现在 `mise tasks deps` 中。若要根据 `--with-lint` 等标志选择行为，请使用[用法规范](/tasks/task-arguments.html)定义该标志，而不是读取 `$1`。

## 检查和调试 {#inspect-and-debug}

### 查看依赖图 {#see-the-graph}

```sh
mise tasks deps deploy             # tree of deploy's dependencies
mise tasks deps --dot > deps.dot   # every task, in Graphviz format
mise run --dry-run deploy          # each command, in execution order, without running it
```

[`mise tasks deps`](/cli/tasks/deps.html) 会显示 `depends`、`depends_post` 和 `wait_for` 关系，但不显示运行步骤。只有两个任务都被选中时，才会显示 `wait_for` 关系。后置依赖项会显示为 `<name> (post)`，单个任务的依赖树中也一样。

### 规划一次运行 {#plan-a-run}

[`mise tasks plan`](/cli/tasks/plan.html) 像 `mise run` 一样接收任务及其参数，并显示此次运行将发起的所有任务调用，但不执行它们。这是实验性功能，需要设置 `experimental = true`。与 `mise tasks deps` 不同，它能识别参数，会渲染 `depends`、`sources` 和 `outputs` 中的 <span v-pre>`{{usage.name}}`</span> 等模板，`run` 条目启动的任务也会纳入计划。

```mise-toml [mise.toml]
[tasks.package]
usage = 'arg "<name>"'
depends = ["compile {{usage.name}}"]
run = [{ task = "checksum" }, "tar -cf {{usage.name}}.tar build"]
sources = ["build/{{usage.name}}.o"]
outputs = ["{{usage.name}}.tar"]

[tasks.compile]
usage = 'arg "<name>"'
run = "cc -c src/{{usage.name}}.c -o build/{{usage.name}}.o"
sources = ["src/{{usage.name}}.c"]
outputs = ["build/{{usage.name}}.o"]

[tasks.checksum]
run = "sha256sum build/* > build/SHA256SUMS"
outputs = ["build/SHA256SUMS"]
```

```sh
$ mise tasks plan package app
package app
  dir: ~/src/myproj
  depends: compile app
  run: checksum
  sources: build/app.o
  outputs: app.tar
compile app
  dir: ~/src/myproj
  sources: src/app.c
    src/app.c
  outputs: build/app.o
checksum
  dir: ~/src/myproj
  outputs: build/SHA256SUMS
```

`sources` 下的文件是模式当前匹配到的文件。由于 `build/app.o` 尚不存在，`package` 没有列出任何文件。`outputs` 会列出所有模式，无论目前是否有匹配项。

`mise tasks plan --json` 会打印相同的计划，供其他程序读取，例如先将声明的文件复制到另一台机器、再在那里运行任务的启动器：

| 字段 | 内容 |
| -------------- | ---------------------------------------------------------------------------------- |
| `version` | `1`。字段含义发生变化或字段被移除时递增，添加字段时不变。 |
| `config_files` | mise 加载的所有配置文件，以及定义计划中任务的文件。 |
| `roots` | 命令行指定的每个任务的 `id`。 |
| `tasks` | 每次调用对应一个条目。同一任务若参数或 `env` 不同，就会分别列出。 |
| `edges` | `from` 声明了 `to`。`kind` 为 `depends`、`depends_post`、`wait_for` 或 `run`。 |

类型为 `run` 的边还包含 `step`，表示该条目在任务的 `run` 中的位置。`tasks` 中每个条目都包含：

| 字段 | 内容 |
| --------------- | ------------------------------------------------------------------------------------------------ |
| `id` | 调用在 `tasks` 中的位置，供 `roots` 和 `edges` 引用。 |
| `name`、`args` | 任务和本次调用传给它的参数。 |
| `env` | `depends` 或 `run` 条目为本次调用设置的环境变量，不含任务的完整环境。 |
| `phase` | 作为 `depends_post` 执行的任务及其依赖项为 `post`，其他任务为 `normal`。 |
| `skipped` | 当 `task.skip` 设置指定了该任务时为 `true`，表示不运行该任务，但仍会运行它依赖的任务。 |
| `config_source` | 定义任务的文件。 |
| `dir` | 任务运行的目录。`sources` 和 `outputs` 均相对于它解析。 |
| `sources` | 渲染后的 `patterns` 以及 `files`，即当前匹配的文件。位于 `dir` 内的文件使用相对路径。 |
| `outputs` | 渲染后的 `patterns` 和 `kind`，后者为 `files`、`auto`（`outputs = { auto = true }`）或 `none`。 |
| `unresolved` | mise 在任务运行前无法确定的声明，每项包含 `field`、`value` 和 `reason`。 |

`unresolved` 声明原本会添加的内容不会出现在计划中，因此在将计划作为完整依据之前，请先确认该列表为空。如果声明使用了本次调用未设置的 <span v-pre>`{{usage.*}}`</span> 值，就无法解析。如果声明是模板化的 `run` 条目，且 mise 必须等任务运行时才能对其 `env` 求值（例如模板、`$VAR`、文件或脚本），也无法解析。任务的 `vars` 同理。普通的 `KEY = "text"` 值会生效，通过 `run` 启动它的任务中的此类值也会生效。如果 `run` 条目的模板调用了 `exec()`，或多个任务用不同的 `env` 启动同一任务，该任务中相应的模板化条目也无法解析。

此过程不会运行任务或安装工具。与其他 mise 命令一样，仍会加载配置文件，因此会对 `[env]` 及文件中的模板求值。计划不检查任务是否已是最新。实际运行时会跳过的任务及其 `run` 启动的任务仍会照常列出。读取任务参数也不会执行任何内容，脚本中的 `exec()` 会失败，也不会调用 `choices run=` 命令判断某个值是否允许。与其他 mise 命令一样，加载任务是个例外。如果其 `depends`、`sources` 或 `outputs` 是模板，mise 会对任务的 `vars` 和 `env` 求值以渲染它们，其中的 `exec()` 会执行。

### 任务运行或跳过的原因 {#why-a-task-ran-or-was-skipped}

任务设置了 `sources` 和 `outputs` 后，只要输出文件仍是最新状态，就会被跳过。详见[跳过已是最新状态的任务](/tasks/running-tasks.html#skip-tasks-that-are-up-to-date)和[任务缓存](/tasks/caching.html)。`mise run --force` 会强制运行任务；`mise run --verbose` 会打印调试日志，包括 mise 启动的每条命令。

### `circular dependency detected`

```text
mise ERROR circular dependency detected: test -> build -> test
```

冒号后的路径表示循环依赖。请移除其中一条依赖边，或将共享工作移到两个任务都依赖的独立任务中。如果两个任务都在本次运行中，`wait_for` 也会对它们排序，因此不能用它打破循环依赖。

### `task not found`

```text
mise ERROR task not found: lint
```

`depends`、`depends_post` 或 `wait_for` 条目指定了不存在的任务。请定义该任务、修正名称，或将条目标记为 `{ task = "lint", optional = true }`。命令行中输入的名称没有匹配到任何任务时，会报错 `no task <name> found` 并列出可用任务。

### 任务逐个运行 {#tasks-run-one-at-a-time}

如果原本预期并行的任务形成了一条依赖链，请运行 `mise tasks deps <task>` 查找原因。检查 `--jobs` 值和 `MISE_JOBS`，并确认任务是否设置了[`raw`](/tasks/task-configuration.html#raw)或[`interactive`](/tasks/task-configuration.html#interactive)；这两种模式会独占终端访问权限。`mise run --raw` 和全局[`raw`](/configuration/settings.html#raw)设置也会让命令逐个运行。
