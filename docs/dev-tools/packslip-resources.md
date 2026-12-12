---
description: 使用 packslip 发行版声明的 man 手册、shell 补全和代理技能，并匹配各项目当前启用的工具版本。
socialDescription: packslip 发行版中与工具版本匹配的 man 手册、补全和代理技能。
---

# man 手册、Shell 补全和技能

通过 [packslip 后端](/dev-tools/backends/packslip.html)安装的工具，可以提供 man 手册、Shell 补全和
代理技能，并随各项目当前启用的工具版本切换。发布者在发行清单中声明这些资源。使用 `packslip:`
标识安装工具即可获得它们；通过其他后端安装则不会包含这些资源。

## Man 手册

已安装工具的清单声明静态 `man` 资源时，该工具版本处于启用状态期间，mise 会将其 man 手册加入
`MANPATH`。这既适用于已激活的 Shell，也适用于 `mise exec`、`mise run` 和 `mise env` 创建的环境。
切换项目时会使用相应版本的手册。

mise 将这些手册页保存在工具安装目录的 `.mise-packslip/man` 下，并将该目录放到现有 `MANPATH` 的最前面。如果原先未设置 `MANPATH`，mise 仍会保留操作系统默认的手册页位置。如果发行版声明了手册页而安装中没有 `.mise-packslip/man` 目录，请重新安装一次（`mise install --force TOOL@VERSION`）。

Man 手册可以来自发行压缩包、单独签名的发行制品，或发行版本对应的源码仓库。`tool.1` 这类文件会
放到 `man1` 目录中，也支持 `tool.5.gz` 这类压缩手册。mise 不会安装需要通过生成器命令（`exec`）
生成的手册，也不会安装仅以 `cli-spec` 形式存在的手册。

## 补全

Shell 补全支持 zsh、bash、fish 和 PowerShell，并会跟随各项目当前启用的工具版本，因此切换版本后
无需重新安装补全。

### 使用补全

在[激活 mise](/shell-setup.html)后，只要工具在项目中处于启用状态，就可以使用该工具的补全：

```sh
mise use packslip:github.com/jdx/hk
mise exec -- hk --version
```

随后输入 `hk` 并按 Tab。hk 自带原生补全脚本，无需额外设置或安装 `usage`。mise 会在 Shell 中注册
加载器，并仅在补全命令时读取发布者提供的脚本。切换项目或工具版本时会选用匹配的补全；离开项目
后则会移除相应注册项。

