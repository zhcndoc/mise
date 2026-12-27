---
description: 使用 packslip 发行版提供的 man 手册、Shell 补全和代理技能，并为来自其他后端的工具声明补全。
socialDescription: packslip 发行版中与工具版本匹配的 man 手册、补全和代理技能。
---

# man 手册、Shell 补全和技能 {#man-pages-completions-and-skills}

通过 [packslip 后端](/dev-tools/backends/packslip.html)安装的工具可以提供 man 手册、Shell 补全和代理技能，并随各项目当前启用的工具版本切换。发布者在发行清单中声明这些资源。你也可以为来自其他后端的工具[声明补全](#declared-completions)，并按照[代理技能](/dev-tools/skills.html)页面的说明，管理来自工具、Git 仓库、npm 包或本地目录的代理技能。

## Man 手册 {#man-pages}

已安装工具的清单声明静态 `man` 资源时，该工具版本处于启用状态期间，mise 会将其 man 手册加入
`MANPATH`。这既适用于已激活的 Shell，也适用于 `mise exec`、`mise run` 和 `mise env` 创建的环境。
切换项目时会使用相应版本的手册。

mise 将这些手册页保存在工具安装目录的 `.mise-packslip/man` 下，并将该目录放到现有 `MANPATH` 的最前面。如果原先未设置 `MANPATH`，mise 仍会保留操作系统默认的手册页位置。如果发行版声明了手册页而安装中没有 `.mise-packslip/man` 目录，请重新安装一次（`mise install --force TOOL@VERSION`）。

Man 手册可以来自发行压缩包、单独签名的发行制品，或发行版本对应的源码仓库。`tool.1` 这类文件会
放到 `man1` 目录中，也支持 `tool.5.gz` 这类压缩手册。mise 不会安装需要通过生成器命令（`exec`）
生成的手册，也不会安装仅以 `cli-spec` 形式存在的手册。

## Completions

Completions work in zsh, bash, fish, and PowerShell, and they follow the tool
version active in each project, so you never reinstall them after switching
versions.

### Use completions

在[激活 mise](/shell-setup.html)后，只要工具在项目中处于启用状态，就可以使用该工具的补全：

```sh
mise use packslip:github.com/jdx/hk
mise exec -- hk --version
```

随后输入 `hk` 并按 Tab。hk 自带原生补全脚本，无需额外设置或安装 `usage`。mise 会在 Shell 中注册
加载器，并仅在补全命令时读取发布者提供的脚本。切换项目或工具版本时会选用匹配的补全；离开项目
后则会移除相应注册项。

在 zsh 中，注册补全需要 `compdef`。如果尚未定义，激活时会自行运行 `compinit -i`。如果插件管理器会延迟运行 `compinit`（例如 zinit），可以将 [`packslip.compinit`](/configuration/settings.html#packslip.compinit) 设为 `false`，mise 会等到 `compdef` 可用时再注册。

### Manual setup without shell activation

即使没有激活 Shell，mise 也可以为清单中声明了补全的工具安装补全文件。请将 `TOOL` 替换为可执行
文件名称：

| Shell      | 命令                                               |
| ---------- | -------------------------------------------------- |
| zsh        | `mise completion zsh --tool TOOL --install`        |
| bash       | `mise completion bash --tool TOOL --install`       |
| fish       | `mise completion fish --tool TOOL --install`       |
| PowerShell | `mise completion powershell --tool TOOL --install` |

按命令打印的提示完成一次性设置，然后加载补全文件或启动新的 Shell。mise 会写入补全文件，但不会修改
Shell 配置；除非传入 `--force`，否则不会覆盖由其他程序创建的现有文件。安装后的文件会在补全命令时
调用 mise，因此更改目录或运行 `mise use` 后，下次补全就会使用该目录中启用的版本。

若要仅打印补全脚本而不安装，请省略 `--install`：

```sh
mise completion zsh --tool TOOL
```

`--tool` 接受可执行文件名称（`hk`）或工具标识（`packslip:github.com/jdx/hk`）。使用 `--install` 时，
请传入可执行文件名称，因为安装后的文件会以此命名。如果一个发行包包含多个命令，请指定需要补全的
命令。省略 `--tool` 时，[`mise completion`](/cli/completion.html) 会为 mise 本身生成补全。

<span id="static-files-usage-specs-and-generated-scripts"></span>

### 生成式补全 {#generated-completions}

发布者可以提供补全文件、静态 usage CLI 规范，或用于生成其中任一种资源的命令。mise 会优先使用
补全文件，其次是静态规范，最后才是生成命令。根据 usage 规范生成的补全使用 mise 内置引擎，因此
无需安装 `usage`。

如果补全需要运行发布者提供的生成命令，mise 会按需运行，并为已安装的版本、可执行文件和 Shell
缓存成功结果。该命令可能在按 Tab 补全或直接运行 `mise completion --tool` 时执行，但不会在 Shell
启动时运行。静态补全文件会直接读取，不会写入缓存，因此只读或共享安装目录也能使用。
[`packslip.exec`](/configuration/settings.html#packslip.exec) 仅在安装期间生效；它不会阻止按需生成补全。

### 为其他后端的工具提供补全 {#declared-completions}

通过其他后端（如 `aqua:` 或 `github:`）安装的工具，没有可声明补全的清单。在 `[completions]` 中为每个命令指定脚本文件，或指定打印脚本的命令行。此功能属于实验性功能，请先启用 [`experimental`](/configuration/settings.html#experimental)。

```toml
[settings]
experimental = true

[tools]
kubectl = "1.35"

[completions]
kubectl = "kubectl completion {shell}"
```

[激活 mise](/shell-setup.html) 后，`kubectl` 就可以像 packslip 工具一样使用补全。当提供 `kubectl` 的工具处于启用状态时，mise 会注册加载器，按当前目录启用的版本提供补全，并在离开项目时取消注册。若未激活，可按[手动设置](#manual-setup-without-shell-activation)中的说明，运行 `mise completion zsh --tool kubectl --install` 安装补全文件。

每个键代表一条命令，只有当某个已启用的工具提供这条命令时，条目才会生效。因此，你只需在全局配置中声明一次常用命令，各个项目就会为其拥有的工具提供对应的命令补全。各文件按命令合并，以最近的文件为准，因此项目可以替换全局配置中的条目。

`{shell}` 代表 `bash`、`zsh`、`fish` 或 `powershell`。如果命令不能为全部四种 Shell 输出脚本，请列出支持的 Shell。对于其他 Shell，mise 不会为该命令注册任何内容，因此它们会保留原有的补全：

```toml
[settings]
experimental = true

[completions]
scw = { run = "scw autocomplete script shell={shell}", shells = ["bash", "zsh", "fish"] }
```

将 `file` 或 `files` 提交到共享的 mise.toml 之前，请升级读取该文件的所有客户端。只支持 `run` 的旧版本即使关闭实验性补全，也会拒绝整个配置。如果客户端版本混用，请将这些条目保留在你自己的全局配置中，或使用注册表的默认配置。回退到旧客户端之前，请从它读取的所有配置中移除文件声明，或改为支持的命令。

对于在压缩包中提供补全脚本的工具，请使用 `file`。mise 会将路径中的 `{shell}` 替换为 Shell 的名称。

```toml
[completions]
hyperfine = { file = "autocomplete/hyperfine.{shell}", shells = ["bash", "fish"] }
```

如果脚本名称因 Shell 而异，请使用 `files`。只有列出的 Shell 会使用该条目。

```toml
[completions.hyperfine.files]
bash = "autocomplete/hyperfine.bash"
fish = "autocomplete/hyperfine.fish"
powershell = "autocomplete/_hyperfine.ps1"
zsh = "autocomplete/_hyperfine"
```

路径相对于解析符号链接后实际启用的可执行文件所在目录。可执行文件和脚本解析后，都必须位于工具的安装目录内。按 Tab 时，mise 会读取该版本的脚本，无需运行工具。如果文件不存在，Shell 会保留原来的补全。Shell 会执行脚本，请使用受信任的文件。

有些工具通过设置环境变量来输出补全脚本，无须传入参数。例如，基于 Python Click 构建的 CLI 会在运行 `_TOOL_COMPLETE={shell}_source tool` 时输出脚本。请在 `env` 中设置此类变量。mise 只为输出脚本的命令设置这些变量。与 `run` 一样，变量值中的 `{shell}` 代表所用的 Shell：

```toml
[settings]
experimental = true

[tools]
"github:microsoft/apm" = "latest"

[completions]
apm = { run = "apm", env = { _APM_COMPLETE = "{shell}_source" }, shells = ["bash", "zsh", "fish"] }
```

`run` 仍以工具自己的可执行文件开头，不能靠运行 `env` 来设置变量。`env` 中的变量会替换 mise 运行命令时环境中的同名变量。`PATH` 除外，它由 mise 为命令设置，不能通过 `env` 指定。

`false` 会关闭某条命令的补全，无论补全由父级配置声明还是由 packslip 发行版提供：

```toml
[settings]
experimental = true

[completions]
kubectl = false
```

为命令声明的补全会取代 packslip 发行版为同一命令和 Shell 提供的补全。

#### 注册表提供的补全 {#registry-completions}

对于 mise [注册表](/registry.html)中的部分工具，注册表条目已经指定了工具输出补全脚本的方式。开启 `experimental` 后，通过注册表简写安装的工具无须 `[completions]` 条目即可使用补全：

```toml
[settings]
experimental = true

[tools]
kubectl = "1.35"
uv = "latest"
```

此处 `kubectl`、`uv` 和 `uvx` 都支持补全，因为 `registry/kubectl.toml` 和 `registry/uv.toml` 中各有一个 `completions` 表。[注册表指南](/contributing/registry.html#completions)介绍了该键。

未开启 `experimental` 时，`mise completion SHELL --tool COMMAND` 会提示注册表提供的补全需要启用此功能。`--install` 仍会安装文件，如果能够判断当前版本没有可加载的脚本，还会发出警告。它不会为此运行工具。

注册表提供的是工具最新发行版支持的命令行。旧版本可能不支持该命令，或不支持你的 Shell。此时 mise 没有相应脚本，按 Tab 时，会重新使用 mise 注册补全之前该命令在 Shell 中原有的补全。如果命令行以其他程序开头等原因导致 mise 不执行它，也会如此。在这些情况下，`mise completion SHELL --tool COMMAND` 会以状态码 3 退出，便于加载器将其与超时等临时故障区分开。临时故障发生后也会由原有补全响应，加载器会在下次提示符出现时再次询问 mise。

注册表只提供默认值。对于特定命令和 Shell，mise 优先使用你的 `[completions]` 条目（设为 `false` 可关闭该命令的补全），其次是 packslip 发行版提供的补全，最后才是注册表。通过后端指定的工具（例如 `aqua:kubernetes/kubernetes/kubectl`）不会使用简写对应的注册表条目，因此请在 `[completions]` 中声明其命令。

mise 会在 Shell 补全 `kubectl` 时运行命令，缓存它为该工具版本输出的脚本，不会在显示提示符或注册加载器时运行。mise 不会将命令交给 Shell，而是将命令行拆成单词，并在没有标准输入的临时目录中执行第一个单词，遵循[发布者命令的限制](#resource-selection-and-command-execution)。第一个单词必须是提供待补全命令的工具自身的可执行文件。[安全模式](/security.html#safe-mode)会忽略项目配置中的 `[completions]`。

## 代理技能 {#agent-skills}

当 packslip 发行版声明了代理技能时，mise 会在安装时获取它们（如果开启了 [`packslip.exec`](/configuration/settings.html#packslip.exec)，也可通过 `exec` 命令生成），使每个已安装的工具版本都带有自己的副本。

请参见[代理技能](/dev-tools/skills.html)，了解如何列出技能并同步到 `.agents/skills` 等代理目录、排除某个工具的技能、在 `[skills]` 中声明来自仓库、npm 或本地的技能、将其锁定在 `mise.lock` 中以及如何升级。

## When mise runs a publisher's command {#resource-selection-and-command-execution}

If a completion or skill is available only as a command, mise runs the installed
executable with its bin directory on `PATH` and the manifest's environment
variables, in a temporary directory with no stdin. Each run has a five-second
limit and a 4 MiB output limit, and mise cleans up child processes when it ends.
Empty output, a failure, or a timeout is not cached, and mise tries the next
source. The run is not sandboxed: the
[verification checks](/dev-tools/backends/packslip.html#what-is-verified)
establish whose executable it is.

When a release offers several sources for one resource, mise prefers one
declared for the exact artifact it installed over one declared for a platform.
Among equally specific sources, it prefers a file inside the artifact, then a
separate signed asset, then a file from the source repository. The
[packslip resources guide](https://packslip.dev/docs/resources/) describes the
full selection rules for publishers.

## Troubleshooting

| Symptom                                        | Next step                                                                                                                                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 工具通过其他后端安装 | 请检查 `mise ls`，然后使用显式的 `packslip:` 标识符从声明了该资源的发行版安装，或[声明其补全](#declared-completions)。 |
| 未声明补全                                     | 确认发行版支持当前 Shell 和可执行文件。若不支持，发布者需要添加补全或 CLI 规范。                                                                                                         |
| `--install` 拒绝工具标识                       | 请传入可执行文件名称（例如 `hk`），而不是 `packslip:github.com/jdx/hk`。                                                                                                                |
| 补全文件已存在                                 | 使用 `--force` 替换前，先检查现有文件。                                                                                                                                                 |
| 脚本有输出，但按 Tab 无法补全                  | 确认 mise 已激活，且此项目启用了该工具。手动设置时，请按 `--install` 打印的说明操作。usage 派生的补全由 mise 自行处理。                                                               |
| 补全生成失败                                   | 检查发布者的命令能否在时限和大小限制内生成非空输出。若生成器有问题，请报告给发布者。                                                                                                     |
| 找不到手册页 | 检查工具是否已激活（`mise ls --current`），以及其发行版是否声明了手册页。如果安装中没有 `.mise-packslip/man` 目录，请重新安装工具。 |
| 技能缺失、被跳过或已过期 | 参见[代理技能故障排除](/dev-tools/skills.html#troubleshooting)。 |

所有标志的说明请参阅 [`mise completion`](/cli/completion.html)、
[`mise skills ls`](/cli/skills/ls.html) 和 [`mise skills sync`](/cli/skills/sync.html)。发布者可参考
[packslip 资源指南](https://packslip.dev/docs/resources/)了解如何声明这些资源。
