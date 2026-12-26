---
description: "通过插件扩展 bootstrap packages，以管理 VS Code 扩展、Helm 插件及类似资源。"
---

# 软件包管理器插件

Package manager plugins add managers to
[`[bootstrap.packages]`](/bootstrap/packages/) for machine-wide state that
another program owns, such as VS Code extensions, Helm plugins, krew plugins,
and GitHub CLI extensions.

Declare each plugin's repository under `[bootstrap.plugins]` and its packages
under `[bootstrap.packages]`. Replace the `example/...` URLs with the
repositories of the plugins you use:

```toml
[bootstrap.plugins]
vscode = "https://github.com/example/mise-vscode-extensions"
krew = "https://github.com/example/mise-krew"

[bootstrap.packages]
"vscode:ms-python.python" = "latest"
"krew:ctx" = "latest"
```

Install the plugins, then their packages, with the matching phases of
[`mise bootstrap`](/bootstrap.html):

```sh
mise bootstrap --only plugins,packages,tools --dry-run
mise bootstrap --only plugins,packages,tools
```

## How bootstrap runs plugins

`mise bootstrap` installs plugins first, then built-in packages, then
`[tools]`, and applies plugin packages last. That way a plugin can rely on a
host command such as `code`, `helm`, `kubectl`, or `gh` that comes from your
global `[tools]`. Plugins see your `PATH`, mise's shims, and the global tools,
but not tools declared only in a project's `mise.toml`, so install the host
command globally. A plugin that needs a command it cannot find reports itself
unavailable.

To run the steps separately, install the plugins with
`mise bootstrap plugins apply`, then run `mise bootstrap packages apply` once
the host commands are installed:

```sh
mise bootstrap plugins status --missing
mise bootstrap plugins apply
mise bootstrap packages status
mise bootstrap packages apply
```

You can also install a plugin without declaring it:

```sh
mise plugins install package:vscode https://github.com/example/mise-vscode-extensions
```

## 更改插件的来源或版本 {#change-a-plugins-source-or-version}

使用 `#<ref>`（分支、标签或完整的提交 SHA）固定插件。如果插件位于子目录中，请使用 `git::<url>//<dir>?ref=<ref>`：

```toml
[bootstrap.plugins]
vscode = "https://github.com/example/mise-vscode-extensions#v1.2.0"
```

如果已安装插件的 URL、子目录或引用与条目不再一致，`mise bootstrap plugins status` 会显示 `differs`，`mise doctor` 和 `mise install` 会发出警告。`mise bootstrap plugins apply` 会根据条目重新安装插件，丢弃其检出目录中的本地更改。如果新来源无法安装，或插件类型不同（包管理器插件或初始化设置插件），则保留旧插件。

比较仅使用本地检出内容，因此固定分支上的新提交或未固定条目的默认分支上的新提交均不算差异。请使用 [`mise plugins update`](/cli/plugins/update.html) 拉取这些提交。

### 锁定标签 {#locked-tags}

如果条目固定了标签且配置有 `mise.lock`，`mise bootstrap plugins apply` 就会将该标签对应的提交记录在其中：

```toml [mise.lock]
[[bootstrap-plugins.vscode]]
url = "https://github.com/example/mise-vscode-extensions#v1.2.0"
commit = "0fcd81954543cce79e4777fda01ad3d32872efcf"
```

之后，只要仓库仍提供该提交，即使上游移动或删除了标签，`apply` 也会安装该提交，检出其他任何提交时都会显示 `differs`。更改条目后会锁定新标签。要重新锁定同一标签，请从 `mise.lock` 中移除对应条目，卸载插件并运行 `apply`。

