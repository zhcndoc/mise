---
description: "锁定已解析的工具版本和制品校验和，以便重复安装得到相同结果。"
---

# 锁文件（mise.lock）

`mise.lock` 会记录 `mise.toml` 中版本请求解析出的确切版本；后端提供时，还会记录下载 URL 和校验和。请将它与 `mise.toml` 一起提交，确保所有机器和 CI 作业安装相同的工具。

## 快速开始 {#overview}

在 `mise.toml` 中声明了工具的项目中运行：

```sh
mise lock             # resolve the configured tools and write mise.lock
mise install --locked # install exactly what mise.lock records
```

`mise lock` 只写入锁文件，不会安装工具。请提交 `mise.toml`、`mise.lock`，以及 mise 为[依赖关系图](#dependency-graphs)创建的 `.mise/locks/` 目录。拉取更新后，团队成员和 CI 运行 `mise install --locked`。

若要将工具升级到其版本请求允许的最新版本：

```sh
mise lock --bump node
mise install --locked
```

提交前请检查锁文件差异并运行项目检查。`mise.lock` 锁定的是工具，而不是应用依赖，因此仍需保留 `package-lock.json`、`uv.lock` 等文件。

锁定安装并不等于离线安装。私有下载、尚未缓存的制品以及验证操作仍可能需要联网和[令牌](/dev-tools/github-tokens.html)。文件格式详见 [mise.lock 参考](/dev-tools/mise-lock-reference.html)。

## 创建锁文件 {#enabling-lockfiles}

运行 [`mise lock`](/cli/lock.html) 可创建项目锁文件。若要让 mise 在安装或升级工具时自动创建并更新锁文件，请在项目的 `mise.toml` 中设置 [`lockfile`](/configuration/settings.html#lockfile)：

```toml [mise.toml]
[settings]
lockfile = true
```

也可以在全局配置中设置该选项（`mise settings lockfile=true`），将其作为所有项目的默认行为。

该设置有三种状态：

- 在配置文件中设为 `true`：mise 会创建锁文件并保持更新。
- 未设置：mise 会更新已有锁文件，但不会创建新文件。`MISE_LOCKFILE=1` 的行为相同；只有在配置文件中设置 `lockfile = true` 才会启用自动创建。
- 设为 `false`：该项目禁用锁文件。若同时设置 `locked = true`，则会报错。

`mise lock` 会锁定当前配置根目录中的工具，包括任务通过 `tools` 声明的工具、继承任务模板中的工具以及被引入的任务文件中的工具。它只读取定义，不会运行任务、钩子或安装器，因此即使任务尚未运行，也可以先锁定其工具。全局工具只能通过 `mise lock --global` 锁定；参见[全局锁文件](#global-lockfiles)。

仅列在 `.tool-versions` 中的工具不会被锁定。请先将它们迁移到 `mise.toml`；[从 asdf 迁移](/dev-tools/comparison-to-asdf.html)介绍了如何转换该文件。

[`lockfile_mode`](/configuration/settings.html#lockfile_mode) 设置决定自动更新时如何重写文件；参见[完整锁文件生成](/dev-tools/mise-lock-reference.html#complete-lockfile-generation)。

## 工具使用哪个锁文件

每个配置文件都会将锁文件写在自身旁边：

| 工具声明位置                                                          | 锁文件                                                              | 是否提交                                      |
| --------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------- |
| `mise.toml`                                                           | `mise.lock`                                                         | 是                                            |
| `mise.<env>.toml`，例如 `mise.test.toml`                               | `mise.<env>.lock`                                                   | 是                                            |
| `mise.local.toml`                                                     | `mise.local.lock`                                                   | 否；与 `mise.local.toml` 一起忽略              |
| `mise.<env>.local.toml`                                               | `mise.<env>.local.lock`                                             | 否                                            |
| `~/.config/mise/config.toml` 或 `/etc/mise/config.toml`               | 同一目录下的 `mise.lock`，由 `mise lock --global` 创建              | 仅当配置文件保存在仓库中时提交                  |
| monorepo 子项目中设置了 `[monorepo] lockfile = true` 的 `mise.toml`    | monorepo 根目录下同名的锁文件                                     | 是                                            |
| `.nvmrc` 等惯用版本文件                                               | 最近的、所在目录包含该版本文件的 `mise.toml` 对应的锁文件         | 是                                            |
| `.tool-versions`                                                      | None                                                                |                                              |

要仅通过惯用版本文件固定版本，请将 [`lockfile_idiomatic_version_files`](/configuration/settings.html#lockfile_idiomatic_version_files) 设为 `false`。

锁文件位置遵循配置文件所在位置：`.config/mise.toml` 使用 `.config/mise.lock`；`conf.d/` 目录中的文件则共用其父目录中的一个锁文件。

### 环境 {#environment-specific-lockfiles}

设置 `MISE_ENV=test` 时，`mise lock` 会为 `mise.toml` 中的工具写入 `mise.lock`，并为 `mise.test.toml` 中的工具写入 `mise.test.lock`。环境锁文件只包含对应配置声明的工具，因此未设置 `MISE_ENV` 的 CI 作业只依赖 `mise.lock`。升级 `mise.dev.lock` 中的工具不会使这些作业的缓存失效。参见[配置环境](/configuration/environments.html)。

### 本地锁文件

`mise.local.toml` 中的工具会写入 `mise.local.lock`：

```sh
mise use --path mise.local.toml node@24   # locked in mise.local.lock
mise use --path mise.toml node@22         # locked in mise.lock
```

`mise lock --local` 会刷新 `mise.local.lock`，而不是 `mise.lock`：

```sh
mise lock --local              # update mise.local.lock
mise lock --local node python  # update only these tools in mise.local.lock
```

若在 Git 中忽略 `mise.local.lock`，也应忽略其旁文件目录 `.mise/locks/mise.local/`。

### 全局锁文件

普通的 `mise lock` 只锁定项目配置根目录中的工具。`mise lock --global` 会锁定全局配置和系统配置中的工具：

```sh
mise lock --global   # writes ~/.config/mise/mise.lock (and /etc/mise/mise.lock)
```

如果 `~/.config/mise/config.toml` 是指向 dotfiles 仓库的符号链接，例如 `~/dotfiles/mise.toml`，那么在仓库内运行 `mise lock` 会提示没有可锁定的内容，因为 mise 将该文件视为全局配置。请在仓库内运行 `mise lock --global`，以写入 `~/dotfiles/mise.lock`。从其他目录运行时，mise 会读写 `~/.config/mise/mise.lock`，因此也应将此路径链接到 `~/dotfiles/mise.lock`。旁文件会跟随符号链接目标。

mise 会更新符号链接锁文件的目标，并保留该链接。只有在全局或系统配置中，或在[受信任](/security.html#configuration-trust)且未启用[安全模式](/security.html#safe-mode)的项目配置中，才会跟随指向锁文件目录之外的链接。其他情况下写入会失败，避免检出目录决定 `mise lock` 替换你的哪些文件。

### Monorepos

在 [monorepo](/tasks/monorepo.html)（`monorepo_root = true`）中，设置 `[monorepo] lockfile = true` 可将所有子项目工具的锁文件集中放在根目录：`packages/api/mise.toml` 中的工具会写入根目录的 `mise.lock`，环境和本地配置则写入根目录下的 `mise.ci.lock`、`mise.local.lock` 等文件。

```toml [mise.toml]
monorepo_root = true

[monorepo]
config_roots = ["packages/api", "packages/web"]
lockfile = true
```

下一个支持锁文件的命令会将现有子项目锁文件迁移到根目录锁文件。发生冲突时保留根目录条目；只存在于子项目中的条目也会保留；迁移完成后会删除子项目锁文件及其旁文件。

锁文件为工具的每个版本记录一个后端。如果共享锁文件的多个项目通过 `[tool_alias]` 为同一工具名指定不同后端，`mise lock` 会保留其中一个，并对其他后端发出警告。参见[为所有项目安装工具](/tasks/monorepo.html#tools)。

检出时可能会省略某些配置根目录，例如使用 `git sparse-checkout` 时。mise 无法知道这些项目请求哪些内容，因此如果 `config_roots` 列出的目录有缺失，或者 Git 稀疏检出省略了 monorepo 根目录、`config_roots` 匹配的项目或两者之间的目录下的配置文件或任务文件（包括 `task_config.includes` 中的文件），mise 就不会从根锁文件中移除任何内容。若稀疏检出省略了某个项目的工具存根，该项目的锁文件也遵循同一规则。如果同一个请求改用其他版本（例如通过 `mise upgrade`），旧版本仍会被替换。已检出内容均未请求的其他版本会一直保留，直到在完整检出目录中运行 `mise lock`。

未设置此项时，mise 会在每个子项目配置旁边保留锁文件。从 mise 2026.12.0 起，未设置该项且存在 `mise*.lock` 文件的 monorepo 会收到警告；从 2027.6.0 起，未设置时默认使用根目录锁文件。较旧版本的 mise 不认识子项目工具的根目录锁文件，因此需要兼容旧版本的团队可以继续使用原有布局：

```toml [mise.toml]
[monorepo]
lockfile = false
```

## 更新锁定版本 {#workflow}

| 目标                                                                 | 命令                     |
| -------------------------------------------------------------------- | ------------------------ |
| 更改 `mise.toml` 中的版本请求并安装                                   | `mise use node@26`       |
| 安装请求允许的最新版本并更新 `mise.lock`                               | `mise upgrade node`      |
| 不安装工具，将 `mise.lock` 更新到允许的最新版本                        | `mise lock --bump node`  |
| 锁定确切版本，同时保留前缀请求                                         | `mise lock node@24.11.0` |
| 安装 `mise.lock` 中记录的版本                                          | `mise install --locked`  |
| 检查 `mise.lock` 是否是最新状态，只读取文件 | `mise lock --check` |

### 预览更改 {#previewing-changes}

`mise lock --dry-run` 执行与 `mise lock` 相同的解析，并打印将写入各平台条目的内容，不写入 `mise.lock`：

```sh
# mise.lock has jq 1.7.1 for linux-x64 without a checksum; yq was just added
mise lock --dry-run --platform linux-x64,macos-arm64
```

```text
→ Dry run - would update:
  ~ jq@1.7.1 for linux-x64 (checksum filled)
  + jq@1.7.1 for macos-arm64 (new platform)
  + yq@4.44.1 for linux-x64 (new entry)
  + yq@4.44.1 for macos-arm64 (new entry)
→ 4 of 4 platform entries would change
```

条目也可能显示 `version change from <old version>`、其他将填写或更改的字段（`url changed`），或 `unchanged`。正式运行会失败的情况下，试运行也会失败，例如无法解析版本时。

### 升级锁定版本

`mise lock --bump` 会重新解析 `latest`、`lts` 或 `"24"` 这样的前缀版本请求，并将最新匹配版本写入锁文件。它不会安装工具，也不会修改 `mise.toml`。确切版本固定值仍会解析为自身并保持不变；若要重写 `mise.toml` 中的固定值，请使用 [`mise upgrade --bump`](/cli/upgrade.html)。

如果工具版本不变，就会保留已锁定的 URL 和校验和，即使发布者后来重新构建了该版本（如 python-build-standalone 对 Python 的处理方式）。要采用更新的构建，请从 `mise.lock` 中移除该工具的条目并运行 `mise lock`。

```sh
# mise.toml has node = "24", locked at 24.10.0, and 24.11.0 is out
mise lock --bump             # mise.lock now has 24.11.0; mise.toml still says "24"
mise lock --bump node        # bump only node
mise lock --bump --dry-run   # show what would change without writing
```

若要自动更新，可按计划运行此命令，并在锁文件发生变化时创建拉取请求。`--json` 会为每个锁定版本发生变化的工具输出一个对象，其中包含 `name`、`backend`、`lockfile`、`old_versions` 和 `new_versions`，并抑制其他输出。版本未变化时刷新校验和或 URL 不会列入结果；从配置中移除的工具，其 `new_versions` 为空。详情参见 [`mise lock`](/cli/lock.html)。

```sh
mise lock --bump --dry-run --json
```

```json
[
  {
    "name": "node",
    "backend": "core:node",
    "lockfile": "~/src/myproj/mise.lock",
    "old_versions": ["24.10.0"],
    "new_versions": ["24.11.0"]
  }
]
```

如果作业会在你无法控制的分支上运行（例如机器人在拉取请求中升级 `mise.lock`），请设置 `MISE_SAFE=1`，防止项目配置执行代码。[安全模式](/security.html#safe-mode)会拒绝运行任务、模板 `exec()` 和插件安装，并跳过钩子及 `_.source` 脚本，但仍可通过 HTTP 解析版本：

```sh
MISE_SAFE=1 mise lock --bump --json
```

### 升级拉取请求 <Badge type="warning" text="实验性" /> {#upgrade-pull-requests}

`mise upgrade --pr` 会升级项目的工具和依赖，像 `mise lock` 一样在锁文件涵盖的所有平台上重新锁定 `mise.lock`，并根据结果创建 GitHub 拉取请求。只编辑 `mise.toml` 的外部机器人无法更新的内容，mise 也会一并处理，包括每个锁定后端的 URL、校验和、来源证明及附属文件。

```sh
mise settings experimental=true
mise generate github-action --upgrade-pr --write
```

无须额外配置，`mise upgrade --pr` 就会为工具创建一个拉取请求，并为检测到的每个依赖提供程序分别创建一个拉取请求。对于支持按发布时间筛选的提供程序，会等待 7 天再采用新版本（Go、1.97 之前的 Cargo 以及自定义 `run` 提供程序不使用 mise 的发布时间筛选），有破坏性变更的包更新会拆分为独立的拉取请求。可在 `mise.toml` 的 `[upgrade_prs]` 中自定义分组、最短发布时间、自动合并、提交消息和验证任务。

完整指南见[自动更新拉取请求](/dev-tools/upgrade-prs.html)，其中包括[分组](/dev-tools/upgrade-prs.html#split-updates-into-groups)、[令牌和权限](/dev-tools/upgrade-prs.html#tokens-and-permissions)、[变基](/dev-tools/upgrade-prs.html#rebase-a-pull-request)和[单个 PR 模式](/dev-tools/upgrade-prs.html#single-pull-request)。

### 固定锁定版本

若要锁定某个确切版本，同时让 `mise.toml` 保留前缀或 `latest` 请求：

```sh
# mise.toml has node = "latest" or node = "24"
mise upgrade node@24.11.0   # installs 24.11.0 and updates mise.lock
mise lock node@24.11.0      # updates mise.lock without installing
```

如果目标版本超出配置请求的范围，mise 也会以相同精度重写请求。例如 `node = "22"` 时，运行 `mise upgrade node@24.11.0` 会将 `mise.toml` 改为 `node = "24"`，并锁定 `24.11.0`。

### 命令行为 {#command-behavior-with-lockfiles}

以下命令会更新已有锁文件。它们是否会创建新锁文件，取决于 [`lockfile` 设置](#enabling-lockfiles)。

| 命令                        | 安装工具 | 更新 `mise.toml`                           | 更新 `mise.lock`                           |
| --------------------------- | -------- | ------------------------------------------ | ----------------------------------------- |
| `mise use node@24`          | 是       | 是（设置 `node = "24"`）                    | 是                                         |
| `mise install`              | 是       | 否                                         | 是                                         |
| `mise install node`         | 是       | 否                                         | 是（node 的配置版本）                      |
| `mise install node@24.11.0` | 是       | 否                                         | 否（在配置之外临时安装）                    |
| `mise upgrade`              | 是       | 否                                         | 是                                         |
| `mise upgrade node`         | 是       | 否                                         | 是（请求范围内的最新版本）                  |
| `mise upgrade node@24.11.0` | 是       | 仅当版本超出请求范围时                       | 是                                         |
| `mise upgrade --bump`       | 是       | 是（将请求升级至匹配版本）                   | 是                                         |
| `mise lock`                 | 否       | 否                                         | 是（所有已配置的工具）                      |
| `mise lock --bump`          | 否       | 否                                         | 是（请求范围内的最新版本）                  |
| `mise lock node@24.11.0`    | 否       | 仅当版本超出请求范围时                       | 是                                         |

同一文件还会固定[已声明技能](/dev-tools/skills.html#locking-declared-skills)。不带工具参数运行 `mise install` 会记录这些技能，不带工具参数运行 `mise lock` 和 `mise lock --bump` 也一样。不带工具参数的 `mise upgrade` 以及 `mise skills upgrade` 则会更新这些技能。

它还会记录[固定了标签的 `[bootstrap.plugins]` 条目](/bootstrap/packages/plugins.html#locked-tags)或指定了 [`version`](/bootstrap/packages/plugins.html#versioned-plugins) 的条目所对应的提交，由 `mise bootstrap plugins apply` 写入。不带工具参数运行 `mise upgrade` 时，会更新其中指定了 `version` 的条目。

### 切换到新的注册表后端 {#registry-backend-changes}

注册表有时会将工具迁移到其他后端，例如从 `github:jdx/communique` 迁移到 `packslip:github.com/jdx/communique`。通过简称配置的工具会继续使用 `mise.lock` 中记录的后端；即使 `mise lock --bump` 或 `mise upgrade` 选择了更新版本，注册表更新也不会改变锁定工具的安装来源。发生这种情况时，`mise install` 和 `mise lock` 会发出警告：

```text
mise WARN  communique is locked to github:jdx/communique, but the registry now installs it from packslip:github.com/jdx/communique. Run `mise backends switch communique` to switch.
```

这在项目获得[信任](/security.html#configuration-trust)后生效。此前，如果锁文件条目的后端与注册表选中的后端不同，即使仍列在注册表的备选中，mise 也会忽略它并提示该条目需要授予信任。

[`mise backends switch`](/cli/backends/switch.html) 会将锁定条目切换到注册表指定的后端，同时保持版本不变，记录新后端的校验和与 URL，并从新后端重新安装已安装版本：

```sh
mise backends switch communique   # switch one tool
mise backends switch --dry-run    # list every locked tool with a newer backend
```

如果注册表的后端为 `aqua:` 且其配方无法在当前平台安装该版本，工具会保留锁定的后端：mise 不会建议切换，`mise backends switch` 会跳过它，显式指定该工具会报错。这种情况下，`mise doctor` 也不会建议迁移已安装版本。

## 严格锁文件模式 {#strict-lockfile-mode}

如果锁文件中没有匹配条目，`mise install --locked` 会直接失败而不会解析版本，因此可在 CI 中发现不完整的锁文件：

```sh
mise install --locked
MISE_LOCKED=1 mise install   # the same, set through the environment
```

对于记录下载 URL 的后端，条目还需包含当前平台的 URL。对于不记录 URL 的后端，只需锁定版本。[后端支持](#backend-support)列出了两类后端。使用格式版本 2 或更新的锁文件时，npm 和 PyPI 工具还需[依赖图](#dependency-graphs)。

每个 URL 都需要校验和，否则 mise 会在下载前失败，并指出工具、平台和 URL。`mise lock` 会补记缺失的校验和。若发行版未提供校验和，就会下载制品并计算哈希值。如果发行版声明了校验和文件（例如 `aqua:` 配方指定的文件），但无法下载该文件，或文件未列出相应制品，`mise lock` 的行为取决于它是否验证了该制品的签名或证明。如果已验证，两种模式都会记录该制品的校验和。如果未验证，生成模式会对该平台报错，不会对下载内容计算哈希值，因为 `mise install` 也会拒绝该制品。合并模式则会继续执行，不添加校验和。手动编写的条目或通过 [`lockfile_mode = "merge"`](/configuration/settings.html#lockfile_mode) 生成的条目可能缺少校验和，合并模式不强制要求提供。将 [`locked_require_checksum`](/configuration/settings.html#locked_require_checksum) 设为 `false` 仍可安装此类条目：

```sh
MISE_LOCKED_REQUIRE_CHECKSUM=0 mise install --locked
```

To make locked mode your personal default, set
[`locked = true`](/configuration/settings.html#locked) in your global config.
Locked mode reads the lockfile, so it fails when `lockfile = false`.

<a id="locking-selected-scopes"></a>

### 指定锁定范围

默认情况下，`--locked`、`MISE_LOCKED=1` 和 `locked = true` 会应用于项目、用户全局和系统配置中的工具。若某些配置范围有意使用滚动版本或由发行版管理的工具，可通过 [`locked_scopes`](/configuration/settings.html#locked_scopes) 将其排除：

```toml [~/.config/mise/config.toml]
[settings]
locked = true
locked_scopes = ["project"]
```

有效作用域为 `project`、`global` 和 `system`。通过命令行或环境变量指定的工具不属于任何配置作用域，因此仍受锁定限制。[已声明技能](/dev-tools/skills.html#declared-skills)遵循声明它们的配置的作用域。排除某个作用域会放宽该范围内的锁定要求，mise 仍会使用其中已有的锁文件。如果全局工具应当锁定但未出现在锁文件中，请运行 `mise lock --global`。`locked_scopes` 只能全局设置，因此项目无法降低你的锁定模式要求。

<a id="locking-one-configuration-root"></a>

### 锁定单个配置根目录

若只要求某个配置根目录中的工具具有锁定条目，请改为设置 `tool_config.locked`：

```toml [mise.toml]
[tool_config]
locked = true

[tools]
node = "24"
```

该策略涵盖此根目录中所有配置（例如 `mise.toml` 和 `mise.local.toml`）声明的工具，分别对照各自的锁文件进行检查，也涵盖这些配置中[已声明的技能](/dev-tools/skills.html#declared-skills)。从全局配置或父级配置根目录继承的工具仍遵循各自的策略。即使 `locked_scopes` 排除了该作用域，此策略仍会生效。

与锁定模式相同，安装或运行工具时不会更新该根目录的锁文件。可以运行 `mise lock` 记录新版本或新平台并清理已移除工具的条目，也可以用 `mise upgrade` 更新版本。如果多个配置根目录共享锁文件，例如 monorepo 的锁文件，只有所有写入它的根目录都设置了 `tool_config.locked` 时，安装才不更新该文件。否则安装仍会更新它，但不会写入已锁定根目录固定的新版本。

<a id="preparing-platform-entries"></a>

### 准备各平台条目

对于会记录 URL 的后端，请为安装这些工具的每个平台添加条目：

```sh
mise lock                                    # refresh the platforms already in the file
mise lock --platform linux-x64,macos-arm64   # add or refresh specific platforms
```

不传入 `--platform` 时，如果设置了 [`lockfile_platforms`](/configuration/settings.html#lockfile_platforms)，`mise lock` 会使用其中指定的平台并加入当前平台；否则会刷新锁文件中已有的平台，或为新锁文件写入常见平台条目。[锁定工具存根](/dev-tools/tool-stubs.html#locked-tool-stub)遵循相同规则，并使用所属项目的 `mise.lock`。

如果项目配置中指定了 `lockfile_platforms` 列表，重新生成锁文件时就会移除未列出的平台。如果只在全局或系统配置中指定列表，则会将所列平台添加到项目锁文件已有的平台中，不会移除其他平台。

## CI 和 Docker 中的锁文件 {#ci-cd}

在 CI 作业和 Docker 构建中提交 `mise.lock`。除了确保各处安装相同版本，它还可以避免每次运行都查询版本。没有锁文件时，像 `node = "24"` 或 `latest` 这样的请求需要获取工具的可用版本列表，来源可能是[版本主机](/configuration/settings.html#use_versions_host)，也可能是工具的上游。全新的运行器或 Docker 层没有缓存列表，因此每个工具在下载前至少都需要一次请求。恢复的缓存只能短暂提供帮助：列表超过 [`fetch_remote_versions_cache`](/configuration/settings.html#fetch_remote_versions_cache) 指定的时长（默认为 1 小时）后，`mise install` 会重新获取列表。工具存在匹配的锁文件条目时，mise 会直接使用其中的版本并跳过查询。

为所有会运行这些工具的平台创建锁定条目，包括 CI 运行器、开发者机器和 Docker 镜像：

```sh
mise lock --platform linux-x64,linux-arm64,macos-arm64
```

提交 `mise.lock`；如果 mise 为[依赖关系图](#dependency-graphs)创建了 `.mise/locks/`，也一并提交。然后运行：

```sh
mise install --locked
```

仓库中存在 `mise.lock` 时，`jdx/mise-action` 会自动添加 `--locked`。在 Dockerfile 中，应在运行 `mise install` 前与 `mise.toml` 一起复制 `mise.lock`；若锁文件记录了依赖关系图，也要复制 `.mise/locks/`。详见 [Docker](/mise-cookbook/docker.html#installing-project-tools)。

完整工作流示例见[持续集成](/continuous-integration.html)。

### 检查锁文件 {#checking-the-lockfile}

当 `mise.lock` 与 `mise.toml` 的请求不同步时，`mise lock --check` 会失败。只改动其中一个文件的拉取请求会在 CI 阶段失败，无需等到安装。该命令以[离线](/configuration/settings.html#offline)模式运行，只读取锁文件，不写入任何内容。对于配置中的每个工具（包括任务声明的工具及锁文件列出的[工具桩](/dev-tools/tool-stubs.html)），它会检查 `mise lock` 要锁定的每个平台，报告会被 `mise install --locked` 拒绝的情况：

- 请求没有匹配的锁定版本，例如 `node = "26"`，但 `mise.lock` 仍为 24.11.0（更新机器人只改了 `mise.toml`）
- 平台条目没有下载 URL、校验和格式错误、缺少 GitHub 工具通过 `additional_asset_patterns` 下载的附加构件，或在 [`locked_require_checksum`](/configuration/settings.html#locked_require_checksum) 生效时缺少校验和
- 锁定安装所需的[依赖图](#dependency-graphs)未被锁文件记录，或附属文件缺失、被编辑，或描述的软件包与锁定的软件包不同

```sh
mise lock --check
```

```text
✗ ~/src/app/mise.lock has 2 problems
  yq@4.44.1 for linux-x64: none
  yq@4.44.1 for macos-arm64: checksum only
mise ERROR ~/src/app/mise.lock would fail a locked install:
  - jq@1.6 is not in the lockfile
  - No lockfile checksum found for yq@4.44.1 on platform linux-x64 (https://github.com/mikefarah/yq/releases/download/v4.44.1/yq_linux_amd64) (--locked mode)
hint: run `mise lock` to update the lockfile
```

每个平台的条目也会显示生成锁文件时记录的[来源证明](#provenance-and-security)类型（`minisign`、`cosign`、`slsa` 或 `github-attestations`），或显示 `checksum only`、`none`。这是 `mise lock` 验证过的内容。如果条目同时记录校验和与来源证明，锁定安装可能只检查校验和，除非已设置 [`locked_verify_provenance`](/configuration/settings.html#locked_verify_provenance)。该信息只供参考，不影响检查结果。

平台按[准备平台条目](#preparing-platform-entries)所述方式选择，传入 `--platform` 可改选其他平台。每个平台都按该平台锁定安装所用的条目检查。因此，`core:swift` 等为每种 Linux 发行版分别锁定的工具会按发行版检查。带有按平台设置的 `asset_pattern` 的工具，也会按相应平台的锁定条目检查，即使当前平台没有该选项。`pipx` 工具选用的 Python 会随工具一并检查。

如果工具没有某个平台的构建，但 `mise lock` 已将平台列在条目的 [`unsupported_platforms`](/dev-tools/mise-lock-reference.html#tool-entry-fields) 中，而且你也未通过 `--platform` 或 `lockfile_platforms` 显式指定，则检查通过。显式指定的平台会报 `has no build for platform`。可以将工具的 `os` 选项设为支持的平台以跳过其余平台。其他原因造成的平台条目缺失（例如 `mise lock` 下载失败）会导致检查失败。

与锁定安装一样，检查仅覆盖 [`locked_scopes`](/configuration/settings.html#locked_scopes) 中的范围以及受 `tool_config.locked` 约束的工具，全局覆盖配置不在范围内。`--json` 为每个平台条目打印一个对象，包含 `provenance` 和 `problems`，出现任何问题时仍会以非零状态码退出。

远程[任务引入文件](/tasks/task-discovery.html#remote-git-includes)（`git::`、`oci::` 和 `zip::`）从缓存副本读取，因此检查会涵盖这些任务声明的工具。对于从未获取过的远程文件，mise 会发出警告并跳过，因为获取它需要网络请求。设置 [`task.remote_no_cache`](/configuration/settings.html#task.remote_no_cache) 后，所有远程引入文件都会被跳过。在 CI 等全新检出环境中，请先运行 `mise tasks ls --all` 缓存这些文件。在设置了 `[monorepo] lockfile = true` 的 [monorepo](/tasks/monorepo.html) 中，`--all` 还会获取同级项目的引入文件，检查时也会读取它们。远程配置的[引入文件](/configuration.html#include)同样从缓存副本读取，但若从未获取过，检查会失败。与 `mise lock` 一样，指定未配置的工具也会失败。

## 后端支持

锁文件条目记录的内容取决于后端。请检查目标工具和平台对应的生成条目。

| 后端                                                                                                | `mise.lock` 记录的内容                                                                                     |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| aqua、github、gitlab、forgejo、http、s3、packslip | 每个平台一个 URL，若发行版提供了校验和或 mise 可以计算，则还包含校验和 |
| packslip                                                                                           | URL and checksum per platform, and the signer the project committed to; policy is checked at installation   |
| conda                                                                                              | URL and checksum per platform, and the package's dependencies                                               |
| Core tools that download archives: Bun, Deno, Elixir, Erlang, Go, Java, Node.js, Python, Ruby, Zig | A URL per platform and a checksum where one is available                                                    |
| core:swift                                                                                         | URL and checksum per platform and Linux distro; locked mode does not require the URL                        |
| npm (embedded aube) and pypi (uv)                                                                  | The version, plus a [dependency graph](#dependency-graphs) in format version 2 and later                    |
| cargo, dotnet, gem, go, spinel, core:dotnet, core:rust                                             | The top-level version only; the language's installer resolves dependencies and build inputs                 |
| vfox 工具插件 | 钩子返回的 URL（锁定模式必需）和每次安装都会检查的校验和 |
| asdf and vfox backend plugins                                                                      | The version only; the plugin performs the installation                                                      |
| spm                                                                                                | 版本；从制品包安装时还会记录软件包的 URL 和校验和 |

锁定模式不要求 `asdf`、`cargo`、`dotnet`、`gem`、`go`、`npm`、`pypi`（`pipx`）、`spinel`、`spm`、`core:dotnet`、`core:rust`、`core:swift` 和 vfox 后端插件提供 URL。多数不记录 URL。`spm`（安装构件包时）和 `core:swift` 会记录 URL 和校验和，已记录的校验和仍会验证。豁免仅适用于构件 URL，npm 和 PyPI 的依赖图另有检查。

A `provenance` field is not proof that mise verified the bytes; see
[provenance and verification](#provenance-and-security).

### 来自 mise-versions 的校验和 {#checksums}

对于公开的 GitHub 仓库，`mise lock` 会从 [mise-versions](/configuration/settings.html#use_versions_host) 读取发布元数据，包括每个制品的校验和，并在不下载制品的情况下记录下来。此类校验和会标记为：

```toml [mise.lock]
[tools.ripgrep."platforms.linux-x64"]
checksum = "sha256:…"
checksum_source = "mise-versions"
url = "https://github.com/BurntSushi/ripgrep/releases/download/15.1.0/ripgrep-15.1.0-x86_64-unknown-linux-musl.tar.gz"
```

mise 会像验证其他校验和一样，在实际下载后将标记的校验和与文件进行比较，但绝不会使用它来复用已缓存的下载。否则 mise-versions 可能决定从[下载缓存](#restored-caches)中安装哪个文件。`mise lock` 在锁定时为来源证明检查而对照下载验证的校验和不会带此标记。较旧版本的 mise 会忽略此字段。

## Dependency graphs

Format version 2 and later lock the transitive dependencies of npm and PyPI
tools, not only their top-level version. mise stores each graph in the package
manager's own format, `aube-lock.yaml` for npm tools installed with embedded aube
and `uv.lock` for PyPI tools when uv 0.12.10 or newer is installed, in a sidecar
directory (`.mise/locks/` by default). `mise.lock` records the directory and a
digest of the graph. Commit the sidecar directory with `mise.lock`;
`mise lock --sidecars` lists it.

`mise lock --bump npm:prettier` refreshes a tool's dependency graph even when its
top-level version does not change, and `mise install --locked` replays the
recorded graph without resolving dependencies again. Projects that lock
different graphs for the same package version get separate installations.
Lifecycle scripts can still produce different output on each machine. See
[native dependency sidecars](/dev-tools/mise-lock-reference.html#native-dependency-sidecars)
for the layout and for editing sidecars, and the [npm](/dev-tools/backends/npm.html)
and [PyPI](/dev-tools/backends/pypi.html) backend pages for installer limits.

## Restored caches and installed tools {#restored-caches}

::: warning
`mise.lock` 验证 mise 下载的内容，不验证磁盘上已有的内容。除非启用 [`verify_installs`](#verifying-installed-tools) 检查其支持的工具，否则 mise 会直接信任恢复的 CI 缓存或共享的解压存储。
:::

校验和针对下载的制品，而安装内容本就允许变化，工具可能自行更新，`postinstall` 钩子也可能改动文件。对于 Ruby 等从源码编译的工具，锁文件无法保证编译产物的完整性。自行下载源码的工具甚至可能完全不记录源码的校验和。

下载文件的缓存规则不同。mise 只会在服务器确认文件未变，或文件哈希与固定校验和一致且下载自同一 URL 时复用缓存。锁文件校验和不会让 mise 复用由其他 URL 提供的文件；来自 [mise-versions](#checksums) 的校验和则完全不会复用缓存文件。固定校验和总会在下载后验证；如果没有固定校验和，则任何人都能写入的缓存都会被视为可信。使用 `--locked` 时，只会复用带固定校验和的下载，因此可安全信任恢复的下载缓存。详见 [`download_cache`](/configuration/settings.html#download_cache) 和 [在 CI 中缓存下载](/continuous-integration.html#trusted-cache)。

So treat a cache of installed files as trusted build input:

- Don't restore caches written by untrusted refs or triggers.
- Record a manifest of the cache outside it, in trusted CI metadata, and check
  the restored files against it. A manifest stored in the cache can be replaced
  along with it. That proves the cache is unchanged since CI saved it, not that
  it matches the lockfile.
- To check an install against the lockfile, run `mise install --locked` with an
  empty data directory. Every artifact is then downloaded and checked against
  the checksum the lockfile records, for the backends that record one.

### 验证已安装的工具 <Badge type="warning" text="实验性" /> {#verifying-installed-tools}

对于只需解压发行制品即可安装的工具，mise 可以记录安装目录应有的内容，并据此检查已安装的工具。请在项目中开启 [`verify_installs`](/configuration/settings.html#verify_installs)，让 `mise lock` 写入记录，CI 执行检查：

```toml
[settings]
experimental = true
verify_installs = true
```

此后，`mise lock` 和 `mise install` 会在每个平台的 `checksum` 旁记录 `tree` 摘要。该摘要在执行任何 `postinstall` 钩子之前计算，涵盖安装时解压出的每个文件、目录、执行权限位和符号链接。`mise lock` 会为所有平台记录摘要，因此即使在 Mac 上也会写入 Linux 条目。

Windows 条目有独立的摘要，写作 `windows-v1-sha256:`。在 Windows 上安装与在 Linux 或 macOS 上运行 `mise lock` 时，计算方式相同。Windows 没有执行权限位，而且会复制其他平台通过链接使用的文件（`filter_bins` 创建的 `.mise-bins` 条目），因此 Windows 摘要不计执行权限位，并将符号链接视为其指向的文件。如果 Windows 机器不允许创建符号链接，安装时会用目标文件的副本替换 tar 归档中的符号链接，结果同样匹配。Windows 上的 mise 只记录 Windows 条目，因为它无法创建 Linux 或 macOS 安装所需的执行权限位和符号链接。在所有主机上，`mise lock` 都按默认的 [`windows_executable_extensions`](/configuration/settings.html#windows_executable_extensions) 为 Windows 安装选择程序（用于 `bin`、`rename_exe` 和 `filter_bins`），因此 Windows 机器自身的设置不会改变 `mise lock` 记录的内容。如果 Windows 机器修改了该设置，安装时既不记录也不检查摘要，并将工具报告为未验证。如果为 Windows 解包得到的文件布局与在 Windows 上实际安装的结果不同，`mise lock` 不会为该条目记录摘要，该工具在 Windows 上也不会得到验证：

- 符号链接指向目录、不存在的目标或安装目录之外的位置
- 两个路径仅大小写不同，或只有忽略大小写才能找到某个文件（例如目录名为 `Bin`，或 `filter_bins` 用 `TOOL.exe` 指代 `tool.exe`），导致 Windows 能找到而其他主机找不到
- Windows 不允许的名称，例如含 `:`、以点结尾或使用 `NUL`、`CON.txt` 等设备名的名称。

对于公开制品，`mise lock` 会先向 [mise-versions](/configuration/settings.html#use_versions_host) 请求制品内容列表，其中包含每个条目的路径、模式、链接目标和 sha256。mise 对该列表应用自己的安装步骤（剥离顶层目录、`bin`、`rename_exe`、`filter_bins` 等），无须下载制品即可得到与在该平台上实际安装一致的摘要。此类摘要会标记为 `tree_source = "mise-versions"`，直到安装时确认。如果 mise-versions 还没有相应列表，它会为下次请求生成列表，`mise lock` 则会像以前一样自行下载并解压制品。对于文件布局取决于文件内容的 Windows 条目，也会自行下载解压。在 Windows 上，即使文件没有可执行扩展名，只要以 shebang 开头，`bin` 和 `rename_exe` 也会将其视为程序，而列表中没有文件内容。

mise 只查询有 sha256 校验和、使用 `https` URL 且无独立登录要求或自定义请求头（如 http 后端的 `headers` 选项）的制品，主机必须是 `github.com`、`gitlab.com`、`codeberg.org`、`code.forgejo.org` 或 [aqua 注册表](https://github.com/aquaproj/aqua-registry)使用的下载主机。`http` 制品从不通过列表处理，因为安装时会根据重定向后的 URL 命名，而列表无法提供该信息，因此 `mise lock` 会下载它。对于 packslip 制品，如果声明中签名的 URL 位于上述主机之一且未设置 `versions_host_exclude`，就会查询列表。`s3://` URL 不会查询列表。GitLab 或 Forgejo 发行版可能链接到其他主机，只有目标主机本身也在上述范围内才会查询。自托管的 GitLab 或 Forgejo 不在其中。只有 `/attachments/` API URL 的 Forgejo 资源（例如默认 Codeberg 发行版中的资源）也不在其中，`mise lock` 会自行下载。下载发行版时发送的 GitHub 令牌不计入上述登录限制，因此私有仓库的资源 URL 也会被发送，与使用 mise-versions 的 GitHub 镜像时发送仓库名类似，但 mise-versions 无法下载该资源。对于 [`versions_host_exclude`](/configuration/settings.html#versions_host_exclude) 中的仓库，或关闭了 [`use_versions_host`](/configuration/settings.html#use_versions_host) 的情况，mise 绝不会发起查询。

```toml [mise.lock]
[tools."github:BurntSushi/ripgrep"."platforms.linux-x64"]
checksum = "sha256:4cf9f2741e6c465ffdb7c26f38056a59e2a2544b51f7cc128ef28337eeae4d8e"
url = "https://github.com/BurntSushi/ripgrep/releases/download/14.1.1/ripgrep-14.1.1-x86_64-unknown-linux-musl.tar.gz"
tree = "v1-sha256:a5146671af4f3bf736d28174a8282fec0b798a61e36f0fae3c2d69e134eb4717"
```

<!-- cli: skip -->

`mise install` 会计算每个已安装工具的哈希值，并与对应平台的摘要比较。如果文件不同，即使只是在可执行文件旁多了一个文件，也会发出警告，并从通过校验和验证的下载内容重新安装工具：

```text
mise WARN  github:BurntSushi/ripgrep@14.1.1: the installed files differ from mise.lock (tree v1-sha256:b886… for linux-x64, found v1-sha256:3f1a…); reinstalling
```

最后，`mise install` 会报告匹配的已安装工具数量，并列出所有无法检查的工具。无须开启该设置，`mise install --verify` 即可执行一次检查，`mise lock --verify` 则可记录一次摘要。

要在不更改任何内容的情况下检查，请开启此设置并运行 `mise doctor`。其 `install_trees` 部分会列出当前工具集中各个已安装版本的检查结果。如果工具文件不同，检查就会失败，不会重新安装任何内容或写入 `mise.lock`。在 CI 中，可以用它阻止构建，避免自动修复工具：

```sh
MISE_EXPERIMENTAL=1 MISE_VERIFY_INSTALLS=1 mise doctor
```

<!-- cli: skip -->

```text
install_trees:
  github:BurntSushi/ripgrep@14.1.1  differs from mise.lock
  github:sharkdp/fd@10.2.0          verified
  npm:prettier@3.4.2                not verified: its backend is not covered

1 problem found:

1. github:BurntSushi/ripgrep@14.1.1: the installed files differ from mise.lock (tree v1-sha256:b886… for linux-x64, found v1-sha256:3f1a…); run `mise install --verify` with `MISE_EXPERIMENTAL` set to 1 to reinstall it
```

`mise doctor --json` 通过 `install_trees` 报告相同的信息，每个工具对应一个对象，其中包含 `tool`、`version`、`status`（`verified`、`not_verified` 或 `differs`）以及 `reason`，或者 `platform` 与 `recorded`、`actual` 两个摘要。如果重新安装会删除你放入安装目录的文件（例如 `go install` 写入的命令），`kept` 会列出这些文件，问题描述会提示将其移出或对该工具运行 `mise install --force`。如果工具文件与 mise-versions 提供但尚未通过安装确认的摘要不同，或无法读取文件来检查此类摘要，就会像 `mise install` 一样，将工具列为未验证并发出警告，不计为问题。如果设置了 `verify_installs` 却未设置 `experimental = true`，`mise doctor` 会将其报告为问题，不会跳过检查。

`mise doctor` 只负责报告，不会阻止任何程序运行。检查文件前，它会像其他 mise 命令一样加载配置及其环境。如果已激活 mise（设置了 `MISE_SHELL`），还会运行 `$SHELL --version`。请在恢复的工具尚未加入 `PATH`、未被配置使用且未被 `SHELL` 指定的作业中运行检查。检查失败时应丢弃缓存，仅修复工具并不足够。

如果全新安装解包后的内容与标有 `tree_source = "mise-versions"` 的摘要不同，应以安装结果为准，因为制品已经通过校验和验证。mise 会警告 mise-versions 提供的摘要有误并记录自己计算的摘要。使用 `--locked` 时，它会提示你在不带 `--locked` 的情况下运行 `mise install --force` 来记录摘要，因为普通的 `mise install` 会保留现有安装，而只要制品不变，`mise lock` 也会保留原摘要。若摘要匹配，不带 `--locked` 的安装会移除标记，锁定安装则不会改动 `mise.lock`。合并两个锁文件时，如果相同工具选项下得到的摘要不同，mise 自行计算的摘要也会替换来自 mise-versions 的摘要。

如果已安装工具的文件与带标记的摘要匹配，会保留工具，但仍报告为未验证，因为只有 mise-versions 为该摘要提供保证。若与带标记的摘要不同，也会保留工具并发出警告，因为可能出错的是列表，而且重新安装会先删除旧文件再获取新文件。运行 `mise install --force`（不带 `--locked`）会从已验证的制品重新安装并移除标记。

摘要涵盖安装时解包得到的文件。mise 在安装目录顶层写入的安装信息文件（`.mise-install.toml`、`.mise.published-at`、`.mise.checksum` 和 `.mise-additional-assets.toml`）不计入摘要，其他任何文件无论名称如何都会计入。

制品解包后的内容还取决于工具选项，例如 `bin_path`、`filter_bins` 或 `rename_exe`。对于设置了选项的工具，摘要以 `;options=` 和选项指纹结尾。更改选项后，工具会显示为未验证，直到 `mise lock` 再次记录摘要。

下列工具不在验证范围内，会显示为未验证：

- 除 `github`、`gitlab`、`forgejo`、`aqua`、`http`、`s3`、`packslip` 以及核心工具 `node` 和 `go` 以外的后端，后两种工具有[单独的规则](#verifying-node-and-go)。通过 `platforms.<target>.url` 回退地址安装的 `aqua` 平台尚不支持验证。`aqua` 的 DMG 或 PKG 需要在 macOS 上运行 `mise lock` 才能获取摘要，其他主机没有原生解包工具，只记录校验和。如果 `http` 工具设置了 `shared_extraction = true`，或者 URL 文件名未指明归档格式且没有 `format` 选项，也不在验证范围内。对于 `s3://` URL，mise 会下载制品来记录摘要，mise-versions 不提供其文件列表。安装 packslip 制品时还会写入已验证的声明和 packslip 从制品外部获取的所有资源，这些文件也包含在摘要中。`npm` 和 `pipx` 等包管理器后端以及源码构建无法通过这种方式检查。
- 从源码构建的 `node`（`mise.lock` 中的 `install = "source"`），因为在不同机器上构建会产生不同的文件。
- 带有 `postinstall` 钩子的工具，因为钩子会更改文件。
- 在 Windows 上运行 `mise lock` 时的 Linux 和 macOS 条目。
- 通过已弃用的 [`lockfile_mode = "merge"`](/configuration/settings.html#lockfile_mode) 锁定的条目，该模式只记录执行安装的平台的摘要。

#### node 和 go {#verifying-node-and-go}

对于 mise 使用预构建归档文件安装的每个平台，`node` 和 `go` 都会记录摘要。摘要涵盖归档的顶层目录，对于非 Windows 平台上的 node，还包括 [`node.npm_shim`](/configuration/settings.html#node.npm_shim) 的 `bin/npm` 包装脚本，Windows 上 mise 不会添加包装脚本。`node.npm_shim = false` 属于选项指纹的一部分。`mise lock` 只向 mise-versions 请求默认下载主机上归档文件的列表。如果 [`node.mirror_url`](/configuration/settings.html#node.mirror_url) 或 [`go.download_mirror`](/configuration/settings.html#go.download_mirror) 设为了其他 URL，它会自行下载并解压归档文件，不会发送这些 URL。如果 [`node.corepack`](/configuration/settings.html#node.corepack) 或默认软件包文件向安装目录中添加了文件，就不会记录摘要。

两者都是将软件包放在安装目录内的包管理器，因此只有在没有其他程序写入该目录时才会检查：

- `node` 只记录摘要，从不检查。其安装目录是 npm 的全局前缀，因此 `npm install --global` 会将包写入其中，而发现不匹配后重新安装会删除这些包。它会显示为未验证。
- 只有当 `go install` 将内容写入其他位置时，才会检查 `go`。默认情况下，mise 会将 `GOBIN` 设为安装目录中的 `bin`，除非 `GOBIN` 已指向其他目录。要启用检查，请设置 [`go.set_gobin = false`](/configuration/settings.html#go.set_gobin)，或将 `GOBIN` 设到安装目录之外。只要环境、`[env]` 或 `go env -w` 中的 `GOBIN`、`GOPATH`、`GOMODCACHE` 或 `GOCACHE` 指向安装目录内，即使是通过 `installs/go/1.23` 之类的版本链接指向其中，也不会检查。使用已弃用的 `go.set_gopath` 时同样不会检查，因为它会将 `GOPATH` 放在那里。

开启此功能前 `go install` 写入安装目录的内容会留在原处，例如 `bin` 中的命令、模块缓存或 `GOPATH` 目录。mise 解压 Go 归档文件时会列出其中的内容，安装目录内的其他所有内容无论位于何处都会保留。如果已安装的文件与 `mise.lock` 不同，mise 不会重新安装 go，以免删除这些内容。`mise install` 和 `mise install --dry-run` 会失败并列出这些文件。请将它们移出，或运行 `mise install --force go` 替换此安装。较早版本的 mise 安装的 go 没有这种清单，因此只要发生不匹配就需要 `--force`。重新安装会在获取新版本之前移除旧的 go，所以下载失败后，在后续安装成功之前都无法使用 go。如果此时有 `go install` 向安装目录写入内容，写入的数据也会丢失。

```toml
[settings]
experimental = true
verify_installs = true
go.set_gobin = false
```

摘要的可信度取决于提供它的 `mise.lock`。请从正在构建的提交获取锁文件，不要从缓存获取。

只有在 `mise install` 处理到某个工具时才会检查它，mise 启动时不会检查。[`preinstall` 钩子](/hooks.html#preinstall-postinstall-hook)在检查之前运行，其 `PATH` 上已有安装的工具。`mise exec` 等其他命令或垫片完全不会执行检查。在 CI 中，请先运行 `mise install`，再让任何程序使用恢复的工具。

不支持此功能的 mise 版本在重写 `mise.lock` 时会丢弃摘要。对于没有摘要的工具，mise 会报告未验证，安装不会因此失败。请确保所有更新锁文件的人都使用能记录摘要的 mise 版本。如果某个提交移除了摘要，请重新运行 `mise lock`。

## Provenance and verification {#provenance-and-security}

对于受支持的后端，`mise lock` 会记录 SLSA、Cosign、Minisign 或 GitHub 制品证明等来源信息。mise 会先针对每个目标平台的制品验证新的来源信息，再写入锁文件。若 aqua 软件包声明支持 GitHub 制品证明以及 Cosign、Minisign 或 SLSA，那么在没有制品证明的发布中，`mise lock` 也会像安装时一样，先通过其他验证才能记录。

已记录的来源信息与校验和绑定。如果锁定版本的制品发生变化，而 mise 无法为新字节确认相同的来源信息，`mise lock` 会失败并保留原条目。确认发布真实可信后，再从 `mise.lock` 中删除该条目以锁定新制品。

When an entry has both a checksum and provenance, `mise install` can skip
repeating the provenance check. That makes the lockfile a trust input: review
changes to it, and take it only from a trusted project source. Checksums are
still verified on every download.

配置未获[信任](/security.html#what-needs-trust)的项目锁文件，以及未随 URL 一起记录的校验和，都不属于这类输入。每次下载仍核对校验和，而来源证明检查按没有锁文件的情况进行。

To repeat provenance checks on every install, set
[`locked_verify_provenance`](/configuration/settings.html#locked_verify_provenance),
which [paranoid mode](/paranoid.html) also turns on:

```sh
MISE_LOCKED_VERIFY_PROVENANCE=1 mise install
```

这会对正在安装的制品重新运行受支持的验证。但它不会为从未发布来源信息的版本生成来源信息；已安装的工具也可能不会再次下载。此设置与 packslip 签名者和签名列表策略相互独立。

## 最短发行等待时间

即使 `mise.lock` 中记录的版本比 [`minimum_release_age`](/security.html#minimum-release-age) 所允许的时间更新，仍然可以安装；此限制仅在 mise 选择新版本时生效。npm 和 PyPI 工具解析锁文件未记录的传递依赖时，也会应用此限制。

`mise lock --minimum-release-age <date or duration>` 为单次运行设置截止条件，例如 `90d` 或 `2026-06-01`。它只过滤 `node = "24"` 或 `latest` 等非精确请求，已经记录且仍符合请求的条目会继续保留，因此不会导致降级。

## 故障排查

### 校验和不匹配 {#regenerating-checksums}

校验和不匹配表示下载内容与锁文件记录的制品不同。请检查错误信息和锁文件中的工具、平台、URL 及后端选项。供应商可能替换了制品，镜像站可能提供了不同内容，或锁文件条目可能对应另一个构建版本。

确认上游有意更改后，只刷新该工具的条目并检查差异：

```sh
mise lock node
git diff -- mise.lock
```

不要为了绕过错误而删除校验和或卸载所有工具。如果新制品并非预期内容，请保留现有锁文件，并在接受新内容前调查该版本发行情况。

### `mise lock` 未找到工具

`No tools configured to lock` 表示当前配置根目录没有声明可写入锁文件的工具。如果全局配置中声明了工具，提示信息会说明这一点；请使用 `mise lock --global` 锁定它们。`.tool-versions` 中的工具不会被锁定。参见[工具使用哪个锁文件](#which-lockfile-a-tool-uses)。

### 锁文件冲突

多个分支更改了相同工具时：

1. 先解决 `mise.toml` 冲突，保留所需的版本请求。
2. 在 `mise.lock` 中为每个冲突条目任选一侧保留，然后运行 `mise lock`，根据合并后的请求重写条目。提交该命令产生的旁文件变更。
3. 运行 `mise install --locked` 和项目检查，然后提交更改。
