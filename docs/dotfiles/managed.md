---
description: "从你维护的来源链接、复制或渲染配置文件，并管理其权限、冲突和移除方式。"
socialDescription: "从你维护的来源链接、复制或渲染 dotfiles。"
---

# 托管文件

托管文件是 mise 根据你维护的来源创建的目标：可以是指向来源的链接、来源的副本、渲染后的模板，也可以是直接写在配置中的内容。请在 `[dotfiles]` 中声明各目标，并运行 [`mise dot apply`](/cli/dotfiles/apply.html)。

## 条目 {#whole-file-entries}

`[dotfiles]` 中的每个条目都以目标路径为键。请使用绝对路径或以 `~/` 开头的路径。来源可以是文件或目录：

```toml
[dotfiles]
"~/.zshrc" = { mode = "symlink" }
"~/.ssh/config" = { source = "ssh/config", mode = "copy" }
"~/.config/nvim" = "dotfiles/nvim"
```

省略 `source` 时，mise 会在 [`dotfiles.root`](/configuration/settings.html#dotfiles.root) 下（默认为 `~/.dotfiles`）查找相对于主目录的同一路径：`~/.zshrc` 对应 `~/.dotfiles/.zshrc`，`~/.config/foo.toml` 对应 `~/.dotfiles/.config/foo.toml`。主目录之外的目标必须指定 `source` 或[内联 `content`](#inline-content)。

相对 `source` 路径以声明该条目的配置文件所在目录为起点。例如，`~/.config/mise/config.toml` 中的 `source = "ssh/config"` 指向 `~/.config/mise/ssh/config`。像上例 `~/.config/nvim` 条目这样的字符串值表示来源，并使用 [`dotfiles.default_mode`](/configuration/settings.html#dotfiles.default_mode) 指定的模式。

可先用 `mise dot apply --dry-run`（加上 `--verbose` 可查看内容差异）或 [`mise dot diff`](/cli/dotfiles/diff.html) 预览，再用 `mise dot apply` 应用，最后用 [`mise dot status`](/cli/dotfiles/status.html) 确认。应用会跳过已匹配的目标。[参考](/dotfiles/reference.html#entry-keys)列出了每个条目键。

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

[`unapply`](#unapplying) 也读取当前值。如果某个变量在上次应用后发生了变化，请先运行 `mise dot apply`，否则 `unapply` 会发现目标与来源不匹配，要求传入 `--force`。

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

`mode = "track"` 和 `mode = "track-local"` 不是部署模式：它们会在文件原处保存历史记录，不需要来源。详见[Dotfiles 历史记录](/dotfiles/history.html)。在 Windows 上，除非启用 [`dotfiles.windows_symlinks`](/configuration/settings.html#dotfiles.windows_symlinks)，否则 `symlink` 创建链接失败时会回退为复制，而 `symlink-each` 会复制文件；详见 [Windows](#windows)。

若要将整个目录链接为一个整体：

```toml
[dotfiles]
"~/.config/nvim" = { source = "dotfiles/nvim", mode = "symlink" }
```

`symlink-each` 要求来源为目录。删除或排除来源文件后，下次应用会移除对应链接，目标目录中的其他文件则保持不变。mise 会在[状态目录](/dotfiles/reference.html#state-files)中记录自己创建的链接，请保留该目录，以便后续应用更新或删除这些链接。如果两个[配置环境](/configuration/environments.html)将同一个 `symlink-each` 目标指向不同来源，例如运行 `mise -E work dot apply`，应用另一环境时会移除仅属于旧来源的链接、重新指向共用路径，并保留未托管文件。

目录 `copy` 是增量操作。即使来源文件已被删除或排除，目标文件仍会保留，因此请手动移除这些残留副本。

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

`mise dot add` 不会捕获 `template` 目标，因为渲染后的文件会覆盖来源中的模板代码及其 `exec()` 输出；请改为编辑来源。传入 `--force` 仍会覆盖来源。

`mise dot add --changed` updates the sources of every changed regular file
managed in `copy` mode, including the files a copy-mode
[group](/dotfiles/groups.html) discovers in its tree. Each file's config must
be trusted. It skips other directory copies, symlinks, templates, and inline
content.

通过复制生成的目标也可以[跟踪](/dotfiles/history.html)其历史。`mise dot add` 仍会将其编辑内容保存到源文件，并保留原跟踪条目。

A target inside a [group](/dotfiles/groups.html#adding-files-to-a-group)'s
tree is captured into that group's root instead, without a new entry.

[`mise dot edit <target>`](/cli/dotfiles/edit.html) 会在编辑器中打开目标的来源。传入 `--apply` 时，退出编辑器后会应用目标。对于跟踪或[仅管理权限](#permissions)的条目，它会打开文件本身。对于[行内 `content`](#inline-content)、`absent` 条目或没有来源文件的编辑，它会打开声明所在的配置文件。如果目标尚未受管理，它会先询问，再按 `mise dot add --no-apply` 的方式添加它（`--yes` 可跳过询问）。

## Conflicts {#conflicts}

`symlink` 或 `symlink-each` 条目不会直接用链接替换已有的普通文件或目录，也不会在应放置文件的位置替换现有目录。应用会停止并列出冲突路径。`mise dot apply --force` 会先[保留原有内容](#backups)再替换它们。即使普通文件的内容和权限与源文件一致，也需要 `--force`。如果要保留该文件的内容，请使用 `mise dot add` [接管它](#capturing-changes)。

对于已存在但指向其他位置的符号链接，无须 `--force` 即可重新指定目标。`--dry-run` 输出和确认列表会显示链接当前指向的位置，可能是 `dotfiles.root` 之外由其他工具管理的目录：

```text
ln -sf ~/.dotfiles/zshrc ~/.zshrc
  ~/.zshrc currently links to ~/other-dotfiles/zshrc
```

`copy`、`template` 或行内 `content` 条目无需 `--force` 即可覆盖目标内容，也会将目标处的符号链接替换为普通文件。如果预期为复制、模板或行内文件的位置已有目录，或预期为目录副本的位置已有文件，仍属于冲突，需要 `--force`。

如果 `apply` 即将覆盖上次由 mise 写入后又被手动编辑过的 `template` 或 `copy` 目标，会先发出警告，你可以把改动转入来源。对于 `copy` 目标，`--dry-run` 和确认列表也会作出标记。mise 未记录的文件（如早于条目创建的文件）不会触发警告。[dotfile 组](/dotfiles/groups.html)之外的目录 `copy` 不逐个记录文件，因此不会检查其文件。更改目标使用的来源前，请检查 `mise dot diff`。

在没有终端的情况下（例如脚本、未使用 `ssh -t` 的 SSH 会话或代理 shell），如果 `copy` 目标与来源内容不同且文件未被[跟踪](/dotfiles/history.html)，`apply` 无法在覆盖前询问确认，因为 `mise dot undo` 无法恢复未跟踪的更改。此时命令会停止并提示使用 `--yes`；传入该选项即可替换内容。已与来源一致的副本和已跟踪文件会直接应用，无需确认。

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

由于后续编辑过的文件并非由 mise 写入，`mise dot unapply` 默认会保留该文件；传入 `--force` 才会移除，详见[取消应用](#unapplying)。如果目标位于版本库中，请将其加入忽略规则，避免提交你添加的令牌。

## Templates {#templates}

每次应用时，`template` 条目都会使用 mise 的 [Tera 模板](/templates.html)渲染其来源：

```toml
[dotfiles]
"~/.gitconfig" = { source = "dotfiles/gitconfig.tera", mode = "template" }

[vars]
email = "you@example.com"
```

<div v-pre>

```jinja
[user]
    email = {{ vars.email }}
{% if os() == "macos" %}
[credential]
    helper = osxkeychain
{% endif %}
```

</div>

模板可以使用 `env`、`vars`、`exec()` 以及其他[模板上下文](/templates.html#variables)内容。也可以通过 <span v-pre>`{{ secret(name="logical_name") }}`</span> 读取已声明的 [bootstrap 密钥输入](/bootstrap/secrets.html)。向 dotfiles 命令传入 `--prompt-secrets`，可安全提示输入缺失值。应用模板时，mise 会写入渲染后的内容，并将目标权限设为来源文件的权限或 [`permissions`](#permissions) 指定的权限。后续应用也会修复已更改的权限。

`status`、`diff` 和 `apply` 会渲染模板并比较输出，因此会在受信任的配置下运行模板中的 `exec()` 调用。密钥值会在差异和其他命令输出中脱敏。使用 `--dry-run` 时，mise 会跳过 dotfile 模板渲染，并将其标记为 `(if changed)`。试运行期间仍可能执行其他配置表达式，因此只应对受信任的配置使用该选项。

实验性的 [`mise oci build`](/dev-tools/mise-oci.html#bootstrap-and-dotfiles-in-oci-images) 会在受限上下文中渲染模板；该页面列出了它会拒绝的内容。

### 模板渲染为空时移除目标 {#remove-empty}

通常情况下，即使模板输出为空，也会照常写入。设置 `remove_empty = true` 后，如果输出为空或只包含空白字符，mise 会改为移除目标文件。这样，模板就可以决定文件是否存在，例如仅用于工作环境的配置：

```toml
[dotfiles]
"~/.config/app/work.toml" = { source = "work.toml.tera", mode = "template", remove_empty = true }
```

<div v-pre>

```jinja
{% if env.WORK == "1" %}
[proxy]
url = "http://proxy.example.com"
{% endif %}
```

</div>

设置 `WORK=1` 时，`mise dot apply` 会写入文件；未设置时，模板渲染结果为空，下次应用会删除文件。再次设置该变量即可重新创建文件。应用前，`status` 和 `diff` 会显示待删除状态。

只有当目标文件为空、只包含空白字符，或内容仍与 mise 上次写入的内容完全一致时，mise 才会将其删除。如果你编辑过该文件，应用操作会报告[冲突](#conflicts)并保留文件；使用 `mise dot apply --force` 则会强制删除。目标路径是目录，或 mise 无法读取目标（例如权限为 `permissions = "0200"`）时，也会产生冲突。mise 写入内容的记录会[保存在本地](/dotfiles/reference.html#state-files)，因此在从未应用过该模板的机器上，如果目标已存在且内容不同，也会产生冲突。

mise 为目标创建的父目录在变为空目录后会随目标一并删除。例如，如果首次应用前 `~/.config/app` 不存在，删除 `work.toml` 时也会移除 `app`。原本已存在、仍包含其他文件，或其他条目仍需要的目录会保留。mise 只会删除物理位置位于主目录内的目录，绝不会删除主目录本身：目标为 `/opt/app/app.toml` 时会保留 `/opt/app`；如果 `~/.config` 是指向主目录外目录的符号链接，也会保留 `~/.config/app`。

`remove_empty` 需要 `mode = "template"`。目标同时被[跟踪](/dotfiles/history.html)时，`mise dot rollback` 和 `mise dot undo` 可以恢复被移除的文件。

## 内联内容 {#inline-content}

使用 `content` 可直接从配置中的字符串写入整个文件，而无需单独维护来源文件。在 Unix 上，文件权限默认为 `0600`，只有所有者可以读写；除非通过 [`permissions`](#permissions) 设置其他权限：

```toml
[dotfiles]
"~/.config/example.conf" = { content = "enabled = true\n" }
```

`content` 替代 `source` 和 `mode`，可与 `permissions`、[`create_if_missing`](#create-if-missing)、`enabled`、`depends` 及仅含选择器的 `variants` 组合使用。完整的兼容性表参见[模式和键](/dotfiles/reference.html#modes-and-keys)。

## 将文件存储在 fnox 中 {#fnox}

`mode = "fnox"` 会部署由 [fnox](https://fnox.jdx.dev) 保存内容的文件，例如凭据文件，因此文件内容不会存放在 dotfiles 版本库中。fnox 使用与目标相同的路径作为文件标识，所以此条目不需要 `source`：

```toml
[dotfiles]
"~/.npmrc" = { mode = "fnox" }
```

请先使用 fnox 1.44.0 或更高版本保存该文件。fnox 会通过 age 等提供程序加密文件，并将其保存在全局配置中：

```sh
mise use -g fnox
fnox set --file ~/.npmrc
```

`mise dot apply` 会针对目标运行 `fnox get --file`，并以 `0600` 权限写入结果；如果 [`permissions`](#permissions) 设置了其他权限，则使用该设置。`mise dot edit ~/.npmrc` 会运行 `fnox edit --file`，并将修改保存到 fnox；再次 apply 即可部署修改。mise 要求 `fnox` 位于 `PATH` 中。如果变体选择了其他 `target`，fnox 会按该路径查找文件，因此请用 `fnox set --file` 将文件保存到对应路径。`mise dot add` 不会捕获 fnox 文件，以免将机密复制到 dotfiles 版本库中。

从 fnox 读取文件时可能会出现提示，例如要求输入密码短语。`--dry-run` 会列出 fnox 条目但不读取文件；`mise dot diff` 会说明内容存在差异，但不会打印内容。与渲染模板一样，`mise dot status` 会读取文件进行比较。`mise oci build` 会跳过 fnox 条目，因为任何能够拉取镜像的人都可以读取镜像层。

## 等待其他条目 {#depends}

默认情况下，`mise dot apply` 会先规划所有条目，再开始写入。因此，模板或 [fnox](#fnox) 条目无法使用同一次 apply 创建的文件。`depends` 可让条目等待其他条目完成；值中按名称列出 dotfile 组，按目标路径列出整文件条目：

```toml
[dotfile_groups.secrets]
root = "secrets"
mode = "copy"
target = "~/.config/fnox"

[dotfiles]
"~/.workrc" = { mode = "fnox", depends = ["secrets"] }
"~/.npmrc" = { mode = "fnox", depends = ["~/.ssh/encryption_ed25519"] }
"~/.ssh/encryption_ed25519" = { mode = "template", source = "ssh/encryption_ed25519.tera" }
```

mise 会先写入依赖项，再渲染或读取依赖它们的条目。没有设置 `depends` 的条目会在第一轮写入。

- 组可以依赖其他组和条目。组中的条目会等待组依赖，以及各自声明的依赖。
- 如果 apply 未包含某个依赖项（例如 `mise dot apply <target>` 未指定该条目），该依赖会视为已应用。
- 名称既不是组也不是条目目标路径时会报错；存在循环依赖时也会报错。
- 某一轮失败后，mise 会停止执行：之前轮次写入的内容会保留，并列出因此未应用的条目。
- `--dry-run` 会列出依赖其他条目的项目，但不会渲染或读取它们；每轮只显示一次确认提示。
- 编辑条目和 `mode = "track"` 条目不能设置 `depends`。

`mise dot status` 会读取磁盘上的条目，因此在首次 apply 前，如果模板依赖尚不存在的文件，状态检查会报告该问题。

## Permissions {#permissions}

将 `permissions` 设为八进制字符串，可为目标指定权限，覆盖其原本会获得的权限。该设置可用于来源为文件的 `copy` 和 `template` 条目，以及内联 `content`：

```toml
[dotfiles]
"~/.netrc" = { source = "netrc.tera", mode = "template", permissions = "0600" }
```

如果目标权限发生变化，`mise dot status` 会报告该情况；下次应用时会重新设置权限。

单独使用时，`permissions` 只管理现有文件或目录的权限。mise 不会创建该路径、修改其内容，也不会从 `dotfiles.root` 推断来源：

```toml
[dotfiles]
"~/.ssh" = { permissions = "0700" }
"~/.ssh/config" = { permissions = "0600" }
```

如果路径位于主目录之外，或需要设置所有者和用户组，请使用 [`[bootstrap.files]`](/bootstrap/files.html#permissions-without-content)。该配置也接受 `permissions` 作为 `mode` 的别名。

仅权限目标不存在时，应用操作会发出警告并跳过该目标；`status` 会将其计为 `applied`，原因是 `target absent; permissions not applied`，因此 `mise dot status --missing` 不会失败。同一次应用中由其他条目创建的目录仍会设置其权限。mise 不会跟随目标处的符号链接：`status` 会报告该链接，应用操作会发出警告并跳过；如果 mise 运行期间该路径被替换为链接，也会拒绝操作。`mise dot edit` 不会创建缺失的仅权限目标，`mise dot unapply` 也不会移除该目标。

权限模式（例如 `0200`）若连所有者都无法读取目标内容，mise 就只能检查目标权限，因为无法重新读取内容。

`permissions` 仅适用于文件条目（`copy`、`template`、内联 `content`、`fnox` 或不带通配符的纯权限条目），不适用于符号链接、目录源或 `track`，参见[模式和键](/dotfiles/reference.html#modes-and-keys)。在 Windows 上会忽略 `permissions` 并发出警告。

## 删除文件 {#absent}

使用 `mode = "absent"` 删除不再需要在机器上保留的文件，例如已替换工具的配置：

```toml
[dotfiles]
"~/.oldrc" = { mode = "absent" }
```

`mise dot apply` deletes `~/.oldrc` if it exists and does nothing once it is
gone. The entry is the instruction, so mise removes a regular file or a symlink
without comparing its content. It removes a symlink itself, never the file or
directory the link points to. `mise dot apply --dry-run` prints
`rm <target>`, and `mise dot status` shows the entry as `would remove` while
the file is there and `absent` once it is gone.

An `absent` entry never removes a directory, or anything else that is not a
regular file or symlink, such as a socket or FIFO. For those targets, `status`
and `apply` report an error naming the path, even with `--force`, and you
remove it yourself. The one exception is a parent directory that mise created
when an earlier entry wrote this target: once the file is gone and the
directory is empty, it goes too, as [for templates](#remove-empty).

`absent` 条目接受 `enabled`、`depends` 和 `variants`，还接受 `autosave`（无效果），并允许将 `encrypt`、`relative` 和 `main_checkout` 显式设为 `false`（参见[模式和键](/dotfiles/reference.html#modes-and-keys)）。如果设置了其他条目键或编辑键，mise 会发出警告并忽略整个条目。对于未知键（例如误写的 `enable = false`），则只警告并忽略该键，条目仍然生效。其他条目不能在 `absent` 目标下放置文件，编辑条目也不能更改它要移除的文件。目标只能指定一条路径，且不能包含 `*`、`?` 或 `[`。要移除名称中含有这些字符的文件，请在 [`[bootstrap.files]`](/bootstrap/files.html#removing-resources) 下声明 `state = "absent"`。

When the removed path is [tracked](/dotfiles/history.html), the removal is
recorded like any other apply, so `mise dot undo` restores the file.
`mise dot unapply` leaves the target alone, because mise did not create the
file. In an image built with the experimental
[`mise oci build`](/dev-tools/mise-oci.html#bootstrap-and-dotfiles-in-oci-images),
an `absent` entry hides the base image's file at that path.

[Target variants](#platform-specific-destinations) work with `absent`, so you
can remove a file on some machines only:

```toml
[dotfiles."~/.bash_profile"]
mode = "absent"
variants = [{ os = "macos" }]
```

没有匹配任何变体的机器会跳过该条目。

## 目录

### 匹配多个来源文件 {#matching-multiple-source-files}

来源路径可以包含 glob 通配符 `*`、`**`、`?` 和 `[ab]`。如果带通配符的来源匹配到多个路径，目标路径必须包含对应的通配符，以便每个来源分别展开到自己的目标：

```toml
[dotfiles]
"~/.config/*.toml" = "dotfiles/config/*.toml"
"~/.local/share/app/**/*.json" = { source = "dotfiles/app/**/*.json", mode = "copy" }
"~/.config/app?.toml" = "dotfiles/config/app?.toml"
"~/.config/theme-[ab].toml" = "dotfiles/config/theme-[ab].toml"
```

### 排除文件 {#excluding-files}

`symlink-each` 条目以及来源为目录的 `copy` 条目会遍历源目录。添加 glob 模式组成的 `exclude` 列表，可跳过其中的文件。例如，来源为同时包含 `mise.toml` 的仓库时：

```toml
[dotfiles]
"~" = { source = ".", mode = "symlink-each", exclude = ["mise.toml", "*.md", ".git"] }
```

模式相对于源目录，并遵循[匹配模式语法](/dotfiles/reference.html#patterns)：不含 `/` 的模式（例如 `*.md`）会匹配任意深度的同名项；含 `/` 的模式（例如 `nvim/spell`）则以源根目录为基准。使用 `**` 可跨目录匹配。

对于 `symlink-each`，排除 mise 之前链接的文件会在下次应用时移除对应链接，效果与删除来源文件相同。目录 `copy` 是增量操作：排除规则会阻止后续复制，但会保留已有目标文件。若要从[跟踪目录](/dotfiles/history.html#exclude-files-from-one-directory)中排除文件，请使用跟踪条目自己的 `exclude` 列表。

`exclude` 是条目的字段，请在配置中编辑对应条目来设置。[`mise dot exclude`](/cli/dotfiles/exclude.html) 是另一项全局规则：它会向 `[history] exclude` 添加一个 glob，并应用于所有受跟踪的路径。

### Deploy only files committed to Git {#git-tracked-directories}

在 `symlink-each` 或目录 `copy` 条目中设置 `manifest = "git"`，即可只管理 Git 索引中的文件。适用于 `.gitignore` 忽略所有内容（`*`），再通过 `git add -f` 选择要纳入的文件的 dotfiles 仓库：Git 索引本身已是待部署文件列表，无需在 mise 中重复声明：

```toml
[dotfiles]
"~" = { source = ".", mode = "symlink-each", manifest = "git" }
```

mise 会在源目录中运行 `git ls-files`。被忽略和未跟踪的文件不会受到影响；从索引中移除文件后，下次应用会移除对应的 `symlink-each` 链接。`exclude` 还可以进一步筛选 Git 文件列表。Git manifest 需要目录来源，并使用 `symlink-each` 或 `copy` 模式。

Git 的 `safe.directory` 检查仍然启用。如果来源仓库属于另一用户，需要先将它加入 Git 配置的 `safe.directory`，否则会报错。

### 可见的来源名称 {#dot-prefix}

在 `symlink-each` 或目录 `copy` 条目中设置 `dot_prefix = true`，可让 dotfiles 仓库中的文件保持可见。与 GNU Stow 的 `--dotfiles` 选项类似，路径中每个名为 `dot-<name>` 的组件都会部署为 `.<name>`，其他名称保持不变：

```toml
[dotfiles]
"~" = { source = "home", mode = "symlink-each", dot_prefix = true, exclude = ["README.md"] }
```

| 来源                              | 目标                        |
| --------------------------------- | --------------------------- |
| `home/dot-bashrc`                 | `~/.bashrc`                 |
| `home/dot-config/foo/config.toml` | `~/.config/foo/config.toml` |
| `home/bin/dot-helper`             | `~/bin/.helper`             |
| `home/.editorconfig`              | `~/.editorconfig`           |

`exclude` 和 `manifest = "git"` 匹配的是来源名称，例如 `dot-bashrc`。如果两个来源路径部署到同一目标（例如 `dot-bashrc` 和 `.bashrc`），应用会失败并报告这两个路径。`mise dot add` 不会将文件捕获到 `dot_prefix` 条目中，因为这会把目标名称复制到来源；请直接编辑来源。启用了 `dot_prefix` 的[分组](/dotfiles/groups.html)可以接收新文件，并以 `dot-` 开头的名称存储它们。

## 不同机器使用不同目标 {#platform-specific-destinations}

`variants` 在部署条目和跟踪条目中的含义不同。本节中，它用于为每台机器选择目标路径；在[跟踪条目](/dotfiles/history.html#variants)中，它则用于在同一路径下分别保存内容。

若要将同一来源部署到各操作系统上的不同路径：

```toml
[dotfiles."vscode/settings.json"]
source = "dotfiles/vscode/settings.json"
mode = "copy"
variants = [
  { os = "macos", target = "~/Library/Application Support/Code/User/settings.json" },
  { os = "linux", target = "~/.config/Code/User/settings.json" },
  { os = "windows", target = "~/AppData/Roaming/Code/User/settings.json" },
]
```

目标变体支持所有部署模式以及[仅管理权限](#permissions)的条目。行内 `content` 的变体只能用于筛选。各变体通过 `os`（可附带架构，如 `os = "macos/arm64"`）、`profile`（由 `-E` 或 `MISE_ENV` 选中的[配置环境](/configuration/environments.html)）或 `default = true` 选择机器。最具体的匹配项优先，多个同等具体的匹配项会使条目无效。没有匹配项且未设置默认项时，该机器会跳过条目。评分规则见[变体选择器](/dotfiles/reference.html#variant-selectors)。

变体中的 `target` 会覆盖表键。每个变体都提供 `target` 时，表键可以使用逻辑名称，如上例所示。否则，表键必须是绝对目标路径或相对于主目录的路径。每个目标都必须是绝对路径或以 `~/` 开头。

变体的 `target` 是模板，因此目标路径可以根据机器配置变化，例如 `XDG_CONFIG_HOME` 不等于 `~/.config` 时：

```toml
[dotfiles.examplectl]
source = "dotfiles/examplectl"
mode = "symlink"
variants = [{ default = true, target = "{{ xdg_config_home }}/examplectl" }]
```

如果要链接到 mise 读取配置的目录，即使该目录由 `MISE_CONFIG_DIR` 指定，也可以使用 `{{ mise_config_dir }}`：

```toml
[dotfiles."git-tools"]
source = "git"
mode = "symlink"
variants = [{ default = true, target = "{{ mise_config_dir }}/conf.d/git-tools" }]
```

模板可使用 `vars` 和每个配置文件都有的上下文（`env`、`xdg_config_home`、`config_root` 等），但不能使用 `exec()`。渲染结果必须是绝对路径或以 `~/` 开头的路径。条目的键不会被渲染。

更改 `target` 读取的变量不会移除部署在旧路径的内容。如需移除，请在更改变量前运行 `mise dot unapply <old path>`。

When every variant supplies a `target`, you can omit `source`, and mise reads
the source from the entry key as a path under `dotfiles.root`:

```toml
[dotfiles."vscode/settings.json"]
mode = "copy"
variants = [
  { os = "macos", target = "~/Library/Application Support/Code/User/settings.json" },
  { os = "linux", target = "~/.config/Code/User/settings.json" },
]
```

这会在两台机器上都读取 `~/.dotfiles/vscode/settings.json`。此类键不能包含 `..`。显式设置的 `source` 适用于所有变体（可以是[模板](#source-templates)），相对路径从配置文件所在目录解析。如果任一变体省略了 `target`，条目就需要显式指定 `source`，该变体会以表的键作为目标：

```toml
[dotfiles."~/.config/example/settings.json"]
source = "dotfiles/example/settings.json"
mode = "symlink"
variants = [
  { profile = "work", target = "~/.config/example-work/settings.json" },
  { default = true },
]
```

`status`、`diff`、`apply` 和 `unapply` 都会使用所选目标。更改机器所选的目标路径，不会删除先前部署到旧路径的文件。

### 仅为特定配置部署条目 {#only-for-a-profile}

没有 `target` 的变体只负责选择。若没有 `default` 变体，未匹配任何变体的机器会跳过该条目，因此可以让一个条目等待某个环境，而由另一个文件选择其余配置。`mise.ssh.toml` 中的此条目仅在同时选择 `work` 时部署：

```toml
[dotfiles."~/.ssh/work_key"]
source = "ssh/work_key"
mode = "symlink"
variants = [{ profile = "work" }]
```

`MISE_ENV=ssh` 会跳过 `~/.ssh/work_key`，而 `MISE_ENV=ssh,work` 会创建该链接。

代码块、行和合并编辑不接受 `variants`，dotfile 条目也不接受 `env` 键；若配置了这些键，mise 会发出警告并忽略。若要仅对某种环境组合应用编辑、钩子或其他配置，请为该组合创建独立配置文件，例如 `mise.ssh-work.toml`，并与其他环境一起选择：`MISE_ENV=ssh,work,ssh-work`。

To give a whole set of entries to one operating system, put them in a
platform config file such as `config.macos.toml` instead, with the
[`auto_env`](/configuration/settings.html#auto_env) setting on; see
[Platform environments](/configuration/environments.html#platform-environments).
Use `variants` when one entry needs a different target on each machine.

## 相对符号链接 {#relative}

默认情况下，链接使用绝对路径指向来源。设置 [`dotfiles.relative_symlinks`](/configuration/settings.html#dotfiles.relative_symlinks) 后，链接会像 GNU Stow 一样使用相对于链接所在目录的路径。这样，即使另一台机器将主目录挂载到不同路径（例如通过 NFS），或整个目录树被移动，链接仍能正常工作：

```toml
[settings]
dotfiles.relative_symlinks = true

[dotfiles]
"~/.config/foo" = { source = "~/dotfiles/foo", mode = "symlink" } # ~/.config/foo -> ../dotfiles/foo
"~/.bashrc" = { source = "~/dotfiles/bashrc", relative = false }  # stays absolute
```

条目的 `relative` 键会覆盖此设置，且 `relative = true` 只能用于 `symlink` 或 `symlink-each`。启用相对链接后，下次应用会将指向同一来源的绝对链接改为相对链接；关闭此设置时，仍能到达来源的现有相对链接会保留。Windows 会忽略此选项，因为目录链接使用 junction，无法采用相对路径。

## 从 Git worktree 创建链接 {#main-checkout}

从链接的 Git worktree 应用的链接指向该 worktree，移除 worktree 后链接就会失效。在 `symlink` 或 `symlink-each` 条目中设置 `main_checkout = true`，可链接到仓库主检出目录中的同一相对路径：

```toml
[dotfiles]
"~/.config/mise/config.toml" = { source = "mise.global.toml", main_checkout = true }
```

从 `~/src/project` 的链接 worktree `~/src/project-wt` 应用时，此配置会将 `~/.config/mise/config.toml` 链接到 `~/src/project/mise.global.toml`。来源仍按通常方式解析，相对路径以声明所在的配置目录为基准，通配符匹配 worktree 中的文件。之后 mise 会将各路径中的 worktree 替换为主检出目录。链接 worktree 之外的来源会按原路径链接，例如从主检出目录本身应用时。

链接使用主检出目录中的副本，所以来源必须存在于那里。在 worktree 分支新增的文件要进入主检出目录才能链接。mise 从磁盘读取 worktree 的 Git 元数据，无需运行 Git 命令。裸仓库的 worktree 没有主检出目录，mise 会发出警告并按声明的路径链接。

## Unapply {#unapplying}

Deleting an entry from your config leaves its file, block, or line in place.
Run [`mise dot unapply <target>`](/cli/dotfiles/unapply.html) first, while
mise can still identify what the entry created, or replace the entry with
[`mode = "absent"`](#absent) to remove the file on machines that already
applied it. A `state = "absent"` declaration under
[`[bootstrap.files]`](/bootstrap/files.html#removing-resources) also removes a
file that no entry created.

`mise dot unapply` removes targets without removing their `[dotfiles]`
entries or source files. It uses the current config, the filesystem, and what
mise recorded about earlier applies to decide what each entry owns:

| Entry                                   | What unapply removes                                                                         |
| --------------------------------------- | -------------------------------------------------------------------------------------------- |
| `symlink`                               | 仅当链接仍指向配置的来源时，移除该链接。                                                       |
| `symlink-each`                          | 移除来源到目标的精确链接，包括来源已删除后留下的失效链接；其他文件保留。                         |
| `copy` 文件、`template`、内联内容        | 仅当文件内容仍匹配时移除。目标已更改时需要 `--force`。                                         |
| `copy` 目录 | 逐个移除匹配的文件，保留非托管文件。 |
| 仅 `permissions`                       | 不移除内容。                                                                                  |
| `absent`                                | 不移除内容。mise 不会重新创建它已删除的文件。                                                  |
| 代码块和行编辑                          | 移除带标记的代码块。普通行没有标记，需要 `--force`。合并的键会保留。                            |

`symlink-each` 或 `copy` 目录条目移除文件时，也会移除目标下由 mise 创建的空子目录，但会保留你自己创建的目录。对于旧版 mise 部署的目标，从首次对该目标应用条目的 `mise dot apply` 开始跟踪目录（即使无须更改也一样）。在此之前，移除操作清空的目录都会被删除。开始跟踪后，已包含 `symlink-each` 链接或组记录文件的目录会被视为由 mise 管理。对于不属于组的普通 `copy` 目录条目，预先存在的目录仍不归 mise 管理，撤销应用时会保留（组目录清理规则参见[分组](/dotfiles/groups.html)）。

移除 `symlink`、`copy`、`template` 或内联 `content` 目标时，mise 创建的父目录也会在变为空目录后随之移除。mise 写入目标前就已存在、包含其他文件或仍被其他条目使用的目录会保留。mise 只会删除物理位置位于主目录内的目录，绝不会删除主目录本身或其外部的内容，也不会通过符号链接父目录越界删除。

某个条目需要 `--force` 时，unapply 会在移除任何内容前停止并指出该条目。如果你从复制目录的来源中删除了文件，unapply 无法识别它之前对应的副本，因此需要你手动移除该文件。使用 `--dry-run` 可预览将要移除的内容。

文件一旦被[跟踪](/dotfiles/history.html)，每次运行 `mise dot apply`、`add`、`unapply` 或 `edit` 前后都会为跟踪文件保存检查点，因此 [`mise dot undo`](/cli/dotfiles/undo.html) 可以撤销相应更改。

## 主目录之外的文件 {#root-owned-files}

mise 以运行它的用户身份写入 dotfiles，全程不使用 `sudo`。`/etc/hosts` 等目标只有在 mise 以 root 身份运行时才能写入，例如在容器中。否则 apply 会因权限不足而失败。要以普通用户身份管理 root 所有的文件，可以用 [`[bootstrap.files]`](/bootstrap/files.html) 声明。文件系统拒绝更改时，它会以 root 权限重试，并可写入整个文件或只维护其中的[一个代码块](/bootstrap/files.html#blocks)。`[dotfiles]` 的代码块或单行编辑没有这一重试机制，因此编辑 root 所有的文件时仍需以 root 运行 mise。

以 root 身份运行时，mise 会拒绝跟随目标父目录的符号链接，除非该链接所在目录归 root 所有且仅 root 可写（与 [`[bootstrap.files]`](/bootstrap/files.html) 一致），以免其他用户重定向 root 的写入、编辑或移除操作：

- `mise dot status` 和 `apply` 会报告该目标经过的符号链接，`apply` 和 `unapply` 会在处理该条目时失败。请改为声明解析后的路径。
- 以任何非 root 用户运行时，mise 都会正常跟随父目录的符号链接，因此 `~/.config` 仍可以是链接。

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

## Windows {#windows}

在 Windows 上，符号链接的默认行为如下（忽略 `relative` 和 `permissions`，`mise dot status` 接受链接或回退生成的副本）：

- `symlink` 在 Windows 允许时为文件创建符号链接（开启开发人员模式后无须提权），否则回退为复制。目录链接则使用目录联接。
- `symlink-each` 会复制每个文件。副本不会随源文件更新，因此源文件后来被编辑时，原本应为链接的位置就会留下一个普通文件，`mise dot apply` 会拒绝在没有 `--force` 的情况下覆盖它（旧副本会存入[备份](#backups)）。可使用 `mise dot apply --force <target>` 刷新单个条目，使用 `mode = "copy"` 始终覆盖，或启用 `dotfiles.windows_symlinks`。

要求 `symlink` 和 `symlink-each` 都为文件创建真正的符号链接时，请将 [`dotfiles.windows_symlinks`](/configuration/settings.html#dotfiles.windows_symlinks) 设为 `true`（需要开发人员模式或已提权的 Shell）：

- 无法创建链接的文件会导致 `apply` 失败，不会回退为复制。
- 要将之前回退生成的副本替换为链接，需要 `--force`。
- 之后关闭该设置只会影响新文件。已有链接仍是链接。对包含链接的 `symlink-each` 条目执行 `mise dot unapply` 时，除非该设置已开启，否则需要 `--force`。

在 Windows 上，`~` 指向用户配置文件目录（`C:\Users\<user>`），即使在主目录另有位置的 MSYS2 或 Cygwin Shell 中也是如此。若需部署并跟踪该 Shell 主目录中的 dotfiles，请将 [`MISE_TILDE_HOME`](/configuration/environment-variables.html#mise-tilde-home) 指向该目录，例如在 `~/.bashrc` 中设置 `export MISE_TILDE_HOME="$(cygpath -w "$HOME")"`。请为每个运行 `mise dot` 的 Shell 设置它，例如使用 `setx MISE_TILDE_HOME C:\msys64\home\<user>`：未设置的 Shell 会将 `~` 解释为用户配置文件目录，因此在其中运行 `mise dot apply` 会部署到该目录。

## 另请参阅 {#see-also}

- [组](/dotfiles/groups.html)可部署目录树并按机器选择其内容。
- [编辑文件的一部分](/dotfiles/edits.html)介绍如何在无需管理整个文件的情况下编辑代码块、单行或合并键。
- [Dotfiles 历史](/dotfiles/history.html)保存原位编辑的文件版本。
- [Dotfiles 参考](/dotfiles/reference.html)列出了各条目键，以及各模式支持的键。
