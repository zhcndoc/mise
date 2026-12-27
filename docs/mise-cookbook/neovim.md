---
description: "在 Neovim 中高亮 mise.toml 内嵌脚本和文件任务元数据，并通过 otter.nvim 添加语言服务器功能。"
socialDescription: "在 Neovim 中高亮 mise 任务脚本，并通过 otter.nvim 添加语言服务器功能。"
---

# Neovim

为 mise 设置 Neovim：连接 `mise lsp` 为 `mise.toml` 提供诊断和补全；让 Neovim 的语言服务器和格式化工具找到 mise 管理的工具；使用 Treesitter 高亮内嵌任务脚本；通过 `otter.nvim` 为内嵌脚本添加 LSP 功能。

下文路径均相对于 `stdpath("config")`，一般是 `~/.config/nvim`。Lua 插件配置假设你使用 [`lazy.nvim`](https://github.com/folke/lazy.nvim)。

## 语言服务器与工具集成 {#language-server-and-tool-integration}

从以下三项开始，让 Neovim 同时识别 `mise.toml` 和项目安装的工具：

1. 在 Neovim 0.11 或更高版本中启用 [`mise lsp`](/lsp.html)，为 mise 配置文件提供模式诊断、配置键和工具补全、悬浮文档、格式化和任务导航：

   ```lua
   vim.lsp.config("mise", {
     cmd = { "mise", "lsp" },
     filetypes = { "toml" },
     root_markers = { "mise.toml", ".mise.toml" },
   })
   vim.lsp.enable("mise")
   ```

`mise lsp` 会忽略 `Cargo.toml` 和 `pyproject.toml` 等非 mise 的 TOML 文件。如果还使用 Tombi 或 Taplo 等 TOML 语言服务器，请通过 `init_options` 禁用重复的功能，详情见[语言服务器](/lsp.html#language-server-options)。

2. 将 mise 的 Shim 目录加入 `PATH`，让语言服务器、格式化工具和 Neovim 终端能够找到项目固定的工具。Unix 的 `vim.env.PATH` 配置片段（`~/.local/share/mise/shims` 与 `:`）见[编辑器与 IDE](/ide-integration.html#neovim)，Windows 的 `%LOCALAPPDATA%\mise\shims` 配置见 [Windows](/ide-integration.html#windows)（`PATH` 分隔符为 `;`，Lua 写法为 `vim.env.PATH = vim.env.LOCALAPPDATA .. "\\mise\\shims;" .. vim.env.PATH`）。Shim 会根据进程的工作目录选择工具版本，因此请在项目目录中启动 Neovim，或将语言服务器的工作目录设为项目根目录。

3. 如果想使用一款可从 `mise.toml` 配置语言服务器和格式化工具、并在 Neovim 中运行 mise 任务的综合社区插件，请尝试 [miser.nvim](https://github.com/carldaws/miser.nvim)。

## 语法高亮 {#syntax-highlighting}

添加以下查询之前，请为 `toml`、`bash` 以及使用的任何注入语言（例如用于 `#USAGE` 的 `kdl`）安装 Treesitter 解析器，并在 Neovim 配置中启用 Treesitter 高亮。仅添加查询文件不会安装解析器或启用高亮。详情见 [Neovim 的 Treesitter 文档](https://neovim.io/doc/user/treesitter.html)。

### 运行命令 {#run-commands}

使用 [Treesitter](https://github.com/nvim-treesitter/nvim-treesitter) 高亮 mise 配置文件中 `run` 命令的代码：

![运行命令语法高亮演示](./run-cmd-syntax-hl.png)

创建 `after/queries/toml/injections.scm`，加入这些查询：

```query
; extends

; Multiline script with an `env` shebang
(pair
  (bare_key) @key (#eq? @key "run")
  [
    (string) @injection.content @injection.language ; run = "..."
    (array (string) @injection.content @injection.language) ; run = ["...", ...]
  ]

  (#is-mise?)
  (#match? @injection.language "^['\"]{3}\\_s*#!(/[^/ \t\n]+)+/env\\s+\\w+") ; multiline shebang using env
  (#gsub! @injection.language "^.*#!/.*/env%s+([^%s]+).*" "%1") ; extract lang
  (#offset! @injection.content 0 3 0 -3) ; rm quotes
)

; Multiline script with a direct shebang
(pair
  (bare_key) @key (#eq? @key "run")
  [
    (string) @injection.content @injection.language
    (array (string) @injection.content @injection.language)
  ]

  (#is-mise?)
  (#match? @injection.language "^['\"]{3}\\_s*#!(/[^/ \t\n]+)+([ \t]+-[^\n]*)?[ \t]*\n") ; multiline shebang, optional flags
  (#gsub! @injection.language "^.*#!/[^%s]+/([^%s]+).*" "%1") ; extract lang
  (#offset! @injection.content 0 3 0 -3) ; rm quotes
)

; Multiline script without a shebang
(pair
  (bare_key) @key (#eq? @key "run")
  [
    (string) @injection.content
    (array (string) @injection.content)
  ]

  (#is-mise?)
  (#match? @injection.content "^['\"]{3}") ; multiline
  (#not-match? @injection.content "^['\"]{3}\\_s*#!") ; no shebang
  (#offset! @injection.content 0 3 0 -3) ; rm quotes
  (#set! injection.language "sh") ; mise's default inline shell
)

; Single-line command
(pair
  (bare_key) @key (#eq? @key "run")
  [
    (string) @injection.content
    (array (string) @injection.content)
  ]

  (#is-mise?)
  (#not-match? @injection.content "^['\"]{3}") ; not multiline
  (#offset! @injection.content 0 1 0 -1) ; rm quotes
  (#set! injection.language "sh") ; mise's default inline shell
)
```

`is-mise?` 谓词将注入限制在 mise 文件，而不是所有 TOML 缓冲区。在 `lua/mise_files.lua` 中定义供各方共用的文件名检查，让 Treesitter 和 `otter.nvim` 匹配同一组配置路径：

```lua [lua/mise_files.lua]
local M = {}

function M.is_mise_file(bufnr)
  local filepath = vim.fs.normalize(vim.api.nvim_buf_get_name(tonumber(bufnr) or 0))
  local filename = vim.fn.fnamemodify(filepath, ":t")
  return filename:match("^%.?mise.*%.toml$") ~= nil
    or filepath:match("/%.?mise/config%.toml$") ~= nil
    or filepath:match("/%.?mise/config%.local%.toml$") ~= nil
    or filepath:match("/%.?mise/config%.[^/]+%.toml$") ~= nil
    or filepath:match("/%.config/mise/mise%.toml$") ~= nil
    or filepath:match("/%.config/mise/mise%.local%.toml$") ~= nil
    or filepath:match("/%.?mise/conf%.d/[^/]+%.toml$") ~= nil
end

return M
```

在 `nvim-treesitter` 的插件配置中注册 `is-mise?` 谓词：

```lua
{
  "nvim-treesitter/nvim-treesitter",
  init = function()
    local mise_files = require("mise_files")
    require("vim.treesitter.query").add_predicate("is-mise?", function(_, _, bufnr, _)
      return mise_files.is_mise_file(bufnr)
    end, { force = true, all = false })
  end,
},
```

如果项目使用自定义配置文件名，例如通过 [`override_config_filenames`](/configuration/settings.html#override_config_filenames) 设置的名称，请调整 `lua/mise_files.lua`。

查询会处理字符串类型的 `run` 值和 `run` 数组中的各个字符串，并保留 `{ task = "..." }` 步骤。Shebang 查询匹配直接解释器路径和 `/usr/bin/env <name>`，也接受 `#!` 前的空白。提取出的名称必须与已安装的 Treesitter 语言匹配；`env -S uv run` 等包装命令或 `python3` 等带版本的名称需要额外映射。`sh` 回退匹配 [TOML 任务](/tasks/toml-tasks.html#shell-shebang)中 mise 默认的内嵌 Shell（Neovim 使用 `bash` 解析器高亮 `sh`）。

### `#MISE` and `#USAGE` comments in file tasks {#mise-and-usage-comments-in-file-tasks}

Treesitter 也可高亮[文件任务](/tasks/file-tasks.html)中的 `#MISE`（TOML）和 `#USAGE`（KDL）元数据注释：

![USAGE 规范语法高亮演示](./usage-spec-syntax-hl.png)

创建 `after/queries/bash/injections.scm`：

```query
; extends

; #MISE comments (TOML injection)
((comment) @injection.content
  (#lua-match? @injection.content "^#MISE ")
  (#offset! @injection.content 0 6 0 1)
  (#set! injection.language "toml"))

((comment) @injection.content
  (#lua-match? @injection.content "^# MISE ")
  (#offset! @injection.content 0 7 0 1)
  (#set! injection.language "toml"))

((comment) @injection.content
  (#lua-match? @injection.content "^#%[MISE%] ")
  (#offset! @injection.content 0 8 0 1)
  (#set! injection.language "toml"))

((comment) @injection.content
  (#lua-match? @injection.content "^# %[MISE%] ")
  (#offset! @injection.content 0 9 0 1)
  (#set! injection.language "toml"))

; #USAGE comments (combined KDL injection)
((comment) @injection.content
  (#lua-match? @injection.content "^#USAGE ")
  ; Extend one byte right to include the trailing newline
  (#offset! @injection.content 0 7 0 1)
  (#set! injection.combined)
  (#set! injection.language "kdl"))

((comment) @injection.content
  (#lua-match? @injection.content "^# USAGE ")
  (#offset! @injection.content 0 8 0 1)
  (#set! injection.combined)
  (#set! injection.language "kdl"))

((comment) @injection.content
  (#lua-match? @injection.content "^#%[USAGE%] ")
  (#offset! @injection.content 0 9 0 1)
  (#set! injection.combined)
  (#set! injection.language "kdl"))

((comment) @injection.content
  (#lua-match? @injection.content "^# %[USAGE%] ")
  (#offset! @injection.content 0 10 0 1)
  (#set! injection.combined)
  (#set! injection.language "kdl"))
```

这些组合查询可在 Neovim 0.11 和 0.12 中使用。其他使用 `#` 注释的语言如果也有 `comment` 节点，可以将相同查询复制到对应文件，例如 `after/queries/python/injections.scm`（用 `:InspectTree` 检查）。

对于 JavaScript 等使用 `//` 注释的语言，请创建 `after/queries/javascript/injections.scm`：

```query
; extends

((comment) @injection.content
  (#lua-match? @injection.content "^//MISE ")
  (#offset! @injection.content 0 7 0 1)
  (#set! injection.language "toml"))
((comment) @injection.content
  (#lua-match? @injection.content "^// MISE ")
  (#offset! @injection.content 0 8 0 1)
  (#set! injection.language "toml"))
((comment) @injection.content
  (#lua-match? @injection.content "^//%[MISE%] ")
  (#offset! @injection.content 0 9 0 1)
  (#set! injection.language "toml"))
((comment) @injection.content
  (#lua-match? @injection.content "^// %[MISE%] ")
  (#offset! @injection.content 0 10 0 1)
  (#set! injection.language "toml"))
((comment) @injection.content
  (#lua-match? @injection.content "^//USAGE ")
  (#offset! @injection.content 0 8 0 1)
  (#set! injection.combined)
  (#set! injection.language "kdl"))
((comment) @injection.content
  (#lua-match? @injection.content "^// USAGE ")
  (#offset! @injection.content 0 9 0 1)
  (#set! injection.combined)
  (#set! injection.language "kdl"))
((comment) @injection.content
  (#lua-match? @injection.content "^//%[USAGE%] ")
  (#offset! @injection.content 0 10 0 1)
  (#set! injection.combined)
  (#set! injection.language "kdl"))
((comment) @injection.content
  (#lua-match? @injection.content "^// %[USAGE%] ")
  (#offset! @injection.content 0 11 0 1)
  (#set! injection.combined)
  (#set! injection.language "kdl"))
```

保留 `; extends` 这一行，让 Neovim 将你的查询追加到内置查询中，而不是忽略 `after/` 下的文件。

## Add LSP features to embedded scripts {#enable-lsp-for-embedded-lang-in-run-commands}

用 [`otter.nvim`](https://github.com/jmbuhr/otter.nvim) 将 `bashls` 或 `pyright` 等语言服务器附加到 `mise.toml` 中的内嵌脚本。在 `FileType` 回调中检查 `mise_files.is_mise_file(args.buf)`，让 otter 只在 mise 配置文件上激活，并跳过 `Cargo.toml`、`pyproject.toml` 和其他 TOML 缓冲区：

```lua
{
  "jmbuhr/otter.nvim",
  dependencies = {
    "nvim-treesitter/nvim-treesitter",
  },
  config = function()
    local mise_files = require("mise_files")
    vim.api.nvim_create_autocmd({ "FileType" }, {
      pattern = { "toml" },
      group = vim.api.nvim_create_augroup("MiseOtter", { clear = true }),
      callback = function(args)
        if mise_files.is_mise_file(args.buf) then
          require("otter").activate()
        end
      end,
    })
  end,
},
```

`otter.nvim` 需要[注入查询](#run-commands)，以及为每种内嵌语言配置好的语言服务器。它创建虚拟缓冲区并转发 LSP 请求，不会安装语言服务器。详情见 [otter.nvim 设置指南](https://github.com/jmbuhr/otter.nvim#how-do-i-use-otternvim)。

## 故障排除 {#troubleshooting}

- 运行 `:checkhealth vim.treesitter` 验证已安装的解析器，运行 `:checkhealth vim.lsp` 确认 `mise` 已附加到 `mise.toml`。
- 使用 `:InspectTree`，确认 TOML 的 `run` 值或文件任务的注释与查询的节点类型匹配。上面的查询涵盖 `run` 值；`run_windows` 需要对应的匹配模式。
- 如果提示谓词未知，请先加载 `nvim-treesitter` 的 `init` 块，再打开 mise 文件；也可以移除 `(#is-mise?)`，使查询应用于所有 TOML 文件。
- 如果能高亮，但内嵌的 LSP 功能不可用，请先确认该内嵌语言的服务器能附加到一个独立的常规文件。
