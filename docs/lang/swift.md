---
description: "通过 mise 在 macOS 和 Linux 上安装 swift.org Swift 工具链，并为各项目选择版本。"
---

# Swift

mise installs the [Swift](https://swift.org/) toolchains published on
swift.org for macOS and Linux. Windows is not supported.

## Quick start

`mise.toml` 中已经有 Swift？请先[审阅检出副本](/learn/join.html)，再运行 `mise install` 并用 `mise ls --current swift` 检查结果。添加或更改版本请求时才需要 `mise use`。

安装当前项目的 Swift 并检查所选工具链：

```sh
mise use swift@6
mise exec -- swift --version
```

Use `mise use -g swift@6` for a personal default. In an existing Swift package
with a `Package.swift`, run `mise exec -- swift build` to build it.

## 在编辑器和 CI 中运行项目检查 {#project-checks}

对于有测试目标的 Swift 软件包，请将以下 `mise.toml` 放在项目根目录。

```toml
[tools]
swift = "6"

[tasks.test]
run = "swift test"
```

运行 `mise run test` 并确认执行的是预期的测试套件。在 [CI](/continuous-integration.html) 中，运行该任务前要安装相同的工具和项目依赖。要核对[编辑器设置](/ide-integration.html#diagnose-an-editor-mismatch)，请在项目根目录运行 `mise which swift`。

将 `mise exec -- swift --version` 的输出与 [Xcode](/ide-integration.html#xcode) 中选定的工具链对照。

## Choosing a version

在项目的日常使用中，[锁定或已安装的匹配项](/dev-tools/versions.html#how-requests-resolve)可以满足请求。重新查询时，`swift@6` 会选择最新的 6.x 发行版，`swift@6.4.0` 会选择指定版本，`swift@latest` 会选择最新发行版。用 `mise ls-remote swift` 列出可用版本。完整语法请参阅[版本请求](/dev-tools/versions.html)。

## Version files

要读取 `.swift-version`，请为 Swift 启用版本文件：

```sh
mise settings add idiomatic_version_file_enable_tools swift
```

此命令会修改全局配置。添加 `--local` 可改为在项目的 `mise.toml` 中启用。另请参阅[惯用版本文件](/dev-tools/versions.html#idiomatic-version-files)。

## Linux distributions

swift.org publishes Linux builds for specific releases of a few distribution
families: Ubuntu, Debian, Fedora, Amazon Linux and Red Hat UBI. mise picks the
build for your distribution's release, or the nearest older release in the
same family. If the family only has builds for newer releases, mise warns and
uses the oldest of them. If your family has no build at all, as on Arch Linux,
mise warns and installs the UBI build. Set [`swift.platform`](/lang/swift.html#swift.platform), for example
to `ubuntu24.04`, to choose a build explicitly. Every build links against
glibc, so musl systems such as Alpine are not supported.

`mise.lock` records which distribution build an entry describes, so an entry
written on Ubuntu does not apply on a Fedora machine, which installs the Fedora
build instead.

## How mise installs Swift

mise 从 `download.swift.org` 下载工具链。在 Linux 上，它先验证归档的 OpenPGP 签名（[`swift.gpg_verify`](/lang/swift.html#swift.gpg_verify)），核对签名归档对应的发行版和构建是否与请求一致，再进行解包。在 macOS 上，它使用 `pkgutil` 将 swift.org 的安装包解到 mise 的安装目录，这套工具链独立于 Xcode 自带的 Swift。随后 mise 将 `swift*` 和 `sourcekit*` 可执行文件链接到安装的 `bin` 目录，并运行 `swift --version` 检查。mise 不设置 Swift 环境变量。

## Troubleshooting

An installed plugin named `swift` takes precedence over the built-in
installer. If mise behaves differently from this page, check
[`mise plugins ls`](/cli/plugins/ls.html) and see
[selecting another implementation](/core-tools.html#selecting-another-implementation).

### Missing shared libraries {#when-no-build-matches-your-distribution}

A build made for another distribution can ask for libraries under names your
distribution does not use. Arch Linux, for example, ships only the
wide-character ncurses (`libncursesw.so.6`), while the UBI build asks for
`libncurses.so.6`. The install then fails at the `swift --version` check, and
mise lists the libraries it could not find:

```text
this swift build needs shared libraries missing from this host: libform.so.6, libncurses.so.6, libpanel.so.6 (point LD_LIBRARY_PATH at them with install_env)
```

When the names differ but the libraries are compatible, create a directory of
aliases:

```sh
mkdir -p ~/.local/lib/curses-compat
ln -sf /usr/lib/libncursesw.so.6 ~/.local/lib/curses-compat/libncurses.so.6
ln -sf /usr/lib/libformw.so.6 ~/.local/lib/curses-compat/libform.so.6
ln -sf /usr/lib/libpanelw.so.6 ~/.local/lib/curses-compat/libpanel.so.6
```

Point the install at it with [`install_env`](/lang/swift.html#install-env), and point the
installed toolchain at it with `[env]`:

```toml [mise.toml]
[tools]
swift = { version = "6.4", install_env = { LD_LIBRARY_PATH = "{{env.HOME}}/.local/lib/curses-compat" } }

[env]
LD_LIBRARY_PATH = "{{env.HOME}}/.local/lib/curses-compat"
```

Alias a library only when the versions are compatible. If your distribution
lacks the library entirely, install it.

## Tool options

### `install_env`

Sets environment variables for the `swift --version` check mise runs after
installing, for `pkgutil` on macOS, and for `postinstall` commands. It does not
affect the download. Its main use is the library workaround in
[Missing shared libraries](#when-no-build-matches-your-distribution). Other
generic options are described in [tool options](/dev-tools/tool-options.html).

## Further reading

- [A mise guide for Swift developers](https://tuist.dev/blog/2025/02/04/mise),
  from Tuist

## 设置 {#settings}

<script setup>
import Settings from '/components/settings.vue';
</script>
<Settings child="swift" :level="3" />
