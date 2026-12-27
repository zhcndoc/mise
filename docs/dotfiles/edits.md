---
description: "管理由其他程序维护的文件中的代码块、单行或少量键值，保留文件其余部分不变。"
socialDescription: "在由其他程序维护的文件中管理代码块、行或键值。"
---

# 编辑文件片段 {#edit-part-of-a-file}

编辑条目只管理文件中的一部分，其余内容保持不变：可以是标记注释之间的代码块、单行，或 JSON、TOML、YAML、INI 文件中的少量键值。适用于你或应用也会手动编辑的文件。

编辑条目位于 `[dotfiles]` 中。每个键由目标路径和标识该文件中编辑项的 ID 组成：

```toml
[dotfiles]
"~/.zshrc/aliases" = { block = '''
alias ll='ls -l'
alias la='ls -la'
''' }
"~/.ssh/config/include" = { line = "Include ~/.ssh/config.d/*", position = "prepend" }
"~/.gitconfig/identity" = { source = "snippets/git-identity.tmpl", template = "tera" }
```

例如，`"~/.zshrc/aliases"` 会以 ID `aliases` 编辑 `~/.zshrc`。ID 可以包含字母、数字、`_`、`-` 和 `.`。`mise dot apply` 会与其余 `[dotfiles]` 配置一并应用编辑项；`mise dot status` 和 `mise dot diff` 也会报告这些编辑项。

若要将 `mise activate` 添加到 Shell 启动文件，请使用 [Shell 激活](/bootstrap/shell.html)，而不要手动编写代码块。

## 代码块 {#blocks}

`block` 位于两个标记注释之间，标记名称由条目 ID 决定。上方的 `aliases` 条目会写入：

```sh
# >>> mise:aliases >>> managed by mise — do not edit between markers
alias ll='ls -l'
alias la='ls -la'
# <<< mise:aliases <<<
```

应用编辑时会替换标记之间的内容。如果文件中没有该代码块，mise 会将它追加到文件末尾。文件中的其他内容保持不变。

mise 会根据文件扩展名选择标记注释：Lua 使用 `--`，`.vim` 文件使用 `"`，Lisp 使用 `;;`，INI 使用 `;`，JavaScript、Go 和 Rust 等类 C 语言使用 `//`，其他文件则使用 `#`，包括没有扩展名的文件（例如 `.zshrc`）。设置 `comment = "..."` 可使用其他前缀。`~/.vimrc` 没有扩展名，因此默认使用 Vim 不会识别为注释的 `#`；编辑 `~/.vimrc` 时请将 `comment = '"'`。

