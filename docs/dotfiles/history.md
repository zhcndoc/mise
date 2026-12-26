---
description: "将跟踪的 dotfiles 版本保存到本地 Git 历史中，比较并回滚变更，还可选择要保存的内容。"
socialDescription: "在本地 Git 历史中保存、比较和回滚跟踪的 dotfiles 版本。"
---

# Dotfiles 历史记录

mise 会将你跟踪的文件版本保存到本地 Git 仓库，以便比较版本、恢复旧版本和撤销更改。在你[跨机器同步](/dotfiles/sync.html)之前，历史记录只保存在本机。

从[跟踪文件](#explicit-tracking-and-exclusions)开始，或按[设置机器](/bootstrap/setup.html)在两台机器上走完整个流程。若要恢复已跟踪文件的早期版本，请参阅[比较版本](#comparing)和[回滚](#rolling-back)。[Dotfiles 参考](/dotfiles/reference.html#configuration-reference)列出了 `[history]` 表和历史记录设置。

## 要求 {#requirements-and-settings}

历史记录功能需要 `PATH` 中有 `git`（macOS 上由 Xcode Command Line Tools 提供）。缺少 Git 时，
[`mise dot save`](/cli/dotfiles/save.html) 会失败；bootstrap 命令仍会运行并记录操作，但不记录文件内容；
[`mise dot status`](/cli/dotfiles/status.html) 会说明原因。

历史记录默认启用（[`history.enabled`](/configuration/settings.html#history.enabled)），但只有开始跟踪文件后才会记录内容。
可以通过 [`mise dot track`](/cli/dotfiles/track.html)、全局或系统配置中 `mode = "track"` 的 `[dotfiles]` 条目（不论该文件如何创建），
或采用[设置仓库](/dotfiles/sync.html)来开始跟踪。将 `history.enabled` 设为 `false` 会停止自动保存和显式保存，但仍可浏览历史记录、
编辑检查点说明，已有历史也会保留。

共享同一个 `MISE_STATE_DIR` 的并行作业（例如 CI 作业）可能会等待彼此的[历史记录锁](/dotfiles/reference.html#history-lock)。
若不希望它们互相影响，请为每个作业设置独立的 `MISE_STATE_DIR`，或将 `MISE_HISTORY_ENABLED` 设为 `false`。

## 跟踪文件 {#explicit-tracking-and-exclusions}

```sh
mise dot track ~/.zshrc
```

[`mise dot track`](/cli/dotfiles/track.html) 将路径当前的内容保存为检查点，并向全局配置添加跟踪条目。也可以自行编写条目，为每个要保存的文件或目录写一项：

```toml
[dotfiles]
"~/.zshrc" = { mode = "track" }
"~/templates" = { mode = "track" }
"~/.gitconfig" = { mode = "template", source = "~/templates/gitconfig.tera" }
```

历史记录会保存 `~/.zshrc` 和 `~/templates` 中的文件。模板会创建 `~/.gitconfig`；若也要记录该文件的历史，请单独跟踪输出文件。
mise 只会从系统和全局配置读取跟踪条目。项目配置中的 `mode = "track"` 会被警告并忽略。

跟踪主目录或 mise 配置目录下的具体路径。跟踪条目使用路径，不能使用通配模式。跟踪目录时，随后添加到目录中的文件也会纳入，具体见[选择和排除规则](#select-and-exclude)。要共享工具、服务和模板，还需跟踪 mise 配置及其来源。初始化时会报告历史中缺少的必需文件。

符号链接会作为链接保存。若要保存指向的内容，请单独跟踪其目标。[检查点内容](/dotfiles/reference.html#what-a-checkpoint-records)介绍了父目录是符号链接的情况。

跟踪条目不能包含部署文件的键，例如 `source`、`content` 或 `permissions`。[模式与键](/dotfiles/reference.html#modes-and-keys)表列出了可用的键。`mise dot paths` 会将带有其他键的条目标为无效，且历史记录会跳过该条目。若写入的条目未生效，`mise dot track` 会以非零状态码退出。

先逐个跟踪配置文件，这样可以自行选择要保存的内容。日志、缓存、数据库和应用会话状态应排除在历史记录之外。

### 跟踪前预览 {#preview-before-tracking}

跟踪目录会保存其中的所有内容，因此请先预览较大的目录：

```sh
mise dot track --dry-run ~/.codex
# ~/.codex: 22,972 files, 1.2 GiB
```

`mise dot paths --preview ~/.codex` 会显示相同的文件数量和大小，并列出文件。两个命令都会显示将被排除的内容，包括凭据文件和嵌套仓库，
且都不会写入任何内容。它们只读取文件元数据，不读取文件内容，并会跳过无法访问的子目录，因此预览可能只显示已选文件数量，
而无法显示整个目录的总数。

`mise dot track` 会在保存前打印相同的文件数量和大小；目录树超过 5,000 个文件或 256 MiB 时会发出警告。
警告不会阻止跟踪；扫描达到上限时会报告结果不完整。跟踪前可先添加排除规则缩小范围，例如
`mise dot exclude '~/.codex/sessions/**'`.

跟踪的符号链接以其目标文本的形式保存，`pull`、`--adopt` 和回滚操作会使用该目标重建链接。在 Windows 上，创建符号链接需要开启开发人员模式或使用已提权的 Shell。两者均不可用时，只能将指向现有目录的绝对路径链接恢复为目录联接。对于目标尚不存在的链接，会创建文件链接。

## 保存检查点 {#saving}

检查点是跟踪文件的一个已保存版本，以 Git 提交的形式存储。若要保存单个文件的当前内容：

```sh
mise dot save ~/.zshrc
```

若要保存所有跟踪文件并添加说明：

```sh
mise dot save --description "before changing my theme"
```

没有变更可保存时，不会创建提交。传入 `--description`、`--label`、`--task` 或非 `save` 的 `--trigger` 时，即使文件没有改动，`mise dot save` 也会创建检查点。

如果无法保存任何内容，`save` 就会失败，例如缺少 Git、历史记录已禁用，或指定路径未被跟踪。对于应继续运行的脚本，
`--best-effort` 会将无法写入检查点（例如缺少 Git）降为警告；历史记录已禁用或路径未跟踪时仍会失败。

`mise bootstrap`、`mise dot apply` 和 `mise dot rollback` 等会更改跟踪文件的命令，会在操作前后各保存一个检查点；详见[操作检查点](/dotfiles/reference.html#operation-checkpoints)。

## 自动保存 {#automatic-saves}

watcher 是后台服务，会保存跟踪文件的更改，包括由编辑器、应用程序或其他命令所做的编辑。将它添加到全局配置：

```toml
[bootstrap.services.mise-history]
builtin = "history-watch"
```

安装并检查服务是否正在运行：

```sh
mise bootstrap services apply
mise dot status
```

mise 会将 watcher 安装为无需 root 权限的用户服务：Linux 上是 systemd 用户单元，macOS 上是 LaunchAgent，Windows 上是计划任务。
完整运行一次 `mise bootstrap` 也会完成此操作。如果无法启动，请参阅[用户服务](/bootstrap/services.html#user-services)。
没有服务时，`mise dot watch` 会在前台运行 watcher；`mise dot watch --once` 则只扫描一次，例如可由计时器或 cron 作业调用。

监视器会在普通编辑停止 [`history.watch.debounce`](/configuration/settings.html#history.watch.debounce) 指定的时间后保存，批量处理同时发生的编辑，合并同一文件的连续自动保存，并延长频繁变化的文件的保存间隔（`mise dot paths --noisy` 会列出这些文件）。显式执行 `mise dot save` 总会立即保存。具体时间规则参见[自适应调度](/dotfiles/reference.html#adaptive-scheduling)。

### 仅在请求时保存某些文件 {#save-on-request}

如果某个文件始终无需保存到历史，请将其[排除](#exclude-files-from-one-directory)。如果只想在手动请求时保存某个配置文件，请在跟踪时关闭自动保存：

```sh
mise dot track ~/.config/app/state.json --no-autosave
mise dot save ~/.config/app/state.json
```

这会在条目中写入 `autosave = false`。跟踪操作会立即保存第一个版本，之后的编辑则需运行 `mise dot save <path>` 才会保存。
watcher 的检查点保留该文件上次保存的版本。`mise bootstrap` 和 `mise dot capture` 等会更改或捕获文件的命令仍会在运行前保存它。

### 检查 watcher 状态 {#health}

如果文件没有保存或共享，请先运行：

```sh
mise doctor
mise dot status
```

[`mise doctor`](/cli/doctor.html) 会报告已声明但已停止的 watcher、重复出现的保存失败、不可用的历史存储，以及因持续变化而降低保存频率的文件。
报告中也会提供启动已停止 watcher 的命令。

`mise dot status` 会提供更多细节：watcher 正在运行、已声明但已停止，还是尚未声明（显示为 `manual`，表示更改会在运行 `mise dot save` 时保存）；保存是否失败；最近一次保存和完整扫描的时间；
最近一次失败；以及每个繁忙文件的保存间隔、上次保存时间和待处理编辑。它还会列出最新检查点之后发生变化、可由 `mise dot save` 记录的跟踪文件：

```text
  ⚠ unsaved changes: 2 path(s) since the latest checkpoint (~/.config/app/added.toml, ~/.zshrc); `mise dot history diff` shows them
```

这一行最多列出五条路径。要找出路径，需要像 `mise dot history diff` 一样读取每个已跟踪文件。

这两个命令也会报告使用旧版 mise 的 watcher 服务，或因 `MISE_STATE_DIR` 不同而监视另一个存储的服务。运行 `mise bootstrap services apply` 可重启它。

这些命令只读取 watcher 保存的健康报告，不会启动同步或更改文件。超过数个完整扫描间隔的旧报告会被标记为过期。
繁忙文件较长的保存间隔仅供参考。桌面同步冲突通知请参阅[冲突通知](/dotfiles/sync.html#conflict-notifications)。

### 自动描述检查点 {#descriptions-from-an-agent}

[`history.describe_command`](/configuration/settings.html#history.describe_command) 会运行一个命令（例如编程代理），为 watcher 保存的每个检查点生成说明。
请在全局或系统配置中设置此项；项目配置中的该设置会被 mise 忽略。以下示例假设已安装 Claude Code：

```toml
[settings.history]
describe_command = "claude -p --output-format text --no-session-persistence '请用不超过 120 个字符的一行纯文本描述配置文件的这些变更，不要加引号。'"
```

更改详情（包括未加密文件的差异）会发送给你配置的命令。不会列出已排除的文件，也不会发送任一检查点中已加密文件的内容。

该命令从标准输入以 JSON 读取改动，并打印一行描述。有关输入内容、限制及命令失败时的处理，见[描述命令](/dotfiles/reference.html#describe-command)参考。

若要手动描述检查点，请运行
[`mise dot history describe <ref> <text>`](/cli/dotfiles/history/describe.html).

## 比较版本 {#comparing}

按从新到旧的顺序，列出某个文件发生变化的检查点：

```sh
mise dot history --path ~/.zshrc
```

```text
2  2026-10-07 18:12  save      edited ~/.zshrc   1
1  2026-10-07 18:12  baseline  tracked ~/.zshrc  1
```

每行显示检查点 ID、保存时间、触发原因、说明，以及涉及的文件数量。不指定 `--path` 时，
[`mise dot history`](/cli/dotfiles/history.html) 会列出所有文件的近期检查点：默认显示 20 条，使用 `--limit 0` 可显示全部。
`--trigger` 和 `--label` 可筛选列表。

使用列表中的 ID 查看某个检查点。以下示例使用检查点 12：

```sh
mise dot history show 12
mise dot history diff 12 --patch --path ~/.zshrc
```

`history show` 会显示检查点的触发原因和发生变化的文件。添加 `--files` 可列出其中所有文件，添加 `--json` 可获得结构化输出。
`history diff 12` 会显示该检查点中的更改。若要比较两个检查点，请提供两个 ID：

```sh
mise dot history diff 11 12 --patch --path ~/.zshrc
```

若要比较当前文件与最近保存的版本：

```sh
mise dot history diff --path ~/.zshrc
```

这也会显示 `autosave = false` 文件中的未保存编辑。添加 `--exit-code` 可在存在差异时返回退出码 1；省略 `--path` 则比较所有跟踪文件。

## 引用检查点 {#referring-to-checkpoints}

可使用 `history` 中的检查点 ID，也可使用以下引用：

| 引用           | 含义                                                               |
| -------------- | ------------------------------------------------------------------ |
| `12`           | 本地 ID 为 12 的检查点                                              |
| `latest`       | 最近的检查点                                                       |
| `latest~1`     | 最近检查点之前的检查点；使用 `~N` 可继续向前查找                  |
| `commit:<sha>` | 由完整哈希或唯一前缀标识的 Git 提交                                |

指定 `--path` 时，`latest~N` 只统计该路径发生变化的检查点：

```sh
mise dot history show latest~1 --path ~/.zshrc
```

这会选中该文件最近一次变更之前的检查点，即使此后其他文件也发生了变化。

数字 ID 仅在本机有效，mise 重建索引后可能发生变化。需要稳定引用时请使用 Git 提交哈希。纯数字始终表示检查点 ID；
非纯数字的提交前缀也可以省略 `commit:`。

## 回滚 {#rolling-back}

若要将文件恢复到最近一个与当前内容不同的已保存版本，请先预览更改，再执行回滚：

```sh
mise dot rollback ~/.zshrc --dry-run
mise dot rollback ~/.zshrc
```

mise 会在替换文件前保存当前内容。若要撤销回滚，请运行：

```sh
mise dot undo
```

[`mise dot undo`](/cli/dotfiles/undo.html) 会恢复最近一次操作所更改的跟踪文件，其他文件保持当前内容。回滚和撤销都会创建新提交，
因此旧版本仍然可用，恢复后的版本也可以同步到其他机器。

每次回滚或撤销都会记录两个检查点：一个保存操作前的状态，另一个保存操作结果。提交说明会列出这两个检查点，并通过保存目标版本的检查点标识恢复的版本：

```text
history: rolled back ~/.zshrc to checkpoint 6; recorded as checkpoint 10, with checkpoint 9 holding the state before it
```

`mise dot history --path ~/.zshrc` 只会列出更改该文件的检查点，因此会显示 6 和 10；除非当时有未保存编辑，否则不会显示 9。

若要选择检查点，请使用 `history` 中的 ID 或[检查点引用](#referring-to-checkpoints)：

```sh
mise dot rollback ~/.zshrc --to 42
mise dot rollback --to latest~3 --all --dry-run
```

`--all` 会选择目标检查点所覆盖的全部内容。如果该检查点记录某个文件不存在，回滚就会删除该文件。即使不使用 `--to`，也可能出现这种情况：
文件不存在的早期保存状态也算作可恢复的版本。

预览会为每个路径显示以下状态：

| 操作              | 含义                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `write`           | 将文件替换为内容不同的已保存版本                                                            |
| `delete`          | 删除被记录为不存在的文件                                                                    |
| `remove if empty` | 如果回滚清空了目录且其中没有其他内容，则删除该目录                                          |
| `unchanged`       | 保留已匹配的文件                                                                            |
| `skip`            | 不处理检查点未覆盖或已省略的路径                                                            |
| `conflict`        | 解决路径类型变化（例如文件变成目录）；替换需要使用 `--force`                                |

Git 不记录空目录，因此回滚目录时会保留 Git 没有记录的空文件夹。恢复配置文件不会更改已安装的软件包或正在运行的服务；请运行 `mise bootstrap` 应用恢复后的配置。

回滚、撤销和 pull 会逐个写入文件，并为每个文件记录日志。如果操作中断，请运行 [`mise dot recover`](/cli/dotfiles/recover.html) 将其完成；
详见[恢复](/dotfiles/reference.html#recovery-details)。

### 恢复文件后重新加载应用 {#reload-an-application-after-restoring-files}

在全局配置中添加命令，可在应用文件发生变化后重新加载应用：

```toml
[history.reload]
"~/.config/hypr/**" = "hyprctl reload"
```

回滚、撤销或 [pull](/dotfiles/sync.html#sync-immediately) 写入文件后，每条匹配的命令会运行一次。mise 会在操作开始前从系统和全局配置读取这些命令。

`mise dot apply` 或 `mise bootstrap` 的 dotfiles 步骤写入匹配路径时，也会运行相同命令，包括创建链接或副本、渲染模板或应用编辑。
dry-run、跳过 dotfiles 的 bootstrap，以及不会写入活动文件的 `mise dot sync` 都不会触发重新加载。glob 也会匹配符号链接目录中的路径：
`"~/.config/hypr/**"` 会匹配 `"~/.config/hypr" = "dotfiles/hypr"` 条目。

重新加载命令用于响应文件更改，不应用来配置机器。mise 会在恢复前读取这些命令，因此同一次更新中新增的命令（包括首次运行
`mise bootstrap --adopt` 时添加的命令）不会因此运行。请将安装 Shell 插件、修复权限等初始化步骤放入 [`bootstrap` 任务](/bootstrap.html#the-bootstrap-task)，
该任务会在采用配置时运行，并会在共享更新后的每次 `mise bootstrap` 中运行。

## 移动主目录后 {#rehome}

历史记录使用相对于主目录的路径保存 `~` 下的文件，因此即使另一台机器的主目录位置不同，也可以沿用同一份历史。在同一台机器上，设置或更改 [`MISE_TILDE_HOME`](/configuration/environment-variables.html#mise-tilde-home) 可能改变 `~` 的位置。旧主目录中保存的文件尚未出现在新目录中，直接从新目录保存会将它们记录为已删除。移动后，只要历史中仍有从旧 `~` 保存的文件，就会拒绝保存。`mise dot save`、监视器以及 `mise dot rollback` 和 `mise dot pull` 开始时创建的检查点都会失败，消息中会列出相应文件及新旧两个主目录。

`mise dot status` 会显示相同的消息并建议使用 `--rehome`。请将文件复制到新主目录中，然后带上 `--rehome` 保存一次，从新位置捕获 `~` 下的所有文件（或将 `MISE_TILDE_HOME` 改回原值，继续从旧主目录保存）：

```sh
mise dot save --rehome
```

`--rehome` 在更新主目录根路径之前会进行以下检查：

- 如果旧主目录中保存的任何文件在新主目录中缺失，或无法读取新主目录 `~` 下的所有文件（例如文件不可读、受跟踪目录在达到 100,000 个文件或 1 GiB 时停止扫描，或保存过的文件超过 16 MiB 或已不再是普通文件），就会拒绝操作。请修复或排除该路径，再次运行 `--rehome`。
- 它只捕获运行时选中的配置环境。未选中的环境会保留在旧主目录中的保存记录。未选择这些环境时可正常保存，如果选择了尚未确认的环境，就必须先在选中它的情况下运行 `--rehome`（例如 `mise -E work dot save --rehome`），否则会拒绝保存。
- 后台服务不会继承 Shell 变量，因此请在监视器服务的 `environment` 中设置相同的 `MISE_TILDE_HOME` 并运行 `mise bootstrap services apply`（或从设置了该变量的 Shell 重启前台监视器）：

```toml
[bootstrap.services.mise-history]
builtin = "history-watch"
environment = { MISE_TILDE_HOME = 'C:\msys64\home\me' }
```

## 捕获外部命令 {#capturing-an-external-command}

若要查看更新对跟踪文件造成的变化，可使用 [`mise dot capture`](/cli/dotfiles/capture.html) 包装更新命令。例如，在 Omarchy 上：

```sh
mise dot capture --label "omarchy update" -- omarchy-update
mise dot history --label "omarchy update"
mise dot history diff --operation --patch
```

`capture` 会在命令执行前后保存跟踪文件，包括 `autosave = false` 的文件，并记录标签及命令是否成功。
差异会比较这两个检查点，即使此后发生过其他保存也一样。若要检查较早的操作，请提供其检查点 ID：

```sh
mise dot history diff 42 --operation --patch
```

命令会直接运行，并继承输入、输出和环境。需要 Shell 语法时请使用 `-- sh -c '...'`。捕获失败时，mise 会发出警告，但命令仍会运行并返回自身的退出状态。
失败的命令以及未更改任何内容的命令仍会保留成对的检查点。

其他历史写入操作会等待两个检查点都完成。期间编辑器和其他程序仍可更改文件，这些编辑也会出现在比较结果中。`undo` 会恢复整个区间内已跟踪文件的变更。如果只想恢复部分文件，请用 `history show` 找到操作前的检查点，再运行 `mise dot rollback <path> --to <before-ref>`。软件包、服务状态和未跟踪的文件不在恢复范围内。捕获中途被终止的情况见[操作检查点](/dotfiles/reference.html#operation-checkpoints)。

## 停止跟踪文件 {#stop-tracking-a-file}

```sh
mise dot untrack ~/.zshrc
```

[`mise dot untrack`](/cli/dotfiles/untrack.html) 会移除跟踪条目，文件保留在原位。之后的检查点会跳过它，但早期版本仍保存在 Git 中，仍可共享。要移除早期版本，请参阅[从历史中清除文件](#purge)。若要保留文件的历史但将其留在本机，请使用 [`mode = "track-local"`](#local-only) 跟踪。

对于从其他配置文件（例如系统配置）继承的条目，`untrack` 会在 `config.local.toml` 中设置 `enabled = false`。要停用任何继承条目，都可以在优先级更高的配置文件中使用 `enabled = false`。

已跟踪目录中的路径没有自己的条目，因此 `untrack` 会将它加入全局 `[history] exclude` 列表。`mise dot include <path>` 会移除该规则。目录的日志或缓存等模式请用[排除规则](#exclude-files-from-one-directory)处理。

### 取消误跟踪的文件 {#undo-an-accidental-track}

`track` 会立即保存，误跟踪的密钥已经进入检查点，取消跟踪也不会移除检查点。请先轮换凭据，再[从历史中清除该文件](#purge)。跟踪目录前可以用 `mise dot track --dry-run <path>` 预览，避免误收录。

## 从历史记录中清除文件 {#purge}

`untrack`、`rollback` 和 `undo` 只会添加检查点，因此误跟踪的密钥仍能从早期检查点中读取。若要清除它，请先轮换密钥并停止跟踪该文件，然后运行 [`mise dot history purge`](/cli/dotfiles/history/purge.html)：

```sh
mise dot untrack ~/.aws/credentials
mise dot history purge ~/.aws/credentials
```

命令会列出包含该文件的检查点，并在重写前询问确认（`--dry-run` 只显示列表后退出，`--yes` 跳过询问）。只更改了该文件的检查点会被删除。其他检查点会保留，但不再包含该文件；其说明、日期、标签和编号也会保留，因此 `mise dot history`、`rollback` 和 `undo` 仍可使用。之后，mise 会从其仓库中删除被替换的对象。传入 `--keep-objects` 可保留这些对象，或传入 `--backup` 将旧历史保存在 `refs/mise/purge-backup/` 下，但备份仍包含该密钥。

请先停止[监视器](#automatic-saves)，避免命令运行期间再次保存该文件。如果文件仍在跟踪，下次保存时会重新记录其当前内容。

mise 永远不会重写已同步到 [origin](/dotfiles/sync.html) 的历史记录，因此如果该路径的任何已保存版本曾经同步过，命令会拒绝执行。请按[从历史记录中移除明文](/dotfiles/encryption.html#remove-plaintext-from-history)中的方式使用 Git 从 origin 中移除文件，然后在其他机器上重新接管历史记录。清除操作只会删除 mise 自己的副本；备份、仓库克隆或已同步的 origin 都会保留各自的副本。

使用 [`mode = "track-local"`](#local-only) 跟踪的文件拥有独立历史记录：取消跟踪后，请运行 `mise dot --local history purge` 清除它。

## 选择和排除文件 {#select-and-exclude}

已跟踪的目录默认保存其下所有文件。`include` 列表可指定要保存的文件，排除规则可以略过指定文件，mise 自身也会略过一些文件。

### 选择目录中的文件 {#choose-which-files-a-directory-saves}

如果目录中有少量配置文件，其他大多是缓存、日志或会话文件，请使用 `include`：

```toml
[dotfiles]
"~/.codex" = { mode = "track", include = ["config.toml", "rules/**"] }
```

此配置会保存 `config.toml` 和 `rules/` 下的文件。`~/.codex` 其他位置的新文件不会进入历史记录，因此无需再单独排除。

| 配置                        | 选择范围                                                      |
| -------------------------- | ------------------------------------------------------------ |
| 未设置 `include`            | 目录中的文件，并应用内置凭据过滤规则                          |
| `include = []`              | 不选择任何文件                                                |
| `include` 列表非空          | 匹配任一模式的文件，包括名称像凭据的文件                      |
| 显式排除项                  | 从以上任一选择范围中移除匹配的文件                            |

包含模式以被跟踪目录为基准解析，并遵循[模式语法](/dotfiles/reference.html#patterns)；在 include 列表中，`*` 不会跨越 `/`。
字面名称和 glob 具有同等效力：`include = ["**"]` 也会选择名称像凭据的文件。加密是单独的选项；`encrypt = true` 会加密所选文件。

::: warning 按名称选中的凭据文件会以明文保存
没有设置 `encrypt = true` 时，如果包含列表选中了名称类似凭据的文件，该文件将以明文保存，也可能同步到 origin。预览和路径列表会用 `plaintext:` 标注它们，保存时会生成[捕获警告](/dotfiles/reference.html#capture-warnings)，但不会中止保存。之后开启加密也无法从旧提交中移除明文。
:::

例如，若要保存一个名称会触发凭据过滤规则的 Shell 函数：

```toml
[dotfiles]
"~/.config/fish" = { mode = "track", include = ["functions/secrets.fish"] }
```

此条目只选择该文件。若要保存真实凭据，请进行加密：

```toml
[dotfiles]
"~/.aws" = { mode = "track", include = ["credentials"], encrypt = true }
```

请先配置[加密接收方](/dotfiles/encryption.html#choose-recipients)。更改 `include` 不会关闭加密或重写历史（参见[加密文件](/dotfiles/encryption.html#allow-plaintext-history)）。

包含列表只适用于跟踪的目录（对于单个文件，可以直接跟踪它或从父目录中选取）。无效的 glob 模式会使跟踪条目失效。包含列表会共享到其他机器并记录在检查点中，以便回滚时识别哪些文件不在列表范围内。参见[混用不同版本的 mise](/dotfiles/sync.html#mixed-mise-versions)。

[`mise dot include <glob>`](/cli/dotfiles/include.html) 编辑的是另一份列表，它会从全局 `[history] exclude` 列表中移除规则，不会更改目录条目的 `include` 字段。

### 从单个目录中排除文件 {#exclude-files-from-one-directory}

在跟踪条目上设置 `exclude` 列表，可排除该路径下的文件，而不影响其他条目：

```toml
[dotfiles]
"~/.codex" = { mode = "track", exclude = ["sessions", "*.log"] }
```

模式以被跟踪目录为基准解析，并遵循[模式语法](/dotfiles/reference.html#patterns)。`sessions` 会排除任意深度下名称为该值的目录及其内容；
`*.log` 会排除任意深度下匹配的文件；`/cache` 则只排除 `~/.codex/cache`。

条目列表和全局 `[history] exclude` 列表会同时生效；全局 `!glob` 不能重新包含已由条目排除的文件。
`mise dot paths` 和 `mise dot track --dry-run` 会显示实际生效的规则。

若要逐个检查目录中的文件，请运行 [`mise dot files`](/cli/dotfiles/files.html)。它会将每个文件标记为已跟踪、已排除（并指出对应规则）、已省略或未跟踪：

```sh
mise dot files ~/.codex
mise dot files -r --untracked ~/.config/nvim
```

### 在所有跟踪条目中排除文件 {#exclude-files-across-tracked-entries}

[`mise dot exclude`](/cli/dotfiles/exclude.html) 会将 glob 添加到全局配置的 `[history] exclude` 中。请为其加引号，以免 Shell 展开：

```sh
mise dot exclude '~/.codex/sessions/**'
mise dot paths
```

绝对模式只适用于指定位置，因此此示例不会影响 `~/.config/kitty/sessions/`。相对模式（例如 `cache`）则会匹配每个跟踪条目下的内容。
若要移除规则，请将相同 glob 传给 [`mise dot include`](/cli/dotfiles/include.html)：

```sh
mise dot include '~/.codex/sessions/**'
```

`[history] exclude` 中后续的 `!glob` 可以重新包含先前规则排除的路径。移除一条规则不会覆盖仍在排除此路径的其他规则。
[模式语法](/dotfiles/reference.html#global-exclude-patterns)参考说明了匹配顺序、绝对模式和无效规则。修正 mise 警告的规则后，请运行 `mise dot paths` 检查结果。

### 自动略过的文件 {#automatic-omissions}

即使未设置排除规则，历史记录也会略过以下文件：

- 名称类似凭据的文件，例如 `id_ed25519`、`*.pem` 和 `*token*`，除非文件已[加密](/dotfiles/encryption.html)或被包含列表选中。要保存可以安全地以明文存放的文件，可直接用 `mise dot track --allow-plaintext <file>` 跟踪。详见[凭据过滤规则](/dotfiles/reference.html#credential-filtering-and-omissions)。
- 已跟踪目录中有自己 `.git` 的目录。要保存其工作区文件，请为它的根目录单独创建跟踪条目。详见[嵌套仓库](/dotfiles/reference.html#nested-repositories)。
- 以 `.local.toml` 结尾的机器本地配置文件。即使设置 `encrypt = true`，也不会保存它们。
- mise 无法保存的文件，例如过大或不可读取的文件。详见[检查点内容](/dotfiles/reference.html#what-a-checkpoint-records)。

## 在不同机器上使用不同内容 {#variants}

变体允许被跟踪的文件在不同机器上具有不同内容，但路径相同。例如，为 macOS 和 Linux 分别保存不同版本的 `~/.zshrc`：

```toml
[dotfiles]
"~/.zshrc" = { mode = "track", variants = [{ os = "macos" }, { os = "linux" }] }
```

将其添加到全局配置，或运行 `mise dot track ~/.zshrc --os macos` 添加一个变体。`os` 可在 `/` 后指定架构，因此
`os = "macos/arm64"` 只匹配 Apple silicon Mac（平台配置文件名写作 `macos-arm64`）。`os = "unix"` 会在 Linux 和 macOS 间共享一个版本，
并在 Windows 上跳过该路径：

```toml
[dotfiles]
"~/.zshrc" = { mode = "track", variants = [{ os = "unix" }] }
```

使用 `profile` 选择[配置环境](/configuration/environments.html)：

```toml
[dotfiles]
"~/.gitconfig-work" = { mode = "track", variants = [{ profile = "work" }, { default = true }] }
```

多个变体匹配时，优先选择最具体的变体。如果有并列，mise 会报告歧义并跳过该路径，直至解决冲突。没有匹配项时，mise 会使用标记为 `default = true` 的变体，如果没有默认变体，则在该机器上跳过路径。

机器选中某个变体时（例如另一台机器保存了 `work` 配置环境的版本，而本机通过 `-E work` 激活该环境），保存的版本来自另一台机器。
在 `mise dot pull` 应用之前，保存操作不会更改该路径，`mise dot status` 会将其列为 `not applied here`。
如果文件在本机不存在，或自上次选中该变体以来未更改，pull 会写入已保存版本。本机已有不同副本时，pull 会因冲突停止：
`mise dot pull --take-remote <path>` 会采用已保存版本；运行 `mise dot pull --keep-local <path>`，然后执行 `mise dot save <path>`，则会保留本机版本。
`--keep-local` 只适用于单独跟踪的文件；若文件位于被跟踪目录中，请先采用已保存版本，再复制回本机版本并保存。

::: warning 在本机无法撤销 `--take-remote`
你的副本从未在本机保存，因此 `--take-remote` 替换它后，`mise dot undo` 无法恢复。若之后可能需要，请先将文件复制到其他位置。
:::

[变体选择器](/dotfiles/reference.html#variant-selectors)参考说明了评分规则和跳过路径的影响。跟踪变体不能设置 `target`。如果要在各机器上将文件部署到不同路径，请参阅[在不同机器上使用不同目标](/dotfiles/managed.html#platform-specific-destinations)。

### 每台机器保留自己的版本 {#machine-variants}

某些文件描述机器本身，例如显示器布局或触控板设置。使用 `machine` 变体，让每台机器分别保存自己的版本：

```toml
[dotfiles]
"~/.config/hypr/monitors.lua" = { mode = "track", variants = [{ machine = true }] }
```

也可以运行 `mise dot track ~/.config/hypr/monitors.lua --machine`。

每台机器都会保存、回滚和恢复自己的版本。同步仍会像往常一样共享其他跟踪文件，但绝不会将某台机器的版本应用到另一台机器。
每个版本仍会随其他历史记录一起推送到远程仓库，因此本机之外也有备份，之后可以在本机恢复。

每个历史流以机器命名，例如 `machine-omarchy-3f2a9c1b`：名称由主机名和随机后缀组成，首次生成后保存在
`$MISE_STATE_DIR/history/machine` 中。重命名主机不会更改该名称；即使两台机器主机名相同，也会有各自的版本。
若要自行指定名称，请在机器的全局配置中设置，例如放在 `~/.config/mise/config.local.toml`：

```toml
[history]
machine = "desk"
```

重装机器后，设置它之前的名称即可继续使用原历史。`machine` 变体必须是该条目唯一的变体，且不能与 `encrypt` 同用。使用前请升级共享该配置的所有机器，详见[混用 mise 版本](/dotfiles/sync.html#mixed-mise-versions)。

## 仅本机历史记录 {#local-only}

有些文件值得记录历史，但不应离开本机，例如应用状态、仅供工作使用的配置，或希望能够回滚的凭据。使用 `mode = "track-local"` 跟踪：

```toml
[dotfiles]
"~/.config/app/state.json" = { mode = "track-local" }
```

也可以运行 `mise dot track --local ~/.config/app/state.json`。

这些文件的版本保存在本机自己的历史记录 `$MISE_STATE_DIR/history-local` 中，不会进入任何远程仓库：其内容和跟踪元数据都不会进入共享历史或推送记录。
但如果声明写在单独共享的配置文件中，该声明仍会作为文件文本的一部分共享。本地文件的保存、浏览和恢复方式与其他跟踪文件相同：

```sh
mise dot save                          # saves both histories
mise dot history --path ~/.config/app/state.json
mise dot rollback ~/.config/app/state.json
mise dot --local history               # list the local-only checkpoints
mise dot --local undo                  # undo the latest local-only rollback
```

指定路径的命令会使用保存该路径的历史。单条命令不能同时指定两份历史中的路径。对于未指定路径的命令，可使用 `mise dot --local` 选择仅限本地的历史。历史监视器会同时监视两者。

`mise dot capture` 会在两份历史中记录操作，各自拥有操作前后的检查点，因此可以分别比较和撤销：

```sh
mise dot capture --label "theme switch" -- ./switch-theme.sh
mise dot history diff --operation           # what it changed in shared files
mise dot --local history diff --operation   # what it changed in local-only files
mise dot --local history --label "theme switch"   # its local-only checkpoint, say 7
mise dot --local undo 7                     # put the local-only files back
```

请向 `undo` 传入检查点。如果没有指定引用，它会撤销最近一次更改了文件的操作。如果该命令未更改任何仅限本地的文件，撤销的就会是更早的操作。命令内部运行的 `mise dot save` 会交给捕获过程处理，在命令结束时保存其配置跟踪的所有文件。如果保存所用的配置跟踪了其他文件，例如包含启动捕获时未选择的配置环境，保存会等到捕获结束再进行。

仅本机路径可以位于被跟踪目录内，例如共享目录 `~/.config/app` 中的 `~/.config/app/state.json`；共享历史会排除此文件。
路径改为仅本机跟踪之前已保存在共享历史中的版本仍会保留，与[停止跟踪](#stop-tracking-a-file)的情况相同。
如果其他机器共享相同路径，本机既不会应用其版本，也不会发布自己的版本。仅本机目录中的所有内容也都仅保存在本机；共享配置声明其中路径时会被拒绝。

`track-local` 的历史只留在本机，因此不接受 `encrypt` 或 `variants`。名称类似凭据的文件仍会被略过，除非条目设置了 `allow_plaintext = true`。

## 跟踪也由 mise 部署的文件 {#ownership}

你可以记录由 mise 复制、链接、渲染或编辑的文件。例如，跟踪 `~/.zshrc` 也会保存管理代码块或[Shell 激活](/bootstrap/shell.html)写入的更改。

如果你跟踪的文件已由 `[dotfiles]` 条目管理，mise 会保留该条目，并将跟踪条目写入
`~/.config/mise/conf.d/dotfiles-tracking.toml`。停止跟踪只会移除跟踪条目。
被跟踪目录也可以包含托管文件或模板源文件；其复制、链接或模板条目仍会生效。若两个条目会创建相同目标，仍会被拒绝。

## 另请参阅 {#see-also}

- [Dotfiles 参考](/dotfiles/reference.html)介绍检查点记录和略过的内容、恢复操作、历史锁及监视程序的调度。
- [跨机器同步](/dotfiles/sync.html)通过私有 Git 仓库共享历史记录。
- [加密文件](/dotfiles/encryption.html)可在保存凭据时避免写入明文。
