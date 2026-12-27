---
description: "根据 Cargo、uv、Go、Gradle 和 Node.js 工作区推断单体仓库中的项目及其依赖关系，并运行受影响的任务及其上游任务。"
socialDescription: "根据 Cargo、uv、Go、Gradle 和 Node.js 工作区推断单体仓库项目，并运行受影响的任务。"
---

# 工作区项目关系图 {#workspace-project-graph}

mise 可以读取 Cargo、uv、Go、Gradle 和 Node.js 工作区清单，从而识别[单体仓库](/tasks/monorepo.html)包含哪些项目及其依赖关系。你可以使用该图只运行受更改影响的项目中的任务、先运行上游项目的任务，并将 Node.js 软件包脚本导入为任务。

项目关系图与配置根目录相互独立。配置根目录用于告诉 mise 任务配置的位置；项目关系图则由各生态系统的清单推断而来。项目无需自带 `mise.toml` 也可以出现在图中。

在小型 Node 工作区中[改动一个软件包并预测受影响的测试](/tasks/workspace-example.html)。无需安装 npm 依赖即可完成练习。

## 设置项目关系图 {#set-up-the-graph}

将仓库根目录标记为 monorepo 根目录，并设置 `[monorepo].config_roots`：

```toml
# 仓库根目录中的 mise.toml
monorepo_root = true

[monorepo]
config_roots = ["apps/*", "packages/*"]
```

