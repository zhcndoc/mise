---
description: "[实验性] 编写 Lua 插件来应用 bootstrap 设置，例如 Linux 桌面的外观设置。"
socialDescription: "Write a Lua plugin that applies bootstrap settings, such as the appearance settings of a Linux desktop."
---

# 编写设置插件 <Badge type="warning" text="实验性" /> {#writing-settings-plugins}

设置插件根据 `[bootstrap.settings.<plugin>]` 配置节应用某个程序或桌面的设置，例如 Linux 发行版的外观设置。插件会报告当前值，并写入有变更的值。mise 负责将它们与配置比较并确定要写入的内容。用户可按 bootstrap 的[设置插件](/bootstrap/settings-plugins.html)指南配置插件。

## 目录结构 {#layout}

设置插件是带有两个钩子的 Lua 插件：

```text
mise-desk/
├── metadata.lua
├── mise.plugin.toml
└── hooks/
    ├── settings_read.lua    # report current values
    └── settings_write.lua   # write changed values
```

mise 将同时存在 `metadata.lua`、`hooks/settings_read.lua` 和 `hooks/settings_write.lua` 的目录识别为设置插件。如果还存在 `hooks/backend_install.lua`，它会被识别为后端插件，因此请为设置插件使用独立仓库。

用配置节所用的名称链接工作副本。mise 只在配置中存在指定该插件的配置节时才运行它。请在其中声明一项可安全更改的设置，并开启 [`experimental`](/configuration/settings.html#experimental)：

```toml [mise.toml]
[settings]
experimental = true

[bootstrap.settings.desk.appearance]
blur = true
```

请选择与当前值不同的值。mise 只对存在差异的键调用 `SettingsWrite`，因此试运行应列出一项变更。随后应用并确认值已写入。指定插件名，可避免影响其他设置节：

```sh
mise plugins link desk ./mise-desk
mise bootstrap settings status desk
mise bootstrap settings apply --dry-run desk
mise bootstrap settings apply desk
mise bootstrap settings status --missing desk
```

## mise.plugin.toml {#mise-plugin-toml}

`mise.plugin.toml` 可省略。它的 `[bootstrap-settings]` 表声明插件的需求，插件类型由钩子决定。除 `supports_version_pins` 外，该表接受与 [`[package-manager]`](/package-plugin-development.html#mise-plugin-toml) 相同的键：

```toml [mise.plugin.toml]
[bootstrap-settings]
requires = ["hyprctl"]  # programs the hooks run
os = ["linux"]          # platforms the plugin runs on
```

## 键 {#keys}

mise 会将配置部分展开为点分隔的键。`[bootstrap.settings.desk.appearance]` 中的 `blur = true` 会变成值为 `true` 的 `appearance.blur` 键。列表仍作为一个整体值处理。

## SettingsRead {#settingsread}

`ctx.keys` 包含 mise 要查询的键：通常是所有已声明的键；写入后则只包含刚刚写入的键。请在 `values` 中返回你能够识别的 `ctx.keys` 中每个键的当前值。未设置的键不要返回。

```lua [hooks/settings_read.lua]
function PLUGIN:SettingsRead(ctx)
  return { values = { ["appearance.blur"] = false, ["appearance.blur_strength"] = 2 } }
end
```

mise 会在检查状态、试运行以及每次写入前后调用此钩子。请勿在其中执行有副作用或会显示提示的操作。

## SettingsWrite {#settingswrite}

`ctx.changes` 只包含值不一致的键；每个键都是一个含有 `key`、`from`（未设置时为 `nil`）和 `to` 的表。请逐项写入。可以不返回内容，也可以返回 `follow_up`，其中列出需要用户执行、变更才会生效的步骤：

```lua [hooks/settings_write.lua]
function PLUGIN:SettingsWrite(ctx)
  for _, change in ipairs(ctx.changes) do
    -- write change.to for change.key
  end
  return { follow_up = { "log out and back in to apply the new theme" } }
end
```

运行 `SettingsWrite` 后，mise 会再次调用 `SettingsRead`；如果某个键仍不一致，就会报错并列出 `follow_up` 步骤。mise 按值比较数字，因此 `4` 和 `4.0` 相同；其他值必须类型相同，因此 `4` 与 `"4"` 不同。Lua 只能精确保存不超过 2^53 的整数，所以 mise 拒绝写入更大的整数。

## 规则 {#rules}

- 不要运行 `sudo`。设置插件只更改当前用户的设置。
- 只更改 `ctx.changes` 中的键。未声明的键并不表示需要将其重置。
- 请在 `requires` 中列出钩子会运行的所有程序。

这些钩子可以使用 [Plugin Lua 参考](/plugin-lua-modules.html)中的 `cmd`、`json`、`file` 等模块。

## 随发行版分发 {#system-plugins}

发行版或应用可以将插件安装到 [`/usr/share/mise/plugins`](/directories.html#system-plugins)，使机器上的所有用户无需另行安装即可使用。要发布插件供用户自行安装，请参阅[发布插件](/plugin-publishing.html)。
