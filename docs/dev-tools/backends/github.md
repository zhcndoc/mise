---
description: "从 GitHub Releases 安装预编译工具，并了解与 GitLab、Forgejo 后端共享的资源选项。"
---

# GitHub 后端 {#github-backend}

`github` 后端会从 GitHub 仓库发行版附带的文件中安装工具。mise 会根据你的操作系统和架构选择资源文件、验证并解压。[gitlab](/dev-tools/backends/gitlab.html) 和 [forgejo](/dev-tools/backends/forgejo.html) 后端共用此实现，也接受本页介绍的选项。

如果工具在[注册表](/registry.html)中有 `ripgrep` 这样的简写，建议优先使用：注册表条目已经指定后端和工具所需的选项。对于没有简写的工具，或你希望自行选择此后端时，请使用 `github:owner/repo`。

## Usage

Install ripgrep in the current project, then run it:

```sh
mise use github:BurntSushi/ripgrep
mise exec -- rg --version
```

这会将以下内容写入 `mise.toml`。若要全局安装工具，可给 `mise use` 添加 `-g`。

```toml
[tools]
"github:BurntSushi/ripgrep" = "latest"
```

列出可用版本并固定其中一个：

```sh
mise ls-remote github:BurntSushi/ripgrep
mise use github:BurntSushi/ripgrep@14.1.1
```

