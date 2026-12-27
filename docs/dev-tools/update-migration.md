---
description: "将 Renovate 或 Dependabot 规则映射到 mise，在切换调度器前比较计划中的分组。"
---

# 从 Renovate 或 Dependabot 迁移 {#migrate-from-renovate-or-dependabot}

从一个你熟悉的更新入手。比较本地预览期间，保持现有调度器运行。允许 mise 发布前，先禁用重叠的规则。

更新拉取请求属于实验性功能，需要通过 GitHub 发布。[生成的工作流](/dev-tools/upgrade-prs.html#generated-workflow)在 GitHub.com 上运行。GitHub Enterprise Server 需要自备工作流。

## 决定哪些更新交给 mise {#decide-what-to-hand-over}

| 现有工作流依赖的能力 | 切换前要检查的内容 |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 固定的运行时版本、包清单和锁文件 | 对比[支持的分组](/dev-tools/upgrade-prs.html#decide-what-to-update)与当前机器人更新的文件和目录。 |
| 共享预设或自定义提取规则 | 手动转换最终生效的策略。[自定义提供程序](/dev-tools/deps.html#upgrade)需要自行实现。 |
| 仪表板或 GitHub 之外的拉取请求 | 保留提供这些功能的服务。JSON 预览在本地报告分组。 |
| 安全警报 | 保留你依赖的警报。工作流运行时，对 Cargo 和 npm 的修复应用[最低发布时长例外](/dev-tools/update-groups.html#security-fixes)。 |
| 自动合并 | 从人工审查开始。启用前请核对[必需检查和合并行为](/dev-tools/update-automation.html#auto-merge)。 |

## 试用一个分组而不发布 {#pilot}

假设 Renovate 策略在 `runtime` 下对 Node 更新分组，等待七天，并交由人工审查主版本升级。项目在 `[tools]` 下配置了 `node = "24"`，提交了 `mise.lock`，且没有 `[skills]`。在受信任的专用检出副本中，将以下配置合入 `mise.toml`。如果已有 `[settings]` 表，请复用。

```toml
[settings]
experimental = true

[upgrade_prs.groups.runtime]
tools = ["node"]
minimum_release_age = "7d"
bump = false
automerge = false
```

**自定义分组会替换所有内置分组。**本项目的试点将 Node 请求保持为 `24`，可更新该系列中的锁定版本。npm 软件包、Action、镜像及其他更新仍由现有机器人维护，直到你明确迁移这些更新。

```sh
mise upgrade --pr --dry-run --group runtime
```

```text
mise/upgrade-runtime (group runtime, in .)
  tool node
```

此操作可以确认分支、分组、目录和工具，实际是否存在符合条件的新版本取决于当前发布情况。

**检查 `tool node` 下方是否有 `skills` 行。**如果项目声明了[代理技能](/dev-tools/skills.html#declared-skills)，第一个选择该工具的分组也负责更新技能。此处该分组为 `runtime`。即使设置 `bump = false`，它的拉取请求也可更新远程技能。如果只想试用 Node 更新，请选一个没有声明技能的项目。

运行 `mise upgrade --pr --dry-run --json`，不加筛选条件，查看调度运行使用的**所有**分组。如果分组少于预期，请检查工作目录、提供程序名称及[匹配规则](/dev-tools/update-groups.html#how-groups-match-tools-and-packages)。

## 逐项迁移更新 {#switch-one-update-at-a-time}

1. 列出最近几次 Renovate 或 Dependabot 拉取请求更改的文件。为每个文件指定一个更新工具，并将共享锁文件纳入清单。
2. 从旧调度器中排除试点更新。按[首次运行说明](/dev-tools/upgrade-prs.html#schedule-the-first-run-on-github-com)审查工作流和发布身份，再启用工作流。
3. 手动运行工作流。第一次出现符合条件的更新时，检查 `mise/upgrade-runtime` 是否只改动约定的文件、保持在 Node 24 并启动所需 CI 任务。[阅读锁文件差异](/dev-tools/review-lock.html)。
4. 只有在预览符合计划后才迁移下一分组。所有更新都已有负责方后，停用旧配置。

如需回滚，请禁用 mise 工作流，检查待处理的分支，并恢复原调度器规则。在确认调度运行成功前，保留这些规则的副本。

## 从 Renovate 迁移 {#coming-from-renovate}

通过下表逐条转换规则。mise 从 `mise.toml` 读取策略，不会导入 `renovate.json`。

| Renovate                                 | mise                                                                                                                                          |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 带 `groupName` 的 `packageRules` | `[upgrade_prs.groups]` 下的分组 |
| `matchPackageNames` | 提供程序键下的 glob 模式，例如 `cargo = ["serde*"]` 或 `tools = [...]` |
| `matchSourceUrls` | `source_urls`，用于匹配分组中 cargo 包的来源仓库的 glob 模式 |
| `matchManagers` | 提供程序键，包括 `cargo`、`npm`、`go`、`bundler`、`uv`、`github-actions`、`docker`、自定义提供程序或 `tools` |
| `minimumReleaseAge` | `minimum_release_age`，可对所有分组或单个分组设置。`age_exclude` 可豁免 crate、操作和镜像 |
| `vulnerabilityAlerts` | Cargo 和 npm 默认开启：按工作流调度处理，[有修复的版本可跳过最低发布时长](/dev-tools/update-groups.html#security-fixes) |
| `rangeStrategy: "bump"`                  | `bump = true`                                                                                                                                 |
| `rangeStrategy: "pin"` | `pin = true`（工具） |
| 主版本更新使用独立的拉取请求 | 对于软件包使用 `breaking = "separate"`，对于工具则另设一个 `bump = true` 的分组 |
| `ignoreDeps` | 工具使用 `exclude_tools`，操作和镜像使用 `exclude_packages` |
| `ignorePaths`                            | `exclude_paths` (Docker)                                                                                                                      |
| `lockFileMaintenance` | 不设置 `bump` 且接收某个提供程序全部软件包的分组，例如 `cargo = ["*"]` |
| `branchPrefix` | `[upgrade_prs]` 下的 `branch_prefix`（默认值为 `"mise/upgrade-"`） |
| `schedule` | 工作流的 `cron`，以及为需要更频繁运行的分组指定的 `--daily-group` |
| `commitMessagePrefix`、`semanticCommits` | `commit_message`，例如 <code v-pre>"chore(deps): {{ summary }}"</code>（默认值） |
| `postUpgradeTasks` | `verify`，在创建拉取请求前必须通过的任务，用于检查更新，不能添加文件 |
| `automerge` | `automerge = true`，可为全部或单个分组开启 GitHub 自动合并。单独拆分出的破坏性更新绝不会自动合并 |
| 变基复选框 | mise 在每个拉取请求的评论中添加的[变基复选框](/dev-tools/update-automation.html#rebase-a-pull-request) |
| 关闭拉取请求以忽略它 | 关闭请求后，在其中某项有更新版本之前，[后续运行不会再次创建请求](/dev-tools/upgrade-prs.html#closed-pull-requests) |
| `gitIgnoredAuthors` | `fixup_authors`，或 `Mise-Upgrade-Fixup: <branch>` 尾注，参见[修正提交](/dev-tools/update-automation.html#let-a-ci-job-fix-a-pull-request) |
| 自定义管理器（`regexManagers`） | [`[deps.<name>.upgrade]`](/dev-tools/deps.html#upgrade) 提供程序，与其他提供程序一样在分组中指定 |

## 从 Dependabot 迁移 {#coming-from-dependabot}

先从一组 `package-ecosystem` 和 `directory` 配置开始。将该条目的调度与生成的工作流对照，随后[预览对应分组](#pilot)，再从 `dependabot.yml` 移除该条目。

| Dependabot                      | mise                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `package-ecosystem` | 分组中的提供程序键，例如 `npm = ["*"]` |
| `directory` | `dir`，即分组运行的目录 |
| `schedule.interval` | 工作流的 `cron` |
| `groups` | `[upgrade_prs.groups]` 下的分组 |
| `ignore` | `exclude_tools`，操作和镜像则使用 `exclude_packages` |
| `cooldown`                      | `minimum_release_age`                                                                                                   |
| `versioning-strategy: increase` | `bump = true`                                                                                                           |
| `commit-message.prefix` | `commit_message`，例如 <code v-pre>"chore(deps): {{ summary }}"</code> |
| 关闭拉取请求 | 关闭请求后，在新版本发布之前，[后续运行不会再次创建请求](/dev-tools/upgrade-prs.html#closed-pull-requests) |
| 提交中的 `[dependabot skip]` | `Mise-Upgrade-Fixup: <branch>` 尾注 |

返回[自动更新](/dev-tools/upgrade-prs.html)。
