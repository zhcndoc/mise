---
description: "从 crates.io 或 Git 安装 Rust 命令行工具，可使用预编译二进制文件或通过 Cargo 构建。"
---

# cargo 后端

The `cargo` backend installs Rust command-line tools from
[crates.io](https://crates.io/) or a Git repository. It downloads a prebuilt
binary when cargo-binstall can find one and builds the crate with Cargo
otherwise. It is for executables; add library crates to your project with
`cargo add`.

## Requirements

<span id="dependencies"></span>

Install Rust so mise can run `cargo install`. To skip compiling for crates that
publish prebuilt binaries, add cargo-binstall too:

```sh
mise use -g rust cargo-binstall
```

When `rust`, `cargo-binstall` or `sccache` is in your config, mise installs it
before your Cargo tools. Source builds also need a linker and any native
libraries the crate uses.

## 用法

在当前项目中同时声明 Rust 和 eza：

```sh
mise use rust@stable cargo:eza
mise exec -- eza --version
```

This records both tools in `mise.toml`. Add `-g` to `mise use` for your global
config.

```toml
[tools]
rust = "stable"
"cargo:eza" = "latest"
```

Run `mise ls-remote cargo:eza` to list releases, and pin one with
`mise use cargo:eza@0.23.5`.

### Install from Git {#using-git}

Give a Git repository URL, or `owner/repo` for GitHub, and pick a tag, branch
or commit as the version. Quote the argument:

```sh
mise use 'cargo:https://github.com/eza-community/eza@tag:v0.23.5'
mise use 'cargo:eza-community/eza@branch:main'
mise use 'cargo:eza-community/eza@rev:<commit>'
```

mise runs `cargo install --git` with the matching `--tag`, `--branch` or
`--rev`. A Git source lists only `HEAD` as a version, so `latest`, or no
version at all, installs the default branch.

对于私有仓库，请将凭据保存在 Git credential helper 中，而不是 URL 里。mise 会在记录工具时移除 URL 凭据，但 cargo 会将收到的 `--git` URL（包括凭据）写入安装目录中的 `.crates.toml`。

## How mise installs a crate

mise uses the first method that applies:

1. A Git source always builds with `cargo install --git`.
2. The `features` option, or `default-features = false`, needs a source build,
   so mise runs `cargo install`.
3. If [`cargo.binstall`](/dev-tools/backends/cargo.html#cargo.binstall) is on (the default) and
   `cargo-binstall` is installed through mise or on `PATH`, mise runs
   cargo-binstall with its compile strategy turned off. When cargo-binstall
   reports that no prebuilt binary exists (exit code 94), mise runs
   `cargo install` instead. Other cargo-binstall errors fail the install.
4. 如果未安装 cargo-binstall 且设置了 [`cargo.binstall_native = true`](/dev-tools/backends/cargo.html#cargo.binstall_native)，mise 会先尝试使用自带的预编译二进制安装器，找不到对应二进制文件时会运行 `cargo install`。该安装器仅读取 crates.io，所以在工具的 [`registry`](#registry) 选项或 [`cargo.registry_name`](/dev-tools/backends/cargo.html#cargo.registry_name) 指定其他注册表，或 Cargo 配置将 `registry.default`（或 `CARGO_REGISTRY_DEFAULT`）设为 `crates-io` 以外的注册表，或替换了 crates.io 源时，mise 会跳过该安装器。crate 的 `pkg-url` 必须是 `https` URL：`pkg-url` 使用其他协议时会通过 `cargo install` 构建 crate。你的 [`url_replacements`](/url-replacements.html) 仍适用于该 URL，将其重写为 `http` 的规则会通过 `http` 下载二进制文件。如果 crate 在 `package.metadata.binstall.signing` 中声明了 minisign 密钥，二进制文件的签名无法以该密钥验证时不会安装它，而会运行 `cargo install`。
5. Otherwise mise runs `cargo install`.

设置 [`cargo.binstall_only = true`](/dev-tools/backends/cargo.html#cargo.binstall_only) 后，无法安装预构建二进制文件时会直接失败，此时需要从源码构建的选项也会失败。Git 来源仍通过 `cargo install --git` 构建。若要始终从源码构建，请设置 `cargo.binstall = false`。预构建二进制文件不会应用你的 Cargo 构建配置，需要该配置时请关闭 binstall。

By default, mise also stops cargo-binstall from using the third-party
[cargo-quickinstall](https://github.com/cargo-bins/cargo-quickinstall) artifact
host, so it uses only artifacts published by the crate's authors. Set
[`cargo.binstall_quickinstall = true`](/dev-tools/backends/cargo.html#cargo.binstall_quickinstall) to allow
it. mise's own installer never uses quickinstall.

## Tool options

Set these on the tool's entry in `[tools]`, or inline, as in
`'cargo:eza[locked=false]'`. Options every backend accepts are described under
[tool options](/dev-tools/tool-options.html).

mise 会为每个已安装的版本记录 `features`、`default-features`、`bin`、`rename_exe`、`crate` 和 `locked`。更改其中一项将重新安装该版本，避免复用其他选项构建的文件。特性名称会被规范化，仅调整顺序或在字符串与数组之间切换不会触发重新安装。

| Option                     | Passed as               | Skips cargo-binstall |
| -------------------------- | ----------------------- | -------------------- |
| `features`                 | `--features`            | Yes                  |
| `default-features = false` | `--no-default-features` | Yes                  |
| `bin`                      | `--bin`                 | No                   |
| `crate`                    | the crate name          | No                   |
| `locked`                   | `--locked`              | No                   |

### `install_env`

Set environment variables for `cargo install` or `cargo-binstall`:

```toml
[tools]
"cargo:eza" = { version = "latest", install_env = { CARGO_NET_GIT_FETCH_WITH_CLI = "true" } }
```

### `features`

Enable crate features:

```toml
[tools]
"cargo:sqlx-cli" = { version = "latest", features = ["postgres", "rustls"] }
```

### `default-features`

Turn off the crate's default features:

```toml
[tools]
"cargo:cargo-edit" = { version = "latest", default-features = false }
```

### `bin`

Install one executable from a crate that has several:

```toml
[tools]
"cargo:sqlx-cli" = { version = "latest", bin = "sqlx" }
```

这里仅 `bin` 支持按平台指定。请在 `platforms.<os>-<arch>` 下设置，参见[行内或表语法](/dev-tools/tool-options.html#table-format)。

### `rename_exe`

重命名已安装的可执行文件，例如避免与 `PATH` 上的其他工具冲突：

```toml
[tools."cargo:https://github.com/Michael-F-Bryan/wit-lsp"]
version = "rev:c90addb21d37f2bd62a9474adca1dd8f6320d437"
crate = "wit-cli"
bin = "wit"
rename_exe = "wit-lsp"
```

如果 crate 安装多个可执行文件，可以像 [github 后端的 `rename_exe`](/dev-tools/backends/github.html#rename-exe) 一样，用表将文件名或通配模式映射到新名称。

### `crate`

Choose the crate to install from a Git repository that contains several, such
as a Cargo workspace:

```toml
[tools]
"cargo:https://github.com/astral-sh/ruff" = { version = "tag:0.6.0", crate = "ruff" }
```

### `locked`

Build with the crate's own `Cargo.lock` (`cargo install --locked`). This is the
default; set `false` to let Cargo resolve dependencies again:

```toml
[tools]
"cargo:eza" = { version = "latest", locked = false }
```

This is the crate's `Cargo.lock`, not [`mise.lock`](/dev-tools/mise-lock.html),
which records the version of the tool mise installed.

### `registry`

从与其他 crate 不同的注册表安装某个 crate。该值是 Cargo 配置中[备用注册表](https://doc.rust-lang.org/cargo/reference/registries.html#using-an-alternate-registry)的名称，会覆盖 [`cargo.registry_name`](/dev-tools/backends/cargo.html#cargo.registry_name)。当该设置指定其他注册表时，可通过 `crates-io` 从 crates.io 获取单个工具。

```toml
[settings]
cargo.registry_name = "mirror"

[tools]
"cargo:ripgrep" = "latest"                                # from mirror
"cargo:my-tool" = { version = "0.2", registry = "corp" }  # from corp
"cargo:eza" = { version = "latest", registry = "crates-io" }
```

在 `$CARGO_HOME/config.toml` 中定义每个注册表，或使用 `CARGO_REGISTRIES_<NAME>_INDEX`：

<!-- schema: skip -->

```toml
[registries.corp]
index = "sparse+https://cargo.example.com/index/"
```

mise 从稀疏索引列出版本。若注册表要求身份验证，mise 会发送取自 `CARGO_REGISTRIES_<NAME>_TOKEN` 或 `$CARGO_HOME/credentials.toml`（由 `cargo login --registry <name>` 写入）的令牌。它不会运行其他 Cargo 凭据提供程序。使用 Git 索引，或需要令牌的注册表未提供令牌时，mise 无法列出设有 `registry` 选项的工具版本，请请求 `"0.2.1"` 等确切版本。对于通过 `cargo.registry_name` 选择的注册表，这两种情况下的版本列表均取自 crates.io。

#### `mise.toml` 中的索引 URL {#index-url-in-misetoml}

若要像 `cargo install --index` 一样直接指定索引 URL，无须其他 Cargo 配置，可在工具的 [`install_env`](/dev-tools/backends/cargo.html#install-env) 中设置。此时注册表名称（这里是 `corp`）可以自行选择：

```toml
[tools."cargo:my-tool"]
version = "latest"
registry = "corp"
install_env = { CARGO_REGISTRIES_CORP_INDEX = "sparse+https://cargo.example.com/index/" }
```

如果注册表需要身份验证，Cargo 还需要凭据提供程序。要让它使用令牌，请在 `install_env` 中添加 `CARGO_REGISTRIES_CORP_CREDENTIAL_PROVIDER = "cargo:token"`。请勿将令牌写入 `mise.toml`，应在环境中设置 `CARGO_REGISTRIES_CORP_TOKEN` 或将其存入 `$CARGO_HOME/credentials.toml`。

这样还能区分使用同一注册表名称却指向不同索引的项目。设置 [`install_layout = "identity"`](/configuration/settings.html#install_layout) 后，`install_env` 会参与标识安装实例，因此各索引都有独立的安装实例。在 `[env]`、Shell 或 Cargo 配置文件中设置的索引不参与标识，因此仅这些设置不同的项目会共用一个安装实例。使用默认的 `legacy` 布局时，无论如何设置，每个工具版本都只保留一个安装实例。

## Settings

<script setup>
import Settings from '/components/settings.vue';
</script>
<Settings child="cargo" :level="3" />

## 故障排除

| Symptom                                                         | What to do                                                                                                                                 |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Compiler or linker error                                        | Read the first Cargo error and install the crate's native build dependencies. `features` always builds from source.                        |
| No executable installed                                         | The crate must have a binary target. Use `bin`, or `crate` for a Git workspace.                                                            |
| A prebuilt binary ignores your Cargo config                     | Set `cargo.binstall = false` to build locally.                                                                                             |
| `cargo-binstall cannot honor cargo install-only tool option(s)` | `cargo.binstall_only` is set and the tool uses `features` or `default-features = false`. Remove the option or unset `cargo.binstall_only`. |

Implementation: [`src/backend/cargo.rs`](https://github.com/jdx/mise/blob/main/src/backend/cargo.rs).