版本号是去掉开头 `v` 的发行版标签；其他标签格式请参阅 [`version_prefix`](#version-prefix)。

要在命令行传入[工具选项](#tool-options)，请将其附加在方括号中。将参数括起来，避免 Shell 展开方括号：

```sh
mise use 'github:oxc-project/oxc[matching=oxlint,rename_exe=oxlint]@apps_v1.69.0'
```

mise 会将选项写入 `mise.toml` 中该工具的条目。公开发行版无需令牌。有关私有仓库、GitHub Enterprise Server 或速率限制错误，请参阅 [GitHub 令牌](/dev-tools/github-tokens.html)。

### 一个压缩包缺少所需功能时 {#when-one-archive-is-missing-a-feature}

假设已在 Linux x64 上安装 Ollama，但还需要单独的 ROCm 文件，而基础包中没有这些文件。使用 [`additional_asset_patterns`](#additional-asset-patterns)，在该平台解包基础包的同时解包 `ollama-linux-amd64-rocm.tar.zst`。请保留基础包，以便获取可执行文件。

添加[特定平台条目](#additional-asset-patterns)后，运行 `mise install`，在 `mise where github:ollama/ollama` 输出的目录中查找额外的库。对于已有的安装，请查看[更改选项会如何影响它](#changing-options)。

## mise 如何选择资源文件 {#asset-autodetection}

每次安装时，mise 会下载一个发行版资源文件：

1. 如果为该平台设置了 [`url`](#platform-specific-urls)，mise 会下载此 URL，不再选择资源文件。
2. 如果设置了 [`asset_pattern`](#asset-pattern)，mise 会下载名称匹配该模式的资源文件。
3. Otherwise mise keeps the assets that pass [`matching`](#matching) and
   [`matching_regex`](#matching-regex), if set, and scores each one. The score
   rewards a match for your OS, CPU architecture and C library (glibc or musl on
   Linux, MSVC on Windows), archive formats it extracts well, and names
   that start with the repository name. It penalizes debug and test builds,
   checksum and signature files, and macOS `.app` bundles on other systems or
   with [`no_app`](#no-app). The highest score wins, and a tie goes to the
   shortest name.

大多数工具无需任何选项即可安装：

```sh
mise install github:user/repo
```

如果 mise 选错了资源文件，可用 [`matching`](#matching) 缩小候选范围，或用 [`asset_pattern`](#asset-pattern) 指定资源文件名称。没有任何匹配项时，错误消息会列出该发行版的所有资源文件。

随后，mise 会验证下载内容：检查 GitHub 为资源文件报告的摘要，或同一发行版中发布的校验和文件；如果公开 GitHub 上的发行版附带 [GitHub 产物证明](#github-attestations)，mise 也会进行检查。参阅[验证](#verification)。

## 工具选项 {#tool-options}

请在 `[tools]` 的工具条目中设置这些选项，或使用 `github:owner/repo[key=value]` 内联指定。除标明仅限 GitHub 的选项外，`gitlab` 和 `forgejo` 后端也都支持这些选项，具体行为差异见 [gitlab](/dev-tools/backends/gitlab.html#differences-from-the-github-backend) 和 [forgejo](/dev-tools/backends/forgejo.html#differences-from-the-github-backend) 页面。`postinstall` 和 `os` 等所有后端都接受的选项见[工具选项](/dev-tools/tool-options.html)。使用其他任何选项都会[导致安装失败](/dev-tools/tool-options.html#unknown-options)。

| 选项                                                                                         | 用途                                                               |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [`asset_pattern`](#asset-pattern)                                                            | Name the asset to download                                           |
| [`matching`](#matching), [`matching_regex`](#matching-regex)                                 | Narrow the assets that autodetection chooses from                    |
| [`no_app`](#no-app)                                                                          | Prefer a command-line archive over a macOS `.app` bundle             |
| [`libc`](#libc) | 在 Linux 上选择 glibc 或 musl 构建 |
| [`additional_asset_patterns`](#additional-asset-patterns)                                    | Extract more archives from the same release into the install         |
| [`version_prefix`](#version-prefix)                                                          | Read versions from tags with a prefix other than `v`                 |
| [`version_regex`](#version-regex)                                                            | 仅列出符合模式的发布标签                                           |
| [`prerelease`](#prerelease)                                                                  | Include prereleases                                                  |
| [`version_order`](#version-order) | 按语义版本或发布日期排序 |
| [`url`](#platform-specific-urls)                                                             | Download a URL instead of a release asset on one platform            |
| [`workflow`、`branch`、`artifact_version_regex`](#workflow-artifacts) | 从 GitHub Actions 安装构建产物，替代发行版（仅限 GitHub） |
| [`format`](#format)                                                                          | Set the archive format                                               |
| [`strip_components`](#strip-components)                                                      | Remove leading directories when extracting                           |
| [`bin_path`](#bin-path)                                                                      | Name the directory that holds the executables                        |
| [`bin`](#bin)                                                                                | Name a single-file download                                          |
| [`rename_exe`](#rename-exe)                                                                  | Rename executables extracted from an archive                         |
| [`filter_bins`](#filter-bins)                                                                | Put only some executables on `PATH`                                  |
| [`checksum`](#checksum), [`size`](#size)                                                     | Pin the artifact's digest and size                                   |
| [`github_attestations`](#github-attestations)                                                | Skip GitHub artifact attestation checks for one tool (GitHub only)   |
| [`attestations_since`](#attestations-since) | 从指定版本开始要求提供证明（仅 GitHub） |
| [`slsa_signer_identity`, `slsa_signer_issuer`](#slsa-signer-identity-and-slsa-signer-issuer) | Verify SLSA provenance (GitHub only)                                 |
| [`api_url`](#api-url)                                                                        | Use GitHub Enterprise Server or another forge host                   |

### 更改已安装版本的选项 {#changing-options}

mise 会记录决定安装文件的选项，包括影响下载选择的 `asset_pattern`、`matching`、`libc` 等，以及影响解包与命名的 `strip_components`、`bin`、`rename_exe` 和 `filter_bins` 等。添加、更改或移除其中一项后，`mise install` 会重新安装该版本：

```sh
mise use github:docker/compose@2.29.1
# set bin = "dc" for the tool in mise.toml, then:
mise install # replaces the docker-compose executable with dc
```

同一版本同时只保留一组选项，因此两个项目为相同版本设置不同选项时，会互相替换已安装的内容。[按身份划分的安装布局](/dev-tools/install-layout.html)会保留两份安装。在命令行中直接指定版本（例如 `mise x github:docker/compose@2.29.1`），且没有配置为该工具设置选项时，会直接使用现有安装，[工具存根](/dev-tools/tool-stubs.html)也是如此。

用 mise 2026.12.18 或更早版本安装的版本没有这项记录。运行一次 `mise install --force`，即可对它应用更改后的选项。

### Selecting assets

#### `asset_pattern` {#asset-pattern}

要下载的资源文件名称；`*` 匹配任意长度的字符，`?` 匹配单个字符。模式必须匹配完整名称。若匹配多个资源文件，mise 会选择名称最短的一个。此选项会取代自动检测，因此像下面这样指定某个平台的模式后，只能在该平台上使用：

```toml
[tools]
"github:cli/cli" = { version = "latest", asset_pattern = "gh_*_linux_amd64.tar.gz" }
```

要让配置适用于所有平台，请[按平台](#per-platform-options)设置模式，或使用 [`matching`](#matching)。模式支持[模板](#templates)，因此可以包含版本、操作系统和架构。

#### `matching`

仅保留名称包含指定文本的资源文件，然后由自动检测从中选择适用于当前操作系统和架构的文件。如果某个发行版为每个平台提供多个工具（例如 `oxlint-*` 和 `oxfmt-*` 归档），可使用此选项，让同一份配置适用于所有平台。

```toml
[tools]
"github:oxc-project/oxc" = { version = "apps_v1.69.0", matching = "oxlint", rename_exe = "oxlint" }
```

此选项按区分大小写的子字符串匹配，因此 `matching = "tool"` 也会保留 `tool-extras-*` 资源文件。若要精确匹配前缀，可在 [`matching_regex`](#matching-regex) 中使用锚点。如果当前平台没有资源文件通过筛选，安装会失败，并在错误中指出该筛选条件。同时设置 `asset_pattern` 时，mise 会使用它并静默忽略 `matching` 和 `matching_regex`。查询 SLSA 来源信息时也会使用相同筛选条件，因此多二进制发行版中的每个二进制文件都会针对自己的来源文件进行验证。

#### `matching_regex` {#matching-regex}

与 [`matching`](#matching) 类似，但资源文件名称必须匹配正则表达式。匹配区分大小写；在表达式开头添加 `(?i)` 可忽略大小写。同时设置两个选项时，资源文件必须通过两项筛选。表达式无效会导致安装失败。

```toml
[tools]
"github:oxc-project/oxc" = { version = "apps_v1.69.0", matching_regex = "^oxlint-", rename_exe = "oxlint" }
```

#### `no_app` {#no-app}

在 macOS 上自动检测时，优先选择独立归档，而不是 Xcode 扩展等 `.app` 包。mise 在其他系统上本来就会避开 `.app` 包。设置 `asset_pattern` 后，此选项无效。

```toml
[tools."github:nicklockwood/SwiftFormat"]
version = "latest"
rename_exe = "swiftformat"
no_app = true # use swiftformat.zip, not SwiftFormat.for.Xcode.app.zip
```

#### `libc`

在 Linux 上，自动检测会优先选择名称与宿主机 C 库（`gnu`、`glibc` 或 `musl`）对应的资源，但也会在匹配度最高时选择其他 libc 的资源。要为单个工具指定 libc，请设置 `libc`：

```toml
[tools]
"github:jdx/fnox" = { version = "latest", libc = "musl" }
```

支持 `glibc`（或 `gnu`）和 `musl`。设置后，mise 会拒绝名称指向另一种 libc 的资源，保留未注明 libc 的资源。此处的值会覆盖设置中的 [`libc = "glibc"`](/configuration/settings.html#libc)。在 musl 平台上无法选择 glibc，包括 Alpine 主机、设置了 `libc = "musl"` 的环境或锁文件中的 `linux-*-musl` 平台。设置了 `asset_pattern` 或 `url` 时，此选项不生效。

该值记录在锁文件中，因此更改它会触发重新解析工具。

#### `additional_asset_patterns` {#additional-asset-patterns}

从同一发行版下载更多归档，并按列出的顺序解压到主资源文件的安装目录中。如果项目将一次安装拆分为基础归档和附加归档，可使用此选项。例如，Ollama 在 Linux x64 上的 ROCm 支持以单独归档的形式叠加到常规 Ollama 归档之上：

```toml
[tools."github:ollama/ollama"]
version = "latest"

[tools."github:ollama/ollama".platforms]
linux-x64 = {
  additional_asset_patterns = ["ollama-linux-amd64-rocm.tar.zst"],
}
```

每个模式都使用与 `asset_pattern` 相同的通配符和[模板](#templates)。若一个模式匹配多个资源文件，mise 会选择名称最短的文件，因此每个模式都应精确对应一个归档。此值可以是数组或逗号分隔的字符串。

附加资源文件必须是归档。mise 解压它们时不会应用主资源文件的 `strip_components`、`bin` 和 `rename_exe`；后续归档中的文件会覆盖较早归档中的同一路径。`mise lock` 会记录每个附加归档的 URL 和校验和；如果锁文件缺少其中任一项，`mise install --locked` 就会失败。

### 选择版本 {#choosing-versions}

#### `version_prefix` {#version-prefix}

发行版标签中位于版本号前面的文本。未设置时，mise 会移除每个标签开头的 `v`；在 GitHub 上，还会移除重复仓库名称的前缀，例如标签 `tectonic@0.15.0`。如果仓库使用其他前缀，请设置此选项：

```toml
[tools]
"github:user/repo" = { version = "latest", version_prefix = "release-" }
```

设置 `version_prefix = "release-"` 后，mise 只会列出以 `release-` 开头的标签，将 `release-1.0.0` 显示为 `1.0.0`，并在运行 `mise use github:user/repo@1.0.0` 时安装对应标签。设置 `version_prefix = ""` 可保留标签发布时的原样内容，包括开头的 `v`。

#### `version_regex` {#version-regex}

列出发布标签前必须匹配的正则表达式。若仓库发布的内容并非全是工具版本（例如某个发布只包含构建数据），可使用此项筛选：

```toml
[tools]
"github:owner/tool" = { version = "latest", prerelease = true, version_regex = '^(v\d+\.\d+\.\d+|nightly)$' }
```

This lists the `v1.2.3` releases and the `nightly` prerelease and leaves out
every other tag. The pattern can match anywhere in the tag, so anchor it with
`^` and `$` to match the whole tag. It only filters: mise names each listed
version as it would without it, so the tag `v1.2.3` is still listed as `1.2.3`.
With `version_prefix` also set, a tag must start with the prefix and match the
pattern. Installing never uses a tag the pattern leaves out, so in a repository
with both `1.2.3` and `v1.2.3`, `version_regex = '^\d'` installs `1.2.3` from
the `1.2.3` release.

#### `prerelease`

默认情况下，mise 会在 `mise ls-remote`、`latest` 和版本前缀解析中排除 GitHub 标记为预发行版的发行版。设置 `prerelease = true` 可将其纳入：

```toml
[tools]
"github:myorg/mytool" = { version = "latest", prerelease = true }
```

此时，`latest` 会解析为最新发行版（包括预发行版），而不是 GitHub 标记为 Latest 的发行版；`1.2` 这样的前缀也会匹配其下的预发行版标签。可用于活跃发行版全是预发行版的仓库，或跟踪候选发行版。草稿发行版永远不会列出。

若要对所有工具包含预发行版，请设置 [`prereleases`](/configuration/settings.html#prereleases)（`MISE_PRERELEASES=1`）。只需在单次查询中包含时，可运行 `mise ls-remote --prerelease`。

#### `version_order` {#version-order}

默认情况下，`mise ls-remote` 将 GitHub 的发行版列表倒序输出，旧发行版排在前面。这个顺序通常与发布时间一致。若仓库会在发布新版后再为旧版移植修复，可设置 `version_order = "semver"`，使列表和 `1.2` 等前缀遵循语义版本顺序：

```toml
[tools]
"github:owner/tool" = { version = "1.2", version_order = "semver" }
```

只要 GitHub 或 Forgejo 标出了最新发行版，`latest` 就会解析到它，下文的 `published_at` 模式除外。详见[版本排序](/dev-tools/versions.html#version-ordering)。

从较早提交切出的稳定版本可能排在之后发布的预发行版之前。设置 `version_order = "published_at"` 会按日期从旧到新排序，这时 `latest` 始终是最近发布的版本，无论版本号为何。它适合与 `prerelease = true` 一起使用，同时跟随仓库的稳定与 alpha 频道：

```toml
[tools]
"github:openai/codex" = { version = "latest", prerelease = true, version_prefix = "rust-v", version_order = "published_at" }
```

没有发布日期的发行版排在所有有日期的发行版之前。

已安装的版本也遵循相同的顺序，因此升级后，即使旧版本仍在，`latest` 也会运行较新的发行版。mise 会保存每个已安装版本的发布日期，因此离线时也能生效。对于开始记录日期之前就已安装的版本，mise 下次列出该工具的发行版时会补上日期。

### 按平台设置选项 {#per-platform-options}

要仅在特定平台使用某个选项，请将其设在 `platforms.<os>-<arch>` 下。平台级的值会覆盖顶层值。键名使用 mise 的命名方式：操作系统为 `linux`、`macos` 或 `windows`，架构为 `x64` 或 `arm64`；mise 也接受 `darwin`、`amd64`、`x86_64` 和 `aarch64`。

```toml
[tools."github:cli/cli"]
version = "2.100.0"

[tools."github:cli/cli".platforms]
linux-x64 = {
  asset_pattern = "gh_*_linux_amd64.tar.gz",
  checksum = "sha256:REPLACE_WITH_THE_64_HEX_DIGIT_DIGEST",
}
macos-arm64 = {
  asset_pattern = "gh_*_macOS_arm64.zip",
  checksum = "sha256:REPLACE_WITH_THE_64_HEX_DIGIT_DIGEST",
}
```

以下选项可以按平台分别设置：`asset_pattern`、`additional_asset_patterns`、`url`、`no_app`、`format`、`strip_components`、`bin_path`、`bin`、`rename_exe`、`filter_bins`、`checksum` 和 `size`。其他选项适用于所有平台。

#### `url` {#platform-specific-urls}

设置 `platforms.<os>-<arch>.url` 可直接下载该 URL，而不从发行版中选择资源文件。URL 支持[模板](#templates)：

::: v-pre
`{{ version }}` 表示解析后的版本，即使你请求的是 `latest` 也是如此。
:::

```toml
[tools."github:owner/repo"]
version = "latest"
platforms.macos-arm64.url = "https://downloads.example.com/tool/{{ version }}/tool-macos-arm64.tar.gz"
```

URL 中必须自行包含 `v` 等标签前缀。此后端会忽略顶层的 `url`，因此应在每个平台下分别设置。mise 只解压下载内容，不会构建，因此 URL 必须指向预编译归档或二进制文件。你可以使用 [`additional_asset_patterns`](#additional-asset-patterns) 在其上叠加发行版资源文件。如果所有受支持的平台都设置了 `url`，即使发行版没有资源文件，mise 也会列出这些版本；参阅[版本列表的生成方式](#version-listing)。

### 解压和命名可执行文件 {#extracting-and-naming-executables}

如果归档包含指向安装目录之外的符号链接，或发布制品的名称不是普通文件名，mise 会拒绝处理。

#### `format`

归档格式，例如 `tar.gz`、`tar.xz` 或 `zip`。如果资源文件没有扩展名，或扩展名不正确，请设置此选项；否则 mise 会根据文件名检测格式。对于非归档文件，请使用 `raw`。

```toml
[tools]
"github:owner/repo" = { version = "1.0.0", asset_pattern = "tool-linux-x64", format = "tar.gz" }
```

#### `strip_components` {#strip-components}

解压归档时要移除的开头目录层数：

```toml
[tools]
"github:cli/cli" = { version = "latest", strip_components = 1 }
```

未设置 `strip_components` 和 `bin_path` 时，如果归档只包含一个顶层目录且没有其他文件（例如 ripgrep 归档中的 `ripgrep-14.1.1-x86_64-unknown-linux-musl/rg`），mise 会自动移除这一层目录。

#### `bin_path` {#bin-path}

The directory, relative to the install directory, that holds the executables.
Set it when mise does not find them. mise applies it after `strip_components`,
设置该项会关闭自动剥离。绝对路径或包含 `..` 的路径会被拒绝。

::: v-pre
对于目录结构为 `tool-1.0.0/bin/tool` 的归档，可像下面这样设置 `strip_components = 1` 和 `bin_path = "bin"`，也可以通过 `bin_path = "tool-{{ version }}/bin"` 保留外层目录。
:::

```toml
[tools."github:cli/cli"]
version = "latest"
strip_components = 1
bin_path = "bin" # 移除归档最外层目录后
```

`bin_path` 支持[模板](#templates)，以便在目录名中包含版本、操作系统或架构时使用：

```toml
[tools."github:pizlonator/fil-c"]
version = "latest"
# 例如 filc-0.681-linux-x86_64/build/bin
strip_components = 0
bin_path = 'filc-{{ version }}-{{ os() }}-{{ arch(x64="x86_64", arm64="aarch64") }}/build/bin'
```

未设置 `bin_path` 时，mise 会按以下规则中第一个适用的规则将相应目录加入 `PATH`：

1. 如果存在，则使用安装目录中的 `bin/`。
2. 对于已移除外层目录的 `.app` 包，使用安装目录中的 `Contents/MacOS`。
3. 如果安装目录直接包含可执行文件，则使用安装目录本身。
4. 使用符合条件的所有直接子目录：`*.app` 目录对应其 `Contents/MacOS`；其他子目录对应其 `bin/`，若目录直接包含可执行文件则使用该目录本身。
5. 使用安装目录本身。

设置 [`filter_bins`](#filter-bins) 后，只会将其 `.mise-bins` 目录加入 `PATH`。

#### 命名可执行文件 {#naming-the-executable}

| 下载内容                            | 选项                        | 示例                                                        |
| ----------------------------------- | --------------------------- | ----------------------------------------------------------- |
| 单个二进制文件                      | [`bin`](#bin)               | `bin = "mytool"`                                            |
| 仅包含一个可执行文件的归档          | [`rename_exe`](#rename-exe) | `rename_exe = "yt-dlp"`                                     |
| 包含多个可执行文件的归档            | 使用表格形式的 `rename_exe` | `rename_exe = { "ols-*" = "ols", "odinfmt-*" = "odinfmt" }` |

#### `bin`

为下载的单文件二进制指定名称。名称可以包含目录，例如 `bin/mytool`。mise 会自动移除单文件下载名称中的操作系统和架构后缀，因此 `docker-compose-linux-x86_64` 无需设置选项即可安装为 `docker-compose`。只有想使用其他名称时才设置 `bin`：

```toml
[tools."github:owner/repo"]
version = "1.0.0"
bin = "mytool" # 将下载的文件安装为 mytool
```

#### `rename_exe` {#rename-exe}

解压归档后重命名可执行文件。字符串形式会重命名工具的主可执行文件：优先选择与仓库同名的文件，其次选择名称中包含仓库名的文件，最后选择 mise 找到的第一个可执行文件。

```toml
[tools."github:yt-dlp/yt-dlp"]
version = "latest"
asset_pattern = "yt-dlp_linux.zip"
rename_exe = "yt-dlp"
```

如果归档中包含多个可执行文件，并且你希望将它们改为简单名称，请使用表格形式。每个键可以是准确的文件名或 glob 模式，每个值是新名称：

```toml
[tools."github:DanielGavin/ols"]
version = "latest"
# 归档中包含 ols-x86_64-unknown-linux-gnu 和 odinfmt-x86_64-unknown-linux-gnu
rename_exe = { "ols-*" = "ols", "odinfmt-*" = "odinfmt" }
```

如果某个键没有匹配任何文件，mise 会发出警告；mise 还会恢复 ZIP 等某些归档可能移除的可执行权限位。

#### `filter_bins` {#filter-bins}

仅将指定的可执行文件加入 `PATH`。mise 会在安装目录中创建 `.mise-bins` 目录并在其中创建链接，随后只将该目录加入 `PATH`，这样归档中的其他可执行文件（例如 `pandoc-lua` 和 `pandoc-server`）就不会暴露。此值可以是数组或逗号分隔的字符串；如果找不到指定名称，mise 会发出警告。

```toml
[tools]
"github:jgm/pandoc" = { version = "latest", filter_bins = "pandoc" }
"github:owner/repo" = { version = "latest", filter_bins = ["tool", "helper"] }
```

在 Windows 上，文件名需包含扩展名（`filter_bins = "pandoc.exe"`）。当地的 `.mise-bins` 条目是文件副本，因此 `mise x` 和 shims 会启动实际安装的文件，使其能找到旁边的 DLL 和数据。shell 自行从 `PATH` 找到副本时（例如使用 `mise activate` 时）仍会运行副本。每个副本都会记录安装时的来源文件。如果 `mise x` 仍执行副本，请用 `mise install --force` 重新安装工具。

### 验证 {#verification}

GitHub 提供资源摘要，或发行版公布的校验和文件列出该资源时，mise 会用它验证下载。mise 可读取 `sha256sum`、`sha512sum` 和 `sha256sum --tag` 生成的列表，包括以路径标注文件的条目（`./tool.tar.gz`）。如果无法下载校验和文件，或文件列出资源却没有可读取的哈希，安装将失败，除非发行版的另一份校验和列表涵盖该资源，或通过 [`checksum`](#checksum) 选项固定了校验和。启用锁文件后，mise 会将校验和写入 [mise.lock](/dev-tools/mise-lock.html)，并用该值验证后续安装。只有当该发行版的列表均无更强的哈希时，mise 才会用 md5 或 sha1 验证下载，并在 `mise.lock` 中记录该文件的 sha256 或 blake3 摘要。在公共 GitHub 上，mise 还会检查 GitHub 构件证明。下面的选项可手动固定值、添加 SLSA 来源验证或停用证明检查。

#### `checksum`

通常无需设置此项：[`mise lock`](/dev-tools/mise-lock.html) 会记录每个平台的 URL 和校验和。若要手动固定某个产物，可将 `checksum` 设为 `<algorithm>:<hash>`，其中算法可以是 `sha256`、`sha512` 或 `blake3`。校验和对应单个版本和单个资源文件，因此应固定版本；若支持多个平台，还应[按平台分别设置](#per-platform-options)：

```toml
[tools."github:owner/repo"]
version = "1.0.0"
asset_pattern = "tool-1.0.0-x64.tar.gz"
checksum = "sha256:REPLACE_WITH_THE_64_HEX_DIGIT_DIGEST"
```

#### `size`

资源文件预期的字节数。如果下载大小不符，安装会失败。大小检查可以发现下载截断，但不能代替校验和。

```toml
[tools]
"github:owner/repo" = { version = "1.0.0", checksum = "sha256:REPLACE_WITH_THE_64_HEX_DIGIT_DIGEST", size = "12345678" }
```

#### `github_attestations` {#github-attestations}

默认情况下，如果发行版资源文件带有 GitHub 产物证明，mise 就会检查。设置 `github_attestations = false` 可对单个工具跳过检查，同时仍为其他工具启用：

```toml
[tools]
"github:myorg/mytool" = { version = "latest", github_attestations = false }
```

如果 GitHub 证明服务或受信任根数据导致安装失败，可将此选项作为临时解决办法。校验和以及已配置的 SLSA 来源信息仍会检查。如果 `mise.lock` 为该工具记录了 `github-attestations` 来源信息，设置此选项后请重新运行 `mise lock`；否则安装会失败，因为锁文件要求执行已关闭的检查。设置 [`github.github_attestations`](/configuration/settings.html#github.github_attestations) 可对所有工具关闭检查。此选项仅适用于 GitHub。

如果证明指定了标签，该标签就必须与要安装的发行版一致。GitHub 为不可变发行版生成的发行证明始终包含标签，由标签启动的工作流所生成的构建来源证明也是如此。此检查可避免旧版的资源和证明被当作新版使用。从分支运行生成的构建来源证明不含标签，仍然有效。

#### `attestations_since` {#attestations-since}

通常没有证明的发布资产会跳过这项检查后安装。如果项目从某个版本开始为所有发布资产提供证明，请将 `attestations_since` 设为该版本，使缺少证明时安装失败：

```toml
[tools]
"github:myorg/mytool" = { version = "latest", attestations_since = "1.2.0" }
```

从该版本开始，每个资产都必须通过 GitHub 证明验证，包括 [`additional_asset_patterns`](#additional-asset-patterns) 指定的资产，否则 `mise install` 会失败。平台资产无法验证时，`mise lock` 会发出警告且不为该平台写入条目。SLSA 来源证明不计入。该值必须是加引号的完整语义化版本。版本比较方式与注册表的[必需证明](/contributing/registry.html#required-attestations)相同：更早的版本和 `nightly` 等非数字名称不会受影响。此选项可补充注册表对该工具已有的要求，但不能放宽要求。

通过 [`github_attestations`](#github-attestations) 选项、[`github_attestations`](/configuration/settings.html#github_attestations) 设置或 [`github.github_attestations`](/configuration/settings.html#github.github_attestations) 设置关闭证明时，此选项不生效。自定义 [`api_url`](#api-url) 不提供证明，因此要求证明的版本会失败。已安装的版本要等到重新安装时才会再次检查。该选项仅适用于 GitHub。

#### `slsa_signer_identity` 与 `slsa_signer_issuer` {#slsa-signer-identity-and-slsa-signer-issuer}

若要验证随发行版发布的 SLSA 来源信息，请设置你预期的发行工作流证书身份和 OIDC 颁发者：

```toml
[tools."github:myorg/mytool"]
version = "latest"
slsa_signer_identity = "https://github.com/myorg/mytool/.github/workflows/release.yml@refs/tags/v{{ version }}"
slsa_signer_issuer = "https://token.actions.githubusercontent.com"
```

::: v-pre
身份必须与证书中的工作流引用完全一致。此值支持[模板](#templates)，其中 `{{ version }}` 表示解析后的版本。
:::

生成来源证明的工作流运行还必须属于工具的仓库（本例中为 `myorg/mytool`），或属于存放签名工作流的仓库。`slsa-framework/slsa-github-generator` 等可复用工作流在所有调用它的仓库中具有相同身份，因此仅凭身份无法确定签署的是哪个仓库的发布。来源证明记录的是构建发布时的仓库名称，因此仓库改名或转移后，mise 会询问 api.github.com 两个名称是否指向同一仓库。API 的 [`url_replacements`](/url-replacements.html) 镜像无法确认仓库改名。

来源证明还必须由正在安装的发布标签构建。否则，可复用工作流为旧版本生成的来源证明也可能通过新版本的验证。若工具发布是从分支而非标签构建，则无法使用此方式验证。

同时设置两个选项时，如果资源文件没有可供 mise 验证的 SLSA 来源证明（因为发布未提供，或文件为空、不可读），安装和锁定都会失败，除非 GitHub 制品证明先通过验证。未同时设置两个选项时，mise 会跳过 SLSA 来源证明并使用其他检查。锁文件条目记录了校验和及 SLSA 来源证明时，安装不会重复验证，除非设置了 [`locked_verify_provenance`](/configuration/settings.html#locked_verify_provenance)；该设置还会在缺少签名者选项时报告错误。锁文件条目只记录校验和而不含来源证明时，即使同时设置两个选项，安装也只会依据校验和验证；启用 `locked_verify_provenance` 或[偏执模式](/paranoid.html)中的来源证明检查时除外。以上选项仅适用于 GitHub。

### 模板 {#templates}

`asset_pattern`、`additional_asset_patterns`、`url`、`bin_path` 和 `slsa_signer_identity` 都支持 [Tera 模板](/templates.html)。请用双花括号书写变量：

::: v-pre

- `{{ version }}`：解析后的版本，不带标签前缀
- `{{ os() }}`: `linux`, `macos` or `windows`
- `{{ arch() }}`: `x64` or `arm64`

`os` 和 `arch` 是函数，因此必须包含括号。对于采用其他命名方式的项目，可以通过关键字参数重命名其值，例如 `{{ os(macos="darwin") }}` 或 `{{ arch(x64="x86_64", arm64="aarch64") }}`。如果模板中包含双引号，请使用单引号括起 TOML 字符串，如上面的 `bin_path` 示例。

:::

#### Single-brace placeholders <Badge type="danger" text="deprecated" />

::: v-pre
`{version}` 和 `{x86_64_arch}` 等单花括号占位符已弃用。mise 会发出警告，并从 2027.3.0 起停止接受这种写法。请按下表替换：

| 已弃用写法      | 替代写法                                    |
| --------------- | ------------------------------------------- |
| `{version}`     | `{{ version }}`                             |
| `{os}`          | `{{ os() }}`                                |
| `{arch}`        | `{{ arch() }}`                              |
| `{darwin_os}`   | `{{ os(macos="darwin") }}`                  |
| `{amd64_arch}`  | `{{ arch(x64="amd64") }}`                   |
| `{x86_64_arch}` | `{{ arch(x64="x86_64", arm64="aarch64") }}` |
| `{gnu_arch}`    | `{{ arch(x64="x86_64") }}`                  |

:::

## 从同一发行版安装多个工具 {#multiple-assets-from-the-same-release}

如果多个资源文件共同组成一次安装（例如基础归档和附加组件），请使用 [`additional_asset_patterns`](#additional-asset-patterns)。如果它们是彼此独立的工具，请为每个工具设置指向同一仓库的[工具别名](/dev-tools/aliases.html)，并使用 `matching` 选择其资源文件：

```toml
[tool_alias]
oxlint = "github:oxc-project/oxc"
oxfmt = "github:oxc-project/oxc"

[tools.oxlint]
version = "apps_v1.69.0"
matching = "oxlint"
rename_exe = "oxlint"

[tools.oxfmt]
version = "apps_v1.69.0"
matching = "oxfmt"
rename_exe = "oxfmt"
```

每个别名都是独立工具，拥有自己的版本和安装目录。如果一个二进制文件的名称是另一个名称的子串，请使用带锚点的 `matching_regex`（例如 `^oxlint-`），而不要使用 `matching`。

不要为同一个 `github:owner/repo` 创建带不同 `matching` 值的两个条目：mise 会将它们视为一个工具，只使用第一个条目的选项，而不会安装另一个二进制文件。

## Installing from workflow artifacts <Badge type="warning" text="experimental" /> {#workflow-artifacts}

有些项目会将每次提交的构建产物上传为 GitHub Actions 制品，很少发布发行版。将 `workflow` 设为工作流文件名即可安装这些构建产物。此功能需要 [`experimental = true`](/configuration/settings.html#experimental) 和 [GitHub 令牌](/dev-tools/github-tokens.html)：

```toml
[settings]
experimental = true

[tools."github:owner/tool"]
version = "latest"
workflow = "build.yml"
minimum_release_age = "0s"
```

工作流每次成功运行都对应一个版本，以运行编号和提交命名：

```sh
$ mise ls-remote github:owner/tool
6789-24fe1d6
6794-001ea6b
```

mise 按照[选择发行资源](#asset-autodetection)的方式选择该次运行的一个制品。`asset_pattern`、`matching`、`bin`、`rename_exe` 等资源选项的用法相同。由于没有标签，`version_prefix` 和 `version_regex` 不会生效。

| 选项                                                                                         | 用途                                                               |
| ------------------------ | ------------------------------------------------------------------------------------- |
| `workflow` | 指定工作流文件名，例如 `build.yml` |
| `branch` | 安装来自仓库默认分支以外的分支的运行产物 |
| `artifact_version_regex` | 从制品名称中读取版本，取第一个捕获组或整个匹配结果 |

使用前请注意：

- 即使是公开仓库，GitHub 也要求提供令牌才能下载制品。
- GitHub 会在 90 天后删除制品，仓库也可以设置更短的保留期。此后，固定或锁定的版本将无法安装。请运行 `mise upgrade` 升级到更新的版本。
- [`minimum_release_age`](/configuration/settings.html#minimum_release_age) 从运行开始时算起。将工具的该选项设为 `0s`，即可立即获取最新构建。
- 只会计入仓库自身分支上的 `push`、`schedule` 和 `workflow_dispatch` 运行，因此拉取请求不能添加版本。

### 从制品名称读取版本 {#reading-versions-from-artifact-names}

::: v-pre

如果制品名称中包含工具版本，可通过 `artifact_version_regex` 将其用作 mise 中的版本，`asset_pattern` 可以通过 `{{ version }}` 引用它：

```toml
[tools."github:vpinball/vpinball"]
version = "latest"
workflow = "vpinball.yml"
artifact_version_regex = '^VPinballX-(\d[^-]*-\d+-[0-9a-f]+)-'
platforms.linux-x64.asset_pattern = "VPinballX-{{ version }}-linux-x64-Release.tar.gz"
platforms.windows-x64.asset_pattern = "VPinballX-{{ version }}-windows-x64-Release.zip"
```

:::

这样会列出 `10.9.0-7477-001ea6b4f` 等版本。mise 会分别请求最近 20 次运行的制品名称，每次运行发一个请求，并保存结果。没有匹配制品的运行会被省略。如果正则表达式从同一次运行中找出两个不同版本，列出版本就会失败，并指出这两个版本。请使用更精确的匹配模式。

### 制品的解包方式 {#how-an-artifact-is-unpacked}

除非指定 `archive: false`，否则 `actions/upload-artifact` 会将上传内容压缩为 zip，mise 会将其解压。如果 zip 中只有一个文件，就会安装该文件，如果它也是归档文件，还会继续解压。含多个文件的 zip 会按原样解压。上传会丢失执行权限，因此 mise 会恢复其中脚本和二进制文件的执行权限。不支持在同一个制品中的多个归档文件之间选择。[`format`](#format) 指定要安装的文件的格式，因此 `format = "zip"` 会解压 zip 本身，除非其中唯一的文件也是 zip，此时会解压内层 zip。如果制品使用基于 zip 的其他格式的名称，例如 `tool.jar`，则会按上传时的原样安装。

下载内容会与 GitHub 为制品记录的摘要核对。如果构建提供了[制品证明](#github-attestations)，则会验证制品本身的证明，如果没有，则验证其中唯一文件的证明。`mise lock` 通常不会下载制品检查内部内容，因此即使 `mise.lock` 中没有记录证明，安装时仍会查找。如果查询时无法连接 GitHub，mise 会发出警告，并安装 `mise.lock` 固定的制品。如果要求必须提供证明，安装则会失败。如果 [`locked_verify_provenance`](/configuration/settings.html#locked_verify_provenance) 或[严格模式](/paranoid.html)强制验证，安装也会失败，除非 [`provenance_api_failures_fatal`](/configuration/settings.html#provenance_api_failures_fatal) 为 `false`。

## GitHub Enterprise Server {#self-hosted-github}

将 `api_url` 设为服务器的 API 地址，并按照 [GitHub 令牌](/dev-tools/github-tokens.html#github-enterprise)中的说明为该主机提供令牌。mise 会通过此 API 列出发行版、查找资源文件并下载。自定义 `api_url` 时不会检查 GitHub 产物证明，因为 GitHub Enterprise Server 不提供此类证明。

### `api_url` {#api-url}

API 的基础 URL。此处默认值为 `https://api.github.com`；`gitlab` 后端的默认值为 `https://gitlab.com/api/v4`，`forgejo` 后端的默认值为 `https://codeberg.org/api/v1`。

```toml
[tools]
"github:myorg/mytool" = { version = "latest", api_url = "https://github.mycompany.com/api/v3" }
```

## 版本列表的生成方式 {#version-listing}

`mise ls-remote` lists the repository's releases that have at least one asset
attached. mise installs from release assets and never from GitHub's generated
source archives, so a release without assets has nothing to install. A release
whose assets do not cover your platform is still listed, so the version list is
the same on every machine and cross-platform lockfiles work. Draft releases are
never listed, and prereleases only with [`prerelease`](#prerelease).
[`version_prefix`](#version-prefix) 和 [`version_regex`](#version-regex) 会排除不匹配的标签。

如果所有受支持的平台都设置了 [`url`](#platform-specific-urls)，那么无论发行版是否附带资源文件，mise 都会列出它们。如果只为部分平台设置 `url`，mise 也会在所有平台上列出没有资源文件的发行版；在没有设置 `url` 的平台上安装此类发行版会失败。

mise 每次读取一页（100 个）发行版。只有尚未找到带有资源文件的稳定发行版时，它才会继续读取，最多读取三页。设置 `MISE_LIST_ALL_VERSIONS=1` 可读取所有页面。对于公开仓库，mise 会从 [mise-versions](https://mise-versions.jdx.dev) 读取发行版列表；只有 mise-versions 无法响应时，才会查询 GitHub API，但 [`use_versions_host`](/configuration/settings.html#use_versions_host) 关闭时除外。mise-versions 为每个仓库提供最新的 1,000 个发行版；若要列出更早的发行版，请关闭 `use_versions_host`。

## 设置 {#settings}

`github` 组中的其他设置用于选择和创建令牌；参阅 [GitHub、GitLab 和 Forgejo 令牌](/dev-tools/github-tokens.html)。

<script setup>
import Settings from '/components/settings.vue';
</script>

<Settings child="github" :keys="['github_attestations', 'slsa']" :level="3" />

实现位置：[`src/backend/github.rs`](https://github.com/jdx/mise/blob/main/src/backend/github.rs)。
