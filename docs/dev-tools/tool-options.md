---
description: "在 mise.toml 或命令行中设置工具选项，包括适用平台、安装依赖、安装环境以及安装后命令。"
---

# 工具选项 {#tool-options}

工具选项是 `[tools]` 中单个工具条目内与版本并列的键。`os`、`depends` 和 `postinstall` 等选项适用于所有工具，其余选项由对应后端提供，例如 `github:` 工具的 `asset_pattern`。当仅设置版本还不够时，可用工具选项限制安装平台、在安装后运行命令，或指定后端要下载的文件。

```toml [mise.toml]
[tools]
# install ripgrep only on Linux and macOS
ripgrep = { version = "15", os = ["linux", "macos"] }
# run a command each time mise installs a Node.js version
node = { version = "24", postinstall = "corepack enable" }
```

## 各工具通用的选项 {#shared-options}

除非表中列出了适用后端，否则这些选项适用于任何工具条目。某个后端专用的选项（例如 GitHub 的 `matching`）见各[后端页面](/dev-tools/backends/)。核心工具（例如 Node.js）的选项见各自的[语言页面](/core-tools.html)。

| 选项 | 作用 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`             | [版本请求](/dev-tools/versions.html)。对于[其他类型的请求](/dev-tools/versions.html#scopes)，可改用 `prefix`、`ref` 或 `path`。                                                                                                                                                                    |
| `os`                  | 仅在指定平台安装和使用工具；参阅[按操作系统选择工具](#os-specific-tools)。                                                                                                                                                                                                                         |
| `depends`             | 先安装这些工具；参阅[工具依赖项](#tool-dependencies)。                                                                                                                                                                                                                                            |
| `install_env`         | 为安装工具的命令（构建脚本、软件包管理器、插件钩子）及其 `postinstall` 设置环境变量。解析和下载工具时，mise 也会读取其中的 GitHub、GitLab 和 Forgejo 令牌变量；参阅[令牌](/dev-tools/github-tokens.html)。                                                                                          |
| `postinstall`         | 工具安装后运行的命令；参阅[工具安装后命令](#tool-postinstall-commands)。                                                                                                                                                                                                                          |
| `preuninstall` | 在 mise 移除该工具的已安装版本之前运行的命令，参见[工具卸载命令](#tool-uninstall-commands)。 |
| `postuninstall` | 同上，在版本移除后运行。 |
| `lazy`、`lazy_bins`   | 首次运行工具命令时才安装；参阅[延迟安装工具](/dev-tools/shims.html#lazy-tools)。                                                                                                                                                                                                                  |
| `auto_update` | 仅限全局配置，在工具运行前更新，详见[自动更新工具](/dev-tools/#automatic-tool-updates)。 |
| `minimum_release_age` | 仅选择已发布至少指定时长（例如 `3d`）或在指定日期之前发布的版本。没有发布日期的版本仍可安装，mise 安装时会发出警告。详见[最低发布时长](/security/release-age.html#minimum-release-age)。 |
| `bump` | 设为 `false` 可让 `mise upgrade --bump` 和 `mise outdated --bump` 跳过该工具的版本要求更新。它仍会在请求范围内升级，mise.toml 不会被重写。关于配置范围以外新版本的提示也会省略该工具。显式指定工具（`mise upgrade node --bump`）时仍会提高版本要求。不能用于 `.tool-versions`。 |
| `skills` | 设为 `false` 可从 `mise skills sync` 和 `mise skills ls` 中排除工具附带的代理技能，参见[排除单个工具的技能](/dev-tools/skills.html#leave-out-a-tools-skills)。 |
| `prerelease`          | 在 `mise ls-remote` 和解析 `latest` 或版本前缀时包含预发行版。除核心 `java` 插件外，所有后端都支持；参阅 [`prereleases`](/configuration/settings.html#prereleases)。                                                                                                                               |
| `version_order` | 对 aqua、github、gitlab、forgejo 和 http 工具，按 `semver` 或 `source` 排序。github、gitlab 和 forgejo 还支持 `published_at`。详见[版本排序](/dev-tools/versions.html#version-ordering)。 |

mise 的 HTTP 客户端不会从 `install_env` 读取代理变量，因此请在启动 mise 的环境中设置 `HTTPS_PROXY` 等变量。

## 未知选项 {#unknown-options}

mise 读取 `mise.toml` 时不检查选项名。工具的后端会在安装时检查，各后端处理未知选项的方式如下：

| 后端 | 如何处理未读取的选项 |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cargo`、`conda`、`forgejo`、`gem`、`github`、`gitlab`、`go`、`http`、`npm`、`packslip`、`pypi`、`s3`、`spinel`、`spm` | 安装失败。 |
| `dotnet` 和 `node` 等[核心工具](/core-tools.html) | 忽略选项。mise 发出警告并安装工具。 |
| `aqua` | 不检查，其他选项一律作为[配方变量](/dev-tools/backends/aqua.html#vars)。 |
| `asdf`、`vfox` 和由后端插件提供的工具 | 将选项交给插件处理，详见 [asdf](/dev-tools/backends/asdf.html#plugin-options) 和 [vfox](/dev-tools/backends/vfox.html#tool-options) 后端。 |

安装失败时会指出选项和后端。下面将 `github` 后端的 `asset_pattern` 选项传给了 `cargo` 后端：

```text
mise ERROR Failed to install cargo:eza@0.23.4: cargo:eza: option `asset_pattern` is not used by the cargo backend
hint: Remove it, or check the spelling against the backend's documented options
```

如果后端支持名称相近的选项，提示中会建议该名称。以下 `github` 工具的 `asset_pattern` 拼写有误：

```text
mise ERROR Failed to install github:cli/cli@2.60.0: github:cli/cli: option `asset_patern` is not used by the github backend
hint: Did you mean `asset_pattern`?
```

核心工具的警告也会指出该选项：

```text
mise WARN  node: option `lazy_bin` is not used by the core backend, so it has no effect (did you mean `lazy_bins`?)
```

无论选项写在 `mise.toml` 中、命令行的方括号中，还是 `platforms` 表中，都会执行此检查。`mise install --dry-run` 只检查而不安装，`mise ls` 等不安装工具的命令会跳过检查。

[各工具通用的选项](#shared-options)由 mise 自己读取。多数选项在值类型不匹配时（如 `lazy = "yes"`），mise 会在读取配置时立即报错。

## 行内或表语法 {#table-format}

简短选项可以写在一行中；工具有多个选项时请使用表格。以下两种写法等价：

::: code-group

```toml [Inline]
[tools]
ripgrep = { version = "15", os = ["linux", "macos"] }
```

```toml [Table]
[tools.ripgrep]
version = "15"
os = ["linux", "macos"]
```

:::

mise 支持 TOML 1.1，因此行内表格可以跨多行，并以逗号结尾。对于嵌套选项（例如 HTTP 后端的按平台 `platforms`），可以使用点分隔键，也可以为每个平台单独写一行：

```toml [mise.toml]
[tools."http:my-tool"]
version = "1.0.0"
platforms.macos-arm64.url = "https://example.com/my-tool-macos-arm64.tar.gz"
platforms.linux-x64.url = "https://example.com/my-tool-linux-x64.tar.gz"
```

校验和与可执行文件选择方式请参阅 [HTTP 后端](/dev-tools/backends/http.html)。

## 命令行中的选项 {#on-the-command-line}

在版本号前将选项附加到工具名称后，并用逗号分隔。请将参数括起来，避免 Shell 展开方括号：

```sh
mise use 'github:jqlang/jq[version_prefix=jq-,rename_exe=jq]@1.8.2'
```

`mise install` 和 `mise exec` 也支持相同语法。`mise use` 会将选项写入 `mise.toml`：

```toml [mise.toml]
[tools]
"github:jqlang/jq" = { version = "1.8.2", version_prefix = "jq-", rename_exe = "jq" }
```

`mise use --tool-option KEY=VALUE` 会为后面指定的工具设置选项。`mise use --tool-option mr_boxington=true rust mr-boxington` 会为 `rust` 设置此选项，并添加该选项所需的 `mr-boxington` 工具；参阅[使用 Mr Boxington 缓存 Cargo 构建](/lang/rust.html#share-cargo-builds-with-mr-boxington)。

## 工具选项中的变量 {#templates-in-tool-configuration}

版本和选项值可以使用[模板](/templates.html)引用环境变量和 [`vars`](/configuration/vars.html)，包括 `[env]` 通过 `_.source`、`_.file` 或环境模块加载的值。例如，将 Go 安装指向公司的模块代理：

```toml [mise.toml]
[vars]
goproxy = "https://goproxy.example.com"

[tools]
go = "1.27"
"go:github.com/mikefarah/yq/v4" = { version = "latest", install_env = { GOPROXY = "{{ vars.goproxy }}" } }
```

A value a template substitutes is text, never template code. Only the
expressions that read `version`, the platform functions such as `os()` in an
http or s3 `url`, and the body of a <span v-pre>`{% raw %}`</span> block are
left for the backend to render at install time. If an environment variable, a
directory name, or the output of `exec()` contains <span v-pre>`{{`</span>,
<span v-pre>`{%`</span> or <span v-pre>`{#`</span>, it is escaped. An option
the backend renders again, such as an http `url`, `checksum_url` or header, or
a github `asset_pattern`, gets those characters as they are once it renders.
The escaping is internal: an option mise uses as written, such as
`version_list_url`, `rename_exe` or `bin`, gets the substituted text itself,
without rendering it again.

## 特定操作系统的工具 {#os-specific-tools}

设置 `os` 可让工具仅在某些平台上安装和使用。在其他平台上，mise 会跳过该工具：

```toml [mise.toml]
[tools]
# Linux and macOS only
ripgrep = { version = "latest", os = ["linux", "macos"] }

# Windows only
"github:PowerShell/PowerShell" = { version = "latest", os = ["windows"] }

# Linux, and macOS on Apple silicon
hk = { version = "latest", os = ["linux", "macos/arm64"] }
```

可选值为 `linux`、`macos`（或 `darwin`）、`windows`（或 `win`）和 `unix`（除 Windows 外的所有平台）。可以添加架构来缩小范围，例如 `macos/arm64` 或 `linux/x64`；架构可写为 `arm64`（或 `aarch64`）和 `x64`（或 `x86_64`、`amd64`）。未指定架构时，该值匹配平台上的所有架构。

## 工具依赖 {#tool-dependencies}

`depends` 会让一个工具等待其他工具安装完成。如果某个工具的安装过程或 `postinstall` 需要运行后端本身并不依赖的其他工具，可使用此选项：

```toml [mise.toml]
[tools]
node = "24"
# postinstall runs npm, so node must finish installing first
# (github:example/acme is a placeholder)
"github:example/acme" = { version = "1.2.3", depends = ["node"], postinstall = "npm install --prefix ~/.acme acme-plugins" }
```

`depends` 接受单个工具名称或列表。它只控制安装顺序，不会添加或安装所列工具。每个工具都必须在 `[tools]` 中配置并先行安装，或已经位于 `PATH` 上。安装依赖它们的工具及运行其 `postinstall` 时，所列工具会加入 `PATH`。插件作者应通过 `PLUGIN.depends` 声明插件自身的依赖；参阅[工具插件开发](/tool-plugin-development.html#depends)。

## 工具的安装后命令 {#tool-postinstall-commands}

`postinstall` 会在该工具安装后运行命令。它与 [`[hooks].postinstall`](/hooks.html) 钩子不同，后者会在一次完整的 `mise install` 结束后运行一次：

```toml [mise.toml]
[tools]
node = { version = "24", postinstall = "corepack enable" }
```

默认情况下，此命令仅在 mise 安装或修复工具时运行；安装失败后不会运行，使用 `--dry-run` 时也不会运行。要让它在每次 `mise install` 和 `mise use` 时运行（即使该版本已经安装），请设置 `when = "always"`：

```toml [mise.toml]
[tools]
node = { version = "24", postinstall = { run = "corepack enable", when = "always" } }
```

命令运行时，`PATH` 中包含工具的 `bin` 目录及其[依赖](#tool-dependencies)，并会获得工具的 `install_env` 和项目的 `[env]` 值。只有工具通过后端或 `depends` 声明了安装依赖（例如 `npm:` 工具依赖 `node`），才会传入标记了 `tools = true` 的 `[env]` 值，其解析也会使用这些依赖。如果 `[env]` 或其中某个值无法解析，命令会在不传入相应配置的情况下运行。像 <code v-pre>{{ tools.ripgrep.path }}</code> 这样的模板会先渲染。其中的 <code v-pre>{{ os() }}</code> 和 <code v-pre>{{ arch() }}</code> 表示 mise 下载工具所针对的平台，可由 [`os`](/configuration/settings.html#os) 和 [`arch`](/configuration/settings.html#arch) 设置更改。命令始终在本机运行。要查询本机，请使用 `uname`；也可以在 Windows 默认的 `cmd` Shell 中使用 `%PROCESSOR_ARCHITECTURE%`。命令还会收到：

- `MISE_TOOL_NAME`：工具的简写名称，例如 `node`。
- `MISE_TOOL_VERSION`：已安装的版本，例如 `24.11.1`。
- `MISE_TOOL_INSTALL_PATH`：工具的安装目录。
- `MISE_CONFIG_FILE`：声明该工具的配置文件。
- `MISE_CONFIG_ROOT`：该文件的[配置根目录](/configuration.html#config-root)。
- `MISE_PROJECT_ROOT`：当前项目根目录；没有活动项目时则为配置根目录。

`postinstall` 执行失败会导致安装失败。

## 工具卸载命令 {#tool-uninstall-commands}

当 mise 移除该工具的已安装版本时，会运行 `preuninstall` 和 `postuninstall`，例如用于清理 `postinstall` 在安装目录以外创建的文件：

```toml [mise.toml]
[tools]
node = { version = "24", postinstall = 'node --version > ~/.node-"$MISE_TOOL_VERSION"', postuninstall = 'rm -f ~/.node-"$MISE_TOOL_VERSION"' }
```

每移除一个版本，它们就会运行一次，即使该工具的其他版本仍然保留。触发它们的命令与 [`[hooks]` 卸载钩子](/hooks.html#preuninstall-postuninstall-hook)相同，包括 `mise uninstall`、`mise prune`、`mise unuse` 和 `mise upgrade`。全局 `preuninstall` 在它们之前运行，全局 `postuninstall` 在它们之后运行。

mise 在安装版本时记录这些命令，当 `mise install`、`mise use` 或 `mise upgrade` 发现版本已安装时，会更新记录。即使从配置中移除该工具后，这些命令也仍会运行，`mise unuse` 正是在执行移除操作前先修改配置。只要仍有配置请求该版本，就会运行该配置中的命令。

::: warning
由于记录与安装的版本一起保存，即使你在项目之外移除该版本，项目的卸载命令也会运行。
:::

只有声明命令的配置文件[受信任](/cli/trust.html)时，命令才会运行。执行 `mise trust --untrust` 后、项目被删除后，或适用于该项目的其他 `.toml` 配置需要信任但尚未获得信任时，mise 会发出警告，直接移除版本，不执行命令。安全模式下不会记录任何内容。

每条命令都是一个字符串。没有 `when` 选项，命令只在移除版本时运行。只要声明它们的文件所属的配置根目录仍存在，就会从该目录启动。无论从哪里移除版本，命令都会获得该目录配置提供的环境，包括仍可解析的 `[env]` 值，以及 `PATH` 上该工具的 `bin` 目录和已配置的工具。命令还会获得 `MISE_TOOL_NAME`、`MISE_TOOL_VERSION`、`MISE_TOOL_INSTALL_PATH`、`MISE_CONFIG_FILE`、`MISE_CONFIG_ROOT` 和 `MISE_PROJECT_ROOT`。由于 mise 不记录工具的 `install_env`，命令无法获得它。模板在版本移除前渲染。

命令失败会发出警告，不会阻止移除。安全模式会跳过这些命令。`--dry-run` 会显示将要执行的命令，但不加载其他项目的配置，因此显示的命令可能已被相应项目在上次安装后修改。`mise install --force` 等重新安装操作不会运行这些命令。在移除某版本并执行其命令期间，另一项移除同一版本的操作会失败，并保留该版本，即使该操作由命令自身发起也一样。

## 后续步骤 {#next-steps}

- [后端](/dev-tools/backends/)列出所有后端，各后端页面列出各自读取的选项。
- [版本请求和版本文件](/dev-tools/versions.html)说明 `version`、`prefix`、`ref` 和 `path` 接受的值。
- [延迟安装工具](/dev-tools/shims.html#lazy-tools)介绍 `lazy` 和 `lazy_bins`。
- [钩子](/hooks.html)针对整个 `mise install` 运行前后命令。
