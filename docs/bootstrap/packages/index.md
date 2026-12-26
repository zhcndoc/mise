---
description: "在 mise.toml 中声明整机软件包，并通过 apt、Homebrew、WinGet 等软件包管理器安装。"
socialDescription: "在 mise.toml 中声明整机软件包，并通过软件包管理器安装。"
---

# 初始化软件包 {#bootstrap-packages}

`[bootstrap.packages]` 用于声明整台机器共用的软件，例如原生库、构建依赖和桌面应用，并通过主机的软件包管理器安装。

机器上的所有项目共用这些安装：mise 不会按目录切换其版本，也不会为它们创建 shim。对于需要由各项目分别选择版本的工具，请使用 [`[tools]`](/dev-tools/)。项目可以同时使用两者，例如通过 `[tools]` 安装编译器，并通过 `[bootstrap.packages]` 安装其链接所需的 OpenSSL 头文件。

只有在你明确要求时，mise 才会安装这些软件包：运行 `mise bootstrap packages apply` 或完整的 [`mise bootstrap`](/bootstrap.html)。`mise install` 只会针对缺少的软件包显示一次提示。

## 开始使用

在 Debian 或 Ubuntu 上，将以下内容添加到 `mise.toml`：

```toml
[bootstrap.packages]
"apt:libssl-dev" = "latest"
"apt:build-essential" = "latest"
```

查看已安装的软件包：

```sh
mise bootstrap packages status
```

```text
管理器   软件包           已安装版本          状态
apt      libssl-dev       3.0.13-0ubuntu3.16  installed
apt      build-essential                      missing
```

先预览 mise 将要执行的命令，再实际运行：

```sh
mise bootstrap packages apply --dry-run
# sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y -- build-essential
mise bootstrap packages apply
```

在其他系统上，请更换前缀，例如 Fedora 上的 `dnf:openssl-devel` 或 macOS 上的 `brew:openssl@3`。下表列出了所有支持的管理器。

