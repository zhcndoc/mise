---
description: "指定文件的应用顺序和权限，并在移除文件前确认本地改动会如何处理。"
---

# 权限与移除 {#permissions-and-removal}

指定文件的应用顺序和权限，并在移除文件前确认本地改动会如何处理。

## 等待其他条目 {#depends}

默认情况下，`mise dot apply` 会先规划所有条目，再开始写入。因此，模板或 [fnox](/dotfiles/content.html#fnox) 条目无法使用同一次 apply 创建的文件。`depends` 可让条目等待其他条目完成；值中按名称列出 dotfile 组，按目标路径列出整文件条目：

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

### 初始化时等待工具安装 {#requires-tools}

[`mise bootstrap`](/bootstrap.html#how-it-runs) 在安装 `[tools]` 前应用点文件，以便点文件向配置添加工具。如果某个条目要运行这些工具之一，则需要等到工具安装完毕。请设置 `requires_tools = true`：

```toml
[tools]
fnox = "latest"

[dotfiles]
"~/.npmrc" = { mode = "fnox", requires_tools = true }

[dotfile_groups.secrets]
mode = "copy"
requires_tools = true
```

之后，`mise bootstrap` 会在安装工具并运行 `post-tools` 钩子后应用条目。分组上的这个键作用于目录树及其所有条目，内容块、行和合并编辑也接受此键。依赖等待中条目的操作会一同等待，编辑由这类条目写入的文件也是如此。文件的某项编辑等待时，该文件的其他编辑也会等待。等待中的条目写入的 mise 配置会在当次运行中应用，但它向 `[tools]` 添加的工具要等到下一次 `mise bootstrap` 或 `mise install` 才会安装。`--prune-dotfiles` 会在这些等待中的条目后运行。使用 `--skip tools` 时，仍会应用这些条目。`mise dot apply` 不安装工具，并按普通条目处理此类条目。`mode = "track"` 条目不支持 `requires_tools`。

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

`absent` 条目不会删除目录，也不会删除普通文件或符号链接以外的内容，例如套接字或 FIFO。对于这些目标，即使使用 `--force`，`status` 和 `apply` 也会报告包含该路径的错误，需自行删除。唯一的例外是 mise 先前为写入该目标而创建的父目录。这时，文件删除且目录变空后，也会移除目录，行为[与模板相同](/dotfiles/content.html#remove-empty)。

`absent` 条目接受 `enabled`、`depends`、`requires_tools` 和 `variants`，也接受不起作用的 `autosave`，以及 `encrypt`、`relative`、`main_checkout` 的显式 `false` 值（参见[模式和配置键](/dotfiles/reference.html#modes-and-keys)）。设置了其他条目键或编辑键时，mise 会警告并忽略该条目；未知的键（例如拼错的 `enable = false`）则只会触发警告并被单独忽略，条目仍然生效。其他条目不能在 `absent` 目标下放置文件，编辑条目也不能修改它所移除的文件。目标只能指定一条路径，且不能包含 `*`、`?` 或 `[`。如果要移除名称含有这些字符的文件，请在 [`[bootstrap.files]`](/bootstrap/files.html#removing-resources) 中声明 `state = "absent"`。

When the removed path is [tracked](/dotfiles/history.html), the removal is
recorded like any other apply, so `mise dot undo` restores the file.
`mise dot unapply` leaves the target alone, because mise did not create the
file. In an image built with the experimental
[`mise oci build`](/dev-tools/mise-oci.html#bootstrap-and-dotfiles-in-oci-images),
an `absent` entry hides the base image's file at that path.

[目标变体](/dotfiles/targets.html#platform-specific-destinations)适用于 `absent`，因此可以只在部分机器上移除文件：

```toml
[dotfiles."~/.bash_profile"]
mode = "absent"
variants = [{ os = "macos" }]
```

没有匹配任何变体的机器会跳过该条目。

## Unapply {#unapplying}

从配置中删除条目时，条目的文件、内容块或行仍会保留。请在 mise 还能识别该条目创建了什么时，先运行 [`mise dot unapply <target>`](/cli/dotfiles/unapply.html)，或将其替换为 [`mode = "absent"`](/dotfiles/lifecycle.html#absent)，以便在已应用该条目的机器上移除文件。在 [`[bootstrap.files]`](/bootstrap/files.html#removing-resources) 中声明 `state = "absent"`，也可以移除并非由任何条目创建的文件。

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

返回[管理文件](/dotfiles/managed.html)。
