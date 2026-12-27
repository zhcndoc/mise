---
description: "使用源文件和输出，避免输入未变时重新构建项目。"
---

# 跳过无变化的工作 {#skip-unchanged-work}

使用源文件和输出，避免输入未变时重新构建项目。

## Skipping work

### `skip_if`

类型：`string`。

mise 会在任务运行前执行的 Shell 命令。如果命令以 0 退出，mise 会跳过任务、打印 `skip_if condition met, skipping`，并将任务视为成功；
其他退出状态则会继续运行任务。可用于依赖文件未记录状态的操作，例如检查另一项工具是否已配置：

```mise-toml
[tasks.setup]
skip_if = "examplectl workspace show"
run = "examplectl workspace init"
```

该命令会在任务目录中使用任务的 Shell、环境和沙箱运行，时间在 [`depends`](/tasks/dependency-order.html#depends) 之后、[`confirm`](/tasks/task-configuration.html#confirm) 之前。
其输出会被丢弃，也不会接收 stdin，因此无法进行交互提示。它不会获得任务的 [`secrets`](/tasks/task-configuration.html#secrets)，因为 mise 只会为实际运行的任务解析密钥。
命令无法启动、超时（与任务共用 [`timeout`](/tasks/task-configuration.html#timeout)）或被信号终止时，任务会失败。与 `confirm` 一样，它支持 Tera 模板和任务参数；文件任务可使用
`#MISE skip_if="..."`。`mise run --force` 会跳过此检查直接运行任务，`mise run --dry-run` 则只打印命令而不执行。

被跳过的任务不算已完成工作，因此其依赖任务即使 [`sources`](/tasks/incremental-builds.html#sources) 仍是最新状态也会跳过。若缺少某项内容时应让任务失败而非跳过，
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

相对路径以任务的 [`dir`](/tasks/task-configuration.html#dir)（未设置时为配置根目录）为起点，可用 `..` 访问上级文件：

```mise-toml
[tasks.build]
dir = "packages/web"
run = "npm run build"
sources = ["src/**/*.ts", "../../node_modules/**"]
outputs = ["dist"]
```

`sources` 和 `outputs` 可以使用任务已解析的 [`usage`](/tasks/task-configuration.html#usage) 参数，在检查新鲜度或缓存之前完成渲染：

```mise-toml
[tasks.compile]
usage = 'arg "<target>"'
run = "compile {{ usage.target }} --output dist/{{ usage.target }}"
sources = ["src/{{ usage.target }}/**"]
outputs = ["dist/{{ usage.target }}"]
```

条目可通过 `@group:<name>`（[`task_config.input_groups`](/tasks/task-configuration.html#task_config.input_groups)）引用具名分组，[`task_config.global_inputs`](/tasks/task-configuration.html#task_config.global_inputs) 则为配置根目录下的每个任务添加模式。

#### 上游项目的源文件 {#upstream-sources}

在[工作区项目图](/tasks/workspace-graph.html)中，为 glob 模式加上 `^` 前缀（或使用 `!^` 排除），即可将其应用于当前任务所属项目依赖的所有上游项目。参见[上游源文件](/tasks/workspace-graph.html#upstream-sources)。

`mise run --affected` 使用 gitignore 规则将更改的文件与 `sources` 匹配。在 monorepo 根目录中，`go.mod` 等不带路径的名称可匹配任意子目录中的文件，而 `./go.mod`（或在项目中使用 `../../go.mod`）只匹配指定的那个文件。

#### Excluding sources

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

为加快新鲜度检查，如果某个目录中不可能有源文件，mise 就不会进入该目录。例如，目录不匹配模式开头的某一部分（`packages/*/src/**/*` 模式下的 `packages/*/node_modules`），或者被以 `/**` 结尾的 `!` 条目排除（`!**/node_modules/**`），或被 [`!@gitignore`](/tasks/incremental-builds.html#excluding-files-git-ignores) 忽略。此优化采用保守策略，只要 `!` 条目之后有任何正向匹配条目，即使与之无关，也会取消跳过。`task_source_files()` 仍会遍历已排除的目录。不以 `/**` 结尾的条目（例如 `!**/node_modules`）仅排除直接匹配的路径，其下的文件仍可能是源文件，因此 mise 仍会遍历。

#### 排除 Git 忽略的文件 {#excluding-files-git-ignores}

`!@gitignore` 条目会从前面各条目匹配到的文件中排除被 Git 忽略的内容，例如已安装的依赖、构建输出和编辑器缓存。与 `!` 模式一样，它按顺序计算，后续条目可以重新包含已忽略的路径。一个任务忽略的输出是另一个任务的输入时，这一点尤其重要：

```mise-toml
[tasks.build]
sources = ["pkg/**", "!@gitignore", "pkg/dist/**"]
run = "npm run build"
```

在这里，`pkg/` 下的文件只要未被 Git 忽略就是源文件。即使 `.gitignore` 列出了 `dist/`，`pkg/dist/` 下的每个文件仍是源文件。Git 跟踪的文件即使匹配了忽略规则，也依然是源文件。对 [`--affected`](/tasks/ci.html#affected-tasks) 而言，这还包括已删除的文件。如果任务的 `sources` 匹配它，该任务仍会受到影响。

mise 读取仓库自身的规则，包括工作树中的所有 `.gitignore` 和 `.git/info/exclude`。它不使用全局排除文件（`core.excludesFile`），因此每台机器上都会将相同的文件视为源文件。与 Git 一样，子模块内使用该子模块自己的规则和受跟踪文件。在 Git 工作树或克隆仓库中运行的任务使用相应仓库的规则，即使它位于外层仓库忽略的文件夹中也一样。`.git` 内的文件始终会被排除。在 Git 工作树之外，此条目不会排除任何内容。

如果 `!@gitignore` 后面没有正向匹配条目，mise 就会像 `git ls-files` 和 ripgrep 一样，不进入 Git 忽略的目录。因此，即使旁边有一个被忽略的大型 `node_modules` 目录，`["**/*.png", "!@gitignore"]` 仍能快速执行。包含 Git 跟踪文件的目录不视为被忽略，仍会遍历。如果在 `!@gitignore` 之后添加正向匹配条目，mise 就会重新遍历被忽略的目录，之后再排除其中的文件。可添加 `!**/node_modules/**` 来跳过大型目录。`mise watch` 本就会忽略 Git 忽略的内容，参见 [`watch`](/tasks/incremental-builds.html#watch)。

#### 依赖失效 {#dependency-invalidation}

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

类型：`{ enabled?: bool, audit?: bool, sandbox?: bool, env?: string[], command_inputs?: string[] }`。默认值：如果设置了 [`task_config.cache`](/tasks/task-configuration.html#task_config.cache)，则使用该值，否则为 `{ enabled = false, audit = false, sandbox = false, env = [], command_inputs = [] }`。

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

返回[任务配置](/tasks/task-configuration.html)。
