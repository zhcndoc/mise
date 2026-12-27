---
description: "从你维护的来源链接、复制或渲染配置文件，并管理其权限、冲突和移除方式。"
socialDescription: "从你维护的来源链接、复制或渲染 dotfiles。"
---

# 托管文件 {#managed-files}

如果想在点文件仓库保留一份源文件，并在一台或多台机器上使用它，可以使用受管理文件。若想继续就地编辑，并保存文件的历史记录，请[跟踪该文件](/dotfiles/history.html)。

## 接管一个文件 {#adopt-one-file}

假设要将现有的 `~/.inputrc` 纳入点文件仓库。先备份，再用 `mise dot add --dry-run ~/.inputrc` 预览改动。如果源已存在，继续之前请先比较两个文件，因为 `add` 可能覆盖源文件。使用默认设置时，下面第一条命令将 `~/.inputrc` 移至 `~/.dotfiles/.inputrc`，把条目记录到全局配置并在原路径创建符号链接。

```sh
mise dot add ~/.inputrc
mise dot status
mise dot edit ~/.inputrc
mise dot diff
```

用 `mise dot status` 检查链接。使用符号链接时，编辑源文件会立即反映到目标路径，因此差异为空符合预期。对于[复制](#modes)，请先审查差异，再运行 `mise dot apply` 更新目标。如果目标已经有想保留的改动，请在[解决冲突](#conflicts)前先保存它们。

确认该文件能正常工作后，选择下一项改动。

- [渲染模板或使用加密内容](/dotfiles/content.html)。
- [部署目录或按机器选择不同路径](/dotfiles/targets.html)。
- [设置权限、安排改动顺序或移除条目](/dotfiles/lifecycle.html)。

## 条目 {#whole-file-entries}

`[dotfiles]` 中的每个条目都以目标路径为键。请使用绝对路径或以 `~/` 开头的路径。来源可以是文件或目录：

```toml
[dotfiles]
"~/.zshrc" = { mode = "symlink" }
"~/.ssh/config" = { source = "ssh/config", mode = "copy" }
"~/.config/nvim" = "dotfiles/nvim"
```

省略 `source` 时，mise 会在 [`dotfiles.root`](/configuration/settings.html#dotfiles.root) 下（默认为 `~/.dotfiles`）查找相对于主目录的同一路径：`~/.zshrc` 对应 `~/.dotfiles/.zshrc`，`~/.config/foo.toml` 对应 `~/.dotfiles/.config/foo.toml`。主目录之外的目标必须指定 `source` 或[内联 `content`](/dotfiles/content.html#inline-content)。

相对 `source` 路径以声明该条目的配置文件所在目录为起点。例如，`~/.config/mise/config.toml` 中的 `source = "ssh/config"` 指向 `~/.config/mise/ssh/config`。像上例 `~/.config/nvim` 条目这样的字符串值表示来源，并使用 [`dotfiles.default_mode`](/configuration/settings.html#dotfiles.default_mode) 指定的模式。

要检查改动，可用 `mise dot apply --dry-run`（添加 `--verbose` 查看内容差异）或 [`mise dot diff`](/cli/dotfiles/diff.html)预览，运行 `mise dot apply` 应用，并用 [`mise dot status`](/cli/dotfiles/status.html)确认。应用时会跳过已经匹配的目标。指定目标或目录后，这些操作仅影响[部分点文件](/dotfiles/groups.html#apply-part-of-a-group)。[参考资料](/dotfiles/reference.html#entry-keys)列出了所有条目键。

`mise dot diff` 会读取配置中声明的所有条目，包括通过 `mise dot add` 之外的方式创建的条目。它会打印每个待更改目标的差异。没有差异时，整文件条目显示 `files: all files are applied`，[编辑](/dotfiles/edits.html)显示 `edits: all edits are applied`。`track` 条目会跳过，由 [`mise dot history diff`](/cli/dotfiles/history/diff.html) 检查。

### 源路径中的模板 {#source-templates}

`source` 可以是模板，因此同一条目能根据 [`[vars]`](/configuration/vars.html) 部署不同的文件：

<div v-pre>

```toml
[vars]
theme = "dark"

[dotfiles]
"~/.config/kitty/kitty.conf" = "themes/{{ vars.theme }}/kitty.conf"
```

</div>

要在某台机器上切换主题，请在更接近当前目录的配置文件（例如 `~/.config/mise/config.local.toml`）中覆盖该变量，然后重新应用：

```toml
[vars]
theme = "light"
```

[编辑](/dotfiles/edits.html)和[组条目](/dotfiles/groups.html#group-entries)的 `source` 也适用相同规则。源路径模板可以使用 `vars` 和各配置文件共有的上下文（`env`、`xdg_config_home`、`config_root` 等），但不能使用 `exec()`。相对路径的渲染结果与字面路径一样，以配置文件所在目录为起点，组条目则以组的根目录为起点。不含模板语法的 `source` 按原样使用。

如果源模板无法渲染，例如引用了未设置的变量，`apply`、`status`、`diff` 和 `unapply` 会失败并指出相应条目，历史命令则会警告并跳过它。mise 不会回退到范围更广的配置文件中的同名条目。对于不在本机部署的条目，例如设置了 `enabled = false`、位于本机未选中的组内，或被更接近当前目录的配置文件替换的条目，则不会报错。

mise 每次读取配置时都会渲染路径，不会记住上一次的结果。变量更改后，`mise dot apply` 会将目标指向新源文件。有差异的 `copy` 和 `template` 目标会按通常的[冲突规则](#conflicts)替换。`mise dot add --source` 接受的是路径，不支持模板，因此请自行将模板写入 `[dotfiles]`。

[`unapply`](/dotfiles/lifecycle.html#unapplying) 也读取当前值。如果某个变量在上次应用后发生了变化，请先运行 `mise dot apply`，否则 `unapply` 会发现目标与来源不匹配，要求传入 `--force`。

## 模式 {#modes}

`mode` 决定 mise 如何根据来源创建目标。若未设置，mise 会使用 `dotfiles.default_mode`，其默认值为 `symlink`。

| 模式           | 应用时的行为                                                      | 适用场景                                                              |
| -------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| `symlink`      | Create one link to a file or a whole directory.                   | Edits through the target should change the source.                    |
| `symlink-each` | Create directories and link each file within them.                | The target directory also holds files you want mise to leave alone.   |
| `copy`         | Copy a file or directory, overwriting matching files.             | The application needs a regular file or writes its own configuration. |
| `template`     | Render a source file with the [template engine](/templates.html). | The output depends on machine-specific variables.                     |
| `absent`       | Remove a file or symlink at the target; takes no source.          | A file you no longer use should not exist on any machine.             |
| `fnox`         | 将 fnox 为目标路径保存的文件写入目标位置；无需来源。 | 文件包含不应进入版本库的机密信息。 |

`mode = "track"` 和 `mode = "track-local"` 不是部署模式：它们会在文件原处保存历史记录，不需要来源。详见[Dotfiles 历史记录](/dotfiles/history.html)。在 Windows 上，除非启用 [`dotfiles.windows_symlinks`](/configuration/settings.html#dotfiles.windows_symlinks)，否则 `symlink` 创建链接失败时会回退为复制，而 `symlink-each` 会复制文件；详见 [Windows](/dotfiles/targets.html#windows)。

若要将整个目录链接为一个整体：

```toml
[dotfiles]
"~/.config/nvim" = { source = "dotfiles/nvim", mode = "symlink" }
```

`symlink-each` 要求来源为目录。删除或排除来源文件后，下次应用会移除对应链接，目标目录中的其他文件则保持不变。mise 会在[状态目录](/dotfiles/reference.html#state-files)中记录自己创建的链接，请保留该目录，以便后续应用更新或删除这些链接。如果两个[配置环境](/configuration/environments.html)将同一个 `symlink-each` 目标指向不同来源，例如运行 `mise -E work dot apply`，应用另一环境时会移除仅属于旧来源的链接、重新指向共用路径，并保留未托管文件。

目录 `copy` 是增量操作。即使来源文件已被删除或排除，目标文件仍会保留，因此请手动移除这些残留副本。

在目录 `copy` 的源中，如果含有指向文件、目录或尚不存在路径的符号链接，则会像 `cp -P` 一样在目标中以相同的链接文本重建链接。启用 [`dot_prefix`](/dotfiles/groups.html) 后，链接路径经过的名称也会转换。如果相对链接直接或通过另一链接指向源目录外的文件，会复制该文件本身，因为同样的链接文本在目标位置会指向其他地方。在 Windows 上，mise 只有在开启 [`dotfiles.windows_symlinks`](/configuration/settings.html#dotfiles.windows_symlinks) 时才会重建链接。关闭时，指向文件的链接会按文件本身复制，其他链接会报错。

如果 mise 创建过这样的链接，而现在有条目要在链接下写入文件，应用时会先用目录替换链接，防止把文件写到链接所指位置。你自行创建的目录链接会保留，文件会沿该链接写入。

::: warning 复制内容不会反向同步
应用 `copy` 条目会覆盖直接在目标文件中进行的更改。请先使用 `mise dot add` 将更改保存到来源；详见[接管文件并捕获编辑](#capturing-changes)。
:::

## 接管文件并捕获编辑 {#capturing-changes}

若要开始管理已有文件，请运行 [`mise dot add`](/cli/dotfiles/add.html)：

```sh
mise dot add ~/.inputrc
```

mise 会将文件移动到 `dotfiles.root` 下的来源路径（`~/.dotfiles/.inputrc`），在全局配置中添加条目并应用它。默认使用 `symlink` 模式，因此 `~/.inputrc` 会变成指向已移动文件的链接。如果来源位于另一文件系统，mise 会改为复制文件，并保留符号链接和权限。

- `--mode copy` 会在目标处保留普通文件。`--mode` 接受 `symlink`、`symlink-each`、`copy` 或 `template`。
- `--source <path>` 使用指定来源，而不是 `dotfiles.root` 下的来源。相对路径以当前目录为起点；如果来源位于配置文件所在目录中，条目会记录相对于该目录的路径，否则记录绝对路径。
- `--no-apply` 会将文件复制到来源位置并写入条目，原始文件可留待审查。来源仍会被写入。如果来源已存在且内容不同，`add` 会用当前文件覆盖它。只有在终端中才会先询问，`--force` 或 `--yes` 可跳过提示。
- `--dry-run` 打印来源和配置变更，不实际执行。无论内容是否与来源相同，每个存在的目标都会打印一行 `cp`。添加前，请自行比较已有来源与当前文件。

条目会写入全局配置，或写入 [`write_targets.dotfiles`](/configuration/settings.html#write_targets.dotfiles) 指定的文件。使用 `--local` 可写入项目配置，使用 `--path` 可指定其他文件。对于可推断的来源和默认 `symlink` 模式，`add` 会省略相应配置，因此上例会写入 `"~/.inputrc" = {}`。通过 `--mode` 传入的模式总会写入配置。

如果直接编辑了复制模式的目标，请再次对其运行 `mise dot add`，将更改保存回来源：

```sh
$EDITOR ~/.config/starship.toml
mise dot add ~/.config/starship.toml
```

在目录 `copy` 中，如果文件的源是符号链接，`mise dot add` 不会替换链接：目标匹配时没有可收录的改动，目标已更改时则会停止。可以直接编辑链接指向的文件，或传入 `--force`，用改动后的文件替换链接。

`mise dot add` 不会捕获 `template` 目标，因为渲染后的文件会覆盖来源中的模板代码及其 `exec()` 输出；请改为编辑来源。传入 `--force` 仍会覆盖来源。

`mise dot add --changed` updates the sources of every changed regular file
managed in `copy` mode, including the files a copy-mode
[group](/dotfiles/groups.html) discovers in its tree. Each file's config must
be trusted. It skips other directory copies, symlinks, templates, and inline
content.

通过复制生成的目标也可以[跟踪](/dotfiles/history.html)其历史。`mise dot add` 仍会将其编辑内容保存到源文件，并保留原跟踪条目。

A target inside a [group](/dotfiles/groups.html#adding-files-to-a-group)'s
tree is captured into that group's root instead, without a new entry.

[`mise dot edit <target>`](/cli/dotfiles/edit.html) 会在编辑器中打开目标的来源。传入 `--apply` 时，退出编辑器后会应用目标。对于跟踪或[仅管理权限](/dotfiles/lifecycle.html#permissions)的条目，它会打开文件本身。对于[行内 `content`](/dotfiles/content.html#inline-content)、`absent` 条目或没有来源文件的编辑，它会打开声明所在的配置文件。如果目标尚未受管理，它会先询问，再按 `mise dot add --no-apply` 的方式添加它（`--yes` 可跳过询问）。

## Conflicts {#conflicts}

`symlink` 或 `symlink-each` 条目不会直接用链接替换已有的普通文件或目录，也不会在应放置文件的位置替换现有目录。应用会停止并列出冲突路径。`mise dot apply --force` 会先[保留原有内容](#backups)再替换它们。即使普通文件的内容和权限与源文件一致，也需要 `--force`。如果要保留该文件的内容，请使用 `mise dot add` [接管它](#capturing-changes)。

对于已存在但指向其他位置的符号链接，无须 `--force` 即可重新指定目标。`--dry-run` 输出和确认列表会显示链接当前指向的位置，可能是 `dotfiles.root` 之外由其他工具管理的目录：

```text
ln -sf ~/.dotfiles/zshrc ~/.zshrc
  ~/.zshrc currently links to ~/other-dotfiles/zshrc
```

`copy`、`template` 或行内 `content` 条目无需 `--force` 即可覆盖目标内容，也会将目标处的符号链接替换为普通文件。如果预期为复制、模板或行内文件的位置已有目录，或预期为目录副本的位置已有文件，仍属于冲突，需要 `--force`。

如果 `apply` 即将覆盖上次由 mise 写入后又被手动编辑过的 `template` 或 `copy` 目标，会先发出警告，你可以把改动转入来源。对于 `copy` 目标，`--dry-run` 和确认列表也会作出标记。mise 未记录的文件（如早于条目创建的文件）不会触发警告。[dotfile 组](/dotfiles/groups.html)之外的目录 `copy` 不逐个记录文件，因此不会检查其文件。更改目标使用的来源前，请检查 `mise dot diff`。

Without a terminal (a script, `ssh` without `-t`, an agent shell), `apply` cannot
ask before replacing a `copy` target whose content differs from the source,
unless the file is [tracked](/dotfiles/history.html), because `mise dot undo`
cannot bring an untracked edit back. It stops with an error that names `--yes`;
pass `--yes` to replace the content. Copies that already match the source, and
tracked files, apply without asking.

[Edit entries](/dotfiles/edits.html#conflicts) apply without `--force`.

### 备份 {#backups}

在 `--force`（或 `--force-dotfiles`）将实际文件或目录替换为链接、将目录替换为文件，或将文件替换为目录之前，mise 会先将原有内容移到状态目录中。如果设置了 `remove_empty` 的模板渲染结果为空，mise 在移除你的文件前也会这样做。每份备份都保留完整的原始路径：

```text
~/.local/state/mise/dotfiles-backups/20261222-101500/home/me/.zshrc
~/.local/state/mise/dotfiles-backups/<time>/<full path>
```

在 Windows 上，第一级目录是盘符，例如 `<time>\C\Users\me\.zshrc`。`<time>` 使用本地时间，必要时会添加 `-2`、`-3` 等后缀，因此不会覆盖已有备份。应用时会打印每份备份的位置，`--dry-run` 和确认列表会显示将移动的内容，此时尚未填入 `<time>`。可通过 `MISE_STATE_DIR` 更改状态目录的位置。

备份保证及特殊情况：

- `dotfiles-backups` 仅你本人可读。
- 在同一文件系统上，备份通过重命名原文件或目录来保留权限。跨文件系统时，mise 会复制权限模式、所有者、时间、链接和扩展属性，复制完成后才会移除原件（Windows 跨驱动器复制时采用备份目录的 ACL，macOS 不复制目录的 ACL）。
- 如果无法备份（包括要替换的目录包含状态目录的情况），应用会停止，原有内容保持不变。
- 如果跨文件系统复制时应用进程被强制终止，原件可能留在 `<target>.mise-moving-<number>`，请将它改回原名。

要还原备份，请先从 `[dotfiles]` 中移除对应条目，避免下次应用时再次替换，然后执行：

```sh
rm ~/.zshrc # the link mise made
mv ~/.local/state/mise/dotfiles-backups/20261222-101500/home/me/.zshrc ~/.zshrc
```

mise 从不删除备份，请自行移除不再需要的备份。[历史记录](/dotfiles/history.html)不会保存状态目录。

`copy`、`template` 或内联 `content` 条目覆盖的文件不会备份，`mise dot unapply --force` 或 `--prune --force` 移除的任何内容也不会备份。

## 仅在文件不存在时创建 {#create-if-missing}

`copy`、`template` 和内联 `content` 条目每次 apply 都会覆盖目标文件。若要初始化一个之后会在本机编辑的文件（例如本地 API 令牌模板），请设置 `create_if_missing = true`：

```toml
[dotfiles]
"~/.config/mise/conf.d/private.local.toml" = { source = "templates/private.toml", mode = "copy", permissions = "0600", create_if_missing = true }
```

- 如果目标不存在，apply 会创建文件并设置 `permissions`。
- 如果目标位置存在除目录以外的任何内容（包括符号链接），apply 都会原样保留，包括文件内容和权限。`status` 会将其报告为已应用，`diff` 不显示差异，因此你所做的修改不会被视为偏离。
- 如果删除目标文件，下次 apply 会重新创建它。

只要目标存在，就不会读取源文件或渲染模板，因此删除源文件不会导致 `apply` 或 `status` 失败。目标位置存在目录时仍视为[冲突](#conflicts)。`create_if_missing` 要求使用文件来源（`copy`、`template` 或内联 `content`）。允许的键组合参见[模式和键](/dotfiles/reference.html#modes-and-keys)。

如果应用会重写文件，而你只需要管理其中部分键，更适合使用 [`merge`](/dotfiles/edits.html#merge) 条目：它只设置随项目提供的键，并保留其他内容。

由于后续编辑过的文件并非由 mise 写入，`mise dot unapply` 默认会保留该文件；传入 `--force` 才会移除，详见[取消应用](/dotfiles/lifecycle.html#unapplying)。如果目标位于版本库中，请将其加入忽略规则，避免提交你添加的令牌。

## 托管 mise 配置本身 {#self-managing-mise-config}

全局 mise 配置和 `dotfiles.root` 本身也可以作为 dotfiles 管理：

```toml
[settings]
dotfiles.root = "~/.dotfiles"

[dotfiles]
"~/.dotfiles" = "~/src/dotfiles"
"~/.config/mise/config.toml" = "~/src/dotfiles/mise/config.toml"
```

Clone the real repository (`~/src/dotfiles` here) before the first
`mise dot apply` or `mise bootstrap`. Use the real repository path for sources
the first run needs, because `~/.dotfiles` does not exist until mise creates
that link. Replacing `~/.config/mise/config.toml` changes what every later
mise command reads, so make sure the source holds a valid config before you
apply it.

## 另请参阅 {#see-also}

- [组](/dotfiles/groups.html)可部署目录树并按机器选择其内容。
- [编辑文件的一部分](/dotfiles/edits.html)介绍如何在无需管理整个文件的情况下编辑代码块、单行或合并键。
- [Dotfiles 历史](/dotfiles/history.html)保存原位编辑的文件版本。
- [Dotfiles 参考](/dotfiles/reference.html)列出了各条目键，以及各模式支持的键。
