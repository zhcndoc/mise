---
description: "为项目配置和环境文件启用绑定内容的信任，拒绝未登记插件，并可选择重新验证来源证明。"
socialDescription: "按需启用 paranoid 防护：配置文件信任、环境文件、插件和来源证明。"
---

# Paranoid 模式

Paranoid 模式会要求 mise 在信任通常会自动加载的内容前先征求你的批准。它分为四类，可全部启用，也可只启用所需类别：

| 类别         | 要求                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `config`     | 每个项目配置文件都需按内容单独批准，包括 CI 中的文件；不自动信任。                           |
| `env_files`  | 批准 `env._.file`、`env._.source` 和 `env_file` 设置所加载的文件。                           |
| `plugins`    | 拒绝通过简写名称安装未登记的社区插件。                                                     |
| `provenance` | 每次安装都重新验证来源证明，并向 GitHub 复核 mise-versions 返回的无结果响应。 |

Paranoid 模式不会沙箱化你批准的命令；参见[沙箱](/sandboxing.html)。

使用 `MISE_PARANOID=1` 可为单条命令启用所有类别，也可为所有命令启用：

```sh
mise settings paranoid=true
```

`mise settings paranoid=false` 会关闭所有类别。也可以指定要启用的类别：

```sh
mise settings paranoid=env_files,plugins
```

```toml
# ~/.config/mise/config.toml
[settings]
paranoid = ["env_files", "plugins"]
```

