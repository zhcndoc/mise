---
description: "在编辑器中运行 mise lsp，为 mise 配置文件提供诊断、补全、悬停说明、格式化和任务导航。"
---

# 语言服务器 {#language-server}

`mise lsp` 为 mise 配置文件运行 [Language Server Protocol](https://microsoft.github.io/language-server-protocol/) 服务器。编辑器启动它后，可以对 `mise.toml` 使用诊断、补全、悬停文档、快速修复、格式化、语义标记和任务导航。编辑时即可发现拼错的键或任务名，无需等到运行 mise。

服务器读取 mise 用来验证配置的同一份 schema，因此诊断取决于已安装的 mise 版本。它支持 `mise.toml`、`.mise.toml`、`mise.<env>.toml`、`mise.local.toml`、`mise/config.toml` 和 `conf.d` 中的配置文件。将其关联到 TOML 语言时，`Cargo.toml` 和 `pyproject.toml` 等其他文件会被忽略。`[task_config] includes` 中列出的文件属于任务，即使名称类似 `mise.tasks.toml` 也会被忽略。

服务器只解析配置，不会渲染模板或运行任何内容，因此打开不受信任的文件也是安全的。

## 从编辑器启动 {#language-server-setup}

将编辑器配置为对 mise 配置文件启动 `mise lsp`。该命令无需参数，通过标准输入和标准输出与编辑器通信。Neovim 0.11 或更新版本的配置如下：

```lua
vim.lsp.config("mise", {
  cmd = { "mise", "lsp" },
  filetypes = { "toml" },
  root_markers = { "mise.toml", ".mise.toml" },
})
vim.lsp.enable("mise")
```

在 Zed 中，[mise-zed](/ide-integration.html#zed) 扩展会启动服务器。Helix 和 Emacs 等具备通用 LSP 客户端的编辑器也使用同一命令。

### 与其他 TOML 服务器同时运行 {#language-server-options}

如果 Tombi 或 Even Better TOML 等服务器也在处理同一批文件，悬停、补全和格式化会重复提供。可通过客户端的 `initializationOptions`（Neovim 中为 `init_options`）关闭 mise 中重叠的功能，只保留所需功能：

```json
{ "formatting": false, "hover": false, "completion": false }
```

各选项均为布尔值，默认为 `true`：

| 选项 | 设为 `false` 时关闭的功能 |
| ---------------- | ----------------------------------------------------- |
| `formatting` | 格式化 |
| `hover` | 键、工具名及任务名的悬停说明 |
| `completion` | 键、值、工具名及任务名的补全 |
| `definition` | 跳转到定义 |
| `references` | 查找引用 |
| `rename` | 重命名 |
| `semanticTokens` | [语义标记](#language-server-semantic-tokens) |

诊断和快速修复始终开启。服务器只向客户端声明已开启的能力。

## 功能 {#language-server-features}

| 功能 | 服务器提供的内容 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 诊断 | TOML 语法错误、带有更正建议的未知键、类型错误的值、已弃用的键、未定义的任务名和循环依赖。详见[诊断](#language-server-diagnostics)。 |
| 补全 | 补全键（包括行内表中的键）和布尔值、枚举等范围固定的值。已弃用的键和表中已有的键不会出现在建议中。 |
| 悬停 | 显示键的类型和说明。 |
| 快速修复 | 将未知键或任务名替换为建议项，或把已弃用的键改为替代键。 |
| 格式化 | 与 [`mise fmt`](/cli/fmt.html) 相同。 |
| 任务 | 对任务名和模板名提供补全、悬停、跳转到定义、查找引用和重命名。详见[任务](#language-server-tasks)。 |
| 工具 | 对[注册表](/registry.html)中的工具名提供补全和悬停。详见[工具](#language-server-tools)。 |
| 语义标记 | 根据键的语义着色，这类信息无法仅凭 TOML 语法判断。详见[语义标记](#language-server-semantic-tokens)。 |

## 任务 {#language-server-tasks}

任务引用是在 `depends`、`depends_post` 或 `wait_for` 中使用的名称，也包括 `run` 或 `run_windows` 中以 `{ task = "..." }` 或 `{ tasks = [...] }` 写出的名称。服务器会补全引用，悬停时显示任务的描述和命令。

```toml
[tasks.build]
description = "compile"
run = "cargo build"

[tasks.test]
depends = ["bu"] # completes to "build"; hover on "build" shows the description and command
```

- 在引用上使用跳转到定义，会跳到 `[tasks.<name>]`。定义如果在另一文件中，也会跳转过去。服务器可以按任务名或其 `alias` 名称查找任务。
- 查找引用会列出打开的文件中通过任务名或别名引用该任务的位置。
- 重命名会更改 `[tasks.<name>]` 键（包括 `[tasks.<name>.env]` 和点分隔写法），以及同一文件中对它的所有引用。任务名后的参数会保留（`"build --release"`），以环境变量赋值开头的写法也支持（`"PROFILE=release build"`）。
- `extends` 引用模板 `[task_templates.<name>]`，因此也支持在模板中补全、跳转和重命名。

服务器只编辑当前文件，因此会在以下情况拒绝重命名：

- 其他配置或包含文件也引用了任务，或者某些配置或包含文件无法读取（例如通配模式、远程包含项，或文件超过 200 个）。
- 任务定义位于其他文件，或光标处的名称是别名。
- 已经存在使用新名称的任务。
- 重命名会改变文件的实际含义，例如遇到服务器无法追踪的写法。

### 任务的来源 {#language-server-task-sources}

服务器从以下位置读取任务：

- 正在编辑的文件及其上级目录中的配置。
- 用户和系统配置，包括 `MISE_CONFIG_DIR` 和 `MISE_SYSTEM_CONFIG_DIR` 指定的目录。
- 这些配置在 `[task_config] includes` 中指定的 TOML 文件，可以是单个文件或包含 TOML 文件的目录。通配模式、`git::` 和 `oci::` 包含项会跳过。
- 文件任务。包括 `mise-tasks/` 及其他任务目录中的脚本，以及 `includes` 指定目录里的可执行文件。

服务器只记录文件任务的名称，包括带或不带扩展名的路径以及文件头的 `#MISE alias=` 行。该信息足以进行 [`unknown-task`](#language-server-diagnostics) 检查，文件任务的补全和悬停说明暂不可用。

## 工具 {#language-server-tools}

在 `[tools]` 或任务的 `tools` 中，可以将键补全为注册表中的简称。列表与 `mise registry` 输出相同，并包含各工具的说明。将鼠标悬停在工具名上可查看说明及可用于安装的后端。服务器识别注册表声明的别名，例如 `ripgrep` 的 `rg`，但无法识别 mise 通过其他方式解析的名称（`nodejs`、`golang`）。与 `mise registry` 一样，已弃用或被 `enable_tools`、`disable_tools` 筛掉的工具不会列出。

<!-- schema: skip -->

```toml
[tools]
no # completes to node; hover on `node` shows its description and `Backends: core:node`
```

列表来自 `mise lsp` 启动时读取的内置注册表，开启 `registry_floating` 时则使用缓存的浮动注册表。服务器不查找或解析版本，也不访问网络。带后端的写法（如 `"npm:prettier"`）不在注册表中，因此悬停时只显示 schema 内容。

## 诊断 {#language-server-diagnostics}

每项诊断都有 `code`，建议保存在诊断的 `data` 中：

| 代码 | 严重级别 | 报告条件 |
| ---------------- | -------- | -------------------------------------------------------------------------- |
| `syntax` | 错误 | 无法解析的 TOML |
| `unknown-key` | 错误 | schema 中没有的键。在 `[settings]` 中为警告 |
| `invalid-value` | 错误 | 值的类型错误 |
| `deprecated-key` | 警告 | 已弃用的键 |
| `unknown-task` | 警告 | [任务引用](#language-server-tasks)或 `extends` 未指向已定义项 |
| `task-cycle` | 错误 | `depends` 属于循环依赖的一部分 |

`[settings]` 中的未知键属于警告，因为 mise 仍会加载该文件。文件无法解析期间，未编辑部分的诊断仍会保留。

### 任务引用 {#task-references}

`unknown-task` 和 `task-cycle` 与 [`mise tasks validate`](/cli/tasks/validate.html) 一样检查任务引用。

`unknown-task` 会标记在[服务器读取的位置](#language-server-task-sources)中未找到定义的任务引用，也会标记没有对应 `[task_templates]` 条目的 `extends` 模板，并建议替代名称。它会跳过带有 `*`、`?`、`[` 或 `{` 的模式（例如 `lint:*`）、monorepo 引用（`//app:build`、`:build`）以及 `{ task = "x", optional = true }`。

任务可能来自以下服务器不读取的位置时，服务器会跳过 `unknown-task` 诊断：

- `includes` 中的通配模式、`git::` 或 `oci::` 条目。
- A `task_config.dir`.
- `includes` 指定的目录下的 `node_modules` 或 `target` 目录。
- 服务器启动时未出现在 `MISE_ENV` 中的环境所对应的 `mise.<env>.toml`。
- 目录条目超过文件任务的扫描上限（共 5000 项），或配置与包含文件超过 200 个。

一个文件中只有前 100 个未知名称会收到更正建议。

`task-cycle` 会标记文件内各任务间形成循环依赖的 `depends`，并在消息中列出循环。mise 会忽略任务对自身的依赖，因此不予报告。检查会限制在单文件上投入的工作量。如果长循环涉及大量 `depends`，只会报告在文件中靠前的条目。

### 已弃用的键 {#deprecated-keys}

只有当架构说明将替代项明确写为一个键时，已弃用的键才会提供快速修复（例如，说明只写 `deprecated alias for run in hooks` 时并未指定替代键）。应用修复时还会再次确认改写安全：替代键必须由架构声明、值必须符合其架构、目标键必须尚未设置，并且文件解析后的文档不能改变。比如 `env_path = ["bin"]` 会改为 `env._.path = ["bin"]`，`[settings] task_output = "prefix"` 会改为 `task.output = "prefix"`。其他情况需要手动改写。

## 语义标记 {#language-server-semantic-tokens}

语义标记根据键的作用着色，提供 TOML 语法本身无法判断的信息：

| 元素 | 标记 |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 任务名和模板名，包括定义及[引用](#language-server-tasks)处 | `function`，定义处加 `declaration` |
| 工具 | `type` |
| 环境变量 | `variable` |
| 配置变量 | `variable`，并带有 `readonly` |
| 环境指令中的 `_` | `keyword` |
| 模板中的 `{{ }}`、`{% %}` 和 `{# #}` | `macro` |
| 已弃用的键 | 使用 `deprecated` 修饰符。若不适用上面的类型，则标为 `property` |

服务器支持返回整个文件或指定范围的语义标记。文件无法解析时不会返回语义标记，客户端会保留原有着色。

## 另请参阅 {#see-also}

- [`mise lsp`](/cli/lsp.html) 是命令参考。
- [编辑器与 IDE](/ide-integration.html)介绍怎样让编辑器的终端、语言服务器和调试器找到由 mise 管理的工具。
- [编辑器 schema](/configuration.html#mise-toml-schema)提供了用于直接验证 `mise.toml` 的 JSON Schema URL。
- [mise.toml 参考](/configuration/reference.html)介绍服务器补全和检查的配置键。
- [`mise tasks validate`](/cli/tasks/validate.html) 从命令行运行任务检查。
