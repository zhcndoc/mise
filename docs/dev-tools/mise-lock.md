---
description: "锁定已解析的工具版本和制品校验和，以便重复安装得到相同结果。"
---

# 锁文件（mise.lock） {#lockfile-miselock}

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

## 工具使用哪个锁文件 {#which-lockfile-a-tool-uses}

每个配置文件都会将锁文件写在自身旁边：

| 工具声明位置                                                          | 锁文件                                                              | 是否提交                                      |
| --------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------- |
| `mise.toml`                                                           | `mise.lock`                                                         | 是                                            |
| `mise.<env>.toml`，例如 `mise.test.toml`                               | `mise.<env>.lock`                                                   | 是                                            |
| `mise.local.toml`                                                     | `mise.local.lock`                                                   | 否；与 `mise.local.toml` 一起忽略              |
| `mise.<env>.local.toml`                                               | `mise.<env>.local.lock`                                             | No                                           |
| `~/.config/mise/config.toml` 或 `/etc/mise/config.toml`               | 同一目录下的 `mise.lock`，由 `mise lock --global` 创建              | 仅当配置文件保存在仓库中时提交                  |
| monorepo 子项目中设置了 `[monorepo] lockfile = true` 的 `mise.toml`    | monorepo 根目录下同名的锁文件                                     | 是                                            |
| `.nvmrc` 等惯用版本文件                                               | 最近的、所在目录包含该版本文件的 `mise.toml` 对应的锁文件         | 是                                            |
| `.tool-versions`                                                      | None                                                                |                                              |

要仅通过惯用版本文件固定版本，请将 [`lockfile_idiomatic_version_files`](/configuration/settings.html#lockfile_idiomatic_version_files) 设为 `false`。

锁文件位置遵循配置文件所在位置：`.config/mise.toml` 使用 `.config/mise.lock`；`conf.d/` 目录中的文件则共用其父目录中的一个锁文件。

### 环境 {#environment-specific-lockfiles}

设置 `MISE_ENV=test` 时，`mise lock` 会为 `mise.toml` 中的工具写入 `mise.lock`，并为 `mise.test.toml` 中的工具写入 `mise.test.lock`。环境锁文件只包含对应配置声明的工具，因此未设置 `MISE_ENV` 的 CI 作业只依赖 `mise.lock`。升级 `mise.dev.lock` 中的工具不会使这些作业的缓存失效。参见[配置环境](/configuration/environments.html)。

### 本地锁文件 {#local-lockfiles}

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

### 全局锁文件 {#global-lockfiles}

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

接受更新之前，请[查看锁文件差异并演练回滚](/dev-tools/review-lock.html)。你还可以在 GitHub 上[自动发起更新拉取请求](/dev-tools/upgrade-prs.html)（实验性）。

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

### 升级锁定版本 {#bumping-locked-versions}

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

### Upgrade pull requests <Badge type="warning" text="experimental" /> {#upgrade-pull-requests}

`mise upgrade --pr` 会升级项目的工具和依赖，像 `mise lock` 一样在锁文件涵盖的所有平台上重新锁定 `mise.lock`，并根据结果创建 GitHub 拉取请求。只编辑 `mise.toml` 的外部机器人无法更新的内容，mise 也会一并处理，包括每个锁定后端的 URL、校验和、来源证明及附属文件。

```sh
mise settings experimental=true
mise generate github-action --upgrade-pr --write
```

无须额外配置，`mise upgrade --pr` 就会为工具创建一个拉取请求，并为检测到的每个依赖提供程序分别创建一个拉取请求。对于支持按发布时间筛选的提供程序，会等待 7 天再采用新版本（Go、1.97 之前的 Cargo 以及自定义 `run` 提供程序不使用 mise 的发布时间筛选），有破坏性变更的包更新会拆分为独立的拉取请求。可在 `mise.toml` 的 `[upgrade_prs]` 中自定义分组、最短发布时间、自动合并、提交消息和验证任务。

完整指南见[自动更新拉取请求](/dev-tools/upgrade-prs.html)，其中包括[分组](/dev-tools/upgrade-prs.html#split-updates-into-groups)、[令牌和权限](/dev-tools/upgrade-prs.html#tokens-and-permissions)、[变基](/dev-tools/update-automation.html#rebase-a-pull-request)和[单个 PR 模式](/dev-tools/update-automation.html#single-pull-request)。

### 固定锁定版本 {#pinning-a-locked-version}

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

## 在 CI 中使用锁文件 {#use-lockfiles-in-ci}

为构建平台准备锁文件条目，并让 CI 在条目缺失或过期时失败。请参阅[在 CI 中使用锁文件](/dev-tools/lock-ci.html)。

## 后端支持 {#backend-support}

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

mise 会像验证其他校验和一样，在实际下载后将标记的校验和与文件进行比较，但绝不会使用它来复用已缓存的下载。否则 mise-versions 可能决定从[下载缓存](/dev-tools/verify-tools.html#restored-caches)中安装哪个文件。`mise lock` 在锁定时为来源证明检查而对照下载验证的校验和不会带此标记。较旧版本的 mise 会忽略此字段。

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

## 验证已安装工具 {#verify-installed-tools}

检查恢复后的缓存包含哪些内容，再对照锁定的制品验证已安装的工具。请参阅[验证已安装工具](/dev-tools/verify-tools.html)。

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

## 最短发行等待时间 {#minimum-release-age}

即使 `mise.lock` 中记录的版本比 [`minimum_release_age`](/security/release-age.html#minimum-release-age) 所允许的时间更新，仍然可以安装；此限制仅在 mise 选择新版本时生效。npm 和 PyPI 工具解析锁文件未记录的传递依赖时，也会应用此限制。

`mise lock --minimum-release-age <date or duration>` 为单次运行设置截止条件，例如 `90d` 或 `2026-06-01`。它只过滤 `node = "24"` 或 `latest` 等非精确请求，已经记录且仍符合请求的条目会继续保留，因此不会导致降级。

## 故障排查 {#troubleshooting}

### 校验和不匹配 {#regenerating-checksums}

校验和不匹配表示下载内容与锁文件记录的制品不同。请检查错误信息和锁文件中的工具、平台、URL 及后端选项。供应商可能替换了制品，镜像站可能提供了不同内容，或锁文件条目可能对应另一个构建版本。

确认上游有意更改后，只刷新该工具的条目并检查差异：

```sh
mise lock node
git diff -- mise.lock
```

不要为了绕过错误而删除校验和或卸载所有工具。如果新制品并非预期内容，请保留现有锁文件，并在接受新内容前调查该版本发行情况。

### `mise lock` 未找到工具 {#mise-lock-finds-no-tools}

`No tools configured to lock` 表示当前配置根目录没有声明可写入锁文件的工具。如果全局配置中声明了工具，提示信息会说明这一点；请使用 `mise lock --global` 锁定它们。`.tool-versions` 中的工具不会被锁定。参见[工具使用哪个锁文件](#which-lockfile-a-tool-uses)。

### 锁文件冲突 {#lockfile-conflicts}

多个分支更改了相同工具时：

1. 先解决 `mise.toml` 冲突，保留所需的版本请求。
2. 在 `mise.lock` 中为每个冲突条目任选一侧保留，然后运行 `mise lock`，根据合并后的请求重写条目。提交该命令产生的旁文件变更。
3. 运行 `mise install --locked` 和项目检查，然后提交更改。
