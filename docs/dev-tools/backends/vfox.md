---
description: "通过 vfox 插件安装工具：此类 Lua 插件可在 Linux、macOS 和 Windows 上运行。"
---

# vfox 后端

The `vfox` backend runs [vfox](https://github.com/version-fox/vfox) plugins:
Lua plugins that list a tool's versions and install it. The Lua runtime is
built into mise, so vfox plugins can run on Windows as well as Linux and macOS.
Prefer a built-in backend when one can install the tool, and use a vfox plugin
when the tool needs custom install logic.

## Requirements {#dependencies}

mise 无需额外依赖即可运行插件。插件本身可能调用外部命令，或安装依赖系统库的软件，请查看插件的运行要求。

<a id="usage"></a>

## 用法

Install CMake from an explicit vfox plugin, then run it:

```sh
mise use vfox:version-fox/vfox-cmake
mise exec -- cmake --version
```

This writes the following to `mise.toml`. Add `-g` for a global tool.

```toml
[tools]
"vfox:version-fox/vfox-cmake" = "latest"
```

mise installs the plugin from GitHub the first time it needs it. The `vfox:`
prefix selects that plugin even when the `cmake` registry shorthand prefers
another backend. Find plugins in the
[mise-plugins organization](https://github.com/mise-plugins) and the
[vfox plugin index](https://github.com/version-fox/vfox-plugins).

## When mise uses vfox {#default-plugin-backend}

A registry shorthand such as `cmake` can list several backends, and mise uses
the first one available on your platform; run `mise registry cmake` to see them,
and see [how backend selection works](/dev-tools/backends/#how-backend-selection-works).
To use a particular plugin, write its `vfox:` identifier, as in
[Usage](#usage). On Windows, mise never selects asdf plugins. Elsewhere,
`mise settings add disable_backends asdf` skips them.

## Plugin sources {#plugins}

`vfox:` 标识符可以指定 GitHub 仓库（`vfox:owner/repo`）或完整的 Git URL。也可以从 Git、zip 归档或本地目录安装插件并自行命名，然后在 `[tools]` 中使用该名称。如果后端插件管理多个工具，则使用 `name:tool`。要让团队成员和 CI 使用完全相同的插件代码，请在 `[plugins]` 中声明插件，在 `#` 后写出完整的 40 字符提交 SHA（mise 不接受缩写的 SHA）：

```toml [mise.toml]
[plugins]
my-tool = "https://github.com/your-org/mise-my-tool#0123456789abcdef0123456789abcdef01234567"
```

如果 `my-tool` 已安装了其他修订版（例如在团队成员的机器或 CI 缓存中），`mise install` 会警告版本不匹配，并保留现有检出目录。运行 `mise plugins install --force my-tool` 可用固定的提交替换它。

安装、更新和移除插件请参见[插件](/plugins.html)。编写插件请参见[工具插件](/tool-plugin-development.html)。

### From a signed packslip release {#install-from-a-signed-packslip}

A publisher can release a vfox plugin as a signed
[packslip](/dev-tools/backends/packslip.html) archive from a GitHub repository.
Install it with:

```sh
mise plugins install vfox:PLUGIN_NAME 'packslip:OWNER/REPO#PLUGIN_VERSION'
```

或者进行配置：

```toml
[plugins]
"vfox:PLUGIN_NAME" = "packslip:OWNER/REPO#PLUGIN_VERSION"
```

Leave out `#PLUGIN_VERSION` for the latest plugin release. mise checks the
signature, digest, signer and release policy before it replaces an installed
plugin, records the version, digest and signer it installed, and checks them
again when it reinstalls the same version. `mise plugins update PLUGIN_NAME`
keeps an explicit version pin; reinstall with another version to change it.
Publishers can find the archive format in
[Publishing plugins](/plugin-publishing.html#packslip).

## URL 替换

The vfox backend applies mise's [`url_replacements`](/url-replacements.html)
setting to tool downloads and to requests made through the plugin's built-in Lua
HTTP module, including `http.get`, `http.head`, `http.download_file` and their
`try_*` variants.

After applying URL replacements, the backend uses mise's
[`netrc`](/configuration/settings.html#netrc) setting to add HTTP Basic
authentication for the destination host. An `Authorization` header that the
plugin sets itself takes precedence while the request stays on the same origin.

## Tool options

mise handles its own options, such as `version`, `install_env`, `depends`, `os`
and `postinstall`; see [tool options](/dev-tools/tool-options.html). Every other
option goes to the plugin, so check the plugin's README for the options it
accepts. Plugin authors can read how options reach the hooks in
[tool plugins](/tool-plugin-development.html).

### `install_env` {#install-env}

Environment variables for the commands that the plugin runs during
installation with `cmd.exec` or `os.execute`. The plugin's built-in Lua HTTP,
archive and JSON helpers do not read them.

```toml
[tools]
"vfox:version-fox/vfox-cmake" = { version = "latest", install_env = { HTTPS_PROXY = "http://proxy.example" } }
```

### `depends` {#install-dependencies}

Tools the plugin needs while installing, such as `depends = ["go"]`, when the
plugin does not declare them itself. When a listed tool is also in `[tools]`,
mise installs it first and puts it on `PATH` for the plugin's install commands.
`depends` does not install a tool you have not configured; add it to `[tools]`,
or have it on `PATH` already. See
[tool dependencies](/dev-tools/tool-options.html#tool-dependencies); plugin authors declare their
own with [`PLUGIN.depends`](/tool-plugin-development.html#depends).

## 故障排除 {#troubleshooting}

| 现象 | 原因和解决方法 |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 列出版本或安装时 Lua 钩子失败 | 运行 `MISE_DEBUG=1 mise install <tool>` 查看 Lua 堆栈跟踪和命令输出。确认插件执行的所有外部命令均已安装或列在 [`depends`](#install-dependencies) 中。 |
| 获取插件时遇到 `403` 或速率限制错误 | 配置 [GitHub 令牌](/dev-tools/github-tokens.html)，避免插件的 API 调用和 GitHub 克隆触发匿名请求的速率限制，然后通过 `mise token github` 验证。 |
| 注册表简写使用了插件而非 aqua | 已安装的同名插件优先于注册表条目（参见 [mise 如何选择后端](/dev-tools/backends/#how-backend-selection-works)）。运行 `mise tool <name> --backend` 检查，卸载插件，或显式指定后端前缀。 |
| 版本列表或插件缓存数据过期 | 运行 `mise cache clear` 清除缓存的远程版本列表和插件的 `RUNTIME.cacheDirPath` 目录，然后重试。 |

Implementation: [`src/backend/vfox.rs`](https://github.com/jdx/mise/blob/main/src/backend/vfox.rs).
