---
description: "控制哪些项目配置可以运行代码、验证下载、延后新版本并限制 mise 启动的命令。"
socialDescription: "管理配置文件信任、下载验证、新版本延迟和命令限制。"
---

# 安全概览

mise 的各项安全措施分别覆盖从加载项目配置到运行命令的不同阶段。最先遇到的是[配置文件信任](#configuration-trust)，它决定仓库中的配置何时可以运行代码。

## mise 防护的风险

| 风险                                                                     | 控制措施                                        | 默认状态                                                     |
| ------------------------------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------ |
| 进入仓库或在其中运行 mise 时，仓库配置执行了代码                       | [配置文件信任](#configuration-trust)              | 开启                                                         |
| 自动化流程必须读取他人编写的配置                                        | [安全模式](#safe-mode)                            | 关闭；设置 `MISE_SAFE=1` 启用                                |
| 受信任的配置在审核后发生了变化                                          | [偏执模式](/paranoid.html)                        | 关闭                                                         |
| 下载内容遭到篡改或替换                                                  | [下载验证](#download-verification)                | 后端和上游项目支持时开启                                     |
| 新发布的版本存在恶意内容                                                | [最低发布时长](#minimum-release-age)              | 所有[后端](#which-backends-have-a-default) 默认延迟 24 小时  |
| 任务或命令读取、写入或访问了超出所需范围的内容                          | [沙箱](/sandboxing.html)                          | 关闭；仅支持 Linux 和 macOS                                  |
| 密钥进入了 Shell、日志或不需要它的进程                                  | [密钥](#secrets)                                  | 选择启用                                                     |

## 威胁模型 {#threat-model}

- **项目配置。** mise 假定全局和系统配置由你或管理员控制。[配置文件信任](#configuration-trust)限制项目配置在未经批准时能做什么。信任项目也意味着信任它的代码，因为受信任的配置可以用你的身份运行命令。部分命令会[隐式授予信任](#implicit-trust)，CI 默认信任项目配置。如果自动化只需读取还未审查的项目配置，请使用[安全模式](#safe-mode)。
- **工具和插件。** 请从受信任的来源选择工具、软件包、asdf 或 vfox 插件。插件和安装脚本可在安装期间以你的权限运行，无需等到你首次运行该工具。[下载验证](#download-verification)会根据后端和上游发布者提供的证据检查构件。评估发布者和软件本身的安全性仍需另行审查。
- **运行命令。** mise 以你的用户身份运行。可选的[沙箱](/sandboxing.html)会限制通过它运行的命令所能执行的受支持操作。mise 求值配置、安装工具和运行钩子时位于沙箱外。请在无法访问常用文件或凭据的隔离环境中运行不受信任的项目或工具。
- **资源耗尽。** mise 在授予信任前读取的输入，或来自网络的输入，不应使 mise 挂起、崩溃或无限消耗内存、磁盘或 CPU。能导致这些结果的输入属于安全缺陷。范围包括：
  - 尚未[信任](#configuration-trust)的项目配置、`.tool-versions` 和 `mise.lock`，以及无需信任的所有 `.miserc.toml`。这包括 `cd` 到刚克隆的仓库时，[`mise activate`](/cli/activate.html) 读取的内容
  - mise 在[安全模式](#safe-mode)下读取的任何内容
  - 远程元数据，例如版本列表、发行 API、校验和列表、注册表模板和 OAuth 响应
  - 下载的归档，例如解压缩炸弹或包含过多条目的归档，即使已通过[下载验证](#download-verification)

  受信任的配置及其运行的工具和任务不在此范围。受信任的配置已经可以用你的身份执行命令，因而配置中的循环或大量分配属于功能缺陷。你自行选择安装的大型工具也同样不在此范围。

<a id="configuration-trust"></a>

## 配置文件信任

项目配置可以运行代码。模板可以调用 `exec()`，hook 和 `[env]` 指令可以运行命令或更改 `PATH` 等变量，`postinstall` 等工具选项也会运行脚本。只有配置受信任后，mise 才会加载其中可能执行这些操作的内容。

<a id="what-needs-trust"></a>

### 哪些内容需要信任

不含模板语法（<span v-pre>`{{`</span>、`{%` 或 `{#`）且只包含以下内容的 `mise.toml` 不需要信任即可加载：

- `min_version`
- 值为版本字符串或版本字符串数组的 `[tools]` 条目，且满足以下条件。工具名中没有选项（如 `"tool[opt=value]"`）。`spm:` 名称未指向 github.com 或 gitlab.com 之外主机的 URL，否则 mise 会将托管平台的令牌发给该主机。通过 `http(s)` 获取的 `npm:` tarball URL、`npm:` Git URL 或 `pypi:` Git URL 也必须位于 github.com、gitlab.com 或 bitbucket.org，否则 mise 或 Git 会发送对应主机的 `~/.netrc` 或 Git 凭据助手中的登录信息。不使用将目录直接加入 `PATH` 的 [`path:`](/dev-tools/versions.html) 版本，也不使用可指定托管平台任意提交的 `ref:` 或 `rev:` 版本（如来自 fork 的拉取请求）。`tag:` 和 `branch:` 版本无需授予信任即可加载
- `[tasks]`, as long as no task lists `secrets`

Anything else needs trust, including tool option tables, `[env]`, `[hooks]`,
`[settings]`, `[tool_alias]` and `include`. mise ignores the `[settings]` of a
config that is not trusted, so a repository cannot change mirrors, build
commands or other settings before you trust it. Other files follow the same
idea:

- `.tool-versions` 只有在包含模板语法、`node[postinstall=...] 24` 等行内工具选项、上述需要信任的工具名，或 `path:`、`ref:` 或 `rev:` 版本时才需要信任。
- `.nvmrc` 等惯用版本文件只在包含 `path:`、`ref:` 或 `rev:` 版本时需要授予信任。
- 项目的 [`mise.lock`](/dev-tools/mise-lock.html) 会随配置一起读取。配置受信任前，锁文件只固定版本和校验和。如果条目指定的后端不同于工具键或注册表选定的后端、添加了选项，或锁定了 `ref:` 或 `rev:` 版本，mise 会忽略该条目，并从后端的常规位置下载，跳过锁文件中的 URL 和依赖图。
- 任务文件（包括 [`task_config.includes`](/tasks/task-discovery.html) 中的 TOML 文件）仅在包含模板语法或列出 `secrets` 时需要信任。`mise lock` 解析带选项的任务工具前仍会询问信任，与工具选项表相同。
- 运行[工具桩文件](/dev-tools/tool-stubs.html)无须信任，因为运行它本身就是批准。`mise lock` 也会读取 `mise.lock` 在 `tool-stubs` 下列出的桩文件，`mise generate tool-stub --lock` 会读取它要锁定的桩文件，这两种情况下项目配置须受信任。在安全模式下，两者均不会应用这些桩文件中的选项。
- [`.miserc.toml`](/configuration.html#miserc) 无须信任。它只包含用于决定加载哪些配置文件的早期设置，mise 从当前目录向上寻找它。项目的 `env` 列表可以添加环境，但不能删除或重排全局或系统 `miserc.toml` 选中的环境。项目环境排在全局环境之后并可覆盖后者，因此全局环境只能保障项目配置无法设置的选项，例如 `paranoid`。项目添加环境时，也会加载匹配的全局或系统 `config.<env>.toml`，因此不要在项目可能选中名称的全局环境文件中放入 `yes` 等设置。项目文件可设置的其他键决定要加载哪些项目文件以及向上查找多远，无法隐藏全局或系统配置。项目的 `ignored_config_paths` 会补充继承的列表，无法移除其中的条目，所以位于忽略路径下的项目会继续被忽略。其环境名称只能使用字母、数字、`_`、`-` 和 `.`，因此无法将 Shell 或模板语法带入使用 `{{ mise_env }}` 的可信配置。用于覆盖的文件名必须是以 `.toml` 或 `tool-versions` 结尾的文件名，因此不能让 mise 将 `~/.netrc` 一类的文件作为配置读取。全局和系统的 `conf.d` 片段只遵循全局和系统的 `env_conf_d`。项目 `.miserc.toml` 的模板看不到环境变量，只能使用 `if` 语句及少数函数和过滤器，因此不能泄露环境或使 mise 挂起；见 [.miserc.toml 中的模板](/templates.html#miserc-template-support)。

无需信任即可加载的任务，只有在你运行某个任务时才会执行内容。在项目受信任前，任务参数的 Shell 补全会跳过[用法规范](/tasks/task-arguments.html)中可指定的命令，即 `complete run=`、`complete delegate=`、`choices run=` 和 `mount`。也会跳过 `choices env=`，它原本会提供任务指定的环境变量的值。

[Paranoid mode](/paranoid.html) removes these exemptions apart from
`.miserc.toml`: every other config file outside global and system config needs
trust.

### When mise asks

When a command needs a config that is not trusted:

- 在终端中键入命令会直接信任配置目录，像 `mise trust` 一样记录信任，并显示 ``mise trusted <dir> because you ran a mise command there. Undo with `mise untrust <file>`.``<!-- cli: skip -->。适用条件见[在终端中键入命令](#typed-in-a-terminal)。
- 其他情况下，如果标准输入和标准错误均为终端，mise 会询问 `mise config files in <dir> are not trusted. Trust them?`<!-- cli: skip -->，选项为 Yes、No 和 All。All 会同意当前命令中的所有后续提示。No 会将目录加入忽略列表。此后，mise 会直接跳过该配置，直至对它运行 `mise trust`。
- Without a terminal, such as in a script or an editor extension, mise cannot
  ask, so the command fails with
  [`Config files in <path> are not trusted`](/errors.html#untrusted-config).
- Shell 补全不会询问。如果读取的配置需要信任，补全会像没有终端的命令一样失败，在你信任配置前不会补全任务名称。无需信任即可加载的配置（例如只包含 `[tasks]` 的配置）仍会补全任务名称，但不会运行这些任务用法规范中的命令。
- Shell 的命令未找到处理程序不会询问，也不会发出提示。它会跳过不受信任的配置，因此只有全局配置等受信任配置才能决定[自动安装](/configuration/settings.html#not_found_auto_install)什么。
- 无法询问的 shim 同样会失败，除非将 [`shims.untrusted_config`](/dev-tools/shims.html#untrusted-config) 设为 `skip`，这样它会发出警告，跳过不受信任的配置并运行工具。
- Shell activation never asks. It skips the untrusted config, warns
  `<path> is not trusted, run mise trust to enable it`, and still applies the
  trusted ones.
- Commands that read every tracked config, such as `mise prune`, skip untrusted
  ones.

`mise trust --show` lists the trust status of the config directories from the
current directory up. A config that needs no trust still shows as `untrusted`.

### Implicit trust

有些命令会直接信任加载的配置，因为运行它们已经表示要执行项目代码。在 CI 之外的普通模式中，包括 `mise run`、简写 `mise <task>`、`mise install`、`mise exec`、`mise watch`，以及 `mise daemons start`、`restart` 和 `register`。它们像运行 `mise trust` 一样，为其加载的每份非全局配置记录信任，包括父目录中的配置。忽略列表中的配置仍会跳过。请求命令本身的帮助（如 `mise run --help`）不会记录信任。mise 代你启动的命令也不会，例如 shim 运行工具时的 `mise x`、任务钩子或 [`watch_files`](/hooks.html#watch-files-hook) 任务调用的 `mise run`、[MCP 服务器](/mcp.html)运行的任务，以及 `mise run --at` 在其他修订版上启动的运行。

mise 写入配置文件时也会信任它，例如通过 [`mise use`](/cli/use.html) 或 [`mise set`](/cli/set.html)。该信任涵盖文件的整个配置根目录，所以其中若有 `mise.local.toml` 或 `mise.staging.toml` 等尚未信任的其他文件，mise 会像加载该文件时一样先询问。安全模式下写入不会记录信任，写入全局或系统配置也不会记录信任，因为这些配置无须记录即可受信任：写入 `~/.config/mise/config.toml` 不会信任主目录下的 `mise.toml`，也不会撤销已对该文件执行的 `mise trust --ignore`。

如果项目配置文件是符号链接，或者位于项目内指向外部的链接目录（例如 `.config` 或 `.mise`），只有目标仍在配置文件所在目录内，或项目在命令启动前已经受信任且未启用安全模式时，mise 才会通过链接写入。本次命令授予的信任不计入，无论信任是因为在项目中输入命令（见[在终端中输入](#typed-in-a-terminal)）、在提示中回答是，还是设置了 `--yes` 或 `MISE_YES`。提示只列出目录，未列出其中链接的目标。不满足条件时，写入会失败，并指出链接及其目标。安全模式关闭时，提示会让你在该处运行 `mise trust` 后重试。安全模式下信任对此无效，因此提示会让你直接写入目标文件或替换链接。指向 mise 状态目录的链接、指向目录外的悬空链接，以及项目中指向全局配置的链接均不会跟随，无论是否受信任；请用 `-g` 写入全局配置。全局配置文件若链接到 dotfiles 检出，则会通过链接写入。

### 在终端中键入命令 {#typed-in-a-terminal}

除了隐式信任命令外，如果以下条件都满足，在不受信任的项目里键入其他 mise 命令（如 `mise ls` 或 `mise env`）也会直接信任该项目：

- 标准输入、标准输出和标准错误均为终端。输出被捕获时仍会询问，例如提示符中的 `$(mise env)`，或 shell 启动文件中的 `eval "$(mise env)"`。
- 偏执模式的 `config` 类别已关闭。
- mise 不是作为 shim、shim 调用的 `mise x`、[工具桩](/dev-tools/tool-stubs.html)、shell 补全，或输入错误时的命令未找到处理器运行。通过 shim 或工具桩运行工具不属于 mise 命令。
- 在 Linux、macOS 等 Unix 系统上，你必须拥有配置文件和所在目录，以及该目录下信任范围内的其他配置文件（含其他 `MISE_ENV` 文件，如 `mise.prod.toml`），还有到这些文件之间的每一级目录。上述任何一项若为符号链接，你还必须拥有其目标。如果共享目录中的某份配置是另一账户留下的，例如与你的 `mise.toml` 并存的 `.config/mise.toml`，仍会询问。如果符号链接目标或解析途中经过的链接位于既不属于你也不属于 root 的目录下，或位于其他账户可写且未像 `/tmp` 一样设置粘滞位的目录下，也会询问。这些账户可能在记录信任后替换目标或改变链接指向。Windows 不检查所有权。

mise 无法区分你键入的命令和程序在同一终端启动的命令。因此，如果从终端启动脚本或 Makefile 目标，而其中 mise 命令的标准输入、标准输出和标准错误仍连接该终端，也会自动信任项目。使用偏执模式的 `config` 类别可关闭这一行为。

mise 会像 `mise trust` 一样信任配置目录，并为每个目录打印一次 ``mise trusted <dir> because you ran a mise command there. Undo with `mise untrust <file>`.``<!-- cli: skip -->，可用 `--quiet` 隐藏。`<file>` 是其所在目录获得信任的配置文件。不带此参数的 `mise untrust` 只作用于最近的配置。mise 按 `mise activate` 设置的 shell 给 `<file>` 加引号。如果未激活，mise 无法判断你使用的 shell。路径无需加引号时会直接显示 `<file>`，否则会显示路径并提示按当前 shell 的规则引用。若项目设置随后加载失败，mise 会撤销信任记录并报告设置错误，因为包括 `mise untrust` 在内的后续命令也会卡在该设置。忽略列表或 `ignored_config_paths` 下的目录仍会被忽略，shell 激活仍会跳过未受信任的配置。只有偏执模式可关闭终端命令的这项行为。

如果项目配置无需信任即可加载（例如只有 `[tasks]` 的 `mise.toml`），而命令需要任务信任，也适用同一规则：在该处输入 `mise tasks info <task>` 会信任项目，并读取任务用法规范所包含的文件；脚本或编辑器执行该命令时则不会信任项目。

### CI and `--yes`

When mise detects CI, for example because `CI` is set, it treats every config as
trusted and records nothing. Configs on the ignore list or under
[`ignored_config_paths`](/configuration/settings.html#ignored_config_paths) still
do not load. `CI` also turns on [`yes`](/configuration/settings.html#yes).

在 CI 之外，`--yes` 或 `MISE_YES=1` 会对信任提示回答是，并记录信任。这适用于你输入的命令：Shell 激活、Shell 补全及 Shell 的命令未找到处理程序会自动运行 mise，因此不会询问信任，也不接受 `--yes` 或 `MISE_YES=1` 作为回答。偏执模式会同时禁用 CI 的信任豁免及用于信任的 `--yes`。

### Manage trust

```sh
mise trust --show              # trust status from here up
mise trust                     # trust the nearest untrusted config
mise trust path/to/mise.toml   # trust a reviewed file
mise trust --all               # trust configs here, above and below
mise trust --untrust           # remove trust
mise trust --ignore            # never load this config
```

普通模式下，信任状态属于配置根目录，通常是包含 `mise.toml` 的目录，因此会涵盖其中所有配置文件，例如 `mise.local.toml` 或 `.mise/config.toml`。如果 `mise/`、`.mise/` 或 `.config/` 目录本身是 Git 仓库（例如受跟踪的 `~/code/.config`），也适用此规则。
`mise trust --all` walks subdirectories, skipping hidden and gitignored ones and
`node_modules`, `vendor`, `target`, `dist` and `build`. Trust records are kept in
the [state directory](/directories.html). See [`mise trust`](/cli/trust.html)
for every flag.

[conf.d 目录](/configuration.html#conf-d-folders)和 `.config/mise` 是项目内独立的配置根目录。`mise trust --untrust` 和 `mise trust --ignore` 指定目录或省略路径时，会作用于项目及其各个此类根目录。忽略项目时，其嵌套根目录也会被忽略，包括之后添加的目录。若只想处理某文件对应的根目录，请指定文件。例如，`mise untrust mise.toml` 会保留单独信任过的嵌套根目录。

mise 通过项目内符号链接访问的配置仍属于该项目，例如通过链接访问的 `mise.toml`、`conf.d`、`.mise` 或 `.config`。信任项目时，这些配置也获得信任。仅信任链接指向的文件或目录无效。在项目内运行 `mise trust` 即可授予信任。偏执模式按文件内容批准，会拒绝这种配置并报错。可将链接替换为副本，或将项目加入 `trusted_config_paths`。全局配置中的链接由你管理，不受影响。

### 按路径设置信任

以下两个设置根据路径决定信任状态：

- [`trusted_config_paths`](/configuration/settings.html#trusted_config_paths)
  trusts configs under these paths without a prompt, including projects you
  create there later. It overrides the ignore list, and `["/"]` trusts
  everything. It is global-only.
- [`ignored_config_paths`](/configuration/settings.html#ignored_config_paths) 阻止加载指定路径下的配置。它优先于 `trusted_config_paths` 和 `mise trust`。mise 查找配置前会读取此设置，请在 [`.miserc.toml`](/configuration.html#miserc) 或 `MISE_IGNORED_CONFIG_PATHS` 中配置。项目的 `.miserc.toml` 无法忽略全局或系统配置，也只能向继承列表追加条目，不能移除全局、系统或父目录中设置的条目。

```toml
# ~/.config/mise/config.toml
[settings]
trusted_config_paths = ["~/src/work"]
```

### 单仓库根目录

普通模式下，信任带有 `monorepo_root = true` 的配置也会信任其目录下的所有配置文件，因此审查仓库时应包含子项目配置。只有根配置受信任时，这些配置才随之受信任。如果在根目录运行 `mise trust --ignore`，或原本覆盖该目录的 `trusted_config_paths` 条目已移除，子项目就需要重新单独授予信任。详见 [Monorepo 任务](/tasks/monorepo.html)。对某个子项目使用 `mise trust --ignore` 后，即使根目录已受信任，该子项目也保持忽略状态。mise 不会加载其配置或列出其任务，授予根目录信任的命令也不会清除此忽略项。在偏执模式下，信任根配置只信任该文件。

在尚未信任的 monorepo 根目录或其子项目中，[在终端中键入命令](#typed-in-a-terminal)也会按此方式信任根目录。因此，该信任涵盖所有子项目的配置，包括之后添加的配置。所有权检查仅检查根目录自身的配置文件。使用共享检出目录时，任何对这棵目录树有写权限的用户都可添加子项目配置，该配置会随根目录获得信任并直接加载。

即使根目录暂未受信任，这种行为也仍会发生。即便在子项目运行过 `mise trust`，下一条在其中键入的命令也会信任其上方尚未受信任的根目录，并打印通知。要排除根目录，可对其配置运行 `mise trust --ignore`，然后逐一指定要批准的子项目配置路径运行 `mise trust`，例如 `mise trust app/mise.toml`。如果省略路径，`mise trust` 会选取最近的未受信任配置。子项目受信任后，该配置可能就是已忽略的根配置。也可以开启偏执模式的 `config` 类别。此时键入的命令会再次询问，而信任根配置时只信任该文件。

### Git worktree {#git-worktrees}

链接的 Git worktree 中的配置，如果主 checkout 中相同路径的配置已受信任，也会被信任。在 worktree 中运行 `mise trust --untrust` 时，mise 会警告该文件仍因上述原因保持受信任；如要阻止加载，请在该 worktree 中运行 `mise trust --ignore`。偏执模式不会在 worktree 之间共享信任状态。

仓库必须将工作树登记在其当前路径下：如果 `.git` 文件只指向仓库中的某个工作树，就不会共享信任状态。手动移动工作树后，请运行 `git worktree repair`。主 checkout 中的路径若本身是符号链接，或位于符号链接之下，也不会共享信任；请直接信任该工作树的配置。

要在仓库的所有检出目录中信任某项配置，可在其中任意一个目录运行 `mise trust --worktrees`。没有主检出目录的裸仓库也可通过这种方式让多个 worktree 共享信任。它覆盖主检出目录以及当前和未来的链接 worktree 中相同相对路径下的配置。worktree 中其他路径的配置仍需单独信任。

```sh
git -C ~/src/app.git worktree add ~/work/feature-x
cd ~/work/feature-x
mise trust --worktrees
```

信任授权以仓库的 Git 目录为键，保存在 mise 的信任存储中，复制仓库不会复制授权。`mise trust --untrust --worktrees` 可移除授权。在某个 worktree 中运行 `mise trust --ignore` 仍可阻止在其中加载配置。偏执模式不接受 `--worktrees`。

## Safe mode

当自动化流程必须读取其无法控制的配置时（例如在 pull request 分支上解析工具版本的机器人），请设置 `MISE_SAFE=1`。安全模式会在不询问信任状态的情况下加载项目配置，同时禁止这些配置在 mise 解析版本时运行代码或更改环境：

```sh
MISE_SAFE=1 mise lock --bump --dry-run --json
```

移除 `--dry-run` 即可更新锁文件。安全模式不会让命令自动变为只读。[`safe`](/configuration/settings.html#safe) 设置只能用于全局配置，因此项目不能自行将其关闭。

安全模式适用于解析和元数据命令，例如 `mise lock`、`mise ls`、`mise env` 和 `mise outdated`。

::: warning
安全模式并不会让其他命令在未经审核的配置上运行变得安全。`mise install` 可能会从源码构建工具，并运行工具的构建脚本，例如 `cargo:` crate 的 `build.rs`。
:::

### Refused operations

These fail with `<operation> is disabled in safe mode (MISE_SAFE=1)`:

- 任何配置中的模板函数 `exec()`、`read_file()`、`read_json()`、`read_yaml()`、`read_toml()`、`get_env()`，过滤器 `hash_file`、`file_size`、`last_modified`、`canonicalize`，以及测试 `dir`、`file`、`exists`。
- Running tasks.
- 工具选项 `postinstall`、`install_env`，以及 `spm:` 后端的 `install_command`。`mise lock` 不会为设置了 `install_env` 的 `pypi:` 工具运行 uv，而会发出警告，仅锁定工具版本并跳过[依赖图](/dev-tools/mise-lock.html#dependency-graphs)。
- 项目配置或项目任务声明的 `http:` 工具所用的 `version_expr`、`version_date_expr`、`version_date_next_expr` 和 `checksum_expr`，因为表达式的内存占用和运行时间没有限制。注册表为工具设置的表达式仍会运行，仅由全局或系统配置声明的工具也仍会运行其表达式。
- asdf plugin scripts, so tools from the `asdf:` backend cannot list or install
  versions.
- 发往 S3 的请求会使用你的 AWS 凭据签名，因此 `s3:` 后端的工具无法列出或安装版本。
- 读取 `http:` 工具的 `file://` `url` 指定的本地文件，因而这种工具无法安装或锁定。只有全局或系统配置请求该工具且没有项目配置声明它时才可使用。否则，`mise lock` 记录的校验和可能暴露项目之外文件的内容。
- 获取以 `npm:` tarball URL 或以 `http(s)` 访问的 `npm:` 或 `pypi:` Git URL 命名，且位于 github.com、gitlab.com 或 bitbucket.org 之外主机的工具。只有全局或系统配置请求该工具且没有项目配置声明它时才允许，因为 mise 或 Git 会发送 `~/.netrc` 和 Git 凭据助手中该主机的登录信息。
- Installing plugins. vfox plugins that are already installed or built in still
  run, because the operator chose them.
- mise secrets: `[secrets]` sources, `mise secrets ls`, tasks that list
  `secrets`, and `--secrets` and `--secrets-all` on `mise run` and `mise exec`.
- `mise daemons` commands and task daemons.
- The diagnostic commands in `[doctor.checks]` that `mise doctor project` runs.

### Ignored configuration

These are skipped without an error, so resolution commands keep working:

- Hooks and `[[watch_files]]` entries from every config, including global
  config, and bootstrap hooks, as with `--no-hooks`.
- Project `[env]`, `[vars]` and environment directives such as `_.path` and
  `_.file`.
- 项目中的 `path:` 工具版本，以及指向此类版本的项目 `[tool_alias]` 版本。
- 在模板中读取 mise 进程的环境。在全局和系统配置文件之外的模板中，`env` 为空，仓库因而无法将凭据放入 mise 请求的 URL、`mise.lock` 或命令输出。`vars` 在这里也为空，因为安全模式下只剩你的变量，也就是全局和系统的 `[vars]` 及 `mise vars` 保存的回答。模板读取没有 `default` 的变量会失败，与未设置变量时相同。这也适用于项目的 `.miserc.toml`。全局或系统配置中的工具选项（包括全局 `[tool_alias]`）、其声明的任务和 dotfiles，以及全局或系统 `tasks` 目录中的文件任务仍可使用 `env` 和 `vars`。使用 `extends` 继承模板的任务则不可用。
- `_.source` in every config, including global config.
- mise 通过搜索找到的环境文件，包括相对 [`env_file`](/configuration/settings.html#env_file) 名称在工作目录或父目录中匹配的文件，以及全局 `_.file` 条目用 `find_up = true` 或通配模式找到的文件。这包括 `~/.env` 等仓库外文件和已授予信任的文件。绝对路径的 `env_file`，或指定单个文件的全局 `_.file`，仍可加载。偏执模式的 `env_files` 类别开启时，其中仅绝对路径的 `env_file` 需要批准。
- Project `[shell_alias]`.
- 项目任务的用法规范中原本会由 Shell 补全执行的命令，以及补全原本会从你的环境中读取值的 `choices env=`。
- 项目 `[wrappers]` 和 `rust` 工具的 `mr_boxington` 选项。
- 在 vfox 插件的环境钩子中读取由项目配置声明的工具选项，以及使用当前目录。钩子会在主目录中执行命令，因此 `pipenv` 和 `poetry` 插件不会激活虚拟环境。在安全模式之外，如果尚未信任当前目录，也采用同样的行为。详见[钩子环境](/plugin-lua-modules.html#hook-environment)。
- 项目所选主机的凭据：项目的 `api_url` 不会收到 GitHub、GitLab 或 Forgejo 的令牌，除非全局配置指定了相同的协议、主机和端口，或 URL 通过 HTTPS 指向相应托管服务的公共 API（GitHub 为 `github.com` 和 `api.github.com`，GitLab 为 `gitlab.com`，Forgejo 为 `codeberg.org`）。项目配置声明的工具不会取得 `~/.netrc` 凭据，包括 `url`、`checksum_url`、`version_list_url`、`version_date_url` 或 `api_url` 指定的主机，以及这些请求的响应指向的主机，例如某个发行版的资产链接。单体仓库子项目的工具及任务的 `tools` 也一样。只有全局或系统配置声明或设置别名、且未被任何项目请求的工具，才会保留凭据和模板中的 `env`；全局任务的 `tools` 也是如此，即使全局配置从其他位置引入任务文件。仅在命令行、工具桩文件或通过 `MISE_<TOOL>_VERSION` 指定的工具则不保留。因此，指向私有托管平台或文件服务器的项目无法在那里列出或下载版本。例外是使用你的 [URL 替换](/url-replacements.html)将请求发往另一台主机：既然是你选择的主机，项目工具就会保留该镜像的 `~/.netrc` 登录信息，除非项目自己直接指定了镜像的主机。mise 原本会为 GitHub API 或 `raw.githubusercontent.com` 的 URL 加上 GitHub 令牌，也不会将令牌发送给项目工具的 URL 选项指定的主机，因此项目 URL 无法借此读取私有仓库文件。全局 `[tool_alias]` 中 `http:` 工具的 `headers` 与旁边的选项绑定：如果该工具的项目条目设置了自己的选项，例如 `version_list_url`，则不会带上这些请求头。
- 如果全局配置声明了某个工具，项目就不能为它设置 `[tool_alias]`，以免仓库将你的工具指向其他后端、选项或版本。
- 项目[延迟安装工具](/dev-tools/shims.html#lazy-tools)：mise 不会为其命令写入 shims，也不会在首次使用时安装它们。
- Project `[settings]`, so a repository cannot turn off verification or redirect
  a backend.
- `packslip:` 后端的 [`trust = "vendor"`](/dev-tools/backends/packslip.html#trust) 选项，除非全局或系统配置的 `[tools]` 条目为同一工具设置了它。这样，仓库无法让发行版绕过你要求的 [`packslip.stampers`](/configuration/settings.html#packslip.stampers) 检查。此规则也适用于在命令行上指定的工具。
- Remote `include` entries in project config, which mise does not fetch.
- 项目配置中的远程任务文件（`file = "https://…"` 或 `git::…`）。其任务仅根据 TOML 内容列出。
- 项目配置中的远程 `task_config.includes` 条目（`git::…`、`oci::…` 或 `zip::…`）。mise 不会获取它们，也不会列出其中的任务。
- 解析后位于项目之外的任务文件，无论是通过 `~`、绝对路径或 `..` 指定，还是通过链接访问。mise 会逐个发出警告。同一 Git 检出或单体仓库中其他位置的任务文件仍可加载。跳过上述任一类任务文件后，`mise lock` 不会从 `mise.lock` 移除工具或版本，因为无法得知这些任务使用了哪些工具。
- 项目 `[deps]`，因此 `mise deps` 和 `mise exec` 不会运行仓库的依赖提供程序；全局和系统配置中的提供程序仍会运行。
- 项目的 `[oci]`。仓库无法让 [`mise oci`](/dev-tools/mise-oci.html) 通过 `[[oci.copy]]` 将构建主机中的文件复制到镜像，或使用你的注册表凭据拉取基础镜像。`mise oci` 会列出跳过的文件。`--from`、`--copy` 和通过 `--include-global` 加载的全局 `[oci]` 仍然生效。
- Project daemon declarations. Daemons also do not start or stop when you change
  directories.
- 项目中的 [`[skills]`](/dev-tools/packslip-resources.html#declared-skills)，因此仓库不能让 mise 为你的编码代理下载指令。
- Project `[bootstrap]`, `[dotfiles]` and `[dotfile_groups]`, and the
  `[bootstrap] config_roots` a project selects, because applying them writes
  files into your home directory, clones repositories and installs packages.
  [`mise bootstrap`](/cli/bootstrap.html) and
  [`mise dotfiles`](/cli/dotfiles.html) name the skipped files, still apply the
  ones in global and system config, and refuse `mise dotfiles apply --prune`
  while a project declares dotfiles they ignore.

Global and system config still applies, apart from these rules. Review it and the
environment of the process that runs mise.

### What still works

Version resolution keeps working for backends that query HTTP APIs, such as core
tools, `aqua:`, `github:`, `gitlab:`, `http:`, `cargo:`, `pypi:`, `gem:`,
`dotnet:` and `npm:`. The `go:` backend runs `go list` with
`GOTOOLCHAIN=local`, so a project's `go.mod` cannot make Go download another
toolchain. 列出已安装工具和刷新 `mise.lock` 的操作仍可照常使用，但如果项目 `mise.lock` 的符号链接指向其目录之外，就不会通过该链接写入。

安全模式会直接加载不受信任的配置，无须提示或报错，在偏执模式下也是如此。即使使用 `mise use` 或 `mise set` 等命令编辑配置，也不会为以后关闭安全模式的运行记录信任。如果 `mise use` 将工具选项写入另一配置文件，例如使用 `-g` 写入全局配置，写入的是该选项的值，不会保留项目为其声明的模板。语法错误和被拒绝的操作仍会报错。

Safe mode limits what project config can do. It is not an operating-system
sandbox for mise, its network requests or the plugins the operator installed.
Use [sandboxing](/sandboxing.html) to restrict the commands mise starts.

## Download verification

<a id="software-verification"></a>

mise 执行哪些检查，取决于所用后端以及上游项目发布的内容。校验和用于确认文件字节与预期摘要一致；签名或来源证明检查还会将制品关联到签署者或构建流程。预期校验和、密钥或身份信息必须来自可信来源。

要查看某个工具适用哪些检查，请运行 [`mise tool`](/cli/tool.html)，查看 `Security` 行：

```sh
mise tool jq
# Security: checksum (sha256), github_attestations
```

| 后端或工具                  | 检查项目                                                                                                                                     | 设置和选项                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aqua:`                     | Checksums, Cosign and Minisign signatures, SLSA provenance and GitHub artifact attestations, as the aqua registry declares them for the tool | [`aqua.cosign`](/configuration/settings.html#aqua.cosign), [`aqua.minisign`](/configuration/settings.html#aqua.minisign), [`aqua.slsa`](/configuration/settings.html#aqua.slsa), [`aqua.github_attestations`](/configuration/settings.html#aqua.github_attestations)                                                                                            |
| `github:`                   | GitHub artifact attestations when a github.com release publishes them; SLSA provenance when the tool names its signer                        | [`github.github_attestations`](/configuration/settings.html#github.github_attestations), [`github.slsa`](/configuration/settings.html#github.slsa), and the [`github_attestations`](/dev-tools/backends/github.html#github-attestations) and [`slsa_signer_identity`](/dev-tools/backends/github.html#slsa-signer-identity-and-slsa-signer-issuer) tool options |
| `packslip:`                 | A signed release manifest, artifact digests and a pinned signer; see [verification and policy](/dev-tools/packslip-verification.html)        | [Tool options](/dev-tools/backends/packslip.html#tool-options)                                                                                                                                                                                                                                                                                                  |
| Node.js                     | `SHASUMS256.txt` 中的校验和及其 OpenPGP 签名；非官方构建除外，其他发布必须提供签名 | [`node.verify`](/configuration/settings.html#node.verify)、[`node.gpg_verify`](/configuration/settings.html#node.gpg_verify) |
| `npm:` | 工具软件包发布的 Sigstore 来源证明。仅支持内嵌 aube 包管理器，且不适用于直接从下载归档进行的未锁定安装（[详情](/dev-tools/backends/npm.html#provenance)） | [`npm.provenance`](/configuration/settings.html#npm.provenance) |
| Go、Deno 和 Bun | 各发行版发布的 SHA-256 校验和 | [`go.skip_checksum`](/configuration/settings.html#go.skip_checksum)，适用于 Go |
| Swift on Linux              | OpenPGP signatures                                                                                                                           | [`swift.gpg_verify`](/configuration/settings.html#swift.gpg_verify)                                                                                                                                                                                                                                                                                             |
| Zig                         | Minisign signatures, always                                                                                                                  | None                                                                                                                                                                                                                                                                                                                                                            |
| Precompiled Ruby and Python | GitHub artifact attestations                                                                                                                 | [`ruby.github_attestations`](/configuration/settings.html#ruby.github_attestations), [`python.github_attestations`](/configuration/settings.html#python.github_attestations)                                                                                                                                                                                    |

这些检查默认开启。将全局 [`github_attestations`](/configuration/settings.html#github_attestations) 或 [`slsa`](/configuration/settings.html#slsa) 设为 `false`，会关闭 `aqua:` 和 `github:` 后端的对应检查。对于预编译 Python 和 Ruby，`github_attestations` 只是默认值，可以由明确设置的 `python.github_attestations` 或 `ruby.github_attestations` 覆盖。

mise verifies OpenPGP, Cosign, Minisign, SLSA and attestations itself, so it
needs no `gpg`, `cosign` or `gh` executable. If a check fails, read the
underlying error before you turn a setting off; see
[checksum errors](/errors.html#checksum-mismatch).

[锁文件](/dev-tools/mise-lock.html#provenance-and-security)记录校验和及 mise 已验证的来源证明，后续安装可复用结果。若要每次安装都重新验证，请设置 [`locked_verify_provenance`](/configuration/settings.html#locked_verify_provenance) 或开启[偏执模式](/paranoid.html)。这两种方式均不会重新检查已经安装的工具。`npm:` 的来源证明检查不会复用锁文件中的结果。它在上表列出的情况下每次安装都运行。锁文件记录证明所指的仓库，后续安装该版本时也必须证明来自同一仓库。详见 [npm 来源证明](/dev-tools/backends/npm.html#provenance)。

mise checks its own releases too: `mise self-update` verifies each release's
signature before it replaces the binary. See
[self-update verification](/dev-tools/packslip-verification.html#self-update)
for the checks and [Updating mise](/installing-mise.html#updating) for the
commands.

## Minimum release age

mise skips versions published more recently than a cutoff when it picks a
version for a request such as `node@24` or `latest`. The default cutoff is 24
hours. The delay gives the community time to notice a compromised release; it
does not make an older release trustworthy.

```toml
[settings]
minimum_release_age = "7d" # raise the default 24h delay to 7 days
```

[`minimum_release_age`](/configuration/settings.html#minimum_release_age) 接受相对时长（`7d`、`6mo`、`1y`）和日期（`2024-06-01`、`2024-06-01T12:00:00Z`）。设置为 `0s` 可关闭延迟。

### 各后端的时长限制适用范围 {#which-backends-have-a-default}

未显式配置时，mise 会对所有后端应用 24 小时默认延迟。可使用 [`minimum_release_age_excludes`](/configuration/settings.html#minimum_release_age_excludes) 排除某个工具或后端。

后端只能筛选其已知发布日期的版本：

| 能力                                              | 后端                                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| 筛选工具自身的版本                                | 会报告发布日期的后端，例如 `aqua:`、`cargo:`、`github:`、`gitlab:`、`go:`、`npm:`、`pypi:` 和大多数内置工具                     |
| 筛选安装时解析的依赖 | `conda:`、`npm:` 和 `pypi:`（`pipx:` 是其别名） |

没有发布日期的版本不会被筛掉。mise 安装这些版本时会发出警告，说明无法检查截止条件，该版本未受时长限制。可以换用报告日期的后端，或将工具排除在限制之外以消除警告。

从 Git 标签而非发行版获得的版本（如使用 `github_tag` 版本来源的 `aqua:` 软件包），以带标签提交的提交者日期为准。这个日期由推送标签的人设置，因此添加到较旧日期提交的新标签会立即满足时间要求。若不想自动选用新标签，请先审查版本，再固定到精确版本或记录到 [`mise.lock`](/dev-tools/mise-lock.html)。

[已声明技能](/dev-tools/packslip-resources.html#upgrading-declared-skills)的分支也依据提交者日期延后采用，而提交者日期由推送内容的人设置。提交 `mise.lock` 中记录的新提交前，请先审查技能的变更。

除了 `conda:`、`npm:` 和 `pypi:` 外，其他后端可以暂缓采用工具本身的版本，但无法控制其安装器或编译器获取的依赖项。有关如何将截止时间传给软件包管理器，参见 [npm](/dev-tools/backends/npm.html) 和 [PyPI](/dev-tools/backends/pypi.html) 后端页面。`conda:` 求解环境时会排除截止时间之后发布的软件包，因此旧版工具或依赖项的新构建也会延后采用（参见[确切版本的例外](#what-the-cutoff-applies-to)）。软件包的发布日期取渠道为其建立索引的日期，如果渠道没有记录，则取构建者记录的构建时间。两者都没有的软件包会保留。

<a id="what-the-cutoff-applies-to"></a>

### 时长限制的适用范围

mise 在必须选择版本时（例如处理 `node@24` 这样的前缀请求或 `latest`）会应用时长限制。以下版本不会被筛选：

- `node@24.0.0` 等确切版本。对于 `conda:`，确切版本不指定构建或依赖项，因此求解时仍会在旧包可用的情况下排除截止时间后发布的包。如果版本有较旧的构建，就从中安装；否则会使用较新的构建。如果较新的构建无法与旧依赖项联合求解，就会允许新依赖项，然后 mise 会逐一尝试去掉无需引入其他新依赖项即可去掉的项。
- [`mise.lock`](/dev-tools/mise-lock.html) 中记录的版本，使已审查的选择在发行版尚处于时间窗口内时仍可复现。`npm:` 和 `pypi:` 仍会对锁文件未记录的传递依赖项应用截止时间。安装锁文件已记录的平台时不会重新求解，不过 `conda:` 在运行 `mise lock` 或锁文件未记录某个平台时会重新求解。在这种情况下，`latest` 或前缀请求没有例外，因此如果该平台仅有窗口内发布的记录版本构建，求解可能失败。
- 已安装且符合请求的版本。时长限制只约束 mise 下载哪些新版本，不会停用已有版本。若要重新检查已安装版本是否符合时长限制，需在 `mise lock` 中显式配置该时长，而不能依赖默认值。

同一个版本可以有两种标签写法，例如 `2.0.0` 和 `v2.0.0`。对于 `github:`、`gitlab:` 和 `forgejo:` 工具，按截止条件选中的版本会从该版本早于截止时间的发行版安装。如果 mise 只能找到更晚发布的发行版，安装会失败。

对于 `packslip:` 工具，mise 会将时长限制与已验证的发布透明日志时间进行比较；详见 [packslip 验证](/dev-tools/packslip-verification.html#minimum-release-age)。安装脚本和 `mise self-update` 会对 mise 自身的发布版本应用独立延迟，参见[安装器选项](/installing-mise.html#installer-options)和[更新 mise](/installing-mise.html#updating)。

### 单个工具的限制与排除项

可将 `minimum_release_age` 设为工具选项，为某个工具覆盖全局值：

```toml
[settings]
minimum_release_age = "7d"

[tools.trivy]
version = "latest"
minimum_release_age = "1d" # security scanner updates are time-sensitive
```

`mise install`、`mise use`、`mise upgrade` 和 `mise lock` 等命令的 `--minimum-release-age` 标志会覆盖前两者。优先级依次为：命令行标志、工具选项、设置或内置默认值。

若要在某个较新版本达到时长限制前单独安装它，可对该工具将时长设为 `0s`，例如运行 `mise upgrade --minimum-release-age 0s gh`。此标志只对当前命令生效。之后运行 `mise upgrade` 时，即使解析到较旧版本，也不会将以此方式安装的版本降级。

To exempt tools from the setting and the default, list them in
[`minimum_release_age_excludes`](/configuration/settings.html#minimum_release_age_excludes):

```toml
[settings]
minimum_release_age = "7d"
minimum_release_age_excludes = ["trivy", "npm:*"]
```

条目可以是后端通配符（`npm:*`）、工具简称（`trivy`）或完整后端 ID（`npm:prettier`）。工具选项或命令行标志仍会对已排除的工具生效。多个配置文件中的排除项会合并，因此项目可以在全局列表基础上追加条目，无需重复列出。

## 密钥

尽可能避免将密钥值写入 `mise.toml` 或 Shell 环境。[mise secrets](/environments/secrets/fnox.html)（实验性功能）会从密钥管理器获取密钥，并只将其传递给明确列出这些密钥的任务。sops 和 age 的值会像其他 `[env]` 值一样解密到环境中。如何选择方案，请参阅[密钥](/environments/secrets/)；如何在任务输出和 CI 日志中遮蔽密钥，请参阅[脱敏](/environments/secrets/#redaction)。

任务列出 `secrets` 的配置始终需要信任，安全模式也会拒绝 mise secrets。[环境缓存](/configuration/settings.html#env_cache)绝不会保存包含 age 值、sops 文件或已脱敏值的环境。

## 报告安全漏洞

请按照 [SECURITY.md](https://github.com/jdx/mise/blob/main/SECURITY.md) 中的说明，通过电子邮件私下报告安全漏洞，不要在公开 issue 或讨论区中报告。SECURITY.md 还提供了用于加密报告的 PGP 密钥。修复只会合并到最新版本。
