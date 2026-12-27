---
description: "[实验性] 通过 bootstrap 设置插件从 mise.toml 应用桌面和应用设置，例如 Linux 发行版自带的设置。"
socialDescription: "通过 bootstrap 设置插件从 mise.toml 应用桌面和应用设置。"
---

# Bootstrap settings plugins <Badge type="warning" text="experimental" />

Bootstrap 设置插件可以根据 `[bootstrap.settings.<plugin>]` 部分应用某个程序或桌面的设置，例如 Linux 发行版的外观设置。插件知道这些设置存放在哪里。mise 会比较你声明的值和插件报告的值，并让插件只写入不同的设置。

此功能目前处于实验阶段：请设置 [`experimental = true`](/configuration/settings.html#experimental) 或 `MISE_EXPERIMENTAL=1` 后使用。

## 声明设置 {#declare-settings}

在配置部分中指定插件名称，然后用 TOML 编写设置。插件接受哪些键由插件自身决定。以下示例使用名为 `desk` 的插件：

```toml
[bootstrap.settings.desk.appearance]
blur = true
blur_strength = 4
```

你可以随其他 bootstrap 部分一起预览和应用这些设置，也可以单独操作：

```sh
mise bootstrap --only settings --dry-run
mise bootstrap --only settings
mise bootstrap settings status
mise bootstrap settings apply
```

这些命令不会安装插件。请先运行 `mise bootstrap plugins apply`，或在 `--only` 中包含 `plugins`，以确保 [`[bootstrap.plugins]`](/bootstrap/packages/plugins.html) 中声明的插件已安装，可以应用其配置部分。

试运行会列出每个将要更改的值及其当前值：

```text
mise would set desk: appearance.blur false -> true
mise would set desk: appearance.blur_strength 2 -> 4
```

如果某个值与配置不同（例如有人在程序自身设置中改动了它），或某个插件无法运行，`mise bootstrap settings status --missing` 会以状态码 1 退出。为其他操作系统设计的插件对应的配置节会列为已跳过，不计入差异，因此一份配置可以包含所有平台的设置。`mise bootstrap status` 和 `mise bootstrap plan` 只检查内置的 [`host` 节](/bootstrap/host.html)，不检查插件或 Git 设置，因此请用此命令检测这些偏差。

`[bootstrap.settings.macos]` 是内置配置，包含由 `macos-defaults` 部分应用的 [macOS 偏好设置](/bootstrap/macos-defaults.html)。`[bootstrap.settings.git]` 也是内置配置，保存[全局 Git 配置](/bootstrap/git-config.html)的键，由 `settings` 部分像处理插件配置节一样应用。`[bootstrap.settings.host]` 同样是内置配置，包含机器的[主机名和时区](/bootstrap/host.html)，由 `settings` 部分在运行开始时应用。这些功能均已脱离实验阶段。插件不能命名为 `macos`、`git` 或 `host`。

不同配置文件中的各节会按键合并，与 `[bootstrap]` 的其他部分一样，更靠近项目的文件优先。`desk_plugin` 和 `desk-plugin` 指向同一个插件，因此两节也会合并。`appearance = { blur = true }` 和 `"appearance.blur" = true` 设置的是同一个键。用引号包裹的键可以带有点且接在另一键后，例如 `"com.example.overlay"` 和 `"com.example"`，它们是不同的键。`mise bootstrap` 读取多个独立配置根目录时，这些目录不得为同一键设置不同的值，否则 mise 会拒绝应用设置。

如果某个插件尚未安装或无法在当前机器上运行，对应配置部分会被跳过，并列在 `bootstrap: follow-up` 输出中，因此一份配置可以包含适用于多个平台的配置部分。`mise bootstrap` 会在安装 `[tools]` 后应用设置，因此插件 `requires` 中的程序可以是全局工具之一。

## 插件来源 {#where-plugins-come-from}

发行版或应用可以将设置插件放在 [`/usr/share/mise/plugins`](/directories.html#system-plugins)，供机器上的所有用户使用，无需安装。你也可以自行安装，并为其指定任意名称，通过 [`[bootstrap.plugins]`](/bootstrap/packages/plugins.html) 或 `mise plugins link` 完成。同名的已安装插件会覆盖系统插件。

## 编写插件 {#write-a-plugin}

要编写设置插件，请参阅[设置插件指南](/settings-plugin-development.html)。