`"latest"` 条目只要求软件包已安装，无论具体版本是什么。`apply` 会安装缺少的软件包，但不会升级已安装的软件包。运行 [`mise bootstrap packages upgrade`](#upgrade-installed-packages) 可执行升级。

<a id="supported-package-managers"></a>

## 支持的软件包管理器

键中的 `manager:` 前缀用于指定管理器；不带前缀的键会自动选择管理器，见[无前缀软件包](#unprefixed-packages)。各管理器页面介绍了使用前提、软件包名称以及 mise 会运行的命令。

| 管理器                                                      | 适用系统                                          | 版本固定                                              | `state = "absent"` | 导入、清理                              |
| ----------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------- | ------------------ | ----------------------------------------- |
| [`apk`](/bootstrap/packages/apk.html)                       | Alpine Linux                                      | Yes                                                 | No                 | No                                        |
| [`apt`](/bootstrap/packages/apt.html) | Debian、Ubuntu 及其衍生版 | 是 | 是 | 清理 |
| [`aur`](/bootstrap/packages/aur.html) | 安装了 `yay` 或 `paru` 的 Arch 系 Linux | 否 | 否 | 清理 |
| [`brew`](/bootstrap/packages/brew.html)                     | macOS on Apple Silicon, Linux x86_64 and arm64    | No; use a versioned formula such as `postgresql@17` | No                 | Import and prune                          |
| [`brew-cask`](/bootstrap/packages/brew-cask.html)           | macOS; font casks on Linux                        | No                                                  | No                 | Prune casks mise installed                |
| [`choco`](/bootstrap/packages/choco.html)                   | Windows（需安装 Chocolatey；请在提升权限的终端中运行） | 是                                                   | 否                   | 否                                         |
| [`dnf`](/bootstrap/packages/dnf.html) | Fedora、RHEL 及其衍生版 | 是 | 仅限 Atomic 主机 | 清理 |
| [`flatpak`](/bootstrap/packages/flatpak.html)               | Linux with `flatpak`; system-wide installation    | No                                                  | No                 | No                                        |
| [`flatpak-user`](/bootstrap/packages/flatpak.html)          | Linux with `flatpak`; per-user installation       | No                                                  | No                 | No                                        |
| [`macos-app`](/bootstrap/packages/macos-app.html)           | macOS                                             | Required                                            | No                 | No                                        |
| [`macports`](/bootstrap/packages/macports.html) | 安装了 MacPorts 的 macOS | 否 | 是 | 否 |
| [`mas`](/bootstrap/packages/mas.html)                       | macOS with `mas` from mise `[tools]` or on `PATH` | No                                                  | No                 | No                                        |
| [`nix`](/bootstrap/packages/nix.html)                       | Linux and macOS with `nix` on `PATH`              | No; pin the flake source instead                    | No                 | No; can export to NixOS                   |
| [`pacman`](/bootstrap/packages/pacman.html) | Arch 系 Linux | 否 | 是 | 清理 |
| [`scoop`](/bootstrap/packages/scoop.html)                   | Windows with Scoop                                | Yes; `upgrade` skips pinned entries                 | Yes                | No                                        |
| [`snap`](/bootstrap/packages/snap.html)                     | Linux with `snap`                                 | No; set a `channel` instead                         | Yes                | No                                        |
| [`winget`](/bootstrap/packages/winget.html)                 | Windows with WinGet                               | Yes                                                 | No                 | No                                        |
| [`zypper`](/bootstrap/packages/zypper.html)                 | openSUSE and SUSE Linux Enterprise                | Yes                                                 | Yes                | No                                        |
| [Package manager plugins](/bootstrap/packages/plugins.html) | Set by each plugin                                | Set by each plugin                                  | No                 | Prune, when the plugin supports uninstall |

## Declare packages

键可以写作 `"manager:package"`，也可以省略前缀以自动选择管理器。值可以是版本字符串或选项表：

```toml
[bootstrap.packages]
"apt:libssl-dev" = "latest"
"apt:curl" = "8.5.0-2ubuntu10"
"brew-cask:1password" = { os = "macos" }
"brew-cask:font-jetbrains-mono" = { os = ["linux", "macos"] }
"winget:BurntSushi.ripgrep.MSVC" = { os = "windows" }
"brew-cask:slack" = { env = "work" }
```

### 无前缀软件包 {#unprefixed-packages}

不带 `manager:` 前缀的键只会通过一个管理器安装，因此同一份配置可以用于采用不同软件包管理器的机器：

```toml
[bootstrap.packages]
git = "latest"
fish = "latest"
openssl = { names = { apt = "libssl-dev", dnf = "openssl-devel" } }
```

mise 会选择当前机器上可用、且未被 [`system_packages.managers`](/configuration/settings.html#system_packages.managers) 排除的第一个管理器。未配置时，顺序为发行版自带的管理器（`apt`、`dnf`、`pacman`、`zypper`、`apk`），然后是 `brew`、`winget`、`scoop` 和 `choco`。因此，Ubuntu 上的 `git` 会使用 apt，即使内置 Homebrew 管理器也可用；Fedora 上使用 dnf，macOS 上使用 brew，Windows 上使用 winget。设置 [`system_packages.prefer`](/configuration/settings.html#system_packages.prefer) 可更改顺序；该列表也限定了无前缀键可以使用的管理器。

- 管理器的选择只取决于哪些管理器可用，不会检查其软件源中是否包含对应软件包。如果软件包无法安装，就会报错；mise 不会改用下一个管理器重试。
- 软件包名称默认为键名；如果 `names` 为所选管理器指定了其他名称，则使用指定名称，如上例中的 `openssl`。
- 带前缀的键（例如 `"apt:git"`）始终使用指定管理器，并忽略 `system_packages.prefer`。如果无前缀键解析出的软件包与已声明的带前缀键重复，例如 Ubuntu 上同时声明 `git` 和 `"apt:git"`，mise 会发出警告并采用带前缀的条目。
- `system_packages.prefer` 中指定的[包管理器插件](/bootstrap/packages/plugins.html)也会作为候选项，即使它暂时无法运行。`status` 和 `apply` 会将其报告为不可用；mise 不会选择下一个管理器。
- 如果没有可用的候选管理器，mise 会发出警告并跳过该条目。`status` 会列出状态为 `skipped` 的条目及其尝试过的管理器；管理器名称显示为 `-`，在 `--json` 输出中显示为 `unprefixed`。
- 固定版本使用所选管理器的格式，因此只有所有候选管理器都接受相同版本字符串时，才应为无前缀条目固定版本。
- `MISE_DEBUG=1` 会记录所选管理器及选择原因。

### 条目选项 {#entry-options}

| 键                          | 管理器                      | 说明                                                                                                                                                                                                                               |
| --------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`                   | 全部                        | `"latest"`（默认值），或使用管理器自身格式的[固定版本](#version-pins)。                                                                                                                                                           |
| `os`                        | 全部                        | 仅在指定操作系统上安装；见[按操作系统筛选](#by-operating-system)。                                                                                                                                                                  |
| `env`                       | 全部                        | 仅在指定的[配置环境](/configuration/environments.html)启用时安装；见[按配置环境筛选](#by-config-environment)。                                                                                                                     |
| `names`                     | 无前缀键                    | 按管理器指定软件包名称，例如 `{ apt = "libssl-dev" }`；见[无前缀软件包](#unprefixed-packages)。                                                                                                                                     |
| `state` | 可卸载软件包的管理器 | `"present"`（默认）或 `"absent"`，详见[声明式移除软件包](#remove-a-package-declaratively)。 |
| `adopt`                     | brew-cask、macos-app        | 接管已安装的同一应用，而不是替换它；见 [brew-cask](/bootstrap/packages/brew-cask.html#adopt-an-existing-app) 和 [macos-app](/bootstrap/packages/macos-app.html#adopt-an-existing-app)。                                               |
| `appdir`                    | brew-cask                   | 此 cask 的应用程序目录；见[应用程序目录](/bootstrap/packages/brew-cask.html#overriding-the-application-directory)。                                                                                                                 |
| `url`、`sha256`、`artifact` | macos-app                   | 要安装的下载内容；见[声明下载项](/bootstrap/packages/macos-app.html#declare-a-download)。                                                                                                                                          |
| `channel`                   | snap                        | 用于安装和跟踪更新的 channel，例如 `"22/stable"`；见[通道说明](/bootstrap/packages/snap.html#channels)。                                                                                                                          |
| `classic`                   | snap                        | 使用 classic 隔离模式安装；见[classic 隔离模式](/bootstrap/packages/snap.html#classic-confinement)。                                                                                                                            |

对于不使用 `adopt`、`appdir`、`url`、`sha256`、`artifact`、`channel` 和 `classic` 的管理器，mise 会发出警告并忽略这些选项。其他未知键会导致配置文件解析失败。

### 固定版本 {#version-pins}

固定版本使用管理器自身的版本格式，例如 apt 的 `"8.5.0-2ubuntu10"`。如果软件包已安装但版本不同，`status` 会报告 `version mismatch`，而 `apply` 会安装指定版本。`"latest"` 条目接受任意已安装版本。

对于无法安装固定版本的管理器（见[表格](#supported-package-managers)），`status` 仍会报告版本不匹配，而 `apply` 和 `upgrade` 会跳过该条目并发出警告。对于 `brew` 和 `brew-cask`，`postgresql@17` 等名称中的 `@` 是 Homebrew 名称的一部分，并非版本固定符。

如需通过命令行写入固定版本，请在 [`mise bootstrap packages use`](#add-packages-with-use) 的软件包名称后追加 `@<version>`。

## 选择软件包的适用范围 {#choose-platforms}

默认情况下，mise 会处理当前机器上管理器可用的所有条目。不可用管理器对应的条目会被跳过，`status` 会将其列为 `skipped` 并说明原因，因此同一份配置可以声明多个平台的软件包。若 Linux 机器同时支持 apt 和内置 Homebrew 管理器，两组声明都会安装。

### 按操作系统筛选 {#by-operating-system}

使用 `os` 将条目限制在某个操作系统或操作系统与架构的组合上。它接受单个值或列表，名称与[按操作系统筛选工具](/dev-tools/tool-options.html#os-specific-tools)所用的名称相同，例如 `linux`、`macos`、`windows`、`unix`、`linux/x64` 和 `macos/arm64`：

```toml
[bootstrap.packages]
"brew-cask:1password" = { os = "macos" }
"brew:jq" = { os = ["macos/arm64", "linux"] }
```

Windows 版 mise 不包含 Homebrew 管理器。在 Windows 上，`brew:` 条目会被忽略，`brew-cask:` 和 `macos-app:` 条目则会因管理器未知而产生警告。如果配置由 Windows 机器共享，请在 Homebrew 条目中添加 `os = ["macos", "linux"]`。

### 按配置环境筛选 {#by-config-environment}

使用 `env` 将条目限制在一个或多个[配置环境](/configuration/environments.html)中。它接受单个名称或列表；只有通过 `-E`、`MISE_ENV`、`.miserc.toml` 中的 `env`，或由 [`auto_env`](/configuration/environments.html#platform-environments) 启用的平台环境激活其中之一时，条目才会生效：

```toml
[bootstrap.packages]
"brew-cask:slack" = { env = "work" }
"apt:postgresql" = { env = ["server", "ci"] }
```

```sh
mise -E work bootstrap packages apply
```

`mise.macos.toml` 或 `mise.linux.toml` 中的声明也遵循相同规则：只有对应环境处于活动状态时才会生效，因此请启用 [`auto_env`](/configuration/environments.html#platform-environments) 或传入 `-E`。仅有文件名并不会激活该环境。

### 按软件包管理器筛选 {#choosing-which-managers-run}

传入 `--manager` 可让单条命令只使用一个管理器。要限制某台机器上可运行的管理器，请设置 [`system_packages.managers`](/configuration/settings.html#system_packages.managers)：

```toml
[settings]
system_packages.managers = ["apt"]
```

`status` 会将被排除管理器的条目标为 `skipped`；通过 `--manager` 指定已排除的管理器则会报错。

## 移除软件包 {#remove-a-package-declaratively}

`apt`、`macports`、`pacman`、`scoop`、`snap` 和 `zypper` 会移除声明为 `state = "absent"` 的软件包。在通过分层方式安装软件包的 [Fedora Atomic 主机](/bootstrap/packages/dnf.html#fedora-atomic-hosts)上，`dnf` 也会这样做。

```toml
[bootstrap.packages]
"pacman:libreoffice-fresh" = { state = "absent" }
"scoop:neovim" = { state = "absent" }
```

如果声明为 `absent` 的软件包仍已安装，`status` 会将其报告为 `unexpectedly installed`，而 `apply` 会将其移除。各管理器页面说明了 mise 会执行的命令。其他管理器也会报告这种偏差，但 `apply` 不会移除该软件包：应用整个配置时会跳过该条目并发出警告；通过 `--manager` 或指定软件包范围运行时，则会在安装其他软件包后报错。

从 `mise.toml` 删除条目不会卸载任何内容。对于支持清理的管理器，请使用 [`prune`](#import-and-prune) 明确执行清理。

## 声明如何合并 {#semantics}

软件包声明会沿[配置层级](/configuration.html#configuration-hierarchy)合并。项目可向全局列表添加软件包，位置更接近当前目录的文件中的同名条目会替换整个全局条目，包括版本和 `state`。如果某台机器不需要处理某个全局包，请在更接近当前目录的文件中为该键设置 [`skip = true`](/bootstrap.html#skip)。

如果条目的管理器未知，mise 会提示安装软件包插件并忽略该条目。这样，尚不支持该管理器的 mise 版本也能读取此配置。

如果两个生效的条目以不同拼写指定同一个软件包，但版本或状态不一致，mise 会报错。WinGet ID、Chocolatey ID、MacPorts port 名称和 Scoop 应用名称均不区分大小写。Scoop 还忽略 bucket 前缀，因此 `scoop:Git` 和 `scoop:extras/git` 是同一个应用。各配置文件使用相同的键名才能按常规优先级覆盖。被 `os` 或 `env` 筛掉的条目不会参与检查。

## 命令 {#commands}

[`mise bootstrap packages`](/cli/bootstrap/packages.html) 参考页列出了所有子命令和选项。

### 查看状态 {#check-status}

[`mise bootstrap packages status`](/cli/bootstrap/packages/status.html) 会比较当前生效的声明与已安装内容：

```sh
mise bootstrap packages status
mise bootstrap packages status --json
mise bootstrap packages status --missing # exit 1 if anything is out of sync
```

状态检查不会安装任何内容，也不使用 sudo。软件包状态可能是 `installed`、`missing`、`version mismatch`、`needs repair`、`absent` 或 `unexpectedly installed`。管理器不可用时显示 `skipped`，无法解析软件包定义时显示 `error`。

### 应用配置 {#apply-or-record-packages}

[`mise bootstrap packages apply`](/cli/bootstrap/packages/apply.html) 会安装缺少或版本不匹配的软件包，并移除状态为 `absent` 的软件包：

```sh
mise bootstrap packages apply --dry-run
mise bootstrap packages apply --manager apt
mise bootstrap packages apply --update --yes
mise bootstrap packages apply apt:curl
```

`--dry-run` 只打印命令。`--manager` 将运行范围限制为单个管理器，该管理器不可用时会失败。如果一个管理器无法安装或移除软件包，其他管理器仍会运行，apply 最终以非零状态码退出，并为每个失败的管理器输出一行。如果软件包定义无法解析，例如 cask 所属的 tap 暂时不可用，`status` 会显示 `error`，`apply` 会将其计为失败，其他软件包仍会正常查询状态并应用。在交互式终端中，mise 会在安装或移除软件包前询问。`--yes` 可跳过提示，但不会提供 sudo 密码。

`--update` 会先刷新包管理器的元数据，例如通过 `apt-get update`、`apk add --update-cache`、`dnf install --refresh`、`pacman -Sy`、`port sync`（在安装之前）、`zypper refresh`、`scoop update` 或 `winget source update`。`brew`、`brew-cask`、`choco`、`macos-app`、`flatpak`、`mas` 和 `snap` 会忽略此选项。

直接在命令行中指定的软件包（例如 `apt:curl`）会被安装，但不会记录到配置文件中；如果管理器不可用，则会报错。

### 使用 use 添加软件包 {#add-packages-with-use}

[`mise bootstrap packages use`](/cli/bootstrap/packages/use.html) 会写入声明并安装缺少的软件包：

```sh
mise bootstrap packages use apt:curl
mise bootstrap packages use apt:curl@8.5.0-2  # 写入 "apt:curl" = "8.5.0-2"
mise bootstrap packages use brew:postgresql@17 # @17 是 formula 名称的一部分
mise bootstrap packages use -g brew-cask:firefox
```

`use` 默认写入本地 `mise.toml`。`-g` 写入全局配置，`-e <env>` 写入 `mise.<env>.toml`，`-p <path>` 写入指定文件。使用 `-g` 时，如果设置了 [`write_targets.packages`](/configuration/settings.html#write_targets.packages)，新条目会写入指定目标；已存在的条目则会在原声明位置更新。

如需写入固定版本，请追加 `@<version>`。追加 `@latest` 或不使用 `@` 都会写入 `"latest"`。`brew:` 和 `brew-cask:` 名称中的 `@` 保留为名称的一部分；`mas:` 和 `nix:` 不接受固定版本。`--dry-run` 会打印条目和命令，但不会写入任何内容。

对于当前机器上不可用的管理器，条目仍会写入，但不会执行安装，因此你可以在 Mac 上添加 `apt:` 声明。`--no-install` 会直接写入声明，不检查也不安装任何内容。

### 升级已安装的软件包 {#upgrade-installed-packages}

[`mise bootstrap packages upgrade`](/cli/bootstrap/packages/upgrade.html) 会升级已安装且已配置的软件包；如果管理器支持，则会先刷新软件包元数据：

```sh
mise bootstrap packages upgrade --dry-run
mise bootstrap packages upgrade --manager apt
```

启用 [Shell 补全](/cli/completion.html)后，按 Tab 可根据 `[bootstrap.packages]` 补全 `upgrade` 和 `apply` 的 `manager:package` 参数。候选项只包含能在本机运行且未声明为不存在的条目。

在命令行中指定的软件包不会采用 `[bootstrap.packages]` 中固定的版本（`macos-app` 条目除外）。要应用固定版本，请运行 `upgrade`，不传软件包参数。

缺少的软件包会被跳过并产生警告；请使用 `apply` 安装它们。由管理器决定哪个版本是最新版本。支持固定版本的管理器会将条目升级到指定版本，各管理器页面说明了具体执行方式。

若要在一次运行中安装缺少的软件包并升级已安装的软件包，请使用 `mise bootstrap --upgrade`。它会在 `packages` 阶段升级软件包，并在 `tools` 阶段升级工具（与 `mise upgrade` 相同，但不带 `--bump`），然后运行 post 阶段钩子。它不会更新 mise 自身、软件仓库或容器镜像。`--dry-run` 只会预览已安装的软件包和工具的升级；对于即将由本次运行安装的内容，必须等安装后才能确定升级行为。

### 导入与清理 {#import-and-prune}

[`mise bootstrap packages import`](/cli/bootstrap/packages/import.html) 会记录已安装的 Homebrew formula：

```sh
mise bootstrap packages import --manager brew --dry-run
mise bootstrap packages import --manager brew
```

它会为按要求安装的每个 formula 写入 `"brew:<formula>" = "latest"`；`--all` 还会包括依赖项。`--global` 与 `use -g` 一样遵循 `write_targets.packages` 设置。

[`mise bootstrap packages prune`](/cli/bootstrap/packages/prune.html) 会卸载任何配置都未声明的软件包。请务必先预览将要执行的操作：

```sh
mise bootstrap packages prune --manager brew --dry-run
```

清理会保留当前配置或 mise 为其他项目跟踪的任一可信配置文件在任何配置环境中声明的软件包。默认使用 `--manager brew`。

各配置单独读取，因此某个项目中的 `state = "absent"` 条目或 `os` 筛选条件不会移除其他项目声明的包。仅有 `state = "absent"` 的条目不会让包得以保留。若跟踪的配置因不受信任或解析失败等原因无法读取，清理会失败。请信任或修复该配置，或将其加入 [`ignored_config_paths`](/configuration/settings.html#ignored_config_paths)。安全模式会忽略项目配置中的声明，因此清理也会失败。

清理会移除哪些内容取决于包管理器：

| 管理器          | prune 会移除的内容                                                                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| brew            | 未声明，也不是已声明 formula 或 cask 所需依赖的已链接 formula，包括 Homebrew 安装的 formula；见 [brew](/bootstrap/packages/brew.html#importing-and-pruning)                               |
| apt、dnf | 未声明且保留的软件包也不需要的包，参见 [apt](/bootstrap/packages/apt.html#prune) 和 [dnf](/bootstrap/packages/dnf.html#prune) |
| pacman、aur | 未声明、未列入保留清单且保留的软件包也不需要的仓库包或外部包，参见 [pacman](/bootstrap/packages/pacman.html#prune) |
| brew-cask       | 仅移除由 mise 安装且此后未更改的 cask；见 [brew-cask](/bootstrap/packages/brew-cask.html#prune)                                                                                           |
| 软件包插件      | 仅在插件支持卸载时移除由 mise 安装的软件包；见[插件](/bootstrap/packages/plugins.html#prune)                                                                                               |

### 导出到 NixOS {#export-to-nixos}

`mise bootstrap packages export --format nix` 会将 `nix:` 声明写入 NixOS 模块，而不会安装这些软件包；见[导出到 NixOS](/bootstrap/packages/nix.html#export-to-nixos)。

### 查找已安装的 Homebrew formula {#locate-an-installed-package}

`mise bootstrap packages where brew:<formula>` 会输出 formula 稳定的 `opt` 目录，供脚本和构建选项使用。它只支持 `brew:` formula；见[查找已安装的 formula](/bootstrap/packages/brew.html#locate-an-installed-formula)。

## root 权限与 sudo {#sudo}

apk、apt、dnf、macports、pacman、snap 和 zypper 需要 root 权限才能更改软件包。mise 以普通用户运行时，会先记录各条命令，再通过 `sudo` 执行。sudo 可在交互式终端中询问密码。在没有终端时，mise 会检查能否使用免密 sudo。如果不能，则报错并打印供你自行运行的命令。没有安装 `sudo` 时，mise 会尝试 `run0`（systemd 256+），再尝试 `doas`。这些都未安装时，会提示你以 root 身份运行命令。可以设置 [`system_packages.elevate_with`](/configuration/settings.html#system_packages.elevate_with) 来指定某个工具，例如 `run0`。设为空字符串时以当前用户身份直接运行，适用于 Termux 等环境。

将 [`system_packages.sudo`](/configuration/settings.html#system_packages.sudo) 设为 `false` 可禁止提权。需要 root 权限的命令会因此失败，并改为打印命令供你手动执行。

其他管理器的权限处理方式有所不同：

- AUR helpers build as your user and call sudo themselves to install the
  result, so `aur` needs the same sudo access and refuses to run as root.
- `flatpak` system installs are authorized by Flatpak's own polkit prompt, not
  sudo. `flatpak-user` needs no privileges.
- Homebrew formulae need sudo when the prefix does not exist yet, to create it
  and give it to your user
  ([brew](/bootstrap/packages/brew.html#the-prefix)). Casks may need it for
  pkg installers and some install steps
  ([brew-cask](/bootstrap/packages/brew-cask.html#supported-artifacts)).
- `nix`、`mas`、`scoop`、`winget` 和 `choco` 不会使用 sudo。Windows 安装程序仍可能自行显示 UAC 提示，而 `choco` 需要在提升权限的终端中运行。
- Package plugins never use sudo and must not elevate themselves.

## 在 CI 中使用 {#ci-usage}

先安装初始化软件包，再安装项目工具：

```sh
mise bootstrap packages apply --yes
mise install
```

以 root 身份运行的容器不需要 sudo。`mise bootstrap --only packages,tools --yes` 可在一条命令中运行相同的两个 [bootstrap](/bootstrap.html) 阶段。

如需在不安装任何内容的情况下检查配置偏差，请运行 `mise bootstrap packages status --missing`。当软件包未处于期望状态时，此命令会以状态码 1 退出。`skipped` 条目不算作缺失，因此如果所需管理器可能不可用，还应检查 `status --json` 输出中的 `"available": false`。`mise doctor` 也会对缺失的软件包发出警告。
