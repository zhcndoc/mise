---
description: 当锁文件发生变化或输出文件缺失时，运行 npm install、uv sync 等项目包安装命令。
socialDescription: 在锁文件变化或输出文件缺失时安装项目依赖。
---

# 项目依赖 <Badge type="warning" text="experimental" /> {#project-dependencies}

`mise deps` 会在所跟踪的文件发生变化或输出文件缺失时，运行包管理器的安装命令来安装项目依赖，例如 `node_modules` 或 Python 虚拟环境。使用 `[tools]` 安装包管理器本身，使用 `[deps]` 安装项目依赖。

::: warning 实验性功能
`mise deps` 目前仍是实验性功能。可像下方示例一样，在 `[settings]` 下设置 `experimental = true`，或设置环境变量 `MISE_EXPERIMENTAL=1` 来启用。
:::

如果不确定哪个安装步骤失败，请[追踪缺少的 Node 软件包](/learn/first-failure.html)，从首次报错一直查到测试通过。

## 快速开始 {#quick-start}

对于包含 `package.json` 和 `package-lock.json` 的 npm 项目，添加以下配置：

```toml [mise.toml]
[settings]
experimental = true

[tools]
node = "24"

[deps.npm]
auto = true
```

安装 Node.js，确认 mise 能识别该提供程序，然后安装依赖并查看提供程序为何已是最新：

```sh
mise install
mise deps install --list
mise deps install npm
mise deps install npm --explain
```

设置 `auto = true` 后，每当提供程序过期，`mise exec` 和 `mise run` 也会先运行该提供程序。只有输入文件存在时提供程序才会启用，因此如果项目还没有锁文件，请先用包管理器生成一个，例如运行 `mise exec --no-deps -- npm install`。

## 启用和禁用提供程序 {#configuration}

只配置项目实际使用的提供程序；mise 不会自动检测它们。空表可以启用内置提供程序，但不会让它自动运行：

```toml
[deps.uv]
```

要关闭某个提供程序（例如从其他配置文件继承的提供程序），请使用：

```toml
[deps]
disable = ["npm"]
```

此配置会阻止提供程序运行，但不会移除已安装的依赖。运行 `mise deps install --list` 可查看生效的提供程序及其启用状态。

## 内置提供程序 {#built-in-providers}

每个内置提供程序都预设了源文件、输出和安装命令：

| 提供程序        | 源文件                                                 | 受跟踪的输出                     | 默认命令                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------- |
| `npm`           | `package.json`, `package-lock.json`                                                                               | `node_modules/`                  | `npm install`                                                    |
| `yarn`          | `package.json`, `yarn.lock`                                                                                       | `node_modules/`                  | `yarn install`                                                   |
| `pnpm` | `package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、工作区成员的 `package.json` | `node_modules/` | `pnpm install` |
| `bun`           | `package.json`, `bun.lock` or `bun.lockb`                                                                         | `node_modules/`                  | `bun install`                                                    |
| `deno`          | `deno.json`、`deno.jsonc`、`package.json`、`deno.lock` | 可选的 `node_modules/`           | `deno install`                                                 |
| `aube` | `package.json`、`aube-lock.yaml`、`aube-workspace.yaml`、`pnpm-workspace.yaml`、工作区成员的 `package.json` | `node_modules/` | `aube install` |
| `go`            | `go.mod`、`go.sum`                                     | 可选的 `vendor/`                 | 如果存在 `vendor/`，则为 `go mod vendor`，否则为 `go mod download` |
| `pip`           | `requirements.txt`                                     | 可选的 `.venv/`                  | `pip install -r requirements.txt`                              |
| `poetry`        | `pyproject.toml`、`poetry.lock`                        | 可选的 `.venv/`                  | `poetry install`                                                |
| `uv` | `pyproject.toml`、`uv.lock`、工作区成员的 `pyproject.toml` | 可选的 `.venv/` | `uv sync` |
| `bundler`       | `Gemfile`、`Gemfile.lock`                              | 可选的 `vendor/bundle/`          | `bundle install`                                                |
| `composer`      | `composer.json`, `composer.lock`                                                                                  | `vendor/`                        | `composer install`                                               |
| `dart`          | `pubspec.yaml`, `pubspec.lock`                                                                                    | `.dart_tool/package_config.json` | `dart pub get`                                                   |
| `flutter`       | `pubspec.yaml`, `pubspec.lock`                                                                                    | `.dart_tool/package_config.json` | `flutter pub get`                                                |
| `git-submodule` | `.gitmodules`                                          | 声明的子模块目录                 | `git submodule update --init --recursive`                       |

只有项目中存在所需输入文件时，提供程序才会启用。大多数提供程序需要对应的锁文件；例外包括 `go`（`go.mod`）、`pip`（`requirements.txt`）、`dart` 和 `flutter`（`pubspec.yaml`），以及 `git-submodule`（非空的 `.gitmodules`）。pub 工作区中的成员会跟踪工作区的包配置文件。

只有在提供程序成功运行后，mise 才会开始检查可选输出是否被删除。这让默认将依赖安装到项目目录之外的包管理器也能正常使用。`pip` 提供程序不会创建或选择虚拟环境；如果希望 pip 将依赖安装到 `.venv`，请先配置 [Python 虚拟环境激活](/lang/python.html#automatic-virtualenv-activation)。

`bundler` 提供程序还会跟踪其环境实际采用的 `ruby`。Gem（尤其是 `vendor/bundle/ruby/<ABI>/` 中随项目管理的 Gem）属于某个 Ruby 版本，所以项目通过 `mise.toml`、`.tool-versions`、`.ruby-version` 或 `MISE_RUBY_VERSION` 切换 Ruby 时，即使 `Gemfile.lock` 未更改，`bundler` 也会被视为过期。

默认命令执行普通安装，不一定会严格使用锁文件。若要求 npm 根据锁文件执行干净安装，请覆盖 `run`：

```toml
[deps.npm]
run = "npm ci"
```

命令是否运行仍由新鲜度检查决定。即使所跟踪内容没有变化，也可以传入 `--force` 强制运行。

## 自定义提供程序 {#custom-providers}

你可以为任何将输入文件转换为输出的项目专属步骤定义提供程序。以下示例假设 `@graphql-codegen/cli` 和 `prisma` 已是项目依赖，并且相应脚本和配置均已存在：

```toml
[deps.codegen]
sources = ["schema/*.graphql", "codegen.yml"]
outputs = ["src/generated/"]
run = "npm run codegen"
description = "生成 GraphQL 类型"

