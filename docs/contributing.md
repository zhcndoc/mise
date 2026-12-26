---
description: "了解如何报告问题、提出变更建议，以及如何构建、测试和编写 mise 文档。mise 不接受外部拉取请求。"
outline: [2, 3]
---

# 贡献指南

mise 不接受外部 pull request，GitHub 也不允许维护团队以外的人创建 PR。请在 [Issues](https://github.com/jdx/mise/issues) 报告缺陷，并在 [Discussions](https://github.com/jdx/mise/discussions) 分享问题、想法和功能请求。

Issues 或 Discussions 中的常规缺陷报告只受理实际使用 mise 时遇到的问题。请说明想完成的操作、运行的命令、有关配置及实际结果。通过阅读源码或让智能体搜索代码发现的常规问题会被关闭。

只有当你也遇到同一问题且有新信息时，才在他人的报告下评论。否则，点个 👍 即可。

安全问题（包括阅读源码时发现的问题）请按[报告漏洞](https://mise.jdx.dev/security.html#reporting-a-vulnerability)中的流程提交。

可以使用 AI 协助撰写 Discussion、Issue 或回复。发布前请先审核，并以如下格式添加说明：

```text
*AI-assisted — Tool: <tool>; model: <provider>/<model>; version: <version-or-unavailable>.*
```

本页其余内容是维护者关于构建、测试和编写 mise 文档的参考，也适用于希望从源码构建 mise 的读者。

## 维护者的 pull request

维护者提交 PR 时，以及代理代为提交 PR 时，请先确认：

1. CI 通过，包括 [Clippy](#clippy) 检查。`mise run lint` 会运行 Clippy，pre-commit 钩子不会。
2. 标题符合 [PR 标题格式](#pull-request-titles-and-descriptions)，且描述说明了用户可见的变化。标题和描述都会用于发布说明。
3. 已处理所有自动化 AI 评审意见。
4. 生成文件和快照已与生成它们的改动一并提交。详见[生成文件](/architecture.html#generated-files)。
5. 面向用户的改动附带了文档。

## 设置代码检出目录 {#set-up-a-checkout}

### 构建依赖 {#build-dependencies}

- Rust 版本不低于 `Cargo.toml` 中的 `rust-version`，并通过 rustup 安装。项目的 `mise.toml` 不会安装 Rust。
- mise 版本不低于 `mise.toml` 中的 `min_version`。
- Git 和 C 工具链。
- clang 和 libclang。`mise run build` 会使用 `--all-features` 构建，并通过 bindgen 生成 `aws-lc-sys` 绑定。
- 在 Linux 上，需要 OpenSSL 及其头文件，以及 `pkg-config`。默认的 `native-tls` 功能链接系统 OpenSSL；macOS 无需这些依赖。
- 运行 E2E 测试需要 Bash；测试用到的 zsh、fish、python3 和 jq 也需安装。

在 Debian 和 Ubuntu 上：

```sh
sudo apt-get install -y build-essential pkg-config libssl-dev clang libclang-dev
```

在 macOS 上，请使用 `xcode-select --install` 安装 Xcode Command Line Tools。在 Windows 上，`mise run build` 仅使用默认功能构建。

### 克隆并构建 {#clone-and-build}

```sh
git clone https://github.com/jdx/mise.git
cd mise
mise trust
mise install                     # the project's tools: mbx, hk, usage, oxfmt, shellcheck, ...
mise exec -- hk install --mise   # optional: run the linters as a Git pre-commit hook
mise run build
target/debug/mise --version
```

`mise trust` 会允许 mise 加载仓库的 `mise.toml`，而 `mise install` 需要读取该文件。

### 运行自己的构建版本 {#run-your-build}

对于 mise 在检出目录中启动的任务、`mise exec` 和已激活的 Shell，`mise.toml` 都会将 `target/debug` 和 `node_modules/.bin` 放到 `PATH` 最前面。因此，本地构建完成后，任务调用的 `mise` 命令会使用你的开发版本。`mise activate` 提供的 `mise` Shell 函数仍会调用激活 Shell 时所用的二进制文件。若要确定正在测试哪个二进制文件，请直接运行 `target/debug/mise`。`target/debug` 中的旧构建可能无法通过仓库的 `min_version` 检查；请重新构建或删除它。

若要从任意目录运行检出版本，并在源码更改时重新构建，我会在 `~/.local/bin/@mise` 使用以下包装脚本。请将清单路径改为你的克隆目录：

```sh
#!/bin/sh
exec cargo run -q --all-features --manifest-path "$HOME/src/mise/Cargo.toml" -- "$@"
```

请将脚本设为可执行，并把它所在目录加入 `PATH`。在一次性 Shell 中测试激活改动，避免错误的 hook 影响你正在使用的 Shell：

```sh
@mise --help
eval "$(@mise activate zsh)"
@mise activate fish | source
```

设置 `MISE_DEBUG=1` 或 `MISE_TRACE=1` 可输出调试信息。`RUST_LOG` 不会影响 mise 的日志。

### Cargo 构建缓存 {#cargo-build-cache}

`mise.toml` 使用 [mbx](https://mr-boxington.jdx.dev) 包装 `cargo`，让多个检出目录共用已编译的构建产物。`mise run` 任务和 `mise exec -- cargo …` 会使用该包装器；在 [Shell 中激活 mise](/shell-setup.html) 后，直接运行的 `cargo` 也会使用它。设置 `MBX_DISABLE=1` 可禁用缓存构建，大多数 CI 任务都采用这种方式。

### 项目结构 {#project-structure}

| 路径                       | 内容                                                                  |
| -------------------------- | --------------------------------------------------------------------- |
| `src/`                     | mise 库，以及 `src/cli/` 下的命令行程序                                |
| `crates/`                  | `vfox`、`mise-util`、`mise-settings` 等工作区 crate                   |
| `registry/`                | 每个工具简称对应一个 TOML 文件                                        |
| `settings.toml`            | 设置定义，用于生成代码、schema 和文档                                 |
| `schema/`                  | 配置文件的 JSON schema                                                |
| `e2e/`、`e2e-win/`        | 使用 Bash 和 Pester 编写的端到端测试                                  |
| `docs/`                    | 本文档站点                                                            |
| `tasks.toml`、`xtasks/`    | 项目任务                                                              |
| `hk.pkl`                   | Linter 配置                                                           |
| `packaging/`、`scripts/`   | 发布打包和构建脚本                                                    |

[代码库架构](/architecture.html)介绍了 `src/` 和 `crates/` 中各项行为对应的代码位置。

## 项目任务 {#project-tasks}

运行 `mise tasks ls` 可列出任务，运行 `mise tasks info <name>` 可查看任务定义位置。任务来自 `tasks.toml`、`xtasks/` 下的文件任务，以及存放性能基准任务的 `mise.toml` 中的 `[tasks]` 条目。

| 任务                          | 别名            | 说明                                                                  |
| ----------------------------- | --------------- | -------------------------------------------------------------------- |
| `mise run build`              | `b`             | Debug 构建；Windows 上不启用全部功能                                  |
| `mise run lint` | | hk 检查和 [Clippy](#clippy)（`lint:clippy`） |
| `mise run lint-fix`           | `fix`、`format`  | 应用 hk 自动修复                                                      |
| `mise run test:unit`          |                 | `cargo test --all-features --workspace`                              |
| `mise run test:e2e <pattern>` | `e`、`e2e`      | 构建后运行所选的 [E2E 测试](#e2e-tests)                              |
| `mise run test:crates-standalone` | | 像 crates.io 构建时一样，对工作区中的每个 crate 单独运行 `cargo check` |
| `mise run test:registry-add-bins` | | 测试发布时如何为已发布的注册表文件添加顶层 `bins` |
| `mise run snapshots`          |                 | 接受所有已更改的 insta 快照并删除不再引用的快照                       |
| `mise run render`              |                 | 重新生成所有[生成文件](/architecture.html#generated-files)             |
| `mise run docs`                |                 | 启动文档开发服务器                                                    |
| `mise run docs:build`          |                 | 构建文档站点并检查链接                                                |
| `mise run perf`                |                 | Release 构建并运行指令数基准测试                                      |
| `mise run clean`              |                 | `cargo clean`                                                        |

`mise run test`（别名 `t`）先运行单元测试，再运行 `mise run test:e2e --all`，涵盖除 `*_slow` 外的所有端到端测试。`mise run ci` 会运行 `lint-fix`、`build` 和 `test`，CI 本身采用不同的流程。`mise run release-plz` 只能在 GitHub Actions 中运行。

## Lint 和格式化 {#linting-and-formatting}

[`hk.pkl`](https://github.com/jdx/mise/blob/main/hk.pkl) 配置了 oxfmt、markdownlint、taplo、tombi、ShellCheck、shfmt、stylua、lua-language-server、arbitre、`cargo fmt`、`cargo check`、JSON Schema 验证，以及检查 `docs/public/llms.txt` 和 Markdown 格式的 `mise.toml` 参考是否与文档和 Schema 一致的步骤。

```sh
mise run lint               # check every file
mise run lint-fix           # apply the fixes that can be automated
mise exec -- hk check --pr  # check only the files your branch changed
```

`hk install --mise` 将相同的修复步骤装为 Git pre-commit 钩子，运行期间会暂存未加入索引的改动。钩子只运行 hk 步骤，Clippy 由其他命令运行。Windows 上的 `lint-fix` 只运行 Clippy、oxfmt 和 `cargo fmt`。

### Clippy {#clippy}

CI 运行 Clippy 时会将警告视为错误。`mise run lint` 通过 `lint:clippy` 任务运行相同命令。由于需要几分钟，pre-commit 钩子不会运行它。推送 Rust 改动前，可以运行 `mise run lint` 或单独运行 Clippy：

```sh
mise run lint:clippy
```

在 Linux 和 macOS 上，它会执行 CI lint 作业中的两条命令：

```sh
cargo clippy --ignore-rust-version -- -D warnings
cargo clippy --all-features --all-targets --ignore-rust-version -- -D warnings
```

在 Windows 上，它会执行 CI 的 `windows-lint` 作业命令 `cargo clippy --workspace --all-targets --ignore-rust-version -- -D warnings`。`#[cfg]` 会让 Linux 上的 Clippy 看不到 Windows 专用代码，因此要由 CI 检查，或直接在 Windows 上运行此任务。请修改代码消除警告。不要添加 `#[allow(clippy::...)]`、`#[expect(clippy::...)]`、设为 `allow` 的 Cargo lint 级别或 `-A clippy::...`。若修复前需要重构，请先将重构放在单独的 PR 中。`clippy.toml` 禁用 `std::env::vars`、`std::env::args` 和 `std::process::exit`，报错会说明应使用哪个替代项。

## 测试 {#testing}

解析和解析结果使用单元测试，命令和 Shell 行为使用 E2E 测试，需要保持稳定的输出使用快照测试。优先使用本地 fixture，不要依赖实时下载。

### 单元测试 {#unit-tests}

```sh
mise run test:unit
cargo test --all-features test_name
cargo test --all-features module_name -- --nocapture
mise --cd crates/vfox run test   # the vfox crate
```

`cargo test` 在同一进程中逐个运行单元测试，`.cargo/config.toml` 设置 `RUST_TEST_THREADS=1`。`src/testing.rs` 中的 `mise::testing::init` 会将 `test/` 下的测试数据复制到测试使用的主目录 `test/home/0`，并配置进程环境。库的测试从 `src/test.rs` 调用它，二进制文件的测试从 `src/main.rs` 中的 `test` 模块调用它。

`cargo nextest run --all-features` 更快，每项测试各用一个进程，每个 CPU 同时运行一个。各进程使用独立的主目录 `test/home/<slot>`，并发的测试无需共享文件。测试更改设置或环境变量时，请使用现有的守卫（如 `SettingsGuard` 和 `EnvVarGuard`），避免改动影响后续测试。

`mise run test:shuffle` 会随机打乱单元测试顺序，以发现依赖执行顺序的测试。该任务需要 nightly 工具链（`cargo +nightly`），不必更改默认工具链。

### Schema 一致性 {#schema-conformance}

`schema/mise.json` 根据 `crates/mise-config` 中的声明类型生成，而不是由解析器生成，因此单元测试会检查它是否与解析器一致：`cargo test schema_matches_parser` 会解析 `docs/` 中的每个 `toml` 代码块，以及 E2E 测试通过 heredoc 写入的每个 mise 配置，并逐一对照 schema 验证；两者不一致时测试会失败。修复后运行 `mise run render:schema`。如果某个 E2E 配置按设计就应被 mise 拒绝，请在 heredoc 上方一行添加 `# schema: invalid` 注释；测试也会检查 schema 是否拒绝该配置。`# schema: skip` 则会让测试跳过该 heredoc。确需保留差异时，请将其原因写入 `src/config/config_file/mise_toml/schema_conformance.rs` 中的 `GAPS` 列表。

### E2E 测试 {#e2e-tests}

`mise run test:e2e` 会先构建 mise，再运行你选择的测试。每个参数都是与测试文件名匹配的正则表达式：

```sh
mise run test:e2e '^test_version$'   # one test
mise run test:e2e '^test_task_'      # every test whose name starts with test_task_
mise run test:e2e --list             # list the test files
mise run test:e2e --all              # every test except *_slow ones
TEST_ALL=1 mise run test:e2e --all   # including *_slow tests
```

包装程序将各参数简化为文件名，按未锚定的模式匹配。因此，`e2e/cli/test_version` 还会运行 `test_version_order`、`test_version_range` 和 `test_version_update_hint`。`e2e/tasks` 会运行所有名称包含 `tasks` 的测试。没有参数时不会运行测试。有参数却找不到匹配项时会报 `No test matches`。查看 `PASS:` 行可确认实际运行了哪些测试。

通过的测试会输出一行，显示耗时和通过的断言数，例如 `PASS: cli/test_version (2s, 4 assertions)`。失败的测试会打印全部输出，运行结束时会显示 `E2E: ran 3 tests (2 passed, 1 failed), skipped 0 tests` 以及失败的测试名。将 `E2E_SHOW_PASSING_LOGS=1` 可同时查看通过测试的输出。输出按传入的测试顺序打印，等该项及前面的测试都结束后才会打印。

`--all` runs up to four tests at a time; set `E2E_JOBS` to change that, or to
run selected tests in parallel. `TEST_TRANCHE` and `TEST_TRANCHE_COUNT` split
the full suite, as CI does.

测试在 300 秒内（`*_slow` 测试为 900 秒）未完成时，会与启动的所有进程一起被终止并判为失败，同时打印已产生的输出和当时仍在运行的进程。设置 `E2E_TEST_TIMEOUT_SECONDS` 或 `E2E_SLOW_TEST_TIMEOUT_SECONDS` 可以修改时限，设为 `0` 可停用时限。测试在独立进程组中运行，没有标准输入，可以通过中断运行来停止它。和 CI 一样，`E2E_MAX_ATTEMPTS` 会重试普通失败的测试，超时的测试直接结束。

每项测试都在新的工作目录中运行，使用各自的 `HOME`、mise 目录和受信任的配置路径，并设置 `MISE_EXPERIMENTAL=1`，将 `target/debug` 放在 `PATH` 首位。测试使用该调试版本。如果缺少 `target/debug/mise`，会报错并提示运行 `mise run build`。要测试其他二进制文件（如发行版构建），请将路径设为 `MISE_E2E_BIN`，文件名必须是 `mise`。

宿主机仍需提供测试使用的 shell、编译器和服务。`MISE_E2E_DOCKER=1` 让各测试在 `ghcr.io/jdx/mise:e2e` 中运行。该镜像与 CI 运行端到端测试时使用的相同，已含所需软件包，需要 Linux 版的 mise 构建。依次运行的测试共享容器。每次进入下一项测试前，测试框架都会终止上一次留下的进程，并清空 `/tmp`、`/root` 和 `/home`，遇到测试失败时会移除容器。可以用 `MISE_E2E_DOCKER_REUSE=0` 为每项测试分配独立容器。调用 GitHub API 的测试可设置 `MISE_GITHUB_TOKEN` 或 `GITHUB_TOKEN`，测试框架会转发它。测试失败时，框架会保留测试目录并打印其路径。

Do not run files under `e2e/` directly or make them executable.

#### 在另一台机器上运行 {#e2e-tests-on-another-machine}

若不想让繁忙的机器承担构建和测试工作，可以通过实验性的 [`mise run --on`](/tasks/remote-execution.html)，在你能够通过 `ssh` 连接的 Linux 主机上运行：

```sh
MISE_EXPERIMENTAL=1 mise run --on buildbox test:e2e '^test_version$' '^test_which$'
```

`build` 和 `test:e2e` 将读取的文件声明为 `sources`，因此 mise 会发送这些文件，在主机上构建 mise、运行选定的测试，并在本机打印输出。每次运行都在主机上的新目录中开始，不会传回任何文件。主机需要与本地运行相同的环境，包括 Rust 工具链、C 编译器、CMake，以及测试使用的 Shell 和工具。非交互式 SSH 会话的 `PATH` 中必须能找到 `cargo`（默认不含 rustup 的 `~/.cargo/bin`，请在主机的全局 mise 配置中添加 `[env] _.path = ["~/.cargo/bin"]`）。你的 `GITHUB_TOKEN` 不会传到主机，因此调用 GitHub API 的测试会使用主机自己的令牌。

### Writing an E2E test {#writing-an-e2e-test}

Create `e2e/<area>/test_<name>`, such as `e2e/env/test_env_greeting`. The
harness sources `e2e/assert.sh` and runs the file with Bash, with
`set -euo pipefail` in effect. A `#!/usr/bin/env zsh` first line runs it with
zsh, still with `assert.sh` and `-euo pipefail`. A `#!/usr/bin/env fish` test
runs with `fish --no-config` and gets neither. Do not clean up after the test:
the harness deletes its directory.

```sh
#!/usr/bin/env bash

cat >mise.toml <<'EOF'
[env]
GREETING = "hello"
EOF
assert "mise exec -- printenv GREETING" "hello"
```

若测试会编译或下载大型工具，请将其命名为 `test_<name>_slow`。测试耗时超过 20 秒却没有该后缀时，会显示警告。

<span id="test-assertions"></span>

大多数辅助函数都接受字符串形式的命令：

| 辅助函数                                                    | 成功条件                                                             |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| `assert "cmd" "text"`                                       | `cmd` 成功且输出与 `text` 完全一致；若省略 `text`，则只检查成功状态       |
| `assert_contains`、`assert_not_contains`                    | `cmd` 成功，且输出包含或不包含 `text`                                  |
| `assert_matches "cmd" "regex"`                              | `cmd` 成功，且输出匹配 Bash 正则表达式                                  |
| `assert_empty`、`assert_not_empty`                          | `cmd` 成功，且输出为空或非空                                           |
| `assert_json "cmd" "json"`                                  | `cmd` 输出与 `json` 相等的 JSON                                        |
| `assert_fail "cmd" "text"`                                  | `cmd` 失败；传入 `text` 时，输出还必须包含它                             |
| `assert_fail_contains`、`assert_fail_matches`               | `cmd` 失败，且输出包含 `text` 或匹配 `regex`                            |
| `assert_directory_exists`、`assert_directory_not_exists`    | 目录存在或不存在                                                       |

### Windows E2E 测试 {#windows-e2e-tests}

`e2e-win/` 中的 Windows 测试使用 Pester 5。请先安装 Pester 并构建 mise，再运行测试套件。runner 会将 `target\debug` 放到 `PATH` 最前面：

```powershell
Install-Module Pester -Force -SkipPublisherCheck
mise run build
pwsh -File e2e-win/run.ps1
pwsh -File e2e-win/run.ps1 -TestName '*task*'
```

`-TestName` 会按 Pester 测试的完整名称筛选，并支持通配符。测试激活或 `PATH` 时，必须通过 mise 输出的 `PATH` 运行命令，并确认原生 Windows 子进程收到有效的分号分隔 `PATH`；只比较输出字符串并不足够。可参考 `e2e-win/activate_posix_path.Tests.ps1`。

### 注册表工具测试 {#registry-tool-tests}

`mise test-tool` 会安装注册表中的工具，并运行各条目定义的测试。其工作方式以及为何要使用你构建的 mise 运行，请参阅[工具测试](/contributing/registry.html#tool-testing)。插件作者还应阅读[发布插件](/plugin-publishing.html#testing-before-publication)。

### 快照测试 {#snapshot-testing}

`insta` 快照用于记录必须保持稳定的输出。有意更改输出后，运行 `mise run snapshots`，接受所有已更改的快照并删除不再引用的快照。提交前请检查 `.snap` 差异，包括删除项。

### 性能测试 {#performance-testing}

`mise run perf` 会构建 Release 二进制文件，并使用 tak 测量指令数。它需要 valgrind；未安装时，tak 只报告实际耗时。`mise run test:perf` 会在生成的工作区中运行耗时基准测试，需要 Bash 4 或更新版本，而 macOS 自带的 Bash 不满足此要求。只比较在同一台机器上以相同方式构建所得的结果。

## 修改 CLI 命令 {#changing-a-cli-command}

命令位于 `src/cli/`，通过 `usage_rs` derive 声明：使用 `#[derive(usage_rs::Args)]` 和 `#[usage(...)]` 属性。同一份定义会生成 `--help`、Shell 补全、man 页面和 [CLI 参考](/cli/)，因此请修改源文件并重新生成。不要手动编辑 `docs/cli/`、`mise.usage.kdl` 或 `man/`。

- 命令结构体上的文档注释就是帮助文本。第一行是 `mise --help` 和 CLI 索引中的简短说明，其余内容则是 `mise <command> --help` 和参考页显示的详细帮助。在 `#[usage(...)]` 中添加 `verbatim_doc_comment` 可保留换行。
- 字段上的文档注释会成为参数和标志的帮助文本。
- 像 `src/cli/where.rs` 一样，在 `#[usage(...)]` 中使用 `example(...)` 添加示例。示例会显示在 `--help` 和参考页中。
- `hide = true` 会隐藏命令或标志。隐藏的命令不会生成参考页。
- 无论命令是否隐藏，都要在 `src/cli/command_effects.rs` 中归类：将其添加到 `EFFECTS`，标记为 `Read`、`Write` 或 `Destructive`；如果命令会运行用户提供的代码，则添加到 `UNCLASSIFIED` 并说明原因。否则 `every_visible_command_is_classified` 单元测试会失败。
- 参数值（例如工具、任务和设置名称）的补全，以及每个参考页上的源代码链接，来自 `src/assets/mise-extra.usage.kdl`。
- 参考页末尾的“相关文档”链接来自 `docs/.vitepress/cli-reference.ts` 中的 `guides` 映射；顶层命令在 [CLI 索引](/cli/)中的分组来自同一文件的 `categories`。添加新命令时，两处都要更新。如果 guide 指向不存在的页面，生成过程会失败。

A command definition, trimmed from `src/cli/where.rs`:

```rust
/// Show the install directory of a tool version
///
/// Fails if no matching version is installed.
#[derive(Debug, usage_rs::Args)]
#[usage(
    verbatim_doc_comment,
    example(
        r###"mise where node@20
~/.local/share/mise/installs/node/20.0.0"###,
        help = r###"Show the newest installed node 20.x"###
    )
)]
pub(crate) struct Where {
    /// Tool to look up, such as ruby@3
    #[usage(value_name = "TOOL@VERSION")]
    tool: ToolArg,
}
```

然后重新生成相关文件并运行单元测试：

```sh
mise run render:usage        # mise.usage.kdl, docs/cli/, tasks.md
mise run render:completions  # completions/
mise run render:mangen       # man/man1/mise.1
mise run render:help         # docs/.vitepress/cli_commands.ts
mise run test:unit
```

`render:usage` 在临时目录中生成页面，所有步骤通过后才替换 `docs/cli/`。生成失败时仍可使用原来的 `docs/cli/`。

### 编写 CLI 帮助文本 {#writing-cli-help}

- 第一行以祈使动词开头（例如 “Remove stale cache files”），不超过 70 个字符，且末尾不加句号。写 “tools”，不要写 “tool(s)”。
- 详细帮助应说明命令的作用、会更改什么，以及何时应改用其他方式。每行不超过 80 列；使用完整的 `https://mise.jdx.dev/…` URL，不要使用 Markdown 链接，参考页会自行添加相关文档链接。
- 标志和参数的帮助写成首字母大写且不带句号的短语。网页会合并这些行，因此额外的每一行都应是完整句子。注明默认值来源，例如 “Defaults to the `jobs` setting”。
- 每个示例都应展示不同用途；帮助文本首字母大写，末尾不加冒号。

## 添加设置 {#adding-a-setting}

设置定义在 [`settings.toml`](https://github.com/jdx/mise/blob/main/settings.toml) 中。每个条目会生成三项内容：Rust `Settings` 类型中的字段（由 `crates/mise-settings/build.rs` 在构建时生成）、`schema/mise.json` 中的属性，以及[设置参考](/configuration/settings.html)中的条目；站点构建时会渲染 `settings.toml`。

<!-- schema: skip -->
```toml
[http_timeout]
default = "30s"
description = "Timeout for connecting or waiting between reads during HTTP requests."
docs = """
This timeout applies to the connection phase and to each individual response
read. The read timer resets whenever data is received, so long-running artifact
downloads are bounded separately by `http_download_timeout`.
"""
env = "MISE_HTTP_TIMEOUT"
type = "Duration"
```

A dotted 名称（例如 `[task.output]`）会嵌套设置，Rust 字段也采用相同层级：`Settings::get().task.output`。条目包含以下键：

- `type`：`Bool`、`String`、`Integer`、`Duration`、`Path`、`Url`、`ListString`、`ListPath`、`SetString`、`BoolOrString` 或 `BoolOrList`。
- `description`：一句简短说明，会显示在 `mise settings ls --json-extended`、编辑器补全和 schema 中。对于布尔设置，应说明 `true` 时的行为。
- `docs`：Markdown 文本，在设置页面上替代 `description`。
- `env`：环境变量名称，通常为设置名转大写并加上 `MISE_` 前缀，同时将 `.` 替换为 `_`。
- `default`，或者对没有默认值的设置使用 `optional = true`。`default_docs` 用于说明因平台而异的默认值。
- `rust_type`、`parse_env` 和 `enum`：分别表示不同于 `type` 所隐含类型的 Rust 类型、环境变量解析器和允许值。
- `deserialize_with`：来自 `crates/mise-settings` 的自定义反序列化器，例如 `bool_string`。
- `merge = "append_unique"`：对于 `ListString`，合并所有配置文件中的值并去重，不再只采用最近文件的值。低优先级文件在前，使用 `"prepend_unique"` 则将高优先级文件放在前面。
- `merge = "union"`：对于 `SetString`，合并所有配置文件中的值。将该设置置空的文件会清除低优先级文件中的值。
- `merge = "merge_keys"`：对于 `IndexMap<String, String>`，合并所有配置文件中的键。高优先级文件在前，出现同名键时以该文件为准。
- `global_only = true`：项目配置不能设置此项。`env_only = true`：只能通过环境变量设置。`rc = true`：`.miserc.toml` 可以设置此项。
- `hide = true`：不在设置页面中显示此项。
- `deprecated`、`deprecated_warn_at` 和 `deprecated_remove_at`：用于弃用设置；详见[弃用与破坏性更改](#deprecations-and-breaking-changes)。

在 Rust 中使用 `Settings::get()` 读取设置值，例如 `Settings::get().jobs`。加载、信任和命令行标志由 `src/config/settings.rs` 处理。随后运行 `mise run render:schema`，更新 `schema/mise.json`、`schema/miserc.json` 和 `schema/mise-task.json`，并通过 `mise run docs` 预览页面。条目中的键应按字母顺序排列；`mise run lint-fix` 会调用 taplo 排序。

## 编写文档 {#writing-documentation}

站点使用 `docs/` 下的 VitePress 项目。修改页面前请阅读[编写 mise 文档](https://github.com/jdx/mise/blob/main/docs/README.md)，了解内容归属、页面移动、示例、文风和生成内容的规则。

```sh
mise run docs        # dev server that reloads on save
mise run docs:build  # production build that checks every internal link and anchor
```

在 `docs/.vitepress/sidebar.ts` 中添加新页面。移动页面时，需要在 `docs/.vitepress/redirects.mjs` 中添加 `pageRedirects` 条目；将章节移到其他页面时，需要在 `docs/.vitepress/anchor-redirects.mjs` 中添加 `anchorRedirects` 条目。指南中的[移动或重命名页面](https://github.com/jdx/mise/blob/main/docs/README.md#move-or-rename-a-page)一节介绍了标题和标签的处理方式。

更改页面标题、页面的 `description` 或页面列表后运行 `mise run render:llms`，在变基后再次运行。该命令会先构建 mise 并渲染 CLI 页面。如果只改了 Markdown 页面，运行 `mise exec node -- node docs/.vitepress/llms.ts` 可仅写入索引。索引过期时 `mise run lint` 会失败，`mise run lint-fix` 会重写索引。

单元测试 `cargo test -p mise --bin mise docs_commands` 会依据 usage 规范检查 `docs/` 和 `README.md` 中 shell 代码块、未指定语言的代码块及行内代码中的每条 `mise ...` 命令，发现不存在的子命令或参数时会失败。它检查实际调用 `mise` 的命令，包括位于提示符、`sudo` 或 `env` 之后的命令，作为参数传给其他程序的 `mise` 则会跳过。输出代码块请使用 `text` 语言。Windows 上此测试会直接通过，请在 Linux 或 macOS 上运行。以 `mise` 开头但无需输入的文本（例如 mise 打印的消息）需要使用 `<!-- cli: skip -->` 注释。可将它单独放在代码块或标题上方一行，或紧接行内代码放置，中间不留空格。修改 `docs/cli/` 中的页面时，请先修正命令帮助，再运行 `mise run render`。

## Pull request 标题与描述 {#pull-request-titles-and-descriptions}

PR 标题遵循 [Conventional Commits](https://www.conventionalcommits.org/)。CI 不检查标题，请自行按格式编写。PR 会合并为一个提交，因此中间提交的消息同样不检查，但也应使用相同格式。

```text
<type>[(scope)][!]: <description>
```

| 类型       | 用途                                                            |
| ---------- | ------------------------------------------------------------- |
| `feat`     | 新增面向用户的功能                                              |
| `fix`      | 修复 mise 行为缺陷，不用于 CI、文档或基础设施问题               |
| `perf`     | 性能改进                                                        |
| `refactor` | 不改变行为的代码调整                                            |
| `docs`     | 仅修改文档                                                      |
| `test`     | 仅修改测试                                                      |
| `style`    | 仅调整格式                                                      |
| `security` | 安全修复或加固                                                  |
| `registry` | 修改 `registry/` 下的内容；不能添加 scope                        |
| `chore`    | 维护、依赖更新和发布                                            |
| `ci`       | CI 和自动化                                                     |
| `revert`   | 撤销先前的更改                                                  |

变更的作用域采用受影响的命令（`install`、`use`、`exec`、`activate`）或子系统（`config`、`backend`、`env`、`task`、`vfox`、`python`、`github`、`release`、`completions`、`http`、`schema`、`doctor`、`shim`、`core`、`deps`、`ci`）。任务运行器的作用域为 `task`，避免写成 `run`。

描述以小写字母或 `CLI`、`PGO` 这样的缩写开头，并使用祈使语气，例如写 `add`，不要写 `added`。破坏性更改应在类型或 scope 后添加 `!`。

```text
fix(install): resolve version mismatch for previously installed tools
feat(vfox): add semver Lua module for version sorting
docs(contributing): update hk usages
chore(deps): update rust crate demand to v2.4.0
registry: add twg (http:twg)
```

标题会成为 `CHANGELOG.md` 条目，并由 git-cliff 按类型分组。Communique 会根据已合并 PR 的标题和描述生成 GitHub 发布说明。编写时要考虑没看过差异的 mise 用户：先说明问题和用户现在可以做什么；新功能应附上简短配置或命令示例；缺陷修复应说明修复前后的行为。如果评审导致 PR 内容改变，也要同步更新标题和描述。

## 弃用与破坏性更改 {#deprecations-and-breaking-changes}

通常不接受破坏性更改，只有不存在更好的替代方案时才会考虑。移除功能、后端或行为前，应先将其弃用：

1. 在弃用该功能的 PR 中，为文档添加警告横幅，并使用 `src/output.rs` 中的 `deprecated_at!` 添加 CLI 警告；`warn_at` 使用当前版本：

   ```rust
   deprecated_at!("2026.10.0", "2027.10.0", "old-flag", "Use --new-flag instead.");
   ```

   到达 `warn_at` 版本后，mise 会针对每个 ID 打印一次警告，并附上功能移除版本。到达 `remove_at` 后（通常在 12 个月后），会触发 `debug_assert!`，提醒删除代码。部分弃用会刻意采用更短的期限，不要延长已有期限。

2. 只有替代方案需要使用旧版受支持 mise 不接受的设置或语法时，才将警告最多延后 6 个月。移除期限仍从开始警告时计算。
3. 说明迁移方式。

对于不涉及面向用户弃用的临时代码（例如迁移代码，或用于读取旧版 mise 写入内容的回退逻辑），使用 `remove_by!("2027.1.0", "id")`。mise 达到指定版本后，如果代码尚未移除，构建就会失败。

## 依赖 {#dependencies}

在 `Cargo.toml` 中使用满足需求的最宽松版本约束：例如使用 `"1"` 而不是 `"1.2.3"`；对于尚未达到 1.0 的 crate，使用 `"0.12"`。常规依赖更新只应修改 `Cargo.lock`。运行 `cargo update -p <crate> --precise <version>`，并从 lockfile 中移除无关改动。

CI 使用这些工具检查依赖。`mise.toml` 将 cargo-deny 列为延迟安装的工具，首次运行时 `mise x` 会安装它。cargo-machete 和 cargo-msrv 需要自行安装。确切的参数见 [test-impl.yml](https://github.com/jdx/mise/blob/main/.github/workflows/test-impl.yml)。

```sh
mise x -- cargo-deny check       # advisories, bans, licenses, and allowed sources
cargo machete --with-metadata  # unused dependencies
cargo msrv verify              # the minimum supported Rust version
```

`deny.toml` 允许同一 crate 存在多个版本。

## 将工具添加到注册表 {#adding-tools}

新的简写只用于已广泛使用的工具，通常要求至少有 5,000 个 GitHub 星标，大多数提案都会被拒绝。请在[讨论区](https://github.com/jdx/mise/discussions)申请添加新工具，不要提交 PR。[向注册表添加工具](/contributing/registry.html)介绍了流行度要求、[后端接纳等级](/contributing/registry.html#backend-acceptance-tiers)、条目格式和[工具测试](/contributing/registry.html#tool-testing)。

## 添加后端 {#adding-backends}

大多数请求是要[添加新工具](/contributing/registry.html)，而非新增后端。核心项目很少接纳新后端，因为每个后端都意味着长期维护；不过，能够显著增强 mise 的主流包管理器后端仍可能被接纳。请先确认现有后端（例如 `github`、`aqua`、`npm` 或 `pypi`）是否已能安装目标工具。若要在不修改 mise 的情况下支持新来源，可基于 [mise-tool-plugin-template](https://github.com/jdx/mise-tool-plugin-template) 编写[后端插件](/backend-plugin-development.html)或[工具插件](/tool-plugin-development.html)。如果认为某个后端应加入核心项目，请先在 [Discussion](https://github.com/jdx/mise/discussions) 或 [Discord](https://discord.gg/mABnUDvP57) 提出想法。

实现后端的步骤如下：

1. 新建 `src/backend/my_backend.rs` 并实现
   [`Backend` trait](https://github.com/jdx/mise/blob/main/src/backend/mod.rs),
   ，并参考安装模型相同的后端。trait 的包装方法会处理缓存和策略；请实现 `_list_remote_versions`（返回 `VersionInfo` 条目）、`install_version_` 等 hook，不要重复实现这些逻辑。版本应视为不透明值，解析工作交给后端。
2. 在 `src/backend/mod.rs` 中声明模块（`pub(crate) mod my_backend;`）。
3. 在 `src/backend/backend_type.rs` 的 `BackendType` 中添加变体，并在 `BackendType::guess` 中映射其前缀；未匹配时会回退到 `Unknown`，不会产生编译错误。若后端初期处于实验阶段，还要将它添加到 `is_experimental`；该方法未匹配时会回退到 `false`。
4. 在 `src/backend/mod.rs` 的工厂 match 中构造后端。之后编译器会指出还需更新的其他穷尽匹配，例如安装时选项键。
5. 如果该标识符需要特殊解析，请在 `src/args/backend_arg.rs` 中添加参数解析逻辑。

在 `e2e/backend/test_my_backend` 中添加 E2E 测试，验证该后端可以安装并运行工具；若后端支持 Windows，还要添加相应的 Windows 测试。在 `docs/dev-tools/backends/` 下添加后端页面和安装示例，并在 `docs/.vitepress/sidebar.ts` 以及 `docs/dev-tools/backends/index.md` 的表格中添加链接。如果注册表条目会使用此后端，还需在 `docs/registry.data.ts` 中为其前缀添加 URL 构造器，让注册表页面能生成对应链接。

建议先阅读以下后端：

- `src/backend/dotnet.rs`：精简的包管理器后端
- `src/backend/packslip.rs`：带验证功能的发布清单后端
- `src/plugins/core/node.rs`：完整的语言运行时

mise 如何选择后端，请参阅[后端](/dev-tools/backends/)。

## CI 与发布 {#ci-and-releases}

CI 会在 Linux、macOS 和 Windows 上构建并测试，在 Linux 上分组并行运行整套端到端测试，并检查 Clippy、依赖和最低 Rust 版本。`registry/` 有变更时，还会对新增或修改的条目运行 `mise test-tool`。

mise 版本采用 CalVer（`YYYY.M.PATCH`），发布流程由自动化完成。每次推送到 `main` 以及每天一次，release-plz workflow 都会创建发布 PR；该 PR 合并后即发布新版本。不要在本地运行 `mise run release-plz`。

## 打包与自我更新说明 {#packaging-and-self-update-instructions}

发行版打包者可以关闭 `mise self-update`，并引导用户改用对应的软件包管理器。详见[mise 打包](/packaging.html)。
