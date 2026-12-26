---
description: "通过 mise.toml 使用 apt-get 安装和移除 Debian、Ubuntu 软件包及 apt 源，支持固定版本。"
---

# Debian 和 Ubuntu 软件包（apt）

`apt` 管理器通过 `apt-get` 在 Debian、Ubuntu 和其他基于 Debian 的发行版上安装和移除软件包。它用 `dpkg-query` 检查安装状态，mise 未以 root 身份运行时会使用 [sudo](/bootstrap/packages/#sudo)。

```toml
[bootstrap.packages]
"apt:libssl-dev" = "latest"
"apt:curl" = "8.5.0-2ubuntu10" # version pin
"apt:gcc:arm64" = "latest"     # architecture qualifier
"apt:telnet" = { state = "absent" }
```

```sh
mise bootstrap packages apply --manager apt --dry-run
mise bootstrap packages apply --manager apt
```

## 前置条件

在 `PATH` 中能找到 `apt-get` 的 Linux 系统上可以使用此管理器。在其他机器上，其条目会显示为[`skipped`](/bootstrap/packages/#choose-platforms)。

mise 会设置 `DEBIAN_FRONTEND=noninteractive`，因此 debconf 问题会采用默认答案。不过，直接从终端读取输入的软件包维护脚本仍可能提示用户。

## 软件包名称

请使用 `apt-get install` 所接受的软件包名称。追加 `:<arch>` 可指定体系结构，例如 `gcc:arm64`。机器的 dpkg 体系结构和 apt 源必须已提供该体系结构；此声明不会启用 multiarch。如需从其他仓库安装，请在[`[bootstrap.apt.sources]`](#sources) 中声明。

## 软件仓库与 PPA {#sources}

请在 `[bootstrap.apt.sources]` 中声明额外仓库。mise 会在安装或升级 `apt:` 软件包前添加这些仓库，因此软件包可以来自厂商仓库，或通过 PPA 安装较新版本：

```toml
[bootstrap.apt.sources]
git-core = { ppa = "git-core/ppa" }
fish = { ppa = "fish-shell/release-4" }

[bootstrap.apt.sources.docker]
uris = "https://download.docker.com/linux/ubuntu"
components = "stable"
key = "https://download.docker.com/linux/ubuntu/gpg"
fingerprint = "9DC8 5822 9FC7 DD38 854A E2D8 8D81 803C 0EBF CD88"

[bootstrap.packages]
"apt:git" = "latest"
"apt:fish" = "latest"
"apt:docker-ce-cli" = "latest"
```

对于每个软件源，mise 会写入 `/etc/apt/sources.list.d/mise-<name>.sources`，并将签名密钥嵌入 `Signed-By` 字段。apt 因此只对此仓库信任该密钥，删除文件即可同时移除两者。内嵌密钥需要 apt 2.4 或更高版本（Ubuntu 22.04、Debian 12）。名称可以包含字母、数字、`_`、`-` 和 `.`，且不能以 `.` 开头。

添加或更改源后，mise 会在安装前运行一次 `apt-get update`。在交互式终端中，与安装软件包一样，除非传入 `--yes`，否则 mise 在添加或更改任何源之前都会询问。如果 apt 无法获取某个源的列表，mise 会发出警告，并在下次应用时再次运行 `apt-get update`。

自动安装工具的[系统依赖项](/configuration/settings.html#system_deps)时，mise 只会在无需询问用户的情况下添加已声明的源。需要询问的安装会使用 `mise bootstrap` 已添加的源。

### PPA {#ppas}

`ppa` 条目采用 `owner/archive` 格式，`ppa:` 前缀可省略。mise 会根据 PPA 获取其他值，因此同一条目不能再设置 `uris`、`suites`、`components`、`architectures` 或 `key`。mise 从 Launchpad 读取 PPA 的签名密钥指纹，并从 `keyserver.ubuntu.com` 下载相应密钥。添加一个 `fingerprint` 可固定密钥并跳过 Launchpad 查询。若未指定指纹，mise 会在条目的源发生变更时重新下载密钥，例如条目改用另一个 PPA 时。

PPA 是为 Ubuntu 发行版构建的，因此 mise 只在 Ubuntu 以及在 `/etc/os-release` 中设置 `UBUNTU_CODENAME` 的发行版（如 Linux Mint）上添加它们。其他发行版会跳过 PPA，所以同一配置也能用于 Debian。

### 其他仓库 {#other-repositories}

其他仓库必须设置 `uris`、`key` 和 `fingerprint`：

| 字段            | 说明                                                                                                                    |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `uris`          | 仓库 URL，按软件厂商安装说明中提供的地址填写                                                                            |
| `suites`        | 默认为发行版代号，例如 `noble`；Linux Mint 等 Ubuntu 衍生版使用其 Ubuntu 基础版本的代号                                   |
| `components`    | 默认为 `main`；若 `suites` 是以 `/` 结尾的路径，则默认为空                                                              |
| `architectures` | 可选项；如果仓库只发布了部分体系结构的软件包，可设置为 `amd64` 等值                                                     |
| `key`           | 签名密钥的 http(s) URL；密钥可以是 ASCII 装甲格式或二进制格式                                                            |
| `fingerprint`   | 完整密钥指纹或指纹列表；空格会被忽略                                                                                    |

mise 只会保留下载内容中指纹与你所声明值相符的密钥；如果找不到匹配密钥则会失败。源文件中已有匹配密钥后，mise 会保留它，不再重新下载。如果密钥发生变化或不再匹配，下次 apply 时会替换该密钥。

要自行提供仓库定义，请通过 [`[bootstrap.files]`](/bootstrap/files.html#files-before-packages) 写入。

### 从其他源安装的软件包 {#packages-installed-from-another-source}

声明软件源也会替换已从其他位置安装的软件包。例如，镜像预装了 Ubuntu 的 `git`，而你声明了 `git-core` PPA，`mise bootstrap` 就会换成 PPA 中的 `git`，并在替换前将状态显示为 `version mismatch`。固定版本或在包名中指定架构，可以让该软件包跳过替换。

mise 会在状态目录中记录已安装过的、来自声明源的软件包，因此每个软件包对每个源只迁移一次。这份记录属于运行 mise 的用户，分别运行 `mise` 和 `sudo mise` 可能使同一软件包再迁移一次。之后若同一源发布新版，与其他 `latest` 软件包一样，可通过 `mise bootstrap packages upgrade` 更新。机器尚未添加该源时，apt 没有该源的软件包列表，因此试运行无法显示迁移。

### 移除软件源 {#remove-a-source}

删除条目会保留对应文件，避免意外移除其他配置仍需要的源。如需移除某个源，请保留名称并设置 `state = "absent"`：

```toml
[bootstrap.apt.sources]
tailscale = { state = "absent" }

[bootstrap.packages]
"apt:tailscale" = { state = "absent" }
```

`apply` 会删除包含签名密钥的 `/etc/apt/sources.list.d/mise-<name>.sources`，以及早期开发版本可能写入的独立密钥环 `/etc/apt/keyrings/mise-<name>.gpg`。源文件一旦移除，apt 就会停止读取该源。随后 mise 会运行 `apt-get update`，清除 apt 为该源保留的软件包列表。条目中的其他字段可以保留，mise 会忽略它们。如果该路径上的文件并非由 mise 写入，即首行不是 mise 添加的注释，则会保留文件并发出警告。`--dry-run` 会列出将要删除的文件。与添加源一样，在交互式终端中，除非传入 `--yes`，否则 mise 会先询问。即使配置中没有声明 `apt:` 软件包，也会移除标记为不存在的源。针对指定软件包运行时（例如 `mise bootstrap packages apply apt:curl`），只添加源，不移除源。`mise bootstrap packages upgrade`、`mise bootstrap packages use` 和工具的[系统依赖](/configuration/settings.html#system_deps)也遵循这一规则。

移除源不会移除从中安装的软件包。请按上述方式将这些包也声明为不存在。mise 先移除源，再移除软件包。如果某个包因其他软件依赖它而无法移除，在你解决依赖问题前，它会保持安装状态，但失去更新来源。

## 固定版本

mise 会将固定版本以 `name=version` 的格式传递给 apt。版本与发行版相关，因此上文中的 `8.5.0-2ubuntu10` 仅为示例。请在目标机器上运行 `apt-cache policy curl` 查看可用版本，并固定到源中实际提供的版本。apt 源不再提供的版本无法通过 mise 安装。

## 软件包列表 {#metadata-refresh}

以下情况下，mise 会在安装前运行 `apt-get update`：`/var/lib/apt/lists` 中没有软件包列表（例如全新容器）；或模拟安装（`apt-get --simulate`，无需 root 权限）基于当前列表失败，例如列表中没有对应软件包或固定版本。模拟成功时，mise 会直接安装而不刷新列表。如需强制刷新：

```sh
mise bootstrap packages apply --update
```

## mise 会运行的命令

| 操作                            | 命令                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| 检查安装状态（无需 sudo）        | `dpkg-query -W <packages>`                                               |
| 安装                            | 必要时先运行 `apt-get update`，再运行 `apt-get install -y -- <packages>` |
| `apply --update`                | 先运行 `apt-get update`                                                  |
| 添加或更改源                    | 运行 `install -m 0644 /dev/stdin <file>`，然后运行 `apt-get update`      |
| 升级                            | 运行 `apt-get update`，然后运行 `apt-get install -y --only-upgrade -- <packages>` |
| 移除（`state = "absent"`） | `apt-get -y -o APT::Get::AutomaticRemove=false -o APT::Get::Purge=false remove -- <packages>` |
| 移除源 | `rm -f -- <file>`，然后运行 `apt-get update` |

`upgrade` 只处理配置中已安装的软件包。apt 仍会安装升级时所需的新依赖项。

## 清理未声明的软件包 {#prune}

[`mise bootstrap packages prune --manager apt`](/cli/bootstrap/packages/prune.html) 会移除所有未声明且保留的软件包也不需要的包，包括你自行安装的包。务必先预览。如果是从桌面系统改成的服务器，清单可能多达数百个包：

```sh
mise bootstrap packages prune --manager apt --dry-run
mise bootstrap packages prune --manager apt
```

apt 负责确定需要保留的包，效果类似于仅将你声明的包标记为手动安装后执行 `apt autoremove`。满足以下任一条件就会保留：

- 当前配置或 mise 跟踪的可信配置通过包名或它提供的名称在 `apt:` 下声明了该包
- 保留的软件包依赖、推荐或建议安装它，具体取决于 apt 的 `autoremove` 设置会考虑哪些关系
- 受 apt 保护，包括基础必需包、优先级为 `required` 的包和匹配 `APT::NeverAutoRemove` 的包
- 属于 `apt`、`sudo`、`mise`、`linux-image-*` 或 `linux-headers-*` 软件包

mise 使用 apt 状态的临时副本进行模拟，因此预览不会产生任何更改，也无须 root 权限。移除时会对列出的软件包执行一次 `apt-get remove`，保留其配置文件。mise 不会更改 apt 对手动安装软件包的标记。

mise 无法判断系统启动或登录还需要哪些组件，例如引导加载程序、固件或网络工具。请在确认前声明这些包。运行 `apt-mark showmanual` 可打印一份初始清单。

各配置单独读取，因此某个项目中的 `state = "absent"` 条目不会移除其他项目声明的包。如果跟踪的配置无法读取（例如不受信任或解析失败），或处于安全模式，清理就会失败。如果没有终端可用于询问，除非传入 `--yes` 或已开启 [`yes`](/configuration/settings.html#yes) 设置（如 CI 环境），否则也会失败。

## 移除软件包

设置 `state = "absent"` 可移除软件包：

```toml
[bootstrap.packages]
"apt:telnet" = { state = "absent" }
```

对于已安装但声明为不存在的软件包，`status` 和 `plan` 会显示 `unexpectedly installed`，`apply` 会通过 `apt-get remove` 将其移除。与 `prune` 相同，此操作会保留包的配置文件。之后 dpkg 将该包列为 `rc`，mise 会将其视为不存在。如果还要删除这些文件，请自行运行 `sudo apt-get purge <package>`。mise 也不会移除该包引入的依赖，要移除这些依赖请用 `apt-get autoremove`。

apt 会一并移除所有依赖待移除包的软件包，而 `-y` 会允许它直接执行，无须询问。mise 会先模拟移除（`apt-get --simulate`，无须 root 权限）。如果 apt 会移除未声明为不存在的包，mise 就不会移除任何 apt 包，并会列出这些包，让你将它们也声明为不存在或自行移除。apt 本身会拒绝移除基础必需包。`--dry-run` 会运行同样的模拟并打印 `apt-get remove` 命令。

删除条目会保留已安装的软件包。
