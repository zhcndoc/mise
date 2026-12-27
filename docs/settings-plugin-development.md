---
description: "编写实验性的 Lua 插件，读写 mise.toml 中的初始化设置，例如桌面或应用偏好设置。"
socialDescription: "Write a Lua plugin that applies bootstrap settings, such as the appearance settings of a Linux desktop."
---

# Writing settings plugins <Badge type="warning" text="experimental" />

::: warning 实验性功能
设置插件是实验性功能。用户必须设置 [`experimental = true`](/configuration/settings.html#experimental) 或 `MISE_EXPERIMENTAL=1` 才能运行它们。内置的 `git`、`host` 和 `macos` 配置节不需要 `experimental`。
:::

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

## metadata.lua {#metadata-lua}

`metadata.lua` 位于插件根目录，定义 `PLUGIN` 表。`name` 和 `version` 为必填项，其余元数据字段均可选：

```lua [metadata.lua]
PLUGIN = {
  name = "desk",
  version = "0.1.0",
  description = "Manage desktop appearance settings",
  homepage = "https://github.com/your-org/mise-desk",
  license = "MIT",
}
```

请让 `metadata.lua` 只包含静态赋值，因为 mise 每次加载插件时都会执行它。

## mise.plugin.toml {#mise-plugin-toml}

`mise.plugin.toml` 可省略。它的 `[bootstrap-settings]` 表声明插件的需求，插件类型由钩子决定。除 `supports_version_pins` 外，该表接受与 [`[package-manager]`](/package-plugin-development.html#mise-plugin-toml) 相同的键：

```toml [mise.plugin.toml]
[bootstrap-settings]
requires = ["hyprctl"]  # programs the hooks run
os = ["linux"]          # platforms the plugin runs on
```

这些钩子与包管理器钩子使用[相同的环境](/package-plugin-development.html#hook-environment)，包括 mise 加载的配置中的 `[env]` 值。

## 键 {#keys}

mise 会将配置部分展开为点分隔的键。`[bootstrap.settings.desk.appearance]` 中的 `blur = true` 会变成值为 `true` 的 `appearance.blur` 键。列表仍作为一个整体值处理。

## SettingsRead {#settingsread}

`ctx.keys` 包含 mise 要查询的键：通常是所有已声明的键；写入后则只包含刚刚写入的键。请在 `values` 中返回你能够识别的 `ctx.keys` 中每个键的当前值。未设置的键不要返回。

`ctx.declared` 保存配置为这些键分别声明的值，因此可以由该值指定要读取的内容。如果某个值包含超过 2^53 的整数，Lua 会将其舍入，mise 会省略这样的值。较早版本的 mise 不设置 `ctx.declared`。

例如，下面这一节允许用户选择键名：

```toml [mise.toml]
[bootstrap.settings.android-config.off]
Gmail = "com.google.android.gm"
"Android Auto" = "com.google.android.projection.gearhead"
```

`SettingsRead` 得到 `ctx.declared["off.Gmail"] = "com.google.android.gm"`。应用关闭时，它会为 `off.Gmail` 返回同一字符串；应用开启时，返回其他值，例如 `""`，使 mise 调用 `SettingsWrite`。

```lua [hooks/settings_read.lua]
local cmd = require("cmd")
local json = require("json")
local NULL = json.decode("null")

local KEYS = {
  ["appearance.blur"] = { option = "decoration:blur:enabled", as_bool = true },
  ["appearance.blur_strength"] = { option = "decoration:blur:size" },
}

function PLUGIN:SettingsRead(ctx)
  local values = {}
  for _, key in ipairs(ctx.keys) do
    local spec = KEYS[key]
    if spec then
      local out = cmd.exec('hyprctl -j getoption "$OPT"', {
        env = { OPT = spec.option },
      })
      local decoded = json.decode(out)
      local raw = decoded.bool
      if raw == nil or raw == NULL then
        raw = decoded.int
      end
      if raw ~= nil and raw ~= NULL then
        if type(raw) == "boolean" then
          values[key] = raw
        elseif spec.as_bool then
          values[key] = raw ~= 0
        else
          values[key] = raw
        end
      end
    end
  end
  return { values = values }
end
```

mise 会在检查状态、试运行以及每次写入前后调用此钩子。请勿在其中执行有副作用或会显示提示的操作。

## SettingsWrite {#settingswrite}

`ctx.changes` 只包含值不同的键，每个键对应一张表，含 `key`、`from`（未设置时为 `nil`）和 `to`。请逐项写入，不要重置无关的键。可以不返回任何内容，也可以返回 `follow_up`，列出用户为使更改显现而必须执行的步骤。本例使用 `hyprctl keyword`，适用于 Hyprland 旧式的 `hyprland.conf` 配置：

```lua [hooks/settings_write.lua]
local cmd = require("cmd")

local FOLLOW_UP = "add the values to hyprland.conf to persist across restarts"
local KEYS = {
  ["appearance.blur"] = {
    option = "decoration:blur:enabled",
    format = function(v)
      if type(v) ~= "boolean" then
        error("appearance.blur must be a boolean")
      end
      return v and "true" or "false"
    end,
  },
  ["appearance.blur_strength"] = {
    option = "decoration:blur:size",
    format = function(v)
      if type(v) ~= "number" or math.abs(v) == math.huge or math.floor(v) ~= v then
        error("appearance.blur_strength must be an integer")
      end
      return string.format("%d", v)
    end,
  },
}

function PLUGIN:SettingsWrite(ctx)
  -- Validate every change before mutating any setting.
  local pending = {}
  for _, change in ipairs(ctx.changes) do
    local spec = KEYS[change.key]
    if not spec then
      error("unknown setting: " .. change.key)
    end
    table.insert(pending, { option = spec.option, value = spec.format(change.to) })
  end

  local wrote = false
  for _, item in ipairs(pending) do
    local ok, err = pcall(cmd.exec, 'hyprctl keyword "$OPT" "$VAL"', {
      env = { OPT = item.option, VAL = item.value },
    })
    if not ok then
      if wrote then
        error(tostring(err) .. " (earlier changes applied; " .. FOLLOW_UP .. ")")
      end
      error(err)
    end
    wrote = true
  end

  return { follow_up = { FOLLOW_UP } }
end
```

执行 `SettingsWrite` 后，mise 会再次调用 `SettingsRead`。如果仍有键的值不同，就会报错并在错误信息中列出 `follow_up` 步骤。mise 按数值比较数字，因此 `4` 和 `4.0` 匹配。其他值的类型必须相同，所以 `4` 和 `"4"` 不匹配。Lua 5.1 将数字存储为 64 位浮点数，只能精确表示不超过 2^53 的整数，因此 mise 会拒绝写入更大的整数。建议使用针对具体键的命令。解码并重写整个配置文件可能导致丢失文件权限、并发运行时产生竞态，或使其他大于 2^53 的整数被舍入。

## 规则 {#rules}

- 不要运行 `sudo`。设置插件只更改当前用户的设置。
- 只更改 `ctx.changes` 中的键。未声明的键并不表示需要将其重置。
- 请在 `requires` 中列出钩子会运行的所有程序。

这些钩子可以使用 [Plugin Lua 参考](/plugin-lua-modules.html)中的 `cmd`、`json`、`file` 等模块。

## 故障排查 {#troubleshooting}

| 现象 | 原因和解决方法 |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plugin <name> is not a bootstrap settings plugin` | 目录必须包含 `metadata.lua`、`hooks/settings_read.lua` 和 `hooks/settings_write.lua`，且不能包含 `hooks/backend_install.lua`。 |
| 命令拒绝运行设置插件的配置节 | 请设置 [`experimental = true`](/configuration/settings.html#experimental) 或 `MISE_EXPERIMENTAL=1`。 |
| `<plugin>: <key> is <actual> after writing <declared>` | 写入后 `SettingsRead` 返回了不同的值或类型（例如返回 `"4"` 而非 `4`）。请确认两个钩子读写的是同一底层存储，并且保留了 TOML 类型。 |
| `<plugin> needs '<binary>', which was not found` | `requires` 列出的某个程序在 `PATH` 和全局 `[tools]` 中均不存在。请在主机上安装它，或将其添加到全局 `[tools]`。 |
| 在运行 `SettingsWrite` 前整数值被拒绝 | Lua 5.1 使用 64 位浮点数表示数字，超过 2^53 时会丢失精度。请将更大的整数保存为字符串。 |
| 钩子失败且错误信息不明确 | 运行 `MISE_DEBUG=1 mise bootstrap settings status <plugin>` 或 `MISE_DEBUG=1 mise bootstrap settings apply --dry-run <plugin>` 检查 Lua 堆栈跟踪和命令输出。 |

## 随发行版分发 {#system-plugins}

发行版或应用可以将插件安装到 [`/usr/share/mise/plugins`](/directories.html#system-plugins)，使机器上的所有用户无需另行安装即可使用。要发布插件供用户自行安装，请参阅[发布插件](/plugin-publishing.html)。
