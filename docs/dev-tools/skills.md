---
description: 管理来自工具、Git 仓库、npm 包和本地目录的代理技能，并将其链接到编程代理的技能目录。
socialDescription: 管理并链接来自工具、Git 仓库、npm 包和本地目录的版本匹配的代理技能。
---

# 代理技能 {#agent-skills}

技能是一个包含 `SKILL.md` 及其辅助文件的目录。安装工具时，mise 会获取 [packslip 发行版](/dev-tools/packslip-resources.html)声明的技能。还可以在 `[skills]` 下声明来自 Git 仓库、npm 依赖和本地目录的技能。

查看项目中启用的技能：

```sh
mise skills ls
mise skills ls --json
```

列表中还包含 `mise`，即 [mise 自带的技能](/agents.html#mise-skill)。它内嵌在二进制文件中，不属于任何工具。mise 发行版[也声明了这个技能](/agents/skill.html#mise-skill-packslip)，因此将 mise 作为工具安装时，列表中会改为显示发行版提供的副本。

将启用的技能链接到代理读取技能的位置：

```sh
mise skills sync --dir .agents/skills
```

这些链接指向当前启用的工具版本的安装目录（或 mise 的技能存储），是符号链接，不能作为可移植的副本使用。因此请勿提交它们，应让每位开发者在自己的机器上执行同步。mise 会在同一目录的 `.mise-skills.json` 中记录自己管理的链接。只要链接仍指向 mise 指定的位置，记录就会保留。同步不会改动其他链接或文件。如果同步报告某个指向 mise 安装目录的链接没有记录，请移除该链接并重新同步。

在 Git 仓库中，同步会在 `.git/info/exclude` 中维护一个标记为 `mise skills` 的区块，列出这些链接和 `.mise-skills.json`。该文件属于当前克隆，因此仓库内容不会更改，`git status` 也不会把链接列为可提交文件。仓库外以及链接的 `git worktree` 中不会执行此步骤，后者与其他 worktree 共享该文件。同步只写入 `.git` 目录或 `.git/modules` 下的子模块目录。如果 `.git` 是符号链接或指向另一个目录，或者 `info/exclude` 是链接，都会跳过。

该目录也可以包含手动编写的技能：mise 不会改动用户创建的目录或无关链接；遇到名称冲突时会报告并
跳过，Git 仍会跟踪它们。工具版本更改后再次运行 sync，即可更新链接。

## 选择技能目录 {#choose-a-skill-directory}

未传入 `--dir` 时，同步会使用最近的 mise 项目根目录下由 [`skills.dir`](/configuration/settings.html#skills.dir) 设置指定的目录。传入 `--dir` 可在本次运行中覆盖该设置。

如果未设置，mise 会先使用已有的 `.agents/skills`，其次使用已有的 `.claude/skills`。若两者都不存在，就会创建大多数代理读取的 `.agents/skills`，并将 `.claude/skills` 设为指向它的符号链接，供 Claude Code 使用。如偏好其中一个位置，可自行将另一目录链接到它，mise 会使用最先找到的目录。设置 `skills.dir` 可固定目录。

改用 `mise skills sync --global` 时，则会使用主目录下的同一设置。绝对路径会按原样使用。

未配置目录时，如果 `~/.agents/skills` 已存在（例如 `mise bootstrap` 已复制你的点文件），全局同步还会创建 `~/.claude/skills` 符号链接。如果 `~/.claude/skills` 已有文件、目录或符号链接，则会保持原样。要单独保存全局技能，请在第一次全局同步前设置 `skills.global_dirs = [".agents/skills"]`。更改此设置会保留已有链接。以后写入 `~/.claude/skills` 的项目会沿该链接，与读取 `~/.agents/skills` 的代理共享技能。全局同步可以用同名全局技能替换项目链接，`mise skills sync --global --prune` 也可能移除全局配置中没有的项目链接。如果用实际目录替换符号链接，请先再运行一次默认全局同步，再停用此行为，以便 Git 能发现你的文件。用 `git -C ~/.claude check-ignore -v skills` 检查是否有残留规则。

### 链接到多个目录 {#link-into-several-directories}

各代理读取的目录可能不同。请在取代 `skills.dir` 的 [`skills.dirs`](/configuration/settings.html#skills.dirs) 中列出各个目录：

```toml
[settings.skills]
# under the project root
dirs = [".agents/skills", ".claude/skills", ".github/skills", ".windsurf/skills"]
# under the home directory, for `mise skills sync --global` and `mise use -g`
global_dirs = [".agents/skills", ".claude/skills", ".copilot/skills", ".codeium/windsurf/skills"]
```

除非已声明的技能[自行指定目录](#link-a-skill-into-only-some-directories)，否则每个目录都会获得相同的链接，`--prune` 和 Git 排除块也会在每个目录中生效。未设置 [`skills.global_dirs`](/configuration/settings.html#skills.global_dirs) 时，主目录与项目使用相同的列表。将目录从列表中移除后，mise 就不会再访问它，因此请自行删除其中的链接，或在移除技能后运行 `mise skills sync --dir <dir> --prune`。

### 仅将技能链接到部分目录 {#link-a-skill-into-only-some-directories}

[通过 `[skills]` 声明](#declared-skills)的技能可以用 `dirs` 指定所属目录。下面会将 `review` 链接到两个目录，而只将 `triage` 链接到 `.claude/skills`：

```toml
[settings]
experimental = true

[settings.skills]
dirs = [".agents/skills", ".claude/skills"]

[skills.review]
source = "github:example/team-skills"

[skills.triage]
source = "github:example/team-skills"
dirs = [".claude/skills"]
```

每个条目都必须指定同步操作已使用的目录之一，即 `skills.dirs` 中的目录，或对全局配置声明的技能使用 `skills.global_dirs` 中的目录。如果指定了列表之外的目录，mise 会发出警告，不会将技能链接到那里。如果为已链接的技能添加 `dirs`，`mise skills sync --prune` 会移除 mise 在其他目录中创建的链接。`mise skills sync --dir` 会忽略 `dirs`，将所有技能链接到你指定的目录。

工具附带的技能没有 `dirs`，会链接到每个目录。如果它与已声明的技能同名，即使在 `dirs` 排除的目录中也不会取代该技能。

## 保持项目链接最新 {#keep-project-links-up-to-date}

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

### 在 monorepo 中 {#auto-sync-monorepo}

[`mise install --monorepo`](/tasks/monorepo.html#tools) 会同步 monorepo 根目录和 `[monorepo].config_roots` 中的所有项目，无论是否需要安装工具。各项目获得的链接与在相应目录中运行 `mise skills sync` 的结果相同：

- 每个项目的目录会获得本项目配置和上级配置中的技能，因此根目录声明的技能会链接到每个项目。根目录自身则只获得根目录的技能。
- 每个项目各自的设置都会生效，包括 `skills`、`lockfile`、`locked`、启用的工具和后端，以及 `[tool_alias]`。某个项目可以另选 `dir`，或通过 `auto_sync = false` 退出自动同步。
- 共享目录的项目（例如使用绝对路径的 `skills.dir` 或主目录下的目录）会将所有项目的技能都链接到该目录。只有当 mise 能读取所有项目且每个项目都开启了 `prune` 和 `auto_sync` 时，才会清理该目录，并且只移除所有项目都不需要的链接。如果两个项目有不同的同名技能，则链接第一个，并对另一个发出警告。首个项目在 `[skills]` 中声明的技能即使缺失也会保留其名称。退出同步的项目不占用名称，其他项目的技能可以替换它在该目录中的链接。
- 只在一个项目中同步时，mise 只能识别该项目的技能。如果启用了清理，就会从共享目录中移除其他项目的链接，下次运行 `mise install --monorepo` 时会恢复这些链接。

## 排除单个工具的技能 {#leave-out-a-tools-skills}

安装工具和将其技能提供给代理是两项独立的选择。可以在工具上设置 `skills = false`，保留工具但不使用它的技能：

```toml
[tools]
"packslip:github.com/jdx/hk" = { version = "latest", skills = false }
```

这样，`mise skills sync` 就不会链接该工具的任何技能，`mise skills ls` 也不会列出这些技能或报告它们缺失。与其他工具选项一样，可在 `platforms.<os>-<arch>` 下为单个平台设置此选项。选项仅属于设置它的配置条目。如果项目再次列出该工具却没有指定此选项，项目目录仍会获得该工具的技能。通过 `MISE_<TOOL>_VERSION` 变量选择其他版本会保留条目的选项，因此仍不会同步该工具的技能。

同步已创建的链接会保留到使用 `--prune`（或 [`skills.prune`](/configuration/settings.html#skills.prune)）同步时才移除。mise 在安装时仍会获取技能，因此将选项改回 `true` 后只需同步，无须重新安装。要停止获取所有工具的技能，请关闭 [`skills.fetch`](/configuration/settings.html#skills.fetch)。

## 技能设置 {#choose-whether-to-fetch-or-generate-skills}

| 设置 | 默认值 | 作用 |
| ----------------------------------------------------------------------- | ------- | ------------------------------------------------------------------ |
| [`skills.fetch`](/configuration/settings.html#skills.fetch) | `true` | 获取工具和 `[skills]` 所声明的技能。 |
| [`skills.dir`](/configuration/settings.html#skills.dir)             | 未设置  | 选择同步时链接到的目录。                                            |
| [`skills.dirs`](/configuration/settings.html#skills.dirs) | 未设置 | 链接到多个目录。 |
| [`skills.global_dirs`](/configuration/settings.html#skills.global_dirs) | 未设置 | 为主目录选择另一组目录。 |
| [`skills.auto_sync`](/configuration/settings.html#skills.auto_sync) | `false` | 在 mise 项目中执行 install、use 和 upgrade 后同步。 |
| [`skills.prune`](/configuration/settings.html#skills.prune) | `false` | 同步时移除 mise 管理的失效链接。 |
| [`packslip.exec`](/configuration/settings.html#packslip.exec) | `false` | 安装期间运行新安装的工具来生成资源。 |

工具技能可以来自制品、独立签名制品，或发行版本对应提交中的源仓库。获取技能不会运行工具。独立制品必须与签名摘要匹配；如果 packslip 列出仓库技能的文件，各文件也必须匹配。任何不匹配都会导致验证失败，packslip 未列出的文件则会跳过。源仓库中的技能目录最多可含 1024 项，文件和子目录合计，也包括 mise 会跳过的符号链接和子模块；超过此限制的目录不会获取。如果技能只通过 `exec` 命令提供，且开启了 `packslip.exec`，则会在安装时生成。该命令受[发布者命令限制](/dev-tools/packslip-resources.html#resource-selection-and-command-execution)约束，会运行新安装的可执行文件，且必须输出 `SKILL.md` 的内容。

关闭 `skills.fetch` 后，mise 将不再获取技能。它不会删除已获取的技能或已有链接。请在同步时传入 `--prune`，移除指向不再启用的技能的链接。

## 已声明的技能未安装时 {#when-a-declared-skill-is-not-installed}

`mise skills ls` 和 `mise skills sync` 会列出发行版已声明但安装中缺失的技能及原因：`skills.fetch` 已关闭；技能由 `exec` 命令生成而 `packslip.exec` 已关闭；或安装时下载失败。

如果技能主机无法访问，或反复返回 503 等临时错误，导致技能无法下载，`mise install` 会保留工具、发出警告并成功退出。依赖它的工具也会安装。下一次运行 `mise install` 时会补下载技能，而无需重装工具。如果技能不存在，或内容与发行版的摘要不匹配，安装仍会失败。

如果工具来自共享安装目录，下一次 `mise install` 可能会安装自己的副本。要补齐共享安装，由所有者运行 `mise install`。

## 来自仓库或目录的技能 {#declared-skills}

`[skills]` 可声明未随工具提供的技能，即 GitHub 仓库、[其他 Git 仓库](#git-skills)、[项目依赖的 npm 包](#node-modules-skills)或[本机](#local-skills)中包含 `SKILL.md` 的目录。这是实验性功能，请先开启 [`experimental`](/configuration/settings.html#experimental)。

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

### GitHub Enterprise {#enterprise-skills}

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

也可以向 `mise skills add` 传入 URL 或相同的 `github:host/owner/repo`：

```sh
mise skills add https://github.mycompany.com/my-org/my-repo/tree/main/skills/review
```

mise 使用[为该主机解析出的令牌](/dev-tools/github-tokens.html#github-enterprise)，通过 `https://<host>/api/v3` 读取仓库（对于 `*.ghe.com` 主机，使用 `https://api.<host>`）。`ref`、`version`、`exclude`、`patches` 和 `mise.lock` 的用法与 github.com 相同。其他使用该配置的人也需要列出该主机。

### 其他 Git 仓库 {#git-skills}

`git::<url>` 可从 Git 能克隆的任何仓库获取技能，例如 GitLab、Gitea 或自有服务器上的仓库，或只能通过 SSH 访问的 GitHub 仓库：

```toml
[skills.review]
source = "git::ssh://git@git.example.com/my-org/my-repo.git"
path = "skills/review"
ref = "v1.2.0"
```

URL 可以是 `ssh://`、`git@host:path`、`https://`、`http://` 或 `file://`。与 GitHub 一样，技能目录和引用分别填写在 `path` 和 `ref` 中。`mise skills add` 也接受像插件来源那样直接在源地址中指定这两项：

```sh
mise skills add "git::ssh://git@git.example.com/my-org/my-repo.git//skills/review?ref=v1.2.0"
```

获取操作由 Git 执行，因此认证方式与平时一样，使用你的 SSH 代理和配置，或凭据辅助程序。mise 不会提示输入密码，URL 中也不能包含密码。`patches`、`mise.lock` 和 `mise skills upgrade` 的用法与 GitHub 相同。`version` 用于跟踪 GitHub 发行版，在这里不适用，请改用 `ref` 固定标签。使用 Git LFS 存储的文件只会获取其指针文件。

### 通过 URL 添加技能 {#adding-skills}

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

#### 命名、引用和目标路径 {#naming-refs-and-target-paths}

- mise 会先获取每个技能再写入配置，因此如果路径下没有 `SKILL.md`，配置会保持不变。`mise.lock` 会像 `mise install` 一样记录该技能。
- 条目名默认为目录名（根目录中的技能则使用仓库名）。对于单个技能，可以通过 `--name` 覆盖。若 `path` 为 `skills/<name>`，则会省略该字段，已有的同名条目会被替换。
- `--ref` 设置 `ref`。由于 URL 没有标明包含 `/` 的分支名在哪里结束，mise 会先尝试最短的分支名。传入 `--ref` 可直接指定分支名（指向此类分支的根目录时必须指定）。
- 使用 `--path` 指向其他目录，效果与用 `--cd` 切换到该目录相同。会应用该项目的设置，并在相应目录中锁定和链接技能。尚不存在的目录会继承父目录的设置。

#### 添加仓库中的所有技能 {#adding-every-skill-in-a-repository}

`--all` 会添加仓库某个目录中的所有技能，未指定目录时默认为 `skills`：

```sh
mise skills add --all github:anthropics/skills
mise skills add --all github:org/repo plugins/foo/skills
mise skills add --all https://github.com/org/repo/tree/main/skills
```

它会为每个含 `SKILL.md` 的直接子目录写入一个条目，所有技能均从同一提交获取。名称已声明的技能会保持原样，包括其 `ref` 和 `patches`。因此再次运行命令时，只会添加仓库中新增的技能。

如果未指定目录且 `skills` 中没有技能，mise 会搜索整个仓库，无须你自行查找技能的位置。`--dry-run` 会显示找到的内容，不添加任何技能：

```sh
mise skills add --all --dry-run github:arktypeio/arktype
```

```text
Would add skill arktype to ~/src/app/mise.toml: source = "github:arktypeio/arktype", path = "ark/type/skills/arktype"
```

全仓库搜索的限制：

- 会跳过名称以 `.` 开头的目录（例如 `.agents/skills`，其中通常存放用于处理仓库本身的技能）以及嵌套在其他技能内的所有 `SKILL.md`。要添加此类目录中的技能，请显式指定该目录。
- 如果两个技能的目录名相同，mise 不会添加任何技能，并会列出两条路径。
- 搜索只向 GitHub 的 Git Trees API 发送一次请求。如果仓库太大，GitHub 无法在一次响应中列出所有内容，mise 会报错并停止。

### 移除技能 {#removing-skills}

`mise skills remove`（别名 `rm`）会从首个声明该技能的配置中，或从 `--global`、`--path`、`--env` 指定的文件中删除 `[skills.<name>]` 条目，文件其余内容保持不变：

```sh
mise skills remove pdf
mise skills remove --global review
```

链接和锁文件条目的清理方式：

- 链接会在下次运行 `mise skills sync --prune` 时移除。如果 `skills.auto_sync` 和 `skills.prune` 均已开启，则会立即移除。
- 在[安全模式](/security.html#safe-mode)（`MISE_SAFE=1`）下，链接始终保持原样，因为此模式下同步时无法看到项目技能。
- 在安全模式之外，请使用与被移除技能所在文件相同的 `MISE_ENV` 执行清理，否则仅在其他环境中声明的技能链接也会被清理。若移除的是全局技能，请先运行 `mise skills sync --prune --global`，再在 `--path` 指定的配置所属的项目中运行 `mise skills sync --prune`。
- 使用 `--global` 清理时，还会移除所有与全局配置共享技能目录的项目的链接。请在每个此类项目中运行 `mise skills sync` 恢复链接。
- 除非关闭了 `lockfile_auto_prune`，否则技能在 `mise.lock` 中的条目会在下次运行 `mise lock` 时删除。
- 工具附带的技能不在 `[skills]` 中，移除工具时会一并移除。

### 目录中的所有技能 {#skill-groups}

以 `/*` 结尾的 `path` 声明目录中的所有技能，让一个条目就能跟踪仓库中的内容：

```toml
[skills.anthropics]
source = "github:anthropics/skills"
path = "skills/*"
ref = "main"
```

目录下每个包含 `SKILL.md` 的直接子目录都会以自身的目录名创建链接。键（此处为 `anthropics`）只是条目的标签。`path = "*"` 会获取仓库根目录下的技能。

整个条目对应同一个提交，它包含哪些技能也由该提交决定，因此只有更新条目时才会获得仓库新增的技能。`mise skills upgrade` 会列出要添加和移除的技能，`--dry-run` 可预览这些信息而不更改任何内容。`mise.lock` 会以标签为键记录该条目及其技能名称，并以各技能自身的名称分别记录每个技能。在 `mise skills upgrade` 中指定其中一个技能会更新整个条目。

- 单独声明的技能优先于目录中的同名技能，可以用此方式单独固定某个技能或为它打补丁。目录条目不接受 `patches`，但其 [`frontmatter`](#skill-frontmatter) 更改会应用于其中的每个技能。
- 同一配置文件中的两个目录条目不能包含同名技能，除非其中一个条目来自 [npm 包](#node-modules-skills)。这种情况下，`mise skills sync` 会链接先写入配置的条目中的技能并发出警告，避免更新软件包导致 `mise install` 失败。跨文件时以优先级较高的文件为准，不发出警告。
- `ref`、`version` 和 `exclude` 的用法与单个技能相同。
- [monorepo](/tasks/monorepo.html) 中的各项目共享锁文件。如果多个项目使用同一目录和相同的 `ref` 或 `version`，它们就会锁定到同一个提交。在其中一个项目中执行 `mise skills upgrade` 会更新所有项目使用的提交。此类升级需要 `[monorepo].config_roots`，以便先检查其他项目。如果单独声明的技能与目录中的某个技能具有相同的名称、`source`、路径以及 `ref` 或 `version`，就会共用锁定条目。升级目录条目即可同时更新两者。

若要为每个技能分别写入条目，请使用 [`mise skills add --all`](#adding-skills)。

### 跟踪发行版 {#skill-releases}

指向标签的 `ref` 会一直跟随该标签。要更新到较新的发行版，可以改用 `version`：

```toml
[skills.hk-configure]
source = "github:jdx/hk"
version = "2"
```

`version` 可设为 `latest`、具体版本或版本前缀，并以 [`github:`](/dev-tools/backends/github.html) 工具版本的方式选择 GitHub 发行版：去掉标签开头的 `v`，除非完整指定预发行版，否则会跳过。和工具版本一样，与你填写的版本完全匹配的发行版优先于更长的版本。如果 `v2` 是版本为 `2` 的唯一发行版，`version = "2"` 会一直使用它；如果有多个这样的发行版，如 `v2` 和 `2`，则选择列表中的最新项。发行版无需附带资产，因为 mise 会从标签对应的源代码中读取技能。技能只能指定 `ref` 或 `version` 之一。没有 GitHub 发行版的标签，以及使用 `cli-2.0.0` 等其他前缀的标签，需要使用 `ref`。

`mise upgrade` 和 `mise skills upgrade` 会在技能的 `version` 范围内升级。若要像对工具使用 `--bump` 那样切换到更新的版本系列，请加上 `--bump`。例如配置为 `version = "2.12"` 且 `v2.17.0` 已发布时，`mise upgrade --bump`（或 `mise skills upgrade --bump [NAME]`）会写入 `version = "2.17"`，保留你指定的版本精度，并获取该发行版。`mise outdated --bump` 会以 `skill:<name>` 的形式列出此类技能，在 `bump` 列中显示新的 `version`。通过 `ref` 声明的技能和目录条目中的成员技能都没有可单独提高的 `version`。

### 排除文件 {#excluding-skill-files}

`exclude` 可以从 mise 链接的仓库技能中排除部分文件，例如不希望代理执行的脚本或不需要的大型参考文件：

```toml
[skills.pdf]
source = "github:anthropics/skills"
ref = "main"
exclude = ["scripts/**"]
```

每个条目都是一个 glob 模式，用于匹配相对于技能目录的路径，路径各部分以 `/` 分隔。`*` 仅匹配单个名称内的字符，`**` 则可跨目录匹配。因此 `*.md` 匹配技能顶层的 Markdown 文件，`**/*.md` 则匹配所有 Markdown 文件。匹配到目录时，会排除目录中的全部内容。匹配 `SKILL.md` 会报错，因此要排除其他 Markdown 文件，请使用 `refs/**/*.md` 之类的模式。对于目录条目（`path = "skills/*"`），模式会分别应用于其中的每个技能。对于单个技能，如果模式未匹配到任何内容，mise 会发出警告。

`exclude` 只限制链接的技能中包含哪些文件，不会修改技能的指令。`SKILL.md` 仍可能要求代理执行已被排除的脚本。它也不提供沙箱隔离。完整技能保留在 mise 的数据目录中，由 `mise.lock` 固定。`mise skills sync` 链接的是不含已排除文件的副本。`mise skills ls --json` 会在 `excluded` 下列出被排除的内容。更改 `exclude` 后，请先运行 `mise install`，再运行 `mise skills sync`。

`exclude` 在 [`patches`](#patching-skills) 之前生效，因此补丁不能更改已排除的文件。

### 为获取的技能打补丁 {#patching-skills}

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

### 修改 frontmatter {#skill-frontmatter}

技能的 YAML frontmatter 决定了代理何时以及如何使用它，因此你往往只需修改这部分内容。通过 `frontmatter` 设置键，通过 `frontmatter_remove` 移除键，无须持续维护补丁：

```toml
[skills.pdf]
source = "github:anthropics/skills"
frontmatter_remove = ["license"]

[skills.pdf.frontmatter]
disable-model-invocation = true
description = "Fill and merge PDF forms. Use only when asked about PDFs."
metadata = { owner = "me" }
```

表会合并到上游的同名表中，因此 `metadata.owner` 会与上游其他 `metadata` 键并存。其他类型的值会替换上游的值，未指定的键保持上游原样。`SKILL.md` 正文始终保持不变，要修改正文请使用 [`patches`](#patching-skills)。如果条目同时包含两者，则先应用补丁。

各代理支持的键不同，因此 mise 不检查这些键。所有技能目录都链接到同一个副本，所有代理读取的 frontmatter 也相同。对于只有某个代理识别的键，例如 Claude Code 的 `disable-model-invocation`，其他代理应自行忽略。

在[目录条目](#skill-groups)中，更改会应用于其中的每个技能。单独声明的技能则采用自身条目中的更改：

```toml
[skills.anthropics]
source = "github:anthropics/skills"
path = "skills/*"
frontmatter = { disable-model-invocation = true }
```

与补丁一样，`mise install` 修改的是所获取技能的副本，`mise.lock` 固定的是获取到的文件。如果 `SKILL.md` 没有 frontmatter，或其 frontmatter 不是有效的 YAML（例如包含 `:` 的值未加引号），命令就会失败。对此类技能，请改用补丁。

[npm 软件包](#node-modules-changes)中的技能也支持调整前置元数据，由 `mise skills sync` 应用。

你设置或移除的键在上游重写后仍会保持你的设置，因此你使用的值可能不再符合技能的实际内容。当 `mise skills upgrade`、`mise upgrade` 或 `mise lock` 更新此类技能时，mise 会比较上游新旧提交中的 `SKILL.md`，对这些键中每个发生变化的键发出警告：

```text
mise WARN  skill pdf: upstream changed `description`, which `frontmatter` in ~/project/mise.toml overrides (1a2b3c4d5e6f -> 6f5e4d3c2b1a)
  was: "Fill PDF forms."
  now: "Fill, merge and sign PDF forms."
```

对于参与合并的表，只比较你设置的键。警告不会阻止升级，之后运行时也不会重复显示。`--dry-run` 和 `mise outdated` 不会获取任何内容，因此也不会显示该警告。

### 本地技能 {#local-skills}

`path:` 来源会直接链接到目录所在位置，因此仓库中的技能可以链接到各个[技能目录](#choose-a-skill-directory)，无需先发布：

```toml
[settings]
experimental = true

[skills.release-notes]
source = "path:skills/release-notes"
```

目录中包含 `SKILL.md`。相对路径以声明它的文件所属的[配置根目录](/configuration.html#config-root)为起点。对于项目的 `mise.toml`，即该文件所在的目录，对于全局配置，则是你的主目录。也可以使用绝对路径或以 `~` 开头的路径。本地技能不接受 `path`、`ref`、`version`、`exclude`、`patches` 或 `frontmatter`，`mise outdated` 和 `mise skills upgrade` 也不会处理它。

请直接指定目录：如果来源经过由 `mise skills sync` 创建的链接，会被拒绝，因为随后的同步可能移动或清理该链接。和无法获取的技能一样，目录无法使用时 `mise install` 会失败，例如其中没有 `SKILL.md`。

`mise install` 在安装工具并运行它们的钩子后才检查该目录，因此能写入自身技能的工具可以在 `postinstall` 中完成这项工作：

```toml
[settings]
experimental = true
skills.auto_sync = true

[tools."github:example/mytool"]
version = "latest"
postinstall = "mkdir -p ~/.local/share/mytool/skill && mytool skill > ~/.local/share/mytool/skill/SKILL.md"

[skills.mytool]
source = "path:~/.local/share/mytool/skill"
```

本地技能无需获取或锁定：链接指向该目录，代理会立即看到编辑后的内容。添加或重命名条目后，请运行 `mise skills sync`。位于某个技能目录中的技能（例如 `path:.agents/skills/release-notes`）会留在原处，并链接到其他目录。

### 来自 npm 依赖的技能 {#node-modules-skills}

有些 npm 包随代码一起发布技能。`node_modules:` 来源会将技能从项目已安装的包中链接出来，确保技能始终与你使用的包版本匹配：

```toml
[settings]
experimental = true

# node_modules/@acme/foo/skills/foo
[skills.foo]
source = "node_modules:@acme/foo"

# every skill in node_modules/@acme/toolkit/skills
[skills.toolkit]
source = "node_modules:@acme/toolkit"
path = "skills/*"
```

`path` 是技能在包中的目录，含义与仓库中的相同。省略时默认为 `skills/<name>`，`.` 表示包的根目录，目录后加 `/*` 则表示[其中的所有技能](#skill-groups)。mise 只检查你指定的包，不会在 `node_modules` 中搜索其他包。

mise 解析和跟踪 `node_modules:` 技能的方式：

- mise 先在[配置根目录](/configuration.html#config-root)的 `node_modules` 中查找包，再逐级向上查找，直到 Git 仓库根目录，因此工作区包能够找到提升到工作区根目录的依赖。只要工作区包在 `node_modules` 中有链接，就能使用。Yarn Plug'n'Play 没有 `node_modules`，因此找不到它的包。
- 由你的包管理器安装包并固定版本。mise 不获取任何内容，不写入 `mise.lock`，也不会在执行 `mise outdated` 和 `mise skills upgrade` 时处理它。
- `node_modules:` 条目不支持 `ref`、`version`、`exclude` 和 `patches`，但支持 [`frontmatter`](#node-modules-changes)。

可以在安装依赖之前运行 `mise install`，它会跳过该技能并继续。依赖安装到位后，再链接技能：

```sh
mise install
npm install
mise skills sync
```

`mise skills sync` 会列出所有尚未安装对应包的技能。要让 npm 在每次安装后执行同步，请在 `package.json` 中添加脚本（这样每位安装依赖的人都需要在 `PATH` 上有 mise）：

```json
{
  "scripts": {
    "prepare": "mise skills sync"
  }
}
```

链接经过 `node_modules`，因此会自动跟随包升级。如果包添加、重命名或移除了技能，请再次运行 `mise skills sync`。当包尚未安装或无法读取时，即使使用 `--prune`，同步也会保留其已有链接，其他工具的技能不能占用它们的名称。这种保护只适用于条目仍要链接到的目录。`--prune` 会移除 `dirs` 不再指定的目录中的链接。

#### 更改前置元数据 {#node-modules-changes}

[`frontmatter` 和 `frontmatter_remove`](#skill-frontmatter)支持 `node_modules:` 条目，例如可以缩小代理使用该技能的范围：

```toml
[skills.foo]
source = "node_modules:@acme/foo"
frontmatter.description = "Use when running foo or changing its config."
```

mise 会保留 `node_modules`。`mise install` 和 `mise skills sync` 会将技能复制到 mise 的数据目录中，在副本上更改内容，然后在同步时链接该副本。不带这些键的条目会保留直接链接。

- `mise skills ls` 不会创建副本。如果尚未通过同步创建副本，它会发出警告。
- 副本不会随软件包自动更新。升级软件包后请运行 `mise skills sync`，也可在上文的 `prepare` 脚本中运行，以链接新版本的副本。
- 副本只包含技能目录，不包含其中的 `node_modules`。如果技能中的脚本通过相对路径读取软件包的其他文件，就会找不到这些文件。技能中的符号链接会被替换为指向的文件或目录；如果目标既不在软件包内，也不在项目仓库内，就会跳过并发出警告。如果技能目录本身不在这两处，mise 会报告该技能并跳过链接。
- 软件包新版本更改了被覆盖的键时，mise 不会提醒你，而 mise 自行升级其他技能时会进行提醒。
- 技能的前置元数据缺失或不是有效的 YAML 时，会报告该技能且不创建链接。`mise install` 仍会成功。如果之前同步时已创建链接，代理会继续使用旧链接。`mise skills sync` 会发出警告，`mise skills sync --prune` 则会移除旧链接。

### 锁定已声明的技能 {#locking-declared-skills}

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

`mise install` 也会将技能加入现有锁文件，并为设置了 [`lockfile = true`](/dev-tools/mise-lock.html#enabling-lockfiles) 的项目创建锁文件。有条目时，mise 会获取对应提交，如果文件与摘要不符，安装就会失败。只要配置的 `source`、`path`、`ref` 和 `version` 不变，条目就继续有效；发生变更后会重新锁定技能。启用 [`locked`](/dev-tools/lock-ci.html#strict-lockfile-mode) 时，声明了技能却缺少条目会报错。[`locked_scopes`](/dev-tools/lock-ci.html#locking-selected-scopes) 按声明技能的配置确定适用范围，而设置 [`tool_config.locked`](/dev-tools/lock-ci.html#locking-one-configuration-root) 的目录需要为其每项技能准备一个条目。

使用同一技能提交的各个项目会链接到 mise 数据目录中的同一副本，因此 mise 会将其文件设为只读（Linux 和 macOS）。如果文件仍被改动，mise 会停止将该副本视为有效技能：`mise skills ls` 会报告缺失，下次 `mise install` 将重新获取该提交。它会将改动过的文件移到新副本旁的 `.<name>.edited-<n>`，并打印相应路径。若需修改技能并继续接收上游更新，请使用 [`patches`](#patching-skills)；若需保留自己的版本，可将其作为普通目录复制到项目中并移除相应的 `[skills]` 条目。

记录了技能的锁文件采用 `lockfile_version = 6`。旧版 mise 无法读取该格式，请先让共享锁文件的所有人更新 mise。早于格式 5 的文件需要先运行 `mise lock --upgrade` 才能记录技能。

没有锁文件时，mise 会记住分支、标签或版本首次解析到的提交，并在不联网的情况下继续使用它，直到升级该技能或更改其 `ref`、`version` 或 `path`。另一台机器会独立解析分支。

### 升级已声明的技能 {#upgrading-declared-skills}

```sh
mise upgrade                       # tools and skills
mise skills upgrade                # every declared skill
mise skills upgrade --dry-run      # name the commits it would move between
mise skills upgrade web-design-guidelines
mise outdated                      # tools and skills that would move
```

不带工具参数的 [`mise outdated`](/cli/outdated.html) 会用 `skill:<name>` 列出每项可升级的技能，有 `version` 时显示发行版标签，否则显示短提交 ID。项目和全局配置都声明了可升级的同名技能时，`--json` 会用 `skill:<name>:global` 作为全局技能的键。

升级行为如下：

- 升级会重新解析每个技能的 `ref` 或 `version`，获取其指向的提交并记录到 `mise.lock` 中。如果 `ref` 是完整的提交 SHA，则永远不会改变。
- 如果运行 `mise upgrade` 时指定了工具，或使用了 `--interactive` 或 `--vulnerable`，则不会处理技能。
- 启用 [`skills.auto_sync`](#keep-project-links-up-to-date) 后链接会随之更新，否则请运行 `mise skills sync`。对于全局配置的技能，请加上 `--global`。如果某个技能无法升级，命令会在其他技能更新后报错退出。
- [`locked`](/dev-tools/lock-ci.html#strict-lockfile-mode) 使技能保持原版本。[`tool_config.locked`](/dev-tools/lock-ci.html#locking-one-configuration-root) 在安装时阻止版本变化，但允许升级时更新技能，前提是锁文件会记录该更改。
- `mise lock --bump` 会更新 `mise.lock` 中的技能但不创建链接，Renovate 维护锁文件时就是这样升级技能的。Renovate 在[安全模式](/security.html#safe-mode)下运行 mise，该模式下 `mise lock` 仍会固定项目中来自 GitHub 的技能。由于 `[skills]` 是实验性功能，且安全模式会忽略项目中的 `[settings]`，请在 Renovate 环境中设置 `MISE_EXPERIMENTAL=1`（例如使用自托管 Renovate 的 `customEnvVariables`）。

#### 发布时间与安全 {#release-age-and-security}

[`minimum_release_age`](/security/release-age.html#minimum-release-age)（默认 24 小时）会根据发布日期延后采用 `version` 对应的新发行版，并根据提交者日期延后采用指定分支或默认分支上的新提交：

- 指定完整名称的发行版不受发布时间限制。升级也不会因为当前发行版太新就回退到更旧的版本。
- 对于分支，mise 会选用满足时间要求的最新提交，且不会回退到已有提交之前。它最多读取 1000 条提交记录，如果已有提交不在其中，就不再限制升级。
- 如果 `ref` 指定标签或提交 SHA，就会直接采用它。传入 `--minimum-release-age 0s` 可立即采用最新版本，也可以在 [`minimum_release_age_excludes`](/configuration/settings.html#minimum_release_age_excludes) 中列出 `github:owner/repo`。

技能包含编程代理将执行的指令，通常还附带脚本，因此请阅读你声明的内容。mise 只会下载并链接文件，不会执行技能中的任何内容：

- 符号链接和子模块会被跳过，下载的文件不会标记为可执行。每个技能目录最多可包含 1024 个条目，且任一目录中的条目数都必须少于 1000。
- 私有仓库使用你的 [GitHub 令牌](/dev-tools/github-tokens.html)。
- [安全模式](/security.html#safe-mode)会忽略项目的 `[skills]`，但 `mise lock` 仍会固定其中来自 GitHub 的技能。
- [严格模式](/paranoid.html#config)的 `config` 类别要求 `ref` 是完整的提交 SHA。

## 故障排除 {#troubleshooting}

| 现象 | 下一步 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 未列出任何技能                                 | 检查 `mise skills ls`、当前启用版本，以及其清单是否声明技能。检查 `skills.fetch`；仅由 exec 提供的技能还要求安装时启用 `packslip.exec`。                                              |
| 技能链接被跳过                                 | 检查冲突路径；mise 不会改动用户拥有的文件和目录。                                                                                                                                       |
| 链接仍指向旧版本                               | 运行 `mise skills sync`，或为后续安装启用 `skills.auto_sync`。                                                                                                                          |

所有选项请参见 [`mise skills ls`](/cli/skills/ls.html)、[`mise skills sync`](/cli/skills/sync.html)、[`mise skills add`](/cli/skills/add.html)、[`mise skills remove`](/cli/skills/remove.html) 和 [`mise skills upgrade`](/cli/skills/upgrade.html)。有关 packslip 的 man 手册和 Shell 补全，请参见 [man 手册、补全和技能](/dev-tools/packslip-resources.html)。
