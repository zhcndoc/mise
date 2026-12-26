---
description: "在 mise.toml 中声明 Arch User Repository 软件包，并通过 yay 或 paru 助手安装。"
---

# Arch User Repository（AUR）软件包

The `aur` manager builds and installs packages from the
[Arch User Repository](https://aur.archlinux.org/) with the `yay` or `paru`
helper. For packages from the official Arch repositories, use
[`pacman`](/bootstrap/packages/pacman.html).

```toml
[bootstrap.packages]
"aur:google-chrome" = "latest"
"aur:visual-studio-code-bin" = "latest"
```

```sh
mise bootstrap packages apply --manager aur --dry-run
mise bootstrap packages apply --manager aur
```

::: warning Review AUR packages before installing
AUR packages are user-submitted build scripts that Arch does not review. A
malicious PKGBUILD runs code as your user while it builds. mise runs the helper
with `--noconfirm`, so the helper does not stop to show you the PKGBUILD or its
diff. Read it yourself, for example on aur.archlinux.org, before the first
install and before each upgrade.
:::

## Prerequisites

Install a working AUR helper and `base-devel` first. The manager is available
on Linux when `pacman` and either `yay` or `paru` are on `PATH`. mise uses
`yay` if it is on `PATH`, otherwise `paru`.

Run mise as a regular user, not root. The helper builds as your user and calls
sudo itself to install the result, so mise refuses to run it as root, and it
needs the same [sudo access](/bootstrap/packages/#sudo) as the other Linux
managers.

## Package names

Use the AUR package name, such as `visual-studio-code-bin`. Status uses
`pacman -Qm`, so only packages that are in none of your configured pacman
repositories count, including an AUR package that provides the requested name.
A package with the same name from any configured repository, official or
third-party, does not satisfy an `aur:` entry, and installing the entry
replaces it.

## Version pins

AUR helpers always build the current PKGBUILD, so mise cannot install a pinned
version. A pinned entry shows as `version mismatch` while another version is
installed, and `apply` skips it with a warning. Use `"latest"`.

## What mise runs

| Operation                       | Command                                              |
| ------------------------------- | ---------------------------------------------------- |
| Check installed state (no sudo) | `pacman -Qm`                                         |
| Install                         | `yay -S --aur --noconfirm -- <packages>` (or `paru`) |
| `apply --update`                | Adds `--refresh` to the helper command               |
| Upgrade                         | `yay -S --aur --noconfirm --refresh -- <packages>`   |

启用 [`system_packages.pacman_full_upgrade`](/configuration/settings.html#system_packages.pacman_full_upgrade) 后，`apply --update` 和 `upgrade` 会先运行 `sudo pacman -Syu --noconfirm`，再运行不带 `--refresh` 的辅助程序。mise 不使用辅助程序自带的 `-Syu`，因为这样还会升级未配置的 AUR 软件包。参见[全系统升级](/bootstrap/packages/pacman.html#full-upgrade)。

`upgrade` rebuilds only the configured AUR packages that are installed, not
every foreign package on the machine. The helper can still install
dependencies while it builds them. A dry run prints the helper command; it does
not fetch or review the PKGBUILD for you.

## Remove packages

删除条目会保留已安装的软件包，不支持 `state = "absent"`。要移除所有未声明的外部软件包，参见[清理](#prune)。

## 清理未声明的软件包 {#prune}

```sh
mise bootstrap packages prune --manager aur --dry-run
mise bootstrap packages prune --manager aur
```

清理会移除没有任何保留理由的外部软件包（`pacman -Qm`），包括你自行安装的 AUR 包、从本地 `PKGBUILD` 构建的包，以及所在仓库已不再配置的包。如果 pacman 报告同步数据库缺失或不可读，清理会拒绝执行，因为这会导致该仓库的包被误判为外部包。清理从不移除仓库中的包，保留规则与 [pacman 清理](/bootstrap/packages/pacman.html#prune)相同。
