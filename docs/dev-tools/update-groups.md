---
description: "选择将哪些更新纳入同一拉取请求，以及采用新版本前等待多久。"
---

# 更新分组与最低发布时长 {#update-groups-and-release-age}

选择将哪些更新纳入同一拉取请求，以及采用新版本前等待多久。

更新拉取请求是实验性功能，通过 `[settings]` 中的 `experimental = true` 启用。更改工作流前，请先试一次[首次更新](/dev-tools/upgrade-prs.html#quick-start)。

## 将更新拆分为多个分组 {#split-updates-into-groups}

如果内置分组不符合你的需求，请在 `mise.toml` 的 `[upgrade_prs]` 下定义分组。自定义分组会替换 mise 的内置分组，每个分组都会在 `mise/upgrade-<group>` 上创建一个拉取请求。如果 `[upgrade_prs]` 表没有 `[upgrade_prs.groups]`，例如只设置 `automerge = true` 或 `minimum_release_age = "14d"`，则会保留内置分组，并对它们应用这些设置（`go` 和自定义 `run` 提供程序仍会使用 `minimum_release_age = "0s"`，因为它们无法延后采用新版本）。

```toml [mise.toml]
[settings]
experimental = true

[upgrade_prs]
minimum_release_age = "7d"
# Merge each pull request once the checks branch protection requires pass.
automerge = true

# Every tool, within the version each one asks for.
[upgrade_prs.groups.tools]
tools = ["*"]

# A new Node.js major, such as node = "24" becoming "26", on its own, which
# waits for review.
[upgrade_prs.groups.node-major]
tools = ["node"]
bump = true
automerge = false

# Every crate: new releases its requirement allows, and new requirements,
# each breaking one in a pull request of its own, which waits for review
# while the rest merge automatically. With the 7-day age above, this needs
# Cargo 1.97 or newer; with an older one, set minimum_release_age = "0s" here.
[upgrade_prs.groups.cargo]
cargo = ["*"]
bump = true
breaking = "separate"

[upgrade_prs.groups.actions]
github-actions = ["*"]
bump = true
breaking = "separate"

# Tools declared in benchmarks/mise.toml, pinned to exact versions.
[upgrade_prs.groups.benchmarks]
dir = "benchmarks"
tools = ["*"]
pin = true
```

自定义 `github-actions` 和 `docker` 分组将 Action 固定到提交 SHA 并保留版本注释，将 Docker 镜像固定到摘要，与 `mise deps upgrade github-actions` 和 `mise deps upgrade docker` 的行为相同。`actions` 分组使用 [arbitre](/dev-tools/deps.html#github-actions)。如果仓库跟踪 `.github/workflows/actions.lock`，它会使用 `gh-actions-lock` 重新锁定该文件。如果项目没有这两种工具，mise 会安装它们各自的最新版本；运行 `mise use arbitre gh-actions-lock` 可选择版本。

通过 glob 模式运行特定分组，或预览所有分组：

```sh
mise upgrade --pr --group 'cargo*'
mise upgrade --pr --dry-run
mise upgrade --pr --dry-run --json
```

一旦 `mise.toml` 中定义了 `[upgrade_prs.groups]`，`mise upgrade --pr` 就会拒绝使用由分组自行配置的选项（`--bump`、`--deps`、`--exclude`、`--minimum-release-age`、`--pr-branch`、`--pr-title`、`--pr-verify` 或工具名称）。如果之前使用 `--task` 或旧版 mise 生成了工作流，请重新生成并提交：

```sh
mise generate github-action --upgrade-pr --token-secret UPGRADE_TOKEN --write
```

### `[upgrade_prs]` 顶层键 {#top-level-upgradeprs-keys}

| 键 | 类型 | 默认值 | 作用 |
| --------------------- | -------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `minimum_release_age` | string | | 所有未自行设置此项的分组所用的最短发布时间（例如 `"7d"`）或截止日期 |
| `branch_prefix` | string | `"mise/upgrade-"` | 各分组分支名的前缀，后接分组名称 |
| `commit_message` | string | <code v-pre>"chore(deps): {{ summary }}"</code> | 各分组提交主题和 PR 标题的 [Tera](/templates.html) 模板 |
| `fixup_authors` | string[](/dev-tools/update-automation.html#let-a-ci-job-fix-a-pull-request) | `[]` | 将哪些提交作者的邮箱视为[修正提交]的来源，匹配时不区分大小写 |
| `automerge` | bool | `false` | 为所有未自行设置 `automerge` 的分组启用 [GitHub 自动合并](/dev-tools/update-automation.html#auto-merge) |
| `groups` | table | `{}` | 在 `[upgrade_prs.groups.<name>]` 下定义的具名分组，按书写顺序匹配 |

### Group keys

每个 `[upgrade_prs.groups.<name>]` 表都接受以下键。分组名称可包含字母和数字，之间可用单个 `.`、`_` 或 `-` 分隔。

| 键 | 作用 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tools` | 此分组要升级的工具的 glob 模式，使用 `[tools]` 中的名称 |
| `exclude_tools` | 此分组留给后续分组处理的工具的 glob 模式 |
| `<provider>` | 对应提供程序的软件包 glob 模式，例如 `cargo = ["serde*"]`、`npm = ["*"]`、`go`、`bundler`、`uv`、`github-actions`、`docker` 或自定义 `[deps.<name>.upgrade]` 提供程序 |
| `bump` | 超出配置范围升级，效果与对工具使用 `mise upgrade --bump` 以及对 `cargo`、`npm`、`docker`、`github-actions` 和 `plan` 提供程序使用 `mise deps upgrade --bump` 相同 |
| `pin` | 为每个工具写入解析出的确切版本，对工具隐含启用 `bump` |
| `breaking` | `"together"`（默认）或 `"separate"`，后者会为每个含破坏性变更的软件包更新单独创建拉取请求 |
| `dir` | 在此目录中运行分组，路径相对于声明 `[upgrade_prs]` 的配置所属的项目。分组使用该目录的配置所声明的工具 |
| `minimum_release_age` | 覆盖 `upgrade_prs.minimum_release_age`，对于工具还会覆盖 `minimum_release_age` 设置，但工具自身的 `minimum_release_age` 选项仍然优先 |
| `age_exclude` | 不受 `minimum_release_age` 限制的 crate、GitHub Actions 仓库或 Docker 镜像 |
| `exclude_paths` | `docker` 提供程序跳过的文件或目录，路径相对于项目 |
| `exclude_packages` | 保持不变的 GitHub Actions、可复用工作流或 Docker 镜像（`name` 或 `name:tag`）。后续分组不会再处理这些项，同一目录下的所有分组也都会跳过已排除的操作 |
| `source_urls` | `cargo` 包必须来自的仓库 URL 的 glob 模式，例如 `["https://github.com/jdx/*"]`，通过 `cargo metadata` 读取 |
| `verify` | 升级后运行的任务（同 `--pr-verify`，不含 GitHub 令牌变量）。验证失败时该分组不会创建拉取请求 |
| `commit_message` | 为此分组覆盖 `upgrade_prs.commit_message` |
| `automerge` | 为此分组覆盖 `upgrade_prs.automerge`，拆分出的破坏性更新仍需等待审查 |

### 分组如何匹配工具和软件包 {#how-groups-match-tools-and-packages}

分组按它们在 `mise.toml` 中出现的顺序匹配：

- 软件包归属于首个 glob 模式匹配它的分组，因此 `cargo = ["*"]` 这样的兜底分组只会接收前面分组未匹配的包。使用 `--group` 只运行部分分组时，仍会保留前面分组的归属关系，因此 `mise upgrade --pr --group cargo` 不会纳入已归属前面分组的 crate。
- 工具会匹配两次，一次在设置了 `bump` 或 `pin` 的分组中，一次在未设置它们的分组中。因此，同一工具可以既属于在版本要求范围内刷新版本（`mise.lock`）的分组，又属于提高版本要求本身（`mise.toml`）的分组，两者各自创建拉取请求。这种情况下，`bump` 分组只会提议更改版本要求，如果已有要求允许最新版本，就不会提出更新。如果该工具没有不提高版本要求的分组，`bump` 分组就会同时执行这两项操作。设置了 `pin = true` 的分组会将解析出的确切版本写入版本要求，因此总会采用更新的版本。`exclude_tools` 会将工具留给后续分组。
- `[skills]` 随首个匹配到工具的分组更新。如果没有分组匹配到工具，则随首个列出 `tools` 的分组更新。跨目录运行分组时，每个技能只会在一个拉取请求中更新。
- 使用含 `[upgrade_prs]` 表的最近项目配置文件，分组的 `dir` 也遵循此规则，即使该子目录有自己的表也一样。全局配置不能声明分组。
- 某个分组失败时，mise 会报告错误，继续运行其余分组，最后以非零状态退出。

#### 提供程序匹配 {#provider-matching}

除上述内置键外，分组中的其他键都代表依赖提供程序，其值列出用于匹配包名的 glob 模式：

- `cargo` 和 `npm` 匹配清单中的版本要求（`cargo` 包还包括只出现在 `Cargo.lock` 中的 crate）。`go` 匹配 `go.mod` 要求的模块，`bundler` 匹配 `Gemfile.lock` 中的 gem，`docker` 匹配镜像名称，`github-actions` 和自定义 `plan` 提供程序匹配有可用更新的包。
- `uv` 和使用 `run` 命令的自定义提供程序会整体更新文件，因此分组必须使用 `["*"]` 选中全部包，并且不能与 `bump = true` 组合使用。
- 未设置 `bump` 时，首个接收某个提供程序全部软件包的分组会像 `mise deps upgrade` 一样刷新锁文件。若只选中部分包，`cargo`、`bundler`、`go`、`github-actions`、`docker` 和 `plan` 提供程序只会更新这些包。`npm` 会整体刷新锁文件，只有设置 `bump = true` 才能选择部分包。
- 设置了 `bump = true` 的 `cargo` 或 `npm` 分组会在新版本需要时提高版本要求，也会在现有要求范围内刷新版本（`cargo` 会刷新分组选中的每个 crate，`npm` 则在分组选中所有 npm 包时刷新锁文件）。
- 自定义 `plan` 提供程序在应用时会等到分组的工具升级完成后再生成一次计划，提交实际应用的更改，并且只应用分组计划中的包（遵循 `breaking = "separate"`）。

#### 按仓库匹配 Cargo 软件包 {#matching-cargo-packages-by-repository}

设置 `source_urls` 后，分组除了按 `cargo` 匹配模式筛选，还只会选取 crate 声明的 `repository` URL 匹配的 `cargo` 包。这样一个分组就能跟踪某个组织发布的所有 crate，无须逐个列出：

```toml [mise.toml]
[upgrade_prs.groups.jdx]
cargo = ["*"]
source_urls = ["https://github.com/jdx/*"]
bump = true
minimum_release_age = "0s"
```

mise 通过 `cargo metadata --locked --all-features` 读取仓库 URL（这会下载尚未缓存的 crate）。匹配时忽略大小写、`git+` 前缀、`.git` 后缀和末尾的 `/`。如果某个 crate 从多个仓库锁定，只有所有仓库都匹配时才算匹配。`source_urls` 仅适用于 `cargo`。

#### 破坏性更新 {#breaking-updates}

设置 `breaking = "separate"` 后，提供程序标记为破坏性变更的每项包更新（例如 Cargo 或 npm 的新主版本要求）都会在 `<branch_prefix><group>--<provider>/<package>` 上单独创建拉取请求。对于 Git 不允许直接用于分支名的名称（例如 `@types/node`），会使用 `-` 和短哈希值进行规范化（`npm/types-node-<hash>`）。工具更新不会拆分，因为工具版本是否包含破坏性变更由各工具的后端判断，不能只依靠版本号规则。

每次运行还会检查分组中 `--` 分支上仍处于开放状态但已不在当前计划中的拉取请求（可能因为更新已合入、不再具有破坏性、移到其他分组或更改了 `breaking`）：

- 除 mise 为该分组创建的提交及其修正提交外，还包含其他提交的拉取请求会保持开放。
- 更新已合入的拉取请求会关闭。
- 在更新合入前，只有同一分组的另一个拉取请求在同一次运行中发布了相同起止版本的破坏性更新（对于不含破坏性更新的拆分请求，则为其中的所有更新），拆分出的拉取请求才会关闭。如果还有后续修正提交，则会保持开放，直到这些提交修改的文件与基分支一致。
- 因 `minimum_release_age` 暂缓或已移到其他分组的更新会保持开放，直至合入。

## 发布后经过的时间 {#release-age}

发布时间冷却期会暂缓采用刚发布的版本，直到它们达到配置的时长（例如 `"7d"`）或其发布日期早于指定的绝对截止日期：

1. `[tools]` 中工具自身的 `minimum_release_age` 选项始终优先于分组的设置。
2. `[upgrade_prs.groups.<name>].minimum_release_age` 为该分组覆盖顶层设置。
3. `[upgrade_prs].minimum_release_age` 适用于所有未自行设置此项的分组。
4. 对于内置分组，如果未设置 `[upgrade_prs].minimum_release_age`，mise 会使用 [`minimum_release_age`](/configuration/settings.html#minimum_release_age) 设置，如果也未设置，则使用 `"7d"`。

在[安全模式](/security.html#safe-mode)下，如果项目配置的 `minimum_release_age` 短于操作者的设置，mise 会发出警告并忽略该值。可在分组上使用 `age_exclude`，让特定 crate、GitHub Actions 仓库或 Docker 镜像免受冷却期限制。

某些包管理器对发布时间筛选有限制：

- `go`（`go get`）和使用 `run` 的自定义 `[deps.<name>.upgrade]` 提供程序无法延后采用新版本。内置分组会自动为它们设置 `minimum_release_age = "0s"`。对于自定义分组，请在接收它们的分组上设置 `minimum_release_age = "0s"`。在[单个 PR 模式](/dev-tools/update-automation.html#single-pull-request)下，如果项目包含这些提供程序之一（对于 Go，即存在 `go.mod` 和 `go.sum`），同时传入 `--minimum-release-age` 和 `--deps` 会导致运行停止。
- `cargo` 从 Cargo 1.97 开始强制执行发布时间限制。在未显式设置 `minimum_release_age` 的内置分组中，旧版 Cargo 会发出警告并采用最新发行版。如果显式设置了 `minimum_release_age`（包括在自定义分组中），旧版 Cargo 会报错。请改为在 Cargo 分组上设置 `minimum_release_age = "0s"`。
- `bundler` 要求所用的 Bundler 版本支持 `bundle lock --cooldown`（向上取整到整天）。
- `docker` 会检查 Docker Hub 标签的推送时间和 GitHub Container Registry 软件包的创建时间。如果无法验证日期，就会推迟更新。

### 安全修复无需等待 {#security-fixes}

当 [OSV.dev](https://osv.dev) 为 `Cargo.lock` 或 JavaScript 锁文件中的某个版本列出安全公告时，修复该问题的版本无论已发布多久都可立即采用，之后发布的版本仍要等待。如果修复版本自身存在一个锁定版本没有的安全公告，仍需等待，除非更晚的版本修复了两个问题。如果查询失败，mise 会发出警告，并对每个版本采用等待策略。

mise 只向 OSV.dev 发送来自公共注册表的锁定软件包名称和版本。带作用域的 npm 软件包可能是私有的，因此 mise 先不带令牌查询 npm 注册表，确认任何人都能访问该包。若 [`url_replacements`](/configuration/settings.html#url_replacements) 将查询发送到镜像，哪些版本可以跳过等待取决于镜像的响应。

返回[自动更新](/dev-tools/upgrade-prs.html)。
