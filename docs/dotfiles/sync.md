---
description: "通过私有 Git 仓库在多台机器间共享跟踪的 dotfiles 历史，并解决同步冲突。"
socialDescription: "通过私有 Git 仓库在多台机器间共享跟踪的 dotfiles。"
---

# 跨机器同步 {#sync-across-machines}

连接一个私有 Git 仓库（称为 origin）后，mise 会在使用该仓库的所有机器之间共享受跟踪文件的历史记录。你在笔记本电脑上保存的编辑会同步到台式机，台式机上的编辑也会同步回来。

每台机器上的文件仍保留在原位置。已保存的检查点通过 origin 传输，mise 会将传入的更改应用到其他机器上的受跟踪文件。`mise dot status` 和 `mise dot origin` 将 origin 称为 setup 仓库。

```mermaid
---
config:
  htmlLabels: false
---
flowchart TB
    accTitle: Tracked dotfiles across two machines
    accDescr: Each machine saves and restores a live regular file through local Git history. Saved history is pushed and fetched through a private Git remote.
    subgraph laptop["Laptop"]
        direction TB
        laptopFile["~/.zshrc<br/>Live regular file"]
        laptopHistory["Local Git history<br/>Saved checkpoints"]
        laptopFile -->|Save| laptopHistory
        laptopHistory -->|Apply / restore| laptopFile
    end
    remote["Private Git remote"]
    subgraph desktop["Desktop"]
        direction TB
        desktopHistory["Local Git history<br/>Saved checkpoints"]
        desktopFile["~/.zshrc<br/>Live regular file"]
        desktopHistory -->|Apply / restore| desktopFile
        desktopFile -->|Save| desktopHistory
    end
    laptop <-->|Push / fetch| remote
    remote <-->|Push / fetch| desktop
```

在连接自己的仓库前，可[用两个临时主目录演练冲突](/dotfiles/second-machine.html)。

## 连接前须知 {#before-you-connect}