[deps.prisma]
sources = ["prisma/schema.prisma"]
outputs = ["node_modules/.prisma/"]
run = "npx prisma generate"
```

### 提供程序选项 {#provider-options}

以下选项适用于自定义和内置提供程序：

| 选项          | 类型     | 描述                                                                       |
| ------------- | -------- | -------------------------------------------------------------------------- |
| `auto`        | bool     | 过期时在 `mise exec` 和 `mise run` 前运行（默认值：`false`）。              |
| `sources`     | string[] | 用于判断新鲜度的文件或 glob 模式。                                          |
| `outputs`     | string[] | 提供程序保持最新所必须存在的文件或目录。                                    |
| `run`         | string   | 提供程序过期时要运行的命令。                                                |
| `skip_if` | 字符串 | 单独决定是否需要执行 `run` 的[检查命令](#skip-if)。 |
| `env`         | table    | 命令使用的环境变量。                                                        |
| `dir`         | string   | 源文件、输出和命令所使用的基准目录。                                        |
| `description` | string   | 输出中显示的描述。                                                          |
| `depends`     | string[] | 必须先成功完成的其他提供程序。                                              |
| `timeout`     | string   | 命令的最长运行时间，例如 `"30s"` 或 `"5m"`（默认不设限制）。              |

对于内置提供程序，设置 `sources` 或 `outputs` 会替换其默认值，而不是在默认值上追加。空数组（如 `outputs = []`）会关闭相应的路径跟踪，也会关闭该内置提供程序提供的所有可选输出跟踪。

相对路径和 glob 模式会在应用 `dir` 后，以提供程序的配置根目录为基准解析；绝对路径则按原样使用。例如，pnpm 工作区将已安装的依赖放在某个应用目录下时，可以覆盖根目录级别的默认值：

```toml
[deps.pnpm]
sources = ["pnpm-lock.yaml", "packages/app/package.json"]
outputs = ["packages/app/node_modules"]
```

### 模板和环境变量 {#templates-and-environment-variables}

String values in provider configuration accept [Tera templates](/templates.html)
such as <span v-pre>`{{ config_root }}`</span>,
<span v-pre>`{{ env.NAME }}`</span>, and <span v-pre>`{{ vars.name }}`</span>.
Shell-style variables such as `$NAME` and `${NAME:-default}` are expanded after
the templates, following the same
[`env_shell_expand`](/configuration/settings.html#env_shell_expand) setting as
`[env]` values.

```toml
[vars]
package = "api"

[deps.codegen]
sources = ["schemas/$SCHEMA_NAME.graphql"]
outputs = ["generated/${SCHEMA_NAME:-default}/"]
env = { OUTPUT_PACKAGE = "{{ vars.package }}" }
run = 'npm run codegen -- "$OUTPUT_PACKAGE"'
```

`$SCHEMA_NAME` 的值来自环境变量；如果 `${SCHEMA_NAME:-default}` 未设置，则会回退为 `default`。没有默认值的未定义变量会保持原样并给出警告；使用 `${NAME:-}` 可以将其默认设为空字符串。

在 `run` 中，配置加载时会渲染 Tera 表达式；`$VAR` 表达式则留给提供程序的 shell 在命令运行时展开，因此 `run` 可以使用提供程序 `env` 表中的值。需要作为单个参数传递的 shell 展开式应加引号。提供程序 ID 和环境变量名称不使用模板。Tera 模板无效时，会在任何提供程序命令启动前作为配置错误报告。

## 执行顺序与并行 {#order-and-parallelism}

没有 `depends` 的提供程序会并行运行，最多并行数由 [`jobs`](/configuration/settings.html#jobs) 设置决定。包含 `depends` 的提供程序会等待其依赖项成功完成后再运行。如果依赖项失败，依赖它的提供程序会被跳过。检测到循环依赖时会发出警告，并跳过循环中的提供程序。

```toml
[deps.uv]
auto = true