与 [`[skills]`](/dev-tools/skills.html#locking-declared-skills) 一样，已有锁文件会得到更新，`lockfile = true` 会为项目创建锁文件，使用 `--locked` 则不会写入任何内容。分支和未固定的条目不会锁定，指定了 [`version`](#versioned-plugins) 的条目会锁定。

记录插件会将锁文件升级到 `lockfile_version = 8`，较旧版本的 mise 会拒绝读取。旧格式的锁文件会保持原样，直到使用 [`mise lock --upgrade`](/cli/lock.html) 升级格式。

## 跟踪带标签的发行版 {#versioned-plugins}

> [!WARNING](/configuration/settings.html#experimental) `version` 是实验性功能。请设置 [`experimental = true`] 以使用它。

为条目指定 `version`，即可根据仓库的 Git 标签安装插件并锁定提交：

```toml
[settings]
experimental = true

[bootstrap.plugins]
krew = { url = "https://github.com/example/mise-krew", version = "1" }

[bootstrap.plugins.ps5-config]
url = "git::https://github.com/example/mise-plugins.git//ps5-config"
version = "0.3"
version_prefix = "ps5-config-v"
```

`version` 可以是 `latest`、具体版本（例如 `0.3.1`）或版本前缀（例如 `0.3`）。它匹配由 `version_prefix`、可选的 `v` 和以点分隔的数字组成的标签，因此 `0.3` 会优先选择 `ps5-config-v0.3.2` 而非 `ps5-config-v0.3.0`，并忽略 `ps5-config-v0.4.0`。同一仓库为多个插件打标签时，请设置 `version_prefix`。预发布版等其他标签只有写出完整版本才能选中。`url` 中不能同时指定引用。

当项目或全局配置已有锁文件，或项目设置了 `lockfile = true` 时，`mise bootstrap plugins apply` 会安装匹配的最新标签，并将标签和提交记录到 [`mise.lock`](/dev-tools/mise-lock.html) 中。之后在本机和其他机器上运行时，即使标签移动或出现更新的标签，也会安装锁定的提交。更改 `url`、`version` 或 `version_prefix` 会重新解析标签。如果已安装插件的标签已经匹配，就会保留并按原样锁定。在锁定模式下，`apply` 会拒绝没有锁定条目的插件。

`mise outdated` 会以 `plugin:<name>` 的形式列出版本落后的已安装插件，`mise upgrade` 会升级这些插件并更新 `mise.lock`。加上 `--bump` 后，`mise upgrade` 还会按配置中 `version` 原有的精度提高版本，例如将 `0.3` 改为 `0.4`。创建拉取请求的运行（`mise upgrade --pr`）不会处理插件，`version` 也不会升级到数字段数比原来少的标签。

[`minimum_release_age`](/configuration/settings.html#minimum_release_age) 不适用于插件标签。`mise lock` 不会添加或移除插件条目。

## What plugins change

A plugin installs into the host program's own state, such as VS Code's
extensions directory. It creates no mise installs or shims. Run mise as the
user whose state should change: installing an extension into one user's VS Code
does not configure it for other users on the machine.

Plugins never use sudo and are not affected by
[`system_packages.sudo`](/configuration/settings.html#system_packages.sudo).
[`system_packages.managers`](/configuration/settings.html#system_packages.managers)
matches plugin managers by name, as it does built-in ones.

Whether a plugin accepts version pins, and on which platforms it runs, is up to
the plugin. A pin on a plugin that does not support pins is reported and
skipped, as with built-in managers. Plugins do not support
`state = "absent"`.

## Prune

[`mise bootstrap packages prune --manager <plugin>`](/cli/bootstrap/packages/prune.html)
uninstalls packages that no configuration declares, when the plugin supports
uninstall:

```sh
mise bootstrap packages prune --manager vscode --dry-run
```

mise 只会移除通过该插件安装时确实从缺失变为已安装的包。原本就存在的包或你自行安装的包绝不会被移除。清理还会保留当前配置或 mise 跟踪的任一可信配置文件声明的包。如果跟踪的配置[无法读取](/bootstrap/packages/#import-and-prune)，清理就会失败。仅删除条目不会卸载任何内容。

To write a plugin, including uninstall support for prune, see the
[package manager plugin guide](/package-plugin-development.html).