自动同步要求每台机器都运行[监视器](/dotfiles/history.html#automatic-saves)，并为监视器配置可用的 Git 凭据；参见[仓库身份验证](#repository-authentication)。

请先检查受跟踪文件及其早期检查点。连接后会共享完整历史记录，包括连接之前的中间保存；从当前文件中删除的密钥仍会保留在旧提交中。请使用私有仓库，并在首次保存需要加密的文件之前配置[加密](/dotfiles/encryption.html)。如果不想在共享历史中包含某个文件，就不要跟踪它；之后取消跟踪或排除文件，也不会删除它在历史中的早期版本。

## 连接 origin {#sharing-across-machines}

创建一个空的私有仓库，将 `you/setup` 替换为仓库名称，然后使用 [`mise dot origin set`](/cli/dotfiles/origin/set.html) 进行连接：

```sh
mise dot origin set https://github.com/you/setup.git --sync sync
mise dot status
```

对于 GitHub 仓库，与 [`mise bootstrap --adopt`](/bootstrap/from-repository.html) 一样，`OWNER/REPO` 是 `https://github.com/OWNER/REPO.git` 的简写：

```sh
mise dot origin set you/setup --sync sync
```

如果运行命令的位置也存在 `you/setup` 路径，mise 会拒绝处理，避免猜测。请用 `./you/setup` 表示本地仓库，或用完整 URL 指定 GitHub 仓库。mise 会将本地相对路径保存为绝对路径，方便之后从任意目录同步时找到该仓库。

任何 Git URL 都可使用，包括自托管服务器：

```sh
mise dot origin set git@gitea.example.com:you/setup.git --sync sync
```

The URL must not contain credentials, a query string, or a fragment.
Authenticate with an SSH agent, or with a Git credential helper for HTTPS.

Files that describe one machine, such as a monitor layout, should not be
applied on the others. Track them with a
[`machine` variant](/dotfiles/history.html#machine-variants) so each machine
keeps its own version.

mise 会先打印连接预览，再连接并执行首次同步。在所有模式下，首次同步都会拉取内容。除 `fetch-only` 外，它也会推送保存的检查点，所以即使选择 `manual`，连接时也会共享已保存的内容。之后，使用 `--sync sync` 时，监视程序会推送保存的变更，并定期获取和应用来自其他机器的变更。其他模式见[选择同步模式](#choose-a-sync-mode)。mise 默认使用仓库的默认分支，可通过 `--branch` 指定其他分支。仓库没有分支时，会在首次推送中创建 `main`。

mise 会将连接信息写入 `~/.config/mise/config.local.toml` 的 `[history.origin]` 中，使其仅保留在本机，并将模式写入同一文件中的 [`history.sync`](/configuration/settings.html#history.sync) 设置。通过 `--sync` 或提示选择的模式都会写入此处，即使其他配置文件已设置该模式也一样，因此之后移除其他文件不会影响此连接的同步方式。`mise dot origin` 显示已连接的仓库，`mise dot origin --remove` 会断开连接，本地检查点及已获取的历史都会保留。

To bring another machine into the same setup, follow
[Set up a machine](/bootstrap/setup.html#set-up-another-machine), which adopts
the repository with
[`mise bootstrap --adopt`](/bootstrap/from-repository.html#shared-dotfile-history).

### The origin and your global config {#origin-and-global-config}

The origin holds mise's history of your tracked files. `origin set` never pulls
or pushes a Git checkout on this machine, such as a `~/.config/mise` that you
adopted with
[`mise bootstrap --adopt`](/bootstrap/from-repository.html#global-mise-configuration);
keep that checkout in sync with Git yourself.

Give the origin a repository of its own. Connecting your global config
repository can put mise's history on its default branch, and from then on
`mise bootstrap --adopt` restores it as a setup repository instead of cloning
it into `~/.config/mise`. To keep the history in that repository anyway, put it
on a branch of its own as in [Keep your local checkpoints](#keep-local-checkpoints),
and adopt it on other machines with `mise bootstrap --adopt '<url>?ref=<branch>'`.
若要通过 origin 共享全局配置，请跟踪整个目录：运行 `mise dot track ~/.config/mise`。以 `.local.toml` 结尾的文件仍保留在各自机器上。

### Repository authentication {#repository-authentication}

Network commands use your Git configuration, including credential helpers,
SSH, and URL rewrites. For a private GitHub repository, install the GitHub CLI
globally through mise and configure its credential helper:

```sh
mise use -g gh
mise exec gh -- gh auth login --hostname github.com --git-protocol https --web
mise exec gh -- gh auth setup-git --hostname github.com
```

该助手会写入 `~/.gitconfig`。全局安装 `gh` 可确保后台监视器也能使用它。如果 Git 在服务环境中已经可以完成身份验证，则无需更改配置。

对于 SSH 远端，请优先使用受口令保护、并已加载到服务可访问的 SSH agent 中的密钥。如果无人值守同步需要无口令密钥，请使用仅限此仓库的部署密钥；只有需要由本机推送时才授予写入权限，并将私钥文件权限限制为仅当前用户可访问（例如 Unix 上的 `0600`，或 Windows 上的等效 ACL）。不要重复使用权限不受限制的个人密钥。

## 选择同步模式 {#choose-a-sync-mode}

[`history.sync`](/configuration/settings.html#history.sync) 设置用于控制监视器自动执行的操作：

| 模式         | 行为                                                                                                                                                                                                                            |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sync`       | 在 [`history.sync_interval`](/configuration/settings.html#history.sync_interval) 指定的间隔内推送已保存的更改。每隔 [`history.fetch_interval`](/configuration/settings.html#history.fetch_interval) 指定的时间获取并应用传入的更改。|
| `manual`     | 继续在本地保存。只有运行 `mise dot sync` 和 `mise dot pull` 时才交换并应用更改。                                                                                                                                                 |
| `fetch-only` | 获取远端更改，但绝不推送；只有运行 `mise dot pull` 时才应用传入的更改。                                                                                                                                                           |

连接时可用 `--sync manual`、`--sync sync` 或 `--sync fetch-only` 选择模式，之后也可通过 `mise settings history.sync=manual` 修改。不传 `--sync` 时，`origin set` 会询问是否开启自动共享，因为 `sync` 允许 origin 写入本地文件。拒绝时选择 `manual`。使用 `--yes` 时采用当前配置的模式，默认是 `sync`。因此，在脚本中请显式传入 `--sync`。

## 立即同步 {#sync-immediately}

这些命令在所有模式下均可运行；在 `fetch-only` 模式下，`sync` 只会获取更改：

```sh
mise dot sync
mise dot pull
```

[`mise dot sync`](/cli/dotfiles/sync.html) 会获取远端更改，并在 `fetch-only` 模式之外推送已保存的提交。它不会更改你的文件。[`mise dot pull`](/cli/dotfiles/pull.html) 会将已获取的更改写入受跟踪文件。在 `sync` 模式下，如果不想等到下次定时运行，可以手动执行这些命令。哪些情况下还需要运行 `mise dot apply`，参见[拉取与应用](#pull-and-apply)。

`mise dot sync --fetch-only` 在任何模式下都只获取内容，不推送。`mise dot pull --dry-run` 仅显示预计写入的内容。如果脚本需要在 origin 无法访问时继续执行，可让 `mise dot sync --best-effort` 发出警告后继续。

Each push includes all accumulated commits, including intermediate saves made
in manual mode. Files waiting for a manual save or a delayed watcher save
contribute their last saved contents.

`pull` 会将整批传入文件一次性应用，包括配置及其使用的源文件；不能只拉取其中一部分。它不会安装工具或服务，也不会渲染模板。相关声明或源文件更改后，请运行 `mise bootstrap` 部署；如果只有 `[dotfiles]` 更改，则运行 `mise dot apply`。还原共享受跟踪文件的内容无需单独运行 `apply`。

与 `rollback`、`undo` 和 `mise dot apply` 一样，pull 会先保存检查点，记录写入的每个文件，然后运行对应的[重新加载命令](/dotfiles/history.html#reload-an-application-after-restoring-files)。可以通过 `mise dot undo` 撤销。文件会逐个写入；如果 pull 中断，请使用 [`mise dot recover`](/dotfiles/reference.html#recovery-details) 继续处理。

如果发生冲突或存在未保存的编辑，mise 会暂停推送以及对所有受跟踪文件应用传入更改，但本地保存和获取仍会继续。网络或身份验证失败时，自动同步会重试，间隔从 1 分钟逐渐增长到 1 小时。`mise dot status` 和 `mise doctor` 会显示最近一次错误。

## 拉取与应用 {#pull-and-apply}

`sync`、`pull` 和 `apply` 分别负责一项工作，操作对象也各不相同：

| 命令             | 读取                                 | 写入                                                                      |
| ---------------- | ---------------------------------- | ------------------------------------------------------------------------ |
| `mise dot sync`  | 远端和已保存的历史记录               | 仅写入已保存的历史记录，不会写入文件。                                    |
| `mise dot pull`  | `sync` 获取的历史记录                | 受跟踪文件，包括 `copy` 或 `template` 的源文件。                          |
| `mise dot apply` | `[dotfiles]` 和磁盘上的文件          | `[dotfiles]` 目标，包括编辑、权限更改和移除。                             |

各条目模式的行为如下：

| 条目模式           | `mise dot pull`                                 | `mise dot apply`                            |
| ------------------ | ----------------------------------------------- | ------------------------------------------- |
| `track`            | 将获取的版本写入受跟踪路径。                       | 不会更改文件内容。                           |
| `copy`、`template` | 不会复制或渲染。                                 | 将源文件复制或渲染到目标路径。               |

原位跟踪的路径是应用程序实际读取的文件，例如 `~/.bashrc`。模板或复制源文件与应用程序读取的文件路径不同，即使它也位于 `~/` 下。跟踪该源文件即可在机器间共享，然后通过 `apply` 将其部署到目标路径：

```toml
[dotfiles]
"~/.bashrc" = { mode = "track" }
"~/.dotfiles" = { mode = "track" }
"~/.gitconfig" = { mode = "template", source = "~/.dotfiles/gitconfig.tera" }
```

在另一台机器上保存对 `~/.dotfiles/gitconfig.tera` 的更改后：

```sh
mise dot sync    # 获取更改
mise dot pull    # 更新 ~/.bashrc 和 ~/.dotfiles/gitconfig.tera
mise dot apply   # 将模板渲染到 ~/.gitconfig
```

这里没有跟踪 `~/.gitconfig`，因此其自身的历史记录需要单独决定；参见[历史记录的内容](/dotfiles/history.html#explicit-tracking-and-exclusions)。如果只在本机编辑模板，只需运行 `mise dot apply`。在 `sync` 模式下，监视器会自动获取并拉取，但不会复制或渲染；因此传入的源文件更改后，请运行 `mise dot apply`。

## 解决冲突 {#resolve-a-conflict}

比较本机保存的版本与从仓库获取的版本：

```sh
mise dot status
mise dot conflicts ~/.zshrc
```

[`mise dot conflicts`](/cli/dotfiles/conflicts.html) 会输出统一差异，不会更改任何一方。传入 `--difftool` 可使用 Git 配置的差异工具打开对比；如果没有配置差异工具，则使用合并工具。传入 `--difftool --tool <name>` 可指定工具。

选择使用文件的远端版本，或保留本地版本：

```sh
mise dot pull --take-remote ~/.zshrc
mise dot pull --keep-local ~/.zshrc
```

`--keep-local` 会发布本机保存的版本，因此如果文件在这里从未被记录，请先保存。共享暂停期间，这也适用于传入的设置已跟踪、但本机尚未应用的文件。即使在拉取完成前本地配置尚无相关声明，`mise dot save` 也会记录当前实际副本。此次保存会保留本机当前的跟踪更改，不会应用传入的跟踪设置。如果机器尚无检查点，直接使用 `--keep-local` 就能保留当前文件，提前保存反而会创建独立的历史。

要在一条命令中以相同方式解决所有冲突，请使用全局选项形式。随后可以通过 `--keep-local` 和 `--take-remote` 指定例外：

```sh
mise dot pull --take-remote-all
mise dot pull --take-remote-all --keep-local ~/.zshrc
mise dot pull --keep-local-all
```

`--keep-local-all` 要求所有保留的文件都已保存；如果存在未保存的编辑，请先运行 `mise dot save`。

要通过脚本列出冲突，请将计划打印为 JSON。每条因冲突而等待处理的路径都有一个 `conflict` 类型，例如 `same-hunk`：

```sh
mise dot pull --dry-run --json | jq -r '.paths[] | select(.conflict) | .path'
```

要合并双方更改，请根据冲突差异编辑当前文件，显式保存合并后的文件（即使文件使用 `--no-autosave` 跟踪也适用），然后保留已保存的本地版本：

```sh
mise dot conflicts --difftool ~/.zshrc
mise dot save ~/.zshrc
mise dot pull --keep-local ~/.zshrc
```

传给 `--take-remote` 或 `--keep-local` 的路径指定要处理的冲突；写入范围由完整的传入变更决定。只要还有其他冲突未解决，mise 就只记录决定。处理最后一个冲突的命令会应用所有传入变更，包括先前处理的冲突及从未冲突的文件。若要预览写入内容而不记录决定，请添加 `--dry-run`：

```sh
mise dot pull --dry-run --take-remote ~/.zshrc
```

mise 在继续之前会再次检查计划，较新的本地或远程更改可能使之前的决定失效，届时需要重新选择。

传入配置无效、本地路径不安全，或你检出目录中存在涉及受跟踪路径的已暂存 Git 变更（请先提交或取消暂存），都会阻止整批应用。`mise dot status` 和 `mise doctor` 会列出相关路径及上次成功应用的信息。有些冲突无法通过 `pull` 解决，例如跟踪或加密设置有变化、平台变体未启用，或者历史有多个 Git 合并基线。此时 `status` 会打印可在另一份克隆中运行的 Git 命令。

### 保留只追加文件的双方内容 {#union-merge}

同步已经能合并对同一文件不同行的更改。如果两台机器各自在同一文件末尾添加一行，就会因改动位置相同而发生冲突。对于总应保留两行的文件，例如索引、列表或日志，请在跟踪条目上设置 `merge = "union"`：

```toml
[dotfiles]
"~/.config/app/notes" = { mode = "track", merge = "union" }
```

当双方修改了相同的行时，同步会先保留本机的行，再接上对方的行，不会暂停。设置在目录上时，会应用于其中的每个文件。

仅在这种合并结果有效时使用。如果同一行被编辑，两个版本都会保留。如果一方编辑而另一方删除，该行也会保留。对于 JSON 或 TOML 等结构化文件，结果可能无效或出现重复键。

以下情况仍会暂停同步：二进制文件、符号链接、一方删除而另一方修改的文件，以及两台机器各自独立创建、没有共同版本可供合并的文件。`merge = "union"` 不能与 `encrypt` 同用。

此设置会跟随条目同步到你的其他机器。设置前请先升级所有机器上的 mise，因为旧版 mise 无法读取共享的条目。

### 冲突通知 {#conflict-notifications}

同步冲突导致共享暂停时，mise 会显示桌面通知，并提示查看 `mise dot status`。一次暂停只会发送一次通知；同一暂停期间的重试不会重复通知，恢复后再次暂停则可能重新通知。通知仅涵盖同步冲突。监视器无法保存等其他问题只会显示在 `mise doctor` 和 `mise dot status` 中。

| 平台                                 | 要求                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Linux                                | 已安装 `notify-send`                                                                                                      |
| macOS，官方发行版构建               | 首次询问时允许通知。mise 只有在发送首次通知后才会显示在“系统设置 > 通知”中。                                              |
| macOS，其他构建（例如 Homebrew）     | 不支持；连接 origin 时 mise 会发出警告                                                                                    |
| Windows，无头系统                   | 不支持；请使用 `mise dot status` 或 `mise doctor`                                                                         |

运行 [`mise dot notify`](/cli/dotfiles/notify.html) 可立即发送测试通知并响应 macOS 提示；如果无法显示通知，该命令也会报告原因。`mise doctor` 会报告通知能否正常发送。通知程序缺失或运行失败都不会中断历史记录或同步。要关闭通知：

```sh
mise settings history.notify=false
```

## 按机器标识提交 {#identify-commits-by-machine}

历史记录提交默认使用 `mise <mise@localhost>` 作为作者和提交者。要在共享历史中识别创建每个新提交的机器，请将以下内容添加到系统或全局配置：

```toml
[history]
git_name = "{hostname}"
git_email = "mise@{hostname}"
```

mise 创建提交时会用机器的主机名替换 `{hostname}`，因此在 `work-mbp.local` 上保存时会使用 `work-mbp.local <mise@work-mbp.local>`。GitHub 等平台的提交列表会显示名称，因此通过 `git_name` 即可识别机器。监视程序创建的提交和 mise 创建的合并提交也遵循这一规则。两个值也可使用固定文本，例如自己的姓名和邮箱。设置只用于新提交，已有提交保留原来的身份。

## 从使用符号链接的 dotfiles 仓库迁移 {#move-from-a-symlinked-repository}

A Git repository of dotfiles that `mise` links into place (`mode = "symlink"`)
and the history `mise dot track` keeps are two separate Git repositories. Your
checkout, such as `~/dev/dotfiles`, holds the files themselves. The history is a
bare repository mise owns, which `mise dot status` lists as Local history under
Repository. Pointing `mise dot origin set` at the checkout's remote therefore
connects two unrelated histories, which mise refuses to combine.

要将文件从符号链接改为跟踪状态：

1. 将符号链接替换为其指向文件的普通副本。跟踪符号链接只会保存链接本身，而不会保存文件内容。
2. 将声明该文件的条目替换为跟踪条目。跟踪条目不接受 `source`、`content` 或 `manifest`，因此也请一并移除这些配置：

   ```toml
   [dotfiles]
   "~/.bashrc" = { mode = "track" }
   ```

   也可以运行 `mise dot track ~/.bashrc`，这会保留现有条目，并将跟踪条目添加到 `~/.config/mise/conf.d/dotfiles-tracking.toml`。若采用此方式，请从你手动编辑的配置文件中移除重复条目。

3. 运行 `mise dot paths` 检查每个条目来自哪个配置文件，然后运行 `mise dot save`。

如果要继续使用同一个远程仓库，而非另建空的私有仓库，请将本地历史发布到独立分支，保持默认分支不变。参见[保留本地检查点](#keep-local-checkpoints)。将已有提交的仓库连接为远程源的其他方法见[解决历史不相关的问题](#resolve-unrelated-histories)。

## Resolve unrelated histories {#resolve-unrelated-histories}

如果本地检查点与 origin 分支没有共同的 Git 历史，`mise dot origin set` 和 `mise dot sync` 会拒绝合并。即使文件内容完全相同，也不会替换任一方的历史记录。重试前，请先选择要保留哪一方的历史。

如果本地历史从未包含受跟踪文件，就没有需要保留的内容。此时 `origin set` 会丢弃本地历史并采用 origin 的历史。

### 保留本地检查点 {#keep-local-checkpoints}

连接一个空仓库：

```sh
mise dot origin set <empty-repository-url>
```

如果要改用现有仓库，请在 `mise dot status` 的 Repository（`Local history`）下找到本地历史路径，将本地历史推送到该仓库的新分支，然后连接该分支：

```sh
git --git-dir <local-history> push <url> refs/heads/main:refs/heads/mise-history
mise dot origin set <url> --branch mise-history
```

分支必须已存在；只有仓库尚无分支时，`origin set` 才会创建分支。

### 接管 origin 的历史 {#adopt-the-origins-history}

如果 origin 包含 mise 历史记录（即 setup 仓库，例如已由 `mise dot origin set` 推送的仓库），你可以丢弃本地检查点并替换为远端历史：

```sh
mise bootstrap --adopt <url> --replace-history --yes
```

请先备份希望保留的本地历史。该命令会锁定历史和同步，因此运行中的监视器无法在替换期间保存检查点。对于与传入设置不同的现有文件，setup 仍会等待你作出决定后才能完成；添加 `--take-remote-all` 可统一采用仓库版本。被替换的版本会先行保存，因此可通过 `mise dot undo` 还原。若操作失败，本地分支和同步状态会恢复到之前的状态。`--replace-history` 只适用于此次接管；没有任何设置可以让监视器丢弃分叉历史。它不能用于不包含 mise 历史的普通 Git 仓库。若要通过替换历史移除密钥，请参见[从历史中移除明文](/dotfiles/encryption.html#remove-plaintext-from-history)。

## 共享历史的存储方式 {#how-shared-history-is-stored}

Git 会将受跟踪路径存储为相对于 `home/` 或 `config/` 的路径，因此每台机器都会将它们还原到自己的主目录或 mise 配置目录下。[变体](/dotfiles/history.html#variants)会添加后缀，例如 `home@macos/`。受跟踪的模板源文件和受管理文件也会使用相同的路径映射。README 等仓库中的其他文件会留在 Git 中，不会被还原为实际配置文件。

同步会使用 Git 历史关系、快进和合并提交。推送会保留已保存的提交及其 Git 作者身份。推送被拒绝时会再次获取并协调历史。mise 从不强制推送；发生历史分叉或无关时会留给你处理。写入传入更改前，它会检查整批内容，包括配置、必需的源文件、已提交文件和未保存的本地编辑。

在新机器上接管仓库时，mise 会还原共享配置和受跟踪文件，然后运行 bootstrap；之后拉取时只还原文件，不会再次运行 setup。参见[从仓库进行 Bootstrap](/bootstrap/from-repository.html#shared-dotfile-history)。

### Git 对象格式（SHA-1 和 SHA-256） {#git-object-format}

Git 无法同步[对象格式](https://git-scm.com/docs/hash-function-transition)不同的仓库（SHA-1 和 SHA-256）。新建本地历史时，使用 Git 为新仓库指定的格式（由 `init.defaultObjectFormat` 配置）。连接格式不同的远程源时：

- mise 会转换本地历史以匹配远程格式，保留所有检查点及其编号，并在 `$MISE_STATE_DIR/history/` 中留下一份名为 `repo-<format>-<time>.git` 的备份（可自行删除）。转换会等待正在运行的历史操作（如 `mise dot capture`）完成。
- 转换后，尚未应用的冲突处理决定需要重新确认。如果历史切回原格式（例如新远程源被拒绝时），之前的决定会恢复。
- 检测空远程源的格式需要 Git 2.41 或更高版本。如果使用旧版 Git，向格式不同的空远程源发布会失败，监视器会停止同步，直到连接其他远程源或重启监视器。

### 混用不同 mise 版本 {#mixed-mise-versions}

所有共享历史的机器应运行相同的 mise 发行版，并一起升级。如果一台机器无法识别共享配置中的内容，例如新版新增的跟踪键，就会拒绝传入配置，跳过整批应用。
