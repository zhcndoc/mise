---
description: "通过 mise run 运行任务，按名称或模式选择任务、传入参数，并控制并行度和输出。"
socialDescription: "通过 mise run 运行并按模式选择任务，同时控制并行度和输出。"
---

# 运行任务

使用 [`mise run`](/cli/run.html) 运行任务。mise 会加载任务所需的工具和环境，先运行其依赖项，再并行
运行互不依赖的任务。[依赖关系与执行顺序](/tasks/architecture.html)介绍了 mise 如何安排任务。

## 查找并运行任务

`mise tasks` 会列出当前目录中的任务。添加 `--hidden` 可显示设置了 `hide = true` 的任务；添加
`--extended` 可查看每个任务的定义位置。按名称运行任务：

```sh
mise run build
```

### `mise run` 简写形式 {#mise-run-shorthand}

`mise run build`、`mise r build`、`mise tasks run build` 和 `mise build`<!-- cli: skip --> 都会运行 `build` 任务。最后一种写法只在任务名与 mise 命令不重名时可用，而新版 mise 可能新增同名命令，因此脚本和文档中请使用 `mise run build`。交互使用时可设置 `alias mr='mise run'` 等 shell 别名，减少输入。

### 运行默认任务

不指定任务名称时，`mise run` 会运行名称或别名为 `default` 的任务：

```mise-toml [mise.toml]
[tasks.dev]
alias = "default"
run = "npm run dev"
```

使用此配置时，`mise run` 会运行 `dev`。如果不存在 `default` 任务，交互式终端会打开任务选择器；
非交互式运行则会报错 `no task default found`。

### 运行多个任务

使用 `:::` 分隔任务，并分别为各任务传入参数：

```sh
mise run build arg1 arg2 ::: test arg3 arg4
```

除非任务之间存在依赖关系，否则它们会并行运行。

若要从菜单中选择任务，而不是逐个输入，请使用 `--multi`。任务选择器会以清单形式显示任务：按 Space 选中任务，按 `/` 筛选，再按 Enter 运行所选任务，效果等同于使用 `:::` 指定这些任务。此功能需要交互式终端。

```sh
mise run --multi
```

选择器也会列出全局任务，包括全局配置（如 `~/.config/mise/config.toml`）中定义的任务，以及 `~/.config/mise/tasks` 中的可执行任务。`--no-global` 只列出项目自己的任务，`--global` 只列出全局任务。两者都可与 `--all` 和 `--multi` 一起使用。

```sh
mise run --no-global
```

这些选项也适用于显式指定的任务。即使项目中有同名任务，`--global` 也会运行全局任务；如果项目中没有该名称的任务，`--no-global` 就会失败。它们决定名称指向哪个任务，任务的依赖仍按常规方式解析。Shell 补全只会提供所选范围内的任务，因此可以使用以下别名：

```sh
alias mrp='mise run --no-global' # project tasks
alias mm='mise run --global'     # global tasks
```

请将选项放在任务名称之前。放在任务名称之后的 `--global` 会被当作任务参数。

