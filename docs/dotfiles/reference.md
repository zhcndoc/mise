---
description: "查找 [dotfiles] 和 [history] 的所有键、各模式接受的键、模式和变体规则、状态以及历史保存的内容。"
socialDescription: "Look up every [dotfiles] and [history] key, pattern rule, status state, and state file."
---

# Dotfiles 配置参考 {#dotfiles-reference}

本页可查阅 `[dotfiles]` 的条目键、各模式接受的键、变体选择器、通配模式语法、状态，以及 mise 为 dotfiles 及其历史保留的状态。后半部分是历史记录参考，介绍检查点保存和略过的内容、恢复、监视程序，以及 [`[history]` 表和历史设置](#configuration-reference)。`[dotfile_groups]` 的键见[组](/dotfiles/groups.html#group-keys)。日常保存、比较及恢复版本，请从 [Dotfiles 历史](/dotfiles/history.html)开始。

## 条目键 {#entry-keys}

整文件条目以目标路径为键，路径必须是绝对路径或以 `~/` 开头。字符串值是 `{ source = "<value>" }` 的简写。

| Key                 | Type            | Meaning                                                                                                                                                                                                                           |
| ------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source`            | path            | The file or directory to deploy. Relative paths start at the declaring config file's directory. Defaults to the target's path under [`dotfiles.root`](/configuration/settings.html#dotfiles.root).                                |
| `mode` | string | `symlink`、`symlink-each`、`copy`、`template`、`absent`、`fnox`、`track` 或 `track-local`。默认为 [`dotfiles.default_mode`](/configuration/settings.html#dotfiles.default_mode)。详见[模式](/dotfiles/managed.html#modes)。 |
| `content` | 字符串 | 内联写入的完整文件。请参阅[内联内容](/dotfiles/content.html#inline-content)。 |
| `permissions` | 八进制字符串 | 目标的权限，如 `"0600"`。单独使用时，只管理现有路径的权限。请参阅[权限](/dotfiles/lifecycle.html#permissions)。 |
| `exclude`           | list of globs   | Paths to skip in a walked source directory or a tracked directory. See [Pattern syntax](#patterns).                                                                                                                               |
| `manifest` | `"git"` | 只部署源仓库 Git 索引中的文件。请参阅[仅部署已提交到 Git 的文件](/dotfiles/targets.html#git-tracked-directories)。 |
| `dot_prefix` | 布尔值 | 将名为 `dot-<name>` 的文件部署为 `.<name>`。请参阅[可见的源文件名](/dotfiles/targets.html#dot-prefix)。 |
| `relative`          | boolean         | `symlink` and `symlink-each`: link by a relative path. Overrides [`dotfiles.relative_symlinks`](/configuration/settings.html#dotfiles.relative_symlinks).                                                                         |
| `main_checkout` | boolean | 对于 `symlink` 和 `symlink-each`，将链接 Git worktree 中的来源改为指向主检出目录中的同一相对路径。详见[从 Git worktree 创建链接](/dotfiles/targets.html#main-checkout)。 |
| `remove_empty` | 布尔值 | 模板渲染结果为空时移除目标。请参阅[模板渲染为空时移除目标](/dotfiles/content.html#remove-empty)。 |
| `create_if_missing` | boolean         | 仅当目标不存在时才写入；已有文件保持不变。详见[仅在文件不存在时创建](/dotfiles/managed.html#create-if-missing)。 |
| `variants`          | list of tables  | Per-machine selection: a target per machine for deployed entries, separate contents for tracked ones. See [Variant selectors](#variant-selectors).                                                                                |
| `depends`           | list of strings | 按名称指定组，按目标路径指定整文件条目；mise 会在渲染或读取此条目前先写入这些依赖。详见[等待其他条目](/dotfiles/lifecycle.html#depends)。编辑项和 track 模式不支持此项。 |
| `requires_tools` | 布尔值 | `mise bootstrap` 在安装 `[tools]` 后才应用此条目。编辑也适用，跟踪模式不适用。请参阅[初始化时等待工具安装](/dotfiles/lifecycle.html#requires-tools)。 |
| `enabled`           | boolean         | `false` turns off an entry inherited from another config file.                                                                                                                                                                    |
| `include`           | list of globs   | Track only: the files a tracked directory saves. See [Select files in a directory](/dotfiles/history.html#choose-which-files-a-directory-saves).                                                                                  |
| `autosave`          | boolean         | Track only: `false` saves the path only on `mise dot save <path>`. See [Save some files only on request](/dotfiles/history.html#save-on-request).                                                                                 |
| `encrypt`           | boolean         | Track only: encrypt contents before saving them to Git. See [Encrypted files](/dotfiles/encryption.html).                                                                                                                         |
| `allow_plaintext` | boolean | 仅用于跟踪，以明文保存直接跟踪且名称类似凭据的文件。详见[凭据过滤规则](#credential-filtering-and-omissions)。 |
| `merge` | `"union"` | 仅适用于跟踪模式，发生冲突时保留双方的行并继续。参见[保留只追加文件的双方内容](/dotfiles/sync.html#union-merge)。 |

A `[dotfiles]` entry takes no `group` key; declare a group's entries under
[`[dotfile_groups.<name>.entries]`](/dotfiles/groups.html#group-entries).

## Edit keys {#edit-keys}

An edit entry is keyed by the target path followed by `/<id>`, such as
`"~/.zshrc/aliases"`. Ids can contain letters, digits, `_`, `-`, and `.`. See
[Edit part of a file](/dotfiles/edits.html).

| Key           | Type                                                | Meaning                                                                                                                                                                                                                             |
| ------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `block`       | string                                              | Inline content to keep between marker comments.                                                                                                                                                                                     |
| `source`      | path                                                | A file with the block content (with `template = "tera"`) or the keys to merge (with `merge`).                                                                                                                                       |
| `template`    | `"tera"`                                            | Render `source` with Tera first.                                                                                                                                                                                                    |
| `comment`     | string                                              | The marker comment prefix. Defaults to one inferred from the file extension.                                                                                                                                                        |
| `line`        | string                                              | One exact line to ensure exists.                                                                                                                                                                                                    |
| `position`    | `"append"` or `"prepend"`                           | Where a missing `line` goes. Defaults to `"append"`.                                                                                                                                                                                |
| `merge`       | `true` 或 `"missing"`                                | 将 `source` 中的键设置到 `.json`、`.jsonc`、`.toml`、`.yaml`、`.yml` 或 `.ini` 目标文件中。`"missing"` 只设置目标中没有值的键；详见[应用可能更改的默认值](/dotfiles/edits.html#merge-missing)。 |
| `format`      | `"json"`、`"jsonc"`、`"toml"`、`"yaml"` 或 `"ini"` | 配合 `merge` 使用；当目标文件扩展名无法表明格式时指定格式，例如为 VS Code 的 `settings.json` 指定 `"jsonc"`。 |
| `prune` | 布尔值 | 仅适用于 `merge = true`。从源中删除某个键后，如果目标中的值仍与 mise 上次写入的值相同，就从目标中移除该键。请参阅[移除已从源中删除的键](/dotfiles/edits.html#merge-prune)。 |
| `permissions` | 八进制字符串 | 仅用于 `merge`：apply 创建目标文件时设置的权限；已有文件会保留原权限。详见[由 mise 创建文件时设置权限](/dotfiles/edits.html#merge-permissions)。 |

`block` 和 `source` 互斥，且都不能与 `line` 结合使用。`position` 只适用于 `line`，`format` 和 `permissions` 只适用于 `merge`，`prune` 只适用于 `merge = true`。没有 `source` 的 `merge` 条目从 [`dotfiles.root`](/configuration/settings.html#dotfiles.root) 下读取目标路径，并且不接受 `block`、`line`、`position` 或 `comment`。编辑条目始终不加密。

## Modes and keys {#modes-and-keys}

下表列出了各类条目接受的整文件配置键。带 `content` 的条目是内联内容条目，只含 `permissions`（没有 `source`、`content` 或 `mode`）的是仅设置权限的条目。每个整文件条目也都接受 `enabled`，内容块、行和合并编辑则不接受。编辑条目如果设置了它，mise 会发出警告并忽略该条目。除 `track` 和 `track-local` 外，各类条目均接受 `depends` 或 `requires_tools`。

| Entry            | Accepts                                                                                                                                                             | Accepted, no effect              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `symlink` | `source`、`relative`、`main_checkout`、`variants`（选择器及 `target`） | `exclude`、`autosave`、`encrypt` |
| `symlink-each` | `source`（目录）、`exclude`、`manifest`、`dot_prefix`、`relative`、`main_checkout`、`variants`（选择器及 `target`） | `autosave`、`encrypt` |
| `copy`           | `source`、`variants`（选择条件和 `target`）；来源为目录时支持 `exclude`、`manifest`、`dot_prefix`；来源为文件时支持 `permissions`、`create_if_missing` | `autosave`、`encrypt` |
| `template`       | `source`（文件）、`permissions`、`remove_empty`、`create_if_missing`、`variants`（选择条件和 `target`） | `exclude`、`autosave`、`encrypt` |
| `content`        | `content`、`permissions`、`create_if_missing`、`variants`（仅选择条件） | `autosave` |
| Permissions only | `permissions`, `variants` (selectors and `target`)                                                                                                                  | `autosave`                       |
| `absent`         | `variants` (selectors and `target`)                                                                                                                                 | `autosave`                       |
| `fnox`           | `permissions`、`variants`（选择条件和 `target`） | `autosave` |
| `track` | `exclude`、`include`、`autosave`、`encrypt`、`allow_plaintext`、`merge`、`variants`（仅限选择器） | |
| `track-local`    | `exclude`, `include`, `autosave`, `allow_plaintext`                                                                                                                 |                                  |

对于 `encrypt`、`relative` 和 `main_checkout`，表中均指 `true` 值。各处均接受 `encrypt = false`、`relative = false` 和 `main_checkout = false`，但仅管理权限的条目和 `track-local` 条目会拒绝任何 `encrypt` 键，包括 `encrypt = false`。有关 `track-local`，详见[仅本机历史记录](/dotfiles/history.html#local-only)。

如果条目设置了该类型不接受的[条目键](#entry-keys)，mise 会发出警告并忽略该条目。对于 `track`，`mise dot paths` 还会将该条目标记为无效。如果键既不属于条目也不属于编辑键，会显示 `unknown key` 警告并忽略该键。其他机器的配置如果含有这样的键，拉取时会拒绝应用。当目录来源设置 `permissions`，或文件来源设置 `manifest` 或 `dot_prefix` 时，命令会报错并停止。同时设置 `permissions` 和 `manifest` 的条目会被忽略并收到警告。

## How entries combine {#how-entries-combine}

- Entries merge across the [config hierarchy](/configuration.html#configuration-hierarchy).
  Whole-file entries merge by target path, and edit entries by target path
  and id. A more local config file replaces an entry with the same key,
  including its variants.
- If a more local declaration is invalid, or none of its variants matches this
  machine, the inherited entry stays active.
- A tracking entry and a deployed entry for the same path are separate
  entries; see [Track files that mise also deploys](/dotfiles/history.html#ownership).
- 与 [`[history]` 表](#configuration-reference)一样，mise 只从系统和全局配置读取跟踪条目。
- mise warns about and skips an entry with an unknown mode or edit operation,
  so a config written for a newer mise still loads.

## Variant selectors {#variant-selectors}

Each element of `variants` selects machines with these keys:

| Key       | Matches                                                                                                                                                                                       |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `os`      | 操作系统（`linux`、`macos`、`windows`）、`unix` 系列，或在其后通过 `/` 指定架构，例如 `linux/arm64` 或 `unix/x64`。列表可匹配其中任一值。                                                |
| `profile` | 通过 `-E` 或 `MISE_ENV` 选择的[配置环境](/configuration/environments.html)。                                                                                                                    |
| `default` | 设为 `true` 时，作为未匹配其他变体时使用的回退项。不能同时设置 `os` 或 `profile`，且每个条目最多只能有一个默认变体。                                                                         |
| `machine` | 设为 `true` 时，为每台机器保存独立版本；详见[每台机器一个版本](/dotfiles/history.html#machine-variants)。它必须是条目唯一的变体，且不能与 `encrypt` 组合。                                      |

A variant with both `os` and `profile` matches only when both do. `profile` 会在其名称出现在所选环境列表中的任意位置时匹配，因此 `MISE_ENV=ssh,work` 会同时匹配 `profile = "work"` 和 `profile = "ssh"`。When several
variants match, mise scores each one and the highest score wins:

| 选择器                        | 分值   |
| ----------------------------- | ------ |
| `profile`                     | 4      |
| `os` 指定单个系统              | 2      |
| `os = "unix"`                 | 1      |
| `/` 后指定架构                 | 另加 2 |

因此，在 Mac 上，`os = "macos"` 的得分高于 `os = "unix"`；只指定 profile 的变体与同时指定系统和架构的变体得分相同。最高分并列时，条目会被视为无效，直到你修正配置。没有任何变体匹配时，mise 会使用 `default` 变体；若未指定，则在该机器上跳过此条目。跳过的跟踪路径既不会在该机器上保存，也不会应用；检查点仍会保留其他机器保存的版本。

部署条目的变体可添加 `target` 来选择路径；详见[不同机器使用不同目标路径](/dotfiles/targets.html#platform-specific-destinations)。跟踪条目的每个变体则会在同一路径下保存独立的内容流；详见[不同机器保存不同内容](/dotfiles/history.html#variants)。

## 匹配模式语法 {#patterns}

整文件条目的 `exclude`、分组的 `exclude`，以及跟踪条目的 `exclude` 和 `include` 中的模式，都相对于条目目录：部署条目和分组以源目录为基准，跟踪条目则以被跟踪目录为基准。

| 模式                   | 匹配对象                                                                |
| ------------------- | ----------------------------------------------------------------------------------- |
| `mise.toml`、`*.md` | 不含 `/` 的名称会在任意深度匹配单个路径组件                                        |
| `nvim/spell`        | 含 `/` 的模式以条目目录为基准：只匹配该路径                                        |
| `/cache`            | 开头的 `/` 也会固定匹配基准，类似 `.gitignore`：只匹配顶层的 `cache` 目录            |
| `nvim/**/*.bak`     | `**` 可跨目录匹配：`nvim/init.bak` 和 `nvim/after/init.bak`                          |
| `sessions`          | 匹配目录的模式会涵盖该目录下的所有内容                                              |

`/nvim/spell` 和 `nvim/spell` 是同一模式。在这些列表中，开头的 `/` 从不表示绝对路径；下文的全局列表规则不同。

在 `include` 列表中，`*` 不会跨过 `/`，这与 `.gitignore` 相同：`rules/*.md` 只选择 `rules` 目录中的 Markdown 文件，而 `rules/**/*.md` 还会选择其子目录中的文件。

::: warning 已弃用：排除模式中的 `*` 可跨越 `/`
在包含 `/` 的 `exclude` 模式中，`*` 仍会跨目录匹配，因此 `"nvim/*.bak"` 也会跳过 `nvim/after/init.bak`。如果某个路径仅因此被跳过，mise 会发出警告。请改用 `**`，未来版本中排除模式的 `*` 会在 `/` 处停止，与 `.gitignore`、包含列表和以 `/` 开头的模式一致。
:::

部署条目的 `exclude` 中若有无效 glob，mise 会报告该模式，但仍会应用列表中的其他模式。跟踪条目的 `exclude` 或 `include` 中若有无效 glob，整个条目都会失效，以免误保存内容。

### 全局排除模式 {#global-exclude-patterns}

由 [`mise dot exclude`](/cli/dotfiles/exclude.html) 写入的 `[history] exclude` 列表，会作用于每个跟踪条目下的路径：

| 模式                   | 匹配对象                                                                |
| ---------------------- | ----------------------------------------------------------------------- |
| `cache`                | 跟踪条目下任意位置名为 `cache` 的文件或目录                             |
| `sessions/**`          | 跟踪条目下任意深度的 `sessions` 目录内容                                |
| `~/.codex/sessions/**` | 该特定目录中的内容                                                      |
| `keys/*.pem`           | 跟踪条目下任意 `keys` 目录中直接包含的 PEM 文件                         |
| `keys/**/*.pem`        | 这些 `keys` 目录中任意深度的 PEM 文件                                   |

- 相对模式会在每个跟踪条目下的任意深度匹配，绝不相对于 Shell 当前工作目录。开头的 `./` 会被忽略。
- 绝对模式可以使用 `~` 开头，并且即使父目录经过符号链接，仍会继续匹配。
- `*` 不跨越路径分隔符，`**` 可以跨越。在 Windows 上，`/` 和 `\` 都是路径分隔符。
- 对路径（或其在跟踪根目录下的父目录）进行匹配的最后一条规则决定是否排除该路径。后续的 `!glob` 可以重新选中被排除目录中的文件。除非后续规则可能选中目录中的内容，否则 mise 会跳过整个被排除目录，不读取其中内容。
- 不会展开环境变量；请使用 `~/` 或绝对路径。`mise dot exclude` 会拒绝包含 `$` 的模式和无效 glob。如果配置中已有此类模式，mise 会发出警告并忽略该规则，其他规则仍会生效。

检查点会记录保存时所用的规则版本。如果回滚无法可靠解释旧检查点所覆盖的范围，会将相关路径报告为已跳过，而不会删除现有文件。

## 状态值 {#status-states}

[`mise dot status`](/cli/dotfiles/status.html) 会为每个需要处理的条目、编辑项和孤立分组文件输出一行，并统计已应用或已跟踪的项目；`--verbose` 会列出全部项目，指定目标路径则只列出这些目标。随后会显示历史记录状态，包括跟踪情况（条目、文件、最新检查点、未保存更改）、仓库信息（远程源、分支、模式和同步时间）、冲突、自动捕获及 Bootstrap。“后续步骤”列表会列出用于处理待办事项的命令。

| 状态                                               | 含义                                                                                         | 处理方式                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `applied`                                          | 目标与条目相符。                                                                               | 无需处理。                                                              |
| `applied (target absent; permissions not applied)` | 仅权限目标不存在。                                                                             | 无需处理，或创建该路径。                                                |
| `applied (a regular file, not a symlink)` | 在 Windows 上，`symlink` 条目的目标是普通文件，例如作为回退的副本。 | 无需操作，详见 [Windows](/dotfiles/targets.html#windows)。 |
| `missing`                                          | 目标或编辑项尚不存在。                                                                         | `mise dot apply`                                                      |
| `differs (<reason>)`                               | 目标存在，但内容、链接或权限不符，或者无法检查。                                                 | 运行 `mise dot diff`，再运行 `mise dot apply`；冲突时添加 `--force`。     |
| `source missing`                                   | 条目源不存在。                                                                                 | 创建源文件，或修正 `source`。                                           |
| `tracked`                                          | `mode = "track"` 条目。`tracked (2 omitted, 1 nested)` 会统计保存时跳过的文件。                | `mise dot paths` 会列出相关文件。                                       |
| `not on this machine (variants: <names>)`          | `track` 条目的所有变体都选择了其他机器，例如当前 profile 未启用。                                | 无需处理，或选择一个变体，例如使用 `-E <profile>`。                      |
| `ambiguous variants (<names> match equally)`       | `track` 条目有两个变体与当前机器匹配程度相同，因此该条目被跳过。                                  | 提高其中一个变体的具体程度。                                            |
| `absent`                                           | `absent` 条目的目标已不存在。                                                                  | 无需处理。                                                              |
| `would remove (<reason>)`                          | `absent` 条目的文件或符号链接仍然存在。                                                         | `mise dot apply`                                                      |
| `orphaned`                                         | 某个分组曾部署该文件，但现在没有活动条目再部署它。                                                | `mise dot apply --prune` 或 `mise dot unapply --group <name>`         |
| `orphaned (changed since applied)`                 | mise 写入后又被修改的孤立文件。                                                                  | 手动删除，或添加 `--force` 删除已修改的副本。                           |

`mise dot status --missing` 会输出相同的行；当任一条目或编辑项的状态为 `missing`、`source missing`、`differs` 或 `would remove` 时，退出状态为 1。孤立文件不会影响退出状态。

### JSON 输出 {#json-output}

`mise dot status --json` 会打印 `files`、`edits` 和 `history`。当取消选择或移除的组留下文件时，还会打印 `orphaned`：

```json
{
  "files": [
    {
      "target": "~/.zshrc",
      "source": "~/.dotfiles/.zshrc",
      "mode": "symlink",
      "origin": {
        "config": "/home/me/.config/mise/config.toml",
        "config_root": "/home/me/.config/mise",
        "environment": [],
        "source": "/home/me/.dotfiles/.zshrc"
      },
      "state": "applied",
      "omitted": 0,
      "nested": 0
    },
    {
      "target": "~/.ssh/config",
      "source": null,
      "mode": "permissions",
      "origin": {
        "config": "/home/me/.config/mise/config.toml",
        "config_root": "/home/me/.config/mise",
        "environment": [],
        "source": null
      },
      "state": "applied",
      "permissions": "0600",
      "reason": "target absent; permissions not applied",
      "omitted": 0,
      "nested": 0
    }
  ],
  "edits": [
    {
      "path": "~/.zprofile",
      "edit": "block:aliases",
      "origin": {
        "config": "/home/me/.config/mise/config.toml",
        "config_root": "/home/me/.config/mise",
        "environment": [],
        "source": null
      },
      "state": "applied"
    }
  ],
  "orphaned": [
    {
      "target": "~/.config/old/app.conf",
      "group": "legacy",
      "state": "orphaned"
    }
  ],
  "history": {
    "enabled": true,
    "tracked_entries": 1,
    "tracked_files": 1,
    "checkpoints": 4,
    "latest": {
      "id": 4,
      "created_at": "2026-10-07T18:12:00Z",
      "trigger": "save",
      "description": "edited ~/.zshrc"
    },
    "unsaved": [],
    "pending_operations": 0,
    "watcher": "running",
    "unavailable": null,
    "health": null
  }
}
```

字段说明：

- `files[].mode` 的值为某种部署或跟踪模式、`content` 或 `permissions`。`files[].state` 和 `edits[].state` 的值为 `applied`、`missing`、`differs`、`source_missing` 或 `tracked`，`orphaned[].state` 的值为 `orphaned` 或 `orphaned_changed`。
- `files[].source` 是包含 `~` 的显示路径。对于 `content`、`permissions`、`absent` 和 `fnox` 条目，值为 `null`。要获取解析后的绝对路径，请使用 `origin.source`。在 Unix 上，`origin` 中非 UTF-8 路径会序列化为 `mise:path-bytes:<base64url>`。
- 仅当条目设置了 `permissions` 时才会出现 `files[].permissions`（八进制字符串）。
- `files[].reason` 会出现在 `differs` 条目上（对于磁盘上仍存在的 `absent` 条目，以 `; will be removed` 结尾）、目标不存在且仅设置权限的 `applied` 条目上，以及没有变体匹配机器或多个变体并列的 `tracked` 条目上。

## 状态文件 {#state-files}

mise 会在 [`MISE_STATE_DIR`](/directories.html) 下保存记录（默认是 `~/.local/state/mise`）。请保留这些记录，mise 需要依靠它们识别自己写入的内容。

| 路径                                           | 内容                                                                                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `$MISE_STATE_DIR/dotfiles/`                    | 每个 `symlink-each` 条目创建的链接                                                                                                        |
| `$MISE_STATE_DIR/dotfiles/targets/`            | 每个目标上次由 mise 写入内容的摘要，以及 mise 创建的父目录                                                                               |
| `$MISE_STATE_DIR/dotfiles/created_dirs.toml` | mise 为各目录类 `symlink-each` 或 `copy` 条目在目标下创建的目录 |
| `$MISE_STATE_DIR/dotfiles/copied_links.toml` | 每个 `copy` 目录条目重建的符号链接 |
| `$MISE_STATE_DIR/dotfiles/groups/`             | 各[分组](/dotfiles/groups.html)部署的文件；分组不再部署后，mise 仍可据此找到这些文件                                                       |
| `$MISE_STATE_DIR/dotfiles/merges/` | 每个设置了 `prune = true` 的合并条目最后写入的键，以及各值的摘要 |
| `$MISE_STATE_DIR/history/repo.git`             | 历史记录：保存检查点的裸 Git 仓库                                                                                                         |
| `$MISE_STATE_DIR/history/` | 可从 Git 重建的检查点索引、操作日志和恢复副本，以及 `health.json`、`watch-schedule.json` 和用于 [`machine` 变体](/dotfiles/history.html#machine-variants)的生成名称 `machine` |
| `$MISE_STATE_DIR/history-local/` | [仅本机历史记录](/dotfiles/history.html#local-only)的独立存储 |
| `~/.config/mise/config.local.toml`             | 由 `mise dot origin set` 写入的 `[history.origin]`                                                                                       |
| `~/.config/mise/conf.d/dotfiles-tracking.toml` | 已由其他 `[dotfiles]` 条目管理的文件所对应的跟踪条目                                                                                      |

mise 会为每个模板目标记录摘要，因此之后启用 `remove_empty` 时仍可安全删除目标。应用操作发现目标与渲染结果完全相同时，也会记录该文件：该文件会被视为由 mise 写入，之后若被修改，删除时就会产生冲突。没有这些记录，mise 就无法删除先前创建的链接或目录、区分自己的模板输出和你的编辑，也无法找到孤立的分组文件。

## 检查点内容 {#what-a-checkpoint-records}

每个检查点都是 `$MISE_STATE_DIR/history/repo.git` 中的一个 Git commit，与编辑的文件分开保存。检查点会将跟踪文件作为普通 Git tree 条目保存，并记录其路径、跟踪设置、变体、加密状态和权限等元数据。

权限元数据涵盖非默认权限：权限不是 `0644` 或 `0755` 的文件、权限不是 `0755` 的跟踪目录，以及跟踪路径与主目录或 mise 配置目录之间权限不是 `0755` 的目录。若在权限为 `0700` 的 `~/.claude` 中跟踪 `~/.claude/settings.json`，检查点会记录该权限，以便新机器重建出私有目录，而不是所有用户均可读取的目录。主目录和 mise 配置目录本身不会被记录。

符号链接保存为链接。如果父目录是符号链接，请跟踪链接本身，再使用实际目录路径跟踪下方文件。主目录和 mise 配置目录本身可以是符号链接，mise 会将它们映射到各机器上的对应目录。

对于过大、特殊类型或不可读取而无法保存的路径，mise 会发出报告。保存其他文件时，它会保留这些路径先前保存的版本。依赖某个检查点前，请核对被略过的路径。排除规则会移除后续检查点中的相应路径。加密失败会中止保存，以免写入明文。

检查点只会恢复文件内容，不会恢复已安装的软件包或服务的运行状态；这些内容请使用系统备份工具恢复，然后运行 `mise bootstrap` 应用恢复后的配置。

### 凭据过滤规则 {#credential-filtering-and-omissions}

未启用加密时，内置文件名规则会排除 `.netrc`、`*.age`、`*.key`、`*.pem`、`*.gpg`、`*.kdbx`、`id_*`、`*token*`、`*secret*`、
`credentials*` 和 `oauth*`。mise 配置目录下的 `github_tokens.toml`、`hosts.yml` 和 `age.txt` 也会被排除。

规则只根据文件自身的名称判断，文件内容和父目录名不参与匹配。`id_ed25519` 和 `id_ed25519.pub` 均匹配 `id_*`，名为 `secrets.fish` 的 shell 函数匹配 `*secret*`。以 `.example`、`.sample` 或 `.template` 结尾的名称（如 `secrets.sh.example`）属于模板，会正常保存。`mise dot save` 和 `mise dot track` 会报告略过的文件，`mise dot status` 会显示略过的数量，`mise dot paths` 会列出各路径及原因。要保存凭据，请先[加密](/dotfiles/encryption.html)。非空的 [`include` 列表](/dotfiles/history.html#choose-which-files-a-directory-saves)也能选择名称类似凭据的文件。

直接跟踪名称看似凭据存储的文件时，`mise dot track` 会询问是否以明文保存。默认答案为否，`--yes` 和管道输入都不能批准此操作。
对于非交互命令（包括将文件列表通过管道传给 `mise dot track` 的脚本），请传入 `--allow-plaintext`；但只有确认该文件可以安全地进入 Git 历史和所有已连接的远程仓库后才这样做：

```sh
mise dot track --allow-plaintext ~/commit-mossy-token.md
```

此选择会以 `allow_plaintext = true` 写入该文件的条目，因此后续保存和其他机器都会使用相同策略，不再询问或警告。
`mise dot paths` 仍会将文件列为明文。真实凭据请使用 `mise dot track --encrypt`。文件尚不存在时也可以通过 `--allow-plaintext` 批准；
如果该路径之后变成目录，目录仍会被跟踪，其内容则遵循常规过滤规则。

### 嵌套仓库 {#nested-repositories}

被跟踪目录中包含自身 `.git` 的目录属于独立仓库。mise 会跳过其内容，并在跟踪、保存、查看状态和列出路径时报告该目录。
历史记录不会保存其中的文件或提交指针。

若要保存嵌套仓库中的工作文件，请将其根目录作为单独条目跟踪：

```sh
mise dot track ~/.hammerspoon/Spoons/SkyRocket.spoon
```

之后，该仓库中的文件会遵循其条目设置，且 `.git` 始终会被排除。父条目的 include 模式不会进入嵌套仓库。
也可以让安装该仓库的工具继续管理它，或移除其 `.git`，将目录视为普通文件。

检查点会记录被略过的仓库，回滚时会保留这些路径下的文件，即使 `.git` 已被移除。如果共享历史含有提交指针，拉取和接管时会跳过它们，避免恢复不可用的 Git 对象或移除已有检出目录。

### 缓存目录 {#cache-directories}

被跟踪目录下含有有效 [`CACHEDIR.TAG`](https://bford.info/cachedir/) 的目录是缓存。Cargo 的 `target/` 就是其中之一，许多其他工具也会标记自己的缓存。mise 不会读取或保存在这些目录里的内容，`include` 和 `!glob` 规则也不会使它们恢复为可保存文件。`mise dot files -r` 会列明它们位于缓存目录。如果确需保存，请为该缓存目录创建独立的跟踪条目。

`node_modules` 目录没有标记。如果一次保存从中读取 1,000 个或更多文件，mise 会建议将它们排除，以免再次遍历这些目录：

```sh
mise dot exclude node_modules
```

### 捕获警告 {#capture-warnings}

include 列表选中名称像凭据的文件并将其以明文存储时，保存操作会发出警告。include 列表发生变化、排除早期检查点中包含的文件时也会报告：
这些路径不会再出现在新检查点中，但其早期版本仍保留在 Git 历史中。

include 模式也会选择之后创建的匹配文件。若 `~/.config/fish` 设置了 `include = ["**"]`，之后新增的 `functions/secrets.fish` 会在下次捕获时以明文保存并发出警告。
警告不会阻止保存或共享，因此后台保存可能会在你看到警告之前就将文件共享到远程仓库。若要加密该目录下选中的所有文件，请在保存私密文件前于条目中设置
`encrypt = true`。已保存版本的处理方法见[从历史中移除明文](/dotfiles/encryption.html#remove-plaintext-from-history)。

警告会显示在执行保存的命令中：

| 保存方式                   | 查看警告的位置                                                          |
| -------------------------- | ---------------------------------------------------------------------- |
| 显式保存或跟踪             | 对应命令的输出                                                          |
| Bootstrap                  | bootstrap 命令运行期间                                                  |
| Watcher 或自动应用         | 下一次除 `watch` 外的 `mise dot` 命令，或 `mise bootstrap`               |

例如，watcher 应用范围更小的 include 列表后，`mise dot paths` 会先打印待处理提示，指出包含被排除路径的早期检查点，然后列出当前选择范围。
每条警告在一次命令中只显示一次，即使命令失败也一样。后台保存产生的警告，或后续失败操作的保护性检查点产生的警告，会留待下一次前台命令显示。

### 操作检查点 {#operation-checkpoints}

会更改或捕获跟踪文件的命令会在操作前后保存检查点，例如 `mise bootstrap` 及其 part 子命令，以及 `mise dot apply`、`add`、`unapply`、`edit`、`rollback`、`undo`、`pull` 和 `capture`。元数据会记录操作标签和两个检查点之间的关联，供 `mise dot undo` 与 `mise dot history diff --operation` 使用。原始命令参数、环境内容和临时恢复副本不会写入已提交的元数据。

操作更改 `autosave = false` 的跟踪文件时，会先保存该文件的实际内容；无关的手动编辑仍保持未保存状态。如果操作多次写入同一文件，操作前检查点仍会保留首次写入前的内容。这些检查点中的加密文件也会保持加密。

`undo` 会使用操作前检查点还原该操作更改的跟踪路径。操作写入的未跟踪文件只会在完成或恢复中断的写入时使用临时恢复副本；操作之后这些副本会被删除，因此未跟踪文件无法撤销。

[`mise dot capture`](/dotfiles/history.html#capturing-an-external-command) 如果被终止，下一条修改历史的命令会恢复未完成的操作记录。被包装命令的写入不会逐条记录。如果它取消跟踪某个文件，操作后的检查点会跳过该文件，较早的检查点仍可用，恢复也会保留该文件未跟踪的状态。

## 恢复机制 {#recovery-details}

回滚修改任何文件前，mise 会先将当前内容保存在 `rollback-before` 检查点中。如果无法保存所有将要修改的文件，就会在写入前停止。保存检查点后，mise 会再次检查计划，并在替换每个路径前再次检查；如果并发编辑导致计划失效，操作就会停止。

文件会逐个写入，日志会记录每个受影响的路径，因此操作中断时可能已有部分写入完成。运行 [`mise dot recover`](/cli/dotfiles/recover.html) 可重试尚未完成的写入。重试绝不会覆盖后续编辑；如果无法继续，会保留这些编辑和恢复副本，并列出需要检查的路径。若要接受当前文件状态：

```sh
mise dot recover <operation> --keep-current
```

确认后，mise 会丢弃该操作的临时恢复副本，并保留当前文件和已提交历史。未解决的恢复数据会一直保留，直到你处理完毕。

普通 Bootstrap 写入若无法保存临时恢复内容（例如文件过大），会发出警告并继续；此类写入中断后无法自动恢复。Pull、rollback 和 undo 若缺少所需恢复数据，则会拒绝写入。关闭历史记录后，普通 Bootstrap 仍可在没有历史存储的情况下运行，但显式历史命令仍需要恢复数据。

## 历史记录锁 {#history-lock}

记录历史的操作会锁定 `MISE_STATE_DIR` 中的历史存储。运行过程中需要记录历史时，默认最多会等待该锁 30 秒；[`history.lock_wait`](/configuration/settings.html#history.lock_wait) 可更改等待时间。例如，`MISE_HISTORY_LOCK_WAIT=5m mise dot save` 最多等待五分钟，设为 `0` 则会立即失败。`mise dot watch` 和 `mise dot recover` 从不等待。

如果没有任何跟踪文件且尚无历史记录，`mise bootstrap` 只会在首次重写 dotfile 或编辑项时访问历史存储，以便保留用于恢复中断写入的私有日志。如果此时另一个 mise 进程持有锁，当前操作会发出警告并在没有日志的情况下继续，而不是失败。如果运行开始时没有内容需要记录，但结束前声明了跟踪项，则会在结束时以相同等待时长再次尝试。如果锁仍被占用，或者先前已有写入在没有日志的情况下运行，mise 会警告结果未被记录，但仍保留操作结果。

## 监视器 {#watcher-reference}

The [watcher](/dotfiles/history.html#automatic-saves) watches tracked
directories recursively. For a tracked file it watches the parent directory,
and for a missing path the nearest existing parent. It never watches files
with `autosave = false`. Only one watcher runs per history store.

### 自适应调度 {#adaptive-scheduling}

mise 为每个受跟踪文件独立安排保存时间：

| 阶段 | 行为 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 普通编辑 | 在 [`history.watch.debounce`](/configuration/settings.html#history.watch.debounce) 指定的时间内没有新更改后保存。使用基础间隔的文件会在最后一个文件停止变化后批量保存，最晚不超过首次编辑后 30 秒。 |
| 持续变化 | 自上次保存以来至少发生两次编辑，且在稳定期内再次发生编辑时，将文件的保存间隔加倍（最长为 [`history.watch.max_interval`](/configuration/settings.html#history.watch.max_interval)）。 |
| 趋于稳定 | 等待延长后间隔的一部分时间（最长五分钟）再保存最终内容，随后若连续四个间隔没有变化（至少五分钟），则恢复基础间隔。 |
| 合并检查点 | 如果自动保存只更改了最新检查点中的文件，且该检查点同样是自动创建的、创建尚不足五分钟且未同步，则替换该检查点（保留编号和开始时间）。更改跟踪设置、显式保存或同步都会创建新检查点。 |

调度范围与持久化：

- 延长的间隔只影响频繁变更的文件。其他文件仍正常保存，显式保存和保护性检查点（初始化、回滚、撤销）会立即执行。频繁变更的文件仍会定期保存（不会被排除或改为手动保存）。在其他检查点或完整扫描期间，它们会保留上次保存的版本，直到各自的保存时间到来。
- 保存计划、上次保存时间和待保存编辑次数保存在 `watch-schedule.json` 中，重启后仍会保留（启动时，即使频繁变更的文件在停止期间有过编辑，也会保留其已保存版本，直至到达保存时间）。对 `history.watch` 设置的更改会实时生效。
- 完整扫描发现新的跟踪条目时，即使设置了 `autosave = false` 也会保存首个版本。后续扫描会沿用该版本，直到你运行 `mise dot save`。

### 扫描与失败 {#reconciliation-and-failures}

The watcher also scans every tracked file to catch changes that filesystem
notifications missed: at startup, at shutdown, when configuration changes, and
every [`history.watch.reconcile`](/configuration/settings.html#history.watch.reconcile).
Set that setting to `0` to turn off the periodic scan. Edits to your global
config, including `conf.d/`, reload the tracked paths and update the watches,
and setting `history.enabled = false` stops the watcher.

尚不存在的跟踪路径会在出现后保存。即使错过通知且已关闭定期扫描，每分钟一次的检查也会发现该路径。

保存失败的内容会保持待处理状态，并按逐渐增长的间隔重试，间隔从一秒增加到五分钟。若保存与 bootstrap、rollback 或 undo 操作重叠，监视器会等待该操作完成后重试。关闭时，监视器会短暂等待正在运行的操作，并报告无法保存的内容。

监视器每分钟都会检查启动时使用的 mise 可执行文件是否已被替换。升级后，它会先保存待处理内容，再以失败状态退出，以便服务管理器使用新版本重新启动它。手动运行 `mise dot watch` 启动的监视器会停止，需要你重新启动。如果该可执行文件已被删除且没有替代文件，监视器会继续运行，而 `mise dot status` 和 `mise doctor` 会报告它已过期；请运行 `mise bootstrap services apply` 重启它。可执行文件恢复后，该报告会消失。

### 描述命令 {#describe-command}

设置 [`history.describe_command`](/configuration/settings.html#history.describe_command) 后，监视程序会调用它为[每个保存的检查点生成描述](/dotfiles/history.html#descriptions-from-an-agent)。该命令通过标准输入接收一个 JSON 对象：

| 字段 | 内容 |
| ------------------------------ | ----------------------------------------------------------- |
| `uuid` | 检查点的 UUID |
| `trigger` | 检查点的触发原因 |
| `description` | mise 生成的描述 |
| `added`、`modified`、`removed` | 发生变更的路径 |
| `diff` | 有变更的未加密文件的统一差异，最多 64 KiB |
| `diff_truncated` | 差异在达到限制时截断则为 `true` |

内容通过标准输入传给命令，不经过 shell 插值。对于变体文件，差异比较各检查点中保存的变体。这也适用于跟踪的变体目录中新增或移除的文件。

命令输出的一行文本（最多 200 个字符）会成为检查点说明，并记录 `description_source: command`。命令运行前会先保存检查点。
如果命令失败、没有输出，或运行超过 30 秒，检查点会保留其计算所得的说明。每个由 watcher 保存的检查点只运行一次描述命令，
并且一次只运行一个；文件系统事件和重试不会触发额外运行。

### `mise dot watch` 的输出与退出码 {#watch-output}

[`mise dot watch --json`](/cli/dotfiles/watch.html) 每行会输出一个 JSON 对象。事件类型包括 `started`、`already-running`、`captured`、`unchanged`、`deferred`、`replan`、`throttled`、`settled`、`degraded`、`sync`、`synced`、`sync-error`、`applied`、`described`、`describe-error`、`describe-skipped`、`outdated`、`restarting`、`unsaved`、`unavailable`、`disabled`、`error` 和 `stopped`。

历史记录已关闭，或该存储已有其他监视器运行时，`mise dot watch` 以 0 退出；Git 不可用、无法打开存储或无法安装任何监视器时则以 1 退出。`mise dot watch --once` 会执行一次扫描和同步；如果保存被延迟或失败，或与远程源同步失败，则以 1 退出。

## 保留规则 {#retention}

mise 会无限期保留全部可达的 Git 历史，检查点不会过期或压缩。取消跟踪路径不会抹掉旧提交，加密最新版本也不会移除旧的明文，详见[从历史中移除明文](/dotfiles/encryption.html#remove-plaintext-from-history)。要清除某个路径已保存的版本，请参阅[从历史中清除文件](/dotfiles/history.html#purge)。

## 历史配置 {#configuration-reference}

历史记录功能读取两个配置表。`[history]` 指定保存哪些内容以及保存位置，mise 只从全局和系统配置读取它，不会读取项目配置。
`[settings.history]` 包含控制 watcher 和同步的[设置](/configuration/settings.html)，也可以通过 `mise settings` 或环境变量设置。

| 表 | 键 | 用途 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[history]` | `exclude` | 不纳入历史记录的通配模式，见[全局排除模式](#global-exclude-patterns) |
| `[history]`                | `git_email`                                                                                                   | 历史提交的作者和提交者邮箱；详见[按机器区分提交](/dotfiles/sync.html#identify-commits-by-machine)                                                    |
| `[history]` | `git_name` | 历史提交的作者和提交者名称，见[按机器识别提交](/dotfiles/sync.html#identify-commits-by-machine) |
| `[history]` | `machine` | [`machine` 变体](/dotfiles/history.html#machine-variants)使用的本机名称 |
| `[history.reload]` | `"<glob>" = "<command>"` | 在 rollback、undo、pull 或 apply 写入匹配的文件后运行的命令，见[重新加载应用](/dotfiles/history.html#reload-an-application-after-restoring-files) |
| `[history.encryption]`     | `recipients`                                                                                                  | 加密文件的公钥；详见[加密文件](/dotfiles/encryption.html)                                                                                            |
| `[history.origin]`         | `url`, `branch`                                                                                               | 远程仓库；`mise dot origin set` 会写入 `config.local.toml`；详见[跨机器同步](/dotfiles/sync.html)                                                   |
| `[settings.history]` | `enabled`、`sync`、`sync_interval`、`fetch_interval`、`notify`、`lock_wait`、`allow_plaintext_history`、`allow_secret_values`、`describe_command` | 控制历史保存时机和同步方式 |
| `[settings.history.watch]` | `debounce`、`max_interval`、`reconcile` | 监视程序的时间设置，见[自适应调度](#adaptive-scheduling)与[扫描和失败](#reconciliation-and-failures) |

设置可以用 TOML 表表示，例如：

```toml
[settings.history]
sync = "manual"
notify = false
```

`allow_plaintext_history`、`allow_secret_values` 和 `describe_command` 只从全局或系统配置读取。

<script setup>
import Settings from '/components/settings.vue';
</script>
<Settings child="history" :level="3" />
