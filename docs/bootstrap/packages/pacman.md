---
description: "在 mise.toml 中声明 Arch Linux 软件包，并通过 pacman 安装或移除。"
---

# Arch Linux 软件包（pacman）

The `pacman` manager installs and removes packages on Arch Linux, Manjaro,
EndeavourOS, and other Arch-based distributions. It uses
[sudo](/bootstrap/packages/#sudo) when mise is not running as root. For AUR
packages, use [`aur`](/bootstrap/packages/aur.html).

```toml
[bootstrap.packages]
"pacman:openssl" = "latest"
"pacman:base-devel" = "latest"
"pacman:libreoffice-fresh" = { state = "absent" }
```

```sh
mise bootstrap packages apply --manager pacman --dry-run
mise bootstrap packages apply --manager pacman
```

## Prerequisites

在 Linux 上，只有 `PATH` 中能找到 `pacman` 时，此管理器才可用。其他机器上的条目会显示为 [`skipped`](/bootstrap/packages/#choose-platforms)。如果 `/var/lib/pacman/sync` 下没有软件包数据库（如新建容器），mise 会在安装前运行 `pacman -Sy`，启用[全系统升级](#full-upgrade)时则运行 `pacman -Syu`。

## Package names

Use the package name as `pacman -S` takes it, from any configured
repository. An installed package that provides the requested name counts as
installed.

## Version pins

Arch repositories carry only the current version of each package, so mise
cannot install a pin. A pinned entry shows as `version mismatch` while another
version is installed, and `apply` skips it with a warning.

## What mise runs

| Operation                       | Command                                                           |
| ------------------------------- | ----------------------------------------------------------------- |
| Check installed state (no sudo) | `pacman -Q` and `pacman -T`                                       |
| Install                         | `pacman -S --noconfirm --needed -- <packages>`                    |
| `apply --update`                | `pacman -Sy` first                                                |
| Upgrade                         | `pacman -Sy`, then `pacman -S --noconfirm --needed -- <packages>` |
| Remove                          | `pacman -R --noconfirm -- <packages>`                             |

### `apply --update` 属于部分升级 {#apply-update-is-a-partial-upgrade}

`mise bootstrap packages apply --update` 会先运行 `pacman -Sy`，然后安装缺失的软件包。这属于 Arch 不支持的[部分升级](https://wiki.archlinux.org/title/System_maintenance#Partial_upgrades_are_unsupported)，因为新软件包可能需要比系统现有版本更新的库。请开启[全系统升级](#full-upgrade)来避免这种情况。

## 全系统升级 {#full-upgrade}

```toml
[settings]
system_packages.pacman_full_upgrade = true
```

启用 [`system_packages.pacman_full_upgrade`](/configuration/settings.html#system_packages.pacman_full_upgrade) 后，凡是原本会运行 `pacman -Sy` 的地方，mise 都会改为运行 `pacman -Syu --noconfirm`：

| Operation                     | Command                                                      |
| ----------------------------- | ------------------------------------------------------------ |
| `apply --update` | `pacman -Syu --noconfirm`，然后安装缺失的软件包 |
| `upgrade`                     | `pacman -Syu --noconfirm`                                    |
| 尚无数据库时执行 `apply` | `pacman -Syu --noconfirm`，然后安装缺失的软件包 |

这会升级系统上的所有仓库包，包括未在配置中指定的包。每次运行 mise 最多升级一次。请注意以下几点：

- 在有人值守且未传入 `--yes` 的情况下，mise 会在升级系统前询问。拒绝后将跳过升级，直接安装软件包，不刷新数据库（在尚无数据库的容器上，安装会失败）。
- `apply --update` 只在缺少软件包时才会执行系统升级。如果已全部安装，mise 不会执行任何操作。要升级系统，请使用 `upgrade`。
- `upgrade` 也只会在至少已安装一个配置中的 `pacman:` 或 `aur:` 包时升级系统。
- `--noconfirm` 会对所有问题采用 pacman 的默认回答。如果升级需要作出默认回答为否的决定，例如移除冲突的软件包，pacman 就会停止。此时请自行运行 `sudo pacman -Syu`。
- 不会升级 `IgnorePkg` 中的软件包。
- 升级会单独执行一条 `sudo pacman` 命令。如果 sudo 只允许特定命令，有权运行 AUR 辅助程序但无权执行此命令的用户就无法升级。请自行升级系统并保持此设置关闭。
- 从仓库初始化时可能会启动第二个 mise 进程，它可能会再次执行升级。
- [`aur:` 软件包](/bootstrap/packages/aur.html)也会触发相同的仓库升级，但 mise 不会升级未配置的 AUR 包。

## Upgrade

如果未开启[全系统升级](#full-upgrade)，`mise bootstrap packages upgrade` 会刷新软件包数据库并仅升级已配置的包。这属于 Arch 不支持的[部分升级](https://wiki.archlinux.org/title/System_maintenance#Partial_upgrades_are_unsupported)。请开启该设置，或自行运行 `sudo pacman -Syu` 让所有软件包保持最新。只有在能接受此风险时，才应在关闭该设置的情况下使用 `upgrade`。如果已有软件包提供了条目所需的名称，就会跳过该条目，避免替换提供它的包。

## Remove packages

An entry with `state = "absent"` is removed with `pacman -R --noconfirm`. This
works for packages from any configured repository. mise does not cascade the
removal or remove orphaned dependencies, so pacman refuses to remove a package
that another installed package still needs.

## 清理未声明的软件包 {#prune}

删除 `pacman:` 条目会保留已安装的软件包。[`mise bootstrap packages prune --manager pacman`](/cli/bootstrap/packages/prune.html) 会移除所有无须保留的 pacman 仓库包，包括你自行安装的包。务必先预览：

```sh
mise bootstrap packages prune --manager pacman --dry-run
mise bootstrap packages prune --manager pacman
```

满足以下任一条件就会保留软件包：

- 当前配置或 mise 跟踪的可信配置在 `pacman:` 或 `aur:` 下通过包名、该包提供的名称或组声明了它
- 它列在 [`system_packages.pacman_keep_files`](/configuration/settings.html#system_packages.pacman_keep_files) 文件中
- 它是 `base`、`pacman`、`sudo`、`mise`、`yay`、`paru` 或已安装的内核
- 它是外部包（来自 AUR 或本地构建），请用 [`--manager aur`](/bootstrap/packages/aur.html#prune) 清理这类包
- 某个保留的包依赖它，或将它列为可选依赖

请先清理 `aur`，移除外部包后，只有外部包需要的仓库包才能移除。

mise 无法判断系统启动或登录还需要哪些组件，例如引导加载程序、固件、微码或网络工具。请在确认前声明这些包，或将其列在保留文件中。`pacman -Qqen` 会打印你显式安装的仓库包，可用作初始清单。

各配置单独读取，因此某个项目中的 `state = "absent"` 条目不会移除其他项目声明的包。如果跟踪的配置因不受信任或解析失败等原因无法读取，清理就会失败。安全模式会忽略项目配置中的声明，因此清理也会失败。

与 `brew` 不同，清理不会在没有终端可供询问时直接继续。此时除非传入 `--yes` 或已开启 [`yes`](/configuration/settings.html#yes) 设置（如 CI 环境），否则就会失败。清理会通过一次 `pacman -R` 移除所有选中的包，将已修改的配置文件另存为 `.pacsave`。

如果发行版有自己的软件包清单，请保留该清单：

```toml
[settings]
system_packages.pacman_keep_files = ["/usr/share/omarchy/install/omarchy-base.packages"]
```
