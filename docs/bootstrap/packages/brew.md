---
description: "无论是否已安装 Homebrew，都可将 formula 安装到标准 Homebrew 前缀目录。"
---

# Homebrew formula（brew）

`brew` 管理器会将 [Homebrew](https://brew.sh) formula 安装到标准 Homebrew 前缀目录。mise 自行下载并安装 formula，因此无需预先安装 Homebrew；已有的 Homebrew 安装也能识别和管理 mise 安装的内容。应用程序和字体请使用 [`brew-cask`](/bootstrap/packages/brew-cask.html)。

```toml
[bootstrap.packages]
"brew:postgresql@17" = "latest"
"brew:ffmpeg" = "latest"
"brew:imagemagick" = "latest"
```

```sh
mise bootstrap packages apply --manager brew --dry-run
mise bootstrap packages apply --manager brew
```

试运行会列出即将安装的每个 formula（依赖项优先），以及创建前缀目录所需的 sudo 命令。mise 会同时安装每个 formula 的运行时依赖项。

Homebrew 可以在不发布新版本的情况下更改 formula 的依赖。对于已安装的核心 formula，mise 与 Homebrew 一样遵循安装记录中的依赖，因此新增的依赖会在下次升级该 formula 时安装。

## 支持的平台

| 平台                    | 前缀目录                       |
| ---------------------- | ---------------------------- |
| macOS on Apple Silicon | `/opt/homebrew`              |
| Linux x86_64           | `/home/linuxbrew/.linuxbrew` |
| Linux arm64            | `/home/linuxbrew/.linuxbrew` |

`brew` 管理器不支持 Intel Mac，这类平台会跳过对应条目。不过 [`brew-cask`](/bootstrap/packages/brew-cask.html#supported-platforms) 可以在 Intel Mac 上运行。homebrew/core 中的大多数 formula 都提供 Linux arm64 瓶装包，但并非全部；其余 formula 会由 mise [从源码构建](#source-formulae)。

## 前缀目录与 PATH {#the-prefix}

如果前缀目录不存在，mise 会按 Homebrew 的标准布局创建它，通过 sudo 创建目录并将所有权交给你的用户。随后它会以该用户的身份安装 formula，因此请使用应拥有该前缀目录的用户运行 mise。以 root 身份运行时或使用 sudo 之前，mise 会检查前缀目录及各级父目录的所有权、符号链接和权限，参见[前缀目录的所有权与安全性](#prefix-ownership-and-security)。

链接的命令会放在 `<prefix>/bin` 中。这些包不会生成 mise shim，而且 mise 不会修改当前 shell 的 `PATH`，因此请在 shell 启动文件中添加该目录：

::: code-group

```sh [macOS]
export PATH="/opt/homebrew/bin:$PATH"
```

```sh [Linux]
export PATH="/home/linuxbrew/.linuxbrew/bin:$PATH"
```

:::

模板可以通过 <code v-pre>{{ system_brew_prefix }}</code> 读取前缀，因此同一份配置可用于两个平台：

```toml
[env]
PKG_CONFIG_PATH = "{{ system_brew_prefix }}/opt/mysql-client/lib/pkgconfig"
```

## Formula 名称

请使用 Homebrew 中的 formula 名称，例如 `brew:jq` 或 `brew:openssl@3`。`brew:homebrew/core/jq` 指向相同的 formula。其他 tap 中的 formula 请使用完整名称，详见[第三方 tap](#third-party-taps)。

使用 `postgres` 这样的别名或已重命名 formula 的旧名称时，mise 会安装其规范名称。状态无法跟踪别名，因此 mise 会发出警告并显示应改用的规范名称。

## 固定版本 {#choose-a-formula-version}

Homebrew 只为 formula 的当前版本发布瓶装包，因此 mise 无法安装旧版本。若要固定到某个主版本，请声明带版本号的 formula，例如 `"brew:postgresql@17" = "latest"`；`@17` 是 formula 名称的一部分。如果在值中指定版本，例如 `"brew:jq" = "1.7"`，而已安装的是其他版本，状态就会报告 `version mismatch`，`apply` 和 `upgrade` 也会发出警告并跳过该条目。

## 升级 {#upgrades}

`mise bootstrap packages upgrade --manager brew` 会为每个已配置且安装版本与 Homebrew API 不一致的 formula 安装当前瓶装包，然后像 `brew upgrade` 一样将链接指向新版本。

### 旧版本 {#old-versions}

与 `brew upgrade` 一样，mise 在安装并链接新版本后会移除被替换的版本。`apply` 升级过时依赖时也是如此。mise 之前安装的该 formula 的更旧版本也会一并移除，formula 的别名和旧名称对应的 `opt` 链接会改为指向新版本。

mise 会保留已固定或已链接的 keg、含非空 `.keepme` 文件的 keg、`HEAD` keg、当前运行的 `mise` 所属的 keg，以及由 Homebrew 安装的旧 keg（刚被替换的版本除外）。如果本次运行中有任何 formula 失败，mise 就不会移除任何内容。被替换的版本会在 mise 下次为相应 formula 安装更新版本时移除。

要保留旧版本，请将环境变量 `HOMEBREW_NO_INSTALL_CLEANUP=1` 设好，或在 `HOMEBREW_NO_CLEANUP_FORMULAE` 中以逗号分隔列出各 formula。

## 第三方 tap

要使用其他 tap 中的 formula，请像传给 Homebrew 一样使用完整名称：

```toml
[bootstrap.packages]
"brew:railwaycat/emacsmacport/emacs-mac" = "latest"
```

如果 tap 提供已发布的 API 元数据，mise 会读取这些数据；否则会直接读取 tap 中的 Ruby 定义，并[从源码构建](#source-formulae)相应的 formula。对于不提供 API 元数据的 tap，mise 也会以相同方式读取其中的 cask 定义，然后按常规方式安装。如果定义使用了 mise 尚未实现的 Homebrew 功能，安装会失败，并在错误信息中指出该功能。

读取 Ruby 定义需要 Ruby 3 或更高版本。mise 会依次查找 `PATH` 上的 Ruby、自己安装的 Ruby，以及 Homebrew 前缀目录中的 Ruby，例如仅限 keg 的 `ruby` formula。定义在沙箱中运行，不能启动其他程序或读取你的主目录，因此 mise 会跳过无法在其中运行的 Ruby，例如 rbenv 垫片或安装在 `~` 下的 Ruby。

仅当 Ruby 及其各级上级目录归 root 或你所有（使用 `sudo mise` 时也允许归你所有），且其他用户均无权写入时，才会使用前缀目录中的 Ruby，以免其他账户替换 mise 要运行的程序。只允许 root 所属组拥有组写入权限，在 macOS 上还允许 Homebrew 安装器为前缀目录指定的 `admin` 组。如果都不可用，应用时会通过 mise 安装 Ruby。`--dry-run` 不安装任何内容，因此会对无法生成计划的每个 formula 发出警告，并为其余项生成计划。

如果 tap 中已无某个 formula，且其 `tap_migrations.json` 指出了迁往的 tap，mise 会像 `brew` 一样从新 tap 安装。例如，`brew:cirruslabs/cli/tart` 会安装 `openai/tools/tart`。试运行会显示迁移信息（`moved from cirruslabs/cli/tart`），应用时会持续警告，直到配置改用新 tap。`mise bootstrap status` 则会将已安装的 formula 列为 `brew:cirruslabs/cli/tart (openai/tools/tart)`。

状态检查根据配置中的名称查找 formula，因此如果迁移时还改了名，在配置改用新名称之前就会显示缺失，与别名的情况相同。旧 tap 已安装的相同版本会保留，无须重新安装，状态会显示其来源 tap。配置中仍使用旧 tap 名称时，`prune` 会保留它。

mise 会在 `https://github.com/<owner>/homebrew-<tap>.git` 查找 tap。如果 tap 位于名称不同的仓库中，请在 `[bootstrap.brew.taps]` 下添加它的 URL。目前只支持 GitHub 上的 tap。

```toml
[bootstrap.brew.taps]
"acme/tools" = "https://github.com/acme/tools.git"

[bootstrap.packages]
"brew:acme/tools/widget" = "latest"
"brew-cask:acme/tools/widget-app" = "latest"
```

私有仓库中的 tap 需要 [GitHub 凭据](/dev-tools/github-tokens.html)。mise 使用配置的令牌通过 GitHub API 读取 tap。formula 指定了自己的下载策略时，mise 也可以用同样的方式从私有仓库下载发行版资源。

[`mise bootstrap packages brew tap`](/cli/bootstrap/packages/brew/tap.html) 和 [`untap`](/cli/bootstrap/packages/brew/untap.html) 默认会编辑全局配置中的 `[bootstrap.brew.taps]`。传入 `--local` 可写入项目的 `mise.toml`，传入 `--path` 则可指定其他文件。这两条命令都不会修改 Homebrew 安装。

```sh
mise bootstrap packages brew tap railwaycat/emacsmacport
mise bootstrap packages brew tap acme/tools https://github.com/acme/tools.git --local
mise bootstrap packages brew untap acme/tools
```

## 安装说明 {#caveats}

mise 安装或升级 formula 时会打印随之发布的安装说明（「caveats」），例如要加入 `PATH` 的目录。作为依赖项安装的 formula 也会打印说明。说明只在安装后打印一次；后续运行发现 formula 已安装时就不再打印。要重新查看，请访问 [formulae.brew.sh](https://formulae.brew.sh/) 上的 formula 页面。

mise 会显示 Homebrew JSON 元数据中的安装说明。由 `brew` 自行生成的说明（例如关于 keg-only formula 或服务的说明）和 mise 从 Ruby 源码读取的 tap formula 的安装说明不会显示。

## 仅 keg formula

仅 keg formula（例如 `openssl@3`）不会链接到 `<prefix>/bin` 或 `<prefix>/lib`。请改为将编译器和构建选项指向 `<prefix>/opt/<formula>`。与 Homebrew 一样，如果某个 formula 仅因 macOS 已提供该工具而被标为仅 keg（例如 `curl`），它在 Linux 上仍会正常链接。

### 查找已安装的 formula

[`mise bootstrap packages where`](/cli/bootstrap/packages/where.html) 会输出 formula 的 `<prefix>/opt/<formula>` 目录，同样适用于仅 keg formula。添加 `/bin` 即可使用其中的命令：

```sh
if package_root="$(mise bootstrap packages where brew:unzip)"; then
  export PATH="$package_root/bin:$PATH"
fi
```

无需额外声明，即可查询由 mise 或 Homebrew 安装的 formula。后续升级时，`opt` 路径仍会指向当前版本。只包含库文件的 formula 有根目录，但可能没有 `bin` 目录。

请使用规范的 formula 名称。`brew:owner/tap/unzip` 和 `brew:homebrew/core/unzip` 都会查询已安装的 `unzip`，不会检查它来自哪个 tap，也不会解析别名。`where` 不会查询 cask 或其他管理器安装的包。

如果 formula 尚未安装或其 `opt` 链接已损坏，`where` 不会向 stdout 输出内容，而会在 stderr 解释问题并以非零状态退出。请运行 `mise bootstrap packages apply brew:unzip` 安装它。`where` 只读取前缀目录，不读取 mise 配置文件，因此即使 `mise.toml` 不受信任或无效也能使用。

## 与 Homebrew 共存 {#coexistence-with-a-real-homebrew}

mise 会像 Homebrew 一样将瓶装包安装到 Cellar，并写入兼容 Homebrew 的收据，因此 `brew list`、`brew upgrade` 和 `brew uninstall` 都可以管理 mise 安装的 formula。反过来，mise 会直接读取前缀目录，因此 Homebrew 安装的 formula 也会被视为已安装。

mise 不会覆盖它未创建的前缀目录文件。遇到链接冲突时，操作会失败并列出冲突文件。如果已配置 formula 的 `opt` 链接或 linked-keg 记录缺失，状态会报告 `needs repair`，`apply` 则会恢复链接而不重新安装 formula。

## 导入与清理 {#importing-and-pruning}

[`mise bootstrap packages import --manager brew`](/cli/bootstrap/packages/import.html) 会将已安装的 formula 记录到 `[bootstrap.packages]`，类似于 [`brew bundle dump`](https://docs.brew.sh/Brew-Bundle-and-Brewfile)。默认只导入用户主动安装的 formula；传入 `--all` 还会包含其依赖项：

```toml
[bootstrap.packages]
"brew:ffmpeg" = "latest"
"brew:postgresql@17" = "latest"
```

其他 tap 中的 formula 会以完整名称写入，mise 也会为每个 tap 添加 `[bootstrap.brew.taps]` 条目。它会使用配置中已有的 URL；如果没有，则使用 `https://github.com/<owner>/homebrew-<tap>.git`。

[`mise bootstrap packages prune --manager brew`](/cli/bootstrap/packages/prune.html) 用于显式清理，类似于 `brew bundle cleanup`。它会移除已链接、但在当前配置或 mise 跟踪的任何可信配置文件中都未声明，且已声明的 formula 或 cask 也不需要的 formula，包括 Homebrew 安装的 formula。对于每个待移除项，都会删除 keg、对应的 `opt` 链接和前缀目录内的链接。若跟踪的配置[无法读取](/bootstrap/packages/#import-and-prune)，清理就会失败：

```sh
mise bootstrap packages prune --manager brew --dry-run
mise bootstrap packages prune --manager brew
```

删除 `brew:` 条目不会立即卸载 formula；只有运行 prune 后才会卸载。

## 未提供瓶装包的 formula {#source-formulae}

如果当前平台没有可用的瓶装包，mise 会从源码构建 formula。它会通过 mise 安装 Ruby（或使用你配置的版本）来解析 formula，根据 Homebrew API 中的校验和下载 formula 定义及源码归档，将构建依赖作为瓶装包安装，然后在前缀目录中执行 formula 的安装步骤。最终会像瓶装包一样生成兼容 Homebrew 的收据。

在 macOS 上从源码构建需要 Xcode 命令行工具，在 Linux 上则需要 gcc 和 make。在 `[bootstrap.macos]` 中设置 [`command_line_tools = true`](/bootstrap/command-line-tools.html)，可让 `mise bootstrap` 先安装这些工具。mise 实现了 Homebrew 配方语言的常用功能，包括 configure、CMake 和 Meson 构建、资源、补丁，以及 `write_exec_script` 等包装脚本。如果 formula 使用了其他功能，例如为资源打补丁或从版本控制系统下载，构建会报 `formula uses ...` 错误并停止，以免产生错误的构建结果。

某些 formula 会在构建过程中提问，例如要求 `y/N` 确认。mise 在终端中运行时，读取标准输入的 formula 会接入该终端，其构建输出也会完整打印到终端，不作脱敏处理。没有终端时（例如在 CI 中），formula 读不到回答，通常会取消构建。`--yes` 不会代答 formula 的问题。

### Formula 选项 {#formula-options}

部分 tap 的 formula 声明了构建选项，Homebrew 通过 `brew install --with-*` 和 `--without-*` 接收这些选项。请将选项列在 `options` 中，省略开头的连字符：

```toml
[bootstrap.packages]
"brew:acme/tools/widget" = { options = ["with-extras"] }
```

指定选项的条目始终从源码构建，因为 bottle 使用 formula 的默认选项构建。选项适用于条目指定的 formula，即使它是作为其他 formula 的依赖安装的。选项不会继续传递给该 formula 自身的依赖。使用 formula 未声明的选项会报错。

这些选项会写入 keg 的安装记录。如果已安装的 formula 使用了不同的选项，`status` 会显示 `options mismatch`，而 `apply` 会重新构建，若构建失败则保留已安装的 keg。`upgrade` 会使用相同选项构建新版本。从条目中移除 `options` 后，已安装的 keg 会保持原样，直到下次升级安装默认构建版本。

## mise 如何安装 formula {#how-pouring-works}

mise 先处理依赖项，再依次为每个 formula 从 ghcr.io 下载 bottle，对照 Homebrew API 校验 sha256，解压到 Cellar，重写 Homebrew 的占位路径，在 macOS 上为修改过的二进制文件重新签名，写入与 Homebrew 兼容的安装记录，最后将 keg 链接到前缀目录。仅限 keg 的 formula 只创建 `opt` 链接。mise 从不运行 `brew`。

bottle 可能包含指向其 keg 内部或前缀目录中的符号链接，例如 `../../../opt/<dependency>/lib`。如果某个链接指向前缀目录之外，或目标中某个名称之后出现 `..`（例如 `dep/x/../..`），mise 就会拒绝安装该 bottle，因为安装或升级其他 formula 可能改变链接实际指向的位置。

与 `brew install` 一样，mise 会将 bottle 附带的 `etc` 和 `var` 文件复制到前缀目录。已有文件绝不会被覆盖，bottle 中的副本会以 `<file>.default` 的名称写到旁边，除非 `<file>.default` 是符号链接，此时 mise 会保留该链接。mise 不会通过 `etc` 或 `var` 下的符号链接复制文件，也不会安装其中指向前缀目录以外或目标中名称后带 `..` 的符号链接。每次跳过时都会发出警告。

随后，mise 会运行 Homebrew API 中该 formula 声明的 `post_install_steps`。例如，`ca-certificates` 通过这些步骤生成 `etc/ca-certificates/cert.pem`，`openssl@4` 则将自己的 `cert.pem` 链接到该文件。mise 实现了通用步骤类型（`symlink`、`copy`、`move`、`remove`、`mkdir_p`、`touch`、`write`、`set_permissions`、`terminate_process` 和 `run`）。遇到 `compile_gsettings_schemas` 等工具专用步骤时，会发出警告并跳过。如果你安装了 Homebrew 且 formula 需要这些步骤，请运行 `brew postinstall <formula>`。与 Homebrew 一样，步骤失败只会发出警告，不会导致安装失败。

## 前缀目录的所有权与安全性 {#prefix-ownership-and-security}

以 root 身份运行时，如果前缀目录、其上级目录或其中任一标准目录归其他用户所有，mise 会拒绝安装到该前缀或修改它，以免该用户重定向 root 的写入操作。若标准目录是符号链接（例如位于另一块磁盘上的 Cellar），还会检查链接指向的各级目录。唯一的例外是运行 `sudo mise` 的用户。以你自己的用户身份运行时，mise 在通过 sudo 创建前缀或更改其所有者之前也会执行相同检查，此时信任的是你，而非执行 `sudo mise` 的用户，因此在创建任何内容前就能拒绝不安全的配置。

同理，如果上述任一目录允许所有用户写入（`chmod o+w`）却未设置粘滞位，mise 会拒绝使用该前缀。粘滞位（例如 `/tmp` 上的粘滞位）可以阻止其他用户重命名或移除现有条目，却无法保护尚不存在的名称。例如，另一用户可能抢在 mise 创建 `/tmp/brew` 前缀目录之前，将其创建为符号链接。

创建缺失的前缀目录和标准目录后，在更改其所有者或写入任何文件之前，mise 会再次检查，拒绝在此期间出现的任何链接或目录。如果 sudo 已创建目录而第二次检查未通过，错误信息会列出之前不存在的路径，以便你检查并移除。

允许组写入的目录可以使用，因为 Homebrew 的标准布局会为管理员组授予写入权限，mise 对组成员和所有者的信任程度相同。此检查仅读取所有者和权限位，不检查向其他用户或组授予写入权限的访问控制列表（ACL），请自行移除这类条目。对于拒绝使用的前缀，mise 不会更改任何内容，连通常会清理的锁文件也会保留。

## 故障排查

| 现象                                       | 处理方法                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 链接冲突                                   | 移动或删除列出的文件前，请先确认每个文件由哪个程序管理。再次运行 `apply` 不会覆盖这些文件。                                    |
| `formula uses ...` 或不支持的功能          | mise 无法构建此 formula。请使用 Homebrew 安装，或移除此条目。                                                              |
| 已安装，但找不到命令                      | 确认 `<prefix>/bin` 已加入 `PATH`，并检查该 formula 是否为[仅 keg](#keg-only-formulae)。                                    |
| 状态显示 `options mismatch` | 运行 `mise bootstrap packages apply` [使用配置的选项重新构建](#formula-options)。 |
| 状态显示 `needs repair`                   | 运行 `mise bootstrap packages apply` 恢复 formula 的链接。                                                               |

mise 尚未实现 `brew services`。
