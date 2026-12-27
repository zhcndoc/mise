---
description: "让 mise 自行创建拉取请求，替代 Renovate 或 Dependabot，使工具、锁文件和项目依赖保持最新。"
---

# Automated update pull requests <Badge type="warning" text="experimental" />

让 mise 为本地更新的工具和依赖在 GitHub 上发起拉取请求。将策略保存在 `mise.toml` 中，在本机检查计划中的分支，再由 CI 定期运行更新。

- **第一次试用？**[预览内置分组](#quick-start)，并查看[拉取请求示例](#example-pull-request)。
- **要替换 Renovate 或 Dependabot？**[先试一个分组](/dev-tools/update-migration.html)。比较结果时保留现有覆盖范围。
- **已在运行更新？**[调整分组和最低发布时长](/dev-tools/update-groups.html)，或[自动化审查与修复](/dev-tools/update-automation.html)。

发布功能只支持 GitHub。可以在 GitHub.com 上生成下面的工作流。对于 GitHub Enterprise Server，请[在自己的工作流中运行命令](#local-runs-github-enterprise-server-and-read-only-tokens)。

::: warning 实验性功能
更新拉取请求是实验性功能。请在 `[settings]` 下设置 `experimental = true` 或使用 `MISE_EXPERIMENTAL=1` 启用。配置和生成的工作流可能随版本变化。
:::

## 快速开始 {#quick-start}

先检查 `mise --version`。不定义 `[upgrade_prs]` 也能预览内置分组，需要 mise 2026.12.18 或更高版本。如果旧版本要求该表，请[更新 mise](/installing-mise.html#updating)，或[试用显式分组](/dev-tools/update-migration.html#pilot)。

使用受信任项目的[专用检出副本](#security)。从仓库根目录预览分组，再为工作流授予发布权限。在 POSIX Shell 中，仅为此次命令启用该实验性功能。

```sh
MISE_EXPERIMENTAL=1 mise upgrade --pr --dry-run
```

查看每个分组对应的分支和工具或软件包。添加 `--json` 可在脚本中比较计划。预览会显示 mise 将检查哪些内容。没有符合条件的改动时，该分组不会发起拉取请求。

### 决定更新哪些内容 {#decide-what-to-update}

使用内置分组时，更新**可以更改你的版本请求**，也可能跨主版本。要保留 `node = "24"` 这样的请求，请[从受限分组开始](/dev-tools/update-migration.html#pilot)。其他情况下，如果存在所需输入，mise 会考虑以下分组。

| 拉取请求 | 更新内容 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `mise/upgrade-tools` | 将 `mise.toml` 中的所有工具升级到最新版本，并更新项目的 [`[skills]`](/agents.html)，即使没有工具也会更新技能 |
| `mise/upgrade-cargo`、`-npm` | 如果项目目录中同时存在清单和锁文件，则更新依赖，包括新的主版本 |
| `mise/upgrade-go` | 在各自主版本范围内更新 `go.mod` 和 `go.sum` 中的依赖 |
| `mise/upgrade-bundler`、`-uv` | 在清单允许的版本范围内更新锁文件 |
| `mise/upgrade-<name>` | 项目中的每个 [`[deps.<name>.upgrade]`](/dev-tools/deps.html#upgrade) 提供程序 |
| `mise/upgrade-github-actions` | 使用[自备令牌](#tokens-and-permissions)发布时，更新工作流中的 Action |
| `mise/upgrade-docker` | 按摘要或数字标签更新 Dockerfile 和工作流中的镜像 |

使用这些内置分组时：

- 每个包含破坏性变更的软件包更新（如新主版本）都会单独创建拉取请求，以便其余更新独立合并。
- 版本必须已发布至少 7 天，或达到 [`minimum_release_age`](/configuration/settings.html#minimum_release_age) 指定的时长。`go get` 和使用 `run` 命令的自定义提供程序不使用 mise 的发布时间筛选（`go get` 选用最新发行版，自定义 `run` 命令自行选择版本）。1.97 之前的 Cargo 也无法延后采用新版本，它会发出警告并采用最新版本。如果你显式设置了 `minimum_release_age`，则会报错。
- 如果操作或 Docker 镜像指定了标签，就会更新到新标签。如果指定了提交或摘要，就会更新到新提交或新摘要。原本未固定的引用不会被固定。

### 在 GitHub.com 上安排首次运行 {#schedule-the-first-run-on-github-com}

决定使用哪个身份发布拉取请求。内置的 `GITHUB_TOKEN` 无法更新工作流文件，也不能触发常规拉取请求检查。要让 CI 测试更新，请[配置 GitHub App](#github-app) 或将[细粒度令牌](#fine-grained-personal-access-token)存为仓库 Secret。如果将 Secret 命名为 `UPGRADE_TOKEN`，请运行以下命令。

```sh
MISE_EXPERIMENTAL=1 mise generate github-action --upgrade-pr --token-secret UPGRADE_TOKEN --write
```

这会写入 `.github/workflows/mise-upgrade.yml`。请在提交前检查该文件和[权限](#tokens-and-permissions)。如果只需使用工作流自身的令牌，省略 `--token-secret UPGRADE_TOKEN`，并在仓库设置中允许 GitHub Actions 创建拉取请求。

工作流进入默认分支后，在 Actions 中手动运行一次。之后它也会在每周一运行。将分支名和变更文件与预览对照。确认预期的 CI 任务实际已启动，并在合并前[审查锁文件差异](/dev-tools/review-lock.html)。

### 拉取请求示例 {#example-pull-request}

在 `mise/upgrade-tools` 上更新工具时，会创建标题为 `chore(deps): upgrade 2 tools (node, ruff)` 的拉取请求，描述类似如下：

```md
| Tool | From    | To      | Release notes                                                   |
| ---- | ------- | ------- | --------------------------------------------------------------- |
| node | 24.10.0 | 24.11.0 | [24.11.0](https://github.com/nodejs/node/releases/tag/v24.11.0) |
| ruff | 0.14.0  | 0.14.2  | [0.14.2](https://github.com/astral-sh/ruff/releases/tag/0.14.2) |

### Files

- `mise.lock`

Opened by `mise upgrade --pr`. A later run replaces this branch and description.
```

如果升级修复了已知漏洞或更改了软件包锁文件，mise 会添加相应章节，列出已修复的安全公告和已变更的包版本，并在拉取请求中发表评论，附上[变基复选框](/dev-tools/update-automation.html#rebase-a-pull-request)。

### 生成的工作流 {#generated-workflow}

以下是未提供发布 Secret 的默认工作流。[快速入门](#quick-start)会添加令牌，以便 CI 在拉取请求上运行。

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
      # Checks out the repository, installs mise and runs `mise upgrade --pr`.
      # Later releases of the action come with v5, without generating this again.
      - uses: jdx/mise-action/upgrade@v5
```

[`jdx/mise-action/upgrade`](https://github.com/jdx/mise-action#readme)负责更新，因此它的修复无需重新生成工作流即可生效。该 Action 无法在 GitHub Enterprise Server 上运行。在那里，请在自己的工作流中运行 `mise upgrade --pr`。

通过 `--daily-group`（可重复传入或用逗号分隔）让选定分组在一周的其他日期也运行，通过 `--name` 选择其他工作流文件名。带逗号的通配模式（如 `cargo-{a,b}`）不能在这里使用，请改为逐个指定分组。

```sh
mise generate github-action --upgrade-pr --daily-group 'aube,cargo-jdx' --token-secret UPGRADE_TOKEN --write
```

### 首次运行结果与预期不同时 {#if-the-first-run-surprises-you}

- **未创建拉取请求。**比较未筛选的 JSON 预览和工作流日志。如果缺少分组，请检查[分组配置](/dev-tools/update-groups.html)。预先计划的分组可能没有符合条件的改动，也可能同一版本已有[关闭的拉取请求](#closed-pull-requests)。
- **拉取请求没有触发检查。**查看[用于发布的令牌](#tokens-and-permissions)。启用自动合并前，确认下次更新会启动预期的 CI 任务。
- **拉取请求更改了版本范围。**检查[分组设置](/dev-tools/update-groups.html#group-keys)中的 `bump` 和 `pin`。内置分组可以超出当前范围。下次调度运行前，请预览受限分组。

## 为什么使用 mise {#why-mise}

本地用于解析依赖的工具也可以更新锁文件中各平台的下载 URL、校验和和来源证明。在 `mise.toml` 中将更新策略与工具配置放在一起。工作流使用你在自己仓库中提供的凭据运行。

## 将更新拆分为多个分组 {#split-updates-into-groups}

如果要按不同的时间表审查更新，或者隔离某个提供程序，请[定义分组和最低发布时长规则](/dev-tools/update-groups.html)。自定义分组会替换内置分组，更改后请重新预览计划。

审查一项更新后，可以[配置自动化](/dev-tools/update-automation.html)来设置提交信息、处理后续修复或合并符合条件的更新。

## 令牌和权限 {#tokens-and-permissions}

GitHub 不会为使用内置 `GITHUB_TOKEN` 创建的推送或拉取请求启动工作流，也不允许通过 `GITHUB_TOKEN` 推送对 `.github/workflows/` 的改动。要为更新拉取请求运行 CI 或更新 GitHub Actions 工作流，请使用细粒度个人访问令牌或 GitHub App 发布。使用工作流自身的令牌时，内置分组会跳过 GitHub Actions 和工作流中的镜像并发出警告；更新这些内容的自定义分组会失败。

请为发布令牌（作为 `GITHUB_TOKEN` 传给 mise 的令牌）授予以下权限：

- `contents: write`，用于推送更新分支
- `pull-requests: write`，用于创建、更新、评论和关闭拉取请求
- `workflows: write`，当任一分组更新 `.github/workflows/` 下的文件时需要
- `packages: read`，当 Docker 分组检查 `ghcr.io` 镜像的发布时间时需要（mise 使用运行时收到的令牌读取包的创建日期。只有在 mise 使用工作流自身的 `GITHUB_TOKEN` 时，将 `packages: read` 添加到工作流作业的 `permissions` 才会生效）

### 细粒度个人访问令牌 {#fine-grained-personal-access-token}

1. 创建仓库的[细粒度令牌](https://github.com/settings/personal-access-tokens/new?name=mise-upgrade&contents=write&pull_requests=write&workflows=write)，对 Contents、Pull requests 和 Workflows 授予读写权限。
2. 将令牌保存为仓库 Secret：`gh secret set UPGRADE_TOKEN`。
3. 使用该 Secret 的名称生成工作流：

   ```sh
   mise generate github-action --upgrade-pr --token-secret UPGRADE_TOKEN --write
   ```

随后工作流会使用这个 Secret 发布，其自身的令牌仅能读取。

### GitHub App

GitHub App 安装令牌在一小时后过期，无法作为静态 Secret 保存。Action 会在每次运行时创建令牌。在生成的工作流中，将任务的 `permissions` 改为 `read` 并为 Action 提供应用的信息：

```yaml
- uses: jdx/mise-action/upgrade@v5
  with:
    app_client_id: ${{ vars.UPGRADE_APP_CLIENT_ID }}
    app_private_key: ${{ secrets.UPGRADE_APP_PRIVATE_KEY }}
    # Only if a group updates .github/workflows/. The app needs the permission.
    update_workflows: true
```

保留生成器写入的其他输入，例如 `daily_groups`。

### 本地运行、GitHub Enterprise Server 和只读令牌 {#local-runs-github-enterprise-server-and-read-only-tokens}

在本地运行 `mise upgrade --pr` 时，GitHub API 调用会使用 mise 按[常规方式](/dev-tools/github-tokens.html)找到的令牌，例如 `GITHUB_TOKEN`。Git 使用自己的凭据推送，在 `github.com` 上可以回退到该令牌。远程仓库 `origin` 标识目标仓库，`origin` 上的每个推送 URL 都必须指向同一个仓库。除 `github.com` 以外的主机都被视为 GitHub Enterprise Server，需要独立的 Git 凭据。

更新项目依赖或者运行 `[upgrade_prs]` 分组或内置分组时，mise 会从包管理器和验证任务的环境中移除 GitHub 令牌变量（只更新工具、使用 `--pr-verify` 的单个 PR 运行会保留环境中的令牌）。如果子工具在规划或更新时仍需以只读方式访问 GitHub，就需要单独的只读凭据：

- arbitre 和 `gh-actions-lock` 会向 GitHub 查询 Action 版本信息，已通过 `gh` 登录时会使用该登录状态。在自行编写的工作流中，请在运行 `mise upgrade --pr` 前，用工作流的只读 <code v-pre>${{ github.token }}</code> 登录 `gh`。通过 GitHub App 或自带令牌发布时，`jdx/mise-action/upgrade` 会为你完成这一步。
- 对于私有包注册表，请提供单独的只读凭据，不要使用会被移除的 GitHub 令牌变量。

## 拉取请求的生命周期 {#pull-request-lifecycle}

每个分组都从原始检出状态开始运行，完成后恢复工作树，并保留被替换的已安装工具版本。工作树中受跟踪的文件不得有未提交的更改，也不能有未跟踪的配置文件或锁文件。

### 描述和链接 {#descriptions-and-links}

每个拉取请求的描述都会列出更改的文件，如果 mise 知道新旧版本，也会列出它们：

- 工具更新会以表格列出新旧版本，并在后端提供时附上发行说明链接，还会列出 [`mise audit`](/cli/audit.html) 针对旧版本报告、但在新版本中已消失的安全公告。
- 锁文件中的软件包会列出 [OSV.dev](https://osv.dev) 中仅影响旧版本的安全公告。
- 锁文件更新（`Cargo.lock`、`uv.lock`、`Gemfile.lock`、`go.mod` 和 JavaScript 锁文件）包含一张表，列出版本有变化的包，因此即使只更新了锁文件，也能看到具体变化。
- GitHub Actions 和 Docker 镜像会显示版本或标签（附摘要的前几个字符），不直接显示提交 SHA。多个文件中的同一项更新会合并为一行。
- 新版本会附上链接，操作链接到 GitHub 发行版页面，包链接到 crates.io、npm、PyPI、RubyGems 或 pkg.go.dev 的包页面，工具则在后端提供时链接到发行说明。来自其他注册表或 Git 源的包没有链接。

### 更新和关闭过时的拉取请求 {#updating-and-closing-stale-pull-requests}

- 如果后续运行发现相同分支已有面向同一基分支的开放拉取请求，就会强制推送分支并替换标题和描述，避免重复创建。如果请求由其他人从该分支发起，mise 会保留对方的标题和描述。
- 如果本次运行没有产生更改，且 mise 提交改动过的每个文件都已与基分支一致，mise 就会关闭自己创建的拉取请求并评论说明原因。如果本次运行范围更窄（例如只指定一个工具），或拉取请求中包含基分支尚无的提交，则会保持开放。如果分支上还有[修正提交](/dev-tools/update-automation.html#let-a-ci-job-fix-a-pull-request)，这些提交改动过的文件也必须与基分支一致，拉取请求才会关闭。

### 已关闭的拉取请求将保持关闭 {#closed-pull-requests}

关闭不需要的拉取请求后，后续运行不会再为相同目标版本创建新请求。直到分组中某一项出现更新版本，才会创建下一个拉取请求，其中包含该次运行的全部更新。如果之后决定接受先前的更新，可以重新打开已关闭的拉取请求。

mise 会将更新记录在拉取请求描述中的隐藏 HTML 注释里，因此如果已关闭请求的描述被删除，就不会阻止后续运行。请求中如果含有既非 mise 创建也非[修正提交](/dev-tools/update-automation.html#let-a-ci-job-fix-a-pull-request)的提交，或包含超过 4,000 项更新（描述中没有足够空间记录），也不会阻止后续运行。

### 保护你的提交 {#protecting-your-commits}

mise 通过提交消息末尾的 `Mise-Upgrade-Branch` 和 `Mise-Upgrade-Tree` 标记自己的提交。如果分支顶端不再是该提交，例如你推送了修复或修订提交时更改了文件，mise 会发出警告，保持分支和拉取请求不变。仅修改提交消息的修订会保留 mise 的文件树，因此下次运行会替换它。

关闭拉取请求不会解除分支冻结。请先在其他位置保存需要的提交，然后删除分支（或勾选[变基复选框](/dev-tools/update-automation.html#rebase-a-pull-request)），让 mise 恢复更新。推送时会对 mise 检查过的分支顶端使用租约保护，因此也不会覆盖运行期间推送的提交。

## 安全 {#security}

请仅在可信项目的专用检出目录中运行 `mise upgrade --pr`：

- 包管理器和 `verify` 任务会在运行器上执行项目及依赖的代码。
- 更新项目依赖或运行分组时，mise 会移除包管理器和验证任务环境中的 GitHub 令牌变量（使用 `--pr-verify` 且只更新工具的单个 PR 运行会保留环境中的令牌）。
- 更新项目依赖时，mise 会在发布期间禁用 Git 钩子。
- 在 GitHub Actions 中用 `persist-credentials: false` 检出仓库，防止解析程序和验证任务读取持久化的检出凭据。生成的工作流中，Action 已设置这一项；自定义工作流请自行设置。
- 如果解析器修改了拟提交内容以外的受跟踪文件，mise 会拒绝在该检出目录中执行验证。如果任务移动了 Git 的 `HEAD`，mise 会停止并保留检出目录供检查。

## 功能限制 {#what-it-does-not-do}

- 只会在 GitHub（`github.com` 或 GitHub Enterprise Server）上创建拉取请求。
- 没有依赖仪表盘，可通过 `mise upgrade --pr --dry-run --json` 列出每个分组将创建的拉取请求。
