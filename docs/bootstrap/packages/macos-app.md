---
description: "通过供应商下载或 Homebrew cask 安装 macOS 应用，使用校验和验证下载，无需写入 Homebrew 前缀。"
---

# 无需 Homebrew 的 macOS 应用安装（macos-app） {#macos-apps-without-homebrew-macos-app}

`macos-app` 管理器将应用包安装到 `/Applications`，并在 mise 的状态目录中保存安装记录。它无需 `brew` 二进制文件，也不会写入 Homebrew 前缀。

下载有两种来源：

- [官方 Homebrew cask](#install-from-a-homebrew-cask)，用于获取当前版本、URL 和校验和。
- [自行声明的下载](#declare-a-download)，适用于没有 cask 的供应商应用或内部应用。

如果希望由 Homebrew 管理应用，请优先使用 [`brew-cask`](/bootstrap/packages/brew-cask.html)。如果 Homebrew 前缀属于其他用户（例如共享 Mac 上的另一个账户），可在 `macos-app` 中声明 cask。

## 从 Homebrew cask 安装 {#install-from-a-homebrew-cask}

将 `cask` 设为官方 cask 标识：

```toml
[bootstrap.packages]
"macos-app:figma" = { cask = "figma", os = "macos" }
```

mise 从 Homebrew 的 cask 索引获取当前版本、下载地址及校验和，验证下载后仅安装 cask 中的应用包。该 cask 必须满足以下条件：

- 来自官方索引，`owner/tap/name` 等 tap cask 会被拒绝。
- 只安装应用包，不包含 pkg 安装程序、命令行二进制文件、字体或安装脚本。
- 提供下载的校验和，且不依赖其他 cask 或 formula。

mise 会拒绝不符合这些规则的 cask 并说明原因，这类 cask 可以通过 `brew-cask` 安装。Homebrew 只公布 cask 的当前版本，因此设置 `cask` 时不能同时设置 `version`、`url`、`sha256` 或 `artifact`。

更新方式与 `brew-cask` 一致。`mise bootstrap packages apply` 会在应用缺失时安装 cask 的当前版本，已安装时跳过。cask 的当前版本与已安装版本不同时，`mise bootstrap packages upgrade` 会安装当前版本。cask 标记为自动更新的应用只有在已安装的应用包版本较旧且应用未运行时才会被替换。mise 会跳过 cask 中的卸载与 zap 步骤，详见[移除应用](#remove-an-app)。

## Declare a download

Add a table with all four required fields. This example uses a placeholder URL
and checksum; replace both with the values for your app:

```toml
[bootstrap.packages."macos-app:example"]
version = "1.2.3"
url = "https://example.com/Example-{{version}}-arm64.dmg"
sha256 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
artifact = "Example.app"
os = "macos/arm64"
```

| Field      | Meaning                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`  | The release to install. `"latest"` is not accepted.                                                                                            |
| `url`      | The archive to download. <code v-pre>{{version}}</code> is replaced with `version`. A `.git` URL is rejected, because a clone has no checksum. |
| `sha256`   | The archive's SHA-256 checksum, as 64 hexadecimal characters. Homebrew's `no_check` is not accepted.                                           |
| `artifact` | The app bundle to install from the archive, such as `Example.app`.                                                                             |

The archive can be a `.dmg`, `.zip`, or tar archive containing the app bundle.
`macos-app` does not install pkg installers, command-line binaries, or fonts.

Choose the download for your Mac's architecture. The optional `os` selector in
the example limits the entry to Apple Silicon. mise warns about a URL that is
not HTTPS, and still verifies its checksum.

If an entry is missing a field or has an invalid one, mise warns and skips it,
on every platform, so a shared config reports the mistake wherever it is read.

## Install

Preview and install the declared app:

```sh
mise bootstrap packages apply macos-app:example --dry-run
mise bootstrap packages apply macos-app:example
```

mise downloads the archive, checks its checksum, and installs the app into
`/Applications`. To use another directory, set
[`MISE_BREW_CASK_OPT_APPDIR`](/bootstrap/packages/brew-cask.html#overriding-the-application-directory).
mise keeps its install records in its state directory, separate from Homebrew's
Caskroom.

Naming `macos-app:<name>` on the command line installs the declaration from your
config; the declaration must exist.

## Adopt an existing app

If the destination already holds an app that this entry did not install, mise
refuses to install over it. To take over an identical app without replacing its
bundle, add `adopt = true` to the declaration:

```toml
[bootstrap.packages."macos-app:example"]
version = "1.2.3"
url = "https://example.com/Example-{{version}}-arm64.dmg"
sha256 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
artifact = "Example.app"
adopt = true
```

mise compares the installed bundle with the download. If they differ, adoption
fails and leaves the existing app untouched; remove the app first to install a
different build. Keeping the bundle in place avoids the
[loss of privacy permissions](/bootstrap/packages/brew-cask.html#macos-privacy-security-tcc)
that a replacement can cause. The `[bootstrap.brew] adopt` default does not
apply to `macos-app`.

After adoption, mise treats the app as its own and replaces it when you update
the declaration. If Homebrew or another tool also manages the app, stop
managing it there first, or both overwrite the same bundle.

An interrupted install that left an app without a completed record also needs
`adopt = true`. Changing `artifact` or the app directory makes mise check the
new location the same way. An app that appears at the destination while mise
is preparing its own copy is also refused and left untouched:

```text
macos-app: '/Applications/Example.app' was created by something else while this
app was being staged; it was left untouched
```

A dry run warns about an existing app it does not own, but cannot tell whether
adoption succeeds, because it has not downloaded the archive to compare.

## 更新声明的下载 {#update-a-declared-app}

For each new release, change `version` and `sha256`, and change `url` if it
does not use <code v-pre>{{version}}</code> or the vendor changed its URL
format. Then run:

```sh
mise bootstrap packages apply macos-app:example
```

`mise bootstrap packages upgrade` also installs the newly declared version when
the app is already installed. With an unchanged declaration and a matching
installed version, there is nothing to update.

## Remove an app

`macos-app` does not support `state = "absent"` or `prune`. Deleting the entry
leaves the app installed; delete the app bundle yourself.
