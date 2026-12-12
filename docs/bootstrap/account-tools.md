---
description: "通过 mise bootstrap 以其他账户的身份安装工具，例如 CI 运行器的服务账户。"
---

# 其他账户的工具

`[tools]` 为运行 `mise bootstrap` 的账户安装工具。`[bootstrap.tools.<account>]` 以同一台机器上另一个账户的身份，将工具装入该账户自己的 mise 数据目录，例如为运行 CI 运行器的服务账户安装 Rust 工具链。

## 示例

以下配置为 `mise-ci` 账户安装稳定版 Rust、rustfmt 和 clippy，并将 rustup 和 cargo 放在其主目录以外的位置：

```toml
[bootstrap.tools.mise-ci]
tools = { "rust[components=rustfmt,clippy]" = "stable" }
env = { CARGO_HOME = "/opt/mise-ci/cargo", RUSTUP_HOME = "/opt/mise-ci/rustup" }
mise = "/usr/local/libexec/mise"
```

`mise` 指定该账户执行的 mise 程序，见[选择该账户运行的 mise](#which-mise)。

mise 会以该账户的身份安装工具，因此该账户必须能创建或写入 `CARGO_HOME` 和 `RUSTUP_HOME`。需事先准备这些目录：可以在 [`[bootstrap.directories]`](/bootstrap/files.html) 中声明 `/opt/mise-ci` 并将所有者设为 `mise-ci`，也可以用其他方式创建。

先预览再应用。`files` 会在 `tools` 安装工具之前应用 `[bootstrap.directories]`；如果也由初始化流程创建账户，请加上 `accounts`：

```sh
mise bootstrap --only files,tools --dry-run
mise bootstrap --only files,tools
```

`mise bootstrap status` 会为每个工具显示一行 `account-tool`，并列出其安装目录。

每个条目都相当于该账户自己的小型 `mise.toml`：`tools` 像 `[tools]` 一样指定工具和版本，`env` 设置安装时的环境变量。运行工具安装步骤时该账户必须已经存在；可在 [`[bootstrap.users]`](/bootstrap/accounts.html) 中声明账户，以便在同一次运行的较早阶段创建它。

## mise 如何以该账户的身份运行 {#how-mise-runs-as-the-account}

发起初始化的用户通常无权读取其他账户的主目录或写入其数据目录，因此 mise 会像处理[用户和用户组](/bootstrap/accounts.html#before-you-apply)时一样，通过 sudo 启动具有提升权限的 mise 进程，再用该进程以目标账户的身份运行 `mise install`：

- 使用该账户的用户 ID、主组和附加组；
- 使用干净的环境：`HOME`、`USER` 和 `LOGNAME` 取自该账户，`SHELL` 为 `/bin/sh`，`PATH` 为系统默认值，因此即使该账户的登录 Shell 为 `/usr/bin/false` 也可以运行；
- 以 `/` 为工作目录，因此该账户无需能够访问你运行 `mise bootstrap` 的目录；
- 使用 `--no-config`，让安装内容独立于你的配置和目标账户主目录里的 `mise.toml`。

### 选择该账户运行的 mise {#which-mise}

默认情况下，目标账户和你使用同一个 `mise` 可执行文件。在 macOS 和许多 Linux 系统上，其他账户无法进入你的主目录，所以如果 mise 位于 [`mise bootstrap remote`](/bootstrap/remote.html) 安装它的 `~/.local/bin` 中，会报错 `account 'mise-ci' cannot run ...`。

将 `mise` 设为该账户有权执行的副本，例如[拉取模式](/bootstrap/pull.html)运行的 root 所有的副本：

```toml
[bootstrap.tools.mise-ci]
tools = { "rust[components=rustfmt,clippy]" = "stable" }
mise = "/usr/local/libexec/mise"
```

mise 会先切换到该账户的用户和组，再以该账户的权限启动程序。因此，UID 为 0 的账户（如 `root`）会以 root 身份运行它。mise 会拒绝具有 setuid 或 setgid 位的可执行文件，因为这类文件运行时可能获得超出账户自身的权限。它会在检查之前解析链接，再运行解析得到的文件。如果初始化以 root 身份运行，则该文件及路径上的每个目录和链接都必须归 root 所有，且组和其他用户均无写权限，以免其他人在检查之后、运行之前替换文件。在 Linux 上，mise 还禁止 exec 赋予额外权限（`PR_SET_NO_NEW_PRIVS`），包括文件能力。这里必须指定绝对路径，且该路径必须存在于应用此配置的每台主机上。也可以将 mise 装到所有账户都能执行的位置，比如 `/usr/local/bin/mise`，再用该副本运行初始化。

mise 以目标账户身份安装的工具会放在该账户的 mise 数据目录，默认为主目录下的 `~/.local/share/mise`。可在 `env` 中设置 `MISE_DATA_DIR` 来更改目录。

## 版本和选项 {#versions-and-options}

版本可以采用 `mise install` 接受的任何值，例如 `"22"`、`"stable"` 或 `"latest"`。以列表指定多个版本可并行安装它们。选项放在工具名称后的括号中：

```toml
[bootstrap.tools.mise-ci]
tools = { node = ["22", "24"], "rust[profile=minimal]" = "stable" }
```

mise 会以目标账户的身份对全部已声明的工具运行 `mise install`，只安装缺失的工具并保留已安装的版本。状态查询和 `--dry-run` 会以该账户的身份用 `mise where` 检查每个工具。如果 `"latest"` 等版本要求解析到尚未安装的新版本，mise 就会安装它；旧版本仍会保留。只要已安装该工具的任一符合条件的版本，状态查询和 `--dry-run` 就会将其视为已安装，因此新版本只有在工具安装步骤安装它时才会出现。

## 合并配置的方式 {#how-configs-combine}

当同一个配置根目录中有多个配置文件声明同一账户时，以最接近项目的声明为准，并采用该声明的全部内容，被包含文件中的声明优先级低于包含它的文件。mise 不会跨文件合并 `tools`、`env` 或 `mise`。不同配置根目录对同一个账户的声明必须一致，否则 mise 会报错并停止。

## 参考 {#reference}

| 字段 | 默认值 | 作用 |
| ------- | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `tools` | `{}` | 要安装的工具，以工具名为键；每个值是一个版本或版本列表 |
| `env` | `{}` | 安装时的环境变量，例如 `CARGO_HOME`；不能设置 `HOME`、`USER` 或 `LOGNAME` |
| `mise` | 运行初始化的 mise | 该账户运行的 mise 可执行文件的绝对路径，例如 `/usr/local/libexec/mise` |

`[bootstrap.tools]` 支持 Linux 和 macOS。
