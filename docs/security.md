---
description: "控制哪些项目配置可以运行代码、验证下载、延后新版本并限制 mise 启动的命令。"
socialDescription: "管理配置文件信任、下载验证、新版本延迟和命令限制。"
---

# 安全概览

mise 的各项安全措施分别覆盖从加载项目配置到运行命令的不同阶段。最先遇到的是[配置文件信任](#configuration-trust)，它决定仓库中的配置何时可以运行代码。

## mise 防护的风险

| 风险或目标 | 控制措施 | 默认行为 |
| ------------------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------ |
| 进入仓库或在其中运行 mise 时，仓库配置执行了代码                       | [配置文件信任](#configuration-trust)              | 开启                                                         |
| 自动化流程必须读取他人编写的配置                                        | [安全模式](#safe-mode)                            | 关闭；设置 `MISE_SAFE=1` 启用                                |
| 受信任的配置在审核后发生了变化                                          | [偏执模式](/paranoid.html)                        | 关闭                                                         |
| 下载内容遭到篡改或替换                                                  | [下载验证](#download-verification)                | 后端和上游项目支持时开启                                     |
| 为合规或审计盘点工具和锁定的制品 | [软件物料清单](#software-bill-of-materials) | 按需运行 `mise sbom` |
| 新发布的版本存在恶意内容                                                | [最低发布时长](#minimum-release-age)              | 所有[后端](#which-backends-have-a-default) 默认延迟 24 小时  |
| 任务或命令读取、写入或访问了超出所需范围的内容                          | [沙箱](/sandboxing.html)                          | 关闭；仅支持 Linux 和 macOS                                  |
| 密钥进入了 Shell、日志或不需要它的进程                                  | [密钥](#secrets)                                  | 选择启用                                                     |

## 威胁模型 {#threat-model}

### 项目配置 {#project-configuration}

mise 假设你或管理员能够控制全局配置和系统配置。[配置信任](#configuration-trust)限制了项目配置未经批准可以执行的操作。请像信任项目代码一样慎重地信任项目，因为受信任的配置可以用你的身份运行命令。有些命令会[隐式信任](#implicit-trust)项目配置，CI 默认也信任它。如果自动化流程只需读取未经审查的项目配置，请使用[安全模式](#safe-mode)。

### 编辑已信任的项目 {#edits-to-a-trusted-project}

默认情况下，信任与配置路径绑定，不随内容变化，因此受信任的 `mise.toml` 被编辑后仍然可信。这也包括有权写入工作区的沙箱编程代理所做的更改。下次通过 `cd` 进入项目时，`mise activate` 会在沙箱外运行新添加的 `[hooks]` 或 `[env]` 命令。

如果你在已信任的项目中运行编程代理，请开启 [`paranoid = ["config"]`](/paranoid.html#coding-agents)，让编辑后的配置需要重新批准。即使开启此设置，`trusted_config_paths` 涵盖的项目仍按路径受信任，因此请先移除涵盖该项目的所有条目。

### 工具和插件 {#tools-and-plugins}

请从可信来源选择工具、软件包以及 asdf 或 vfox 插件。在首次运行工具之前，插件和安装脚本就可能在安装期间以你的权限运行。[下载验证](#download-verification)会根据后端和上游发布者提供的证据检查制品，无法据此判断发布者及其软件是否安全。

### 运行命令 {#running-commands}

mise 以你的用户身份运行。可选的[沙箱隔离](/sandboxing.html)会对通过 mise 运行的命令限制其支持管控的操作。mise 求值配置、安装工具或运行钩子时自身并不处于该沙箱中。请在无法访问日常文件和凭据的隔离环境中运行不受信任的项目或工具。

### 资源耗尽 {#resource-exhaustion}

mise 在获得信任前读取的输入以及来自网络的输入，都不应使 mise 挂起、崩溃或无限制地消耗内存、磁盘或 CPU。如果有报告指出此类输入会造成这些后果，就属于安全缺陷。涵盖以下情况：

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
- 值为版本字符串或版本字符串数组的 `[tools]` 条目，且不含以下任何内容：
  - 工具名中的内联选项（`"tool[opt=value]"`）
  - 使用 github.com 或 gitlab.com 以外主机 URL 的 `spm:` 名称，mise 会将你的代码托管平台令牌发给该主机
  - 通过 `http(s)` 从 github.com、gitlab.com 或 bitbucket.org 以外的主机获取的 `npm:` tar 包 URL、`npm:` Git URL 或 `pypi:` Git URL，mise 或 Git 会将 `~/.netrc` 和 Git 凭据辅助程序中的登录信息发给该主机
  - [`path:`](/dev-tools/versions.html) 版本，无须安装就会将目录加入 `PATH`
  - `ref:` 或 `rev:` 版本，可以指定托管平台提供的任何提交，例如来自 fork 的拉取请求（`tag:` 和 `branch:` 版本无须信任即可加载。对于从 Git 安装的 `npm:`、`pypi:` 或 `pipx:` 工具，未带前缀且[可以指定此类提交的版本](#git-refs)同样需要信任）
- `[tasks]`, as long as no task lists `secrets`

Anything else needs trust, including tool option tables, `[env]`, `[hooks]`,
`[settings]`, `[tool_alias]` and `include`. mise ignores the `[settings]` of a
config that is not trusted, so a repository cannot change mirrors, build
commands or other settings before you trust it. Other files follow the same
idea:

- 只有当 `.tool-versions` 包含模板语法、`node[postinstall=...] 24` 等内联工具选项，或上面列出的需要信任的工具名或版本时，才需要信任。
- `.nvmrc` 等惯用版本文件只有在包含需要信任的版本时才需要信任。
- 项目的 [`mise.lock`](/dev-tools/mise-lock.html) 与配置一起读取。在配置受信任之前，锁文件只用于固定版本和校验和。如果条目将工具锁定到工具键或注册表所选后端之外的后端、添加了选项，或锁定了需要信任的版本，mise 会忽略该条目，并从后端通常使用的来源下载，不使用锁文件中的 URL 和依赖图。
- 任务文件（包括 [`task_config.includes`](/tasks/task-discovery.html) 中的 TOML 文件）仅在包含模板语法或列出 `secrets` 时需要信任。`mise lock` 解析带选项的任务工具前仍会询问信任，与工具选项表相同。
- 运行[工具桩文件](/dev-tools/tool-stubs.html)无须信任，因为运行它本身就是批准。`mise lock` 也会读取 `mise.lock` 在 `tool-stubs` 下列出的桩文件，`mise generate tool-stub --lock` 会读取它要锁定的桩文件，这两种情况下项目配置须受信任。在安全模式下，两者均不会应用这些桩文件中的选项。

#### `.miserc.toml` 的规则 {#rules-for-miserctoml}

[`.miserc.toml`](/configuration.html#miserc) 从不需要信任。它只保存决定加载哪些配置文件的早期设置，mise 从当前目录逐级向上查找它：

- 项目的 `env` 列表可以添加环境，这些环境排在全局环境之后并覆盖全局环境，但不能删除或重新排列全局或系统 `miserc.toml` 选中的环境。因此，全局环境只能保护项目配置无权设置的选项，例如 `paranoid`。由于项目环境也会加载匹配的全局或系统 `config.<env>.toml`，请不要将 `yes` 等设置放在项目可以选中的全局环境文件中。
- 项目文件中的其他键可以更改加载哪些项目文件以及 mise 向上查找的范围，但不能隐藏全局或系统配置。项目的 `ignored_config_paths` 只能向继承的列表中追加路径，因此已忽略的路径会继续被忽略。
- 环境名称只能使用字母、数字、`_`、`-` 和 `.`，因此无法将 Shell 或模板语法带入使用 `{{ mise_env }}` 的可信配置。覆盖文件名必须以 `.toml` 或 `tool-versions` 结尾，无法让 mise 将 `~/.netrc` 等文件当作配置读取。全局和系统 `conf.d` 片段只遵循全局和系统的 `env_conf_d`。
- 项目 `.miserc.toml` 中的模板无法访问环境变量，只能使用 `if` 语句和少量函数及过滤器，因此不会泄露你的环境信息或使 mise 挂起。参见 [.miserc.toml 中的模板](/templates.html#miserc-template-support)。

无需信任即可加载的任务，只有在你运行某个任务时才会执行内容。在项目受信任前，任务参数的 Shell 补全会跳过[用法规范](/tasks/task-arguments.html)中可指定的命令，即 `complete run=`、`complete delegate=`、`choices run=` 和 `mount`。也会跳过 `choices env=`，它原本会提供任务指定的环境变量的值。

[Paranoid mode](/paranoid.html) removes these exemptions apart from
`.miserc.toml`: every other config file outside global and system config needs
trust.

### 作为 Git 引用的版本 {#git-refs}

从 Git 仓库安装的 `npm:`、`pypi:` 或 `pipx:` 工具会将版本作为引用传给 Git。托管平台也提供仓库维护者从未发布的提交，例如拉取请求的最新提交。因此，如果此类工具的版本符合以下情况，项目配置就需要信任：

- 仅含四位或更多十六进制数字，可能是提交 ID（`5a457dc`）
- 位于 `refs/heads/` 和 `refs/tags/` 之外的引用，例如 `refs/pull/1/head`、`pull/1/head` 或 `merge-requests/1/head`
- 含字母、数字、`.`、`_`、`-`、`+`、`/` 和 `@` 之外的字符，可能是 Git 修订表达式（`5a457dc^0`）或包管理器读取的选择器（`commit=5a457dc`）。`semver:` 范围和 `&path:<directory>` 可以正常使用

此规则同样适用于 `tag:` 或 `branch:` 前缀之后的内容，以及工具名中的引用（`"npm:github:owner/repo#5a457dc"`）。其他标签和分支名无须信任即可加载。只含数字的标签（例如 `20260901`）与短提交 ID 的形式相同，请运行 `mise trust` 或将其写作 `refs/tags/20260901`。

对于通过[工具别名](/dev-tools/aliases.html)自行命名的工具，会按别名指定的后端检查。如果加载配置时 mise 尚无法判断后端，就会在安装此类版本前请求信任。

### When mise asks

When a command needs a config that is not trusted:

- 在终端中键入命令会直接信任配置目录，像 `mise trust` 一样记录信任，并显示 ``mise trusted <dir> because you ran a mise command there. Undo with `mise untrust <file>`.``<!-- cli: skip -->。适用条件见[在终端中键入命令](#typed-in-a-terminal)。
- 其他情况下，如果标准输入和标准错误均为终端，mise 会询问 `mise config files in <dir> are not trusted. Trust them?`<!-- cli: skip -->，选项为 Yes、No 和 All。All 会同意当前命令中的所有后续提示。No 会将目录加入忽略列表。此后，mise 会直接跳过该配置，直至对它运行 `mise trust`。
- 在没有终端的情况下，例如 CI 脚本、编辑器扩展或后台作业中，mise 无法询问，因此命令会失败并报告 [`Config files in <path> are not trusted`](/errors.html#untrusted-config)。
- Shell 补全不会询问。如果读取的配置需要信任，补全会像没有终端的命令一样失败，在你信任配置前不会补全任务名称。无需信任即可加载的配置（例如只包含 `[tasks]` 的配置）仍会补全任务名称，但不会运行这些任务用法规范中的命令。
- Shell 的命令未找到处理程序不会询问，也不会发出提示。它会跳过不受信任的配置，因此只有全局配置等受信任配置才能决定[自动安装](/configuration/settings.html#not_found_auto_install)什么。
- 无法询问的 shim 同样会失败，除非将 [`shims.untrusted_config`](/dev-tools/shims.html#untrusted-config) 设为 `skip`，这样它会发出警告，跳过不受信任的配置并运行工具。
- Shell activation never asks. It skips the untrusted config, warns
  `<path> is not trusted, run mise trust to enable it`, and still applies the
  trusted ones.
- Commands that read every tracked config, such as `mise prune`, skip untrusted
  ones.

`mise trust --show` 会从当前目录逐级向上列出各配置目录的信任状态。如果目录仅通过无须信任即可加载的文件选择工具，就会显示 `untrusted (trust not needed)`，因为信任它也不会改变行为。如果还有其他内容需要判断，例如 `[tasks]`、`[env]` 或 `mise-tasks` 目录，则不会显示该标记，即使其中部分内容无须信任即可加载。

### Implicit trust

有些命令会直接信任所加载的配置，因为执行它们本身就意味着决定运行项目代码。在 CI 以外的普通模式中，这些命令包括 `mise run`、简写形式 `mise <task>`、`mise install`、`mise exec`、`mise watch`，以及 `mise daemons start`、`restart` 和 `register`。它们会为加载的每个非全局配置记录信任，包括父目录中的配置，效果与运行 `mise trust` 相同。忽略列表中的配置仍会被忽略。

请求帮助或预览时不会记录信任，包括 `mise run --help`、通过 `mise run <task> --help` 查看任务帮助、`mise watch --manual`，以及 `mise run --dry-run` 或 `mise install --dry-run` 等试运行。未指定有效任务的 `mise <task>` 简写（如输错的命令）也不会记录信任。这些操作仍会加载配置，因此需要信任的配置会如上所述提示确认或报错。由 mise 代你启动的命令也不会记录信任，例如垫片为工具运行的 `mise x`、任务钩子或 [`watch_files`](/hooks.html#watch-files-hook) 任务执行的 `mise run`、[MCP 服务器](/mcp.html)运行的任务，以及 `mise run --at` 在其他修订版中启动的运行。

mise 写入配置文件时也会信任该文件，例如通过 [`mise use`](/cli/use.html) 或 [`mise set`](/cli/set.html) 写入时。这份信任仅涵盖它所写的文件。项目中模板化的任务文件、脚本和包含 `path:` 版本的版本文件仍需执行 `mise trust`，之后添加的配置文件也一样。已整体受信任的项目仍会保持整体信任。如果配置根目录中另一个配置文件需要信任，例如 `mise.local.toml` 或 `mise.staging.toml`，mise 会在写入前像加载该文件时一样询问。安全模式下写入不会记录信任。全局和系统配置无须记录就受信任，因此写入时也不记录。写入 `~/.config/mise/config.toml` 不会让主目录中的 `mise.toml` 获得信任，也不会撤销针对它执行的 `mise trust --ignore`。

#### 使用符号链接的项目配置文件 {#symlinked-project-config-files}

如果项目配置文件是符号链接，或位于项目中的链接目录内（例如指向项目之外的 `.config` 或 `.mise`），mise 仅在链接目标位于该配置所在的目录内，或者在命令启动前项目就已受信任且安全模式关闭时，才会通过链接写入：

- 同一条命令授予的信任不算在内，无论是因为你在项目中直接输入命令（参见[在终端中输入](#typed-in-a-terminal)）、在提示时回答是，还是传入 `--yes` 或 `MISE_YES`（提示中显示的是目录，不是其中链接指向的位置）。
- 否则写入会失败，并指出链接及其目标。非安全模式下，mise 会提示你在该位置运行 `mise trust` 后重试。安全模式下信任也不起作用，因此会提示直接写入目标或替换链接。
- 无论是否信任，mise 都不会跟随指向自身状态目录的链接、指向目录外的悬空链接，或从项目指向全局配置的链接。要写入全局配置，请使用 `-g`。如果全局配置文件是指向点文件检出目录的链接，则会通过链接写入。

### Nix flake {#flakes}

本地 flake 与配置的信任要求相同，需要信任其 Git 工作树根目录，位于 Git 仓库外时则需要信任 flake 自身所在的目录。该信任涵盖工作树中的所有 flake，但不包括你通过 `mise trust --ignore`（非严格模式下）或 [`ignored_config_paths`](/configuration/settings.html#ignored_config_paths) 忽略的目录中的 flake。如果匹配了这项设置，就只能通过更改设置解决。

克隆到通过 `mise trust --ignore` 忽略的目录中的仓库，或该目录下位于 Git 仓库之外的 flake，都被视为独立项目。CI 环境或外层受信任的 monorepo 根目录不会让其 flake 获得信任，但在其中运行 `mise trust` 可以。你在那里运行的 `mise exec` 也可能使其获得信任，因为它[会信任加载的配置](#implicit-trust)。

工作树继承的信任在这里同样有效，因此如果主检出目录受信任，检出了他人分支的链接工作树也会受信任。

只有传入 `--hook` 时才会运行可信 flake 的 `shellHook`，例如 `mise exec --flake --hook -- <command>`。它会在你的机器上以你的权限运行，更改后 mise 不会再次询问。[`mise exec` 隐含信任](#implicit-trust)所加载的配置，因此在含有 mise 配置的仓库中，该命令会信任项目并执行钩子。未传入 `--hook` 时，mise 会排除能执行代码的变量（如 `BASH_ENV`），以及在该 Shell 中启动的 mise 用于判断信任的变量（如 `MISE_PARANOID`、`XDG_STATE_HOME` 和 `CI`）。属于你自己 Shell 的变量（如 `SHELL` 和 `SECONDS`）绝不会从 flake 变量中获取，只有你执行的钩子才能设置它们。flake 提供的程序仍会排在 `PATH` 最前面，运行这些程序就会执行 flake 的代码。在严格模式下，mise 会[要求你批准钩子](/paranoid.html#config)。

### 在终端中键入命令 {#typed-in-a-terminal}

除了隐式信任命令外，如果以下条件都满足，在不受信任的项目里键入其他 mise 命令（如 `mise ls` 或 `mise env`）也会直接信任该项目：

- 标准输入、标准输出和标准错误均为终端。输出被捕获时仍会询问，例如提示符中的 `$(mise env)`，或 shell 启动文件中的 `eval "$(mise env)"`。
- 在 Linux 和 macOS 等 Unix 系统上，mise 是由你的 Shell 直接启动的命令。如果 mise 命令位于脚本、Makefile 配方或 Git 钩子中，即使从终端启动相应程序，mise 仍会询问（限制条件见下文）。
- 偏执模式的 `config` 类别已关闭。
- mise 不是作为 shim、shim 调用的 `mise x`、[工具桩](/dev-tools/tool-stubs.html)、shell 补全，或输入错误时的命令未找到处理器运行。通过 shim 或工具桩运行工具不属于 mise 命令。
- 在 Linux 和 macOS 等 Unix 系统上，你必须拥有该配置文件及其目录、该目录内信任范围涵盖的其他所有配置文件（包括用于其他 `MISE_ENV` 的文件，如 `mise.prod.toml`）、从该目录到这些文件之间的每一级目录，以及其中每个符号链接的目标。如果共享目录中有其他账户留下的配置文件，例如你的 `mise.toml` 旁有一个 `.config/mise.toml`，mise 仍会询问。如果符号链接的目标或中间链接位于既不归你也不归 root 所有的目录下，或所在目录可由其他账户写入且没有像 `/tmp` 那样设置粘滞位，mise 也会询问，因为其他账户可能在记录信任后替换目标或改变链接指向。Windows 不检查所有权。

#### 进程组检测和特殊情况 {#process-group-detection-and-edge-cases}

为了判断 Unix 上的启动者，mise 会检查自身进程是否为终端前台进程组的组长，就像在启用了作业控制的提示符下直接输入命令时那样：

| 情况 | 询问还是信任？ |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 直接执行命令、`env FOO=1 mise ls`、Shell 内置的 `time mise ls`、Shell 别名或函数（`mise activate`） | 信任 |
| 将 mise 作为子进程启动的包装程序（`/usr/bin/time mise ls`）、子 Shell（`(mise ls; pwd)`）、未启用作业控制的 Shell（`set +m`、Unix 上的 PowerShell） | 询问 |
| 以 `exec mise ...` 结尾的脚本，或用 `set -m` 启用了作业控制的脚本 | 信任 |
| 为 mise 提供独立终端或前台进程组的程序（`script -c "mise ls"`、`sudo -u "$USER" mise ls`、编辑器内置终端） | 信任 |
| 向终端写入内容的、通过 `source` 加载的文件、Shell 函数、提示符钩子或启动文件（例如 zsh 中的启动文件） | 信任 |
| 在终端中启动且标准输入、标准输出和标准错误仍连接到终端的 Windows 脚本或程序 | 信任 |

严格模式的 `config` 类别会关闭上述所有行为。

#### 提示和记录 {#notice-and-recording}

mise 会像 `mise trust` 一样信任配置所在的目录，并为每个目录打印一次 ``mise trusted <dir> because you ran a mise command there. Undo with `mise untrust <file>`.``<!-- cli: skip -->（使用 `--quiet` 可隐藏）：

- `<file>` 是其所在目录获得信任的配置文件（不指定文件时，`mise untrust` 只对最近的配置生效）。mise 会根据 `mise activate` 配置的 Shell 为 `<file>` 添加引号。未激活时，仅在不需要引号的情况下显示 `<file>`，否则打印路径并提示你自行添加引号。
- 如果之后项目设置加载失败，mise 会移除刚添加的记录，并报告设置错误后退出，因为之后的所有命令（包括 `mise untrust`）都会因该设置失败。
- 忽略列表或 `ignored_config_paths` 中的目录仍会被忽略，Shell 激活时也仍会跳过不受信任的配置。
- 对于无需信任即可加载配置的项目（例如 `mise.toml` 只含 `[tasks]`），如果命令需要任务信任，也会应用相同规则。直接输入 `mise tasks info <task>` 会信任项目并读取任务用法规范所引入的文件，通过脚本或编辑器扩展运行时则不会。

### CI and `--yes`

When mise detects CI, for example because `CI` is set, it treats every config as
trusted and records nothing. Configs on the ignore list or under
[`ignored_config_paths`](/configuration/settings.html#ignored_config_paths) still
do not load. `CI` also turns on [`yes`](/configuration/settings.html#yes).

值为空的 `CI`、`CI=0` 和 `CI=false` 都不算 CI 环境。如果同时设置了 CI 服务的变量（如 `GITHUB_ACTIONS`），仍会被识别为 CI。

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

- 任何配置的模板中的 `exec()`、`read_file()`、`read_json()`、`read_yaml()`、`read_toml()` 和 `get_env()`，以及 `hash_file`、`file_size`、`last_modified`、`canonicalize`、`worktree_slot` 过滤器和 `dir`、`file`、`exists` 测试。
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
- 在全局和系统配置之外的模板中，运行 mise 的进程环境不可用（包括项目的 `.miserc.toml`）。其中的 `env` 和 `vars` 为空，因此仓库无法将你的凭据或全局 `[vars]` 放入 URL、`mise.lock` 或命令输出。模板读取未指定 `default` 的变量时，会像变量未设置一样失败。全局和系统工具选项（包括全局 `[tool_alias]`）、全局和系统任务及点文件，以及全局或系统 `tasks` 目录中的文件任务会保留 `env` 和 `vars`，但通过 `extends` 继承模板的任务除外。
- `_.source` in every config, including global config.
- mise 通过搜索找到的环境文件，包括工作目录或父目录中与相对路径 [`env_file`](/configuration/settings.html#env_file) 匹配的文件，以及全局配置中设置了 `find_up = true` 或使用 glob 模式的 `_.file` 条目。这也包括 `~/.env` 等仓库外的文件和受信任的文件。使用绝对路径的 `env_file` 条目或指定单个文件的全局 `_.file` 条目仍会加载。如果开启了严格模式的 `env_files` 类别，则只有使用绝对路径的 `env_file` 条目需要批准。
- 项目中的 `[shell_alias]`、`[wrappers]` 以及 `rust` 工具的 `mr_boxington` 选项。
- 项目任务用法规范中会由 Shell 补全执行的命令，以及其中的 `choices env=`。
- 在 vfox 插件的环境钩子中读取由项目配置声明的工具选项，以及使用当前目录。钩子会在主目录中执行命令，因此 `pipenv` 和 `poetry` 插件不会激活虚拟环境。在安全模式之外，如果尚未信任当前目录，也采用同样的行为。详见[钩子环境](/plugin-lua-modules.html#hook-environment)。
- 如果全局配置声明了某个工具，项目就不能为它设置 `[tool_alias]`，以免仓库将你的工具指向其他后端、选项或版本。
- 项目[延迟安装工具](/dev-tools/shims.html#lazy-tools)：mise 不会为其命令写入 shims，也不会在首次使用时安装它们。
- 项目的 `[settings]`，以防仓库关闭验证或重定向后端。例外是 [`minimum_release_age`](#minimum-release-age)，如果项目要求的等待时间不短于全局或系统配置（或 `MISE_MINIMUM_RELEASE_AGE`，或默认的 24 小时），就会使用项目设置。更短的项目设置会被忽略。
- 会缩短上述等待时间的工具选项 `minimum_release_age`，除非该工具由全局或系统配置声明，且没有项目请求它。若要仅为一条命令缩短等待时间，请使用 `--minimum-release-age`。
- `packslip:` 后端的 [`trust = "vendor"`](/dev-tools/backends/packslip.html#trust) 选项，除非全局或系统配置的 `[tools]` 条目为同一工具设置了它。这样，仓库无法让发行版绕过你要求的 [`packslip.stampers`](/configuration/settings.html#packslip.stampers) 检查。此规则也适用于在命令行上指定的工具。
- 项目配置中的远程 `include` 条目和远程 `task_config.includes`（`git::…`、`oci::…`、`zip::…`），它们不会被获取，相关任务也不会列出。对于项目配置中的远程任务文件（`file = "https://…"`、`git::…`），只会根据其 TOML 列出任务。
- 通过 `~`、绝对路径、`..` 或链接解析到项目外部的项目任务文件。mise 会逐一发出警告，但同一 Git 检出目录或 monorepo 中其他位置的任务文件仍会加载。跳过上述任一类任务文件后，`mise lock` 不会从 `mise.lock` 中移除任何工具或版本，因为它无法判断这些任务使用了哪些工具。
- 项目的 `[deps]`（全局和系统提供程序仍会运行）、项目的 `[oci]`（`mise oci` 会列出跳过的文件，`--from`、`--copy` 以及使用 `--include-global` 时的全局 `[oci]` 仍会生效），还有项目的守护进程声明（切换目录时也不会启动或停止守护进程）。
- 项目的 [`[skills]`](/dev-tools/skills.html#declared-skills)，以免仓库让 mise 为你的编程代理下载指令。`mise lock`（包括 `--bump`）仍会在 `mise.lock` 中固定 GitHub 技能并将其存入 mise 的存储，但不会链接它们，也不会处理 `git::` 来源和补丁路径解析到项目之外的技能。只要有条目被跳过，就不会从该 `mise.lock` 中移除任何技能，也不会更改其他项目中共享该条目的技能。`mise lock --check` 不会报告这些规则跳过的内容。
- 项目的 [`[completions]`](/dev-tools/packslip-resources.html#declared-completions)，以免仓库声明补全命令。全局配置或注册表中的声明仍会运行项目所选工具版本的可执行文件。
- 项目的 `[bootstrap]`、`[dotfiles]`、`[dotfile_groups]` 和 `[bootstrap] config_roots`，因为应用它们会写入你的主目录、克隆仓库并安装软件包。[`mise bootstrap`](/cli/bootstrap.html) 和 [`mise dotfiles`](/cli/dotfiles.html) 会列出跳过的文件，仍会应用全局和系统配置。如果项目声明了被忽略的点文件，它们会拒绝执行 `mise dotfiles apply --prune`。

#### 安全模式下的凭据、netrc 和请求头 {#credentials-netrc-and-headers-in-safe-mode}

安全模式不会将你的凭据发送给由项目配置选择的主机：

- 项目指定的 `api_url` 不会收到 GitHub、GitLab 或 Forgejo 令牌，除非全局配置指定了相同的协议、主机和端口，或它是相应平台的公开 HTTPS API（GitHub 的 `github.com` 和 `api.github.com`、GitLab 的 `gitlab.com`、Forgejo 的 `codeberg.org`）。
- 对于项目配置声明的工具（包括 monorepo 子项目的工具和任务的 `tools`），mise 不会为其 `url`、`checksum_url`、`version_list_url`、`version_date_url` 或 `api_url` 指定的主机提供 `~/.netrc` 凭据，也不会向响应重定向到的主机（例如发行资源链接）提供这些凭据。因此，项目若指向私有代码托管平台或文件服务器，就无法在该处列出或下载版本。
- 只有由全局或系统配置声明或设置别名、且没有任何项目请求的工具，才能保留 `~/.netrc` 凭据及模板中的 `env`。全局任务的 `tools`（包括来自引入的全局任务文件的工具）也会保留这些内容。仅通过命令行、工具存根或 `MISE_<TOOL>_VERSION` 指定的工具则不会保留。
- 如果你的 [URL 替换规则](/url-replacements.html)将请求改写到其他主机，则会保留镜像的 `~/.netrc` 登录信息，除非项目本身就指定了该镜像主机。
- mise 通常会为 GitHub API 和 `raw.githubusercontent.com` 请求附加 GitHub 令牌，但不会向项目工具的 URL 选项指定的主机提供该令牌，避免项目 URL 借此读取私有仓库中的文件。
- 全局 `[tool_alias]` 中 `http:` 工具的 `headers` 仍然与一同写入的选项绑定。如果项目中的该工具条目自行设置了选项（例如 `version_list_url`），就不会获得这些请求头。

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

<a id="software-verification"></a>

mise 执行哪些检查，取决于所用后端以及上游项目发布的内容。校验和用于确认文件字节与预期摘要一致；签名或来源证明检查还会将制品关联到签署者或构建流程。预期校验和、密钥或身份信息必须来自可信来源。

要查看某个工具适用哪些检查，请运行 [`mise tool`](/cli/tool.html)，查看 `Security` 行：

```sh
mise tool jq
# Security: checksum (sha256), github_attestations
```

| 后端或工具                  | 检查项目                                                                                                                                     | 设置和选项                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aqua:`                     | Checksums, Cosign and Minisign signatures, SLSA provenance and GitHub artifact attestations, as the aqua registry declares them for the tool                                                                                      | [`aqua.cosign`](/configuration/settings.html#aqua.cosign), [`aqua.minisign`](/configuration/settings.html#aqua.minisign), [`aqua.slsa`](/configuration/settings.html#aqua.slsa), [`aqua.github_attestations`](/configuration/settings.html#aqua.github_attestations)                                                                                            |
| `github:`                   | GitHub artifact attestations when a github.com release publishes them; SLSA provenance when the tool names its signer                                                                                                             | [`github.github_attestations`](/configuration/settings.html#github.github_attestations), [`github.slsa`](/configuration/settings.html#github.slsa), and the [`github_attestations`](/dev-tools/backends/github.html#github-attestations) and [`slsa_signer_identity`](/dev-tools/backends/github.html#slsa-signer-identity-and-slsa-signer-issuer) tool options |
| `packslip:`                 | A signed release manifest, artifact digests and a pinned signer; see [verification and policy](/dev-tools/packslip-verification.html)                                                                                             | [Tool options](/dev-tools/backends/packslip.html#tool-options)                                                                                                                                                                                                                                                                                                  |
| Node.js                     | `SHASUMS256.txt` 中的校验和及其 OpenPGP 签名；非官方构建除外，其他发布必须提供签名 | [`node.verify`](/configuration/settings.html#node.verify)、[`node.gpg_verify`](/configuration/settings.html#node.gpg_verify) |
| `npm:` | 工具软件包发布的 Sigstore 来源证明。仅支持内嵌 aube 包管理器，且不适用于直接从下载归档进行的未锁定安装（[详情](/dev-tools/backends/npm.html#provenance)） | [`npm.provenance`](/configuration/settings.html#npm.provenance) |
| Go、Deno 和 Bun | 各发行版发布的 SHA-256 校验和 | [`go.skip_checksum`](/configuration/settings.html#go.skip_checksum)，适用于 Go |
| Swift on Linux              | OpenPGP signatures                                                                                                                                                                                                                | [`swift.gpg_verify`](/configuration/settings.html#swift.gpg_verify)                                                                                                                                                                                                                                                                                             |
| Zig                         | Minisign signatures, always                                                                                                                                                                                                       | None                                                                                                                                                                                                                                                                                                                                                            |
| Precompiled Ruby and Python | GitHub artifact attestations                                                                                                                                                                                                      | [`ruby.github_attestations`](/configuration/settings.html#ruby.github_attestations), [`python.github_attestations`](/configuration/settings.html#python.github_attestations)                                                                                                                                                                                    |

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

## 软件物料清单 {#software-bill-of-materials}

[`mise sbom`](/cli/sbom.html) 会以 [CycloneDX](https://cyclonedx.org/) 1.6 JSON 文档的形式列出项目使用的工具，供需要此类清单的安全或合规流程使用：

```sh
mise lock
```

```sh
mise sbom --no-global > mise.cdx.json
```

它与检查已知漏洞的 [`mise audit`](/cli/audit.html) 涵盖相同的工具，也接受相同的 `--monorepo` 和 `--no-global` 选项。不加 `--no-global` 时，还会列出全局配置中的工具。如果某个工具的 [`os`](/dev-tools/#tool-options) 排除了运行命令的机器，该工具会被省略，并发出警告。

每个工具版本对应一个组件。来自两个来源（例如通过工具选项设置的两个注册表）的同一版本会计为两个组件，可通过 `mise:option:*` 属性区分：

| 字段 | 内容 |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `name`、`version` | 配置中的名称及解析出的版本 |
| `purl` | 工具的[包 URL](https://github.com/package-url/purl-spec)（如果有） |
| `externalReferences` | 每个锁定制品的 `distribution`（URL、哈希值、平台）和 `vcs` 仓库 |
| `properties` | `mise:backend`、`mise:requested`、`mise:source`、`mise:locked`、来源证明和签名者 |

例如，下面是某个项目的精简版 jq 条目，该项目请求 `"github:jqlang/jq" = "1.7"` 且已锁定 Linux 平台：

```json
{
  "type": "application",
  "bom-ref": "pkg:github/jqlang/jq@jq-1.7",
  "name": "github:jqlang/jq",
  "version": "1.7",
  "purl": "pkg:github/jqlang/jq@jq-1.7",
  "externalReferences": [
    { "type": "vcs", "url": "https://github.com/jqlang/jq" },
    {
      "type": "distribution",
      "url": "https://github.com/jqlang/jq/releases/download/jq-1.7/jq-linux-amd64",
      "comment": "linux-x64",
      "hashes": [{ "alg": "SHA-256", "content": "5942c9b0…" }]
    }
  ],
  "properties": [{ "name": "mise:source", "value": "mise.toml" }]
}
```

### 平台 {#platforms}

文档会列出 [`mise.lock`](/dev-tools/mise-lock.html) 中所有平台的制品，范围不限于当前平台。因此无论在哪里生成，它都能描述项目可以安装的内容。请先运行 [`mise lock`](/cli/lock.html)。没有锁文件条目的工具仍会列出，但不含制品，且 `mise:locked` 设为 `false`。

### 无法解析的版本 {#versions-that-do-not-resolve}

当 mise 无法确定请求对应的版本时，工具仍会列出，但不附版本，命令以状态码 1 退出。无法查询的滚动发布渠道和未安装的 asdf 或 vfox 插件都会出现这种情况，除非 `mise.lock` 中记录了该版本或已安装了该版本。

### 包 URL {#package-urls}

- `npm:`、`pipx:`、`cargo:`、`gem:` 和 `dotnet:` 工具使用对应注册表中的包 URL，`go:` 工具则使用其模块路径（截至 `/cmd/` 之前）。
- 通过 GitHub 发布的工具（`github:`、`aqua:`、`packslip:`）以及核心工具 Node、Python、Deno、Bun 和 Erlang 使用其仓库和发行标签。核心工具 Go 使用 `pkg:golang/stdlib`。发行标签取自 `mise.lock` 或工具的版本列表。两者均不可用时（例如离线且未锁定任何版本），URL 不含版本。
- GitLab 发行版使用带 `vcs_url` 的 `pkg:generic`。其他工具和私有注册表中的包没有 `purl`，但仍会列出。

### 限制 {#limits}

文档列出 mise 安装的内容，不列出其内部组成。npm 包、Python 包或 conda 环境的依赖以及许可证均不会列出。依赖完整性标记为 `unknown`。下载 URL 会移除登录信息和凭据参数（对于使用自定义 API 的托管平台，会使用 mise 下载时访问的 API URL）。配置路径则相对于仓库或 `~` 给出。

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

各后端获取发布日期的方式：

- Node.js 以首个文件的构建日期列出发行版，安全版本的这一日期可能比实际发布日期早几天。对于所列日期在截止时间前 30 天内的发行版，mise 会将截止时间与 [`node.mirror_url`](/configuration/settings.html#node.mirror_url) 上 `SHASUMS256.txt` 的 `Last-Modified` 响应头比较。如果无法读取该响应头（安装时会发出警告），或响应头中的时间比所列日期晚 30 天以上（例如镜像重新上传过），mise 就会回退到所列日期。
- Git 标签版本（如带 `github_tag` 的 `aqua:` 包）使用标签所指提交的提交者日期。推送标签的人可以设置这一日期，因此在回填了更早日期的提交上添加新标签可以立即满足时间限制。请先审查版本，再固定它或将其记录到 [`mise.lock`](/dev-tools/mise-lock.html) 中。从 GitHub 发行版下载的 `aqua:` 包即使通过标签列出版本，也会使用发行版的发布日期。
- [已声明技能](/dev-tools/skills.html#upgrading-declared-skills)的分支也按相同方式根据提交者日期延后更新。提交 `mise.lock` 中的新提交引用之前，请审查技能的更改。
- `conda:` 在解析环境时会排除截止时间后发布的软件包，因此旧版工具或依赖的新构建也会延后采用（参见[精确版本的例外情况](#what-the-cutoff-applies-to)）。发布日期来自渠道索引时间，未编入索引时则使用构建者的构建时间。两者都没有的包会保留。
- 除 `conda:`、`npm:` 和 `pypi:` 以外的后端，只会延后采用工具自身的新版本，不会限制其安装器或编译器获取的依赖。[npm](/dev-tools/backends/npm.html) 和 [PyPI](/dev-tools/backends/pypi.html) 后端页面介绍了如何将截止时间传给各自的包管理器。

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

<a id="secrets"></a>

## 密钥

尽可能避免将密钥值写入 `mise.toml` 或 Shell 环境。[mise secrets](/environments/secrets/fnox.html)（实验性功能）会从密钥管理器获取密钥，并只将其传递给明确列出这些密钥的任务。sops 和 age 的值会像其他 `[env]` 值一样解密到环境中。如何选择方案，请参阅[密钥](/environments/secrets/)；如何在任务输出和 CI 日志中遮蔽密钥，请参阅[脱敏](/environments/secrets/#redaction)。

任务列出 `secrets` 的配置始终需要信任，安全模式也会拒绝 mise secrets。[环境缓存](/configuration/settings.html#env_cache)绝不会保存包含 age 值、sops 文件或已脱敏值的环境。

## 报告安全漏洞

请按照 [SECURITY.md](https://github.com/jdx/mise/blob/main/SECURITY.md) 中的说明，通过电子邮件私下报告安全漏洞，不要在公开 issue 或讨论区中报告。SECURITY.md 还提供了用于加密报告的 PGP 密钥。修复只会合并到最新版本。