[deps.ansible-galaxy]
auto = true
depends = ["uv"]
run = "ansible-galaxy install -r requirements.yml && touch .galaxy-installed"
sources = ["requirements.yml"]
outputs = [".galaxy-installed"]
```

此配置假设 uv 项目声明了 `ansible-core`，且其虚拟环境已加入 `PATH`，例如通过 `_.python.venv` 实现。`uv` 完成后才会启动 `ansible-galaxy` 提供程序。`depends` 只控制已配置提供程序的执行顺序；它不会启用提供程序，也不会安装包管理器。

## 自动运行提供程序 {#auto-install}

设置 `auto = true` 的提供程序过期时，会在以下命令执行前运行：

- [`mise run`](/cli/run.html) runs a task
- [`mise exec`](/cli/exec.html) runs a command

这些自动运行使用与 `mise deps` 相同的源文件和输出。它们会在命令启动前处理已跟踪文件的变化，但不会将依赖升级到更新的上游版本。要在某次调用中跳过自动运行：

```sh
mise run --no-deps build
mise exec --no-deps -- npm test
```

要在每次调用时都跳过它们，请将 [`deps.auto`](/configuration/settings.html#deps.auto) 设为 `false`。在不能更改命令的环境中，例如自动调用 `mise run` 的 CI 作业，可设置 `MISE_DEPS_AUTO=false`：

```sh
MISE_DEPS_AUTO=false mise run build
```

即使关闭此设置，`mise deps` 仍会运行提供程序。

### 过期警告 {#staleness-warnings}

在[已激活的 shell](/shell-setup.html)中，`auto = true` 的提供程序过期时，mise 会列出提供程序名称和过期原因并发出警告：

```text
mise WARN  deps: npm (package-lock.json changed); run `mise deps`
```

mise 会在进入目录时检查，也会在这些提供程序的 `sources` 变更后的下一个提示符出现时再次检查，例如执行 `git pull` 之后。

要在提供程序持续过期时接收提醒，请将 [`status.deps_stale_reminder`](/configuration/settings.html#status.deps_stale_reminder) 设为一个时间间隔。经过该时长后，警告会在下一次提示符出现时再次显示，直至你运行 `mise deps`：

```toml
[settings]
status.deps_stale_reminder = "1h"
```

此警告从不执行 [`skip_if`](#skip-if) 命令，因此不会列出设置了该命令的提供程序。

要关闭此警告，请将 [`status.show_deps_stale`](/configuration/settings.html#status.show_deps_stale) 设为 `false`：

```toml
[settings]
status.show_deps_stale = false
```

## 新鲜度检查方式 {#freshness-checking}

当所需输出均存在，且自上次成功运行以来所跟踪的内容均未改变时，提供程序即为最新状态。跟踪内容包括 `sources` 中各文件的内容，以及生效命令（`run` 字符串、shell、`env` 和 `dir`）。否则提供程序会被视为过期，mise 将运行它。

- 首次运行时，带有源文件的提供程序处于过期状态。
- mise 首次检测到可选输出后，该输出就必须持续存在。
- mise 创建的虚拟环境（例如通过 `python.uv_venv_auto` 创建）会使跟踪它的每个 provider 持续处于过期状态，直到该 provider 运行。
- 具有输出但没有源文件的自定义提供程序，只要输出存在就会保持最新；仅修改命令不会触发重新运行。
- 既没有源文件也没有输出的提供程序每次都会运行。

mise 不会逐个检查已安装的依赖，不会查找更新的上游版本，也不会发现未跟踪的外部包缓存被删除。请在 `sources` 中列出命令结果所依赖的输入文件。状态保存在 `$MISE_STATE_DIR/deps/`，而非项目目录中；其中只保存哈希值，不保存命令或环境变量的值。

要查看新鲜度判断结果或即将运行的命令，请使用：

```sh
mise deps install npm --explain
mise deps install --dry-run
```

只有提供程序处于最新状态时，`--explain` 才会以状态码 0 退出。如果提供程序过期或未启用（例如缺少锁文件），则会以非零状态码退出，因此可用于 CI 检查。若要运行因跟踪状态未能发现文件变化的提供程序，请传入 `--force`。

### 用 `skip_if` 调用命令判断 {#skip-if}

如果包管理器比文件更能准确判断是否缺少内容（例如软件包安装在项目之外），请设置 `skip_if`：

```toml
[deps.bundler]
auto = true
skip_if = "bundle check --dry-run"
```

命令以 0 退出表示提供程序是最新的，其他任何退出状态都表示已过期，mise 会运行该提供程序。判断只依据退出状态，不考虑 `sources`、`outputs`、命令或运行时的更改，也不考虑该提供程序之前是否运行过。因此，已装好所有内容的新工作树会跳过安装，而删除的包会重新安装。

该命令与 `run` 使用相同的 Shell、目录、环境和 `timeout`。它的输出会被丢弃，也不会收到标准输入。命令无法启动、超时或 Shell 本身被信号终止都会报错。如果信号终止的是命令内部的进程，mise 收到的就是 Shell 的退出状态。`--force` 会跳过检查，直接运行提供程序。

设置 `auto = true` 后，每次执行 `mise run` 和 `mise exec` 前都会运行检查，因此请尽量让检查快速完成。`--explain` 和 `--dry-run` 也会运行检查，所以检查应只读取信息，不更改任何内容。

实际运行时，设有 `depends` 的提供程序会等它依赖的提供程序运行完再检查，因此可以依赖它们安装的内容。预览不会运行任何提供程序。如果有依赖项需要运行，`--dry-run` 会将检查留到实际运行时，`--explain` 则按当前文件状态检查。预览也不会安装工具，如果缺少工具，mise 会发出警告，因为安装后检查结果可能不同。

检查被中断（Ctrl-C 或退出状态为 130）时会报错并停止，不会执行 `run`。

## Monorepos

默认情况下，`mise deps` 只会运行当前项目配置文件中定义的提供程序，以及全局配置中的提供程序。要运行所有显式配置的 monorepo 根目录中的提供程序，请传入 `--monorepo`：

```toml
monorepo_root = true

