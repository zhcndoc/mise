---
description: "安装 Node.js、Python 等工具，为各项目选择版本，并升级或移除工具。"
---

# 开发工具 {#dev-tools}

**项目已指定 Node？**[审阅检出副本](/learn/join.html)后，运行 `mise install` 安装项目工具。如果团队要求[锁定安装](/dev-tools/lock-ci.html)，使用 `mise install --locked`。用 `mise ls --current node` 检查选中的版本和源文件。

## 为项目添加工具 {#add-a-tool-to-a-project}

要添加 Node，请在项目目录运行 `mise use node@24`。需要时会安装匹配的发行版，并在配置中记录请求。提交前请审查差异。在新项目中，文件如下。

```toml [mise.toml]
[tools]
node = "24"
```

两种情况下，都可以在不更改 Shell 的情况下检查可执行文件。

```sh
mise exec -- node --version
# v24.x.x
```

如果直接运行 `node --version` 打印了不同版本，请[检查激活状态和 PATH](/diagnose.html#activation)。如果两条命令的结果一致，但你原本预期使用更新的发行版，请[追踪版本请求](/dev-tools/versions.html#how-requests-resolve)。

## 常用命令 {#choose-the-right-command}

| 目标                                   | 命令                                  |
| -------------------------------------- | ------------------------------------- |
| 添加或更改项目的工具版本               | `mise use node@24`                    |
| 设置个人默认版本                       | `mise use --global node@24`           |
| 安装项目声明的工具                     | `mise install`                        |
| 同时安装项目任务所需的工具             | `mise install --include-task-tools`   |
| 临时运行某个版本，不保存配置           | `mise exec node@24 -- node --version` |
| 查看此目录使用的工具                   | `mise ls --current`                   |
| 列出可安装的版本                       | `mise ls-remote node`                 |
| 查看命令实际运行的可执行文件           | `mise which node`                     |
| 查看有新版本可用的工具                 | `mise outdated`                       |
| 按当前版本请求升级                     | `mise upgrade node`                   |
| 升级并改写版本请求                     | `mise upgrade --bump node`            |
| 从项目中移除工具                       | `mise unuse node`                     |
| 删除已安装的版本                       | `mise uninstall node@22`              |

[`mise use`](/cli/use.html) 会安装版本并将请求写入项目的 `mise.toml`。添加 `--pin` 可改为写入解析后的确切版本；添加 `--global` 可将个人默认版本写入 `~/.config/mise/config.toml`；添加 `--path` 可指定文件。详情参阅[写入操作使用的配置文件](/configuration.html#target-file-for-write-operations)。`mise use` 无法更改当前运行命令的 Shell：激活后的 Shell 会在下一个提示符处应用更改，而 `mise exec` 和任务每次运行时都会读取配置。

[`mise install`](/cli/install.html) 安装工具，但不会更改任何配置：

- `mise install node@24.11.1` 安装指定版本。
- `mise install node@24` 安装最新的 24.x 版本。
- `mise install node` 安装配置所选择的版本。
- `mise install` 安装所有已配置的工具，但会跳过标记为 [`lazy = true`](/dev-tools/shims.html#lazy-tools) 的工具；添加 `--include-lazy` 也可安装这些工具。
- `mise install --include-task-tools` 还会安装当前作用域内任务所需的工具，但不会运行任务，可用于预热 CI、容器或离线缓存。添加 `--monorepo` 可包含所有已配置的 monorepo 根目录。

[`mise exec`](/cli/exec.html) 会读取相同的配置文件，因此即使没有激活 Shell 或使用 shims，也可以在任意命令前加上 `mise exec --`。例如，设置别名 `alias mx='mise exec --'` 可以减少输入。运行任务时，[`mise run`](/tasks/) 会加载相同的工具和环境。

## mise 如何选择工具 {#how-tools-are-selected}

1. mise 会读取当前目录、父目录和全局配置中的 `mise.toml` 及其他配置文件。离当前目录较近的文件会覆盖上层文件；参阅[配置文件位置](/configuration.html#mise-toml)。
2. [注册表](/registry.html)会将 `node` 这样的简写映射到[后端](/dev-tools/backends/)，由后端列出版本并安装工具。
3. 后端会解析[版本请求](/dev-tools/versions.html)，例如 `24` 或 `latest`。mise 会先复用匹配的已安装版本，然后才查找更新版本；也可通过[锁文件](/dev-tools/mise-lock.html)固定解析结果。
4. mise 会将所选工具加入命令、任务或 Shell 的 `PATH`。`mise exec` 和 `mise run` 会先安装缺失的工具。

每个版本只会安装一次，存放在 `~/.local/share/mise/installs/<tool>/<version>`。选择该版本的项目都使用同一份安装，详见[目录](/directories.html#local-share-mise-installs)。

mise 也会读取 `.tool-versions` 文件。要读取 `.nvmrc`、`.python-version` 等其他工具使用的版本文件，必须启用[惯用版本文件](/dev-tools/versions.html#idiomatic-version-files)。如果你从 asdf 迁移而来，请参阅[从 asdf 迁移](/dev-tools/comparison-to-asdf.html)。运行 `mise config ls` 可查看某个目录中生效的配置文件。

## Shell、编辑器和脚本 {#shells-editors-and-scripts}

- 在交互式 Shell 中，[激活 mise](/shell-setup.html)，这样 `PATH` 和项目环境变量会在每次出现提示符时更新。
- 在编辑器和 IDE 中，如果程序需要稳定的可执行文件路径，请使用 [shims](/dev-tools/shims.html) 或[编辑器集成](/ide-integration.html)。
- 在脚本和 CI 中，运行 `mise exec -- <command>` 或 `mise run <task>`；参阅[持续集成](/continuous-integration.html)。

[Shims](/dev-tools/shims.html#overview) 对这三种方式进行了比较。

## 升级工具 {#upgrade-tools}

[`mise outdated`](/cli/outdated.html) 会列出存在符合当前版本请求的新版本的工具。添加 `--bump` 可改为与所有版本中的最新版本比较。

[`mise upgrade`](/cli/upgrade.html) 会安装各版本请求范围内的最新发行版。如果 `mise.toml` 中设置了 `node = "24"`，运行 `mise upgrade node` 会安装最新的 24.x 版本，同时保持 `mise.toml` 不变。如果项目使用[锁文件](/dev-tools/mise-lock.html)，mise 会将 `mise.lock` 更新为新版本。

`--bump` 会升级到最新发行版，并以相同精度改写版本请求：`node = "24"` 会变为 `node = "26"`，而 `node = "24.11.1"` 会变为最新的确切版本。如果你像 `mise upgrade --bump node@latest` 这样指定了请求，mise 会改为写入该请求。

```sh
mise upgrade --dry-run      # show what would change
mise upgrade --interactive  # pick tools from a list
mise upgrade --bump --no-global # bump only tools in project config
mise upgrade --global       # upgrade only tools in global config
```

即使项目为某个工具设置了自己的版本，`--global` 也只会升级全局配置中的请求，并且绝不会更改项目配置或锁文件。`mise outdated --global` 会报告将要安装的版本。工具的自动更新功能也会使用这两个命令；参阅[自动更新工具](/dev-tools/self-updating-tools.html)。

升级后，mise 会等到 [`upgrade.prune_after`](/configuration/settings.html#upgrade.prune_after) 指定的时间过去后，再安排删除被替换的版本，让仍在运行的程序可以继续使用它。传入 `--prune` 可立即删除，传入 `--no-prune` 可保留；将 [`upgrade.auto_prune`](/configuration/settings.html#upgrade.auto_prune) 设为 `false`，可默认保留被替换的版本。

要在 GitHub 上定期更新，可用 `mise upgrade --pr --dry-run` [预览自动拉取请求](/dev-tools/upgrade-prs.html)（实验性）。已经在用 Renovate 或 Dependabot？请先[比较一个更新分组](/dev-tools/update-migration.html#pilot)，再切换。

## 自动更新工具 {#automatic-tool-updates}

全局配置（`~/.config/mise/config.toml`）中的工具可以自动保持更新。在对应条目中设置 `auto_update`：

```toml [~/.config/mise/config.toml]
[tools]
claude = { version = "latest", auto_update = true }
node = { version = "24", auto_update = "6h" }
```

当 shim 或 `mise exec` 即将运行该工具，而距上次检查已超过间隔时，mise 会先对该工具运行 `mise upgrade`，显示常规安装进度，然后运行新版本。更新不会超出版本请求范围：`node = "24"` 会更新到最新的 24.x，不会更新到 26。如果更新失败或处于离线状态，mise 会发出警告并运行当前已安装的版本。

在通过 [`mise activate`](/shell-setup.html) 激活的 Shell 中，工具会直接从 `PATH` 运行，命令执行前没有其他程序拦截。因此，当某个工具到达检查时间时，mise 会在 Shell 提示符出现时于后台启动更新，不会阻塞提示符。更新完成且 Shell 在提示符处刷新环境后，命令才会使用新版本。更新输出会被丢弃；如果失败，`mise doctor` 会显示错误。

`auto_update = true` 会按照 [`tool_update.check_duration`](/configuration/settings.html#tool_update.check_duration) 指定的间隔检查更新。也可以用 `"6h"` 这样的时长为该工具单独设置间隔。小于一小时的间隔会自动提升为一小时。

要在更新工具前将 mise 更新到最新版，请同时设置 [`tool_update.self_update_first`](/configuration/settings.html#tool_update.self_update_first) 和 [`self_update.auto`](/configuration/settings.html#self_update.auto)。此后每次自动更新会先更新 mise。若该步骤失败，则跳过工具更新，错误可在 `mise doctor` 中查看。

如果不想逐个标记工具，而要更新全局配置中的所有工具，可将 [`tool_update.global_auto`](/configuration/settings.html#tool_update.global_auto) 设为 `true` 或一个间隔。工具自身的 `auto_update` 设置优先级更高，因此可用 `auto_update = false` 将其排除：

```toml [~/.config/mise/config.toml]
[settings]
tool_update.global_auto = "12h"

[tools]
claude = "latest"
node = { version = "24", auto_update = "6h" }
python = { version = "3.13", auto_update = false }
```

::: tip 24 小时的延迟可能意味着最长 48 小时
更新会遵循 [`minimum_release_age`](/security/release-age.html#minimum-release-age)，所有[后端](/security/release-age.html#which-backends-have-a-default)默认值均为 `24h`。若后端会报告发布日期，某个版本需在发布 24 小时后才符合更新条件，而 mise 要到下次检查时才会发现它。因此，如果至少每个检查间隔启动一次工具，更新会在发行版发布后的 24 至 48 小时内完成；如果没有启动，则还会更晚。无法确定发布日期的版本不会被延迟，mise 在安装时会发出警告。
:::

要延长等待时间，可在工具条目中设置 `minimum_release_age`：

```toml [~/.config/mise/config.toml]
[tools]
node = { version = "24", auto_update = "6h", minimum_release_age = "3d" }
```

### 更新时机和范围 {#automatic-update-rules}

- 只能在全局配置中启用此功能，项目配置不能启用。如果项目为某个工具设置了自己的版本，则在该项目中运行时不会更新它。
- 启动工具时只会检查正在运行的工具：`mise exec -- npm test` 不会更新 `claude`。在已激活的 Shell 中，提示符出现时会检查所有已启用且间隔已到的工具。任务不会更新工具。
- `node = "24.11.1"` 这样的确切版本不会自动更新。如果全局锁文件（`mise lock --global`）固定了该工具，更新时会将锁文件条目改为新版本。项目配置和锁文件绝不会被修改。
- 只会更新已安装的工具。尚未安装版本的工具（例如尚未运行过的[延迟安装工具](/dev-tools/shims.html#lazy-tools)）会保持不变，直到其他操作安装它。
- 离线、在 CI 中或设置了 `locked = true` 时，不会运行更新。
- 旧版本会按照 `mise upgrade` 后相同的计划清理。
- 如果工具上次更新失败，`mise doctor` 会显示错误。

### 定期更新 {#scheduled-tool-updates}

如果希望按计划检查更新，让工具即使在没有使用 Shell 时也保持最新，可在全局配置中声明 `tool-update` 服务，然后运行 `mise bootstrap services apply`：

```toml [~/.config/mise/config.toml]
[bootstrap.services.mise-tool-update]
builtin = "tool-update"
```

该服务每小时检查一次，并在各工具的更新间隔到期时更新它们。启用该服务后，工具启动和 Shell 提示符本身不会触发更新。参阅[用户服务](/bootstrap/services.html#user-services)。

## 移除工具 {#remove-tools}

| 命令                     | 修改配置            | 删除已安装版本                                                |
| ------------------------ | ------------------- | ------------------------------------------------------------- |
| `mise unuse node`        | 移除版本请求        | 删除所有受跟踪配置和工具存根都不再需要的版本                  |
| `mise uninstall node@22` | 否                  | 删除指定版本；`--all` 会删除该工具的所有版本                  |
| `mise prune`             | 否                  | 删除所有受跟踪配置和工具存根都不再需要的版本                  |

[`mise unuse`](/cli/unuse.html) 会修改第一个声明该工具的已加载配置文件，也可以用 `--path`、`--global` 或 `--env` 指定文件。版本参数匹配配置中原样写入的请求，因此 `node = "24"` 应使用 `mise unuse node@24` 移除，而不是使用解析后的版本。添加 `--no-prune` 可保留已安装版本。

[`mise uninstall`](/cli/uninstall.html) 会删除已安装版本，但保留配置；因此，下次运行 `mise install` 时，仍在配置中的工具会再次安装。

[`mise prune`](/cli/prune.html) 会删除 mise 用过的配置文件和运行过的工具存根均不再需要的版本。mise 在 `~/.local/state/mise/tracked-configs` 和 `tracked-stubs` 中记录这些文件。它会保留有进程正在运行的版本。如果 mise 无法看到你的部分进程，例如 Linux 和 macOS 上使用 `mise exec --deny-write` 或 macOS 上使用 `mise exec --deny-env` 时，它不会删除任何内容。用 `mise ls --prunable` 或 `mise prune --dry-run` 查看将删除哪些版本。

如果 mise 无法读取某份已记录的配置，例如配置无效、未受信任或无法访问，它会保留上次读取时该配置所需的版本。对于含有未知顶层字段（如误将 `[tools]` 写成 `[tool]`）或任务文件加载失败的配置，其中缺失的工具同样会被保留。此类配置中也包括曾被 `mise upgrade` 或 `mise unuse` 替换或移除的版本。`mise prune` 会列出为这些配置保留的内容及原因。要让旧版本可以被清理，请修复、信任或删除该文件，或将其加入 [`ignored_config_paths`](/configuration/settings.html#ignored_config_paths)。在项目中安装工具时，以及 mise 检查全部已记录配置时，会记住所需的版本；`mise prune`、`mise upgrade` 和 `mise unuse` 都会执行这种检查。

删除已记录的文件后，对应版本会立即失去保护，包括位于未挂载驱动器上的项目。如果此后文件没有恢复，mise 会在一周后忘记它；运行 `mise prune` 时则会立即忘记。如果连续 [`prune.forget_unused_after`](/configuration/settings.html#prune.forget_unused_after) 指定的时间（默认 90 天）内没有 mise 命令加载或运行某文件，mise 也会忘记它。以后回到项目并再次运行 mise 时，项目会重新被记录；可以在那里运行 `mise install`，重新安装期间被清理的工具。

## 自动安装 {#auto-install-mechanisms}

如果缺少已配置的工具，mise 可以自动安装，而不是直接失败。将 [`auto_install`](/configuration/settings.html#auto_install) 设为 `false` 会关闭下表中的前四种情况；[`auto_install_disable_tools`](/configuration/settings.html#auto_install_disable_tools) 可列出要跳过自动安装的工具。延迟安装工具仍会在首次使用时安装。

| 运行场景                                                                  | mise 安装的内容                                                | 控制设置                                                                                                          |
| ------------------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 运行 `mise exec`                                                          | 安装配置选择的缺失工具                                        | [`exec_auto_install`](/configuration/settings.html#exec_auto_install)                                             |
| 运行 `mise run`                                                           | 安装任务需要的缺失工具                                        | [`task.run_auto_install`](/configuration/settings.html#task.run_auto_install)                                     |
| 激活的 Shell 中的未知命令，或指向缺失版本的 shim                        | 提供该命令的已配置工具                                        | [`not_found_auto_install`](/configuration/settings.html#not_found_auto_install)                                   |
| 配置中未提及的未知命令                                                    | 提供该命令的唯一注册表工具，并将其添加到全局配置              | [`not_found_auto_install_registry`](/configuration/settings.html#not_found_auto_install_registry)，默认关闭     |
| [延迟安装工具](/dev-tools/shims.html#lazy-tools)中的命令                  | 首次使用时安装该工具                                          | 工具的 `lazy = true`                                                                                              |

关闭自动安装后，`mise exec` 会警告工具缺失，然后运行 `PATH` 上已有的同名命令。命令未找到处理器通过注册表中的命令名称查找工具，因此在 `cargo:some-crate` 这样的原始后端工具安装过某个版本之前，处理器无法安装它；参阅[故障排查](/troubleshooting.html#auto-install-on-command-not-found-does-not-trigger)。

## 工具选项 {#tool-options}

要为工具设置选项，请用表代替版本字符串。`os`、`depends` 和 `postinstall` 等选项适用于所有工具，其他选项由各工具的后端提供：

```toml [mise.toml]
[tools]
# install ripgrep only on Linux and macOS
ripgrep = { version = "15", os = ["linux", "macos"] }
# run a command each time mise installs a Node.js version
node = { version = "24", postinstall = "corepack enable" }
```

[工具选项](/dev-tools/tool-options.html)列出了所有工具通用的选项，并介绍命令行写法、模板、工具依赖，以及遇到后端不支持的选项时 mise 的处理方式。各后端专用选项见对应的[后端页面](/dev-tools/backends/)。

## 系统级安装 {#system-installations}

`mise install --system` 会将工具安装到共享目录，默认是 `/usr/local/share/mise/installs`，这样机器上的每个用户账户都能使用同一份安装。请以普通用户身份运行；在 Unix 上，mise 只会在写入受保护目录时调用 `sudo`。支持的后端、目录和 sudo 设置见[系统级安装](/dev-tools/system-installs.html)。

## 缓存 {#caching-and-performance}

mise 会在一段时间内复用工具的远程版本列表：安装时最长复用到工具的
[`minimum_release_age`](/configuration/settings.html#minimum_release_age)，报告最新版本时则按
[`fetch_remote_versions_cache`](/configuration/settings.html#fetch_remote_versions_cache) 设置复用。运行 `mise cache clear <tool>` 可刷新列表。另请参阅[缓存](/cache-behavior.html)；若激活导致 Shell 提示符变慢，请参阅[Shell 提示符缓慢](/troubleshooting.html#slow-shell-prompts)。

## 后续步骤 {#next-steps}

- [版本请求和版本文件](/dev-tools/versions.html)介绍请求语法、版本解析及 `.tool-versions`、`.nvmrc` 等文件。
- [注册表](/registry.html)列出 mise 识别的工具简称。[后端](/dev-tools/backends/)介绍如何安装没有简称的工具，例如 `github:owner/repo`。
- [核心工具](/core-tools.html)汇总了 Node.js、Python、Go 等由 mise 自行安装的语言指南。
- [锁文件](/dev-tools/mise-lock.html)记录解析后的版本和校验和，使所有人都能获得相同的构建。
- [更新拉取请求](/dev-tools/upgrade-prs.html)通过定期创建 GitHub 拉取请求，让工具、锁文件和项目依赖保持最新。
- [Shims](/dev-tools/shims.html)介绍编辑器等不访问已激活 shell 的程序，以及延迟安装工具和命令包装器。
- [Git 托管平台令牌](/dev-tools/github-tokens.html)介绍 GitHub 的速率限制及如何从私有仓库安装。
- [工具别名](/dev-tools/aliases.html)可以将工具名指向另一个后端，或为版本请求命名。
- [工具桩](/dev-tools/tool-stubs.html)是提交到仓库的可执行文件，各自安装并运行一个工具。
