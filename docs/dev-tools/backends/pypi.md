---
description: "从 PyPI 或 Git 安装 Python 命令行应用，每个应用都使用隔离环境。"
---

# PyPI 后端 {#pypi-backend}

`pypi` 后端会从 PyPI 或 Git 仓库安装 Python 命令行应用，每个应用都使用独立虚拟环境和依赖。
它通过 uv 安装；uv 不可用时则使用 pipx。应用所需的 NumPy、requests 等库应放在由 uv 或 pip
管理的项目环境中。

`pipx:` 是此后端的另一种名称：`pipx:black` 和 `pypi:black` 安装的是同一个软件包。参阅
[`pipx:` 兼容性](#compatibility-with-pipx)。

## 前置条件 {#requirements}

<span id="dependencies"></span>

Install uv, or pipx. Add Python as well: pipx needs one to run, and installs
from a [dependency graph](#dependency-locking) need an installed interpreter
rather than one uv downloads. 未配置解释器时，mise 会仅按版本安装；如果传入 `--locked`，则会失败。When `uv`, `pipx` or `python` is in your config,
mise installs it before your Python tools. The [`with`](#with),
[`expose`](#expose) and [`dependency_prereleases`](/dev-tools/backends/pypi.html#dependency-prereleases)
选项需要 uv。

## 用法 {#usage}

<span id="quick-start"></span>
<span id="project-configuration"></span>

在当前项目中安装 uv、Python 和 Black：

```sh
mise use python@3.14 uv pypi:black
mise exec -- black --version
```

这会将以下内容写入 `mise.toml`。若要写入全局配置，请在 `mise use` 后添加 `-g`。

```toml
[tools]
python = "3.14"
uv = "latest"
"pypi:black" = "latest"
```

如果 `mise.lock` 记录了工具的完整依赖关系图（参阅[依赖锁定](#dependency-locking)），mise 会
使用 `uv sync --frozen` 安装。否则锁文件只记录工具版本，即“仅锁定版本”安装；mise 会运行
`uv tool install`，uv 不可用时则运行 `pipx install`。若要自行选择 pipx，请参阅
[使用 pipx 代替 uv](#using-pipx)。

## 软件包源 {#supported-pipx-syntax}

PyPI 软件包使用 `pypi:black`；其 GitHub 仓库使用 `pypi:psf/black`。两种来源的发布版本和安装
要求可能不同。

| 源                      | 示例                                             |
| ------------------------ | ----------------------------------------------------- |
| PyPI 最新版本           | `pypi:black`                                    |
| PyPI 特定版本           | `pypi:black@24.3.0`                             |
| GitHub 最新发行版       | `pypi:psf/black`                                |
| GitHub 特定发行版       | `pypi:psf/black@24.3.0`                         |
| Git 仓库                | `pypi:git+https://github.com/psf/black.git`     |
| Git 分支                | `pypi:git+https://github.com/psf/black.git@main` |
| Git 子目录              | `pypi:git+https://github.com/o/repo#subdirectory=cli` |

不支持其他形式，包括直接使用 HTTPS 压缩包 URL。

项目配置中的 `http(s)` Git URL 若不在 github.com、gitlab.com 或 bitbucket.org 上，就需要[信任](/security.html#what-needs-trust)，因为 Git 获取时会使用该主机的凭据助手和 `~/.netrc` 登录凭据。

对于 GitHub 来源，`latest` 会选择最新的 GitHub 发行版；仅当仓库没有发行版时才会从默认分支
安装。对于其他 Git URL，`latest` 会将默认分支的 HEAD 解析为提交。也可以明确指定分支、标签或
提交。

在项目配置中，如果版本可能是提交 ID 或拉取请求的引用，就需要[信任](/security.html#git-refs)，因为它可能指向从未有人在该仓库中发布的代码。

### Monorepo 子目录 {#git-subdirectory}

若软件包位于 Git 仓库的子目录中，可添加与 pip 和 uv 相同的 `#subdirectory=` 片段。`.git`
后缀可省略，GitHub 简写形式也支持此片段：

```sh
mise use 'pypi:git+https://github.com/runpantheon/ltui#subdirectory=ltui@main'
mise use 'pypi:runpantheon/ltui#subdirectory=jtui@main'
```

请为参数加引号，避免 Shell 对 `#` 作特殊处理。该片段是工具名称的一部分，因此每个子目录都算作
独立工具，版本仍写在 `@` 后。其他片段键会原样传递，但 mise 会将工具名中的 `[...]` 解析为工具
选项；请使用 [`extras`](#extras) 选项，而不是 `#egg=pkg[extra]`。

版本信息取自整个仓库，因此即使该子目录在某个标签中尚不存在，`latest` 仍会选择最新发行版。
如果仓库的发行版本早于该子目录，请固定分支或提交。使用 [`extras`](#extras) 时，mise 会根据
子目录推测发行包名称；若名称不同，请设置 [`package_name`](/dev-tools/backends/pypi.html#package-name)。

## 锁定依赖项 {#dependency-locking}

使用 uv 0.12.10 或更高版本时，`mise lock` 会记录每个工具的完整依赖关系图，包括 wheel 哈希及
Python 和平台标记；`mise install --locked` 会直接重放该关系图，不再重新解析。请创建锁文件或
升级仅锁定版本的锁文件，然后安装：

```sh
mise lock --upgrade
mise install --locked
```

请将 `mise.lock` 与各工具的旁文件目录一并提交；目录中包含原生的 `pyproject.toml` 和
`uv.lock`。详见[依赖关系图](/dev-tools/mise-lock.html#dependency-graphs)。已有锁文件会继续使用
仅锁定版本的安装方式，直到你将其升级。

`mise lock` 不安装 uv。需要生成依赖图但找不到 uv 时，行为取决于配置。若已将 uv 配置为工具但尚未安装，`mise lock` 会失败并保留锁文件原状，请先运行 `mise install uv`。如果没有将 uv 配置为工具，在 `PATH` 中也找不到它，`mise lock` 会发出警告，只记录版本。其他工具的 `depends = ["uv"]` 条目不视为配置了 uv：它只指定安装顺序。已经记录且仍然有效的依赖图无需 uv 即可复用。

### 更新依赖 {#updating-dependencies}

普通的 `mise lock` 会复用已记录的依赖关系图。若工具本身的版本未变，但要更新其依赖：

```sh
mise lock --bump pypi:black
```

设置[最低发布时长](#minimum-release-age)后，uv 会将解析时使用的截止时间写入 `uv.lock`（`exclude-newer`）。如果 `--bump` 再次选中同一组包，mise 会保留已有的依赖图及其截止时间。因此，只有依赖变更时，`mise.lock` 和附属文件才会变更。

也可以使用 uv 检查或编辑旁文件。以下示例针对默认旁文件布局中锁定为 Black 24.10.0 的工具：

```sh
uv tree --project .mise/locks/pypi-black/24.10.0
uv lock --project .mise/locks/pypi-black/24.10.0 --upgrade-package click
mise lock
```

编辑旁文件后，请先运行 `mise lock` 接受其新摘要，再使用 `mise install --locked`。

### 要求和限制 {#requirements-and-limitations}

依赖关系图要求目标 Python 版本和平台上的每个依赖项都有已发布的 wheel。`mise lock` 和锁定安装
不会构建源代码分发包；若无法生成只含 wheel 的依赖关系图，普通的 `mise install` 会退回到仅锁定
版本的 uv 安装。

Git 来源和 pipx 安装始终只锁定版本；pipx 也无法重放 uv 生成的依赖关系图。`uvx_args` 和
`pipx_args` 无法写入锁文件：普通的 `mise install` 会退回到仅锁定版本的方式，而 `mise lock` 会
拒绝这些参数。请改用与工具一同锁定的 [`with`](#with)、[`expose`](#expose) 和
[`dependency_prereleases`](/dev-tools/backends/pypi.html#dependency-prereleases)，并直接配置
[Python](#choosing-python) 和[注册表 URL](#registry-url)。

`mise lock` 无需先安装所选解释器，即可根据软件包元数据解析依赖关系图。如果 mise 已安装所选 Python，则会使用该版本解析，无论它是否在 `PATH` 中；如果某个工具指定的 `python` 尚未安装，uv 可能会下载该版本用于解析，除非设置了 [`offline`](/configuration/settings.html#offline)。通过依赖关系图安装时，会使用 mise 选定的 Python，不会再下载其他版本。使用格式 2 或更高版本锁文件进行锁定安装时，如果缺少该工具的依赖关系图就会失败；请运行 `mise lock` 创建图。

依赖关系图覆盖所有已锁定要求支持的 Python 版本范围（从 Python 3.8 起），并保留每个已发布的
wheel 平台，因此旁文件可能较大。锁定安装会复用 uv 的制品缓存。不同的依赖关系图和 Python
解释器会使用独立安装目录；`mise ls` 仍显示软件包版本。

## 私有索引 {#private-indexes}

<span id="private-indexes-and-release-age"></span>

若要为所有工具使用其他索引，请设置 [`pypi.registry_url`](/dev-tools/backends/pypi.html#pypi.registry_url)。mise 会从该索引列出版本，并将其 simple 索引传给 uv 和 pip 用于安装。每个工具的 [`registry_url`](#registry-url) 选项可单独为该工具指定列出版本、锁定依赖和安装时使用的索引。仅提供 simple 接口的索引必须在所选发行版的 wheel 链接上提供 `data-requires-python` 元数据。请将注册表凭据保存在安装器环境或凭据提供程序中。包含凭据或查询字符串的 URL 无法记录到锁文件中。如果 `uvx_args` 或 `pipx_args` 中的 URL 确实包含凭据，锁文件会在移除凭据后记录这些选项。

如果索引通过密钥环进行身份验证，请在 URL 中填写用户名，省略密码，并将 [`pypi.keyring_provider`](/dev-tools/backends/pypi.html#pypi.keyring_provider) 设为 `subprocess`，使 mise 自己列出版本和锁定时像 uv 一样从 `keyring get` 读取密码。通过 uv 安装工具时，mise 也会启用 uv 的密钥环提供程序：

```toml
[settings.pypi]
keyring_provider = "subprocess"
registry_url = "https://VssSessionToken@pkgs.dev.azure.com/org/project/_packaging/feed/pypi/simple/{}/"
```

如果索引是每次读取都要登录的镜像，且登录信息应来自钥匙串或辅助程序而非文件，请在全局配置中为该主机添加 HTTP Basic 条目：

```toml [~/.config/mise/config.toml]
[settings.pypi]
registry_url = "https://artifacts.example.com/api/pypi/pypi/simple/{}/"

[settings.http.credentials."artifacts.example.com"]
command = "my-token-helper"   # prints `user:password`
scheme = "basic"
```

mise 自行列出版本时会发送这些凭据，并且在安装和运行 `mise lock` 时只在 uv 的环境中将它们作为索引 URL 的用户名和密码传给 uv。工具 [`indexes`](#indexes-and-sources) 选项中的索引则通过 `UV_INDEX_<NAME>_USERNAME` 和 `UV_INDEX_<NAME>_PASSWORD` 接收凭据。uv 只能接收 HTTP Basic 凭据，因此 `bearer` 凭据会用于 mise 自身的请求，不会传给 uv。参见 [`http.credentials`](/configuration/settings.html#http.credentials)。

## Minimum release age

mise 解析依赖关系图时， [`minimum_release_age`](/configuration/settings.html#minimum_release_age) 会筛选该工具的依赖项；
重放已有依赖关系图时则不会筛选。对于仅锁定版本的安装，mise 会向 uv 传递 `--exclude-newer`
（需 uv 0.2.22 或更新版本），或通过 pipx 向 pip 传递 `--uploaded-prior-to`。

上传时间在索引协议中是可选项，许多自托管注册表并不提供。mise 允许使用无法确定发布日期的版本，因此如果工具自身的发行版没有上传时间，`mise lock` 会在传给 uv 的时间限制中豁免这个包（`--exclude-newer-package <name>=false`）。有日期的发行版和工具依赖仍受时间限制，uv 会排除没有上传时间的依赖。如果因此无法锁定依赖图，mise 会发出警告，仅保留版本条目。要锁定依赖图，请为工具设置 `minimum_release_age = "0s"`。使用 uv 0.9.25 或更高版本时，从工具自身的 [`registry_url`](#registry-url) 仅按版本安装也会以相同方式豁免没有日期的发行版。

通过全局 [`pypi.registry_url`](/configuration/settings.html#pypi.registry_url) 指定的索引，即使仅按版本安装也不会豁免检查。这时 uv 会报告不存在该版本，mise 还会指出索引未提供上传时间。可为该工具设置 `minimum_release_age = "0s"`，跳过发布时长检查再安装：

```toml [mise.toml]
[tools]
"pypi:my-tool" = { version = "latest", minimum_release_age = "0s" }
```

uv 对包的豁免不区分索引来源。因此，当某个工具获得豁免时，`mise lock` 和仅按版本安装都会先搜索工具的注册表，再搜索 `UV_INDEX`、`UV_EXTRA_INDEX_URL` 以及安装时 `uv.toml` 中的索引。如果注册表和其中某个索引都托管了该包，就会从注册表获取。

豁免依据的是版本列表，而该列表不包含其他索引的信息。通过 [`sources`](#indexes-and-sources) 固定到其他索引的工具仍受时间限制。这类工具只能根据依赖图安装，无法通过仅含版本的条目安装，因此如果该索引不提供上传时间，请在索引上设置 `exclude-newer = false`。对于配置了多个版本的工具，`mise lock` 从首个条目的注册表读取列表，因此后续条目若使用不同的 `registry_url`，也仍受时间限制。

## Choosing Python

在 mise 中配置解释器：

```toml
[tools]
python = "3.14"
uv = "0.12.10"
"pypi:black" = "latest"
```

依赖图锁定安装会使用 mise 配置的 Python；若 mise 未管理 Python，则使用 `PATH` 中找到的第一个
版本。对于 uv 的仅锁定版本安装，如果 mise 管理了 Python，它会向 `uv tool install` 传递
`--python <mise python>`，避免工具环境依赖 uv 自行下载的 Python；如需选择其他版本，可在
[`uvx_args`](/dev-tools/backends/pypi.html#uvx-args) 中传入自己的 `--python`。pipx 使用自身的默认解释器；
若要指定版本，请在 [`pipx_args`](/dev-tools/backends/pypi.html#pipx-args) 中传入 `--python`。

若要让某个工具独立于默认 Python，请将其 `python` 选项设为 CPython 的数字次版本或确切的补丁版本。mise 会解析并安装该运行时，作为工具的私有依赖。此 Python 不会加入 shell 的已激活工具。选中的运行时会作为普通 `python` 条目记录到相同范围的锁文件。使用锁定安装前，请先提交更新后的锁文件。

```toml
[tools]
"pypi:black" = { version = "latest", python = "3.12" }
"pypi:ruff" = { version = "latest", python = "3.12.12" }
```

此选择器同时适用于 uv 和 pipx 安装，也会将依赖关系图限定为所选运行时能够满足的 Python 版本范围。它不能与 `uvx_args` 或 `pipx_args` 中的 `--python` 或 `-p` 组合使用。

## Python upgrades

使用 [`mise upgrade`](/cli/upgrade.html) 升级 `python` 时，mise 会自动重新安装所有已安装的 PyPI 工具。
在 Unix 上，未使用依赖关系图安装的工具会通过 Python 次版本路径（例如 `.../python/3.14/bin/python`）
调用 mise 管理的 Python，因此升级补丁版本无需重新安装即可继续工作。使用依赖图锁定的安装，以及
通过其他方式进行的次版本升级，则需要手动重新安装：

```sh
mise install --force pypi:black
mise exec -- black --version
```

重新安装前请确认当前使用的 Python：解释器被移除或更改后，工具环境及其原生扩展将无法继续工作。

## 使用 pipx 代替 uv {#using-pipx}

若要使用 pipx 安装工具，请添加 Python 和 pipx，并为该工具关闭 uv：

```toml
[tools]
python = "3.14"
pipx = "latest"
"pypi:black" = { version = "latest", uvx = false }
```

若要对所有 Python 工具使用 pipx，请设置 [`pypi.uvx = false`](/dev-tools/backends/pypi.html#pypi.uvx)。pipx
安装只锁定版本；`with`、`expose` 和 `dependency_prereleases` 则需要 uv。如果注册表短名称设置了
其中一项（例如 `ansible` 会设置 `expose`），请将其设为空值以清除。显式标识符（如
`pypi:ansible`）不会继承注册表选项，因此这只适用于短名称：

```toml
[tools]
ansible = { version = "latest", uvx = false, expose = [], pipx_args = "--include-deps" }
```

### pipx 要求的权限 {#permissions-pipx-requires}

在 Linux 和 macOS 上，pipx 可能拒绝使用组或其他用户可写入的目录，包括安装目录的任一上级目录。Ubuntu 默认的 umask 值 `002` 就会创建这样的目录。mise 运行 pipx 时会将组和其他用户的写入权限位加入你的 umask，并移除工具自身安装目录上的这些写入权限。它不会修改其他工具共用的目录，因此如果 pipx 拒绝使用某个共享目录，请自行移除相应权限，例如：

```bash
chmod g-w,o-w ~/.local/share/mise ~/.local/share/mise/installs
```

安装失败时，mise 会列出组或其他用户可写入的父目录。

### Compatibility with `pipx:`

`pipx:` 前缀仍然有效，已有配置无需更改。不过，对 mise 来说，`pypi:black` 和 `pipx:black` 是
两个不同的工具：切换前缀会单独安装一份副本，并新增独立的锁文件条目。mise 会在输出和锁文件中
保留显式指定的 `pipx:` 名称。

`uvx` 和 `uvx_args` 这两个选项名称用于控制通过 uv 进行的安装；它们并不表示 mise 会运行
`uvx` 命令。

## 工具选项 {#tool-options}

可在 `[tools]` 中的工具条目上设置这些选项，也可以像
`'pypi:psf/black[extras=jupyter]@latest'` 这样直接写在工具标识中。所有后端通用的选项请参阅
[工具选项](/dev-tools/tool-options.html)。

| 选项                     | 安装器                    |
| ------------------------ | ------------------------- |
| `registry_url`           | uv and pipx               |
| `registry_index` | 锁定和通过 uv 安装 |
| `install_env`            | uv and pipx               |
| `extras`                 | uv and pipx               |
| `package_name`           | uv and pipx               |
| `with`                   | uv                        |
| `expose`                 | uv 0.8.5 或更新版本       |
| `dependency_prereleases` | uv                        |
| `indexes` | uv、依赖图 |
| `sources` | uv、依赖图 |
| `python`                 | uv 和 pipx                |
| `uvx_args`               | uv，仅锁定版本的安装      |
| `uvx`                    | 设为 `false` 时选择 pipx  |
| `pipx_args`              | pipx                      |

### `registry_url` {#registry-url}

设置此工具的来源注册表 URL，mise 会从中列出版本、锁定依赖并安装工具。请使用 `{}` 作为包名的占位符。此选项会覆盖该工具的 [`pypi.registry_url`](/dev-tools/backends/pypi.html#pypi.registry_url) 设置。

为工具配置多个版本时，会从首个条目的注册表列出版本。各版本使用自身条目的 `registry_url` 锁定和安装，未设置时则使用首个条目的值。采用首个条目注册表的条目还会继承其 `registry_index`，除非自行设置。因此，如果首个条目使用 `priority`，后续两个选项都未设置的条目可能从 PyPI 获取依赖。要避免这种情况，请为其设置 `registry_index = "default"`。

```toml
[tools]
"pypi:my-tool" = { version = "latest", registry_url = "https://packages.example.com/simple/{}/" }
```

mise 从此 URL 推导出供 uv 和 pip 解析依赖的索引。该索引默认替换 PyPI，因此工具的所有依赖都必须来自这个注册表，适合完整的 PyPI 镜像。如果注册表只托管自己的包，就无法满足这一要求。请设置 [`registry_index`](#registry-index)，让其余依赖来自 PyPI。

“替换 PyPI”仅指默认索引。uv 仍会先搜索环境或 `install_env` 中 `UV_INDEX` 和 `UV_EXTRA_INDEX_URL` 指定的索引，再搜索注册表。安装时还会搜索用户级 `uv.toml` 中的索引。pip 同样仍会使用 `PIP_EXTRA_INDEX_URL` 和 `pip.conf` 中的 `extra-index-url`。如果要求所有包都来自该注册表，请移除这些设置。唯一的例外是被 mise 豁免了[时间限制](#minimum-release-age)的发行版，uv 会先搜索注册表。

仅按版本安装时，只有 `uvx_args`（使用 pipx 时为 `pipx_args`）为空才会使用该注册表。如果工具指定了安装器参数，mise 会让这些参数决定注册表，并像处理其他工具一样传入 `pypi.registry_url` 索引。因此请在参数中指定注册表，对于 uv 请使用 `--index`：

```toml
[tools."pypi:my-tool"]
version = "latest"
registry_url = "https://packages.example.com/simple/{}/"
uvx_args = "--index https://packages.example.com/simple/"
```

指定了 `uvx_args` 或 `pipx_args` 的工具无法[连同依赖图一起锁定](#dependency-locking)，因此除非工具另有需要，否则请省略这些参数。

### `registry_index` {#registry-index}

选择锁定依赖和通过 uv 安装时如何使用此工具的 [`registry_url`](#registry-url)。

- `default`（默认值）：该注册表取代 PyPI，工具及其所有依赖都必须从中获取。适用于完整 PyPI 镜像和隔离网络环境。如果注册表缺少某个依赖，mise 不会从其他来源获取，而会发出警告，并保持该工具现有的锁条目不变，包括已有的依赖关系图。
- `priority`：先搜索该注册表，再搜索 PyPI；适用于只托管自身软件包的注册表（Gitea、Forgejo、pypiserver 或静态索引）。

```toml
[tools]
"pypi:my-tool" = { version = "latest", registry_url = "https://gitea.example/api/packages/org/pypi/simple/{}/", registry_index = "priority" }
```

每个项目只从首个托管它的索引获取。从工具本身开始，只要注册表托管了某个包，就绝不会从 PyPI 获取该包，即使 PyPI 上有同名包，或注册表没有固定的版本。只有注册表对某个项目返回 404 时，才会回退到 PyPI。这也意味着，如果注册表有意隐藏某个包（例如镜像屏蔽了它），就无法再阻止该包进入锁文件。因此，只有在注册表并非预期的唯一来源时才使用 `priority`。第二个搜索的索引是 [`pypi.registry_url`](/dev-tools/backends/pypi.html#pypi.registry_url)，未修改时即为 PyPI。此模式下，mise 会忽略环境和 `install_env` 中的 `UV_EXTRA_INDEX_URL` 与 `UV_INDEX_URL`，避免在两者之间插入其他索引。安装时仍会在两者之间搜索用户级 `uv.toml` 中的索引（`mise lock` 会忽略 `uv.toml`）。pip 无法为索引指定优先级，因此使用 pipx 安装设置了 `priority` 的工具会失败，除非设置了 `pipx_args` 或该注册表与 `pypi.registry_url` 是同一索引。从工具自有注册表安装前，mise 会先运行 `pipx upgrade-shared`，从 `pypi.registry_url` 获取 pipx 共享的 pip。如果失败，安装会继续，pipx 可能改从工具的注册表获取 pip。该选项不会写入锁文件，锁文件会将每个包固定到其来源索引。

### `install_env`

为安装器设置环境变量。应用 `install_env` 后，mise 仍会设置工具目录、可执行文件目录以及已配置的
软件包索引变量。以下为 uv 示例：

```toml
[tools]
"pypi:black" = { version = "latest", install_env = { UV_COMPILE_BYTECODE = "1" } }
```

### `extras`

安装可选依赖（Python 软件包 extras），值可以是逗号分隔的字符串或数组。Git 来源也支持 extras：

```toml
[tools]
"pypi:harlequin" = { version = "latest", extras = ["postgres", "s3"] }
"pypi:psf/black" = { version = "latest", extras = "jupyter" }
```

直接写在工具标识中时，请使用 mise 的 `key=value` 选项语法：

```sh
mise use 'pypi:psf/black[extras=jupyter]@latest'
```

### `package_name`

如果 Git 仓库名称与 Python 发行包名称不同，请设置此项。mise 需要该名称，才能为 Git 来源构建
选择 `extras` 的依赖声明：

```toml
[tools]
"pypi:owner/repository" = { version = "latest", package_name = "distribution", extras = ["feature"] }
```

### `with`

将其他 Python 依赖安装到工具的环境中。此选项需要 uv，并会与工具一同锁定。

```toml
[tools]
"pypi:azure-cli" = { version = "latest", with = ["pip"] }
```

将依赖固定到精确版本，会把锁定的 Python 版本范围缩小为该发行版支持的范围：依赖自身的
`requires-python` 会提高范围下限，因此工具可能需要比其自身声明更新的解释器。如果仅在某些
版本中需要此依赖，可使用解释器标记限制固定版本，例如
`"legacy==1.0.0; python_version < '3.12'"`，以保留较宽的版本范围。mise 不会在版本范围计算中
纳入这类固定依赖。

### `expose`

安装其他 Python 依赖，并将其可执行文件也加入 `PATH`。此选项需要 uv 0.8.5 或更高版本，且会与
工具一同锁定。

```toml
[tools]
"pypi:ansible" = { version = "latest", expose = ["ansible-core"] }
```

### `dependency_prereleases`

设置 uv 对依赖项预发布版本的策略：`disallow`、`allow`、`if-necessary` 或 `explicit`。此选项需要
uv，在锁定依赖关系图和仅锁定版本的安装中都会生效。

```toml
[tools]
"pypi:azure-cli" = { version = "latest", dependency_prereleases = "allow" }
```

### `indexes` 和 `sources` {#indexes-and-sources}

可将单个软件包固定到特定索引，效果与 uv 的 [`tool.uv.index`](https://docs.astral.sh/uv/concepts/indexes/#defining-an-index) 和 [`tool.uv.sources`](https://docs.astral.sh/uv/concepts/indexes/#pinning-a-package-to-an-index) 相同。`registry_url` 会替换整个依赖图的索引，而这两个选项只将指定的软件包发往私有索引，从而避免在那里查询公开依赖。

- `indexes` 是 `{ name, url, explicit, exclude-newer }` 表的数组。名称必须唯一，只能使用 ASCII 字母、数字、连字符和下划线。`explicit = true` 让 uv 只为固定到该索引的软件包查询该索引。`exclude-newer = false` 会豁免该索引的 [`minimum_release_age`](#minimum-release-age) 检查，与 uv 的[索引级 `exclude-newer`](https://docs.astral.sh/uv/concepts/indexes/#configuring-exclude-newer-for-an-index) 相同。可用于未提供上传时间的索引，例如 GitLab 的 PEP 503 HTML 索引。否则 uv 会将其所有发行版视为晚于截止时间，导致依赖图无法解析。此选项只接受 `false`，如需设置截止时间，请使用 `minimum_release_age`。
- `sources` 是以 `package = { index = "name" }` 形式编写的表。软件包必须是工具本身，或是其 [`with`](#with) 或 [`expose`](#expose) 中指定的依赖，`index` 必须指定 `indexes` 中的条目。若工具固定到自己的索引，其 `requires-python` 会从该索引读取。需要验证身份的索引可能会拒绝读取，uv 会使用自己的 `UV_INDEX_*` 变量，这时可用 `python` 选择解释器。

```toml
[tools."pypi:zensical"]
version = "0.1.1"
with = ["my-zensical-theme==1.2.3"]
indexes = [{ name = "private", url = "https://pypi.example.com/simple/", explicit = true }]
sources = { my-zensical-theme = { index = "private" } }
```

uv 从工具依赖图的项目文件读取这些信息，因此需要 uv 和依赖图。`mise lock` 会写入依赖图，启用锁文件后 `mise install` 也会创建它。设置了这些选项的工具绝不会仅按版本安装，也不能与 `uvx = false`、`uvx_args` 或 `pipx_args` 组合使用。索引 URL 会写入锁文件，因此不能包含凭据或查询字符串。请通过 uv 的[环境变量](https://docs.astral.sh/uv/concepts/indexes/#providing-credentials)提供凭据，例如对名为 `private` 的索引，可在 `install_env` 或环境中设置 `UV_INDEX_PRIVATE_USERNAME` 和 `UV_INDEX_PRIVATE_PASSWORD`。为索引主机在 [`http.credentials`](/configuration/settings.html#http.credentials) 中配置 Basic 条目即可自动设置这些变量。

mise 不会从注册表读取固定索引的 `with` 包的 Python 要求，以免将包名发给注册表。如果该包支持的 Python 范围比工具窄，请设置 [`python`](#choosing-python)，使依赖图能够为该版本解析。

### `uvx_args`

仅锁定版本安装时，传给 `uv tool install` 的附加参数。它们不能与依赖关系图同时使用；如果满足
需求，请优先使用 [`with`](#with)、[`expose`](#expose) 和
[`dependency_prereleases`](/dev-tools/backends/pypi.html#dependency-prereleases)。

```toml
[tools]
"pypi:ansible-core" = { version = "latest", uvx_args = "--resolution lowest" }
```

### `uvx`

设为 `false` 后会改用 pipx 而不是 uv 安装该工具，同时关闭依赖关系图锁定；此时必须安装 pipx。参阅
[使用 pipx 代替 uv](#using-pipx)。

### `pipx_args`

传给 `pipx install` 的附加参数。它们仅适用于 pipx 安装，且不能与依赖关系图同时使用。

```toml
[tools]
ansible = { version = "latest", uvx = false, expose = [], pipx_args = "--include-deps" }
```

## 设置 {#settings}

<script setup>
import Settings from '/components/settings.vue';
</script>
<Settings child="pypi" :level="3" />

## 故障排除 {#troubleshooting}

| 提示                                                                     | 处理方法                                                                                  |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `<tool> has no uv dependency graph; run mise lock`                       | 锁文件中没有该工具的依赖关系图。运行 `mise lock`，然后重新安装。                           |
| `semantic options (with, expose, dependency_prereleases, indexes, and sources) require uv` | 将 `uv` 加入 `[tools]`，并确认没有设置 `uvx = false` 或 `pypi.uvx = false`。               |
| `pipx is required to install <tool> but was not found`                   | 将 `pipx` 加入 `[tools]`；若工具未设置 `uvx = false`，也可以添加 `uv`。                    |
| `Another account can change <path>` | 移除写入权限，参见 [pipx 要求的权限](#permissions-pipx-requires)。 |
| Python 更改后工具无法运行                                                 | 重新安装工具；参阅 [Python 升级](#python-upgrades)。                                       |

实现：[`src/backend/pipx.rs`](https://github.com/jdx/mise/blob/main/src/backend/pipx.rs)。