[monorepo]
config_roots = ["apps/*", "packages/*"]
```

```sh
mise deps --monorepo
```

此功能要求显式设置 [`[monorepo].config_roots`](/tasks/monorepo.html#explicit-config-roots)；mise 不会在任意子目录中搜索提供程序。monorepo 根目录配置中的提供程序也会包含在内，因为该配置属于每个选定配置根目录的层级结构，这与 `mise install --monorepo` 的行为相同。

Monorepo 提供程序 ID 会包含其配置根目录，因此同一个提供程序可以出现在多个项目中。例如，两个 uv 提供程序分别命名为 `//apps/api:uv` 和 `//apps/worker:uv`。使用限定名称配合 `--only`、`--skip` 或提供程序参数：

```sh
mise deps --monorepo --only //apps/api:uv
mise deps install //apps/worker:uv --monorepo
```

不带 `//` 前缀的 `depends` 项会在同一配置根目录内解析，因此 `apps/api` 中配置 `depends = ["uv"]` 的提供程序依赖的是 `//apps/api:uv`。

当 `mise run` 运行另一个配置根目录中的任务（例如 `mise run //apps/api:build`）时，该配置根目录中 `auto = true` 的提供程序会先运行。同时还会运行当前项目（若从 monorepo 根目录调用，则为根目录项目）和全局配置中的自动提供程序。

如果只涉及一个嵌套项目，使用 `dir` 选项会更简单：

```toml
[deps.uv]
dir = "apps/api"
```

## 添加和移除依赖 {#adding-and-removing-packages}

`mise deps add` 和 `mise deps remove` 会运行包管理器相应的添加和移除命令，并更新项目清单（例如 `package.json`）及锁文件。依赖名称需采用 `ecosystem:package` 格式：

```sh
mise deps add npm:react
mise deps add npm:@types/react@19
mise deps add -D npm:vitest        # dev dependency
mise deps remove npm:lodash
```

这些命令支持 `npm`、`yarn`、`pnpm`、`bun`、`deno`、`aube`、`dart` 和 `flutter`。它们会先安装 `[tools]` 中缺失的工具，不需要配置 `[deps]` 条目，但如果已配置提供程序的 `dir`，则会使用该目录。其他提供程序请直接运行包管理器，例如 `mise exec -- uv add httpx`。

## 升级项目依赖 {#upgrade}

在锁文件所在目录中运行 `mise deps upgrade`。即使没有 `[deps]` 条目，它也会查找下列各组成对的文件，并在 mise 环境中运行包管理器。如果用到 Bundler、Cargo、Go 或 uv，请先安装。各管理器使用自己的更新策略及发布时间限制。Go 还可能更新清单文件。若要定期以拉取请求的形式接收这些更新，请参见[更新拉取请求](/dev-tools/upgrade-prs.html)。

| 提供程序 | 清单 | 锁文件 | 更新方式 |
| --------- | ---------------- | ---------------------------------------- | ---------------------- |
| `bundler` | `Gemfile`        | `Gemfile.lock`                           | `bundle lock --update` |
| `cargo`   | `Cargo.toml`     | `Cargo.lock`                             | `cargo update`         |
| `npm` | `package.json` | 下方首个匹配的 JavaScript 锁文件 | 内嵌的 aube |
| `uv`      | `pyproject.toml` | `uv.lock`                                | `uv lock --upgrade`    |

