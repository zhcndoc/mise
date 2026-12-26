---
description: "通过 mise.toml 使用 apk 安装和升级 Alpine Linux 软件包，涵盖版本固定和非 root 用户的提权行为。"
---

# Alpine 软件包（apk）

`apk` 管理器使用 `apk` 在 Alpine Linux 和其他基于 apk 的发行版（如 Wolfi）上安装和升级软件包。以 root 身份运行时（大多数 Alpine 容器均如此），mise 直接运行 `apk`，否则使用 `sudo` 提权（回退到 `run0` 或 `doas`，参见 [root 权限和 sudo](/bootstrap/packages/#sudo)）。

```toml
[bootstrap.packages]
"apk:build-base" = "latest"
"apk:git" = "latest"
"apk:zlib-dev" = "1.3.1-r2" # version pin
```

```sh
mise bootstrap packages status
mise bootstrap packages apply --manager apk --dry-run
mise bootstrap packages apply --manager apk
```

## Prerequisites

The manager is available on Linux when `apk` is on `PATH`. On other machines,
its entries show as [`skipped`](/bootstrap/packages/#choose-platforms).

mise 不会修改 `/etc/apk/repositories`，也不会启用 `community` 或 `edge` 仓库。声明来自其他仓库的软件包前，请先在主机上启用相应仓库（或通过[系统文件](/bootstrap/files.html)单独管理 `/etc/apk/repositories`）。

如果 Alpine 容器中以非 root 用户运行且没有 `sudo`，请安装 `doas` 或配置 [`system_packages.elevate_with`](/configuration/settings.html#system_packages.elevate_with)，以便 mise 为 `apk` 命令提权。

## Package names

请使用 `apk add` 接受的完整包名，区分大小写，例如 `build-base` 或 `zlib-dev`。运行 `apk search <name>` 可查找软件包。mise 使用 `apk info -e -v` 检查安装状态，该命令按确切包名查找，不匹配虚拟包。

## 版本固定

mise 将固定版本以 `name=version` 的形式传给 `apk`，并按字符串完全相等的方式检查已安装版本。如果已安装的版本不同，`mise bootstrap packages status` 会显示 `version mismatch`，`apply` 则会运行 `apk add -- name=version` 安装固定版本。

上面的 `1.3.1-r2` 只是示例。请在目标机器上运行 `apk policy zlib-dev`，列出已启用仓库提供的版本。即使固定了版本，也无法安装这些仓库中已经不存在的版本，mise 不会添加旧版 Alpine 仓库。

## What mise runs

| Operation                       | Command                                                |
| ------------------------------- | ------------------------------------------------------ |
| Check installed state (no sudo) | `apk info -e -v <packages>`                            |
| Install                         | `apk add -- <packages>`                                |
| `apply --update`                | `apk add --update-cache -- <packages>`                 |
| Upgrade                         | `apk upgrade --available --update-cache -- <packages>` |

如果缺少任一请求的软件包，`apk info -e -v` 会以非零状态退出，但仍会打印已安装包的版本。mise 会解析标准输出以识别已安装的软件包，只有标准错误中出现 `not found` 以外的错误才会失败。

不加 `--update` 时，`apk add` 会使用本地仓库索引缓存。如果新的 Alpine 容器尚未填充 `/var/cache/apk` 中的索引，请传入 `--update`（或先运行 `apk update`）。

## 升级 {#upgrade}

`mise bootstrap packages upgrade --manager apk` 会刷新仓库索引，并对配置中已安装的 `apk:` 软件包运行 `apk upgrade --available --update-cache`。缺失的软件包将被跳过并发出警告，请运行 `apply` 安装。

固定版本的条目以 `name=version` 形式传入，因此只要已启用的仓库提供该版本，`apk` 就会保持或切换到该版本。

## 移除、导入和清理 {#remove-packages}

`apk` 不支持声明式移除（`state = "absent"`）、`import` 或 `prune`：

- 声明 `"apk:<name>" = { state = "absent" }` 时，`mise bootstrap packages status` 会报告 `unexpectedly installed`。对整个配置执行 `apply` 时会发出警告并跳过该条目，使用 `--manager apk` 限定范围时则会失败。
- 从 `mise.toml` 中删除条目会保留已安装的包，请自行运行 `apk del <package>`。
- `mise bootstrap packages import` 和 `mise bootstrap packages prune` 均不支持 `apk`。

## OCI 镜像 {#oci-images}

在 Alpine 或 Wolfi 基础镜像上构建镜像时，[`mise oci`](/dev-tools/mise-oci.html) 也会读取 `[bootstrap.packages]` 中的 `apk:` 条目。这要求使用 Linux 主机，`PATH` 中有 `apk`，且 mise 以 root 身份运行。构建 OCI 镜像时不会通过 `sudo` 或 `doas` 提权。请勿在同一 OCI 镜像配置中混用 `apk:` 和 `apt:` 条目。
