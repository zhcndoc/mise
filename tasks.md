## `build`

- **用法：** `build`
- **别名：** `b`

构建项目。

## `ci`

- 依赖：format、build、test

- **用法：** `ci`

运行所有 CI 检查

## `clean`

- **用法：** `clean`

清理构建产物。

## `deps:check-aube`

- **Usage:** `deps:check-aube`

Check that the aube tool in mise.lock is the release whose crates mise embeds

## `docs`

- Depends: docs:setup

- **用法：** `docs`

启动文档开发服务器。

## `docs:build`

- Depends: docs:setup

- **用法：** `docs:build`

构建文档网站。

## `docs:demos`

- **用法：** `docs:demos`

使用 vhs 创建录制内容。

## `docs:examples`

- Depends: docs:setup

- **用法：** `docs:examples`

安装并测试可下载的文档示例项目

## `docs:preview`

- 依赖：docs:build

- **用法：** `docs:preview`

预览文档网站。

## `docs:release`

- 依赖：docs:build

- **用法：** `docs:release`

将文档网站发布到生产环境或远程环境。

## `docs:setup`

- **用法：** `docs:setup`

安装文档依赖。

## `docs:showreel`

- Depends: docs:setup

- **Usage:** `docs:showreel`

Render the landing-page showreel to docs/public/showreel-120.mp4 and showreel.mp4 with its poster

## `docs:showreel-bed`

- **Usage:** `docs:showreel-bed`

Fit a downloaded track to the showreel's 2 s bar grid as its bed (score/bed.opus)

## `docs:showreel-capture`

- **Usage:** `docs:showreel-capture`

Record the landing-page showreel's terminal captures in containers

## `docs:showreel-test`

- Depends: docs:setup

- **Usage:** `docs:showreel-test`

Type-check and test the landing-page showreel

## `fetch-gpg-keys`

- **用法：** `fetch-gpg-keys`

获取用于签名或验证的 GPG 密钥。

## `flamegraph`

- **用法：** `flamegraph`

生成用于性能分析的火焰图。

## `install-dev`

- **用法：** `install-dev`

以调试模式安装当前项目。

## `lint`

- 依赖：lint:*

- **用法：** `lint`

运行所有 lint 检查

## `lint-fix`

- **用法：** `lint-fix`
- **别名：** `format`, `fix`

自动修复代码检查问题。

## `lint:clippy`

- **Usage:** `lint:clippy`

Run Clippy with the flags CI uses

## `lint:hk`

- **用法：** `lint:hk`

检查 HK 文件。

## `perf`

- **用法：** `perf`

## `perf:record`

- **用法：** `perf:record`

## `perf:task-cache`

- **用法：** `perf:task-cache`

## `pre-commit`

- **用法：** `pre-commit`

运行 pre-commit 钩子。

## `release-plz`

- **用法：** `release-plz`

使用 release-plz 发布

## `render`

- 依赖：render:*

- **用法：** `render`

运行所有渲染任务。

## `render:completions`

- 依赖：build

- **用法：** `render:completions`

生成 Shell 补全命令。

## `render:help`

- 依赖：build

- **用法：** `render:help`

渲染帮助文档。

## `render:llms`

- Depends: render:usage, render:help, render:schema

- **用法：** `render:llms`

Generate docs/public/llms.txt and the mise.toml reference as Markdown (docs for AI agents)

## `render:mangen`

- 依赖：render:usage

- **用法：** `render:mangen`

生成 man 手册页。

## `render:schema`

- **用法：** `render:schema`

渲染 JSON Schema。

## `render:usage`

- 依赖：build

- **用法：** `render:usage`

生成用法文档。

## `show-output-on-failure`

- **用法：** `show-output-on-failure`

文档生成失败时显示输出。

## `snapshots`

- **用法：** `snapshots`

更新测试快照。

## `test`

- **用法：** `test`
- **别名：** `t`

运行所有测试

## `test-tool-retry`

在上游版本发布后的一段宽限期内，重试失败的测试工具


- **用法：** `test-tool-retry [--grace-period] [--check-only] <tools>…`

### 参数 {#arguments}
- **`<tools>…`** — 要重试的失败工具

### 标志 {#flags}
- **`--grace-period`** — 忽略上游在不到 7 天前发布的工具所产生的失败
- **`--check-only`** — 跳过重试工具，仅检查宽限期（与 --grace-period 一起使用）

## `test:build-perf-workspace`

- **用法：** `test:build-perf-workspace`

任务描述。

## `test:coverage`

- **用法：** `test:coverage`

运行所有测试并生成覆盖率报告。

## `test:crates-standalone`

- **Usage:** `test:crates-standalone`

Check that each workspace crate compiles on its own

## `test:e2e`

- 依赖：build

- **用法：** `test:e2e`
- **别名：** `e`, `e2e`

运行端到端测试。

## `test:perf`

- 依赖：test:build-perf-workspace

- **用法：** `test:perf`

运行性能测试。

## `test:registry-add-bins`

- **Usage:** `test:registry-add-bins`

Test how the published registry archive gets top-level bins

## `test:shuffle`

- **用法：** `test:shuffle`

启用随机排序运行测试。

## `test:unit`

- **用法：** `test:unit`

运行单元测试

## `test:unit-ci`

- **用法：** `test:unit-ci`

在 CI 时间限制下运行单元测试