未设置 [`config_roots`](/tasks/monorepo.html#explicit-config-roots) 时，mise 会退回到已弃用的文件系统遍历方式并显示警告。无论项目是否有 mise 配置，都会出现在关系图中。`packages/*` 这样的 glob 会静默跳过没有配置的项目；如果显式指定一个没有配置的项目路径，则每次 mise 加载任务时都会显示警告。

查看 mise 发现的项目：

```sh
mise tasks graph            # 列出每个项目的 ID、根目录、依赖项和元数据
mise tasks graph --explain  # 显示各项目、边和任务由哪个提供方及文件提供
mise tasks graph --json     # 以 JSON 格式输出相同信息
```

`--explain` 还会显示提供方建议的任务字段（例如 inputs 或 outputs）来自哪个提供方和清单。来自 [`[monorepo.projects]`](#project-overrides) 覆盖配置的值会标记为 `configuration`。JSON 输出会在每个项目的 `provenance`、`dependency_provenance` 和 `tasks` 字段中提供相同信息。任务建议包含字段级来源信息，因此其他工具可以分辨某个输出声明来自 `turbo.json` 还是根任务默认值。

## 项目提供方 {#providers}

| 提供方   | 发现依据                                                          | 项目 ID                        | 依赖关系边来源                                                                                                  |
| -------- | ----------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Cargo    | 根目录 `Cargo.toml` 中的 `[workspace]` 表                          | `cargo:<package.name>`         | `path` 依赖，包括声明了 `workspace = true` 的依赖                                                              |
| uv       | 根目录 `pyproject.toml` 中的 `[tool.uv.workspace]` 表              | `uv:<normalized project.name>` | `[tool.uv.sources]` 中声明 `workspace = true` 或包含 `path` 的条目                                              |
| Go | 根 `go.work` 中的 `use` 指令 | `go:<module path>` | 指向 `go.work` 中另一个模块的 `require` 指令 |
| Gradle   | 根目录 `settings.gradle(.kts)` 中的 `include` 指令                 | `gradle:<project path>`        | `dependencies {}` 块中的 `project(":x")` 引用                                                                  |
| Node.js  | `pnpm-workspace.yaml` 或根目录 `package.json` 中的 `workspaces`    | `node:<package name>`          | `dependencies`、`devDependencies`、`optionalDependencies` 和 `peerDependencies` 中指向工作区软件包的条目       |

项目 ID 来自生态系统元数据，而不是目录，因此移动项目不会改变其 ID。每个提供方都会直接解析清单：构建项目图不需要安装 `cargo`、`uv`、Python、`go`、Gradle 或 Node.js 包管理器；运行导入的 Node.js 脚本则需要安装相应的包管理器。

如果依赖项解析到项目自身，就不会创建依赖边。如果推断出的依赖边形成循环，[`mise tasks graph`](/cli/tasks/graph.html) 会报告该问题，你可以通过项目覆盖打破循环。

### Cargo 工作区 {#cargo-workspaces}

mise 会展开工作区的 `members` 模式并遵循 `exclude` 设置；如果工作区清单也包含 `[package]`，还会纳入根软件包。与 Cargo 相同，工作区根目录内由路径依赖引用的软件包也会自动纳入。工作区之外的路径仍属于外部依赖，不会加入关系图。每个软件包都必须设置 `[package].name`。`mise tasks graph` 会将软件包根目录和根目录中的 `Cargo.toml` 报告为工作区定义来源。

普通、开发、构建和目标平台专属依赖表中带本地 `path` 的依赖会形成依赖边。重命名依赖按路径解析；声明了 `workspace = true` 的依赖会从根 `[workspace.dependencies]` 表中获取路径。只指定版本号的依赖、注册表依赖、工作区之外的路径依赖，以及位于排除路径下的依赖都会被忽略。

### uv 工作区 {#uv-workspaces}

mise 会展开 `members` glob 并遵循 `exclude` 设置。根目录 `pyproject.toml` 含有 `[project]` 表时，根项目也会纳入关系图；没有该表的虚拟工作区根目录不算项目。每个项目都必须定义 `[project].name`。mise 会将 `my_package`、`my.package` 和 `my-package` 等等效拼写规范化为同一 ID：`uv:my-package`。

monorepo 根目录下的本地目录来源也会作为项目纳入，即使它们已从 uv 工作区中排除，因此路径依赖仍能建立依赖边。

mise 会从 `[project].dependencies`、可选依赖组、`[dependency-groups]` 和 uv 的旧版 `dev-dependencies` 中读取依赖。只有匹配的 `[tool.uv.sources]` 条目通过 `workspace = true` 选择了工作区成员，或通过 `path` 指向仓库中的项目目录时，才会添加依赖边。除非工作区成员覆盖某项依赖的来源，否则根目录中的来源声明会应用于工作区成员。如果来源是包含环境标记的数组，只要其中有一个本地选项就会添加依赖边，因为关系图与平台无关。注册表、Git、URL、wheel、源码归档和外部工作区来源都不会添加项目或依赖边。

### Go 工作区 {#go-workspaces}

mise 会读取单独的 `use` 指令和 `use` 块。每个列出的目录都必须包含带有 `module` 指令的 `go.mod`。monorepo 根目录以外的模块会被忽略，因为关系图中的项目根目录必须是相对于仓库的路径。

如果某个模块的 `go.mod` 通过 `require` 指定了另一个工作区模块的路径，无论是单独的 `require` 行，还是 `require ( ... )` 块中的条目，都会依赖该模块。`// indirect` 需求也会添加依赖边，无需 `replace`。对 `go.work` 之外模块的需求不会添加依赖边。

在工作区模式下，某个模块可以在没有 `require` 的情况下导入另一个工作区模块，所以 `go.mod` 无法反映全部依赖边。可通过覆盖配置补充：

```toml
[monorepo.projects."go:example.com/acme/api"]
depends_add = ["go:example.com/acme/lib"]
```

### Gradle 工作区 {#gradle-workspaces}

mise 会以 Groovy 或 Kotlin 语法读取单体仓库根目录的 `settings.gradle` 或 `settings.gradle.kts` 中的字面 `include` 指令。它不会运行 Gradle 或其包装器。项目 ID 使用 Gradle 自身的项目路径：`:app` 会成为 `gradle::app`，`:services:person-service` 会成为 `gradle::services:person-service`，根项目则为 `gradle::`。只有根项目本身带有构建脚本时才会纳入；对于 `include(":services:api")` 隐含的 `:services` 等父项目，也只有其存在构建脚本时才会纳入。`project(":x").projectDir = file("...")` 重映射会设置项目根目录；否则，根目录就是路径所指的目录。绝对路径或包含 `..` 的根目录会被跳过，因为项目根目录必须位于仓库之内。

依赖边来自项目构建脚本顶层 `dependencies {}` 块中的字面引用：`project(":lib")`、`project(path: ":lib")` 和 `project(path = ":lib")`。mise 不会识别通过 `subprojects {}`、`allprojects {}`、`project(":x") {}` 或约定插件添加的依赖；请使用[项目覆盖配置](#project-overrides)添加这些依赖。mise 不会读取 `includeBuild`、版本目录或类型安全的项目访问器。修改 settings 脚本会影响所有项目。

Gradle settings 是可执行脚本，因此 mise 不会猜测其含义。如果 `include` 参数不是字符串字面量（例如变量、插值、拼接，或遍历文件系统的循环），如果 `include` 带有条件或位于代码块内，如果 `projectDir` 不是 `file("...")` 字面量，或者两个 settings 脚本同时存在，mise 都会报告错误。请在 `[monorepo.projects]` 下声明项目，以接管该提供方的发现结果：

```toml
[monorepo.projects."gradle::app"]
root = "app"

[monorepo.projects."gradle::lib"]
root = "lib"
```

### Node.js workspaces

mise 会通过以下文件发现 npm、pnpm、Yarn 和 Bun 工作区软件包：

- `pnpm-workspace.yaml`
- 根目录 `package.json` 中的 `workspaces` 数组
- `workspaces` 的单模式字符串写法
- Yarn Classic 的对象写法 `workspaces.packages`

两个文件同时存在时，以 `pnpm-workspace.yaml` 确定工作区成员。任何包管理器的根目录 `package.json` 只要设置了 `name`，也会作为项目纳入，因此其中的 `scripts` 可以像其他软件包的脚本一样运行。支持正向和排除模式、递归 `**` glob，以及 `packages/{web,api}` 这样的花括号模式。发现过程中会跳过 `.git` 和 `node_modules`，但不会读取 `.gitignore` 或 `.ignore` 文件。

每个软件包都必须在 `package.json` 中设置 `name`。`mise tasks graph` 还会报告软件包根目录、工作区定义文件和检测到的包管理器。

依赖名称与另一个工作区软件包完全匹配时，就会建立依赖边。版本字符串按不透明文本处理：`workspace:*`、`catalog:`、`*`、版本范围或其他写法都会建立相同的依赖边，mise 不会解析或比较这些值。四种依赖类型都会计入，包括开发依赖。如果实际构建关系与清单不同，请在项目覆盖中使用 `depends`、`depends_add` 或 `depends_remove`。

#### 没有工作区时 {#node-without-workspace}

当 [`task.auto_infer`](#node-package-scripts) 包含 `node`，且 `pnpm-workspace.yaml` 或 `workspaces` 均未声明工作区时，项目包括根 `package.json` 以及 [`[monorepo].config_roots`](/tasks/monorepo.html#explicit-config-roots) 中各目录的 `package.json`。无须添加 `workspaces` 就可运行这些项目的脚本。

若 `package.json` 缺少可用的 `name`、无法读取，或采用了较早目录已使用的名称，就会跳过。mise 会逐个发出警告，但同时没有 `name` 和 `scripts` 的 `package.json` 不会触发警告。各软件包会优先使用自身的 `packageManager` 字段和锁文件来选择软件包管理器，再参考根项目。根项目拥有所有其他项目之外的文件，因此 [`--affected`](#affected-tasks) 会因其中某个文件改动而选中根项目。根锁文件也属于此类文件：没有工作区时，它只锁定根软件包。

## 运行受影响项目的任务 {#affected-tasks}

[`mise run --affected <task>`](/cli/run.html) 只会在发生更改的项目，以及依赖这些项目的项目中运行任务。更改可以是两个 Git 版本之间的提交，也可以是工作区中的编辑：

```sh
# 在 HEAD 或未提交的编辑影响到的项目中运行 build
mise run --affected build

# 仅考虑尚未提交的更改
mise run --affected --affected-uncommitted --affected-untracked build

# 显示每个项目入选的原因，但不实际运行
mise run --affected --affected-explain --dry-run build

# 将入选项目以 JSON 输出，但不运行任务
mise run --affected --affected-json build

# 比较指定的版本
mise run --affected --affected-base origin/main --affected-head HEAD test
```

A bare task name such as `build` means `//...:build`, the task of that name in
every project. mise combines three sources of change:

- 已提交的变更，即 `<base>...<head>` 中 head 一侧从合并基线起的变更。
- 未提交的变更，即受跟踪文件相对于 `HEAD` 的已暂存和未暂存改动。
- 未跟踪的文件，即 `.gitignore` 未排除的新文件。

只有 head 版本就是当前检出的提交时，工作区更改才会计入。使用其他 `--affected-head` 时，mise 只比较已提交的版本范围。CI 中的工作区通常是干净的，因此结果与只比较已提交版本范围相同。

指定更改来源可缩小项目选择范围。只要指定其中任意来源，其他未指定的来源就不会计入；指定的来源会合并计算：

| 选项                     | 环境变量                    | 计入的更改                 |
| ------------------------ | --------------------------- | -------------------------- |
| `--affected-committed`   | `MISE_AFFECTED_COMMITTED`   | 已提交的版本范围            |
| `--affected-uncommitted` | `MISE_AFFECTED_UNCOMMITTED` | 已暂存和未暂存的编辑        |
| `--affected-untracked`   | `MISE_AFFECTED_UNTRACKED`   | 未跟踪且未忽略的文件        |

使用 `--affected-committed` 可忽略工作区内容，确保每次运行可复现。head 版本不是当前检出提交时，`--affected-uncommitted` 和 `--affected-untracked` 会失败。

mise 将每个更改的文件映射到受影响项目的方式：

| 更改的文件 | 选中的项目 |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 项目内的文件 | 包含该文件且层级最深的项目根目录。 |
| 匹配 [`monorepo.affected_ignore`](#affected-ignore) 的文件 | 不选中任何项目，除非该文件还匹配 `task_config.global_inputs`。 |
| 通过 [`include`](/configuration.html#include) 引入的文件 | 配置中引入该文件的所有项目，以及嵌套在对应配置目录下的项目（因此共享的 `toolsets/go.toml` 只选中引入它的项目）。如果文件位于所有项目之外，且没有项目引入它、引入它的配置位于所有项目之外（如根目录的 `mise.toml`），或 mise 无法读取全部配置，仍会选中所有项目。 |
| 不属于任何项目的工作区根清单 | 只选中匹配的提供程序所对应的项目（[详情](#affected-root-manifests)）。 |
| `pnpm-lock.yaml`、`uv.lock` 或 `Cargo.lock` | 只选中锁文件条目发生变化的项目（[详情](#affected-lockfiles)）。 |
| 位于所有项目之外的其他文件，或匹配 [`task_config.global_inputs`](/tasks/caching.html#inputs-shared-by-every-task) 的文件 | 所有项目。 |

对于每个选中的项目，mise 也会选中直接或间接依赖它的所有项目，然后在这些项目中运行匹配的任务。这些任务的依赖照常运行，因此选中的任务仍有可能在未更改的项目中运行前置任务。

### 确定锁文件更改影响的项目 {#affected-lockfiles}

对于 `pnpm-lock.yaml`、`uv.lock` 和 `Cargo.lock`，mise 会比较合并基线与目标修订版（或适用时的工作树）中的锁文件，仅选中受条目变动影响的项目：

| 锁文件 | 归属规则 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Cargo.lock` | 直接或间接依赖条目被添加、移除或更改的软件包的所有 Cargo 工作区成员。 |
| `uv.lock` | 直接或间接依赖条目被添加、移除或更改的软件包的所有 uv 工作区成员。没有 `[project]` 的虚拟 uv 工作区根目录会将自身的 `[dependency-groups]` 安装到共享环境中，因此这些包发生变化时会选中所有 uv 项目。要将选择范围限定在使用某组的成员中，请在这些成员内声明该组。 |
| `pnpm-lock.yaml` | 锁文件条目发生变化的各个 Node.js 工作区包。pnpm 11 及更高版本可将 `pnpm-lock.yaml` 写成两份 YAML 文档，第一份用于锁定 pnpm 本身和配置依赖。如果第一份文档发生变化，就会选中所有 Node.js 项目。 |

如果无法将某项更改归到具体项目，mise 就会退回到选中该生态系统的所有项目。可能的情况包括锁文件无法解析、新增或删除锁文件、添加或移除工作区成员、包列表之外的字段发生变化，或更改的包没有任何工作区成员依赖。其他锁文件按普通文件处理。

### 依赖或读取其他项目的任务 {#affected-task-edges}

在以下情况下，无论任务属于哪个项目，只要匹配也会被选中：

- 通过 `depends` 直接或间接依赖的任务受到影响。例如，`lib` 发生变化后，设置了 `depends = ["//lib:build"]` 的测试会运行
- 更改的文件匹配其 `sources`，例如 `../api/openapi.json`。只有 Git 报告为已更改的文件才能匹配，因此要跟踪生成的文件或被忽略的文件，请在 `depends` 中列出生成它的任务。匹配 `affected_ignore` 的文件，以及 mise 已归到具体项目的锁文件和工作区根清单，不计入此项。使用了任务参数的 `sources` 条目不参与匹配。

mise 不会仅为读取脚本头而获取远程任务。对匹配的远程任务，只有 TOML 定义中的 `sources` 会计入，且只有 TOML 定义中也有 `depends` 时，才会读取文件头中的 `depends`。作为依赖访问的远程任务会被获取，因此其文件头会计入。如果 `--tag` 让 mise 获取匹配任务以读取文件头标签，这些任务的文件头也会计入。

如果 mise 无法解析任务的依赖，就会发出警告，也不会根据这些依赖选中该任务。

这会选中该任务和依赖它的任务。项目图中不会添加新的边，因此不会选中该项目中的其他任务。

既没有清单也没有 [`[monorepo.projects]`](#project-overrides) 条目的配置根目录不算项目。其中的任务会按上述规则选中，也会在某项更改选中所有项目时被选中。如果配置根目录位于 monorepo 根目录之下，其内部文件发生变化时也会选中这些任务。

在 monorepo 根目录之外，`--affected` 无法按项目筛选，因此会根据 `sources` 选择任务。请参阅[运行受改动影响的任务](/tasks/ci.html#affected-tasks)。

`--affected-explain` 会打印每个选中的项目及原因（`changed path`、`workspace-global path`、`lockfile change`、`workspace manifest`、`included config` 或 `depends on affected project`），然后列出匹配的任务及其所属项目：

```text
Affected projects (HEAD~1...HEAD):
  node:@acme/ui (packages/ui)
    changed path: packages/ui/index.js
  node:@acme/web (apps/web)
    depends on affected project: node:@acme/ui
Affected tasks:
  node:@acme/web#build
    affected project: node:@acme/web
  node:@acme/ui#build
    affected project: node:@acme/ui
```

`--affected-json` 会以对象形式输出相同的选择结果，其中包含 `base` 和 `head` 版本、受影响的 `projects`（含根目录和原因），以及匹配的 `tasks`（含项目 ID）。

在受影响项目之外被选中的任务，其 `projects` 列表为空，并会列出 `reasons`（`changed-source`、`affected-dependency`、`changed-path` 或 `global-path`）。如果 mise 无法解析其依赖，`dependencies` 就是 `null`。`--affected-explain` 会在该任务下打印相同的信息。

每个任务也会列出其 `dependencies`：通过 `depends` 和 `depends_post` 直接或间接运行的每个任务，以及各任务所属的项目。依赖任务可能隶属于不受影响的项目。CI 计划程序可以据此恢复任务所需的缓存，或跳过会由另一个选中任务执行的作业。使用 `--skip-deps` 时不会运行其他任务，因此该列表为空。

```json
{
  "name": "//crates/app:build",
  "projects": ["cargo:app"],
  "dependencies": [
    { "name": "//crates/other:prepare", "projects": ["cargo:other"] }
  ]
}
```

mise 按以下优先级选择版本：

1. `--affected-base` 和 `--affected-head`。
2. `MISE_AFFECTED_BASE` and `MISE_AFFECTED_HEAD`.
3. CI 元数据。在 GitHub Actions 中，pull request 会设置 base `origin/$GITHUB_BASE_REF`，head 为 `$GITHUB_SHA`。在 GitLab CI 中，base 为 `$CI_MERGE_REQUEST_DIFF_BASE_SHA` 或 `origin/$CI_MERGE_REQUEST_TARGET_BRANCH_NAME`，head 为 `$CI_COMMIT_SHA`。
4. `HEAD~1` 和 `HEAD`。

两个版本都必须存在于克隆仓库中，因此 CI 需要获取足够的提交历史，例如在 `actions/checkout` 中设置 `fetch-depth: 0`。

### 缩小单个任务的工作范围 {#affected-env}

mise 选择要运行的任务。Vitest 等工具可以进一步缩小各任务的工作范围。使用 `--affected` 时，本次运行中的每个任务（包括依赖任务）都会收到以下变量：

| 变量                          | 值                                                                                                                                                                                                   |
| -------------------- | ------------------------------- |
| `MISE_AFFECTED`      | `1`                             |
| `MISE_AFFECTED_BASE` | mise 解析出的基准修订版 |
| `MISE_AFFECTED_HEAD` | mise 解析出的目标修订版 |

```mise-toml
[tasks.test]
outputs = [] # never skip the task as up to date
cache = { enabled = false }
run = '''
if [ "${MISE_AFFECTED:-}" = 1 ]; then
  exec vitest run --changed="$MISE_AFFECTED_BASE"
fi
exec vitest run
'''
```

```sh
mise run --affected --affected-base origin/main '//packages/...:test'
```

这些修订版是提供给 mise 或由它选中的名称，例如 `origin/main` 或 `HEAD~1`。无论采用哪些[变更来源](#affected-tasks)，都会设置这些变量，工具按自己的规则决定运行范围。

如果任务启动了 `mise run`，该命令会继承这些变量；传入 `--affected` 后默认比较相同的基准和目标修订版。

::: warning
mise 无法判断脚本是否缩小了工作范围：缩小范围的成功运行也会计为完整运行，因此 [`sources`](/tasks/caching.html) 或产物缓存可能跳过之后的完整运行。对于会缩小工作范围的任务，请保留 `outputs = []` 和 `cache = { enabled = false }`。仅省略 `sources` 不够，因为 [`task_config.global_inputs`](/tasks/task-configuration.html#task_config.global_inputs) 会将其添加到所有任务。仅在 `cache.env` 中列出这些变量也不够：缓存键基于 `origin/main` 等名称，即使它指向的提交变化，名称也不会变化。
:::

### 不计入项目变更的文件 {#affected-ignore}

位于所有项目之外的文件（例如 `README.md` 或 `LICENSE`）会选中所有项目。请在 `affected_ignore` 中列出不应触发选择的文件，路径相对于单体仓库根目录：

```toml
[monorepo]
affected_ignore = ["README.md", "LICENSE", ".github/renovate.json", "**/docs/**/*.md"]
```

条目使用与任务 [`sources`](/tasks/caching.html) 相同的通配符语法，因此 `*.md` 可以匹配任意目录中的 Markdown 文件，`!` 前缀可排除某个路径。此设置应用于每个变更文件，不论它是否属于某个项目，所以 `**/docs/**/*.md` 也能避免因项目自身文档修改而选中该项目。`--affected-explain` 和 `--affected-json` 不会列出被忽略的文件。

同时匹配 `affected_ignore` 和 `task_config.global_inputs` 的文件不会被忽略，因为声明它为全局输入更具体。设置 `affected_ignore = ["*.md"]` 和 `global_inputs = ["CHANGELOG.md"]` 时，更改 `CHANGELOG.md` 会选中所有项目，而更改 `README.md` 不会选中任何项目。

### 根工作区清单 {#affected-root-manifests}

如果单体仓库根目录没有项目，定义工作区的文件就不属于任何项目。只要读取文件的提供程序在此仓库中有项目，mise 就会仅选择该提供程序的项目：

| 发生变更的文件 | 选中的项目 |
| ------------------------------------------------------------ | ---------------- |
| `Cargo.toml` | Cargo 项目 |
| `pyproject.toml` | uv 项目 |
| `go.work`、`go.work.sum` | Go 项目 |
| `package.json`、`pnpm-workspace.yaml`、`aube-workspace.yaml` | Node.js 项目 |

如果提供程序没有项目，例如仅含 Node.js 项目的单体仓库中存在无关的 `Cargo.toml`，文件就被视为没有所属项目的普通文件，变更会选中所有项目。

`--affected-explain` 会将原因显示为 `workspace manifest`（`--affected-json` 中为 `workspace-manifest`）。依赖某个已选中项目的项目仍会照常被选中。匹配 `task_config.global_inputs` 的根清单仍会选中每个项目。

如果单体仓库根目录存在项目，例如带 `name` 的根 `package.json`，该项目就拥有此文件，mise 只会选中该项目及依赖它的项目，和其他项目的文件处理方式相同。

## Node.js 软件包脚本 {#node-package-scripts}

mise 可将每个 Node.js 工作区软件包的 `scripts` 导入为任务，软件包无需单独的 `mise.toml`。[没有工作区](#node-without-workspace)的仓库也能使用这项功能。在单体仓库的根配置中启用：

```toml
[settings]
task.auto_infer = ["node"]
```

导入的任务名称由项目 ID、`#` 和脚本名称组成。也可以使用 monorepo 路径运行它，因此路径模式同样可以选中该任务：

```sh
mise run 'node:@acme/web#build'
mise run //apps/web:build
mise //...:test
```

任务在包目录中运行 `<package manager> run <script>` 并透传任务参数。对于 npm，会在脚本名称后添加 `--`，以便向脚本传递选项。mise 依次根据 `pnpm-workspace.yaml`、根目录的 `packageManager` 字段和锁文件（`bun.lock` 或 `bun.lockb`、`pnpm-lock.yaml`、`yarn.lock`、`package-lock.json` 或 `npm-shrinkwrap.json`）选择包管理器，最后回退到 npm。包管理器必须位于 `PATH` 上，例如通过 `[tools]` 提供。[`mise tasks info`](/cli/tasks/info.html) 会将包的 `package.json` 显示为任务来源。

mise 导入的是文本，因此不会将其渲染为[模板](/templates.html)。脚本正文会原样显示为任务描述。如果脚本名称、软件包路径，或适用于该脚本的 `turbo.json` 模式和依赖项包含模板语法（<span v-pre>`{{`、`{%` 或 `{#`</span>），则会跳过该脚本并发出警告，因为 mise 会渲染任务的命令、别名、源、输出和依赖项。

在软件包 monorepo 路径上显式定义 mise 任务后，它会替代导入的脚本。此时使用任一名称都会运行这个显式任务。

## 根任务默认值 {#root-task-defaults}

在根目录的 `mise.toml` 中使用 `[monorepo.task_defaults.<name>]`，为每个项目中的同名任务设置统一默认值：

```toml
[monorepo.task_defaults.build]
sources = ["src/**", "package.json"]
outputs = ["dist/**"]
cache = { enabled = true }

[monorepo.task_defaults.test]
env = { NODE_ENV = "test" }
```

这些默认值适用于 `node:@acme/web#build` 等导入任务，以及 `//apps/web:build` 等显式 mise 任务，覆盖关系图中的每个项目、每个配置根目录和通过覆盖添加的项目。它们只会填充任务尚未设置的字段。

### 任务定义优先级 {#task-definition-precedence}

mise 分两个阶段解析任务定义。首先，显式项目任务会替代同一项目、同名的导入任务，而导入任务使用项目 ID 的名称则会成为该显式任务的别名。

然后，mise 按优先级从高到低填充尚未设置的字段：

1. 任务自身的字段，来自项目配置或提供方。
2. 显式任务通过 `extends` 指定的[任务模板](/tasks/templates.html)。
3. 匹配的 `[monorepo.task_defaults.<name>]` 条目。

`env`、`vars` 和 `tools` 等映射字段会在这些层之间合并，每个条目以优先级较高的层为准。`depends`、`sources` 和 `outputs` 等集合字段则完整采用最高优先级且定义了该字段的值。合并方式遵循[任务模板合并规则](/tasks/templates.html#merge-semantics)，但有一项例外：根任务默认值只会在任务没有 `usage` 时提供该字段，而 `extends` 指定的模板会将自己的 usage 规范添加到任务之前。

例如，即使根默认值也定义了 `run`，导入脚本仍会保留自己的命令，但会继承提供方未设置的缓存输入和环境变量。如果项目之后显式定义该任务，显式命令会替代脚本；命名模板会先于根默认值填充任务缺少的字段。

## 提供方的任务建议 {#provider-task-suggestions}

生态系统元数据含有明确声明时，提供方可以补充任务配置：

- 相对于项目的输入模式，用作任务的 `sources`；
- 相对于项目的输出模式，包括显式声明任务不会写入任何文件；
- 是否启用[制品缓存](/tasks/caching.html#enable-artifact-caching)；
- 项目内的任务依赖以及 `^task` 依赖。

建议配置属于导入任务的一部分，因此优先级与提供方的命令相同。匹配的显式任务会替代这些建议；否则，任务模板和根任务默认值只会填充提供方尚未设置的字段。元数据不具备权威性时，提供方会保留该字段为空；mise 绝不会根据命令字符串猜测输出或缓存行为。

Node.js 提供方会从根目录 `turbo.json` 的 `tasks` 中读取 `inputs`、`outputs`、`cache` 和 `dependsOn`。`<package>#<task>` 条目的优先级高于普通 `<task>` 条目。mise 无法精确复现的模式（例如包含 `$TURBO_ROOT$` 的模式）会保持未设置，让任务模板或根任务默认值来提供。

## 上游任务依赖 {#upstream-task-dependencies}

在依赖项前加上 `^`，即可先在上游项目中运行该任务。通常可以在根任务默认值中为整个工作区统一设置：

```toml
[monorepo.task_defaults.build]
depends = ["^build"]
```

现在运行 `node:@acme/web#build` 时，mise 会先在 `@acme/web` 依赖的每个项目中运行 `build`，再构建 `@acme/web`。mise 会沿整个项目关系图遍历，包括没有 `build` 任务的项目，并跳过缺少该任务的项目。对于不在项目关系图中的配置根目录，`^build` 不会执行任何操作。

`^` 只能用于 `depends`。mise 会拒绝在 `depends_post` 和 `wait_for` 中使用它，因为这两个字段不表示前置依赖。上游依赖同时适用于导入任务和显式任务，并与其他 `depends` 条目共用同一调度器，支持循环检测、去重、并行执行和[缓存键](/tasks/caching.html#what-goes-into-the-cache-key)传递。

## 上游源文件 {#upstream-sources}

锁文件按路径记录工作区成员，不记录其内容。因此，在 `sources` 中列出 `uv.lock`、`bun.lock`、`Cargo.lock` 或其他锁文件，并不会让任务在其使用的成员代码发生变化时过期。`--affected` 会选中该任务，但随后的新鲜度检查会跳过它。在 `sources` 中为 glob 模式加上 `^` 前缀，可将其应用于所有上游项目：

```toml
[tasks.test]
run = "uv run --frozen pytest"
sources = ["src/**", "tests/**", "pyproject.toml", "../../uv.lock", "^src/**"]
```

如果项目依赖 `packages/store`，而它又依赖 `packages/model`，那么 `^src/**` 就代表 `../model/src/**` 和 `../store/src/**`。现在，任一目录中的更改都会触发测试。`mise tasks info <task>` 会显示展开后的列表。

你可以选择上游项目中的哪些文件计入检查，因此其测试或 README 不一定会使依赖它的任务过期。对于布局不同的上游项目，需要另加条目，例如 `^lib/**` 或 `^pyproject.toml`。如果条目在某个项目中没有匹配项，就不会为该项目添加任何内容。

`!^` 从每个上游项目中排除文件。与其他[排除项](/tasks/incremental-builds.html#excluding-sources)一样，它作用于排在它之前的条目：

```toml
sources = ["src/**", "^src/**", "!^src/**/*_test.go"]
```

任务所属的项目由定义它的配置决定，与其 `dir` 指向的项目无关。请在项目自身的 `mise.toml` 中定义任务。如果在根配置中定义任务，即使设置 `dir = "packages/api"`，该任务也不会获得 `packages/api` 的上游项目。

如果任务所属的项目没有上游项目，就会丢弃该任务的 `^` 条目，因此可以在任务模板或根任务默认值中为每个项目使用这些条目。如果 `sources` 最终为空，任务每次都会运行。上游项目的组成发生变化时，也会触发任务运行。

`^` 可用于任务、任务模板和根任务默认值中的 `sources`，不能用于 `task_config.global_inputs` 或 `task_config.input_groups`。它要求设置 `monorepo_root = true`。

## 项目覆盖 {#project-overrides}

在根目录 `mise.toml` 中使用 `[monorepo.projects]`，修正或扩展提供方推断出的内容。项目 ID 中包含 `:`，因此需要加引号：

```toml
[monorepo.projects."node:@acme/web"]
root = "apps/web"
depends_add = ["custom:docs"]
depends_remove = ["node:@acme/legacy"]

[monorepo.projects."custom:docs"]
root = "docs"
metadata = { kind = "documentation" }
```

| 字段             | 作用                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| `remove`         | 设为 `true` 会移除项目及其所有关联边；不能与其他字段同时设置                                        |
| `root`           | 替换推断出的根目录；如果 ID 是新的，则添加项目                                                      |
| `metadata`       | 替换推断出的元数据                                                                                 |
| `depends`        | 替换全部推断出的依赖                                                                               |
| `depends_add`    | 在替换 `depends` 后添加依赖边                                                                      |
| `depends_remove` | 在替换 `depends` 后移除依赖边                                                                      |

新项目需要带命名空间的 ID（例如 `custom:docs`）和 `root`。同一依赖不能同时添加和移除。最终关系图只能引用现有项目 ID，且不能有循环；诊断信息会列出涉及的项目以及可用于修复关系图的覆盖字段。

如果某个提供方无法读取工作区元数据，运行 [`mise tasks graph`](/cli/tasks/graph.html) 或 `mise run --affected` 时就会返回该提供方的错误。在该提供方的命名空间中声明项目（例如 `go:example.com/acme/api`）即可接管其发现结果：此时会忽略发现错误，而你声明的项目将构成该提供方的全部内容。
