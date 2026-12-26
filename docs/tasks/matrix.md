---
description: "按工具版本的每种组合各运行一次任务，既可本地运行，也可为每种组合分别启动一个 CI 作业。"
socialDescription: "用一个任务测试多个版本的 Node、Python 或任何由 mise 管理的工具。"
---

# 矩阵运行 <Badge type="warning" text="实验性" />

矩阵会针对工具版本的每种组合各运行一次任务，类似 tox 和 nox 使用多个解释器测试 Python 包的方式，但适用于 mise 管理的任何工具。每种组合称为一个 _单元_。

::: warning 实验性功能
矩阵运行要求在 `[settings]` 下设置 `experimental = true`，或设置 `MISE_EXPERIMENTAL=1`。
:::

```mise-toml
[settings]
experimental = true

[tasks.test]
run = "npm test"
matrix = { node = ["20", "22", "24"] }
```

`mise run test` 会运行三次 `npm test`，每个 Node 版本各一次。输出前缀会标明所属单元：

<!-- cli: skip -->

```text
[test node@20] $ npm test
[test node@22] $ npm test
[test node@24] $ npm test
```

使用多个工具时，每种组合都会运行一次任务。下面的任务会运行四次：

```mise-toml
[tasks.test]
run = "pnpm test"
matrix = { node = ["20", "22"], pnpm = ["9", "10"] }
```

单元按版本的书写顺序运行，第一个工具的版本变化最慢。mise 不会对版本排序。

文件任务使用相同的 TOML 语法在 `#MISE` 文件头中声明矩阵：

```sh [mise-tasks/test]
#!/usr/bin/env bash
#MISE matrix={node=["20", "22", "24"]}
npm test
```

## 单元的运行方式 {#how-a-cell-runs}

各单元使用任务平时所用的工具，但会将矩阵工具替换为本单元的版本，效果如同由任务的 [`tools`](/tasks/task-configuration.html#tools) 声明了这些版本。如果任务的 `tools` 已经用表声明了某个工具，就会保留该工具的选项。与 `[tools]` 一样，这些版本都是版本请求（`"22"`、`"lts"` 和 `"latest"` 通过工具后端解析），`mise run` 会在每个单元启动前安装所缺的版本。

各单元在运行图中是独立任务，可以在 [`--jobs`](/cli/run.html) 限制内并行运行。共享依赖使用自身的工具，在所有单元之前运行一次。如果某个依赖有自己的 `matrix`，就会运行它的每个单元。依赖它、通过 `wait_for` 等待它或通过 [`run`](/tasks/task-configuration.html#run) 条目启动它的任务，都会等待其所有单元完成。

默认情况下，首个失败的单元会使运行停止，与其他任务失败时一样。使用 `--continue-on-error` 后，所有单元都会运行，汇总中会列出每个失败单元及其标签。[`--report-file`](/cli/run.html) 报告会为每个单元生成一个包含 `matrix` 对象的条目，例如 `"matrix": { "node": "20" }`。

[远程任务执行](/tasks/remote-execution.html#requirements)（`mise run --on`）会拒绝带有 `matrix` 或通过 `--matrix` 覆盖矩阵的任务，因为本机每运行一种组合，远程主机就会运行所有组合。

### 各单元的环境和输出路径 {#per-cell-environment-and-output-paths}

每个单元都会将 `MISE_TASK_MATRIX` 设为自己的标签，例如 `node@20` 或 `node@20 pnpm@9`。由于各单元共享任务的工作目录并且并行运行，需要写入文件的任务应为各单元设置独立的输出路径（或使用 `--jobs 1` 运行）。将 `MISE_TASK_MATRIX` 用于路径之前，请先规范化其内容，妥善处理多个工具或带后端前缀的名称中的空格、`/` 和 `:`：

```mise-toml
[tasks.test]
matrix = { node = ["20", "22", "24"] }
run = '''
cell=$(printf '%s' "$MISE_TASK_MATRIX" | tr ' /:' '___')
mkdir -p "reports/$cell"
npm test -- --outputFile="reports/$cell/junit.xml"
'''
```

## 在命令行中选择单元 {#choose-cells-on-the-command-line}

[`mise run --matrix`](/cli/run.html) 为指定的任务设置一个工具的版本。可以重复使用以指定更多工具，并且要放在任务名之前：

```bash
# rerun one cell
mise run --matrix node=22 test

# replace the versions the task lists
mise run --matrix node=22,24 test

# run a task that has no matrix against two versions
mise run --matrix node=20,22 lint

# pass arguments to every cell (use -- to forward flags to the task)
mise run --matrix node=20,22 test -- --reporter=verbose
```

该选项会替换任务的 `matrix` 为同一工具列出的版本，也能添加任务未列出的工具。它仅作用于你指定的任务，不影响其依赖。任务名称或 `--` 后的任务参数会转发给每个单元。

## 缓存 {#caching}

[制品缓存](/tasks/caching.html)键包含解析出的工具版本和任务自身的环境，后者包含 `MISE_TASK_MATRIX`，因此各单元都有独立的键和缓存条目。第二次运行 `mise run test` 时，会从对应的条目恢复各单元。如果 `lts` 等请求现在解析到新发行版，则不会命中缓存。单元按版本原有的写法区分，即使 `22` 和 `lts` 解析到同一发行版，也会使用不同的条目。

与其他任务一样，任务工具集中的其他工具也是缓存键的一部分。[`enable_tools`](/tasks/task-configuration.html#enable-tools) 可排除任务不使用的工具。矩阵工具属于任务自身的工具，因此总会包含在内。被 `enable_tools` 或 `disable_tools` 设置排除的工具不能用作矩阵工具。mise 会报错并停止，避免所有单元在缺少该工具的情况下运行。

## 每个单元一个 CI 作业 {#one-ci-job-per-cell}

`mise run --matrix-json` 以 GitHub Actions 的 `strategy.matrix` 所接受的 JSON 格式打印各单元，不执行任何操作：

```bash
mise run --matrix-json test
```

```json
{ "include": [{ "node": "20" }, { "node": "22" }, { "node": "24" }] }
```

可以用它为每个单元启动一个作业，让各作业运行自己的单元：

```yaml
jobs:
  cells:
    runs-on: ubuntu-latest
    outputs:
      matrix: ${{ steps.cells.outputs.matrix }}
    steps:
      - uses: actions/checkout@v7
      - uses: jdx/mise-action@v5
      - id: cells
        run: echo "matrix=$(mise run --matrix-json test)" >> "$GITHUB_OUTPUT"
  test:
    needs: cells
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix: ${{ fromJSON(needs.cells.outputs.matrix) }}
    steps:
      - uses: actions/checkout@v7
      - uses: jdx/mise-action@v5
      - run: mise run --matrix node=${{ matrix.node }} test
```

如果工具名不是普通单词，请用方括号读取，例如 <code v-pre>${{ matrix['npm:typescript'] }}</code>。`--matrix` 选项也会改变打印出的单元。你指定的任务必须共用同一个矩阵。
