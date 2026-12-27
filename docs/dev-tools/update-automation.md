---
description: "选择可自动合并的更新，添加修复提交并重试单项更新。"
---

# 自动化审查与修复 {#automate-review-and-fixes}

选择可自动合并的更新，添加修复提交并重试单项更新。

更新拉取请求是实验性功能，通过 `[settings]` 中的 `experimental = true` 启用。更改工作流前，请先试一次[首次更新](/dev-tools/upgrade-prs.html#quick-start)。

## 自动合并 {#auto-merge}

在 `[upgrade_prs]` 下或单独的分组上设置 `automerge = true`，可为该组的拉取请求启用 GitHub 自动合并，所需检查通过后 GitHub 就会合并它。若仓库允许，mise 会优先选择压缩合并，其次是创建合并提交，最后是变基。

前提条件和保护措施：

- 在仓库设置中开启“Allow auto-merge”，并确保发布令牌有合并权限。
- 如果拉取请求已满足合并条件，GitHub 会拒绝启用自动合并，此时 mise 会直接合并。如果分支保护没有要求任何状态检查，就会立即合并。请将 CI 检查设为必需，让拉取请求等待检查通过。
- 通过 `breaking = "separate"` 拆分出来的破坏性更新永远不会启用自动合并。
- [修正提交](/dev-tools/update-automation.html#let-a-ci-job-fix-a-pull-request)属于 mise 自身提交之外的提交，因此如果一次运行保留了这些提交，就会关闭自动合并，直至新更新替换它们。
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
- [变基复选框](/dev-tools/update-automation.html#rebase-a-pull-request)会像替换其他提交一样替换修正提交。
- 设置 `automerge = true` 时，修正提交会被视为 mise 自身提交之外的提交，因此相应的拉取请求会留待审查。保留修正提交的运行会关闭自动合并，用新更新替换它们的运行会再次开启自动合并。在某次运行检测到这些提交前，之前已启用的自动合并仍然有效，因此修正提交仍有可能在检查通过后自动合并。

将提交标为修正提交只表示允许 mise 替换它。mise 不会核对尾注、作者邮箱与推送者的身份是否一致，因为有权向该分支推送的人原本就能推送任何内容。`fixup_authors` 适用于 `[upgrade_prs]` 分组，尾注则适用于所有 `mise upgrade --pr` 和 `mise deps upgrade --pr` 分支。

## 对拉取请求执行变基 {#rebase-a-pull-request}

mise 会在 `mise upgrade --pr` 创建的每个拉取请求中发表评论，附带一个复选框：

```md
- [ ] Tick to have mise redo this pull request from the latest `main`, replacing any commits pushed to its branch
```

勾选复选框会编辑评论，并在几秒内触发生成的工作流，即使拉取请求有合并冲突也是如此。只有非机器人用户在拉取请求作者发布的评论中勾选复选框时，才会启动工作流（只有该作者和有写入权限的人员可以编辑这条评论）。Action 会检出拉取请求的基准分支，避免检出拉取请求自身的分支，然后运行 `mise upgrade --pr --pr-rebase <number>`。

拉取请求必须以仓库默认分支为目标。由于任务会持有发布令牌，并根据基准分支的 `mise.toml` 安装工具，因此 Action 会拒绝其他基准分支，也会拒绝名称不以 `mise/upgrade`（或所配置的 `branch_prefix`）开头的源分支。如需在本地变基，保留创建拉取请求时使用的标志，再添加 `--pr-rebase <number>`，例如 `mise upgrade --bump --pr --pr-rebase 123`。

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

向 `mise generate github-action --upgrade-pr` 传入 `--task <task>` 会生成只创建一个拉取请求的工作流，并运行 `mise upgrade --bump --pr --pr-verify <task>`（添加 `--deps` 可同时刷新锁文件）。任务名不得包含空白字符；这种任务需要别名。如果之后将单个拉取请求的工作流改为默认分组工作流，`mise/upgrade` 上的拉取请求会保持打开，且不再更新。请保留需要的提交，再关闭它。

要为单个依赖提供程序在独立分支（`mise/deps-<provider>`）上创建拉取请求，包括 `docker`、`github-actions` 或提高清单版本要求的更新，请使用 [`mise deps upgrade --pr`](/dev-tools/deps.html#pull-requests)：

```sh
mise deps upgrade github-actions --minimum-release-age 7d --pr
mise deps upgrade cargo --bump --package serde --pr
```

返回[自动更新](/dev-tools/upgrade-prs.html)。
