---
description: "向 mise 注册表添加常用工具的简写名称：了解受欢迎度门槛、支持的后端、条目格式和测试方法。"
outline: [2, 3]
---

# 向注册表添加工具 {#adding-tools-to-the-registry}

注册表条目为常用工具提供简短名称，让 `mise use ripgrep` 无需后端标识即可使用。大多数新增提议都会被拒绝，提交前请检查[流行度门槛](#popularity-bar)和[后端接纳分级](#backend-acceptance-tiers)。

mise 不接受外部拉取请求。要提议添加工具，请发起 [Discussion](https://github.com/jdx/mise/discussions)，提供流行度数据及可用于安装该工具的后端。本页的条目格式和测试供维护者及代其提交 PR 的智能体参考。

使用工具并不需要注册表条目。`mise use github:owner/repo`、`mise use aqua:owner/repo` 和 `mise use cargo:name` 无需条目即可安装工具；对于没有后端能够安装的工具，可以编写[工具插件](/tool-plugin-development.html)。注册表只负责添加简写。

这些规则适用于新增工具和简写。修复现有条目无需提供受欢迎程度的证据。

## 快速开始 {#quick-start}

提议需要完成第 1 至第 3 步，后续由维护者在拉取请求中完成。

1. 根据[受欢迎程度门槛](#popularity-bar)检查该工具是否符合要求。
2. 从[后端分级](#backend-acceptance-tiers)中选择后端：项目发布了签名发行清单时使用 `packslip`；否则，若工具已列入 aqua 注册表则使用 `aqua`；其他情况使用 `github` 或 `gitlab`。
3. 确认后端能够列出可安装的版本：

   ```sh
   mise ls-remote aqua:owner/repo
   ```

   仅能安装你显式指定的某个版本还不够。

4. 按照[条目格式](#registry-format)创建 `registry/<name>.toml`，并添加[测试](#tool-testing)。
5. 构建 mise，并使用该构建测试条目。注册表会编译进二进制文件，因此已安装的 mise 看不到你创建的文件：

   ```sh
   mise run build
   target/debug/mise test-tool your-tool
   ```

6. 创建标题为 `registry: add your-tool (aqua:owner/repo)` 的拉取请求，并在说明中添加 `## Popularity` 部分。

## 受欢迎程度门槛 {#popularity-bar}

<span id="guidelines-and-requirements"></span>

注册表只收录已经广泛使用的工具。通常要求至少有 5,000 个 GitHub 星标、仍在积极维护，且在作者自己的项目以外有实际用户。个人工具、内部工具、小众或使用者少的工具以及 fork 均不符合要求。仅有可用的安装程序或测试通过并不足够。@jdx 不会解释某个工具未获接纳的原因。

提议新增条目前请查询最新数据，并放入 Discussion 或拉取请求的描述中：

```md
## Popularity

- GitHub: 12.3k stars, 480 forks, last release 2026-04-12
- crates.io: 1.2M downloads
- Used by: <project A>, <project B>
```

有用的证据包括 Star 和分叉数量、近期发行版、工具包注册表中的下载量，以及其他项目使用该工具的文档或工具。

## 后端分级 {#backend-acceptance-tiers}

为条目选择的后端与工具本身同样重要。以下分级仅适用于注册表条目；你可以在自己的配置中使用任意后端。

| 级别                  | 后端                                          | 收录条件                                                                            |
| --------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1，优先                | `packslip`                                    | 项目发布经过签名的发行清单                                                          |
| 2，通常可接受          | `aqua`、`github`、`gitlab`                    | 项目未发布 packslip 清单                                                            |
| 3，门槛较高            | `conda`                                       | 第 1 或第 2 级后端都无法合理地安装该工具                                            |
| 4，门槛极高            | `npm`、`pypi`、`gem`、`cargo`、`go`、`dotnet` | 第 1 或第 2 级后端都无法安装；工具广泛使用，且事先获得 jdx 同意                     |
| 不接受 | `asdf`、`vfox` | 一律拒绝新增条目 |

[`packslip`](/dev-tools/backends/packslip.html) 无需插件或独立包管理器，即可验证签名者和产物摘要。

项目未发布 packslip 清单时，如果该工具已列入 [aqua 注册表](https://github.com/aquaproj/aqua-registry)，请使用 [`aqua`](/dev-tools/backends/aqua.html)：其配方包含逐版本逻辑、SLSA 和其他验证元数据。如果工具未收录在 aqua 注册表中，但通过 GitHub 发行，请使用 [`github`](/dev-tools/backends/github.html)；若通过 GitLab 发行，则使用 [`gitlab`](/dev-tools/backends/gitlab.html)。

[`conda`](/dev-tools/backends/conda.html) 的门槛低于第 4 级，因为它不需要单独安装包管理器：mise 无需 `conda`、`mamba` 或 `micromamba`，就能直接从 anaconda.org 下载并解压软件包。工具仍必须广泛使用且维护良好。

第 4 级后端依赖用户机器上的语言运行时或工具链。[npm](/dev-tools/backends/npm.html) 工具需要 Node.js 才能运行，[gems](/dev-tools/backends/gem.html) 依赖安装它们时使用的 Ruby，[pypi](/dev-tools/backends/pypi.html) 需要 uv 或 pipx，[cargo](/dev-tools/backends/cargo.html) 和 [go](/dev-tools/backends/go.html) 会使用各自的工具链构建工具，[dotnet](/dev-tools/backends/dotnet.html) 则需要 .NET SDK。Go 和 Rust 工具通常以单个二进制文件发布，因此应优先使用第 1 或第 2 级后端。提交使用第 4 级后端的条目前，必须先获得 @jdx 明确同意。旧条目可能写作 `pipx:`，mise 会将其读取为 `pypi:`。

出于供应链安全考虑，新增的 `asdf` 和 `vfox` 条目会被拒绝。

[`http`](/dev-tools/backends/http.html) 不属于任何级别。对于广泛使用、提供稳定下载 URL，但没有 packslip 清单或 GitHub/GitLab 发行版的工具，只要 [`version_list_url`](/dev-tools/backends/http.html#version-list-url) 能让 `mise ls-remote` 列出版本，就可以使用此后端。分级不涵盖 `forgejo`、`s3`、`spm` 或 `spinel`；提交使用这些后端的条目前，请先在 [Discussion](https://github.com/jdx/mise/discussions) 中询问。`core:` 条目指向内置于 mise 的[核心工具](/core-tools.html)，不通过注册表贡献。

## 条目格式 {#registry-format}

每个工具对应一个 `registry/<name>.toml` 文件，文件名就是简写。键名按字母顺序排列，因为 taplo 会按此顺序排序：

<!-- schema: skip -->

```toml
aliases = ["your-tool-cli"]
backends = [
  "packslip:github.com/owner/repo",
  "aqua:owner/repo",
  "github:owner/repo",
]
bins = ["your-tool"]
description = "One line about the tool"
os = ["linux", "macos"]
test = { cmd = "your-tool --version", expected = "{{version}}" }
url = "https://your-tool.dev"
version_order = "semver"

[completions]
your-tool = "your-tool completion {shell}"
```

| 键                | 必填            | 含义                                                                                                 |
| ----------------- | --------------- | ---------------------------------------------------------------------------------------------------- |
| `backends`        | 是              | 按优先级排列的后端；参阅[后端条目](#backend-entries)                                                |
| `version_order`   | 是              | `semver` 或 `source`；参阅[版本排序](#version-order)                                                  |
| `version_aliases` | 否 | 版本名称到实际含义的映射，例如 `stable = "latest"` |
| `description`     | 建议填写        | 一行说明，显示在 `mise search` 和[注册表页面](/registry.html)                                       |
| `test`            | 新条目必填      | 安装检查；参阅[工具测试](#tool-testing)                                                              |
| `bins`            | 通常需要        | 可执行文件名称，用于在工具安装前创建 shims；参阅[可执行文件](#executables)                           |
| `completions` | 否 | Shell 补全文件，或打印补全脚本的命令；见[补全](#completions) |
| `aliases`         | 否              | 解析到此条目的其他名称                                                                             |
| `os`              | 否              | 工具支持的操作系统（`linux`、`macos`、`windows`）；mise 会在其他系统上跳过该工具                    |
| `url`             | 否              | 后端无法推断链接或推断错误时使用的项目主页                                                         |
| `deprecated` | 否 | 不应再使用该工具的原因以及替代方案，参见[已弃用的工具](#deprecated-tools) |
| `idiomatic_files` | 否              | 工具读取的版本文件；参阅[惯用版本文件](#idiomatic-version-files)                                     |
| `detect`          | 否              | 当前目录存在这些文件时，交互式 `mise edit` 会自动添加该工具                                          |
| `overrides`       | 否              | 该工具的可执行文件在 `PATH` 上会覆盖的其他工具，例如 `npm` 会覆盖随 `node` 捆绑的 npm              |

`mise run lint` 会根据 [`schema/mise-registry-tool.json`](https://github.com/jdx/mise/blob/main/schema/mise-registry-tool.json) 检查文件；无法读取条目时，构建会失败。

### Backend entries {#backend-entries}

只列出支持该工具的后端：`packslip` 需要签名发行清单，`aqua` 则要求该工具已列入 aqua 注册表。mise 会使用列表中第一个已启用、适用于当前平台且支持所请求版本的后端；用户仍可通过 `aqua:owner/repo` 这样的显式标识符选择其他后端。参阅[后端选择方式](/dev-tools/backends/#how-backend-selection-works)。

<span id="backend-priority"></span>

后端也可以写成表格，而不是字符串。`full` 是后端标识符，其余键用于缩小适用范围或配置选项：

- `platforms`：该后端适用的平台。可使用操作系统（`linux`、`macos`、`windows`）、架构（`x64`、`arm64`），或两者组合（`linux-x64`、`macos-arm64`）。Windows arm64 也会匹配 `x64` 和 `windows-x64`。
- `options`：后端的[工具选项](/dev-tools/tool-options.html)，例如 npm 的 `allow_builds`，或 http 的 `version_list_url` 和按平台设置的 `url`。运行 `mise tool <name>` 可查看简写所应用的选项。
- `min_version` 和 `max_version`：后端提供的版本范围；参阅[后端最低版本](#minimum-backend-versions)。
- `attestations_since`：GitHub 发行版资源文件开始全部带有证明的首个版本；参阅[要求产物证明](#required-attestations)。

较长的表格使用 `[[backends]]` 分段更易阅读。以下是 `registry/twg.toml`：

<!-- schema: skip -->

```toml
description = "Command line interface to the Atlassian Teamwork Graph and Cloud services"
os = ["linux", "macos", "windows"]
test = { cmd = "twg --version", expected = "{{version}}" }
version_order = "source"

bins = ["twg"]
[[backends]]
full = "http:twg"

[backends.options]
bin = "twg"
checksum_url = "https://teamwork-graph.atlassian.com/cli/SHA256SUMS-v{{ version }}"
url = 'https://teamwork-graph.atlassian.com/cli/twg-{{ os(macos="darwin") }}-{{ arch() }}-v{{ version }}'
# Per-version manifest published alongside the binaries; .version tracks the latest stable release
version_date_expr = '[[fromJSON(body).version, fromJSON(body).publishedAt]]'
version_json_path = ".version"
version_list_url = "https://teamwork-graph.atlassian.com/cli/manifest.json"

[backends.options.platforms.windows-arm64]
bin = "twg.exe"
url = "https://teamwork-graph.atlassian.com/cli/twg-windows-arm64-v{{ version }}.exe"

[backends.options.platforms.windows-x64]
bin = "twg.exe"
url = "https://teamwork-graph.atlassian.com/cli/twg-windows-x64-v{{ version }}.exe"
```

只有当软件包在关闭依赖项构建脚本时仍可安装，或像 `registry/nub.toml` 一样在 `allow_builds` 中列出所需脚本的软件包时，才可将 `npm` 作为非 npm 后端之后的后备方案。参阅[构建脚本](/dev-tools/backends/npm.html#build-scripts-and-supply-chain-checks)。

### 版本排序 {#version-order}

每个条目都必须设置 `version_order`。只有当工具的稳定发行版始终采用严格的 `MAJOR.MINOR.PATCH` 格式时，才使用 `semver`。对于日期版本、两段式版本、渠道、引用、工具专属格式、混合版本历史或无法确定的情况，请使用 `source`。`aqua`、`github`、`gitlab`、`forgejo` 和 `http` 后端会根据此设置排列版本；其他后端自行排序，但此字段仍记录工具采用的排序规则。

### 可执行文件 {#executables}

将 `bins` 设为工具的可执行文件名称，以便 mise 在下载工具之前为[延迟安装工具](/dev-tools/shims.html#lazy-tools)创建 shims。如果 `packslip` 或其他非 aqua 后端排在首位，mise 无法推断可执行文件名称，因此必须列出它们。

如果 `aqua` 排在首位，构建过程会从 aqua 注册表的文件元数据中获取命令名称。列表正确时无需设置 `bins`。如果该简写需要不同的命令集合（例如只有后备后端才提供的命令），则应设置此项。

### 补全 {#completions}

对于随附脚本的工具，可使用与 mise.toml 相同的 [`file` 或 `files` 形式](/dev-tools/packslip-resources.html#declared-completions)。路径从解析后的可执行文件目录开始，且必须留在安装目录之内。示例见 `registry/hyperfine.toml`。

对于自行打印 Shell 补全脚本的工具，请设置 `completions`。键为该工具的命令之一，值为打印脚本的命令行，其中 `{shell}` 代表 `bash`、`zsh`、`fish` 或 `powershell`：

<!-- schema: skip -->

```toml
[completions]
uv = "uv generate-shell-completion {shell}"
uvx = "uvx --generate-shell-completion {shell}"
```

如果命令不支持为全部四种 Shell 输出脚本，请列出支持的 Shell：

<!-- schema: skip -->

```toml
[completions]
bat = { run = "bat --completion {shell}", shells = ["bash", "zsh", "fish"] }
```

用户通过短名称安装工具时，mise 会将此条目用作默认的 [`[completions]` 声明](/dev-tools/packslip-resources.html#registry-completions)，并在其 Shell 补全该工具时在本机运行命令。因此，命令行必须以工具自身的可执行文件开头，不能使用 Shell 语法（mise 会将其拆成多个词，并在没有 Shell 的情况下运行），也应该只打印脚本，不访问网络、不写入文件。如果脚本必须先通过工具安装其他内容才能运行，请省略该键。

请填写最新发行版接受的命令行。条目不与版本范围绑定。遇到缺少该命令的旧版本时，mise 会发现没有脚本，转由 Shell 原有的机制处理补全。

[`mise test-tool`](#tool-testing) 会针对表中每条命令声称支持的每种 Shell 执行该命令。只有每次都能输出对应 Shell 的补全脚本，测试才会通过，因此条目不能指定工具没有的子命令或不支持的 Shell。

### 项目 URL {#project-url}

注册表页面和 `mise search` 会为每个工具链接项目 URL，地址从首个能提供链接的后端推断。对于 `aqua`、`github` 等后端，使用仓库地址。对于 `packslip`，使用仓库或供应商的主机地址。对于 `npm`、`cargo` 等包注册表，使用包页面。无法从 `http`、`s3` 以及按主机名命名的 `aqua` 包（例如 `aqua:oracle.com/sqlcl`）推断 URL。如果没有后端能提供链接，或链接有误（例如从 monorepo 发布的工具），请设置 `url`。它必须指向主页或仓库，不能是下载地址。`mise tool` 和 `mise registry --json` 仅显示 `url`。

### 已弃用工具 {#deprecated-tools}

将 `deprecated` 设为不应再使用某个工具的原因和推荐的替代方案，例如上游替换了 CLI，或废弃的项目已有持续维护的 fork 接手。该条目仍可使用。mise 安装工具时会将此消息显示为警告。如果配置已经请求该工具，`mise doctor` 和 `mise outdated` 也会显示警告。`mise tool <tool>` 会以 `Deprecated:` 显示这条消息。

<!-- schema: skip -->

```toml
deprecated = "arbitre is an actively maintained fork of actionlint with upstream fixes merged. Run `mise use arbitre` instead."
```

## 后端最低版本 {#minimum-backend-versions}

如果后端仅支持较新的发行版，可为其设置 `min_version`。hk 从 1.58.1 开始发布 packslip 清单：

<!-- schema: skip -->

```toml
backends = [
  { full = "packslip:github.com/jdx/hk", min_version = "1.58.1" },
  "aqua:jdx/hk",
]
bins = ["hk"]
version_order = "semver"
```

最低版本包含在范围内，且必须是完整的语义化版本；条目还必须使用 `version_order = "semver"`。`mise use hk@1.57` 和 `mise use hk@1.58.0` 会选择 aqua，而 `mise use hk@1.58.1` 会选择 packslip。跨越边界的版本前缀（例如 `1.58`）仍使用优先级较高的后端。`latest`、渠道和未解析的别名遵循常规后端顺序；别名解析后会再次检查。

后端选择仍会考虑平台支持和已禁用的后端。显式后端标识符、后端覆盖项以及匹配锁文件条目中记录的后端都具有更高优先级。下载或签名检查失败时，不会回退到下一个后端。未设置 `min_version` 的后端没有最低版本限制。

### 后端最高版本 {#maximum-backend-versions}

当某个后端只提供较旧的发行版（例如将停止更新的 1.x 系列与后续主版本分开发布）时，可为其设置 `max_version`：

<!-- schema: skip -->

```toml
backends = [
  { full = "aqua:example/tool-next", min_version = "2.0.0" },
  { full = "aqua:example/tool-legacy", max_version = "2.0.0" },
]
bins = ["tool"]
version_order = "semver"
```

最高版本不包含在范围内，其规则与 `min_version` 相同。只要 `min_version` 更低，同一后端可以同时设置两者。在此示例中，`tool@1` 和 `tool@1.9.9` 会选择 `tool-legacy`，而 `tool@2` 和 `tool@2.0.0` 会选择 `tool-next`。完全处于边界版本及以上的前缀（例如 `2`）会跳过此后端；跨越边界的前缀则继续使用优先级较高的后端。边界版本的预发行版排序低于该版本，因此精确请求 `tool@2.0.0-rc.1` 会选择 `tool-legacy`，而前缀 `2` 仍会选择 `tool-next`。

`mise ls-remote tool` 会列出每个版本范围，并从对应后端获取版本：1.x 来自 `tool-legacy`，2.x 及更高版本来自 `tool-next`。如果某个后端列出的版本超出自身范围，该版本会被排除，因为安装时会选择另一个后端。仅设置 `min_version` 时也遵循相同规则：hk 的 1.58.1 及更高版本来自 packslip，更早的版本来自 aqua。指定某个范围内的版本前缀（例如 `mise ls-remote tool 1`）时，只会列出该范围对应后端提供的版本。

To stop a tool at a release it should not go past, such as the last version
published under a name that was later renamed, set the same `max_version` on
every backend. No backend serves a version at or above it, so `latest`, `mise
ls-remote` and `mise outdated` stop below it, even when the upstream's own
latest release is newer, and `tool@3` fails with "none of its backends ... are
supported" instead of installing a release the registry does not vouch for:

<!-- schema: skip -->

```toml
backends = [
  { full = "aqua:example/tool", max_version = "3.0.0" },
  { full = "github:example/tool", max_version = "3.0.0" },
]
bins = ["tool"]
version_order = "semver"
```

如果某个后端列出的版本高于其 `max_version`（或低于 `min_version`），该版本绝不会被选作 `latest`。mise 会选择该后端范围内的最新发行版。这只适用于注册表简写。显式指定的后端标识符或 `MISE_BACKENDS_<TOOL>` 覆盖项不受此限制，即使覆盖项指定的是条目中已列出的后端。

锁文件中记录的后端只会继续用于其支持的版本。如果锁文件记录了 `tool-legacy`，而配置改为 `tool@2`，mise 会选择 `tool-next`，不会向旧版后端请求其并未发布的发行版。

### 随版本变化的选项 {#version-ranged-options}

当某个发行版改变了后端查找文件的方式（例如资源文件改名或发布流程变化）时，可为每个版本范围分别列出后端，并为每个条目设置自己的选项：

<!-- schema: skip -->

```toml
backends = [
  { full = "github:example/tool", min_version = "2.0.0", options = { asset_pattern = "tool-v2-*" } },
  { full = "github:example/tool", max_version = "2.0.0", options = { asset_pattern = "tool-*" } },
]
bins = ["tool"]
version_order = "semver"
```

`tool@1.4.0` 会使用 `tool-*` 安装，`tool@2.1.0` 则使用 `tool-v2-*`。未按版本范围分流的请求（例如 `latest`）会使用第一个条目的选项。同一后端的条目不能为同一版本指定不同选项，除非它们通过 `platforms` 区分。旧版 mise 会将第一个条目的选项应用于所有版本，因此只有在需要修复旧版已有错误行为时才添加版本范围。

## 要求产物证明 {#required-attestations}

When a project publishes
如果项目为发布制品提供 [GitHub 制品证明](https://docs.github.com/actions/security-for-github-actions/using-artifact-attestations)，请在其 `github:` 后端，或声明了 `github_artifact_attestations` 的 aqua 配方对应的 `aqua:` 后端中，将 `attestations_since` 设为所有制品都带有证明的首个版本：

<!-- schema: skip -->

```toml
backends = [
  { full = "github:aubepkg/aube", attestations_since = "2.2.5" },
]
version_order = "semver"
```

From that version on, mise refuses to install or lock an asset, including
`additional_asset_patterns` assets on `github:`, unless a GitHub attestation for
it verifies. For an `aqua:` backend the attestation is checked where the recipe
declares it, on the artifact or on its checksum file. Finding none fails as a
possible downgrade instead of skipping verification, also when the shared
mise-versions cache or a lockfile reported the missing attestation. Other
provenance, such as SLSA, does not count.
On a `github:` backend both the requested version and the version the release
lookup resolves it to are compared, so `aube@2.3.0` still needs an attestation
when a mirror answers for it with an older or unplaceable release name.
A version made only of dot-separated numbers is placed against the boundary by
those numbers, a missing one counting as 0, so with `attestations_since =
"0.71.1"` a release tagged `v0.72` or `0.72.0.1` needs an attestation and
`0.71` does not.
Earlier versions, versions that are neither (`nightly`, `ref:main`,
`1.0.0-rc.1` below a `1.0.0` boundary), and users who turn off
[`github_attestations`](/configuration/settings.html#github_attestations) or
[`github.github_attestations`](/configuration/settings.html#github.github_attestations)
are unaffected.

mise releases from before aqua support reject `attestations_since` on an
`aqua:` backend, and a release that rejects one entry of the
[floating registry](/configuration/settings.html#registry_floating) falls back
to its built-in registry. Hold aqua cutoffs back until those releases are no
longer in use.

The value must be a complete semantic version. The tool's `version_order` can be
anything: mise compares only the version being installed with the boundary.

两种 GitHub 证明均可使用，前提是它指定了工具所在的仓库，并且在证明包含标签时，该标签必须与所安装发行版的标签一致：

- A build provenance attestation from the project's workflow
  (`actions/attest-build-provenance`). Check it with
  `gh attestation verify <file> --repo owner/repo`.
- The release attestation that GitHub creates for every asset of an immutable
  release. Check it with `gh release verify-asset <tag> <file> --repo owner/repo`.

Check every asset of the boundary release and of the release before it. The
boundary is the first release where every asset passes, and every later
semantic version must pass too. Watch for projects that publish backports out
of order: if a patch to an older line was the first attested release, a newer
line released before it would wrongly be required to have attestations.

## Idiomatic version files {#idiomatic-version-files}

An entry can let users read the tool's version from the
[idiomatic version files](/dev-tools/versions.html#idiomatic-version-files) the
tool already uses. A file name uses mise's plain-text parser:

<!-- schema: skip -->

```toml
backends = ["aqua:owner/repo"]
idiomatic_files = [".your-tool-version"]
```

对于结构化文件或工具专属文件，请使用表格形式，并填写 [http 后端版本列表](/dev-tools/backends/http.html#version-list-url)支持的解析器字段：

<!-- schema: skip -->

```toml
idiomatic_files = [
  { path = "your-tool.json", version_json_path = ".toolchain.version" },
  { path = "your-tool.conf", version_regex = 'version\s*=\s*"([^"]+)"' },
]
```

- `version_regex`: extracts every match, using the first capture group when
  there is one.
- `version_json_path`: extracts values with mise's jq-like JSON path syntax.
- `version_expr`: extracts or post-processes versions with an
  [expr-lang](https://expr-lang.org/) expression. The file's contents are in
  `body`, and versions found by `version_regex` or `version_json_path` are in
  `versions`.

mise runs these parsers itself; they cannot run shell commands.

Extract only a value that states the version the project is built with, such as
an exact version, or a config-format major that is deliberately tied to the CLI
major. Do not extract a minimum compatible version: a floor such as
`cmake_minimum_required` or `package.json`'s `engines` says what a consumer
needs, and resolving it pins users to the oldest supported release (see
[which fields mise reads](/dev-tools/versions.html#which-fields-mise-reads)).
Do not extract unrelated project versions, dependency versions, lockfile schema
revisions, or generic `version` fields that do not constrain the tool.

List every file name the tool officially reads, including documented nested
paths such as `.config/tool.yml`. When suffixes overlap, mise uses the most
specific matching path. Users still have to enable idiomatic files for the tool:

```sh
mise settings add idiomatic_version_file_enable_tools your-tool
```

## aqua 注册表配方 {#aqua-registry-recipes}

`aqua:` 后端会从 [aqua 注册表](https://github.com/aquaproj/aqua-registry)中的配方安装，不会读取 mise 的 `registry/`。配方有误时，请在上游修复。每个 mise 发行版都会附带 aqua 注册表最新的 `main`，因此上游修复会随下一个 mise 版本提供；启用 [`registry_floating`](/configuration/settings.html#registry_floating) 后则可能更早可用。若要在合并前试用配方修改，可将 [`aqua.registries`](/dev-tools/backends/aqua.html#custom-registry) 指向本地 `registry.yaml`。

以下两类配方问题较常见：

- `supported_envs` 缺少某个平台。请将配方中的 `supported_envs` 与发布者提供的发行版资源文件进行比较。如果存在匹配的资源文件，可将该平台加入配方。仅添加平台名称并不能让不兼容的二进制文件运行。
- 显示的版本带有标签前缀，例如 `atlascli/1.2.3`。如果配方使用 `Version startsWith "atlascli/"` 这样的 `version_filter` 表达式筛选标签，就会出现此情况。应将前缀改为 `version_prefix`：mise 会在显示版本时移除前缀，并在需要标签时重新加上。`version_filter` 只应用于排除无关发行版。版本号不必包含三段。

## 工具测试 {#tool-testing}

每个新条目都必须设置 `test`。注册表工作流中的
[`validate-new-tools` 作业](https://github.com/jdx/mise/blob/main/.github/workflows/registry-impl.yml)
会拒绝未设置该项的新增工具拉取请求。

<!-- schema: skip -->

```toml
test = { cmd = "your-tool --version", expected = "your-tool {{version}}" }
```

[`mise test-tool`](/cli/test-tool.html) 会在关闭[最低发行间隔](/configuration/settings.html#minimum_release_age)的情况下安装该工具的最新版本。它会在工具的可执行文件中查找 `cmd` 的第一个词，并使用 `sh -c`（Windows 上使用 `cmd /C`）运行命令，同时将标准错误合并到标准输出。命令以 0 状态退出且输出包含 `expected` 时，测试通过。

`expected` 是普通子字符串，不是模式。mise 会先将其作为模板渲染，<code v-pre>{{version}}</code> 会被替换为已安装的版本，而不是通配符。如果命令会输出该版本，请使用 <code v-pre>{{version}}</code>；否则应选取输出中的其他稳定内容。

条目含有 [`completions`](#completions) 时，测试会读取各文件或运行各命令，并检查是否为每种列出的 Shell 提供了补全脚本。

如果 `cmd` 需要将其他由 mise 管理的工具加入 `PATH`，请在 `tools` 中列出它们。这些工具仅供 `mise test-tool` 使用，不会改变目标工具的安装方式。

<!-- schema: skip -->

```toml
test = { cmd = "gradle -V", expected = "Gradle", tools = ["java"] }
```

请使用自己的构建版本进行测试，因为注册表已编译进二进制文件。`mise test-tool` 会先删除该工具的已安装版本、缓存和下载文件；如果你有想保留的版本，请为测试指定临时目录：

```sh
mise run build
MISE_DATA_DIR=/tmp/mise-test/data MISE_CACHE_DIR=/tmp/mise-test/cache \
  target/debug/mise test-tool your-tool
```

传入多个名称可测试多个工具，添加 `--raw` 可直接查看安装器输出。`--all-config` 会测试配置文件中使用的注册表工具。`--all` 会测试整个注册表，耗时数小时。对于拉取请求新增或修改的每个条目，CI 都会使用该拉取请求的构建版本在 Linux 上运行 `mise test-tool`。
