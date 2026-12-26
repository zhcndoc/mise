---
description: "通过 -E 或 MISE_ENV 选择配置环境，加载 mise.production.toml 等额外配置文件。"
socialDescription: "通过 -E 或 MISE_ENV 加载 mise.production.toml 等额外配置文件。"
---

# 配置环境

配置环境会在 `mise.toml` 的基础上额外加载配置文件，例如 `mise.development.toml` 或 `mise.production.toml`。可使用 `-E` 或 `MISE_ENV` 选择环境；基础配置 `mise.toml` 仍会加载，同一目录中的环境文件则会覆盖其中的设置。

选择配置环境不会为应用设置 `NODE_ENV` 等变量。请在环境文件的[`[env]`](/environments/) 中自行定义这些变量。

## 尝试使用环境

::: code-group

```toml [mise.toml]
[env]
APP_MODE = "development"
```

```toml [mise.production.toml]
[env]
APP_MODE = "production"
```

:::

```sh
mise exec -- sh -c 'echo "$APP_MODE"'               # development
mise -E production exec -- sh -c 'echo "$APP_MODE"' # production
mise -E production config                           # list the loaded files
```

## 选择环境

由于环境选择会决定要加载哪些配置文件，因此不能在 `mise.toml` 中选择环境。请使用以下方式之一，优先级从高到低排列：

