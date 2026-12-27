---
description: "让主机与配置仓库保持一致：root 服务定时获取仓库，仅应用由获准使用的 SSH 密钥签名的提交。"
socialDescription: "从配置仓库拉取签名提交，让主机与仓库保持一致。"
---

# 拉取模式 {#pull-mode}

拉取模式让主机自行更新。一个 root 服务定时获取配置仓库，并从每个新提交运行 `mise bootstrap`。无需在主机上打开终端或建立 SSH 会话。它适合管理自托管 CI 运行器等主机集群；使用 [`mise bootstrap remote`](/bootstrap/remote.html) 时，每次应用都需要有人在终端中为 sudo 提供授权。

该服务以 root 身份运行仓库中的配置，因此只应用由设置拉取模式时允许的 SSH 密钥签名的提交。

## 设置主机 {#set-up-a-host}

你需要：

- macOS 或使用 systemd 的 Linux，以及支持验证 SSH 签名的 Git 2.34 及更高版本和 OpenSSH 8.8 及更高版本（`ssh-keygen`）
- 一个包含 `mise.toml` 的仓库，目录结构与[初始化项目](/bootstrap/from-repository.html#a-bootstrap-project)相同
- 一个允许的签名者文件，其中至少有一个为主机需要应用的提交签名的 SSH 公钥

允许的签名者文件每行包含一个密钥，格式与 Git 的 `gpg.ssh.allowedSignersFile` 相同：

```text
ops@example.com namespaces="git" ssh-ed25519 AAAAC3Nza... ops
```

在主机上以 root 身份执行：

```sh
sudo mise bootstrap pull install \
  --repo https://github.com/example/fleet.git \
  --ref main \
  --allowed-signers ./allowed_signers \
  --env mac-ci \
  --user admin \
  --interval 30m
```

`install` 会执行以下操作：

1. 把允许的签名者文件复制到拉取目录，以该文件的 SHA-256 摘要命名。
2. 在该目录下的 `pull.toml` 中写入 URL、引用、环境、初始化用户、运行间隔和摘要。若本地 `--repo` 为相对路径，将存为绝对路径。
3. 安装服务并启动第一次运行：
   - 在 macOS 上安装 LaunchDaemon `/Library/LaunchDaemons/dev.mise.bootstrap-pull.plist`
   - 在 Linux 上将 `mise-bootstrap-pull.service` 和 `mise-bootstrap-pull.timer` 安装到 `/etc/systemd/system`

macOS 上的拉取目录为 `/var/db/mise/bootstrap-pull`，Linux 上为 `/var/lib/mise/bootstrap-pull`。可用 `--dir` 或 `MISE_BOOTSTRAP_PULL_DIR` 指定其他目录。加上 `--dry-run` 会打印文件内容而不写入。

`--ref` 接受分支（默认为 `main`）或完整引用，例如 `refs/tags/live`。`--env` 指定初始化时加载的[配置环境](/configuration/environments.html)。省略时由主机自己的 miserc 决定。`--user` 指定初始化为哪个账户应用设置，见[为指定账户应用配置](#user)。

服务使用首次执行 `install` 的 mise 可执行文件。传入 `--mise-bin` 可另行指定。该文件及其所有上级目录必须由 root 拥有且只有 root 可以写入；在 macOS 上，访问控制列表也不能授予其他用户修改权限。否则，其他用户可能替换 root 运行的程序。因此 `~/.local/bin/mise` 不符合要求，请先复制一份：

```sh
sudo install -d -o root -m 755 /usr/local/libexec
sudo install -o root -m 755 ~/.local/bin/mise /usr/local/libexec/mise
sudo /usr/local/libexec/mise bootstrap pull install --repo ... --allowed-signers ...
```

本地 `--repo` 路径也必须像 mise 可执行文件一样完全由 root 控制：Git 从本地仓库获取内容时会读取源仓库自己的配置，这发生在验证签名之前。若其他用户拥有或可写入本地仓库、其 Git 目录或 `config`，运行操作会拒绝获取内容。

获取私有仓库时会使用 root 的 Git 凭据，例如在使用 SSH URL 时从 `/var/root/.ssh`（macOS）或 `/root/.ssh`（Linux）读取部署密钥。Git 不会询问凭据；如果没有所需凭据，获取会失败，`status` 会显示错误。

## 为指定账户应用配置 {#user}

为 [`mise bootstrap remote`](/bootstrap/remote.html) 或在终端中运行 `mise bootstrap` 而编写的配置，通常预期由某个用户账户运行：Homebrew 安装在该账户拥有的前缀目录，偏好设置写入其主目录，钩子调用 `sudo` 并读取 `SUDO_USER`。拉取模式以 root 身份运行，因此需要指定哪个账户承担这个角色：

```sh
sudo mise bootstrap pull install --repo ... --allowed-signers ... --user admin
```

初始化本身仍以 root 身份运行，系统文件、LaunchDaemon、服务和钩子等需要 root 的部分也以 root 身份运行。使用 `--user` 时：

- 初始化会把该账户视为 `SUDO_USER`、`SUDO_UID` 和 `SUDO_GID`，就像该账户执行了 `sudo mise bootstrap` 一样，并将其设为 `MISE_BOOTSTRAP_USER`。无论以 root 运行还是为该账户运行，钩子、任务和模板都可以读取它们，例如 <code v-pre>{{ env.MISE_BOOTSTRAP_USER }}</code>。
- 钩子或任务中的 `sudo` 会优先找到 `PATH` 上位于拉取目录 `bin/` 中的包装程序。root 运行真正的 `sudo` 会把 `SUDO_USER` 设为 `root`，因此包装程序会保留环境，并以 root 身份直接执行 `sudo command` 所指定的命令，包括带 `-E`、`-H` 或 `-n` 的情况。其他选项（如 `sudo -u`）会交给真正的 `sudo`，root 无需密码即可运行。
- 以下部分会以该账户身份运行，使用其用户和组 ID，以及从账户条目取得的环境：
  - Homebrew formula 和 cask（`brew:` 和 `brew-cask:` 软件包）
  - 各用户的 [macOS 偏好设置](/bootstrap/macos-defaults.html)和登录项
  - [LaunchAgents](/bootstrap/launchd.html)
  - [dotfiles](/dotfiles.html)、[Shell 激活](/bootstrap/shell.html)和[仓库](/bootstrap/repos.html)
  - [工具](/dev-tools/index.html)，安装到该账户的 mise 目录
- [主机检查](/bootstrap/macos-host.html)以 root 身份运行，但将该账户视为运行初始化的用户：`auto_login = true` 要求自动登录该账户，`screen_lock` 则在该账户的登录会话中（`launchctl asuser`）读取其锁屏设置。

### 各用户专属部分的运行方式 {#how-per-user-parts-run}

对于每个用户专属部分，root 会以该账户的身份启动一个 `mise` 进程，通过标准输入将检出目录的副本（不含 `.git`）发送给它。该进程将副本解压到自身[状态目录](/directories.html)中的 `bootstrap-user/config`，通常为 `~/.local/state/mise/bootstrap-user/config`，只有该账户可以读取。随后从该目录应用这一部分，不执行钩子。

一次运行中针对某个用户执行的第一个部分会替换该目录。后续每个部分只更新 root 的检出副本中此后发生的变化，例如钩子造成的改动：写入新文件和编辑过的文件，并移除已删除且该账号未改动的文件。如果双方都改了 root 仍持有的文件，就以 root 的版本为准。钩子在 root 的检出副本中创建的文件，无论权限模式如何，都会在下一部分传给该账号，因此只允许 root 读取的内容要放在别处。在该目录中以相对路径克隆的[仓库](/bootstrap/repos.html)，或由点文件就地编辑的 mise 配置，会在本次运行的剩余阶段保持原样，下次运行时再重新克隆或编辑。如果配置只通过设置了 [`requires_tools`](/dotfiles/lifecycle.html#requires-tools) 的点文件向该目录添加工具，这些工具不会安装，因为每次运行都在安装工具后才写入该点文件。从仓库链接的点文件会指向该副本中的文件。试运行使用另一个副本进行预览，因此保留现有链接，但会显示所有链接的点文件均已更改。

该账户绝不会读取 root 的检出目录，root 也绝不会写入该账户拥有的目录，因此 root 不会在可能被该账户重定向的 Homebrew 前缀目录或主目录中操作。不会加载该账户自己的全局配置（仅应用经验证的检出内容），这些部分也无法使用只有 root 才能读取的密钥输入。

整机偏好设置、Spotlight、电源设置、登录 Shell 及其余所有部分均以 root 身份运行。如同使用 `sudo mise bootstrap` 一样，Linux 上的 systemd 用户单元会被跳过。软件包和设置插件也会以 root 身份运行，因此若插件的 `requires` 指定了 `[tools]` 中的工具，它不会找到以该账户身份安装的副本。

运行 `install` 时，该账户必须已存在，且不能是 root。账户必须能够执行 mise 可执行文件，例如 root 所有的 `/usr/local/bin/mise` 或 `/usr/local/libexec/mise`。更改 `--user` 会重新应用当前提交，`--no-user` 会移除此设置。

## 让 mise 保持最新 {#self-update}

服务会运行固定的 mise 可执行文件，只有主动请求才会更改。向 `install` 传入 `--self-update` 可在每次应用时更新它，传入 `--no-self-update` 可停用更新：

```sh
sudo mise bootstrap pull install --self-update
```

每次应用提交的运行都会执行 `mise bootstrap --self-update`。它会验证发行版的签名，选择符合条件的最新 mise 发行版（发布时间至少已达到 `self_update.minimum_release_age`），将其覆盖安装到固定的可执行文件，再用新版本应用提交。

即使没有新提交可应用，运行时仍会检查新版本，默认每天一次。如果安装了新版本，就会用新版 mise 重新应用当前提交，让需要新版 mise 的配置无须等到有人推送提交即可生效。没有新版本时，不会更改任何内容。

检查会重新验证已应用的提交，从该提交出发并使用固定的环境，因此仓库中的设置（例如 `self_update.minimum_release_age`）会像应用时一样生效。可用 `--self-update-interval` 选择检查频率，或传入 `0`，仅在应用时（有新提交或使用 `run --force`）更新 mise。重新安装会保留该间隔，`--no-self-update` 则会将它移除：

```sh
sudo mise bootstrap pull install --repo ... --allowed-signers ... \
  --self-update --self-update-interval 12h
```

`pull.toml` 将非默认间隔记为 `self_update_interval_secs`。早于此选项的 mise 版本无法读取该键，因此如果固定的 mise 太旧，`install` 会拒绝非默认间隔：请先更新。

与应用失败一样，更新失败也会使本次运行失败：主机保留当前 mise 版本和提交，下次运行会重试更新，此后会以同样的递增退避时间重试。如果更新成功，但新版 mise 应用提交失败，则会以同样的方式重试应用直到成功。`run --force` 可立即重试。此功能要求 mise 通过发行版二进制文件安装，从 Homebrew 等软件包管理器安装的版本无法使用。

`--self-update` 只更新服务运行的可执行文件。如果[初始化用户](#user)运行的是自己主目录中的 mise（例如 `~/.local/bin/mise`），该副本会保持原样；可让它使用服务的副本，或通过配置更新它。

## 每次运行执行的操作 {#what-each-run-does}

服务会运行 `mise bootstrap pull run`，你也可以手动运行它。每次运行会：

1. 从固定的 URL 获取固定的引用，放入拉取目录中的检出。
2. 检查检出的 `origin` 是否仍是固定的 URL。
3. 如果引用仍指向上次应用的提交且未到[计划更新 mise](#self-update)的时间，则停止。
4. 使用固定的允许签名者名单验证提交的 SSH 签名。
5. 确认该提交是最近一次应用的提交的后代。
6. 检出该提交并从中运行 `mise bootstrap --yes`。该检出仅在本次运行中受信任，配置搜索到拉取目录为止。
7. 将该提交记录为最近一次成功的提交，并写入 `last-applied.json`。

初始化在没有终端的情况下运行：标准输入关闭，`--yes` 会确认提示，输出写入 `pull.log`。由于以 root 身份运行，软件包、服务、LaunchDaemon 和调用 `sudo` 的钩子等需要 root 的步骤可直接运行，无需密码。仍需等待输入的情况（例如缺少[机密输入](/bootstrap/secrets.html)）会失败，因此请确保主机上可以取得这些值。

如果一次运行超过 4 小时，例如卡在获取仓库或某个初始化步骤，它会停止自身及其启动的命令，并将超时记录为错误。

运行时只会应用新提交。若要重新应用当前提交，例如手动修复主机上的问题后，请运行 `sudo mise bootstrap pull run --force`。提交仍会照常验证。

### 运行失败时 {#when-a-run-fails}

如果无法获取仓库、提交被拒绝或应用失败，本次运行都会以状态码 1 退出并记录错误。主机会保留上一次成功的状态：

- 被拒绝的提交不会被检出。
- 初始化失败后，mise 会重新检出最近一次成功的提交，使磁盘上的文件与上次成功应用的版本一致。初始化停止前已经应用的变更仍然有效。

初始化失败的提交会在下次运行时重试。之后，每次重试前的等待时间都会翻倍，上限为一天。新提交会立即尝试应用，因此推送修复是最快的恢复方式。`run --force` 可以立即重试。

## 查询主机状态 {#status}

```sh
mise bootstrap pull status
```

```text
repository:  https://github.com/example/fleet.git (refs/heads/main)
environment: mac-ci
interval:    30m
service:     /Library/LaunchDaemons/dev.mise.bootstrap-pull.plist
applied:     4c1f… at 2026-11-28T18:02:11Z, signed by ops@example.com
last run:    rejected at 2026-11-28T18:32:09Z (9a7e…)
last apply:  applied 4c1f… at 2026-11-28T18:02:11Z in 3m12s with mise 2026.11.5 (self-updated from 2026.11.4)
changes:     3 changed, 118 unchanged (package 2, file 1)
last error:  rejected at 2026-11-28T18:32:09Z: 9a7e…: the commit is not signed
log:         /var/db/mise/bootstrap-pull/pull.log
```

`last apply` 描述最近一次启动初始化的运行。如果后续运行没有找到新提交或拒绝了提交，则继续显示该记录：

- 初始化是否成功应用、对应提交、完成时间和耗时
- 执行初始化的 mise 版本。使用 [`--self-update`](#self-update) 时，会在初始化前后读取固定可执行文件的版本；如果更新时安装了新版本，`self-updated from` 会显示更新前的版本
- 初始化完成时的 `changes`：计划变更和保持原样的资源数量，取自[初始化写入的记录](/cli/bootstrap/status.html)，之后列出发生变化的资源种类。仅包含钩子和任务等未统计资源的初始化没有 `changes` 行

这些记录不包含初始化输出、机密输入或环境变量值。这些信息保留在 `pull.log` 中。

`status` 无需 root 权限：固定配置、状态以及最近一次应用记录对所有用户可读。由于初始化输出和配置可能含有机密信息，日志和检出仅 root 可访问。运行锁也仅 root 可访问，以免其他用户持有锁而阻止运行。`--json` 会同时打印固定配置、`state.json` 和 `last-applied.json`，其中最近一次应用位于 `state.last_apply`。

拉取目录中包含：

| 文件 | 内容 |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pull.toml` | `install` 固定的设置：`repository`、`ref`、`env`、`interval_secs`、`mise_bin`、`user`、`self_update`、`self_update_interval_secs` 和 `allowed_signers_sha256` |
| `allowed_signers.<sha256>` | `install` 复制的允许签名者文件，以 `pull.toml` 中的摘要命名 |
| `state.json` | 最近一次成功的提交、最近一次运行、最近一次应用及其 mise 版本和资源数量、最近一次错误、退避时间，以及 mise 最近一次检查新版本的时间 |
| `last-applied.json` | 最近一次应用的提交及其仓库、引用、签名者、时间和主机名 |
| `pull.log`、`pull.log.1` | 每次运行的进度和初始化输出，达到 4 MiB 时轮转；仅 root 可访问 |
| `service.log` | 在 macOS 上，launchd 从 `mise bootstrap pull run` 本身捕获到的内容：进度输出，不含初始化的输出 |
| `checkout/` | 用于运行初始化的 Git 检出 |
| `bin/sudo` | [为指定账户应用配置](#user)时使用的 `sudo` 包装程序 |

`last-applied.json` 面向汇报主机集群状态的工具：

```json
{
  "format": 1,
  "source": "pull",
  "repository": "https://github.com/example/fleet.git",
  "ref": "refs/heads/main",
  "commit": "4c1f…",
  "signer": "ops@example.com",
  "env": ["mac-ci"],
  "user": "admin",
  "applied_at": "2026-11-28T18:02:11Z",
  "mise_version": "2026.11.0",
  "hostname": "ci-mac-01"
}
```

## 变更或移除配置 {#change-or-remove-the-setup}

`install` 会等待正在进行的运行完成。重新执行 `install` 可以更改仓库、引用、签名者、环境、初始化用户、运行间隔、mise 可执行文件或自更新设置。它只修改传入的参数，并保留其余固定设置，包括固定的签名者副本，因此已设置的主机只需传入变更项：

```sh
sudo mise bootstrap pull install --self-update
```

```text
mise bootstrap pull: changed self_update: false -> true
mise bootstrap pull: changed self_update_interval: (none) -> 24h
```

`install` 会打印每个更改的值，或提示固定设置未变化。添加 `--dry-run` 可先预览。保留的签名者文件必须仍与 `pull.toml` 中的摘要匹配；如果不匹配，请再次传入 `--allowed-signers`。要清除某个值，请传入对应的否定选项：

| 选项 | 作用 |
| ------------------ | ---------------------------------------------------------- |
| `--no-env` | 移除环境设置，改由主机自己的 miserc 选定 |
| `--no-user` | 移除初始化用户，之后只为 root 应用配置 |
| `--no-self-update` | 停止更新 mise 可执行文件 |

新的固定设置和签名者会同时生效，因为固定设置以摘要指向签名者文件。不同的 `--repo` 或 `--ref` 还会丢弃检出、运行状态和 `last-applied.json`。新引用从其当前指向的提交开始，该提交无需是旧引用的后代。不同的 `--env` 或 `--user` 值会使下次运行使用新设置重新应用当前提交。

```sh
sudo mise bootstrap pull uninstall
sudo mise bootstrap pull uninstall --purge
```

`uninstall` 首先停止服务，这会中止服务发起的运行。然后它会等待手动发起的运行完成，再移除服务。如果无法停止服务，或某次运行在 5 分钟后仍持有锁，就不会移除任何内容，以便再次尝试。`--purge` 还会删除拉取目录，但会拒绝不含 `pull.toml` 的目录。无论如何，bootstrap 安装的内容都会保留在主机上。

## 为提交签名 {#signing}

使用 SSH 密钥签名，方式和获取 GitHub 已验证徽标时相同：

```sh
git config gpg.format ssh
git config user.signingkey ~/.ssh/id_ed25519.pub
git commit -S -m "runners: add mbx cache"
```

设置 `commit.gpgsign = true` 可为每个提交签名。通过 GitHub 网站创建的合并提交由 GitHub 的 GPG 密钥签名，拉取模式不会接受，因此请在本地合并，并推送由获准使用的 SSH 密钥签名的合并提交。

每次只需为实际应用的提交签名。签名涵盖提交的整个树，因此它的祖先提交可以不签名。为合并提交签名，即为它合入的一切内容背书。

## 威胁模型 {#threat-model}

拉取模式保护主机免受未经你签名的变更影响。以下人员或情况无法使主机执行代码：

- 可以推送至仓库或控制其托管服务，但没有获准使用的签名密钥的人
- 可以拦截或重定向获取请求的人
- 可以更改仓库文件（包括 `mise.toml`）的人
- 主机上没有 root 权限的用户

### 安全控制 {#security-controls}

#### 固定信任来源 {#pinned-trust}

URL、引用和允许的签名者只能来自拉取目录中的 `pull.toml` 及其指定的签名者文件，这些文件仅 root 可写。仓库中的任何内容都无法更改它们。提交不能添加签名者，拉取模式也不会跟随更改后的 URL。每次获取都会直接指定固定的 URL，如果检出目录的 `origin` 已更改，就会拒绝使用该目录。

#### 仅接受已签名的提交 {#signed-commits-only}

未签名的提交、签名密钥不在允许列表中的提交及签名验证失败的提交都会被拒绝。Git 必须验证签名，并报告该密钥对相应签名主体完全可信。对于 GPG 和 X.509 签名以及带多个签名头的提交，即使 root 的密钥环信任它们，也会在 Git 检查之前拒绝。

#### 禁止回退 {#no-rollback}

提交必须是上一次成功应用的提交的后代。如果引用被移回较旧的已签名提交，拉取模式会拒绝它，因为旧提交可能存在已知缺陷。重写过的历史也会被拒绝。要回退更改，请创建并签署一个撤销该更改的新提交。

#### 归 root 所有的输入 {#root-owned-inputs}

以 root 身份执行 `run` 时，如果拉取目录、固定配置文件、签名者文件或它们的任何上级目录归其他用户所有或允许其他用户写入，都会被拒绝。路径中的符号链接（如 macOS 上的 `/var`）仅在归 root 所有时才会被跟随，其目标路径经过的每个目录也会接受同样的检查。固定配置文件和签名者文件本身不能是链接。`install` 时会对 mise 可执行文件执行相同的检查，每次运行时也会检查本地仓库及其 Git 配置。

在 macOS 上，如果访问控制列表中的条目允许 root 以外的用户修改上述路径或沿途的任一目录和链接，也会拒绝使用。例如通过 `chmod +a "staff allow add_file,delete_child"` 添加的条目可能会授予权限位未允许的权限。请使用 `chmod -N` 将其移除。

#### 归 root 所有的工具 {#root-owned-tools}

以 root 身份运行时，`git`、`ssh-keygen` 和 Git 启动的 `ssh` 只能来自 `PATH` 中仅 root 可修改的目录。归普通用户所有的 `/opt/homebrew/bin` 会被跳过，避免有人放入一个在验证签名前就会运行的 `git`。初始化过程本身仍会获得完整的 `PATH`，因为它需要运行 Homebrew 等包管理器。

#### 隔离各用户的执行过程 {#isolated-per-user-execution}

使用 `--user` 时，root 会以指定账户的身份启动 mise 来执行该账户的专属部分，随后只等待它完成。该账户会收到检出目录的副本，但没有途径向 root 请求任何操作，因此只能更改其原本就有权更改的内容。root 仍会拒绝写入其他账户拥有的 Homebrew 前缀目录。

#### 失败时停止操作 {#fails-closed}

获取或验证失败时不会对主机做任何更改。获取期间禁用 Git 钩子、子模块和 HTTP 重定向。只接受 HTTPS、SSH 和本地仓库，不接受 Git 远程辅助程序。

### 拉取模式无法防范的风险 {#what-pull-mode-does-not-protect-against}

| 风险 | 缓解措施 |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 签名密钥被盗 | 持有获准密钥的人可以在所有信任它的主机上以 root 身份运行代码。请勿将签名密钥存放在共享机器上，优先使用硬件支持的密钥（`sk-ssh-ed25519`），在所有主机上移除丢失的密钥，并用 `valid-before` 设置有效期。 |
| 已签名提交执行的操作 | 签名只能表明谁批准了提交，无法保证提交安全。请审查要签名的内容。 |
| 更新被扣留 | 控制仓库托管服务的人可以停止提供新提交，导致主机停留在上一次成功应用的提交。请查看 `status` 或 `last-applied.json` 中的 `applied_at`，找出落后的主机。 |
| 主机上的 root 权限 | root 可以更改拉取模式依赖的一切。 |
| 初始化用户拥有的程序 | 钩子和任务以 root 身份运行，使用完整的 `PATH`。在使用 Homebrew 的主机上，路径中包含[初始化用户](#user)（或前缀目录所有者）可修改的 `/opt/homebrew/bin`。若必须避免运行该副本，请使用绝对路径指定程序。 |

## 与其他初始化方式比较 {#compared-with-other-ways-to-bootstrap}

| 命令 | 谁发起 | 运行身份 | 是否验证提交 |
| ---------------------------------------------------------- | -------------------------- | -------------------------------- | ---------------- |
| [`mise bootstrap --from`](/bootstrap/from-repository.html) | 你，在目标主机上 | 你的账户，使用 sudo | 否 |
| [`mise bootstrap remote`](/bootstrap/remote.html) | 你，在另一台机器上 | SSH 用户 | 否 |
| `mise bootstrap pull` | root 服务，定时运行 | root，部分步骤以 `--user` 指定的账户运行 | 是 |