JSON 等不支持行注释的文件不能使用代码块。若要设置 JSON、TOML、YAML 或 INI 文件中的键，请使用 [merge 条目](#merge)；否则请[管理整个文件](/dotfiles/managed.html)。

### 从文件读取代码块内容 {#block-content-from-a-file}

若要将代码块内容单独存放在文件中，而不是直接写入配置，请像上方的 `identity` 条目那样设置 `source` 和 `template = "tera"`。mise 会在写入代码块前使用 [Tera](/templates.html) 渲染该文件；不含 Tera 语法的内容会原样保留。相对 `source` 路径以声明此条目的配置文件所在目录为基准。只有 `source` 的配置表属于[整文件条目](/dotfiles/managed.html#whole-file-entries)，而不是编辑项。

## 单行 {#lines}

`line` 条目会在指定内容尚不存在时添加该行。默认情况下 mise 会将其追加到文件末尾；设置 `position = "prepend"` 可将其插入文件开头。该行存在后，后续应用不会移动它。包括换行符在内的其他字节均保持不变。值必须是单行；多行内容请使用代码块。

## 设置配置文件中的键 {#merge}

有些应用会将自身状态写入你想管理的配置文件：Codex 会重写 `~/.codex/config.toml`，Claude Code 会重写 `~/.claude/settings.json`，其他工具也可能在每次更改时重写 YAML 文件。`symlink` 或 `copy` 条目会与应用争用整个文件，而应用重写文件后，代码块也会丢失。

`merge` 条目只管理其源文件中包含的键。文件中的其他内容仍由应用管理：

```toml
[dotfiles]
"~/.codex/config.toml/shared" = { source = "codex/shared.toml", merge = true }
"~/.claude/settings.json/shared" = { source = "claude/shared.json", merge = true }
"~/.omp/agent/config.yml/shared" = { source = "omp/shared.yml", merge = true }
```

来源文件包含需要的键，并使用与目标相同的格式。mise 会根据目标的 `.json`、`.jsonc`、`.toml`、`.yaml`、`.yml` 或 `.ini` 扩展名推断格式。如果文件扩展名无法表明格式，请将 `format` 设为 `"json"`、`"jsonc"`、`"toml"`、`"yaml"` 或 `"ini"`：

```toml
[dotfiles]
"~/.config/Code/User/settings.json/shared" = { source = "vscode/shared.json", merge = true, format = "jsonc" }
"~/.config/pip/pip.conf/shared" = { source = "pip/shared.conf", merge = true, format = "ini" }
```

With `codex/shared.toml` containing:

<!-- schema: skip -->

```toml
model = "gpt-5"

[tui]
theme = "light"
```

applying sets `model` and `tui.theme` and leaves the rest of
`~/.codex/config.toml` as it is, including `[plugins.*]` tables and comments
the application wrote. A missing target is created from the source.

### 键的合并方式 {#how-keys-merge}

- 两边均存在的表和对象会递归合并。其他所有值（包括数组）均由源文件的值替换。
- 仅存在于目标中的键保持原样。从源中删除键时，该键仍保留在目标中，除非该条目设置了 [`prune = true`](#merge-prune)。
- `mise dot status` 和 `mise dot diff` 只检查仍在源中的键，以及使用 `prune` 时从源中移除的键。因此，应用自行添加的键不会显示为配置偏差。
- 与块编辑一样，`template = "tera"` 会在合并前渲染源文件。
- 省略 `source` 时，会在 [`dotfiles.root`](/configuration/settings.html#dotfiles.root) 下按目标路径读取文件（例如 `"~/.codex/config.toml/shared" = { merge = true }` 会读取 `<dotfiles.root>/.codex/config.toml`）。
- 如果两个合并条目将同一文件中的同一个键设为不同的值，就会被拒绝。对于 `template = "tera"` 条目，只有在同一次运行中应用两个条目时才会检查冲突（筛选到单个目标时不检查）。mise 不会比较同一文件上的合并条目与块编辑或行编辑，因此请勿让两者管理同一个键。

### 支持的格式 {#supported-formats}

| 格式 | 扩展名 / `format` | 行为 |
| ---------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| TOML、YAML | `.toml`、`.yaml`、`.yml` | 原地编辑，保留注释、键顺序及未改动键的格式。 |
| JSON | `.json` | 保留键顺序和缩进，只在托管的键有差异时重写。不接受注释（请改用 `jsonc`）。 |
| JSONC | `.jsonc`、`format = "jsonc"` | 与 TOML 和 YAML 一样原地编辑，保留注释、缩进、尾随逗号和未改动的键（源文件同样适用）。不接受其他 JSON5 语法，例如单引号字符串或不带引号的键。 |
| INI | `.ini`、`format = "ini"` | 遵循 Python `configparser` 的规则，使用 `[name]` 节（顶层键不属于任何节）、`key = value` 或 `key: value`（也接受无值的键）、缩进的续行（包括空行），仅支持以 `#` 或 `;` 开头的整行注释（`a = b ; c` 会在值中保留 `; c`）。节和键均为扁平结构且区分大小写，重复时以最后一个值为准，未改动的行绝不会被重写。 |

如果目标文件无法按配置的格式解析，mise 会报告问题，绝不会覆盖它。

### 移除已从源中删除的键 {#merge-prune}

默认情况下，从源中删除键后，它仍会保留在所有曾合并它的目标中。设置 `prune = true` 可以同步移除这些键：

```toml
[dotfiles]
"~/.codex/config.toml/shared" = { source = "codex/shared.toml", merge = true, prune = true }
```

假设 `codex/shared.toml` 启用了一个插件：

<!-- schema: skip -->

```toml
[plugins."old@market"]
enabled = true
```

从源中删除该表后，`mise dot status` 会将条目报告为 `differs (no longer in the source: plugins."old@market".enabled)`，而 `mise dot apply` 会移除该键及因此变空的表。

- mise 会记录该条目写入的键及每个值的摘要。从首次启用 `prune = true` 的应用开始记录，因此此前已从源中移除的键会保留。删除键之前，先用 `prune = true` 应用一次。
- 只有键的值仍与 mise 上次写入的值相同时，才会移除该键。如果值已改变，应用时会保留它并提示一次，之后不再将它视为由 mise 管理。
- 如果同一文件的另一个合并条目会设置某个键，该键就会保留。只应用部分条目，而同一文件还对应一个模板条目时，会等到两者一起应用才移除。向 `status` 和 `diff` 传入目标参数，也会显示相同的结果。
- 对于 YAML，非文本键（例如 `80:`）、带标签的映射以及内部含标签的列表会保留，并提示同样的信息，因为 mise 无法判断应用是否更改过它们。
- 数组作为单个值处理，所以移除其中一项属于普通的数组变更。
- 源中的每个键都视为由 mise 管理，即使目标文件原先已有该键。[从符号链接切换到合并](#switch-from-symlink-to-merge)时，先删去源中不归你管理的键，再添加 `prune`。
- `prune` 需要设置 `merge = true`。当 `merge = "missing"` 时，值可能由应用选择，所以 mise 会忽略同时使用这两个设置的条目并发出警告。
- 删除整个条目不会移除任何键。要移除它写入的所有键，请清空源文件并应用，然后再删除条目。
- `mise dot unapply` 会保留文件中的键，但不再将它们视为由 mise 管理。使用 `--group` 时，这也适用于该分组中的合并操作所写入的内容。
- 条目的身份由目标、ID 和声明它的配置文件共同确定，因此其他项目中的条目不会删除当前条目写入的内容。将某个条目移到另一个配置文件时，请先应用一次，再从源中删除键。
- 下一次加载配置文件的 `mise dot apply` 或 `mise bootstrap` 会丢弃已删除条目的记录。如果在此之前加回该条目，它仍管理原来的键。
- 在通过 [`mise bootstrap remote`](/bootstrap/remote.html) 接收项目副本的主机上，配置文件由它在项目内的路径标识。在不同项目中为同一个文件定义条目时，请为这些条目使用不同的 ID。

### 从符号链接切换到合并 {#switch-from-symlink-to-merge}

将合并条目指向原 `symlink` 条目使用的同一源文件。如果目标是指向该源的链接，`mise dot apply` 会在合并前将链接替换为普通文件副本，这样之后将源文件精简到只含托管键时，应用自身的键仍会保留。目标若链接到其他位置则会被拒绝。

### Defaults the application may change {#merge-missing}

Some keys are worth shipping as a default but belong to the application once
it has picked a value, such as the model a `/model` command writes. Use
`merge = "missing"` for those. It sets only the keys the target has no value
for, next to a regular `merge = true` entry for the keys you enforce:

```toml
[dotfiles]
"~/.codex/config.toml/shared" = { merge = true }
"~/.codex/config.toml/defaults" = { source = "codex/defaults.toml", merge = "missing" }
```

- A key the target already has keeps its value, even a different one. A key
  the application removes is filled in again on the next apply.
- A table that exists on both sides is compared key by key, so a default
  inside it is added without touching its siblings. A value that is not a
  table counts as present, so a source table under it is skipped.
- `mise dot status` and `mise dot diff` report only missing keys, never a
  differing value.
- A `missing` entry never conflicts with another entry for the same key: the
  other entry's value wins whichever applies first.

### 由 mise 创建文件时设置权限 {#merge-permissions}

`merge` 条目可使用 `permissions` 设置权限，值为八进制字符串，例如 `"0600"`。apply 创建目标文件时，mise 会设置该权限；如果文件已存在，则不会更改权限，因为该文件由写入它的应用管理。这适合先用占位内容初始化、之后再填写的文件，例如令牌文件：

```toml
[dotfiles]
"~/.config/mise/conf.d/private.local.toml/seed" = { source = "templates/private.toml", merge = "missing", permissions = "0600" }
```

首次 apply 会根据来源创建文件，并设为 `0600`。之后的 apply 只会添加缺少的键，因此你填写的令牌会保留；如果文件被删除，也会重新创建。若还要保留现有文件的权限，请为同一路径添加[仅设置权限的条目](/dotfiles/lifecycle.html#permissions)。同一文件的 merge 条目若声明了不同权限，mise 会拒绝应用；在 Windows 上，`permissions` 会被忽略并显示警告。代码块和单行编辑不支持 `permissions`。

### 为缺失的键填入密钥 {#merge-secrets}

A `merge = "missing"` entry with `template = "tera"` can call
<code v-pre>{{ secret(name="...") }}</code> for a declared
[secret input](/bootstrap/secrets.html). mise reads or prompts for a secret only
when the key it fills is missing from the target, so a key you have already
set never asks for its value again:

```toml
[bootstrap.secrets]
github_token = "MISE_GITHUB_TOKEN"
npm_token = "NPM_TOKEN"

[dotfiles]
"~/.config/mise/conf.d/private.local.toml/seed" = { source = "templates/private.toml", template = "tera", merge = "missing", permissions = "0600" }
```

```toml
# templates/private.toml
[env]
MISE_GITHUB_TOKEN = "{{ secret(name='github_token') }}"
NPM_TOKEN = "{{ secret(name='npm_token') }}"
```

在新机器上运行 `mise dot apply --prompt-secrets` 时，系统会提示输入这两个令牌并创建文件。之后在来源中添加 `PYPI_TOKEN` 并再次 apply，mise 只会提示输入该令牌，其他两个令牌保持不变。

| 方面 | 行为 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `status` 和 `diff` | 不读取密钥，也不提示输入密钥。缺少的键显示为缺失，差异中显示 <code v-pre>‹secret:name›</code>。 |
| `mise bootstrap` | 所需的键取决于应用时的文件，因此无法提前预检这些密钥。密钥不可用时，运行会在相应条目处停止。 |
| 声明 | 每个 `secret()` 都必须在 `[bootstrap.secrets]` 中声明，即使目标键已存在。 |
| 模板表达式 | 直接插入每个 `secret()`，不要使用会修改或丢弃占位符的过滤器（如 `\| upper`）。 |
| 转义 | 值会按原样插入，因此可能需要根据目标格式转义引号或换行符。如果合并后的文件解析失败，mise 会报告错误，但不会打印密钥文本。 |
| `merge = true` | 不能使用 `secret()`，因为强制合并会覆盖你后来更改的值。 |

## Conflicts and removal {#conflicts}

应用编辑无需 `--force`。代码块标记损坏或目标为符号链接时，mise 会报错。请将编辑指向实际要更改的文件。要通过 `[dotfiles]` 编辑 `/etc/hosts` 等 root 所有的文件，需以 root 身份运行 mise，详见[主目录以外的文件](/dotfiles/targets.html#root-owned-files)。若要以普通用户身份在此类文件中维护代码块，请在 [`[bootstrap.files]`](/bootstrap/files.html#blocks) 中声明。文件系统拒绝更改时，它会使用 root 权限执行。

从配置中删除编辑条目后，文件会保留该条目写入的内容块、行或键。[`mise dot unapply`](/cli/dotfiles/unapply.html) 会同时移除内容块和标记。普通行没有标记可以证明是 mise 添加的，因此需要 `mise dot unapply --force` 才能移除。合并的键会保留，因为应用可能已经更新过它们；`unapply` 也会清除 [`prune`](#merge-prune) 使用的记录。

编辑条目按目标路径和 ID 在各配置文件间合并，更具体的配置会替换相同 ID 的编辑。在 [dotfile 组](/dotfiles/groups.html#group-edits)中声明的编辑只在选中该组时应用。[参考](/dotfiles/reference.html#edit-keys)列出了所有编辑键。若编辑条目使用 `mode`、`variants`、`enabled` 等整文件条目的键，mise 会发出警告并忽略该条目。
