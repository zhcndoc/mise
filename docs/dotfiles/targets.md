---
description: "部署目录、为每个平台选择目标，并控制跨工作树的链接指向。"
---

# 目录与目标路径 {#directories-and-target-paths}

部署目录、为每个平台选择目标，并控制跨工作树的链接指向。

## 目录 {#directories}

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

目标变体支持所有部署模式以及[仅管理权限](/dotfiles/lifecycle.html#permissions)的条目。行内 `content` 的变体只能用于筛选。各变体通过 `os`（可附带架构，如 `os = "macos/arm64"`）、`profile`（由 `-E` 或 `MISE_ENV` 选中的[配置环境](/configuration/environments.html)）或 `default = true` 选择机器。最具体的匹配项优先，多个同等具体的匹配项会使条目无效。没有匹配项且未设置默认项时，该机器会跳过条目。评分规则见[变体选择器](/dotfiles/reference.html#variant-selectors)。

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

这会在两台机器上都读取 `~/.dotfiles/vscode/settings.json`。此类键不能包含 `..`。显式设置的 `source` 适用于所有变体（可以是[模板](/dotfiles/managed.html#source-templates)），相对路径从配置文件所在目录解析。如果任一变体省略了 `target`，条目就需要显式指定 `source`，该变体会以表的键作为目标：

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

`MISE_ENV=ssh` skips `~/.ssh/work_key`, and `MISE_ENV=ssh,work` links it.
`profile` names one entry of the `MISE_ENV` list, in any position.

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

## 主目录之外的文件 {#root-owned-files}

mise 以运行它的用户身份写入 dotfiles，全程不使用 `sudo`。`/etc/hosts` 等目标只有在 mise 以 root 身份运行时才能写入，例如在容器中。否则 apply 会因权限不足而失败。要以普通用户身份管理 root 所有的文件，可以用 [`[bootstrap.files]`](/bootstrap/files.html) 声明。文件系统拒绝更改时，它会以 root 权限重试，并可写入整个文件或只维护其中的[一个代码块](/bootstrap/files.html#blocks)。`[dotfiles]` 的代码块或单行编辑没有这一重试机制，因此编辑 root 所有的文件时仍需以 root 运行 mise。

以 root 身份运行时，mise 会拒绝跟随目标父目录的符号链接，除非该链接所在目录归 root 所有且仅 root 可写（与 [`[bootstrap.files]`](/bootstrap/files.html) 一致），以免其他用户重定向 root 的写入、编辑或移除操作：

- `mise dot status` 和 `apply` 会报告该目标经过的符号链接，`apply` 和 `unapply` 会在处理该条目时失败。请改为声明解析后的路径。
- 以任何非 root 用户运行时，mise 都会正常跟随父目录的符号链接，因此 `~/.config` 仍可以是链接。

## Windows {#windows}

在 Windows 上，符号链接的默认行为如下（忽略 `relative` 和 `permissions`，`mise dot status` 接受链接或回退生成的副本）：

- `symlink` 在 Windows 允许时为文件创建符号链接（开启开发人员模式后无须提权），否则回退为复制。目录链接则使用目录联接。
- `symlink-each` 会复制每个文件。副本不会随源文件更新，因此源文件后来被编辑时，原本应为链接的位置就会留下一个普通文件，`mise dot apply` 会拒绝在没有 `--force` 的情况下覆盖它（旧副本会存入[备份](/dotfiles/managed.html#backups)）。可使用 `mise dot apply --force <target>` 刷新单个条目，使用 `mode = "copy"` 始终覆盖，或启用 `dotfiles.windows_symlinks`。
- 目录 `copy` 会复制源符号链接指向的文件；如果链接没有指向文件，则会失败。

要求 `symlink` 和 `symlink-each` 都为文件创建真正的符号链接时，请将 [`dotfiles.windows_symlinks`](/configuration/settings.html#dotfiles.windows_symlinks) 设为 `true`（需要开发人员模式或已提权的 Shell）：

- 无法创建链接的文件会导致 `apply` 失败，不会回退为复制。
- 目录 `copy` 会重建源中的符号链接，与其他操作系统上的行为一致。
- 要将之前回退生成的副本替换为链接，需要 `--force`。
- 之后关闭该设置只会影响新文件。已有链接仍是链接。对包含链接的 `symlink-each` 条目执行 `mise dot unapply` 时，除非该设置已开启，否则需要 `--force`。

在 Windows 上，`~` 指向用户配置文件目录（`C:\Users\<user>`），即使在主目录另有位置的 MSYS2 或 Cygwin Shell 中也是如此。若需部署并跟踪该 Shell 主目录中的 dotfiles，请将 [`MISE_TILDE_HOME`](/configuration/environment-variables.html#mise-tilde-home) 指向该目录，例如在 `~/.bashrc` 中设置 `export MISE_TILDE_HOME="$(cygpath -w "$HOME")"`。请为每个运行 `mise dot` 的 Shell 设置它，例如使用 `setx MISE_TILDE_HOME C:\msys64\home\<user>`：未设置的 Shell 会将 `~` 解释为用户配置文件目录，因此在其中运行 `mise dot apply` 会部署到该目录。

返回[管理文件](/dotfiles/managed.html)。
