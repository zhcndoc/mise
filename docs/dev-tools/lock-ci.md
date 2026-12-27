---
description: "为构建平台准备锁文件条目，并让 CI 在条目缺失或过期时失败。"
---

# 在 CI 中使用锁文件 {#use-lockfiles-in-ci}

为构建平台准备锁文件条目，并让 CI 在条目缺失或过期时失败。

**本地安装成功，但在执行器上失败。**在检出后失败的步骤中运行 `mise config`。如果缺少预期的项目文件，请修正工作目录。否则，将[锁文件条目](#checking-the-lockfile)与执行器的平台对照。修复[缺失的条目或 URL](/errors.html#not-in-lockfile)后，在该执行器上重试 `mise install --locked`。

## 严格锁文件模式 {#strict-lockfile-mode}

如果锁文件中没有匹配条目，`mise install --locked` 会直接失败而不会解析版本，因此可在 CI 中发现不完整的锁文件：

```sh
mise install --locked
MISE_LOCKED=1 mise install   # the same, set through the environment
```

对于记录下载 URL 的后端，条目还需包含当前平台的 URL。对于不记录 URL 的后端，只需锁定版本。[后端支持](/dev-tools/mise-lock.html#backend-support)列出了两类后端。使用格式版本 2 或更新的锁文件时，npm 和 PyPI 工具还需[依赖图](/dev-tools/mise-lock.html#dependency-graphs)。

每个 URL 都需要校验和，否则 mise 会在下载前失败，并指出工具、平台和 URL。`mise lock` 会补记缺失的校验和。若发行版未提供校验和，就会下载制品并计算哈希值。如果发行版声明了校验和文件（例如 `aqua:` 配方指定的文件），但无法下载该文件，或文件未列出相应制品，`mise lock` 的行为取决于它是否验证了该制品的签名或证明。如果已验证，两种模式都会记录该制品的校验和。如果未验证，生成模式会对该平台报错，不会对下载内容计算哈希值，因为 `mise install` 也会拒绝该制品。合并模式则会继续执行，不添加校验和。手动编写的条目或通过 [`lockfile_mode = "merge"`](/configuration/settings.html#lockfile_mode) 生成的条目可能缺少校验和，合并模式不强制要求提供。将 [`locked_require_checksum`](/configuration/settings.html#locked_require_checksum) 设为 `false` 仍可安装此类条目：

```sh
MISE_LOCKED_REQUIRE_CHECKSUM=0 mise install --locked
```

To make locked mode your personal default, set
[`locked = true`](/configuration/settings.html#locked) in your global config.
Locked mode reads the lockfile, so it fails when `lockfile = false`.

### Locking selected scopes

默认情况下，`--locked`、`MISE_LOCKED=1` 和 `locked = true` 会应用于项目、用户全局和系统配置中的工具。若某些配置范围有意使用滚动版本或由发行版管理的工具，可通过 [`locked_scopes`](/configuration/settings.html#locked_scopes) 将其排除：

```toml [~/.config/mise/config.toml]
[settings]
locked = true
locked_scopes = ["project"]
```

有效范围为 `project`、`global` 和 `system`。通过命令行或环境变量指定的工具仍会锁定，因为它们不属于某个配置范围。[已声明的技能](/dev-tools/skills.html#declared-skills)遵从声明它们的配置范围。排除某个范围会放宽该范围的锁定模式，但 mise 仍会使用其中现有的锁文件。如果应该锁定全局工具但锁文件没有对应条目，请运行 `mise lock --global`。对于从独立父项目继承的工具，请在该父目录运行 `mise lock`。例如，若 `~/work/mise.toml` 提供 Node，而 `~/work/app/mise.toml` 提供 Go，请锁定两个根目录。

`locked_scopes` 只能全局设置，因此项目无法放宽你的锁定模式策略。

### Locking one configuration root

若只要求某个配置根目录中的工具具有锁定条目，请改为设置 `tool_config.locked`：

```toml [mise.toml]
[tool_config]
locked = true

[tools]
node = "24"
```

该策略涵盖此根目录中所有配置（例如 `mise.toml` 和 `mise.local.toml`）声明的工具，分别对照各自的锁文件进行检查，也涵盖这些配置中[已声明的技能](/dev-tools/skills.html#declared-skills)。从全局配置或父级配置根目录继承的工具仍遵循各自的策略。即使 `locked_scopes` 排除了该作用域，此策略仍会生效。

与锁定模式相同，安装或运行工具时不会更新该根目录的锁文件。可以运行 `mise lock` 记录新版本或新平台并清理已移除工具的条目，也可以用 `mise upgrade` 更新版本。如果多个配置根目录共享锁文件，例如 monorepo 的锁文件，只有所有写入它的根目录都设置了 `tool_config.locked` 时，安装才不更新该文件。否则安装仍会更新它，但不会写入已锁定根目录固定的新版本。

### Preparing platform entries

For backends that record URLs, add entries for every platform that installs the
tools:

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

提交 `mise.lock`；如果 mise 为[依赖关系图](/dev-tools/mise-lock.html#dependency-graphs)创建了 `.mise/locks/`，也一并提交。然后运行：

```sh
mise install --locked
```

仓库中存在 `mise.lock` 时，`jdx/mise-action` 会自动添加 `--locked`。在 Dockerfile 中，应在运行 `mise install` 前与 `mise.toml` 一起复制 `mise.lock`；若锁文件记录了依赖关系图，也要复制 `.mise/locks/`。详见 [Docker](/mise-cookbook/docker.html#installing-project-tools)。

完整工作流示例见[持续集成](/continuous-integration.html)。

### 检查锁文件 {#checking-the-lockfile}

当 `mise.lock` 与 `mise.toml` 的请求不同步时，`mise lock --check` 会失败。只改动其中一个文件的拉取请求会在 CI 阶段失败，无需等到安装。该命令以[离线](/configuration/settings.html#offline)模式运行，只读取锁文件，不写入任何内容。对于配置中的每个工具（包括任务声明的工具及锁文件列出的[工具桩](/dev-tools/tool-stubs.html)），它会检查 `mise lock` 要锁定的每个平台，报告会被 `mise install --locked` 拒绝的情况：

- 请求没有匹配的锁定版本，例如 `node = "26"`，但 `mise.lock` 仍为 24.11.0（更新机器人只改了 `mise.toml`）
- 平台条目没有下载 URL、校验和格式错误、缺少 GitHub 工具通过 `additional_asset_patterns` 下载的附加构件，或在 [`locked_require_checksum`](/configuration/settings.html#locked_require_checksum) 生效时缺少校验和
- 锁定安装所需的[依赖图](/dev-tools/mise-lock.html#dependency-graphs)未被锁文件记录，或附属文件缺失、被编辑，或描述的软件包与锁定的软件包不同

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

每个平台的条目也会显示生成锁文件时记录的[来源证明](/dev-tools/mise-lock.html#provenance-and-security)类型（`minisign`、`cosign`、`slsa` 或 `github-attestations`），或显示 `checksum only`、`none`。这是 `mise lock` 验证过的内容。如果条目同时记录校验和与来源证明，锁定安装可能只检查校验和，除非已设置 [`locked_verify_provenance`](/configuration/settings.html#locked_verify_provenance)。该信息只供参考，不影响检查结果。

平台按[准备平台条目](/dev-tools/lock-ci.html#preparing-platform-entries)所述方式选择，传入 `--platform` 可改选其他平台。每个平台都按该平台锁定安装所用的条目检查。因此，`core:swift` 等为每种 Linux 发行版分别锁定的工具会按发行版检查。带有按平台设置的 `asset_pattern` 的工具，也会按相应平台的锁定条目检查，即使当前平台没有该选项。`pipx` 工具选用的 Python 会随工具一并检查。

如果工具没有某个平台的构建，但 `mise lock` 已将平台列在条目的 [`unsupported_platforms`](/dev-tools/mise-lock-reference.html#tool-entry-fields) 中，而且你也未通过 `--platform` 或 `lockfile_platforms` 显式指定，则检查通过。显式指定的平台会报 `has no build for platform`。可以将工具的 `os` 选项设为支持的平台以跳过其余平台。其他原因造成的平台条目缺失（例如 `mise lock` 下载失败）会导致检查失败。

与锁定安装一样，检查仅覆盖 [`locked_scopes`](/configuration/settings.html#locked_scopes) 中的范围以及受 `tool_config.locked` 约束的工具，全局覆盖配置不在范围内。`--json` 为每个平台条目打印一个对象，包含 `provenance` 和 `problems`，出现任何问题时仍会以非零状态码退出。

远程[任务引入文件](/tasks/task-discovery.html#remote-git-includes)（`git::`、`oci::` 和 `zip::`）从缓存副本读取，因此检查会涵盖这些任务声明的工具。对于从未获取过的远程文件，mise 会发出警告并跳过，因为获取它需要网络请求。设置 [`task.remote_no_cache`](/configuration/settings.html#task.remote_no_cache) 后，所有远程引入文件都会被跳过。在 CI 等全新检出环境中，请先运行 `mise tasks ls --all` 缓存这些文件。在设置了 `[monorepo] lockfile = true` 的 [monorepo](/tasks/monorepo.html) 中，`--all` 还会获取同级项目的引入文件，检查时也会读取它们。远程配置的[引入文件](/configuration.html#include)同样从缓存副本读取，但若从未获取过，检查会失败。与 `mise lock` 一样，指定未配置的工具也会失败。

返回[锁文件指南](/dev-tools/mise-lock.html)。