环境变量 `MISE_PARANOID=config,env_files` 用于选择类别。若名称无效，命令会报错并列出有效类别。[`paranoid`](/configuration/settings.html#paranoid) 设置仅限全局配置使用，项目无法更改。

## 仅批准 dotenv 文件 {#approving-only-env-files}

全局 `find_up` 条目会从当前所在仓库加载 dotenv 文件。若要批准这些文件，但不改变项目配置的信任方式，只需单独启用 `env_files`：

```toml
# ~/.config/mise/config.toml
[settings]
paranoid = ["env_files"]

[env]
_.file = [{ path = ".env", find_up = true }]
```

在包含 `.env` 的仓库中，mise 会拒绝加载该文件，直到你批准其当前内容；每次编辑后都需要重新批准：

```sh
mise trust .env
```

项目配置、CI、插件和来源证明的行为与未启用 paranoid mode 时相同。

## 配置文件 {#config}

`config` 类别会以下列方式改变[常规信任规则](/security.html#configuration-trust)：

- Every config file outside global and system config needs trust, including
  files that normally load without it: `.tool-versions`, idiomatic version files
  such as `.nvmrc`, task files, and a `mise.toml` that only lists tools. The
  exception is `.miserc.toml`, which still loads without trust: it can only
  choose which config files load, and those files need trust.
- Trust is bound to content. `mise trust` stores a hash of the file, and any edit
  makes it untrusted again.
- Each file is trusted on its own. Trusting `mise.toml` does not trust
  `mise.local.toml` beside it, 也不会信任旁边的任务文件或它指定的本地
  [`aqua.registries`](/dev-tools/backends/aqua.html) 文件。请分别运行
  `mise trust <file>` 信任这些文件。
- 信任 `mise.toml` 不会信任其中的任务通过 [`file`](/tasks/toml-tasks.html) 指定的脚本。你仍能运行该任务，但在执行 `mise trust <script>` 前，Shell 补全会跳过该脚本的 `#USAGE` 规范中的命令，例如 `complete run=` 和 `mount`。每次编辑后都需要重新信任。
- `mise run`, `mise install`, `mise exec`, `mise watch` and the `mise daemons`
  start, restart and register commands do not trust the config they load.
- CI 不会使配置自动受信任，`--yes`、`MISE_YES=1` 和 `CI` 也不会代答信任提示。在终端中，mise 仍会询问。你键入的命令不会[自动信任项目](/security.html#typed-in-a-terminal)。
- 指向仓库的 [`[skills]`](/dev-tools/skills.html#declared-skills) 条目必须将 `ref` 设为完整的提交 SHA，让受信任的文件明确指定内容。`path:` 或 `node_modules:` 来源链接到磁盘上的内容，不受此项检查约束。
- Trust is not shared between git worktrees.
- 信任项目不代表批准其 flake 的 `shellHook`。[`mise exec --flake --hook`](/cli/exec.html) 会在终端上显示钩子并请求批准。钩子文本变化时会再次询问，但其调用的脚本或程序变化时不会。未启用此类别时，只要信任项目就可以运行该钩子。
- Trusting a monorepo root trusts only that file. Trust each subproject's config
  separately.

Read each file, then approve it. `mise trust --show` lists the config files from
the current directory up and whether each is trusted:

```sh
mise trust --show
mise trust path/to/mise.toml
```

For unattended runs, review the config and run `mise trust` before the job loads
it.

These stay trusted by path, without a hash, so editing them needs no new
approval:

- configs under [`trusted_config_paths`](/configuration/settings.html#trusted_config_paths)
- global and system config, which is where you turn paranoid mode on

如果同时开启[安全模式](/security.html#safe-mode)，以安全模式为准。项目配置不能运行代码，因此无需信任提示即可加载，也不会标记任何内容为受信任。安全模式不加载 mise 在搜索中发现的环境文件，即使这些文件已获批准。使用绝对路径指定文件时，若启用了 `env_files`，仍需要批准。

### 编程代理 {#coding-agents}

未启用 `config` 类别时，信任与文件路径绑定。编程代理的沙箱通常允许写入工作区，因此代理可以编辑你已经信任的 `mise.toml`，例如添加一条 `[hooks]` 中的 `enter` 命令。会话结束后，即使你从未运行过任务，只要通过 `cd` 进入项目，[`mise activate`](/cli/activate.html) 就会在沙箱之外以你的身份运行该钩子。

如果你在已信任的项目中运行编程代理，请在全局配置中启用 `config` 类别。`add` 会保留你在数组中列出或设为 `true` 的类别：

```sh
mise settings add paranoid config
```

如果 `paranoid` 只是 `"plugins"` 这样的单个名称，`add` 会替换它，因此请改为写出完整列表，例如 `mise settings paranoid=config,plugins`。如果环境中设置了 `MISE_PARANOID`，它会覆盖全局设置，不会追加到其中，因此也请在这里列出所有需要的类别，例如 `MISE_PARANOID=config,plugins`。

即使启用了 `config`，[`trusted_config_paths`](/configuration/settings.html#trusted_config_paths) 涵盖的项目仍按路径受信任，因此请先移除所有涵盖该项目的条目。完成后，修改文件会使其失去信任，`mise hook-env` 和 `mise run` 会拒绝加载它，直到你阅读文件并运行 `mise trust`。即使只修改 `[tools]`，也需要重新批准，因为信任与整个文件绑定。还可以在代理沙箱中将 `mise.toml` 和 `mise.local.toml` 设为只读，作为补充措施。

### Remote includes

A remote [`include`](/configuration.html#include) must be pinned to a full
lowercase commit sha (`?ref=` followed by 40 or 64 hex digits) or to an OCI
digest (`@sha256:` followed by 64 lowercase hex digits), so that the hash of the
trusted file covers what it pulls in. A branch, a tag or a missing ref fails to
load:

```toml
include = [
  "git::https://github.com/myorg/platform.git//mise.toml?ref=0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c",
]
```

同一规则也适用于项目配置中的远程任务来源，即使用 URL 的任务 `file` 和 [`task_config.includes`](/tasks/task-configuration.html#task_config.includes) 的远程条目。任务 `file` 只能用包含提交 SHA 的 `git::` URL 固定，因此 `https://` 文件无法加载。远程包含项可以是含提交 SHA 的 `git::` URL，或含摘要的 `oci::` 引用。`zip::` 包含项未固定内容，无法加载。全局和系统配置按路径受信任，其远程任务来源无需固定。

## 环境文件 {#environment-files}

启用 `env_files` 类别后，[`env._.file`](/environments/#env-file) 加载的文件和 [`env._.source`](/environments/#env-source) 运行的脚本需要单独获得信任，因为一次修改就会改变每条命令的环境。信任与现有文件的内容绑定。批准前会报错并列出路径，不会打印文件中的值。编辑后需重新授予信任：

```sh
mise trust
```

不带路径的 `mise trust` 会信任最近的未受信任配置及其读取的所有环境文件和脚本，编辑后可重新运行。`mise trust .env` 仅信任该文件。当 `env_files` 开启且 `config` 关闭时，指定的文件如果采用 mise 本身的配置文件名（例如 `mise.toml`、`.tool-versions` 或 `.mise/conf.d/*.toml`），或者由 `MISE_OVERRIDE_CONFIG_FILENAMES` 或 `MISE_OVERRIDE_TOOL_VERSIONS_FILENAMES` 环境变量指定名称，就会信任其项目。仅由 `.miserc.toml` 添加的名称不计入，因为项目的 `.miserc.toml` 会在任何配置获得信任前加载。

此规则涵盖所有 `_.file` 格式、`_.source` 脚本和 [`env_file`](/configuration/settings.html#env_file) 找到的文件。它也涵盖全局 `find_up = true` 条目或通配模式在仓库中找到的文件，以及全局条目通过模板或 `$VAR` 访问的文件，例如 <span v-pre>`{{cwd}}/.env`</span>。如果全局 `_.file` 或 `_.source` 条目直接指定你选择的单个文件，且未使用通配模式、模板或 `$VAR`，则不受此规则限制。

无论是否开启 `config`，批准都与文件内容绑定。此次批准只授予环境文件用途。如果之后通过符号链接、取代原文件的目录或文件名设置，将同一路径作为配置加载，仍需按普通配置授予信任。

mise 2026.11.14 及更早版本使用相同格式保存环境文件批准和启用 `config` 时的配置信任。升级后，mise 无法区分二者，只将旧记录视为环境文件批准。对于启用 `config` 时信任的配置，mise 会再次询问。回答提示或运行 `mise trust` 即可恢复该配置的信任记录。在关闭 `config` 时授予信任的配置不受影响。

如果想在文件变更后仍直接加载，可将其放入 [`trusted_config_paths`](/configuration/settings.html#trusted_config_paths) 覆盖的目录。与其他按路径保留信任的设置一样，它只能全局设置，项目无法自行豁免文件。

## 社区插件 {#plugins}

普通模式下，通过简称安装社区插件会要求确认。开启 `plugins` 类别后，mise 会拒绝此类安装。这里仍可通过 `--yes`、`MISE_YES=1`、CI 或 `--force` 允许安装，配置信任采用不同规则。

如果短名称的 URL 与 mise 注册表中的 asdf 或 vfox 插件匹配，或该插件位于 GitHub 的 `mise-plugins` 组织下，则会信任这个短名称。注册表只列出托管在 `jdx` 或 `mise-plugins` 下的 asdf 插件，因此不会以此方式信任第三方 asdf 插件。要安装其他插件，请将其完整 Git URL 传给 `mise plugins install`，或将其列在 `[plugins]` 中并运行 `mise install`。指定 URL 表明你信任该来源：

```sh
mise plugins install example https://github.com/example/asdf-example
```

## 重新验证来源证明 {#provenance}

`provenance` 类别会启用 [`locked_verify_provenance`](/configuration/settings.html#locked_verify_provenance)。每次安装都会重新运行后端支持的来源证明检查，例如 SLSA、Cosign、Minisign 和 GitHub attestations，而不是复用 [`mise.lock`](/dev-tools/mise-lock.html#provenance-and-security) 中记录的结果。此操作可能需要网络连接，不会增加后端不支持的检查，也不会重新检查已安装的工具。

该类别还会收紧另外两项检查：

- 对 `npm:` 工具，即使 [`npm.provenance`](/configuration/settings.html#npm.provenance) 为 `false`，仍会验证 Sigstore 来源证明。无法验证的安装会失败，例如使用内嵌 aube 以外的包管理器安装，或安装仅靠 `checksum` 选项固定的本地归档。详见 [npm 来源证明](/dev-tools/backends/npm.html#provenance)。
- [下载缓存](/configuration/settings.html#download_cache)只保留和复用有固定校验和的下载，因为只有这些下载会在完成后验证。

## 来自 mise-versions 的证明

mise asks [mise-versions](/configuration/settings.html#use_versions_host)
whether a public GitHub release artifact has GitHub attestations, so installs do
not spend your GitHub API rate limit. mise verifies any attestation it returns
and requires it to name the artifact's repository, so mise-versions cannot vouch
for an artifact. It can, however, answer that an artifact has none. Normal mode
accepts that answer, and a lockfile written afterwards records no provenance.

`provenance` 类别会在跳过验证前，通过 GitHub 确认“无 attestation”的结果。每个没有 attestations 的资源文件会额外消耗一次 GitHub API 请求。

如果 mise 注册表要求某个发行版具备证明，两种模式都不会接受「none」：使用 `github:` 后端，或配方声明了证明的 `aqua:` 后端，且版本不早于相应后端的 [`attestations_since`](/contributing/registry.html#required-attestations) 版本。`github:` 工具可使用自身的 [`attestations_since`](/dev-tools/backends/github.html#attestations-since) 选项提出同样的要求。缺少证明会使安装和 `mise lock` 失败。仅以数字标识版本的发行版（`v0.72`）会按数字比较，`nightly` 等渠道或引用不参与比较，因而不受影响。

In either mode, when mise-versions fails to answer (a timeout, a lost
connection, or a `429` or `5xx` response), mise asks GitHub's attestation API
instead and verifies what GitHub returns the same way.
[`provenance_api_failures_fatal`](/configuration/settings.html#provenance_api_failures_fatal)
then decides what happens if GitHub fails too.

## mise-versions 的发行版列表 {#release-lists-from-mise-versions}

GitHub 上的 [packslip](/dev-tools/packslip-verification.html) 项目可以通过签名的发行版列表撤回发行版，mise 会先向 mise-versions 请求该列表。mise 会验证返回的列表，但仓库没有列表这一响应没有签名，没有列表的项目也不会撤回版本。普通模式会接受这一响应。

`provenance` 类别会直接向 GitHub 查询该列表，并采用 GitHub 的响应。如果有列表，就验证并应用它，`404` 则确认没有列表。无法读取 GitHub 时，命令会失败。每条命令会对每个项目向 `raw.githubusercontent.com` 发出一次请求。
