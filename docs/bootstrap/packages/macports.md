---
description: "通过 mise.toml 声明要在 macOS 上用 port 安装或移除的 MacPorts port。"
---

# MacPorts（macports）

`macports` 管理器在 macOS 上通过 `port` 安装和移除 [MacPorts](https://www.macports.org/) port。mise 以普通用户运行时，默认通过 [sudo](/bootstrap/packages/#sudo) 运行 `port`。

```toml
[bootstrap.packages]
"macports:git" = "latest"
"macports:ripgrep" = "latest"
"macports:bc" = { state = "absent" }
```

```sh
mise bootstrap packages apply --manager macports --dry-run
mise bootstrap packages apply --manager macports
```

## 前置条件 {#prerequisites}

在 macOS 上，如果 `PATH` 中有 `port` 或 `/opt/local/bin/port` 存在，该管理器就可用。MacPorts 安装程序只在 shell 配置中将该目录加入 `PATH`，因此 mise 也会直接在该位置查找。在其他机器上，相关条目会显示 [`skipped`](/bootstrap/packages/#choose-platforms)，而 `apply --manager macports` 会以 `macports is not available` 失败。

在新 Mac 上设置 MacPorts 时，请在 [`pre-packages` 钩子](/bootstrap.html#hooks)中运行 [MacPorts 安装包](https://www.macports.org/install.php)。

`macports` 不在[无前缀软件包](/bootstrap/packages/#unprefixed-packages)的默认选择顺序中。要让它管理这类软件包，请将它加入 [`system_packages.prefer`](/configuration/settings.html#system_packages.prefer)。

## 软件包名称 {#package-names}

使用 `git`、`py312-numpy` 等 port 名称，名称不区分大小写。`port` 没有 `--` 分隔符，且会将参数解析为选项、变体（`+name`）、版本选择器（`@1.0`）、通配模式或伪 port（例如 `outdated`）。因此，mise 会在运行 `port` 前拒绝任何常规 port 名称之外的输入。需要特定变体时，请自行安装。

## 固定版本 {#version-pins}

ports 树只包含各 port 当前的 Portfile，因此 mise 无法安装旧版本。固定版本会与当前启用的安装版本比较，可以写为版本（`2.47.0`）、`version_revision`（`2.47.0_1`）或带变体的完整规格（`2.47.0_1+perl5_34`）。不匹配的固定版本会在 `status` 中显示。`apply` 会发出警告并跳过含固定版本的条目。

## mise 会运行的命令 {#what-mise-runs}

| 操作 | 命令 |
| ------------------------------- | ---------------------------------------------- |
| 检查安装状态（无需 sudo） | `port -q installed <ports>` |
| 安装 | `port -N install <ports>` |
| `apply --update` | 安装前运行 `port -N sync` |
| 升级 | 先运行 `port -N sync`，再运行 `port -N upgrade <ports>` |
| 移除 | `port -N uninstall <port> @<active version>` |

遇到需要确认的情况时，`-N` 会使 `port` 直接失败。`sync` 只刷新 ports 树。mise 不会运行 `port selfupdate`，因此不会升级 MacPorts 本身。

只有当前启用的 port 版本才会被视为已安装。已安装但未启用的 port 会被报告为缺失，`port install` 会重新启用它。

## 移除软件包 {#remove-packages}

```toml
[bootstrap.packages]
"macports:bc" = { state = "absent" }
```

对于已安装的 port，`apply` 会运行 `port -N uninstall <port> @<version>` 并指定当前启用的版本，避免升级遗留的停用版本造成歧义。如果还有其他已安装的 port 依赖它，`port` 会拒绝卸载，mise 会报告该错误。mise 不会传入 `--follow-dependents`。
