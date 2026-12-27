---
description: "通过 rustup 使用 mise 安装 Rust 工具链，包括组件、目标平台和 rust-toolchain.toml。"
---

# Rust

mise 通过 rustup 安装 Rust 工具链，必要时会先安装 rustup，并设置 `RUSTUP_TOOLCHAIN`，使 `cargo` 和 `rustc` 使用配置所选的工具链。

## 快速开始 {#quick-start}

`mise.toml` 中已经有 Rust？请先[审阅检出副本](/learn/join.html)，再运行 `mise install` 并用 `mise ls --current rust` 检查结果。添加或更改版本请求时才需要 `mise use`。

为当前项目请求稳定版 Rust，并进行检查：

```sh
mise use rust
mise exec -- rustc --version
mise exec -- cargo --version
```

在 Cargo 项目中运行 `mise exec -- cargo build` 或 mise 任务。这些命令会通过 mise 选择工具链，不需要激活 Shell。为 `mise use` 添加 `-g` 可设置个人默认版本。

## 在编辑器和 CI 中运行项目检查 {#project-checks}

对于 Cargo 工作区，请将以下 `mise.toml` 放在项目根目录。

```toml
[tools]
rust = "1.99"

[tasks.test]
run = "cargo test --workspace"
```

运行 `mise run test` 并确认执行的是预期的测试套件。在 [CI](/continuous-integration.html) 中，运行该任务前要安装相同的工具和项目依赖。要核对[编辑器设置](/ide-integration.html#diagnose-an-editor-mismatch)，请在项目根目录运行 `mise which rustc`。

检查 `mise exec -- rustup show active-toolchain` 的输出和语言服务器实际使用的工具链。仅凭 rustup 代理程序的路径无法识别当前工具链。

## 选择版本 {#choosing-a-version}

这些示例显示重新查询的结果。项目可以继续使用[锁定或已安装的匹配项](/dev-tools/versions.html#how-requests-resolve)。

| 请求 | 重新查询结果 |
| ------------------------- | -------------------------------------------------------------- |
| `rust` 或 `rust@latest`   | 最新的稳定版本，例如 `1.99.0`                                  |
| `rust@1.99`               | 最新的 1.99.x 版本                                             |
| `rust@stable`             | rustup 的 `stable` 通道，由 `mise upgrade` 原位更新            |
| `rust@beta`               | rustup 的 `beta` 通道，由 `mise upgrade` 原位更新              |
| `rust@nightly`            | 当前 nightly，按日期工具链安装并锁定                            |
| `rust@nightly-2026-08-13` | 对应的 nightly 版本                                             |

A `nightly` request stays `nightly` in your config, but mise installs the
current dated toolchain, such as `nightly-2026-10-07`, and records that in
`mise.lock`, so locked installs are reproducible.
[`mise upgrade rust`](/cli/upgrade.html) or `mise lock --bump` moves a locked
nightly forward. A dated nightly is an exact pin; `--bump`, as in
`mise upgrade --bump rust`, replaces it with the current nightly.

mise 也会使 rustup 自身的 `nightly` 工具链与带日期的版本保持同步，因此 `cargo +nightly` 可以正常工作。如果你通过 rustup 为 `nightly` 添加了组件或目标，mise 不会替换它；之后运行 `rustup update nightly` 只会更新该工具链，不会触及 mise 安装的带日期版本。

## 版本文件 {#version-files}

要使用已有的 `rust-toolchain.toml`，请为 Rust 启用版本文件。如果 `mise.toml` 中也声明了 `rust`，请统一这两处请求，或在团队切换到工具链文件时移除重复条目。

```sh
mise settings add idiomatic_version_file_enable_tools rust
mise ls --current rust
mise install
mise exec -- rustup show active-toolchain
```

这会修改全局配置。添加 `--local` 可改为在项目的 `mise.toml` 中启用，让团队成员也获得相同的行为。mise 会读取文件中 `[toolchain]` 表的 `channel`、`profile`、`components` 和 `targets` 键。详见[惯用版本文件](/dev-tools/versions.html#idiomatic-version-files)。

由于 rustup 的优先级规则中，mise 设置的 `RUSTUP_TOOLCHAIN` 高于 `rust-toolchain.toml`，因此 mise 环境中会使用 mise 选择的工具链。如果 mise 未读取项目的 `rust-toolchain.toml`，全局配置中的 `rust` 条目就会覆盖它。可运行 `mise exec -- rustup show active-toolchain` 检查 Cargo 实际使用的工具链。

## Cargo、rustup 和已安装的二进制文件 {#where-rustup-and-cargo-live}

rustup 和 Cargo 会将状态保存在 `RUSTUP_HOME` 和 `CARGO_HOME` 中，默认分别为 `~/.rustup` 和 `~/.cargo`。如果环境中已设置这些变量，mise 会使用对应值。若要将 mise 的工具链与其他 rustup 安装隔离，请设置 [`rust.rustup_home`](/lang/rust.html#rust.rustup_home) 和 [`rust.cargo_home`](/lang/rust.html#rust.cargo_home)；它们的优先级高于环境变量：

```toml [mise.toml]
[settings.rust]
rustup_home = "~/.local/share/rustup"
cargo_home = "~/.local/share/cargo"
```

也可以通过 `MISE_RUSTUP_HOME` 和 `MISE_CARGO_HOME` 环境变量设置这些选项。若在 `[env]` 中设置 `RUSTUP_HOME` 或 `CARGO_HOME`，则其优先级高于以上所有设置。

如果 `~/.rustup` 和 `~/.cargo` 均未初始化，且未配置主目录，mise 会复用通过 Homebrew、APT 或 pacman 等包管理器安装的 rustup。你的 `PATH` 中必须有一个目录包含 `rustup`、`cargo` 和 `rustc` 代理程序。mise 在 `PATH` 上为它们添加的链接不算。如果 rustup 自身的目录已不在 `PATH` 上，mise 会为尚未安装的工具链自行配置 rustup。如果显式指定 Rust 或 Cargo 主目录，mise 就会改用自己的 rustup 初始化流程。指向默认目录的 `RUSTUP_HOME` 或 `CARGO_HOME` 环境变量不算显式指定的主目录，因为 `mise env` 和激活操作本身就会导出这些变量。

`cargo install` 会将二进制文件放入 `$CARGO_HOME/bin`，该目录位于 `PATH` 中，并由所有工具链共享。若要为项目固定 Rust CLI 版本，请使用 [`cargo:` 后端](/dev-tools/backends/cargo.html)安装，例如运行 `mise use cargo:ripgrep`。

该目录还包含 rustup 的 `rust-analyzer` 代理程序。如果工具链没有 `rust-analyzer` 组件，该代理就会失败。要独立于工具链更新 rust-analyzer，请运行 `mise use rust-analyzer`。这样无论两者谁列在前面，独立的二进制文件都会优先于代理程序。

## 环境变量 {#environment-variables}

| 变量               | 值                                       |
| ------------------ | ---------------------------------------- |
| `RUSTUP_TOOLCHAIN` | 选定的工具链，例如 `1.99.0`              |
| `RUSTUP_HOME`      | 上文所述的 rustup 主目录                 |
| `CARGO_HOME`       | 上文所述的 Cargo 主目录                  |

mise 也会将 `$CARGO_HOME/bin` 或软件包管理器的代理目录加入 `PATH`。

## 从镜像安装 {#install-from-a-mirror}

mise 会将环境变量传递给 rustup，因此只要设置 rustup 自身的变量，就可以使用 [panamax](https://github.com/panamax-rs/panamax) 等 rustup 镜像：

```toml [mise.toml]
[env]
RUSTUP_DIST_SERVER = "https://mirror.example.com"
RUSTUP_UPDATE_ROOT = "https://mirror.example.com/rustup"
```

`RUSTUP_DIST_SERVER` is where rustup downloads toolchains from. mise also reads
the `nightly` channel manifest from `$RUSTUP_DIST_SERVER/dist/channel-rust-nightly.toml`
to resolve `rust@nightly`. When
`RUSTUP_UPDATE_ROOT` is set, mise also downloads `rustup-init` from
`$RUSTUP_UPDATE_ROOT/dist/<host-triple>/rustup-init` instead of
`https://sh.rustup.rs`. The triple is the one mise was built for, or the
architecture from the [`arch`](/configuration/settings.html#arch) setting when
you set it.

设置 `RUSTUP_DIST_SERVER` 后，mise 不会向 GitHub 查询 Rust 版本。镜像没有发行索引，因此 `latest` 会解析为其 `stable` 通道指向的版本。如果镜像没有提供该版本的清单，`latest` 会回退到 `stable` 通道。若镜像提供 `dist/channel-rust-1.80.0.toml`，则接受 `1.80.0` 这样的精确版本。由于无法发现更旧版本，`1.80` 这样的前缀选择器只会匹配当前 stable 版本；如果 [`minimum_release_age`](/configuration/settings.html#minimum_release_age) 的截止时间晚于该构建，则解析会失败，而不会选择更旧的版本。

## Cache Cargo builds with Mr Boxington {#share-cargo-builds-with-mr-boxington}

[Mr Boxington](https://mr-boxington.jdx.dev/)（`mbx`）可在项目、工作树和 CI 之间缓存 Rust 编译，并在共享的 CPU 和内存预算内调度并行 Cargo 命令。详见其[基准测试](https://mr-boxington.jdx.dev/benchmarks)。启用 `mr_boxington` 工具选项，并将 mbx 添加为独立工具：

```sh
mise use --tool-option mr_boxington=true rust mr-boxington
```

这会写入：

```toml [mise.toml]
[tools]
rust = { version = "latest", mr_boxington = true }
mr-boxington = "latest"
```

Cargo then runs through mbx under `mise exec`, in tasks, in activated shells
and through mise's shims, with no `mbx setup` or postinstall step. Calls that
bypass mise, such as rustup's Cargo proxy or a toolchain's `cargo` binary, do
not use it, so point editors and coding agents at mise's Cargo shim or
`mise exec`. Having `mbx` on `PATH` is not enough; `mr-boxington` must be in the
active `[tools]`.

The option applies to the first Rust version the configuration selects for this
platform. mbx keeps its own version and lockfile entry, independent of Rust. In
[safe mode](/security.html#safe-mode), project config cannot turn the option
on：只有全局 Rust 条目或 `rust[mr_boxington=true]` 参数设置该选项时才会生效；由 `[tool_alias]` 添加或从 `rust@<version>` 参数继承时则不会生效。若要关闭从其他配置继承的启用状态，请设置
`mr_boxington = false` in the project's Rust entry.

An explicit [`[wrappers.cargo]`](/dev-tools/shims.html#command-wrappers) takes
precedence over the option. When Rust is managed outside mise, configure that
wrapper directly.

## How mise installs Rust

mise downloads `rustup-init` from `sh.rustup.rs` (`win.rustup.rs` on Windows)
when rustup is not set up, then runs `rustup toolchain install` with the
configured profile, components and targets. The toolchains live in
`RUSTUP_HOME`, not in mise's installs directory; mise keeps a link there to
track the version. When the toolchain is already installed, `mise install`
still adds missing configured components and targets, and the components of
its `minimal` or `default` profile, such as `cargo`, `rustc` and the host's
`rust-std`.
[`rust.default_host`](/lang/rust.html#rust.default_host) sets the host triple passed to
`rustup-init`.

An installed plugin named `rust` takes precedence over the built-in
installer. If mise behaves differently from this page, check
[`mise plugins ls`](/cli/plugins/ls.html) and see
[selecting another implementation](/core-tools.html#selecting-another-implementation).

## Tool options

### `components`

要安装的组件，可以是数组或逗号分隔的字符串。运行 `mise exec -- rustup component list` 可查看工具链提供的组件。

```toml [mise.toml]
[tools]
rust = { version = "1.99", components = ["rust-src", "llvm-tools"] }
```

### `profile`

要安装的 rustup 方案：

- `minimal`：`rustc`、`rust-std` 和 `cargo`
- `default`：在 minimal 方案基础上增加 `rust-docs`、`rustfmt` 和 `clippy`
- `complete`：安装 rustup 提供的所有组件；该方案包含元数据中曾发布的每个组件，几乎总会失败

未设置时，mise 会使用 rustup 配置的方案；可通过 `rustup show profile` 查看。

```toml [mise.toml]
[tools]
rust = { version = "1.99", profile = "minimal" }
```

### `targets`

交叉编译所需的平台，可以是数组或逗号分隔的字符串：

```toml [mise.toml]
[tools]
rust = {
  version = "1.99",
  targets = ["wasm32-unknown-unknown", "thumbv7em-none-eabi"],
}
```

### `mr_boxington`

通过 Mr Boxington 运行 Cargo。详见[使用 Mr Boxington 缓存 Cargo 构建](#share-cargo-builds-with-mr-boxington)。

### `install_env`

为 `rustup-init` 和 `rustup toolchain install` 设置环境变量。工具链由 rustup 自行下载，因此 rustup 会读取这些变量，例如通过 `RUSTUP_DIST_SERVER` 设置镜像：

```toml [mise.toml]
[tools]
rust = { version = "latest", install_env = { RUSTUP_DIST_SERVER = "https://rust-mirror.example.com" } }
```

其他通用选项请参阅[工具选项](/dev-tools/tool-options.html)。

## 设置 {#settings}

<script setup>
import Settings from '/components/settings.vue';
</script>
<Settings child="rust" :level="3" />