| 方式                 | 示例                                                                  |
| -------------------- | --------------------------------------------------------------------- |
| CLI flag             | `mise -E production run deploy` or `--env production`                 |
| Environment variable | `MISE_ENV=production`                                                 |
| `.miserc.toml`       | `env = ["production"]`; see [below](#setting-mise-env-in-miserc-toml) |

如需选择多个环境，请用逗号分隔：`mise -E ci,test run build` 或 `MISE_ENV=ci,test`。在同一目录中，若两个所选环境设置了相同的值，同类文件中后选的环境优先；但本地文件始终会覆盖共享文件（详见[文件名和优先级](#file-names-and-precedence)）。例如，选择 `ci,test` 时，`mise.ci.local.toml` 会覆盖 `mise.test.toml`。运行 `mise -E ci,test config` 可查看合并后的环境选择。

### 在 .miserc.toml 中设置默认环境 {#setting-mise-env-in-miserc-toml}

可将默认环境选择提交到 `.miserc.toml`。mise 会先于其他配置文件读取此文件：

```toml [.miserc.toml]
env = ["development"]
```

个人选择请写在不提交的 `.miserc.local.toml` 中，单台机器的选择请写在 `~/.config/mise/miserc.local.toml` 中。项目的 `.miserc.toml` 选中的环境会同时加载 `~/.config/mise/config.<env>.toml` 和项目自身的文件。有关所有位置以及文件的合并方式，见 [`.miserc.toml`](/configuration.html#miserc)。

### 为环境组命名 {#env-sets}

如果需要让多台机器同时选择多个环境，可以在共享的 `miserc.toml` 中使用 [`env_sets`](/configuration/settings.html#env_sets) 为环境组命名，然后选择对应名称：

```toml [miserc.toml]
[env_sets]
server = ["server", "ssh", "pac"]
workstation = ["workstation", "ssh", "pac", "raycast"]
```

```toml [~/.config/mise/miserc.local.toml]
env = ["workstation"]
```

这台机器依次加载 `workstation`、`ssh`、`pac` 和 `raycast`，<code v-pre>{{ mise_env }}</code> 保存该列表。`-E workstation` 和 `MISE_ENV=workstation` 的展开结果相同。名称不属于环境集时就指单个环境，因此 `env = ["workstation", "ci"]` 也可使用。环境集只展开一层，不能嵌套其他环境集。重复列出的环境保留首次出现的位置。

项目 `.miserc.toml` 不能定义与系统或全局 `miserc.toml` 中相同名称的环境组，也不能定义与其选择的环境同名的组。

## File names and precedence {#file-names-and-precedence}

在项目目录中，此表中位置较高的文件会覆盖位置较低的文件：

| 文件                    | 用途                                                   |
| ----------------------- | ----------------------------------------------------- |
| `mise.<env>.local.toml` | 单个环境的个人覆盖设置，不提交                        |
| `mise.local.toml`       | 个人覆盖设置，不提交                                   |
| `mise.<env>.toml`       | 单个环境的共享配置                                     |
| `mise.toml`             | 共享配置                                               |

因此，选择 `production` 环境时，你的 `mise.local.toml` 会覆盖已提交的 `mise.production.toml`。如果只想覆盖某个环境的值，请将其写入 `mise.production.local.toml`。请将 `mise.local.toml` 和 `mise.*.local.toml` 加入 `.gitignore`。

其他项目配置位置也使用相同的环境命名方式，例如 `mise/config.<env>.toml`、`.mise/config.<env>.toml` 和 `.config/mise.<env>.toml`；详见[配置文件位置](/configuration.html#mise-toml)。在同一目录中，`mise/config.<env>.toml` 等环境文件会覆盖所有不带环境名的共享文件；`mise/config.local.toml` 等本地文件会覆盖这两类文件；`mise/config.<env>.local.toml` 等环境本地文件则会覆盖所有其他文件。在每一层中，后选的环境优先。

全局配置目录（`~/.config/mise`）中的 `config.<env>.toml` 和 `config.<env>.local.toml` 也遵循相同顺序，因此 `config.local.toml` 会覆盖 `config.<env>.toml`。

如果设置了[`override_config_filenames`](/configuration/settings.html#override_config_filenames)，其中的文件名会替代 `mise.toml`、`mise.local.toml` 等默认名称。`mise.<env>.toml` 和 `mise.<env>.local.toml` 等环境文件仍会加载。

## 写入环境文件

除非使用子命令自身的 `--env` 标志指定环境，否则 `mise use` 和 `mise set` 都会写入共享文件：

```sh
mise use --env staging node@24                             # writes mise.staging.toml
mise set --env staging API_URL=https://staging.example.com # writes mise.staging.toml
```

放在子命令前的全局 `-E`（例如 `mise -E staging set ...`）只用于选择要加载的文件；写入目标仍是共享配置 `mise.toml`。如果环境文件不存在，两个命令都会创建该文件。完整规则请参阅[mise 写入哪个文件](/configuration.html#target-file-for-write-operations)。

## 在任务和模板中使用环境

要让某个任务始终使用指定环境，请设置其 [`mise_env`](/tasks/task-configuration.html#mise-env)。

mise 会将所选环境以逗号分隔后作为 `MISE_ENV` 导出给任务和其他子命令。模板可通过 <code v-pre>{{ mise_env }}</code> 读取相同的列表：

```mise-toml [mise.toml]
[tasks.deploy]
run = """
{% if mise_env is not defined %}echo "select an environment with -E" >&2; exit 1{% endif %}
echo deploying to {{ mise_env | first }}
"""
```

`mise -E staging run deploy` 会输出 `deploying to staging`；`mise run deploy` 则会因 `select an environment with -E` 而失败。未选择环境时，`mise_env` 未定义。此时直接使用 <code v-pre>{{ mise_env }}</code> 或 `join` 等过滤器都会导致渲染失败，但 `first` 会返回空值而不报错。使用前请检查 `mise_env is defined`。[平台环境](#platform-environments)不会包含在 `MISE_ENV` 或 `mise_env` 中。

<a id="conf-d-environments"></a>

## conf.d 环境

::: warning 迁移进行中
在 mise 2027.8.10 之前，按环境区分的 `conf.d` 文件名需要手动启用。默认情况下仍会加载所有非隐藏的 TOML 片段，包括 `node.tools.toml`。

片段名称中的点号即将弃用。请在 mise 2027.8.10 发布前将点号改为连字符，例如改为 `node-tools.toml`。从该版本开始，第一个点号后的后缀将用于选择环境。
:::

如需现在启用此功能，请在 `miserc.toml` 文件中设置 `env_conf_d = true`，或设置 `MISE_ENV_CONF_D=true`。之后，`mise/conf.d`、`.mise/conf.d` 和 `.config/mise/conf.d` 中的片段会像其他配置文件一样使用环境后缀：

```text
mise/conf.d/tools.toml                    # always loaded
mise/conf.d/tools.local.toml              # always loaded, usually gitignored
mise/conf.d/tools.development.toml        # MISE_ENV=development
mise/conf.d/tools.development.local.toml  # MISE_ENV=development, usually gitignored
```

各类片段与目录中同类文件处于相同的加载阶段，因此 `tools.local.toml` 与 `config.local.toml` 一同加载：它覆盖 `tools.toml`、`config.toml` 和 `tools.development.toml`，但不会覆盖 `tools.development.local.toml`。未启用 `env_conf_d` 时，各片段在目录自己的配置前按字母顺序加载，因此 `tools.toml` 会覆盖 `tools.local.toml`。

Because this setting controls config discovery, set it in `miserc.toml` or the
environment; in `mise.toml` it is too late. To keep the old behavior without the
deprecation warning during the migration, set `env_conf_d = false` explicitly.
项目的 `.miserc.toml` 只对项目目录作出此设置：`~/.config/mise/conf.d` 和 `/etc/mise/conf.d` 中的片段仍遵循 `MISE_ENV_CONF_D` 以及全局和系统 `miserc.toml` 文件。

## 平台环境

启用[`auto_env`](/configuration/settings.html#auto_env) 后，mise 还会根据当前平台将以下环境视为生效的配置环境：

| 环境           | 值                                                   |
| ------------- | ----------------------------------------------------- |
| `{os_family}` | `unix` (not defined on Windows; use `windows`)        |
| `{os}`        | `linux`, `macos`, `windows`                           |
| `{distro}` | Linux 上的 `alpine`、`arch`、`debian`、`fedora`、`suse` |
| `wsl` | 在 WSL 发行版中 |
| `{os}-{arch}` | such as `linux-x64`, `macos-arm64`, or `windows-x64`  |

体系结构使用 mise 中的名称：`x86_64` 会映射为 `x64`，`aarch64` 会映射为 `arm64`。

发行版系列取自 `/etc/os-release` 中的 `ID` 和 `ID_LIKE` 条目，以首个出现在表中的值为准。因此 Ubuntu 和 Linux Mint 归为 `debian`，Manjaro 归为 `arch`，Rocky Linux 归为 `fedora`。`ubuntu` 视为 `debian`，`rhel` 和 `centos` 视为 `fedora`，`opensuse` 视为 `suse`。未列出上述任一名称的发行版（例如 NixOS）不会获得发行版环境。最多只会有一个发行版环境。

mise 通过 WSL 添加到发行版中的内容（`/run/WSL` 或 `binfmt_misc` 中的 `WSLInterop` 条目）识别 WSL，因此运行在 WSL 内核上的容器（如 Docker Desktop 中的容器）不算 WSL。没有 `/run/WSL` 时，带有 Docker 或 Podman 容器标记（`/.dockerenv` 或 `/run/.containerenv`）的文件系统绝不会被视为 WSL。

这些名称描述的是运行 mise 的机器。[远程初始化](/bootstrap/remote.html)时，由目标主机上的 mise 根据当地生效的 `auto_env` 设置进行检测。

之后，所有配置位置中的 `mise.windows.toml`、`mise.macos-arm64.toml` 和 `mise.unix.toml` 等文件及其 `.local.toml` 变体都会自动加载；mise 还会选择对应的锁文件，例如 `mise.windows.lock`。

平台环境的优先级低于你选择的环境。从低到高依次为 `unix`、`{os}`、`{distro}`、`wsl`、`{os}-{arch}`，然后是通过 `-E` 或 `MISE_ENV` 指定的条目。因此，如果某个工具在 `config.debian.toml` 和 `config.wsl.toml` 中均有设置，会采用 WSL 的值，而 `config.linux-x64.toml` 会覆盖这两者。与选择多个环境时一样，此顺序适用于同类文件之间，因此 `mise.linux.local.toml` 仍会覆盖 `mise.ci.toml`。这些环境会影响配置文件发现、锁文件选择和[初始化软件包的 `env` 条件](/bootstrap/packages/#by-config-environment)。<code v-pre>{{ mise_env }}</code> 和传给任务的 `MISE_ENV` 变量只会列出你选择的环境。

与其他环境一样，在 `mise.debian.toml` 中声明的工具锁定在 `mise.debian.lock` 中，Debian 系机器会自动选择这个锁文件（任何通过 `MISE_ENV` 或 `-E` 选择 `debian` 的机器也一样）。`mise.toml` 中的工具仍锁定在 `mise.lock` 中，由所有机器共享。

### 推出

`auto_env` 默认关闭。mise 2027.6.0 将默认开启它。从 2026.12.0 起到那时，mise 发现按新默认设置将会加载的平台配置文件时会发出警告。

::: warning 你可能已在使用的名称
如果你自行选择名为 `alpine`、`arch`、`debian`、`fedora`、`suse` 或 `wsl` 的环境，例如用来表示机器角色，开启 `auto_env` 后，每台匹配的机器都会加载相应文件，无论 `MISE_ENV` 是否指定该环境。通过 `env = "debian"` 限定的[初始化软件包](/bootstrap/packages/#by-config-environment)也会在这些机器上生效。发行版名称和 `wsl` 比 `unix`、`{os}` 及 `{os}-{arch}` 引入得晚。如果你之前已经设置 `auto_env = true`，升级后这些新名称就会生效，且不会发出警告。请重命名用于指定角色而非平台的文件。
:::

要立即作出选择，请在 `.miserc.toml` 中设置：

```toml [.miserc.toml]
auto_env = false # keep the old behavior and silence the warning
```

设置 `auto_env = true` 可启用新行为，也可以使用 `MISE_AUTO_ENV=true` 或 `MISE_AUTO_ENV=false`。与 `env` 一样，此设置会控制配置发现，因此在 `mise.toml` 中设置无效。

## 相关内容

- [Bootstrap 模块](/bootstrap/modules.html)：为每种机器角色提供一个环境文件，并在每台机器上分别选择