`npm` 提供程序使用 mise 自带的 aube。它会按以下顺序更新首个存在的锁文件，其他文件保持原样。

1. `aube-lock.yaml`
2. `pnpm-lock.yaml`
3. `bun.lock`（仅限文本格式）
4. `yarn.lock`（Classic 或 Berry）
5. `npm-shrinkwrap.json`
6. `package-lock.json`

共享的工作区锁文件包含根项目及其成员的依赖。使用 `shared-workspace-lockfile=false` 时，请在每个拥有锁文件的项目中分别运行命令。更新时会禁用生命周期脚本和 pnpmfile 钩子，且不改动 `package.json` 和 `node_modules`。Aube 写入的 npm 锁文件格式为版本 3，pnpm 锁文件格式为版本 9，因此旧文件的格式可能发生变化。提交前请确认客户端支持新格式。例如，npm 6 无法使用 npm v3 锁文件安装。

```sh
mise deps upgrade --dry-run  # preview matching updates
mise deps upgrade npm        # update only the JavaScript lockfile
mise deps upgrade uv         # update only uv.lock
mise deps upgrade            # update all detected lockfiles
```

### Go 模块 {#go-modules}

在模块根目录运行 `mise deps upgrade go`，更新包和测试的依赖。Go 可能**同时**更改 `go.mod` 和 `go.sum`，包括 Go 版本和工具链指令。两个文件都必须已存在。mise 运行时会设置 `GOWORK=off` 并清除 `GOFLAGS`，确保只更新一个模块。通过拉取请求升级时，本地 `replace` 指令必须使用指向模块的相对路径，且这些模块的 `go.mod` 文件须已提交到同一仓库。

使用 `mise deps upgrade go --package github.com/google/uuid` 可选择单个模块。此操作会执行 `go get github.com/google/uuid@upgrade`，并允许 Go 按需调整其他模块。重复传入 `--package` 可选择多个模块。

Go 无法强制执行发布时间限制。如果适用的最短发布时间大于零，mise 会在刷新任何项目依赖之前停止。请选择其他提供程序，或用 `mise deps upgrade go --minimum-release-age 0s` 显式禁用此限制。

### Ruby gems

运行 `mise deps upgrade bundler` 可刷新 `Gemfile.lock`，无须安装 gem 或编辑 `Gemfile`。要更新指定的 gem 及其依赖，请使用 `mise deps upgrade bundler --package rake --package rack`。

显式限制发布时间需要支持 `bundle lock --cooldown` 的 Bundler。mise 将等待时间向上取整到整天，冷却期适用哪些源由 Bundler 决定。Gemfile 和 gemspec 都是可执行的 Ruby 代码，因此请只在你信任的项目中运行升级。

对于拉取请求，请先提交本地路径 gem 的 gemspec 及其在 `Gemfile.lock` 中的条目。请使用相对路径和默认的 gemspec 通配模式。提交引入的 Gemfile，并在 `eval_gemfile` 中使用字面量相对路径。这些路径中应避免符号链接。请取消设置 `BUNDLE_APP_CONFIG`，使 Bundler 使用项目配置。

### 提高版本要求 {#raise-version-requirements}

对单个提供程序使用 `--bump`，可以同时修改清单和刷新锁文件。请先预览更改，尤其是跨主版本升级时。

```sh
mise deps upgrade cargo --bump --dry-run --json
mise deps upgrade cargo --bump --package phf --package phf_codegen
mise deps upgrade npm --bump --package typescript --minimum-release-age 7d
```

mise 会检查工作区成员和根目录。如果 Cargo 中未带运算符的版本要求允许最新稳定版，就保留原写法，否则 mise 会使用兼容的版本系列，例如 `2` 或 `0.5`。npm 的精确版本仍会精确固定。简单的 `^` 和 `~` 范围会保留运算符和精度。复合范围、Git、路径和工作区引用保持不变。如果同一清单中为一个包设置了多个 Cargo 别名，mise 会跳过它。要在整个 npm 工作区提高版本要求，需要共享锁文件。npm 还会检查简单的 overrides 和 resolutions。可用 `--age-exclude NAME` 为个别 crates.io 包设置例外。不带 `--bump` 时，`mise deps upgrade cargo --package serde` 只会刷新锁文件中的该 crate 及必需的传递依赖变更。直接运行 `mise upgrade --deps --bump` 仍只会提高工具的版本要求。

### 限制版本发布时间 {#limit-release-age}

要让新版本先经过一周观察期，请运行 `mise deps upgrade --minimum-release-age 7d`。同一选项也适用于 `mise upgrade --deps`，包括 PR 模式。若不指定此选项，各包管理器将沿用自己的默认值。

