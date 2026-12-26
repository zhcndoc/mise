---
description: "让 mise 自行创建拉取请求，替代 Renovate 或 Dependabot，使工具、锁文件和项目依赖保持最新。"
---

# 自动更新拉取请求 <Badge type="warning" text="实验性" />

`mise upgrade --pr` 会升级项目的工具和依赖，并根据结果创建 GitHub 拉取请求。定期运行此命令即可替代 Renovate 或 Dependabot，管理 `mise.toml` 项目的所有依赖。策略写在 `mise.toml` 中，更新由你自己仓库里的 GitHub Actions 工作流执行。

::: warning 实验性功能
更新拉取请求是实验性功能。请在 `[settings]` 下设置 `experimental = true` 或使用 `MISE_EXPERIMENTAL=1` 启用。配置和生成的工作流可能随版本变化。
:::

## 快速开始 {#quick-start}

生成工作流，审查后提交：

```sh
mise settings experimental=true
mise generate github-action --upgrade-pr --write
```

这会写入 `.github/workflows/mise-upgrade.yml`，在每周一及手动触发时运行 `mise upgrade --pr`。无须其他配置。对于项目中存在的以下各项，它会分别创建一个拉取请求：

| 拉取请求 | 更新内容 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `mise/upgrade-tools` | 将 `mise.toml` 中的所有工具升级到最新版本，并更新项目的 [`[skills]`](/agents.html)，即使没有工具也会更新技能 |
| `mise/upgrade-cargo`、`-npm` | 如果项目目录中同时存在清单和锁文件，则更新依赖，包括新的主版本 |
| `mise/upgrade-go` | 在各自主版本范围内更新 `go.mod` 和 `go.sum` 中的依赖 |
| `mise/upgrade-bundler`、`-uv` | 在清单允许的版本范围内更新锁文件 |
| `mise/upgrade-<name>` | 项目中的每个 [`[deps.<name>.upgrade]`](/dev-tools/deps.html#upgrade) 提供程序 |
| `mise/upgrade-github-actions` | 工作流中的操作，要求项目已安装 [arbitre](/dev-tools/deps.html#github-actions)，可通过 `mise use arbitre` 安装 |
| `mise/upgrade-docker` | 按摘要或数字标签更新 Dockerfile 和工作流中的镜像 |

使用这些内置分组时：

- 每个包含破坏性变更的软件包更新（如新主版本）都会单独创建拉取请求，以便其余更新独立合并。
- 版本必须已发布至少 7 天，或达到 [`minimum_release_age`](/configuration/settings.html#minimum_release_age) 指定的时长。`go get` 和使用 `run` 命令的自定义提供程序不使用 mise 的发布时间筛选（`go get` 选用最新发行版，自定义 `run` 命令自行选择版本）。1.97 之前的 Cargo 也无法延后采用新版本，它会发出警告并采用最新版本。如果你显式设置了 `minimum_release_age`，则会报错。
- 如果操作或 Docker 镜像指定了标签，就会更新到新标签。如果指定了提交或摘要，就会更新到新提交或新摘要。原本未固定的引用不会被固定。

预览本次运行将创建的拉取请求，不推送任何内容：

```sh
mise upgrade --pr --dry-run
mise upgrade --pr --dry-run --json
```

请在仓库设置中允许 GitHub Actions 创建拉取请求（Settings → Actions → General → Workflow permissions）。要让 CI 在创建的拉取请求上运行，请配置[发布令牌](#tokens-and-permissions)。

### 拉取请求示例 {#example-pull-request}

在 `mise/upgrade-tools` 上更新工具时，会创建标题为 `chore(deps): upgrade 2 tools (node, ruff)` 的拉取请求，描述类似如下：

```md
| Tool | From | To | Release notes |
| --- | --- | --- | --- |
| node | 24.10.0 | 24.11.0 | [24.11.0](https://github.com/nodejs/node/releases/tag/v24.11.0) |
| ruff | 0.14.0 | 0.14.2 | [0.14.2](https://github.com/astral-sh/ruff/releases/tag/0.14.2) |

### Files

- `mise.lock`

Opened by `mise upgrade --pr`. A later run replaces this branch and description.
```

如果升级修复了已知漏洞或更改了软件包锁文件，mise 会添加相应章节，列出已修复的安全公告和已变更的包版本，并在拉取请求中发表评论，附上[变基复选框](#rebase-a-pull-request)。

### 生成的工作流 {#generated-workflow}

`mise generate github-action --upgrade-pr --write` 会写入以下内容：

```yaml [.github/workflows/mise-upgrade.yml]
name: mise-upgrade

on:
  workflow_dispatch:
  schedule:
    - cron: "0 6 * * 1"
  # Someone ticked the rebase box mise commented on an upgrade pull request.
  # A comment starts this even while the pull request has merge conflicts.
  issue_comment:
    types: [edited]

permissions: {}

concurrency:
  # A comment edit that asks for no rebase gets a group of its own, so it
  # cannot replace a rebase that is waiting.
  group: >-
    ${{ github.workflow }}-${{ github.event_name != 'issue_comment' && 'schedule' ||
    github.event.comment.user.id == github.event.issue.user.id &&
    contains(github.event.comment.body, '- [x] <!-- mise rebase -->') &&
    !contains(github.event.changes.body.from, '- [x] <!-- mise rebase -->') && github.event.issue.number ||
    github.run_id }}
  cancel-in-progress: false

jobs:
  mise-upgrade:
    # A comment edit runs only when its author's rebase box was ticked. mise
    # checks the box again.
    if: >-
      github.event_name != 'issue_comment' || (
        github.event.issue.pull_request &&
        github.event.comment.user.id == github.event.issue.user.id &&
        github.event.sender.type != 'Bot' &&
        github.event.changes.body &&
        contains(github.event.comment.body, '- [x] <!-- mise rebase -->') &&
        !contains(github.event.changes.body.from, '- [x] <!-- mise rebase -->'))
    permissions:
      contents: write
      pull-requests: write
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      # A rebase starts from the base branch of an upgrade pull request from
      # this repository, which the comment event does not name. Whoever opens a
      # pull request picks its base, whose mise.toml runs here with the
      # publishing token, so only the default branch is accepted.
      - id: rebase
        if: github.event_name == 'issue_comment'
        run: |
          set -o pipefail
          base=$(curl -fsSL -H "Authorization: Bearer $TOKEN" "$GITHUB_API_URL/repos/$GITHUB_REPOSITORY/pulls/$NUMBER" |
            jq -er 'select(.head.repo.full_name == env.GITHUB_REPOSITORY and (.head.ref | startswith(env.BRANCH)) and
              .base.ref == .base.repo.default_branch) | .base.ref') || {
            echo "::error::#$NUMBER is not an upgrade pull request from this repository to its default branch, so it was not rebased"
            exit 1
          }
          echo "base=$base" >>"$GITHUB_OUTPUT"
        env:
          TOKEN: ${{ github.token }}
          NUMBER: ${{ github.event.issue.number }}
          BRANCH: 'mise/upgrade-'
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          ref: ${{ steps.rebase.outputs.base }}
          persist-credentials: false
      - uses: jdx/mise-action@138657d3802327733c2c415677eb495ff96a46ca # v5.6.0
      - run: |
          if [ -n "$REBASE" ]; then
            set -- --pr-rebase "$REBASE"
          fi
          exec mise upgrade --pr "$@"
        env:
          MISE_EXPERIMENTAL: 1
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          REBASE: ${{ github.event.issue.number }}
```

传入 `--daily-group`（可重复指定或以逗号分隔）可在一周中的其他日子也运行选定的分组，传入 `--name` 可选择其他工作流文件名：

```sh
mise generate github-action --upgrade-pr --daily-group 'aube,cargo-jdx' --token-secret UPGRADE_TOKEN --write
```

## 为什么使用 mise {#why-mise}

- 升级工具时，会像 `mise lock` 一样重写 `mise.lock`，包含锁文件所涵盖的每个平台的下载 URL、校验和及来源证明。仅从外部编辑 `mise.toml` 或 `mise.lock` 的机器人无法做到这一点。
- 一次运行即可同时更新工具和 mise 支持的[项目依赖](/dev-tools/deps.html#upgrade)，包括 Cargo、npm、Go 模块、Bundler、uv、GitHub Actions、Docker 镜像以及通过 [`[deps.<name>.upgrade]`](/dev-tools/deps.html#upgrade) 添加的任何生态系统。
- 分组规则、发布时间冷却期、自动合并和验证任务都与它们对应的工具一起保存在 `mise.toml` 中。
- 所有操作都在你的仓库中通过 GitHub Actions 工作流运行，使用你提供的令牌。没有托管应用读取你的代码或保管相应凭据。
- 内置的[发布时间冷却期](#release-age)可让工具和依赖延后采用刚发布的版本，并支持按分组和软件包设置例外。

## 令牌和权限 {#tokens-and-permissions}

对于使用工作流内置 `GITHUB_TOKEN` 创建的推送或拉取请求，GitHub 不会启动工作流，且 `GITHUB_TOKEN` 不能推送对 `.github/workflows/` 的更改。要让 CI 在更新拉取请求上运行（或要更新 GitHub Actions 工作流），请使用细粒度个人访问令牌或 GitHub App 发布。

请为发布令牌（作为 `GITHUB_TOKEN` 传给 mise 的令牌）授予以下权限：

- `contents: write`，用于推送更新分支
- `pull-requests: write`，用于创建、更新、评论和关闭拉取请求
- `workflows: write`，当任一分组更新 `.github/workflows/` 下的文件时需要
- `packages: read`，当 Docker 分组检查 `ghcr.io` 镜像的发布时间时需要（mise 使用运行时收到的令牌读取包的创建日期。只有在 mise 使用工作流自身的 `GITHUB_TOKEN` 时，将 `packages: read` 添加到工作流作业的 `permissions` 才会生效）

### 细粒度个人访问令牌 {#fine-grained-personal-access-token}

将令牌保存为仓库密钥，并通过 `--token-secret` 传入密钥名称：

```sh
mise generate github-action --upgrade-pr --token-secret UPGRADE_TOKEN --write
```

生成的工作流会将该密钥作为 `GITHUB_TOKEN` 传给 mise，并使用 `persist-credentials: false` 检出代码，使 Git 推送时使用该密钥而非工作流自身的令牌。

### GitHub App

GitHub App 安装令牌一小时后过期，因此无法作为静态密钥保存。请在每次运行时通过 [`actions/create-github-app-token`](https://github.com/actions/create-github-app-token) 生成令牌，在 `actions/checkout` 上保持 `persist-credentials: false`，并将令牌传给 `mise upgrade --pr`：

```yaml
- id: app
  uses: actions/create-github-app-token@v3
  with:
    client-id: ${{ vars.UPGRADE_APP_CLIENT_ID }}
    private-key: ${{ secrets.UPGRADE_APP_PRIVATE_KEY }}
    permission-contents: write
    permission-pull-requests: write
    # Add permission-workflows: write if any group updates .github/workflows/.
    # Add permission-packages: read if a Docker group checks ghcr.io release ages.
- run: |
    if [ -n "$REBASE" ]; then
      set -- --pr-rebase "$REBASE"
    fi
    exec mise upgrade --pr "$@"
  env:
    MISE_EXPERIMENTAL: 1
    GITHUB_TOKEN: ${{ steps.app.outputs.token }}
    REBASE: ${{ github.event.issue.number }}
```

### 本地运行、GitHub Enterprise Server 和只读令牌 {#local-runs-github-enterprise-server-and-read-only-tokens}

在本地运行 `mise upgrade --pr` 时，GitHub API 调用会使用 mise 按[常规方式](/dev-tools/github-tokens.html)找到的令牌，例如 `GITHUB_TOKEN`。Git 使用自己的凭据推送，在 `github.com` 上可以回退到该令牌。远程仓库 `origin` 标识目标仓库，`origin` 上的每个推送 URL 都必须指向同一个仓库。除 `github.com` 以外的主机都被视为 GitHub Enterprise Server，需要独立的 Git 凭据。

更新项目依赖或者运行 `[upgrade_prs]` 分组或内置分组时，mise 会从包管理器和验证任务的环境中移除 GitHub 令牌变量（只更新工具、使用 `--pr-verify` 的单个 PR 运行会保留环境中的令牌）。如果子工具在规划或更新时仍需以只读方式访问 GitHub，就需要单独的只读凭据：

- 如果仓库跟踪 `.github/workflows/actions.lock`，请在运行 `mise upgrade --pr` 前使用工作流的只读 <code v-pre>${{ github.token }}</code> 登录 `gh`，以便 `gh-actions-lock` 读取操作的元数据。
- 对于私有包注册表，请提供单独的只读凭据，不要使用会被移除的 GitHub 令牌变量。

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

与 `mise deps upgrade github-actions` 和 `mise deps upgrade docker` 一样，自定义 `github-actions` 和 `docker` 分组会将操作固定到带版本注释的提交 SHA，将 Docker 镜像固定到摘要。`actions` 分组使用 [arbitre](/dev-tools/deps.html#github-actions)。如果仓库跟踪了 `.github/workflows/actions.lock`，它还会使用 `gh-actions-lock` 重新锁定该文件。请通过 `mise use arbitre gh-actions-lock` 将这些工具添加到项目中，以便工作流使用。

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
| --------------------- | -------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `minimum_release_age` | string | | 所有未自行设置此项的分组所用的最短发布时间（例如 `"7d"`）或截止日期 |
| `branch_prefix` | string | `"mise/upgrade-"` | 各分组分支名的前缀，后接分组名称 |
| `commit_message` | string | <code v-pre>"chore(deps): {{ summary }}"</code> | 各分组提交主题和 PR 标题的 [Tera](/templates.html) 模板 |
| `fixup_authors` | string[](#let-a-ci-job-fix-a-pull-request) | `[]` | 将哪些提交作者的邮箱视为[修正提交]的来源，匹配时不区分大小写 |
| `automerge` | bool | `false` | 为所有未自行设置 `automerge` 的分组启用 [GitHub 自动合并](#auto-merge) |
| `groups` | table | `{}` | 在 `[upgrade_prs.groups.<name>]` 下定义的具名分组，按书写顺序匹配 |

### 分组键 {#group-keys}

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

- `go`（`go get`）和使用 `run` 的自定义 `[deps.<name>.upgrade]` 提供程序无法延后采用新版本。内置分组会自动为它们设置 `minimum_release_age = "0s"`。对于自定义分组，请在接收它们的分组上设置 `minimum_release_age = "0s"`。在[单个 PR 模式](#single-pull-request)下，如果项目包含这些提供程序之一（对于 Go，即存在 `go.mod` 和 `go.sum`），同时传入 `--minimum-release-age` 和 `--deps` 会导致运行停止。
- `cargo` 从 Cargo 1.97 开始强制执行发布时间限制。在未显式设置 `minimum_release_age` 的内置分组中，旧版 Cargo 会发出警告并采用最新发行版。如果显式设置了 `minimum_release_age`（包括在自定义分组中），旧版 Cargo 会报错。请改为在 Cargo 分组上设置 `minimum_release_age = "0s"`。
- `bundler` 要求所用的 Bundler 版本支持 `bundle lock --cooldown`（向上取整到整天）。
- `docker` 会检查 Docker Hub 标签的推送时间和 GitHub Container Registry 软件包的创建时间。如果无法验证日期，就会推迟更新。

## 拉取请求的生命周期 {#pull-request-lifecycle}

每个分组都从原始检出状态开始运行，完成后恢复工作树，并保留被替换的已安装工具版本。工作树中受跟踪的文件不得有未提交的更改，也不能有未跟踪的配置文件或锁文件。

### 描述和链接 {#descriptions-and-links}

每个拉取请求的描述都会列出更改的文件，如果 mise 知道新旧版本，也会列出它们：

- 工具更新会以表格列出新旧版本，并在后端提供时附上发行说明链接，还会列出 [`mise audit`](/cli/audit.html) 针对旧版本报告、但在新版本中已消失的安全公告。
- 锁文件更新（`Cargo.lock`、`uv.lock`、`Gemfile.lock`、`go.mod` 和 JavaScript 锁文件）包含一张表，列出版本有变化的包，因此即使只更新了锁文件，也能看到具体变化。
- GitHub Actions 和 Docker 镜像会显示版本或标签（附摘要的前几个字符），不直接显示提交 SHA。多个文件中的同一项更新会合并为一行。
- 新版本会附上链接，操作链接到 GitHub 发行版页面，包链接到 crates.io、npm、PyPI、RubyGems 或 pkg.go.dev 的包页面，工具则在后端提供时链接到发行说明。来自其他注册表或 Git 源的包没有链接。

### 更新和关闭过时的拉取请求 {#updating-and-closing-stale-pull-requests}

- 如果后续运行发现相同分支已有面向同一基分支的开放拉取请求，就会强制推送分支并替换标题和描述，避免重复创建。如果请求由其他人从该分支发起，mise 会保留对方的标题和描述。
- 如果本次运行没有产生更改，且 mise 提交改动过的每个文件都已与基分支一致，mise 就会关闭自己创建的拉取请求并评论说明原因。如果本次运行范围更窄（例如只指定一个工具），或拉取请求中包含基分支尚无的提交，则会保持开放。如果分支上还有[修正提交](#let-a-ci-job-fix-a-pull-request)，这些提交改动过的文件也必须与基分支一致，拉取请求才会关闭。

### 已关闭的拉取请求将保持关闭 {#closed-pull-requests}

关闭不需要的拉取请求后，后续运行不会再为相同目标版本创建新请求。直到分组中某一项出现更新版本，才会创建下一个拉取请求，其中包含该次运行的全部更新。如果之后决定接受先前的更新，可以重新打开已关闭的拉取请求。

mise 会将更新记录在拉取请求描述中的隐藏 HTML 注释里，因此如果已关闭请求的描述被删除，就不会阻止后续运行。请求中如果含有既非 mise 创建也非[修正提交](#let-a-ci-job-fix-a-pull-request)的提交，或包含超过 4,000 项更新（描述中没有足够空间记录），也不会阻止后续运行。

### 保护你的提交 {#protecting-your-commits}

mise 通过提交消息末尾的 `Mise-Upgrade-Branch` 和 `Mise-Upgrade-Tree` 标记自己的提交。如果分支顶端不再是该提交，例如你推送了修复或修订提交时更改了文件，mise 会发出警告，保持分支和拉取请求不变。仅修改提交消息的修订会保留 mise 的文件树，因此下次运行会替换它。

关闭拉取请求不会解除分支冻结。请先在其他位置保存需要的提交，然后删除分支（或勾选[变基复选框](#rebase-a-pull-request)），让 mise 恢复更新。推送时会对 mise 检查过的分支顶端使用租约保护，因此也不会覆盖运行期间推送的提交。

## 自动合并 {#auto-merge}

在 `[upgrade_prs]` 下或单独的分组上设置 `automerge = true`，可为该组的拉取请求启用 GitHub 自动合并，所需检查通过后 GitHub 就会合并它。若仓库允许，mise 会优先选择压缩合并，其次是创建合并提交，最后是变基。

前提条件和保护措施：

- 在仓库设置中开启“Allow auto-merge”，并确保发布令牌有合并权限。
- 如果拉取请求已满足合并条件，GitHub 会拒绝启用自动合并，此时 mise 会直接合并。如果分支保护没有要求任何状态检查，就会立即合并。请将 CI 检查设为必需，让拉取请求等待检查通过。
- 通过 `breaking = "separate"` 拆分出来的破坏性更新永远不会启用自动合并。
- [修正提交](#let-a-ci-job-fix-a-pull-request)属于 mise 自身提交之外的提交，因此如果一次运行保留了这些提交，就会关闭自动合并，直至新更新替换它们。
- 移除 `automerge = true` 或设置 `automerge = false` 不会关闭已启用自动合并的拉取请求上的自动合并，因为可能有人手动启用了它。如果希望等待审查，请在拉取请求上关闭自动合并。

## 提交消息 {#commit-messages}

每个拉取请求包含一个提交，其提交消息的第一行也用作拉取请求标题。默认使用以 `chore(deps):` 开头的[约定式提交](https://www.conventionalcommits.org)主题：

```text
chore(deps): upgrade node to 26.15.0
chore(deps): update serde to 1.0.200
chore(deps): update cargo dependencies
```

在 `[upgrade_prs]` 下或单独的分组上设置 `commit_message` 即可更改它。这是一个 [Tera](/templates.html) 模板，含三个变量：`summary`（mise 所做的更改，以小写字母开头）、`group`（分组名称）和 `breaking`（在单独拆分的破坏性更新拉取请求中为 `true`）：

```toml [mise.toml]
[upgrade_prs]
commit_message = "build(deps): {{ summary }}"

[upgrade_prs.groups.cargo]
cargo = ["*"]
bump = true
breaking = "separate"
commit_message = "{% if breaking %}feat(deps)!{% else %}chore(deps){% endif %}: {{ summary }}"
```

如果完全不需要前缀，请使用 <code v-pre>commit_message = "{{ summary | capitalize }}"</code>。模板必须渲染为非空的单行文本。mise 会在运行任何分组前验证所有选中分组的模板。

## 让 CI 作业修复拉取请求 {#let-a-ci-job-fix-a-pull-request}

有些更新需要后续提交来完成更新本身无法执行的操作，例如重新生成代码、用另一种工具重新锁定文件，或在 CI 失败后由自动化作业写入修复。由于分支一旦包含并非由 mise 创建的提交，mise 就会停止改动它，作业直接向分支推送会冻结拉取请求。请改用以下任一方式将作业的提交标记为修正提交：

- 在提交消息末尾添加一行尾注，指定拉取请求的分支：

  ```text
  Relock generated files

  Mise-Upgrade-Fixup: mise/upgrade-cargo
  ```

- 或在 `[upgrade_prs]` 下列出作业的提交作者邮箱，类似于 Renovate 的 `gitIgnoredAuthors`：

  ```toml [mise.toml]
  [upgrade_prs]
  fixup_authors = ["123456+relock-bot[bot]@users.noreply.github.com"]
  ```

修正提交必须放在 mise 的提交之后，每个修正提交只能有一个父提交。合并提交或任何非修正提交仍会冻结分支。分支上有修正提交时：

- 如果本次更新与 mise 的提交相符（相同文件具有相同内容），分支及其修正提交都会保持原样。分组的 `verify` 任务仍会先运行，且必须通过。
- 如果需要发布的更新是新更新，或基分支改动了 mise 的提交或某个修正提交改动过的文件，mise 会从基分支重新构建分支，不保留修正提交。随后，作业会像 Renovate 变基后那样再次推送修复。
- 如果没有更新，即使基分支更改了上述文件，分支也会保持原样。只有在 mise 的提交和修正提交更改的每个文件都与基分支一致后，拉取请求才会作为过时请求关闭。
- [变基复选框](#rebase-a-pull-request)会像替换其他提交一样替换修正提交。
- 设置 `automerge = true` 时，修正提交会被视为 mise 自身提交之外的提交，因此相应的拉取请求会留待审查。保留修正提交的运行会关闭自动合并，用新更新替换它们的运行会再次开启自动合并。在某次运行检测到这些提交前，之前已启用的自动合并仍然有效，因此修正提交仍有可能在检查通过后自动合并。

将提交标为修正提交只表示允许 mise 替换它。mise 不会核对尾注、作者邮箱与推送者的身份是否一致，因为有权向该分支推送的人原本就能推送任何内容。`fixup_authors` 适用于 `[upgrade_prs]` 分组，尾注则适用于所有 `mise upgrade --pr` 和 `mise deps upgrade --pr` 分支。

## 对拉取请求执行变基 {#rebase-a-pull-request}

mise 会在 `mise upgrade --pr` 创建的每个拉取请求中发表评论，附带一个复选框：

```md
- [ ] Tick to have mise redo this pull request from the latest `main`, replacing any commits pushed to its branch
```

勾选复选框会编辑该评论，几秒内就会触发生成的工作流，即使拉取请求有合并冲突也一样。只有非机器人用户在拉取请求作者发布的评论中勾选复选框时，工作流才会运行（只有作者本人和有写入权限的人可以编辑该评论）。它只检出拉取请求的基分支，绝不检出拉取请求本身，然后运行 `mise upgrade --pr --pr-rebase <number>`。

拉取请求必须以仓库默认分支为目标。由于作业持有发布令牌，同时会从基分支的 `mise.toml` 安装工具，工作流会拒绝其他基分支。默认生成的工作流还会检查源分支名是否以 `mise/upgrade-`（或你配置的 `branch_prefix`）开头，因此 `mise/upgrade` 上的单个 PR 需要使用 `--task` 工作流（精确匹配 `mise/upgrade`），或在本地带上原选项重新运行。要在本地变基，请保留这些选项并加上 `--pr-rebase <number>`，例如 `mise upgrade --bump --pr --pr-rebase 123`。

在生成任何计划前，mise 会确认拉取请求仍处于开放状态、使用本仓库的分支、由 mise 创建、作者评论中的复选框已勾选，且检出目录位于基分支的最新提交。随后它只重新处理该拉取请求。使用 `[upgrade_prs]` 时，它会为所属分组生成计划，并且只发布对应的分支。其他人推送到该分支的提交会被替换，因此请在勾选之前将需要的提交保存到另一分支。如果已无可更新内容，现有提交保持原样。

发布后会取消勾选。若本次运行未发布任何内容，或在检查之后失败，也会取消勾选，方便再次勾选重试。如果运行中途被打断，复选框可能仍处于勾选状态。请先取消勾选再重新勾选。

复选框放在评论中，是因为拉取请求存在合并冲突时 GitHub 不运行 `pull_request` 工作流，并且默认会在公开仓库中阻止 `pull_request_target`，而 `issue_comment` 始终从默认分支运行。评论必须来自创建拉取请求的账户，因此如果之后更换工作流的发布令牌，请删除现有开放拉取请求的描述，关闭这些请求，让下次运行创建新请求（如有包含非 mise 提交的分支，也请先转移需要的提交，然后删除这些分支）。

## 单个拉取请求与单个提供程序运行 {#single-pull-request}

如果项目未设置 `[upgrade_prs.groups]`，且你传入了指定升级内容的选项（例如 `--bump`、`--deps`、`--vulnerable`、`--exclude`、`--pr-verify`、`--pr-branch` 或工具名称），`mise upgrade --pr` 会将所有更新放到 `mise/upgrade` 上的同一个拉取请求中，不使用内置分组：

```sh
mise upgrade --bump --pr
mise upgrade --bump --deps --pr --pr-verify test
mise upgrade --bump --pr --pr-branch mise/upgrade-node node
```

单个 PR 模式的关键选项：

- `--bump` 允许 `mise.toml` 中的请求超出配置的范围（仅适用于工具，不会提高 `--deps` 中软件包清单的版本要求）。不加 `--bump` 时，工具只在配置范围内更新，且只更新 `mise.lock`，除非你指定请求范围之外的版本（例如 `mise upgrade --pr node@22`）。
- `--deps` 还会刷新当前目录中已有的 Bundler、Cargo、Go（`go.mod` 和 `go.sum`）、npm/aube 及 uv 锁文件。Git 必须跟踪锁文件、清单（包括工作区成员和本地 Cargo、Node、uv 依赖的清单）、根目录中的 gemspec，以及项目的 Bundler、Cargo 和 uv 配置文件（包括 Cargo 配置引入的文件）。PR 模式不支持受跟踪输入之外的本地 Cargo 补丁、目录源和本地注册表。请取消设置 `UV_CONFIG_FILE`，以便 uv 读取项目配置。
- `--pr-branch`、`--pr-base` 和 `--pr-title` 分别设置源分支（默认为 `mise/upgrade`）、目标分支（默认为当前分支）和拉取请求标题。
- `--pr-verify <task>` 会在升级后通过 `mise run --force` 运行任务。如果任务失败、更改了已加载的配置文件或仓库中的任何锁文件，或在当前目录到仓库根目录之间创建了配置文件，就不会创建拉取请求。任务写入的其他文件不会被提交。
- `--vulnerable` 将拉取请求限定为存在已知漏洞的工具。

向 `mise generate github-action --upgrade-pr` 传入 `--task <task>` 会生成单个 PR 工作流，用于运行 `mise upgrade --bump --pr --pr-verify <task>`（加上 `--deps` 可同时刷新锁文件）。如果之后改用默认的分组工作流，原先 `mise/upgrade` 上的拉取请求会保持开放，但不会再更新。请先保存你需要的提交，再将它关闭。

要为单个依赖提供程序在独立分支（`mise/deps-<provider>`）上创建拉取请求，包括 `docker`、`github-actions` 或提高清单版本要求的更新，请使用 [`mise deps upgrade --pr`](/dev-tools/deps.html#pull-requests)：

```sh
mise deps upgrade github-actions --minimum-release-age 7d --pr
mise deps upgrade cargo --bump --package serde --pr
```

## 安全 {#security}

请仅在可信项目的专用检出目录中运行 `mise upgrade --pr`：

- 包管理器和 `verify` 任务会在运行器上执行项目及依赖的代码。
- 更新项目依赖或运行分组时，mise 会移除包管理器和验证任务环境中的 GitHub 令牌变量（使用 `--pr-verify` 且只更新工具的单个 PR 运行会保留环境中的令牌）。
- 更新项目依赖时，mise 会在发布期间禁用 Git 钩子。
- 在 GitHub Actions 中检出时请设置 `persist-credentials: false`，避免解析器和验证任务读取持久保存的检出凭据。生成的工作流会自动设置此项，唯一的例外是仅更新工具且未使用 `--deps` 或 `--token-secret` 的 `--task` 工作流。此时请自行添加，即使使用 GitHub App 令牌发布也一样。
- 如果解析器修改了拟提交内容以外的受跟踪文件，mise 会拒绝在该检出目录中执行验证。如果任务移动了 Git 的 `HEAD`，mise 会停止并保留检出目录供检查。

## 从 Renovate 迁移 {#coming-from-renovate}

要将仓库从 Renovate 迁移过来：

1. 使用 `mise generate github-action --upgrade-pr --token-secret UPGRADE_TOKEN --write` 生成工作流（或设置 [GitHub App 令牌](#github-app)），并在仓库设置中允许 GitHub Actions 创建拉取请求。
2. 根据下表，将 `renovate.json` 中自定义的分组、发布时间或自动合并规则转换为 `mise.toml` 中的 `[upgrade_prs]` 配置，然后使用 `mise upgrade --pr --dry-run` 预览 mise 将创建的拉取请求。
3. 合并工作流和 `mise.toml` 的更改，然后从 Actions 选项卡手动触发工作流，确认能创建拉取请求并启动 CI。
4. mise 工作流正常运行后，移除 `renovate.json` 并禁用或卸载 Renovate 应用。

| Renovate                                 | mise                                                                                                                                   |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 带 `groupName` 的 `packageRules` | `[upgrade_prs.groups]` 下的分组 |
| `matchPackageNames` | 提供程序键下的 glob 模式，例如 `cargo = ["serde*"]` 或 `tools = [...]` |
| `matchSourceUrls` | `source_urls`，用于匹配分组中 cargo 包的来源仓库的 glob 模式 |
| `matchManagers` | 提供程序键，包括 `cargo`、`npm`、`go`、`bundler`、`uv`、`github-actions`、`docker`、自定义提供程序或 `tools` |
| `minimumReleaseAge` | `minimum_release_age`，可对所有分组或单个分组设置。`age_exclude` 可豁免 crate、操作和镜像 |
| `rangeStrategy: "bump"`                  | `bump = true`                                                                                                                          |
| `rangeStrategy: "pin"` | `pin = true`（工具） |
| 主版本更新使用独立的拉取请求 | 对于软件包使用 `breaking = "separate"`，对于工具则另设一个 `bump = true` 的分组 |
| `ignoreDeps` | 工具使用 `exclude_tools`，操作和镜像使用 `exclude_packages` |
| `ignorePaths` | `exclude_paths`（Docker） |
| `lockFileMaintenance` | 不设置 `bump` 且接收某个提供程序全部软件包的分组，例如 `cargo = ["*"]` |
| `branchPrefix` | `[upgrade_prs]` 下的 `branch_prefix`（默认值为 `"mise/upgrade-"`） |
| `schedule` | 工作流的 `cron`，以及为需要更频繁运行的分组指定的 `--daily-group` |
| `commitMessagePrefix`、`semanticCommits` | `commit_message`，例如 <code v-pre>"chore(deps): {{ summary }}"</code>（默认值） |
| `postUpgradeTasks` | `verify`，在创建拉取请求前必须通过的任务，用于检查更新，不能添加文件 |
| `automerge` | `automerge = true`，可为全部或单个分组开启 GitHub 自动合并。单独拆分出的破坏性更新绝不会自动合并 |
| 变基复选框 | mise 在每个拉取请求的评论中添加的[变基复选框](#rebase-a-pull-request) |
| 关闭拉取请求以忽略它 | 关闭请求后，在其中某项有更新版本之前，[后续运行不会再次创建请求](#closed-pull-requests) |
| `gitIgnoredAuthors` | `fixup_authors`，或 `Mise-Upgrade-Fixup: <branch>` 尾注，参见[修正提交](#let-a-ci-job-fix-a-pull-request) |
| 自定义管理器（`regexManagers`） | [`[deps.<name>.upgrade]`](/dev-tools/deps.html#upgrade) 提供程序，与其他提供程序一样在分组中指定 |

## 从 Dependabot 迁移 {#coming-from-dependabot}

| Dependabot                      | mise                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------------------------- |
| `package-ecosystem` | 分组中的提供程序键，例如 `npm = ["*"]` |
| `directory` | `dir`，即分组运行的目录 |
| `schedule.interval` | 工作流的 `cron` |
| `groups` | `[upgrade_prs.groups]` 下的分组 |
| `ignore` | `exclude_tools`，操作和镜像则使用 `exclude_packages` |
| `cooldown`                      | `minimum_release_age`                                                                        |
| `versioning-strategy: increase` | `bump = true`                                                                                |
| `commit-message.prefix` | `commit_message`，例如 <code v-pre>"chore(deps): {{ summary }}"</code> |
| 关闭拉取请求 | 关闭请求后，在新版本发布之前，[后续运行不会再次创建请求](#closed-pull-requests) |
| 提交中的 `[dependabot skip]` | `Mise-Upgrade-Fixup: <branch>` 尾注 |

## 功能限制 {#what-it-does-not-do}

- 只会在 GitHub（`github.com` 或 GitHub Enterprise Server）上创建拉取请求。
- 没有依赖仪表盘，可通过 `mise upgrade --pr --dry-run --json` 列出每个分组将创建的拉取请求。
