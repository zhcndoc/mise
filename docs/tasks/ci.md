---
description: "找出受改动影响的任务，并将一次运行分配给多个并行的 CI 任务。"
---

# 选择并拆分 CI 任务 {#select-and-split-ci-work}

从检查整个项目的命令开始，例如 [Web 应用与 API 检查](/tasks/web-api.html#ci)。检查通过后，可以只处理改动过的文件，或将工作分配给多个执行器。依赖较小的任务集前，请将选中的任务与完整运行进行对照。

## 运行受变更影响的任务 {#affected-tasks}

`mise run --affected` 只会运行匹配的任务，且任务的 `sources` 中至少包含一个 Git 变更文件：

```mise-toml [mise.toml]
[tasks."test:unit"]
sources = ["src/**"]
run = "cargo test"

[tasks."test:docs"]
sources = ["docs/**"]
run = "vale docs"
```

```sh
# After a commit that touches src/lib.rs, runs test:unit but not test:docs
mise run --affected 'test:*'

# Show why each task was or was not selected, without running anything
mise run --affected --affected-explain --dry-run 'test:*'
```

如果变更的是定义任务的配置文件或其 `file` 指定的脚本，该任务也会受到影响。没有 `sources` 的任务可能读取任何文件，因此只要有变更，mise 就会运行它。没有变更时，`--affected` 不会运行任何任务。选中任务的依赖仍会运行，各任务也仍会进行常规的[是否为最新检查](/tasks/running-tasks.html#skip-tasks-that-are-up-to-date)。若要强制运行它们，请传入 `--force`。

mise 计算变更的方式与在单体仓库中相同：统计 `--affected-base`（默认 `HEAD~1`）和 `--affected-head`（默认 `HEAD`）之间的提交，如果选定的 head 是当前检出，还会计入未提交和未跟踪的文件。`--affected-committed`、`--affected-uncommitted` 和 `--affected-untracked` 可缩小范围，`--affected-json` 会列出选中的任务、选中原因（`changed-source`、`task-config`、`task-file`、`no-sources`，或针对使用 <span v-pre>`{{ usage.* }}`</span> 的源的 `argument-sources`），以及各任务同时运行的 `dependencies`。关于 mise 如何在 CI 中选取修订版，参见[运行受影响的任务](/tasks/workspace-graph.html#affected-tasks)。

在单体仓库根目录（`monorepo_root = true`）下，`--affected` 会改为选择[项目](/tasks/workspace-graph.html#affected-tasks)，并在每个受影响项目中运行匹配的任务。

### `sources` 中的符号链接与子模块 {#affected-symlinks-and-submodules}

mise 会跟随任务目录和任务 `sources` 各上级目录中的符号链接，因为 Git 按文件各自的路径报告变更。若来源用字面路径指定符号链接，也会匹配它的目标。通过通配模式匹配链接时，只会匹配链接的名称。要捕获目标的编辑，请列出目标或写出链接的字面路径。

变更过的子模块会将其发生变化的文件计入子模块路径之下，`sources` 像匹配其他目录一样匹配它们。mise 只能检查已初始化的子模块。未检出时，Git 只报告子模块路径，因此请将路径本身（例如 `sub`）加入 `sources`。mise 会比较父仓库在合并基线和头部为子模块记录的提交。只有子模块检出到头部记录的提交时，才会将其工作区纳入。即使记录的提交没有变更，该子模块中的未跟踪文件也会计入。

在子模块中运行 `--affected` 时，会比较该子模块自己的历史。嵌套在项目中的独立检出目录（例如被忽略的克隆）也会计算自己的变更。

## 将任务拆分到多个 CI 作业 {#sharding}

<Badge type="warning" text="experimental" />

如果测试套件在单个 CI 作业中运行太慢，可以将它分配到多个作业。在任务的 [`shard`](/tasks/task-configuration.html#shard) 中列出要拆分的文件，并通过 `--shard K/N` 为每个作业指定分片：

```mise-toml [mise.toml]
[settings]
experimental = true

[tasks.test]
shard = ["tests/**/*_test.py"]
run = "pytest $MISE_SHARD_FILES"
```

```yaml
# .github/workflows/test.yml
jobs:
  test:
    strategy:
      matrix:
        shard: [1, 2, 3, 4]
    steps:
      - uses: actions/checkout@v4
      - uses: jdx/mise-action@v3
      - run: mise run --shard ${{ matrix.shard }}/4 test
```

```console
$ mise run --shard 2/4 test
[test] shard 2/4: 12 of 47 files
[test] $ pytest $MISE_SHARD_FILES
```

任务通过 `MISE_SHARD_FILES` 接收自己的文件列表，每行一条相对于任务目录的路径，并通过 `MISE_SHARD` 接收分片编号（`2/4`）。mise 不会查看文件内容或自行执行测试，由任务决定如何处理列表。所有分片合在一起，每个文件恰好出现一次。不加引号的 `$MISE_SHARD_FILES` 也会按空格拆分。如果路径中可能有空格，请改为按换行符拆分列表：

```sh
printf '%s\n' "$MISE_SHARD_FILES" | tr '\n' '\0' | xargs -0 pytest
```

mise 按路径对文件排序并轮流分配，使各分片的文件数量相差最多一个。所有作业都会从相同的检出内容计算出相同的分片。分片不考虑各文件的运行耗时，因为 mise 记录的是整个任务的耗时，不记录每个文件的耗时，且各作业无法获取其他作业的计时数据。增删文件会导致其他文件在分片之间移动。

- 没有文件的分片会跳过任务，避免将空列表传给任务，因为很多测试运行器会将空列表理解为“运行全部测试”。如果任务的 `shard` 模式完全匹配不到文件，运行就会失败，以免模式写错导致所有作业都通过。
- 未列出 `shard` 文件的任务（例如该任务的依赖）会在每个分片中完整运行。如果本次运行中没有任何任务列出这些文件，mise 会发出警告。
- 分片运行不会因为[源文件已是最新](/tasks/running-tasks.html#skip-tasks-that-are-up-to-date)而跳过任务，也不会使用[制品缓存](/tasks/caching.html)。由于每个分片运行不同的文件，任务的源文件会被标记为过期，确保下次不带 `--shard` 运行时仍会运行全部文件，即使分片写出了更新的输出也一样。

`--shard` 可与 [`--affected`](/tasks/ci.html#affected-tasks) 组合使用。`--affected` 决定是否运行任务，`--shard` 从完整列表中选取分片。若 `test` 未受影响，`mise run --affected --shard 2/4 test` 就不运行任何内容，否则会运行其全部文件划分成四片后的第二片。

返回[运行任务](/tasks/running-tasks.html)。