对于 Cargo 和 npm，修复锁定版本中已知漏洞的发行版无需等待。mise 会在 [OSV.dev](https://osv.dev) 查询来自公共注册表的锁定软件包，仅放行每条公告指明的修复版本。如果修复版本有锁定版本所没有的安全公告，仍需要等待，除非之后的版本同时修复两项问题。如果查询失败，mise 会发出警告，并对每个版本采用等待策略。

- uv 会收到一个绝对的 `--exclude-newer` 日期。内嵌的 aube 以分钟为单位严格执行最短发布时间限制，并向上取整。包管理器的排除项仍然适用。如果现有固定版本发布时间晚于截止时间，两种解析器都可能选择更早的版本。
- 使用 Cargo 1.97 或更高版本时，mise 会将解析结果写入临时锁文件。它会对照 crates.io 检查新增的注册表条目（包括传递依赖），并在必要时要求 Cargo 用符合条件的版本重新解析。如果重新解析失败、新增外部源无法验证或缺少发布数据，mise 就会保留原有 Cargo.lock 并报告错误。已有的固定版本可以保持不变。

`cargo update` 可能会在不更新任何包的情况下，将某个 crate 从一个已锁定版本切换到另一个已锁定版本。如果 Cargo 仍接受旧的 Cargo.lock，mise 就会保留它，因此这类运行不会创建拉取请求。实际更新时，版本未变的注册表或 Git crate 会保留原来依赖的版本，或采用这些依赖在同一兼容范围内升级到的版本。这需要 Cargo 1.97 或更高版本。

请在工作区根目录运行此命令。即使包管理器实际会更新父级的锁文件，成员目录下仍可能残留旧锁文件。mise 每次更新前都会检查工作区，遇到这种情况会拒绝执行。对于 uv，这需要 `uv workspace dir`。显式升级会为 uv 命令覆盖 `UV_FROZEN`、`UV_LOCKED`、`UV_PROJECT` 和 `UV_WORKING_DIR`。

除非你指定了相应的包管理器，否则命令会跳过缺少配对文件的项。各条命令按顺序执行，首次失败即停止。此前的更改会留在工作树中。更新不会运行安装提供程序或记录安装状态。请等升级完成后再运行 `mise deps`，并确认提供程序目录和所有 uv 环境覆盖项指向同一项目。

要同时更新项目工具和软件包，请使用 `mise upgrade --deps`。添加 `--bump` 还可更新 `mise.toml` 中的工具版本要求。要在项目测试任务通过后将更改放入[同一个 GitHub 拉取请求](/dev-tools/update-automation.html#single-pull-request)：

```sh
mise upgrade --bump --deps --pr --pr-verify test
```

### 为单个提供程序创建拉取请求 {#pull-requests}

`mise deps upgrade --pr` 可为任一提供程序创建拉取请求，包括 `docker` 和 `github-actions` 提供程序，也支持 `--bump`。这些操作都不在 `mise upgrade --deps` 的执行范围内。每个提供程序都有自己的 `mise/deps-<provider>` 分支，便于分别合并各项更新：

```sh
mise deps upgrade github-actions --minimum-release-age 7d --pr
mise deps upgrade docker --minimum-release-age 7d --pr
mise deps upgrade cargo --bump --package serde --pr --pr-branch mise/deps-serde
mise deps upgrade --pr      # every detected lockfile, on mise/deps
```

提交只包含该更新负责的文件，包括锁文件、自定义提供程序声明的文件、`--bump` 提高版本要求的清单，或 CI 提供程序编辑的工作流、Dockerfile 和 `actions.lock`。如果其他受跟踪文件发生变化，就会停止创建拉取请求。不属于该更新的新文件不会纳入提交。由于 `git status` 无法显示索引中标为 `assume-unchanged` 或 `skip-worktree` 的文件的更改，只要任何文件带有这些标记，命令就会拒绝运行。mise 为更新调用的工具无法读取 GitHub 令牌变量，因此用于发布拉取请求的令牌只由 mise 持有。如果分支已有面向其他基分支的开放拉取请求，mise 会保持该分支不变。使用 `--bump` 或 `docker`、`github-actions` 提供程序时，描述会逐项列出已更新的包或引用，普通锁文件刷新则只列出文件。

与 `mise upgrade --pr` 一样，检出目录会保持原样，后续运行会强制推送分支并更新开放的拉取请求。如果提交的所有更改都已进入基分支，就会关闭拉取请求。对于含有你自己提交的分支，在你删除分支前不会做任何改动。`--pr-base`、`--pr-title` 和 `--pr-verify` 的用法也相同。此命令需要干净的工作树和 GitHub 令牌。要定期更新工具和多个提供程序的依赖，请配合 `mise upgrade --pr` 配置 [`[upgrade_prs]`](/dev-tools/upgrade-prs.html#split-updates-into-groups)。

### Docker 镜像 {#docker-images}

运行 `mise deps upgrade docker` 可固定或刷新 Docker Hub 和 GitHub Container Registry 上公开镜像的摘要。此提供程序需要显式指定，它会查找 Dockerfile 中以字面量指定的 `FROM` 镜像和 `# syntax=` 指令，以及 GitHub 工作流中的作业容器和服务。它会跳过构建阶段、变量和其他注册表。

```sh
mise deps upgrade docker --dry-run --json
mise deps upgrade docker --package alpine --bump --minimum-release-age 7d
mise deps upgrade docker --exclude-path tests --exclude-package postgres:16
```

默认情况下，mise 会保留标签。在 Docker Hub 上，`--bump` 还可以升级数字段数相同的数字标签，以及代号相同的日期标签。Ubuntu LTS 标签会保持在 LTS 系列内。可多次传入 `--package`，指定镜像名或 `name:tag`，以缩小扫描范围。没有标签的镜像使用 `latest` 解析摘要。

设置了发布时间限制时，mise 会检查 Docker Hub 标签的推送时间或 GitHub 包版本的创建时间。读取 GitHub 包版本可能需要具有包读取权限的令牌。如果 mise 无法验证日期，预览会将更新标记为 `deferred` 并保留当前引用。使用 `--age-exclude` 可豁免特定镜像。

### GitHub Actions

使用 `mise deps upgrade github-actions` 更新 GitHub Actions、可复用工作流和组合操作。此提供程序需要显式指定，它使用 [arbitre](https://github.com/jdx/arbitre) 验证现有固定版本、选择发行版并写入带版本注释的提交 SHA。它遵循项目 `.github/arbitre.yaml`（或 `.github/arbitre.yml`）中的 `update` 策略，如果没有 arbitre 文件，也会读取旧名称 `jactionlint.yaml`。策略文件不能是符号链接。如果在 mise 写入新的固定版本前策略文件发生变化，升级会停止。若仓库跟踪了 `.github/workflows/actions.lock`，mise 还会运行 GitHub 独立提供的 `gh-actions-lock`，在保留 SHA 固定方式的同时刷新并验证该文件。

如果项目和 `PATH` 上都没有这两个工具，mise 会安装它们。`--dry-run` 也会安装，因为预览需要这些工具来判断改动。mise 使用项目指定的版本，否则使用最新发行版。这次安装不运行项目钩子，不使用 GitHub 令牌，并保留项目锁文件。可用 `mise use arbitre gh-actions-lock` 将它们添加到项目并选择版本。

```sh
mise deps upgrade github-actions --dry-run --json
mise deps upgrade github-actions --bump --package actions/checkout --minimum-release-age 7d
```

请在具备 Git 和 GitHub 访问权限的仓库根目录运行。默认情况下，mise 不会在已知的不同主版本间升级。使用 `--bump` 可包含此类更新。重复传入 `--package` 或 `--exclude-package` 并指定准确的操作名称，可缩小更新范围。`--age-exclude owner/repo` 可免除该仓库的冷却期。arbitre 以整天为单位接收发布时间限制，因此 mise 会向上取整。未通过验证的引用会使升级停止。预览在临时仓库中运行解析器，不会修改你的文件。

::: warning
jactionlint 已更名为 arbitre。如果只安装了 `jactionlint`，mise 仍会运行它并打印弃用警告。请运行 `mise use arbitre` 切换。
:::

### 升级其他生态系统的依赖 {#upgrade-another-ecosystem}

项目可以注册自己的升级命令。对于依赖声明全部位于 `mix.exs` 的 Mix 项目，将以下内容添加到项目的 `mise.toml` 中，安装 Mix 后运行 `mise deps upgrade hex`。

```toml
[deps.hex.upgrade]
files = ["mix.exs", "mix.lock"]
run = "mix deps.update --all"
```

mise 会在包含所列文件副本的临时目录中，使用 mise 环境运行命令。请用相对于项目根目录的路径列出现有 UTF-8 文件，包括命令读取的所有配置。不接受符号链接。成功后只会复制回这些文件的更改。Shell 变量 `MISE_DEPS_ROOT` 指向实际项目目录，方便定位脚本。请使用可信代码，临时目录不会阻止命令访问其他文件或网络。

升级与安装相互独立。在该项目根目录运行 `mise deps upgrade` 或 `mise upgrade --deps` 时会执行升级，PR 模式也一样，此模式要求已提交所有列出的文件。`--dry-run` 会打印命令。如果自定义的 `yarn`、`pnpm`、`bun` 或 `aube` 升级同时列出了 `package.json` 和检测到的锁文件，就会优先于自动 npm 升级执行。要显式选择内嵌的 aube，请使用 `mise deps upgrade npm`。其他提供程序的文件列表不能重叠。

Shell 刷新无法选择软件包、提高个别版本要求或强制执行发布时间限制。mise 会在运行前拒绝这些选项。要跳过某项自定义升级，请使用项目或全局配置的 `[deps]` 下的 `disable` 列表。升级模板可以使用 `vars`、`env` 和 `get_env`。在发现阶段，mise 会从模板环境中过滤 GitHub 凭据并禁用 `exec()`，试运行时也一样。

### 规划单项升级 {#plan-individual-upgrades}

如果某个生态系统支持选择软件包或按发布日期筛选，请将 `run` 替换为两条命令。两者都在 mise 环境下运行，并通过标准输入接收 JSON 请求。每条命令都从所列文件的全新副本开始执行。本例中的两个脚本由项目提供。

```toml
[deps.hex.upgrade]
files = ["mix.exs", "mix.lock"]
plan = 'python3 "$MISE_DEPS_ROOT/scripts/hex.py" plan'
apply = 'python3 "$MISE_DEPS_ROOT/scripts/hex.py" apply'
```

运行 `mise deps upgrade hex --bump --package ecto --dry-run --json` 可查看选中的更改。规划程序收到的请求类似如下。

```json
{
  "version": 1,
  "provider": "hex",
  "files": ["mix.exs", "mix.lock"],
  "bump": true,
  "packages": ["ecto"],
  "cutoff": null,
  "changes": []
}
```

除非 `bump` 为 true，否则规划程序应遵循当前版本要求。`packages` 列表为空表示选择所有包。将 JSON 数组打印到标准输出，将诊断信息发送到标准错误。每个文件与包的组合只能出现一次。当前版本和建议版本均使用字符串。

```json
[
  {
    "path": "mix.exs",
    "name": "ecto",
    "from": "~> 3.12",
    "to": "~> 3.13",
    "breaking": false,
    "published_at": "2025-05-01T00:00:00Z"
  }
]
```

mise 按确切包名和包含边界的 `cutoff` 时间戳筛选。如果有截止时间，每项选中的建议都需要 `published_at` 时间戳。`breaking` 默认为 false。提供程序负责判断版本顺序和兼容性，也必须对它执行的所有传递依赖更新强制应用截止时间。

未指定 `--dry-run` 时，mise 会将相同的请求发送给 `apply`，但 `changes` 中只包含选中的建议。请应用这些更改并刷新锁文件，失败时以非零状态退出。如果未选中任何项，mise 就会跳过 `apply`。在 `apply` 执行后，mise 会重新生成计划。如果规划程序对同一文件、包和当前版本再次提出更改，无论建议更新到什么版本，都表示 `apply` 没有完成该更改，更新将失败。因此请根据文件的实际状态生成计划。组合命令 `mise upgrade --deps` 会请求一次 `bump` 为 false 的刷新，PR 模式下也一样。

### 通过插件共享提供程序 {#share-a-provider-as-a-plugin}

已安装的 vfox 插件可以提供相同的两项操作。在项目中通过插件的本地名称进行配置。此示例假定你已安装名为 `mix-updates` 的插件，且它实现了两个钩子。

```toml
[deps.hex.upgrade]
files = ["mix.exs", "mix.lock"]
plugin = "mix-updates"
```

运行 `mise deps upgrade hex --dry-run --json` 查看建议，然后运行 `mise deps upgrade hex --package ecto` 应用其中一项。mise 不会仅仅因为升级配置提到了某个插件就安装它。

插件会以 Lua 表的形式接收[相同的请求](#plan-individual-upgrades)。各钩子分别在独立进程中运行，使用全新的项目文件副本。请从 `hooks/deps_upgrade_plan.lua` 返回更改数组。空表表示没有需要升级的内容。

```lua
function PLUGIN:DepsUpgradePlan(ctx)
    -- Project-specific code reads files and checks the package registry.
    return require("mix").plan(ctx.files, ctx.bump, ctx.cutoff)
end
```

在 `hooks/deps_upgrade_apply.lua` 中只写入选中的更改，解析锁文件并返回 `true`。要中止操作，请抛出错误或返回 `false, message`。此示例假定插件提供自己的 `mix` 模块。

```lua
function PLUGIN:DepsUpgradeApply(ctx)
    return require("mix").apply(ctx.changes, ctx.cutoff)
end
```

## 全栈项目示例 {#example-full-stack-project}

此示例假设仓库根目录包含 npm 和 uv 项目，两个锁文件均已提交，Prisma 已作为项目依赖安装，并且 npm 中定义了 `codegen` 脚本：

```toml [mise.toml]
[settings]
experimental = true

[tools]
node = "24"
python = "3.14"
uv = "latest"

[deps.npm]
auto = true

[deps.uv]
auto = true

[deps.prisma]
auto = true
depends = ["npm"]
sources = ["prisma/schema.prisma", "package-lock.json"]
outputs = ["node_modules/.prisma/"]
run = "npx --no-install prisma generate"

[deps.frontend-codegen]
depends = ["npm"]
sources = ["schema.graphql", "codegen.ts", "package-lock.json"]
outputs = ["src/generated/"]
run = "npm run codegen"
```

`mise deps` 会并行运行过期的 `npm` 和 `uv` 提供程序。`prisma` 和 `frontend-codegen` 会等待 `npm` 完成，之后两者可以并行运行。`frontend-codegen` 没有设置 `auto = true`，因此只会在运行 `mise deps` 时执行，不会在每次 `mise exec` 或任务启动前运行。

所有可用参数请参阅 [`mise deps`](/cli/deps.html)、[`mise deps install`](/cli/deps/install.html)、[`mise deps add`](/cli/deps/add.html) 和 [`mise deps remove`](/cli/deps/remove.html)。