`mise tasks ls` 也接受 `--no-global` 和 `--global` 选项。若要让 `mise tasks ls` 默认不列出全局任务，请将 [`task.ls_global`](/configuration/settings.html#task.ls_global) 设为 `false`；`mise tasks ls --include-global` 可在单次运行重新列出它们。该设置仅影响命令的列表结果，任务选择和补全仍照常工作。

```toml
[settings]
task.ls_global = false
```

## 按名称选择任务

可使用冒号分隔的组名为相关任务命名，例如 `test:unit` 和 `test:e2e`，这样就能用同一个模式选择它们。
包含 `:` 的 TOML 键必须加引号：

```mise-toml [mise.toml]
[tasks."test:unit"]
run = "cargo test --lib"
```

文件任务会根据所在子目录确定组名；参阅[文件任务](/tasks/file-tasks.html#task-grouping)。

<a id="wildcards"></a>

### 通配符

`mise run` 和 `depends` 等任务依赖项都接受 glob 模式：

| 模式             | 匹配内容                              |
| ---------------- | --------------------------------------------- |
| `?`              | 一个字符                              |
| `*`              | 一个冒号分组内的任意字符              |
| `**`             | 任意数量的完整分组                    |
| `{a,b}`          | 两种模式中的任一种                    |
| `[abc]`、`[a-z]` | 集合或范围内的一个字符                |
| `[!abc]`         | 集合或范围之外的一个字符              |

请为模式加引号，避免 Shell 对其进行展开：

```sh
mise run 'test:*:local'                   # test:units:local, not test:e2e:happy:local
mise run 'test:**:local'                  # test:units:local and test:e2e:happy:local
mise run 'generate:{completions,docs:*}'  # generate:completions and every generate:docs:* task
```

模式也可以用于 `depends`：

```mise-toml [mise.toml]
[tasks."lint:eslint"]
run = "eslint ."

[tasks."lint:prettier"]
run = "prettier --check ."

[tasks.lint]
depends = ["lint:*"]
```

在单体仓库中，模式也可用于选择项目，例如 `//...:test`；参阅[单体仓库任务](/tasks/monorepo.html)。

## 按标签选择任务

为任务设置 [`tags`](/tasks/task-configuration.html#tags)，说明每项任务的类别：

```mise-toml [mise.toml]
[tasks.clippy]
tags = "lint"
run = "cargo clippy"

[tasks.shellcheck]
tags = "lint"
run = "shellcheck scripts/*.sh"

[tasks."test:e2e"]
tags = ["test", "slow"]
run = "./e2e/run"
```

`--tag` 会运行带有该标签的任务，无论任务名称是什么：

```sh
mise run --tag lint                # clippy and shellcheck
mise run --tag lint --tag test     # every task tagged lint or test
mise run --tag slow 'test:*'       # test:e2e, the only test:* task tagged slow
mise tasks ls --tag lint           # list them instead
```

未指定任务名称时，`--tag` 会从所有任务中筛选，效果等同于任务名称为 `**`。指定名称或模式时，只会保留匹配且带有该标签的任务；如果没有匹配项则会失败。依赖项仍会运行，无论它们是否带有所选标签。请将 `--tag` 放在任务名称之前；放在名称之后时，该选项会传给任务。在单体仓库中，可添加模式以选择其他项目，例如 `mise run --tag lint '//...:**'`。

## 传递参数

任务名称后面的参数会传给该任务：

```sh
mise run build --release
```

若要为任务定义经过验证的参数接口，请使用 [usage 规范](/tasks/task-arguments.html)。该规范还会为任务
提供 `--help`、[Shell 补全](/shell-setup.html)和[生成的文档](/cli/generate/task-docs.html)。未定义规范时，
mise 会根据任务类型转发额外参数：

- 如果 `run` 是数组，参数只会传给最后一个元素。
- 对于行内命令，mise 按 shell 的规则引用参数后追加到命令。`fish` 使用 fish 的规则，Unix 上其他程序使用 POSIX shell 的规则。
- [shebang 脚本](/tasks/toml-tasks.html#shell-shebang)或文件任务会将参数作为脚本参数接收，例如 Bash 中的 `$1` 和 `$@`。

请将 mise 自身的标志放在任务名称之前，例如 `mise run --silent build`。任务名称之后的所有内容都属于
任务。未定义 usage 规范的任务会将 `--silent` 当作参数接收；定义了规范的任务则会报错
`unexpected word: --silent`，除非规范声明了此标志。任务可以定义与 mise 标志同名的标志，例如 `--env`。

## 控制任务运行

以下 [`mise run`](/cli/run.html) 标志会改变任务运行方式：

| 标志                          | 作用                                                                                                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-j`, `--jobs <N>`            | Run up to N tasks at once. Defaults to the [`jobs`](/configuration/settings.html#jobs) setting (`MISE_JOBS`).                                                                                                       |
| `-f`, `--force`               | Run tasks even when their [outputs are up to date](#skip-tasks-that-are-up-to-date).                                                                                                                                |
| `-n`, `--dry-run`             | Print each task's command in execution order without running anything.                                                                                                                                              |
| `-c`, `--continue-on-error`   | Keep running after a task fails. See [When a task fails](#when-a-task-fails).                                                                                                                                       |
| `--skip-deps`                 | Run only the named tasks, without their dependencies.                                                                                                                                                               |
| `--timeout <DURATION>`        | Stop the whole run after a duration such as `30s` or `5m`. Overrides the [`task.timeout`](/configuration/settings.html#task.timeout) setting.                                                                       |
| `--shard <K/N>` | 将每个任务的 [`shard`](/tasks/task-configuration.html#shard) 文件分为 N 片，运行第 K 片。参见[将任务拆分到多个 CI 作业](#sharding)。实验性功能。 |
| `--retry <N>` | 任务失败后重新运行命令，最多重试 N 次，覆盖各任务自身的 [`retry`](/tasks/task-configuration.html#retry)。实验性功能。 |
| `--report-file <PATH>`        | 运行结束时将每项任务的结果写入 JSON 报告；见[运行报告](#run-report)。                                                                                                                                                |
| `-C`, `--cd <DIR>`            | Run as if mise started in another directory.                                                                                                                                                                        |
| `-t`, `--tool <TOOL@VERSION>` | Add a tool to the run, such as `--tool node@24`.                                                                                                                                                                    |
| `--skip-tools`                | Do not install missing tools before the tasks start.                                                                                                                                                                |
| `-r`, `--raw`                 | Connect stdin, stdout, and stderr directly to each task and run one task at a time. Redaction does not apply, except to tasks that receive [secrets](/tasks/task-configuration.html#secrets), which ignore `--raw`. |

A task's own [`timeout`](/tasks/task-configuration.html#timeout) still limits
its commands when you pass `--timeout`.

[`mise run` 参考](/cli/run.html)列出了其余选项，包括为 TOML 任务指定 shell 的 `--shell`、跳过 [`[deps]` 提供程序](/dev-tools/deps.html)的 `--no-deps`、限制任务等待 [`lock`](/tasks/task-configuration.html#lock) 时长的 `--lock-timeout`，以及[沙箱](/sandboxing.html)、[密钥](/tasks/task-configuration.html#secrets)和[构件缓存](/tasks/caching.html)的选项。

### When a task fails

默认情况下，任务失败会停止运行。mise 会停止仍在运行的任务（在 Unix 上发送 SIGTERM），也不再启动新任务，除非是必须执行的 [`depends_post`](/tasks/architecture.html#depends-post) 任务：依赖链上任何深度已启动任务的清理工作。这类清理会照常启动并运行至结束，即使其间有其他任务失败。清理任务自身的 [`depends`](/tasks/task-configuration.html#depends-post) 仍须成功；只要有一项失败，就会跳过该清理。运行以失败任务的状态退出。

With `--continue-on-error`, running tasks finish and the remaining tasks still
start, including tasks that depend on the failed one. At the end, mise lists the
failed tasks and exits with a non-zero status.

如果任务设置了 [`retry`](/tasks/task-configuration.html#retry) 或运行时使用了 `--retry`，就会在上述处理之前重新运行失败任务的命令。如果任务随后通过，它就会被视为不稳定任务。mise 会打印第几次尝试通过，并在运行结束时列出所有不稳定任务，整次运行仍算成功。

```console
$ mise run --retry 2 test
[test] $ ./run-tests.sh
[test] 1 test failed
[test] WARN attempt 1 of 3 exited with status 1, retrying
[test] $ ./run-tests.sh
[test] all tests passed
WARN 1 task(s) passed only on a retry (flaky):
[test] passed on attempt 2
```

<a id="run-report"></a>

### 运行报告

无论任务运行成功、失败、因 Ctrl-C 中断还是因 `--timeout` 停止，`mise run --report-file <PATH>` 都会在运行结束时写入 JSON 报告。CI 面板和代理工具可以读取运行了哪些任务以及运行结果，而无需解析终端输出。设置 `MISE_TASK_REPORT_FILE` 也有相同效果，无需更改命令行。运行启动的任务不会继承 `MISE_TASK_REPORT_FILE`，因此任务内部运行的 `mise run` 不会覆盖报告。即使尚无任务启动（例如正在安装工具时按下 Ctrl-C），也会写入 `cancelled` 报告。此选项和环境变量都不能与 `--dry-run` 同时使用。

```json
{
  "version": 1,
  "status": "failed",
  "started_at": "2026-11-04T12:00:00.000Z",
  "ended_at": "2026-11-04T12:00:01.500Z",
  "duration_ms": 1500,
  "tasks": [
    {
      "name": "lint",
      "args": [],
      "status": "skipped",
      "exit_code": null,
      "duration_ms": 2,
      "started_at": "2026-11-04T12:00:00.100Z",
      "ended_at": "2026-11-04T12:00:00.102Z",
      "lock_wait_ms": 0,
      "attempts": null
    },
    {
      "name": "test",
      "args": ["--quick"],
      "status": "failed",
      "exit_code": 3,
      "duration_ms": 1300,
      "started_at": "2026-11-04T12:00:00.110Z",
      "ended_at": "2026-11-04T12:00:01.410Z",
      "lock_wait_ms": 0,
      "attempts": 1
    },
    {
      "name": "deploy",
      "args": [],
      "status": "not_run",
      "exit_code": null,
      "duration_ms": null,
      "started_at": null,
      "ended_at": null,
      "lock_wait_ms": null,
      "attempts": null
    }
  ]
}
```

`tasks` 按启动顺序列出本次运行调度的所有任务，包括依赖任务，最后列出从未启动的任务。

任务的 `duration_ms` 包含等待 [`lock`](/tasks/task-configuration.html#lock) 的时间，`lock_wait_ms` 就是这段等待时间，因此 `duration_ms - lock_wait_ms` 是任务用于其他所有操作的时间。无需等待的任务（包括未设置 `lock` 的任务）的 `lock_wait_ms` 为 `0`，从未启动的任务则为 `null`。

`attempts` 表示 mise 启动任务命令的次数。如果进行了[重试](/tasks/task-configuration.html#retry)，该值就大于 `1`。如果未启动任何命令，例如任务被跳过、命中缓存或只有依赖项，则为 `null`。被 Ctrl-C 或 `--timeout` 中止的任务也会计入被中止时的那次尝试。

任务的 `status` 为以下值之一：

| 状态          | 含义                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| `passed`     | 已运行并以状态码 0 退出。                                                                                  |
| `flaky` | 首次失败，随后在[重试](/tasks/task-configuration.html#retry)时通过。 |
| `failed`     | 已运行但未成功，或启动失败。`exit_code` 为其退出状态；没有退出状态时为 `null`。                               |
| `cancelled`  | mise 停止了任务：因为 Ctrl-C、`--timeout` 或其他任务失败。                                                 |
| `skipped`    | 无需运行：其[输出已是最新](#skip-tasks-that-are-up-to-date)，或满足了 `skip_if` 条件。                      |
| `cached`     | 结果已从[制品缓存](/tasks/caching.html)恢复。                                                              |
| `not_run`    | 运行在任务启动前结束。                                                                                     |

顶层的 `status` 为 `passed`、`failed`、`cancelled` 或 `timed_out`。参数会像终端输出一样脱敏，包括设置了 `redact = true` 的环境变量值和 URL 中的凭据。只有字段含义发生变化时才会提升 `version`；新增字段不需要更改该值。

## Output

并行运行任务时，mise 会为每行输出标上任务名称（`prefix`）。如果一次只能运行一个任务（单个任务、一条依赖链或 `--jobs 1`），就会直接打印输出（`interleave`）。[`run` 组](#output-in-run-groups)不参与此判断。可通过 `--output`、`MISE_TASK_OUTPUT`、[`task.output`](/configuration/settings.html#task.output) 设置或任务的 [`output`](/tasks/task-configuration.html#output) 属性选择样式：

| Style        | Output                                                                                                                                    |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `prefix`     | Each line, labelled with the task name.                                                                                                   |
| `interleave` | Output as it arrives, without labels.                                                                                                     |
| `keep-order` | Labelled lines; one task streams live while the others are buffered and printed in order.                                                 |
| `replacing`  | Each new stdout line replaces the previous one; stderr is printed as is.                                                                  |
| `summary`    | 任务运行时不输出内容；结束后若成功则显示 `[test] passed in 2.1s`，若失败则显示其全部带标签的输出。                   |
| `timed`      | Labelled stdout lines that stay the task's latest line for at least a second; lines replaced sooner are dropped. Stderr is printed as is. |
| `silent`     | Nothing from tasks or mise except errors.                                                                                                 |

使用 `prefix`、`keep-order` 和 `summary` 时，如果 mise 的标准输出和标准错误流向同一位置（如终端或 `2>&1`），每个任务的输出行会保持写入顺序。此时，mise 会为任务的两个流提供同一条管道。如果两个流分别重定向，或在 Windows 上运行，mise 会读取两条管道，因此相近时间写入不同流的行可能交换顺序。存在需要脱敏的值，或任务输出被缓存、[记录](#read-the-output-of-the-last-run)或[导出为日志](/tasks/opentelemetry.html)时，也可能发生这种情况。

Verbosity is separate from style. `--quiet` hides mise's own messages, such as
`[build] $ cargo build`, and `--silent` also hides the tasks' output. For
example, `mise run --output prefix --quiet test` keeps the labels and hides
mise's messages. To make every task quiet without changing other mise commands,
set [`task.quiet`](/configuration/settings.html#task.quiet) under `[settings]`.
A task can also set its own `quiet` or `silent` property. The `quiet` output
style is deprecated; use `--output interleave --quiet` instead.

### 并行 `run` 组 {#output-in-run-groups}

每次运行时，mise 都会在所有 `run` 步骤开始前，根据你指定的任务及其依赖选择一次默认样式。通过 `{ tasks = [...] }`、`{ task = ... }` 和 `{ parallel = [...] }` 步骤启动的任务不参与选择。因此，下面的 `mise run ci` 会使用 `interleave`，即使 `lint` 和 `test` 同时运行也一样。它们的输出行没有标签，可能交错显示，除非[必须对输出脱敏](#interactive-input)，否则两者都会连接标准输入。

```toml
[tasks.ci]
run = [{ task = "fmt" }, { tasks = ["lint", "test"] }]
```

若要为这些行添加标签，可以运行 `mise run --output prefix ci`、为项目设置 [`task.output`](/configuration/settings.html#task.output)，或在 `lint` 和 `test` 上设置 `output = "prefix"`。`ci` 上的 `output` 不适用于它启动的具名任务，但 `{ parallel = [...] }` 脚本属于 `ci` 的一部分，因此会使用该设置。

```toml
[settings]
task.output = "prefix"
```

### 仅显示失败内容 {#summary-output}

`summary` 会暂存每个任务的输出，直到任务结束。测试套件通过时，每个任务只输出一行，而不是显示每项测试的输出；失败时则会显示失败任务的全部输出。此模式适合 CI 日志和会读取命令所有输出行的编程代理；可在代理环境中设置 `MISE_TASK_OUTPUT=summary`。

```console
$ mise run --output summary test
[test:lint] $ cargo clippy -- -D warnings
[test:lint] error: unused variable: `x`
[test:lint]  --> src/main.rs:12:9
[test:unit] passed in 4.2s
[test:lint] ERROR task failed
```

只有[重试](/tasks/task-configuration.html#retry)后才通过的任务会打印全部输出，包括失败的尝试，最后显示 `[name] flaky: passed on attempt 2`。因其他任务失败而被 mise 停止的任务会打印 `[name] cancelled`，试运行则打印将要执行的命令。mise 保留每个任务最后 64 KiB 的输出，当运行被中断或达到 `--timeout` 时，会打印仍在运行的任务的这部分输出。`raw` 和 `interactive` 任务仍会获得终端。

持续运行的任务（例如开发服务器或文件监视器）在 `summary` 模式下不会输出内容，直到任务退出或运行被中断。若要实时查看输出，请为其设置 `output = "interleave"`。

<a id="read-the-output-of-the-last-run"></a>

### 查看最近一次运行的输出

启用 [`task.logs`](/configuration/settings.html#task.logs) 后，mise 会保存各任务最近一次运行的标准输出和标准错误合并内容。这样即使输出被 `replacing`、`timed`、`silent` 或 `summary` 隐藏，也无需重新运行任务即可查看。任务日志默认关闭；可在 `mise.toml` 中启用：

```toml
[settings]
task.logs = true
```

也可以通过 `export MISE_TASK_LOGS=1` 为当前 shell 启用，然后运行：

```sh
mise run --output replacing test
mise tasks log test          # print the output of the last run
mise tasks log test --path   # print where the log is kept
```

每次运行都会替换该任务之前的日志，每个日志仅保留末尾 4 MiB。日志位于 mise 状态目录（`~/.local/state/mise/task-logs`）下，每个项目中的每项任务各有一个文件，只有当前用户可读取。全局任务会在其运行过的每个项目中分别保存日志；在任何项目之外运行时则共用一个日志。mise 在终端中脱敏的值也会在日志中脱敏。如果命令尚未启动就结束（例如任务先被取消，或程序不存在、不可执行），则会保留之前的日志。

如果任务在 `replacing` 或 `timed` 模式下失败，或在 `summary` 模式下输出超过其保留的 64 KiB，mise 会在错误信息后显示日志路径。

mise 只会记录它读取的输出。`raw` 或 `interactive` 任务会直接使用终端；当没有内容需要脱敏，且制品缓存与 OpenTelemetry 日志导出都没有读取输出时，`interleave` 任务也会直接使用终端。这些任务不会留下日志，并会移除之前运行留下的日志。

## Interactive input

除非任务设置了 `interactive` 或 `raw`，否则只有使用 `interleave` 输出时才会连接标准输入。单个任务、顺序执行的依赖链或 `--jobs 1`（包括它们的 [`run` 组](#output-in-run-groups)启动的任务）默认采用此样式，也可传入 `--output interleave`。其他输出样式均不连接标准输入，包括并行运行任务时默认使用的 `prefix`。必须对输出脱敏时也不会连接标准输入，例如任务接收[密钥](/tasks/task-configuration.html#secrets)，或配置通过 `redact = true` 或 `redactions` 将某个值标记为需要[脱敏](/environments/secrets/#redaction)时。

Set `interactive = true` on a task that needs the terminal, such as one that
prompts. It has exclusive terminal access while it runs. `raw = true` takes
exclusive access for each command instead. Both bypass output redaction and the
artifact cache. See [`interactive`](/tasks/task-configuration.html#interactive)
and [`raw`](/tasks/task-configuration.html#raw).

## Skip tasks that are up to date

Give a task `sources` and `outputs`, and mise skips it while its outputs are up
to date:

```mise-toml [mise.toml]
[tasks.build]
description = "Build the CLI"
run = "cargo build"
sources = ["Cargo.toml", "src/**/*.rs"]
outputs = ["target/debug/mycli"]
```

只要输出比源文件新，且自上次成功运行后没有任何更改，mise 就会打印 `[build] sources up-to-date, skipping`，
而不会运行任务。[任务过期判定条件](/tasks/caching.html#what-makes-a-task-stale)列出了具体检查项。若仍要运行，
请使用 `mise run --force build`。[任务缓存](/tasks/caching.html)还介绍了可恢复已删除输出的制品缓存。

## 运行受变更影响的任务 {#affected-tasks}

`mise run --affected` 只会运行匹配的任务，且任务的 `sources` 中至少包含一个 Git 变更文件：

```mise-toml [mise.toml]
[tasks."test:unit"]
sources = ["src/**"]
run = "cargo test"

[tasks."test:docs"]
sources = ["docs/**"]
run = "vale docs"
```

```sh
# After a commit that touches src/lib.rs, runs test:unit but not test:docs
mise run --affected 'test:*'

# Show why each task was or was not selected, without running anything
mise run --affected --affected-explain --dry-run 'test:*'
```

如果变更的是定义任务的配置文件或其 `file` 指定的脚本，该任务也会受到影响。没有 `sources` 的任务可能读取任何文件，因此只要有变更，mise 就会运行它。没有变更时，`--affected` 不会运行任何任务。选中任务的依赖仍会运行，各任务也仍会进行常规的[是否为最新检查](#skip-tasks-that-are-up-to-date)。若要强制运行它们，请传入 `--force`。

mise 计算变更的方式与在单体仓库中相同：统计 `--affected-base`（默认 `HEAD~1`）和 `--affected-head`（默认 `HEAD`）之间的提交，如果选定的 head 是当前检出，还会计入未提交和未跟踪的文件。`--affected-committed`、`--affected-uncommitted` 和 `--affected-untracked` 可缩小范围，`--affected-json` 会列出选中的任务、选中原因（`changed-source`、`task-config`、`task-file`、`no-sources`，或针对使用 <span v-pre>`{{ usage.* }}`</span> 的源的 `argument-sources`），以及各任务同时运行的 `dependencies`。关于 mise 如何在 CI 中选取修订版，参见[运行受影响的任务](/tasks/workspace-graph.html#affected-tasks)。

在单体仓库根目录（`monorepo_root = true`）下，`--affected` 会改为选择[项目](/tasks/workspace-graph.html#affected-tasks)，并在每个受影响项目中运行匹配的任务。

### `sources` 中的符号链接与子模块 {#affected-symlinks-and-submodules}

mise 会跟随任务目录和任务 `sources` 各上级目录中的符号链接，因为 Git 按文件各自的路径报告变更。若来源用字面路径指定符号链接，也会匹配它的目标。通过通配模式匹配链接时，只会匹配链接的名称。要捕获目标的编辑，请列出目标或写出链接的字面路径。

变更过的子模块会将其发生变化的文件计入子模块路径之下，`sources` 像匹配其他目录一样匹配它们。mise 只能检查已初始化的子模块。未检出时，Git 只报告子模块路径，因此请将路径本身（例如 `sub`）加入 `sources`。mise 会比较父仓库在合并基线和头部为子模块记录的提交。只有子模块检出到头部记录的提交时，才会将其工作区纳入。即使记录的提交没有变更，该子模块中的未跟踪文件也会计入。

在子模块中运行 `--affected` 时，会比较该子模块自己的历史。嵌套在项目中的独立检出目录（例如被忽略的克隆）也会计算自己的变更。

## 将任务拆分到多个 CI 作业 {#sharding}

<Badge type="warning" text="实验性" />

如果测试套件在单个 CI 作业中运行太慢，可以将它分配到多个作业。在任务的 [`shard`](/tasks/task-configuration.html#shard) 中列出要拆分的文件，并通过 `--shard K/N` 为每个作业指定分片：

```mise-toml [mise.toml]
[settings]
experimental = true

[tasks.test]
shard = ["tests/**/*_test.py"]
run = "pytest $MISE_SHARD_FILES"
```

```yaml
# .github/workflows/test.yml
jobs:
  test:
    strategy:
      matrix:
        shard: [1, 2, 3, 4]
    steps:
      - uses: actions/checkout@v4
      - uses: jdx/mise-action@v3
      - run: mise run --shard ${{ matrix.shard }}/4 test
```

```console
$ mise run --shard 2/4 test
[test] shard 2/4: 12 of 47 files
[test] $ pytest $MISE_SHARD_FILES
```

任务通过 `MISE_SHARD_FILES` 接收自己的文件列表，每行一条相对于任务目录的路径，并通过 `MISE_SHARD` 接收分片编号（`2/4`）。mise 不会查看文件内容或自行执行测试，由任务决定如何处理列表。所有分片合在一起，每个文件恰好出现一次。不加引号的 `$MISE_SHARD_FILES` 也会按空格拆分。如果路径中可能有空格，请改为按换行符拆分列表：

```sh
printf '%s\n' "$MISE_SHARD_FILES" | tr '\n' '\0' | xargs -0 pytest
```

mise 按路径对文件排序并轮流分配，使各分片的文件数量相差最多一个。所有作业都会从相同的检出内容计算出相同的分片。分片不考虑各文件的运行耗时，因为 mise 记录的是整个任务的耗时，不记录每个文件的耗时，且各作业无法获取其他作业的计时数据。增删文件会导致其他文件在分片之间移动。

- 没有文件的分片会跳过任务，避免将空列表传给任务，因为很多测试运行器会将空列表理解为“运行全部测试”。如果任务的 `shard` 模式完全匹配不到文件，运行就会失败，以免模式写错导致所有作业都通过。
- 未列出 `shard` 文件的任务（例如该任务的依赖）会在每个分片中完整运行。如果本次运行中没有任何任务列出这些文件，mise 会发出警告。
- 分片运行不会因为[源文件已是最新](#skip-tasks-that-are-up-to-date)而跳过任务，也不会使用[制品缓存](/tasks/caching.html)。由于每个分片运行不同的文件，任务的源文件会被标记为过期，确保下次不带 `--shard` 运行时仍会运行全部文件，即使分片写出了更新的输出也一样。

`--shard` 可与 [`--affected`](#affected-tasks) 组合使用。`--affected` 决定是否运行任务，`--shard` 从完整列表中选取分片。若 `test` 未受影响，`mise run --affected --shard 2/4 test` 就不运行任何内容，否则会运行其全部文件划分成四片后的第二片。

## 查看任务耗时

mise 会记录此项目中每次任务运行的参数、开始时间、耗时，以及任务是成功、失败、从制品缓存恢复、跳过还是取消。[`mise tasks history`](/cli/tasks/history.html) 会按时间顺序列出运行记录；`--summary` 会为每项任务显示一行：

```sh
$ mise tasks history --summary
Task   Runs  Failed  Median  Last    Last status
build  12    1       41.20s  38.91s  ok
lint   8     0       6.05s   5.87s   ok
test   10    2       62.04s  58.30s  failed
```

中位数只统计实际执行且成功的运行，代表任务的典型开销。用户或智能体在选择要运行哪些检查前，可以据此找出耗时的任务。`--json` 会输出相同数据供脚本使用：

```sh
mise tasks history --summary --json | jq -r '.[] | "\(.task) \(.median_ms)"'
```

相同摘要也会出现在 [`mise tasks info <task> --json`](/cli/tasks/info.html) 的 `history` 字段，以及 [`mise tasks ls --json`](/cli/tasks/ls.html) 所列每项任务的数据中。这样，已在读取任务定义的工具无需再运行一条命令，就能获知任务耗时。任务尚未运行时，该字段为 `null`：

```sh
mise tasks info test --json | jq '.history | {median_ms, last_status}'
```

耗时指任务从就绪到结束的墙上时间，包括解析环境和等待 [`lock`](/tasks/task-configuration.html#lock) 的时间，但不包括依赖项；依赖项会作为独立运行记录。没有实际运行内容的任务（例如只列出 `depends` 的任务）不会被记录。

运行记录按项目保存（单体仓库中使用仓库根目录），路径为 `$MISE_STATE_DIR/task-history/`。每项任务最多保留 [`task.history_limit`](/configuration/settings.html#task.history_limit) 条记录（默认为 20 条）。将 [`task.history`](/configuration/settings.html#task.history) 设为 `false` 可停止记录。记录过程不会导致任务运行失败，`mise run --dry-run` 也不会写入记录。

参数会像终端输出一样脱敏，并移除 URL 凭据。如果任务在解析其环境前就结束，例如因 source 未过期而跳过，日志会不包含参数，因为 mise 尚不知道该环境会登记哪些密钥。

## 文件更改时重新运行任务

[`mise watch`](/cli/watch.html) 会运行任务，并在其源文件更改时重新运行：

```sh
mise watch build
```

mise 会监视任务及其依赖项的 `sources`。未指定 `sources` 的任务会监视当前目录。对于会持续运行的进程
（如开发服务器），可在每次更改时重启：

```sh
mise watch --restart dev
```

需要阻塞等待文件更改的脚本或编程代理可以使用 `--once`，无需自行循环休眠和轮询。mise 启动时不会运行任务，而是等待任务的某个 source 发生变化，再运行一次任务并以任务的退出状态结束：

```sh
mise watch test --once && echo "tests pass after the change"
```

`--once` 会隐含 `--postpone`。如果 watchexec 在任何文件更改前停止，mise 会以 1 退出。若要继续监视，但在第一次运行失败时停止，请在不带 `--once` 的情况下传入 `--exit-on-error`。

Separate several tasks with `:::`, as with `mise run`. Without a task name,
`mise watch` runs the `default` task. `mise watch` uses
[watchexec](https://github.com/watchexec/watchexec); install it with
`mise use watchexec` or put it on `PATH` yourself.

`mise watch` 会将 `--debounce`、`--clear` 和 `--shell` 等 watchexec 标志继续传给 watchexec。
watchexec 的 `--env` 和 `--quiet` 在此命令中写作 `--watchexec-env` 和 `--watchexec-quiet`，因为
`-E` 和 `-q` 保留为 mise 自身的 `--env` 和 `--quiet`：

```sh
mise watch -E dev --watchexec-env LOG_LEVEL=debug build
```

## 在其他修订版运行任务

`--at REV` 会在另一个 Git 提交中的状态下运行任务，不会更改当前检出目录。你可以用它回答“在 `main` 上运行这个测试也会失败吗？”之类的问题：

```sh
mise run --at main test
mise run --at HEAD~1 bench > before.txt
```

mise 会在状态目录下创建分离 HEAD 的 [`git worktree`](https://git-scm.com/docs/git-worktree) 并检出 REV，然后使用该修订版自己的配置、任务和工具运行任务。结束后会移除 worktree，任务失败、超时（`--timeout`）或按下 Ctrl-C 时也会清理。进程以任务的状态退出。REV 是提交，当前检出目录中的未提交变更不参与运行。

- 任务会在仓库根目录下与当前 mise 工作目录相同的相对目录中运行。worktree 目录使用当前检出目录的名称。
- 子模块初始化到 REV 所指定的状态，以现有克隆为参考，只获取其中缺少的对象。只有当前检出目录中运行位置或仓库内某个上级目录受信任，或者 REV 在该位置包含受信任的配置（如 `conf.d` 目录），才会初始化，因为子模块 URL 由 REV 决定。偏执模式下不会初始化子模块，即使配置通过 `trusted_config_paths` 获得信任。当前检出目录及 REV 仓库中的 Git 钩子均不会运行。
- 忽略的文件不会出现在新 worktree 中，例如 `target/`、`node_modules/` 或 `.env`。传入 `--at-setup CMD` 可进行准备。该命令会在任务启动前，以普通 shell 命令形式在 worktree 中与 mise 工作目录相对应的位置运行（不是任务的 `dir`），不会使用 mise 环境。`MISE_RUN_AT_SOURCE` 会设为当前检出目录，`MISE_RUN_AT_REV` 会设为该提交；任务运行时也会获得这两个变量：

  ```sh
  mise run --at main --at-setup 'cp -R "$MISE_RUN_AT_SOURCE/node_modules" .' test
  ```

  使用 `--dry-run` 时，mise 会打印准备命令而不执行。`--timeout` 只限制任务，不限制准备命令。

- 如果在一次 `--at` 运行中（即设置了 `MISE_RUN_AT_REV` 时）再次运行 `mise run --at`，命令会被拒绝。

- 仅在 worktree 内查找配置。因此，检出目录或 worktree 上方的 `mise.toml` 均不生效，全局配置除外。只有你可以读取该 worktree 的目录。

- 任务所需的[守护进程](/daemons.html)会像普通 `mise run` 一样在运行结束后继续运行，但其项目目录会随 worktree 一起删除。`mise daemons prune` 会停止这些守护进程并删除其状态。

REV 中的配置属于同一项目的另一个提交，因此它与仓库主检出目录共享[信任状态](/cli/trust.html)，和其他链接 worktree 一样。如果主检出目录未受信任，`--at` 会在任何内容启动前拒绝运行。mise 不会单独信任 REV 中的配置：不会通过提示、`--yes` 或 `mise run` 对当前运行目录配置采用的方式来信任。在[安全模式](/paranoid.html)中，信任与文件路径和内容绑定；由于每次运行都会创建新路径，REV 中的配置始终不受信任。

## Task environment {#task-environment}

任务会使用项目的[环境变量](/environments/)和工具，并额外获得以下变量：

| 变量                          | 值                                                                                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MISE_ORIGINAL_CWD`         | The directory where you ran mise.                                                                                                                                                                      |
| `MISE_CONFIG_ROOT`          | The [config root](/configuration.html#config-root) of the file that defines the task, such as `~/proj` for both `~/proj/mise.toml` and `~/proj/.config/mise.toml`.                                     |
| `MISE_PROJECT_ROOT`         | The root of the project that defines the task, whichever directory you run it from. In a monorepo, the subproject's directory. For a global or remote task, the project you run it in.                 |
| `MISE_MONOREPO_ROOT`        | The directory whose config sets `monorepo_root = true`. Set only in a [monorepo](/tasks/monorepo.html).                                                                                                |
| `MISE_TASK_NAME`            | The task's name as `mise tasks ls` shows it. A file task's name has no script extension unless another task already has the shorter name; see [file task names](/tasks/file-tasks.html#task-grouping). |
| `MISE_TASK_FILE`            | The task's script: the file task itself, or the file named by a TOML task's `file`. For a TOML task with an inline `run`, the config file that defines it.                                             |
| `MISE_TASK_DIR`             | The directory that contains `MISE_TASK_FILE`.                                                                                                                                                          |
| `MISE_AFFECTED` | 在 [`mise run --affected`](/tasks/workspace-graph.html#affected-env) 下为 `1`。 |
| `MISE_AFFECTED_BASE` | `--affected` 比较时使用的基准修订版。使用 `--affected` 时设置。 |
| `MISE_AFFECTED_HEAD` | `--affected` 比较时使用的目标修订版。使用 `--affected` 时设置。 |
| `MISE_TASK_COLOR`           | The ANSI sequence for the task's label color. Empty when colors are off, the task is quiet, or the output style shows no label (`interleave`, `silent`).                                               |
| `MISE_TASK_MATRIX` | 任务使用的[矩阵](/tasks/matrix.html)组合，例如 `node@20 pnpm@9`。只为设有矩阵的任务设置。 |
| `MISE_TASK_LOCKS`           | 任务持有的[锁](/tasks/task-configuration.html#lock)，以逗号分隔；也包括从父任务继承的锁。仅在任务持有或继承锁时设置。                       |
| `MISE_ENV`                  | The active [config environments](/configuration/environments.html), comma-separated, when any are set.                                                                                                 |
| `TRACEPARENT`, `TRACESTATE` | The task's trace context, when [OpenTelemetry](/tasks/opentelemetry.html#trace-propagation) export is on.                                                                                              |
| `usage_*`                   | The values of the task's [arguments and flags](/tasks/task-arguments.html).                                                                                                                            |

For a TOML task in `~/proj/.config/mise.toml`, `MISE_TASK_DIR` is
`~/proj/.config`, while `MISE_CONFIG_ROOT` is `~/proj`. When you print with
`MISE_TASK_COLOR`, reset the color after your text:

```sh
printf '%smessage\033[0m\n' "$MISE_TASK_COLOR"
```