在 zsh 中，注册补全需要 `compdef`。如果尚未定义，激活时会自行运行 `compinit -i`。如果插件管理器会延迟运行 `compinit`（例如 zinit），可以将 [`packslip.compinit`](/configuration/settings.html#packslip.compinit) 设为 `false`，mise 会等到 `compdef` 可用时再注册。

<a id="manual-setup-without-shell-activation"></a>

### 手动设置，无需激活 Shell

即使没有激活 Shell，mise 也可以为清单中声明了补全的工具安装补全文件。请将 `TOOL` 替换为可执行
文件名称：

| Shell      | 命令                                               |
| ---------- | -------------------------------------------------- |
| zsh        | `mise completion zsh --tool TOOL --install`        |
| bash       | `mise completion bash --tool TOOL --install`       |
| fish       | `mise completion fish --tool TOOL --install`       |
| PowerShell | `mise completion powershell --tool TOOL --install` |

按命令打印的提示完成一次性设置，然后加载补全文件或启动新的 Shell。mise 会写入补全文件，但不会修改
Shell 配置；除非传入 `--force`，否则不会覆盖由其他程序创建的现有文件。安装后的文件会在补全命令时
调用 mise，因此更改目录或运行 `mise use` 后，下次补全就会使用该目录中启用的版本。

若要仅打印补全脚本而不安装，请省略 `--install`：

```sh
mise completion zsh --tool TOOL
```

`--tool` 接受可执行文件名称（`hk`）或工具标识（`packslip:github.com/jdx/hk`）。使用 `--install` 时，
请传入可执行文件名称，因为安装后的文件会以此命名。如果一个发行包包含多个命令，请指定需要补全的
命令。省略 `--tool` 时，[`mise completion`](/cli/completion.html) 会为 mise 本身生成补全。

<span id="static-files-usage-specs-and-generated-scripts"></span>

### 生成式补全

发布者可以提供补全文件、静态 usage CLI 规范，或用于生成其中任一种资源的命令。mise 会优先使用
补全文件，其次是静态规范，最后才是生成命令。根据 usage 规范生成的补全使用 mise 内置引擎，因此
无需安装 `usage`。

如果补全需要运行发布者提供的生成命令，mise 会按需运行，并为已安装的版本、可执行文件和 Shell
缓存成功结果。该命令可能在按 Tab 补全或直接运行 `mise completion --tool` 时执行，但不会在 Shell
启动时运行。静态补全文件会直接读取，不会写入缓存，因此只读或共享安装目录也能使用。
[`packslip.exec`](/configuration/settings.html#packslip.exec) 仅在安装期间生效；它不会阻止按需生成补全。

## 技能

技能是包含 `SKILL.md` 及相关文件的目录。安装工具时，mise 会获取发行清单中声明的技能，因此每个
工具版本都带有自己的技能。查看项目中当前启用工具提供的技能：

```sh
mise skills ls
mise skills ls --json
```

将其链接到 agent 读取技能的位置：

```sh
mise skills sync --dir .agents/skills
```

这些是指向当前启用工具版本安装目录的符号链接，并非可移植副本，因此不应提交到版本库；请让每位
开发者在自己的机器上运行 sync。mise 会在同一目录的 `.mise-skills.json` 中记录由它管理的链接。

在 Git 仓库中，同步会在 `.git/info/exclude` 中维护一个标记为 `mise skills` 的区块，列出这些链接和 `.mise-skills.json`。该文件属于当前克隆，因此仓库内容不会更改，`git status` 也不会把链接列为可提交文件。仓库外以及链接的 `git worktree` 中不会执行此步骤，后者与其他 worktree 共享该文件。同步只写入 `.git` 目录或 `.git/modules` 下的子模块目录。如果 `.git` 是符号链接或指向另一个目录，或者 `info/exclude` 是链接，都会跳过。

该目录也可以包含手动编写的技能：mise 不会改动用户创建的目录或无关链接；遇到名称冲突时会报告并
跳过，Git 仍会跟踪它们。工具版本更改后再次运行 sync，即可更新链接。

<a id="choose-a-skill-directory"></a>

### 选择技能目录

Without `--dir`, sync uses the [`skills.dir`](/configuration/settings.html#skills.dir)
setting under the nearest mise project root; `--dir` overrides it for one run.

未设置时，mise 会优先使用已存在的 `.agents/skills`，其次使用已存在的 `.claude/skills`。两者都不存在时，会创建大多数代理读取的 `.agents/skills`，并为 Claude Code 创建指向它的 `.claude/skills` 符号链接。如果你更喜欢其他位置，可以自行将另一个目录链接到该位置，mise 会优先使用先找到的目录。设置 `skills.dir` 可固定使用某个目录。

改用 `mise skills sync --global` 时，则会使用主目录下的同一设置。绝对路径会按原样使用。

#### 链接到多个目录 {#link-into-several-directories}

各代理读取的目录可能不同。请在取代 `skills.dir` 的 [`skills.dirs`](/configuration/settings.html#skills.dirs) 中列出各个目录：

```toml
[settings.skills]
# under the project root
dirs = [".agents/skills", ".claude/skills", ".github/skills", ".windsurf/skills"]
# under the home directory, for `mise skills sync --global` and `mise use -g`
global_dirs = [".agents/skills", ".claude/skills", ".copilot/skills", ".codeium/windsurf/skills"]
```

每个目录会获得相同的链接，`--prune` 和 Git 排除块也会分别生效。未设置 [`skills.global_dirs`](/configuration/settings.html#skills.global_dirs) 时，主目录采用与项目相同的列表。mise 不再访问你从列表中移除的目录，因此请自行清理那里的链接，或在移除技能后运行 `mise skills sync --dir <dir> --prune`。

<a id="keep-project-links-up-to-date"></a>

### 使项目链接保持最新

将以下配置添加到项目的 `mise.toml`；若要全局应用，则添加到全局配置：

```toml
[settings.skills]
dir = ".agents/skills"
auto_sync = true
prune = true
```

启用 `auto_sync` 后，mise 会在 `mise install`、`mise use` 更改版本以及 `mise upgrade` 后执行同步。项目目录会获得项目配置声明的工具，以及由 `MISE_<TOOL>_VERSION` 变量选择的工具。只有全局配置声明的其他工具会链接到主目录下。`prune = true` 会在同步时移除 mise 创建的、指向非活动技能的链接；未启用时，过期链接会保留。若只想在某次手动运行中清理：

```sh
mise skills sync --dir .agents/skills --prune
```

自动同步要求存在 mise 项目根目录，切换目录不会触发同步。如果 agent 未发现更改，请重新加载技能。

### 技能设置 {#choose-whether-to-fetch-or-generate-skills}

| Setting                                                             | Default | Effect                                                             |
| ----------------------------------------------------------------------- | ------- | ------------------------------------------------------------------ |
| [`skills.fetch`](/configuration/settings.html#skills.fetch) | `true` | 获取工具和 `[skills]` 所声明的技能。 |
| [`skills.dir`](/configuration/settings.html#skills.dir)             | 未设置  | 选择同步时链接到的目录。                                            |
| [`skills.dirs`](/configuration/settings.html#skills.dirs) | 未设置 | 链接到多个目录。 |
| [`skills.global_dirs`](/configuration/settings.html#skills.global_dirs) | 未设置 | 为主目录选择另一组目录。 |
| [`skills.auto_sync`](/configuration/settings.html#skills.auto_sync) | `false` | Sync after install, use, and upgrade within a mise project.        |
| [`skills.prune`](/configuration/settings.html#skills.prune)         | `false` | Remove stale mise-owned links during sync.                         |
| [`packslip.exec`](/configuration/settings.html#packslip.exec)       | `false` | Run the installed tool to generate a resource during installation. |

技能可以来自构件、单独签名的资源，或源仓库的发行提交。获取技能时不会运行工具。单独资源必须匹配其签名摘要，否则验证失败。源仓库的技能目录最多允许 1024 项，文件、子目录以及 mise 跳过的符号链接和子模块均计入。更大的目录不会获取。仅以 `exec` 命令提供的技能会在启用 `packslip.exec` 时于安装过程中生成。该命令运行刚安装的可执行文件，并必须输出 `SKILL.md` 内容。

Turning off `skills.fetch` skips fetching from then on. It does not delete
skills already fetched or existing links; run sync with `--prune` to remove
links to skills that are no longer active.

### When a declared skill is not installed

`mise skills ls` and `mise skills sync` name each skill a release declares that
is missing from the install, with the reason: `skills.fetch` is off, the skill
is generated by an `exec` command and `packslip.exec` is off, or the download
failed at install time, in which case reinstalling the tool fetches it.

### 来自仓库或目录的技能 {#declared-skills}

`[skills]` 声明工具未附带的技能：位于 GitHub 仓库中或[本机](#local-skills)上、包含 `SKILL.md` 的目录。此功能尚处于实验阶段，请先开启 [`experimental`](/configuration/settings.html#experimental)。

```toml
[settings]
experimental = true

[skills.web-design-guidelines]
source = "github:vercel-labs/agent-skills"
# the skill's directory; skills/<name> when omitted
path = "skills/web-design-guidelines"
# a branch, tag or commit; the default branch when omitted
ref = "main"
```

```sh
mise install       # fetch the skills mise does not hold yet
mise skills ls
mise skills sync
```

只存放一个技能的仓库通常把 `SKILL.md` 放在根目录。`path = "."` 指向根目录，整个仓库就作为该技能：

```toml
[skills.design-doc-mermaid]
source = "github:SpillwaveSolutions/design-doc-mermaid"
path = "."
```

表的键将用作链接的技能名称。项目配置中的技能链接到项目，全局配置中的技能链接到主目录下，方式与使用 [`skills.auto_sync`](#keep-project-links-up-to-date) 或 `mise skills sync` 处理工具附带的技能相同。如果工具也提供同名技能，会链接已声明的技能；无法获取该技能时也不会改用工具附带的技能。

不带工具参数的 `mise install` 会获取这些技能。若某个技能无法获取，命令会在安装工具和其他技能后报错。

#### GitHub Enterprise {#enterprise-skills}

技能可以来自 [`github.enterprise_hosts`](/configuration/settings.html#github.enterprise_hosts) 中列出的 GitHub Enterprise 主机。请在全局配置中列出它，因为 mise 会忽略项目配置中的这一设置：

```toml [~/.config/mise/config.toml]
[settings.github]
enterprise_hosts = ["github.mycompany.com"]
```

随后在 `mise.toml` 中，将主机名放在仓库前面：

```toml
[skills.review]
source = "github:github.mycompany.com/my-org/my-repo"
path = "skills/review"
```

也可向 `mise skills add` 传入 URL，或传入相同的 `github:host/owner/repo`：

```sh
mise skills add https://github.mycompany.com/my-org/my-repo/tree/main/skills/review
```

mise 通过 `https://<host>/api/v3`（对于 `*.ghe.com` 主机则是 `https://api.<host>`）读取仓库，并使用[为主机解析的令牌](/dev-tools/github-tokens.html#github-enterprise)。`ref`、`version`、`patches` 和 `mise.lock` 的行为与 github.com 相同。使用该配置的其他人也需要列出此主机。

#### 从 URL 添加技能 {#adding-skills}

`mise skills add` 根据技能目录或其 `SKILL.md` 在浏览器中显示的 URL 写入条目：

```sh
mise skills add https://github.com/anthropics/skills/tree/main/skills/pdf
```

```toml
[skills.pdf]
source = "github:anthropics/skills"
ref = "main"
```

它也可以接受仓库及随后列出的待添加目录，并可用 `--global` 将条目写入全局配置：

```sh
mise skills add github:jdx/hk skills/hk-configure skills/hk-debug
mise skills add --global https://github.com/org/repo/tree/v1.2.0/skills/foo
```

仅提供仓库而不指定目录，或提供仓库根目录中 `SKILL.md` 的 URL，指的是根目录的技能。它会以仓库名称添加，并使用 `path = "."`：

```sh
mise skills add https://github.com/SpillwaveSolutions/design-doc-mermaid
```

各个技能会先获取，再写入配置文件。因此如果路径没有 `SKILL.md`，配置会保持原样；`mise.lock` 会按 `mise install` 的方式记录技能。名称取自目录（根目录技能使用仓库名），单个技能也可用 `--name` 指定。路径为 `skills/<name>` 时会省略 `path`。已有同名条目时会替换。`--ref` 可设置 `ref`。URL 无法表明含 `/` 的分支名在哪里结束，所以 mise 会先尝试最短的名称；可用 `--ref` 直接指定，若要指向此类分支的根目录则必须这样做。

用 `--path` 指定其他目录时，mise 会像通过 `--cd` 切换到该处一样运行命令：采用该项目的设置，并在那里锁定和链接技能。尚不存在的目录会采用其继承的设置。

#### 跟踪发行版 {#skill-releases}

指向标签的 `ref` 会一直跟随该标签。要更新到较新的发行版，可以改用 `version`：

```toml
[skills.hk-configure]
source = "github:jdx/hk"
version = "2"
```

`version` 可设为 `latest`、具体版本或版本前缀，并以 [`github:`](/dev-tools/backends/github.html) 工具版本的方式选择 GitHub 发行版：去掉标签开头的 `v`，除非完整指定预发行版，否则会跳过。和工具版本一样，与你填写的版本完全匹配的发行版优先于更长的版本。如果 `v2` 是版本为 `2` 的唯一发行版，`version = "2"` 会一直使用它；如果有多个这样的发行版，如 `v2` 和 `2`，则选择列表中的最新项。发行版无需附带资产，因为 mise 会从标签对应的源代码中读取技能。技能只能指定 `ref` 或 `version` 之一。没有 GitHub 发行版的标签，以及使用 `cli-2.0.0` 等其他前缀的标签，需要使用 `ref`。

#### 为获取的技能打补丁 {#patching-skills}

`patches` 可保留对仓库技能的少量本地改动，无需 fork，例如通过更具体的 `description` 降低触发频率：

```toml
[skills.web-design-guidelines]
source = "github:vercel-labs/agent-skills"
ref = "main"
patches = ["patches/web-design-guidelines.patch"]
```

每个补丁都是统一差异格式，按所列顺序应用。补丁路径相对于技能目录，并位于 `git diff` 添加的 `a/` 和 `b/` 前缀下，因此 `a/SKILL.md` 指的是技能的 `SKILL.md`。补丁文件的路径与 `path:` 来源一样，都相对于[配置根目录](/configuration.html#config-root)。要在技能仓库的克隆中编写补丁，请从技能目录内部生成差异：

```sh
cd skills/web-design-guidelines
git diff --relative >~/src/my-project/patches/web-design-guidelines.patch
```

也可使用 `diff -ruN original/ changed/` 的输出修改和添加文件；不带 `-N` 时，`diff` 仅以 `Only in` 行列出新增文件，mise 会拒绝这样的补丁。普通 diff 无法区分删除文件和清空文件，因此要删除文件，请使用 `git diff`。补丁不能修改二进制文件。

`mise install` 将补丁应用到所获取技能的一个副本，`mise skills sync` 链接的就是这个副本。`mise.lock` 仍会固定原提交及所获取文件的摘要；补丁文件位于配置旁边，因此应像审查配置一样审查它们。更改补丁后，请重新运行 `mise install` 以应用补丁。

补丁无法应用时，命令会失败，并指出补丁、文件及差异块。此时 `mise skills upgrade` 会保留技能的当前提交，`mise lock --bump` 不会写入锁文件，因此可针对新的上游文件更新补丁后重试。

#### 本地技能 {#local-skills}

`path:` 来源会直接链接到目录所在位置，因此仓库中的技能可以链接到各个[技能目录](#choose-a-skill-directory)，无需先发布：

```toml
[settings]
experimental = true

[skills.release-notes]
source = "path:skills/release-notes"
```

该目录包含 `SKILL.md`。相对路径从声明技能的文件的[配置根目录](/configuration.html#config-root)开始：对于项目的 `mise.toml`，是配置文件所在目录；对于全局配置，是主目录。绝对路径和以 `~` 开头的路径也可用。本地技能不接受 `path`、`ref`、`version` 或 `patches`，`mise outdated` 和 `mise skills upgrade` 会跳过它。

请直接指定目录：如果来源经过由 `mise skills sync` 创建的链接，会被拒绝，因为随后的同步可能移动或清理该链接。和无法获取的技能一样，目录无法使用时 `mise install` 会失败，例如其中没有 `SKILL.md`。

本地技能无需获取或锁定：链接指向该目录，代理会立即看到编辑后的内容。添加或重命名条目后，请运行 `mise skills sync`。位于某个技能目录中的技能（例如 `path:.agents/skills/release-notes`）会留在原处，并链接到其他目录。

#### 锁定已声明技能 {#locking-declared-skills}

分支或标签的指向可能改变，因此 [`mise.lock`](/dev-tools/mise-lock.html) 会为每项已声明技能固定提交和所获取文件的摘要：

<!-- schema: skip -->

```toml
[[skills.web-design-guidelines]]
source = "github:vercel-labs/agent-skills"
path = "skills/web-design-guidelines"
ref = "main"
commit = "<the commit main named>"
checksum = "blake3:<digest of the files>"
```

```sh
mise lock            # lock tools and skills
mise lock --global   # the skills of your global config
mise lock --check    # fail if a declared skill is not locked as configured
mise lock --bump     # move every tool and skill to the newest its config allows
```

如果技能指定了 `version`，条目还会记录 `version` 及其选中的发行版 `tag`。

`mise install` 也会将技能加入现有锁文件，并为设置了 [`lockfile = true`](/dev-tools/mise-lock.html#enabling-lockfiles) 的项目创建锁文件。有条目时，mise 会获取对应提交，如果文件与摘要不符，安装就会失败。只要配置的 `source`、`path`、`ref` 和 `version` 不变，条目就继续有效；发生变更后会重新锁定技能。启用 [`locked`](/dev-tools/mise-lock.html#strict-lockfile-mode) 时，声明了技能却缺少条目会报错。[`locked_scopes`](/dev-tools/mise-lock.html#locking-selected-scopes) 按声明技能的配置确定适用范围，而设置 [`tool_config.locked`](/dev-tools/mise-lock.html#locking-one-configuration-root) 的目录需要为其每项技能准备一个条目。

使用同一技能提交的各个项目会链接到 mise 数据目录中的同一副本，因此 mise 会将其文件设为只读（Linux 和 macOS）。如果文件仍被改动，mise 会停止将该副本视为有效技能：`mise skills ls` 会报告缺失，下次 `mise install` 将重新获取该提交。它会将改动过的文件移到新副本旁的 `.<name>.edited-<n>`，并打印相应路径。若需修改技能并继续接收上游更新，请使用 [`patches`](#patching-skills)；若需保留自己的版本，可将其作为普通目录复制到项目中并移除相应的 `[skills]` 条目。

记录了技能的锁文件采用 `lockfile_version = 6`。旧版 mise 无法读取该格式，请先让共享锁文件的所有人更新 mise。早于格式 5 的文件需要先运行 `mise lock --upgrade` 才能记录技能。

没有锁文件时，mise 会记住分支、标签或版本首次解析到的提交，并在不联网的情况下继续使用它，直到升级该技能或更改其 `ref`、`version` 或 `path`。另一台机器会独立解析分支。

#### 升级已声明技能 {#upgrading-declared-skills}

```sh
mise upgrade                       # tools and skills
mise skills upgrade                # every declared skill
mise skills upgrade --dry-run      # name the commits it would move between
mise skills upgrade web-design-guidelines
mise outdated                      # tools and skills that would move
```

不带工具参数的 [`mise outdated`](/cli/outdated.html) 会用 `skill:<name>` 列出每项可升级的技能，有 `version` 时显示发行版标签，否则显示短提交 ID。项目和全局配置都声明了可升级的同名技能时，`--json` 会用 `skill:<name>:global` 作为全局技能的键。

升级会重新解析每项技能的 `ref` 或 `version`，获取对应提交，再记录到 `mise.lock` 中。完整提交 SHA 的 `ref` 永远不会变动；指定了工具或使用了 `--interactive` 或 `--vulnerable` 的 `mise upgrade` 不处理技能。启用 [`skills.auto_sync`](#keep-project-links-up-to-date) 时会更新链接；否则请运行 `mise skills sync`，对于全局配置中的技能请加上 `--global`。若某项技能无法升级，命令会在其他技能更新后报告失败。[`locked`](/dev-tools/mise-lock.html#strict-lockfile-mode) 设置会保留技能当前的版本；[`tool_config.locked`](/dev-tools/mise-lock.html#locking-one-configuration-root) 会阻止安装时变更版本，但在有锁文件可记录变更时仍允许通过升级移动版本。

[`minimum_release_age`](/security.html#minimum-release-age)默认为 24 小时，会按发布日期暂缓采用 `version` 的新发行版，也会暂缓采用分支或默认分支上的新提交。完整指定的发行版不受发布时间限制；当前版本太新时，升级也不会换回更旧的发行版。对于分支，mise 会根据提交日期选择符合时间要求的最新提交，不会回退到现有提交之前的版本。最多读取 1000 个历史提交，已有提交不在其中时就不再阻止升级。若 `ref` 指定了标签或提交 SHA，会直接使用原值。传入 `--minimum-release-age 0s` 可立即采用最新版，也可将 `github:owner/repo` 加入 [`minimum_release_age_excludes`](/configuration/settings.html#minimum_release_age_excludes)。

技能包含编码代理会遵循的指令，通常还有脚本，因此请阅读你声明的内容。mise 只下载并链接文件，不会运行技能中的任何内容。符号链接和子模块会被排除，下载的文件不会标为可执行；技能目录最多可以包含 1024 个条目，任一目录中的条目数须少于 1000。读取私有仓库时会使用你的 [GitHub 令牌](/dev-tools/github-tokens.html)。[安全模式](/security.html#safe-mode)忽略项目的 `[skills]`，而[偏执模式](/paranoid.html#config)的 `config` 类别要求 `ref` 为完整的提交 SHA。

## When mise runs a publisher's command {#resource-selection-and-command-execution}

If a completion or skill is available only as a command, mise runs the installed
executable with its bin directory on `PATH` and the manifest's environment
variables, in a temporary directory with no stdin. Each run has a five-second
limit and a 4 MiB output limit, and mise cleans up child processes when it ends.
Empty output, a failure, or a timeout is not cached, and mise tries the next
source. The run is not sandboxed: the
[verification checks](/dev-tools/backends/packslip.html#what-is-verified)
establish whose executable it is.

When a release offers several sources for one resource, mise prefers one
declared for the exact artifact it installed over one declared for a platform.
Among equally specific sources, it prefers a file inside the artifact, then a
separate signed asset, then a file from the source repository. The
[packslip resources guide](https://packslip.dev/docs/resources/) describes the
full selection rules for publishers.

## Troubleshooting

| Symptom                                        | Next step                                                                                                                                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 工具通过其他后端安装                           | 使用 `mise ls` 检查，然后通过声明了该资源的发行版，使用显式 `packslip:` 标识重新安装。                                                                                                 |
| 未声明补全                                     | 确认发行版支持当前 Shell 和可执行文件。若不支持，发布者需要添加补全或 CLI 规范。                                                                                                         |
| `--install` 拒绝工具标识                       | 请传入可执行文件名称（例如 `hk`），而不是 `packslip:github.com/jdx/hk`。                                                                                                                |
| 补全文件已存在                                 | 使用 `--force` 替换前，先检查现有文件。                                                                                                                                                 |
| 脚本有输出，但按 Tab 无法补全                  | 确认 mise 已激活，且此项目启用了该工具。手动设置时，请按 `--install` 打印的说明操作。usage 派生的补全由 mise 自行处理。                                                               |
| 补全生成失败                                   | 检查发布者的命令能否在时限和大小限制内生成非空输出。若生成器有问题，请报告给发布者。                                                                                                     |
| 找不到手册页 | 检查工具是否已激活（`mise ls --current`），以及其发行版是否声明了手册页。如果安装中没有 `.mise-packslip/man` 目录，请重新安装工具。 |
| 未列出任何技能                                 | 检查 `mise skills ls`、当前启用版本，以及其清单是否声明技能。检查 `skills.fetch`；仅由 exec 提供的技能还要求安装时启用 `packslip.exec`。                                              |
| 技能链接被跳过                                 | 检查冲突路径；mise 不会改动用户拥有的文件和目录。                                                                                                                                       |
| 链接仍指向旧版本                               | 运行 `mise skills sync`，或为后续安装启用 `skills.auto_sync`。                                                                                                                          |

所有标志的说明请参阅 [`mise completion`](/cli/completion.html)、
[`mise skills ls`](/cli/skills/ls.html) 和 [`mise skills sync`](/cli/skills/sync.html)。发布者可参考
[packslip 资源指南](https://packslip.dev/docs/resources/)了解如何声明这些资源。
