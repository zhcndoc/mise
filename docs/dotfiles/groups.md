---
description: "将整个 dotfiles 目录树作为命名组部署，并为每台机器选择要应用的组。"
socialDescription: "将 dotfiles 目录树作为组部署，并为每台机器选择要应用的组。"
---

# 文件组 {#groups}

组是一棵有名称的 dotfiles 目录树，可按应用或机器角色划分。mise 无需逐项列出，就能部署树中的所有文件；每台机器可以选择要应用哪些组。

## 定义组 {#define-a-group}

使用 `[dotfile_groups.<name>]` 表声明一个组：

```toml
[dotfile_groups.zsh]
root = "zsh"           # links ~/.dotfiles/zsh/.zshrc to ~/.zshrc

[dotfile_groups.home]
root = "home"          # ~/.dotfiles/home
target = "~"
mode = "symlink-each"
dot_prefix = true
exclude = ["README.md"]
```

mise 遍历组的源目录，将每个文件部署到目标目录下相同的相对路径。表中省略 `root` 时，会部署与组同名的目录，因此没有 `root` 的 `[dotfile_groups.zsh]` 也会读取 `~/.dotfiles/zsh`。相对 `root` 路径始终以 [`dotfiles.root`](/configuration/settings.html#dotfiles.root) 为基准。组名可以包含字母、数字、`-`、`_` 和 `.`。更具体的配置文件定义同名组时，其表会替换整个组。

### 组键 {#group-keys}

| Key              | Default        | Meaning                                                                                                                                                                                                                    |
| ---------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `root` | 组名 | 要部署的目录树。相对路径以 `dotfiles.root` 为基准。 |
| `target` | `~` | 部署目录树的目标目录。此值是模板，见[目标路径模板](#group-target-templates)。 |
| `mode` | `symlink-each` | `symlink-each` 会逐个链接文件，`copy` 会逐个复制文件并[重建符号链接](/dotfiles/managed.html#modes)，`symlink` 则链接整个目录树。`dot_prefix`、`manifest` 和 `entries` 需要使用 `symlink-each` 或 `copy`。 |
| `exclude`        |                | Paths under the root to skip, using the [pattern syntax](/dotfiles/reference.html#patterns).                                                                                                                               |
| `dot_prefix` | `false` | 将名为 `dot-<name>` 的文件部署为 `.<name>`，见[可见的源文件名](/dotfiles/targets.html#dot-prefix)。 |
| `manifest` | | `"git"` 仅部署 Git 索引中的文件，见[仅部署已提交到 Git 的文件](/dotfiles/targets.html#git-tracked-directories)。 |
| `relative` | | 使用相对路径建立链接，见[相对符号链接](/dotfiles/targets.html#relative)。 |
| `depends`    |                | 按名称指定组、按目标路径指定整文件条目；mise 会先写入这些依赖，再写入此组及其条目。详见[等待其他条目](/dotfiles/lifecycle.html#depends)。 |
| `requires_tools` | `false` | `mise bootstrap` 会在安装 `[tools]` 后部署此分组及其条目，见[初始化时等待工具安装](/dotfiles/lifecycle.html#requires-tools)。 |
| `entries`        |                | Whole-file entries for parts of the tree; see [Group entries](#group-entries). Requires `symlink-each` or `copy`.                                                                                                          |

A group with `mode = "symlink"` and an `entries` table is invalid: mise warns
and ignores the whole group. With `symlink`, mise also ignores `dot_prefix`
and `manifest`.

### 目标路径模板 {#group-target-templates}

组的 `target` 是一个模板，其渲染方式与[变体的目标](/dotfiles/targets.html#platform-specific-destinations)相同，因此可根据机器的环境决定组的部署目录：

```toml
[dotfile_groups.home]
root = "home"
target = "{{ env.HOME }}"
```

模板可使用 `vars` 和每个配置文件都有的上下文（`env`、`xdg_config_home`、`config_root` 等），但不能使用 `exec()`。渲染结果必须为绝对路径或以 `~/` 开头的路径，否则 mise 会发出警告并忽略整个组。如果渲染失败的模板读取了 `vars`，且本机选中了该组，则 `apply`、`status`、`diff` 和 `unapply` 会失败，历史命令只会发出警告。组条目的 `source` 也可以是[模板](/dotfiles/managed.html#source-templates)，`root` 则不可以。条目的键不会被渲染，因此模板化目标下的条目以完整路径为键。

## Group entries {#group-entries}

`[dotfile_groups.<name>.entries]` describes parts of the tree with the same
syntax as [`[dotfiles]` entries](/dotfiles/managed.html#whole-file-entries),
keyed by target path. Each entry is cut out of the walk, so it decides how its
path is deployed. For example, to link a directory as a whole instead of each
file in it, so that files the application creates there also land in your
dotfiles:

```toml
[dotfile_groups.home]
root = "home"
dot_prefix = true

[dotfile_groups.home.entries]
"~/.config/kitty" = { mode = "symlink" }                     # ~/.config/kitty -> home/dot-config/kitty
"~/.ssh/config" = { mode = "copy", permissions = "0600" }
"~/.gitconfig" = { source = "git/config.tmpl", mode = "template" }
"~/.kitty-old.conf" = { mode = "absent" }
```

- An entry without `source` finds it under the root, at its path inside the
  group's target: `~/.config/kitty` in the `home` group reads
  `~/.dotfiles/home/dot-config/kitty`. With `mode = "template"`, a missing
  file falls back to the same path plus `.tera`, so
  `"~/.config/git/config" = { mode = "template" }` renders
  `home/dot-config/git/config.tera` and does not also deploy it with the
  suffix.
- A relative `source` starts at the root. When it lies inside the root, or
  inside the tree of another entry that walks a directory, that walk skips it,
  so `git/config.tmpl` is rendered to `~/.gitconfig` and not also linked to
  `~/git/config.tmpl`.
- An entry without `mode` deploys like the group: a directory the group's way,
  a file as one link, or as one copy in a `copy` group.
  例外情况是仅设置 `permissions` 的条目：它不会继承组的 `mode`，也不会部署文件，只会调整现有目标的权限（详见[权限](/dotfiles/lifecycle.html#permissions)）。若要部署文件并设置权限，也要设置 `mode`，例如 `{ mode = "copy", permissions = "0600" }`。
- An entry that walks a directory inherits the group's `dot_prefix` and
  `manifest`, and the group's `exclude` patterns that contain no `/`, unless
  it sets its own.
- 条目的目标以及 `variants` 指定的各个目标，都不能是组的目标目录或其上级目录。如果条目位于另一个会遍历目录的条目下，也会从后者的遍历中排除。如果条目位于作为整体链接的目录下，它会更改源目录中的文件，因此 mise 会在写入前报告冲突。

要将条目放入组中，请在 `[dotfile_groups.<name>.entries]` 下声明；在 `[dotfiles]` 条目中设置 `group` 键无效。

### 目标目录之外的条目 {#entries-outside-the-target}

条目可以部署到组目标目录以外的位置，因此一个软件包的文件即使分散在多处，也可归入同一个组。例如，在 Windows 上，VS Code 从 `~/AppData/Roaming/Code` 读取设置，而某个扩展读取 `~/.crossnote`：

```toml
[dotfile_groups.vscode]
root = "vscode/.config"
target = "~/AppData/Roaming"

[dotfile_groups.vscode.entries]
"~/.crossnote" = { source = "crossnote", mode = "symlink" }
```

mise 会遍历 `vscode/.config/Code`，将文件部署到 `~/AppData/Roaming/Code`，再将 `~/.crossnote` 链接到 `vscode/.config/crossnote`，遍历时会跳过后者。

- 目标目录以外的条目没有对应的树内路径，因此需要设置 `source`。`absent` 等不需要来源的模式除外。
- 该条目和其他组条目一样，只在选中该组时应用。`mise dot unapply --group` 和 `mise dot apply --prune` 会将其随组内其他内容一并移除。

如果只想部署单独声明的条目，请排除源目录顶层的所有内容。`/` 将模式锚定在树的顶层，不会影响另行遍历目录的条目：

```toml
[dotfile_groups.vscode]
root = "vscode"
exclude = ["/*"]

[dotfile_groups.vscode.entries]
"~/AppData/Roaming/Code/User/settings.json" = ".config/Code/User/settings.json"
"~/.crossnote" = ".config/crossnote"
```

### 组中的编辑项 {#group-edits}

条目也可以[编辑文件的一部分](/dotfiles/edits.html)，而不是部署整个文件。键的写法与 `[dotfiles]` 编辑项相同：先写文件路径，再跟 ID；值则是包含 `block`、`line` 或 `merge` 的配置表：

```toml
[dotfile_groups.common]
root = "common"

[dotfile_groups.common.entries]
"~/.config/mise/conf.d/private.local.toml/defaults" = { source = "../templates/private.toml", merge = "missing", permissions = "0600" }
```

- 编辑项仅在选中该组时生效。选择其他组的机器不会修改此文件。
- 相对 `source` 路径与组中其他条目一样，以组根目录为基准；未设置来源的 `merge` 会读取根目录中同一路径的文件。遍历目录的组不会重复部署编辑项读取或修改的文件。
- 要编辑的文件可以位于组的目标目录之外，此时 `merge` 需要设置 `source`。编辑使用与 `[dotfiles]` 相同的键。若使用整文件条目专用的键（如 `mode`），mise 会发出警告并忽略整个组。
- 取消选择该组会停止应用编辑项，但会保留它写入的文件内容。`mise dot unapply --group` 只会移除该组部署的文件；若要移除编辑项的代码块或行，请在组仍被选中时运行 `mise dot unapply <path>`。

## Select groups {#selecting-groups}

Every declared group applies until you select some. Use
`[bootstrap] dotfile_groups` to choose the groups a machine applies, for
example in that machine's `~/.config/mise/config.local.toml`:

```toml
[bootstrap]
dotfile_groups = ["home", "zsh"]
```

更靠近当前目录的配置文件中的组列表会替换其他列表。无论机器选择了哪些组，`[dotfiles]` 条目都会应用；组中的条目（包括其[编辑项](#group-edits)）则仅在该组被选中时应用。

两个已选组不能部署到同一个目标文件；一个组也不能将目录整体链接，而另一个组又在其中放置文件。出现任一情况时，mise 会在写入前报告冲突并指出相关组名。

### 无需配置表的组 {#groups-without-a-table}

如果选中的名称没有对应的 `[dotfile_groups]` 配置表，但它指向 [`dotfiles.root`](/configuration/settings.html#dotfiles.root) 下的一个目录，则该目录会按默认设置作为组根目录，并逐个文件部署到 `~`。这样一来，软件包目录无需额外配置表：

```text
~/.dotfiles/
├── kitty/.config/kitty/kitty.conf
├── nvim/.config/nvim/init.lua
└── zsh/.zshrc
```

```toml
[bootstrap]
dotfile_groups = ["kitty", "nvim", "zsh"]
```

`~/.config/kitty/kitty.conf` 会链接到 `~/.dotfiles/kitty/.config/kitty/kitty.conf`，其他文件依此类推。只有当组需要 `entries`、`dot_prefix` 或其他 `target` 等设置时，才需要编写表。表只需包含有差异的设置，`root` 仍默认指同名目录：

```toml
[dotfile_groups.kitty]
exclude = ["README.md"]
```

未通过表声明的组只在列表选中时存在。已声明的组即使没有设置列表也会应用。如果列表中指定的名称既未声明也没有对应目录，mise 会发出警告。

## 应用分组中的部分文件 {#apply-part-of-a-group}

`mise dot apply`、`diff` 和 `status` 接受分组部署的文件或目录作为参数，仅处理该路径下的内容：

```sh
mise dot diff ~/.config/app/a.conf   # one file of the group
mise dot apply ~/.config/app         # one directory; the rest of the group is left as it is
```

适用于 `symlink-each` 和 `copy` 分组，以及按这些模式部署目录的 `[dotfiles]` 条目。选定一个目录时，也涵盖位于其中的[分组条目](#group-entries)、其他条目和[编辑](/dotfiles/edits.html)。如果某个路径本身就是条目的目标，则只选择该条目。相对路径从当前目录开始。

mise 保留分组其余部分的记录，因此随后运行 `mise dot apply --prune` 或 `mise dot unapply --group` 仍可找到它们。`symlink` 分组只有一个链接，无法部分应用。如果整个 `symlink-each` 分组目录由一个链接代替，如 [Stow](#coming-from-gnu-stow) 所做的那样，应用内部的某个文件时，会将链接换成实际目录，并部署配置为该目录定义的全部内容。指向其他位置的目录链接会产生冲突，`--force` 会按同样方式替换它。

分组排除或不包含某个路径时，即使另有参数匹配，也会报错，且不应用任何改动。如果路径位于某个条目内，但该条目的源尚未存在（例如，需要由另一个条目创建），也会报错；请先应用两个条目或应用完整配置。

`unapply` 只接受条目的目标，或通过 `--group` 接受整个分组。

## 取消选择并移除组 {#deselecting-and-removing-groups}

取消选择某个组或删除其配置表后，组中的文件会保留，`mise dot status` 会将其列为 `orphaned`。mise 会在[状态目录](/dotfiles/reference.html#state-files)中记录各组部署的内容，因此能够识别这些文件。如果某个已选组不再部署某个文件，例如添加了新的 `exclude` 模式或删除了复制来源文件，该文件也会成为孤立文件。只要仍有活动条目部署某个文件，该文件就不会变成孤立文件，即使条目已移至其他组也是如此。仅设置权限的条目不会部署文件，因此不能阻止文件变成孤立文件：从原先部署文件的条目中移除 `mode` 后，该文件会变成孤立文件，并由 `--prune` 移除。如果 mise 无法读取某个组（例如其 `root` 不存在），会警告该组，而不会列出其中的文件。

若要移除孤立文件或某个组中的所有文件：

```sh
mise dot apply --prune           # 应用配置并移除孤立文件
mise bootstrap --prune-dotfiles  # 在初始化流程中执行相同操作
mise dot unapply --group work    # 移除一个组的文件
```

`--prune` 和 `unapply --group` 仅在链接仍指向 mise 部署的来源时移除它，也只在副本内容与 mise 写入时相同时移除副本。手动修改过的内容会保留，并发出警告。传入 `--force` 可移除改动过的副本。命令清空由 mise 创建的目录后，会向上移除这些空目录，最远到部署该文件的组或条目的目标位置。你手动创建的目录即使为空也会保留。旧版 mise 部署的目标，会在升级后首次用 `mise dot apply` 应用目标处的条目时开始跟踪，即使无需更改也是如此。未选中的组不会应用，所以其目标尚未跟踪。在此之前，命令会移除因操作而变空的目录。开始跟踪后，已经包含 mise 所部署内容的目录会被视为由 mise 管理。
无论组是否仍被选中或声明，都可以使用 `unapply --group`。除非传入 `--yes`，`--prune` 会在移除前询问。它覆盖所有组，因此不接收目标参数。

这两个命令会将文件与 mise 上次写入的内容比较，而不是与当前源文件比较，因此修改组根目录不会阻止 `unapply --group` 移除未改动的副本。如果路径经过已链接的目录（例如整个目录已作为链接部署），或位于 `dotfiles.root` 内，即使使用 `--force` 也不会移除该路径，因此不会删除源文件。

## 向组中添加文件 {#adding-files-to-a-group}

[`mise dot add`](/cli/dotfiles/add.html) 将组目标中的文件收录到组的源目录，无需写入条目。在 `dot_prefix` 组中，来源使用 `dot-` 文件名。[定义组](#define-a-group)中的 `zsh` 和 `home` 都部署到 `~`。添加新文件时，请指定它所属的组：

```sh
mise dot add --group home ~/.config/starship.toml   # -> ~/.dotfiles/home/dot-config/starship.toml
```

如果有多个组都包含该路径，mise 会选择目标目录最深的组。目标深度相同时，优先选择其根目录中已包含该文件的组。若是尚未被任何根目录收录的新文件，则必须传入 `--group`，否则 mise 会拒绝操作。

[`mise dot edit`](/cli/dotfiles/edit.html) 会打开组目录树中对应路径的源文件；需要新建文件时，同样可以通过 `--group` 指定组。设置 `manifest = "git"` 的组只会部署 Git 索引中的文件，因此 `add` 会拒绝将文件收录到该组；请改为将文件复制到根目录并运行 `git add`。

## 从 GNU Stow 迁移 {#coming-from-gnu-stow}

组与 Stow 软件包的用途相同：

| GNU Stow                        | mise                                                                                                                             |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 软件包目录 | `[bootstrap] dotfile_groups` 指定的 `dotfiles.root` 下的目录，详见[无需配置表的组](#groups-without-a-table) |
| `stow --dotfiles`               | `dot_prefix = true`                                                                                                              |
| Relative links (Stow's default) | [`dotfiles.relative_symlinks`](/configuration/settings.html#dotfiles.relative_symlinks) or `relative = true`                     |
| `stow -D <package>`             | `mise dot unapply --group <name>`                                                                                                |
| `stow --adopt`                  | `mise dot add --group <name> <file>`                                                                                             |
| Choosing which packages to stow | `[bootstrap] dotfile_groups`                                                                                                     |

Stow links a whole directory when nothing else lives in it. A `symlink-each`
group always links file by file; to link a directory as a whole, add a
`symlink` [group entry](#group-entries) for it.

要将机器从 Stow 迁移过来，请选择相同的软件包并运行 `mise dot apply`；无需先取消 Stow 链接。如果 Stow 曾将整个目录链接（例如将 `~/.config/kitty` 链接到 `~/.dotfiles/kitty/.config/kitty`），`mise dot status` 会报告该链接，而 apply 会将其替换为真实目录，并在其中逐个链接文件。如果链接指向组根目录中的其他位置，即使传入 `--force` 也会拒绝操作，因为沿该链接写入会修改根目录中的文件。

## 另请参阅 {#see-also}

- [受管理文件](/dotfiles/managed.html)介绍组条目与 `[dotfiles]` 共用的模式、模板、权限及冲突规则。
- [编辑文件的一部分](/dotfiles/edits.html)介绍组可声明的代码块、单行和合并编辑。
- [Dotfiles 参考](/dotfiles/reference.html)列出各条目键和状态。
