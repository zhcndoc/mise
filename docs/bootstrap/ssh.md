---
description: "通过 mise bootstrap 声明哪些公钥可用于登录各用户账户，并在 ~/.ssh/config 中维护 SSH 客户端的 Host 条目。"
socialDescription: "声明授权公钥和 SSH 客户端的 Host 条目。"
---

# SSH 密钥与代理

通过 `[bootstrap.ssh]` 可以声明机器的 SSH 信任配置，无需通过 SSH 手动编辑：

- [`[bootstrap.ssh.authorized_keys.<user>]`](#authorized-keys) 设置可登录该用户账户的公钥。
- [`[bootstrap.ssh.config]`](#client-host-entries) 在你的 `~/.ssh/config` 的标记区域中维护 `Host` 条目，例如指定持有密钥的代理套接字。

mise 管理公钥，并让 ssh 使用对应代理。它不承担密钥代理的职责，也不会创建、读取或复制私钥。请使用 [Secretive](https://github.com/maxgoedjen/secretive)（Mac 的 Secure Enclave）、[ssh-tpm-agent](https://github.com/Foxboron/ssh-tpm-agent)（Linux TPM）等代理，或使用安全密钥，将私钥保存在硬件中，仅向 mise 提供对应的 `.pub` 行。

这些配置段支持 Linux 和 macOS。

## 示例：只接受硬件密钥的 CI 主机 {#example-ci-hosts-that-accept-only-hardware-keys}

一组 Mac mini CI 运行器只接受两把用于维护者账户的密钥：维护者 Mac 的 Secure Enclave 中的 Secretive 密钥，以及负责管理集群的 Linux 机器 `bamboo` 上由 TPM 保护的密钥。旧的 `id_ed25519` 等保存在磁盘上的密钥不得使用。策略只有两行，便于审查：

```toml
# mise.mac-ci.toml, applied to each runner
[bootstrap.ssh.authorized_keys.jdx]
mode = "exact"
key_files = [
  "keys/jdx-secretive.pub", # ecdsa-sha2-nistp256, Secure Enclave
  "keys/bamboo-tpm.pub",    # ecdsa-sha2-nistp256, bamboo's TPM
]
```

`.pub` 文件位于配置仓库中，与此文件同目录。应用前请先预览；在精确模式下，试运行会列出所有将被移除的密钥，并显示文件差异。`-E mac-ci` 会加载 `mise.mac-ci.toml`：

```sh
mise -E mac-ci bootstrap ssh apply --dry-run
```

```text
mise WARN  ssh: exact authorized_keys for jdx removes 1 key(s) the config does not declare:
mise WARN  ssh:   - ssh-ed25519 SHA256:pB1u4C0... jdx@old-laptop
--- /Users/jdx/.ssh/authorized_keys
+++ /Users/jdx/.ssh/authorized_keys (desired)
...
mise ssh: the current file is saved to /Users/jdx/.ssh/authorized_keys.mise-backup-20261128T153000 first
would create directory /Users/jdx/.ssh
would write file /Users/jdx/.ssh/authorized_keys.mise-backup-20261128T153000
would write file /Users/jdx/.ssh/authorized_keys
```

在维护者的 Mac 上，每台主机都使用 Secretive 的代理：

```toml
[bootstrap.ssh.config."*"]
identity_agent = "secretive"
```

在 `bamboo` 上，运行器条目使用 TPM 代理，并且只提供 TPM 密钥：

```toml
[bootstrap.ssh.config."mac-ci-*"]
user = "jdx"
identity_agent = "~/.ssh/tpm-agent.sock"
identity_file = "~/.ssh/id_ecdsa_tpm.pub"
identities_only = true
```

`IdentityFile` 指向 `.pub` 文件，以便告诉 ssh 应提供代理中的哪把密钥；私钥始终留在 TPM 中。关于代理本身，参见[运行 ssh-tpm-agent](#run-ssh-tpm-agent)。

## 授权公钥 {#authorized-keys}

`[bootstrap.ssh.authorized_keys]` 下的每个表都以本地用户命名，并将内容写入该用户的 `~/.ssh/authorized_keys`：

```toml
[bootstrap.ssh.authorized_keys.deploy]
keys = [
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIdM/MDuMaebX95SANsoQ+GnX3Ogc4IDx6RAYmLvp933 ci@example",
  'from="10.0.0.0/8",no-pty ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBDF8ui0ORl/Abze/g20BYijE4hFFtXr6pII+T5NyQBsfwp8cemP10sSOp7+a7r4mAMDMRX74VnzU+QD5x+Nv1tU= backup',
]
key_files = ["keys/alice.pub"]
```

| 键                            | 含义                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `keys` | authorized_keys 行：可选的选项、密钥类型、Base64 编码的密钥及可选注释 |
| `key_files` | 包含这些行的文件，例如 `.pub` 文件，路径相对于声明它的配置文件或以 `~/` 开头；跳过空行和 `#` 注释 |
| `mode` | `"ensure"`（默认）添加声明的密钥并保留其余内容；`"exact"` 仅写入声明的密钥 |
| `os` | 操作系统或操作系统/架构选择器，与[系统文件](/bootstrap/files.html#choose-platforms)一致；其他平台会跳过该条目 |

mise 在写入之前检查声明的每一行：非公钥的行、Base64 解码后与声明类型不符的密钥、sshd 无法识别的选项（例如会导致 sshd 忽略整行的 `no-ptty`）或拒绝接受的值（例如缺少端口的 `permitopen="host"`），以及将两个密钥拼在一起的行，都会报错。错误会指出条目及其来源文件。

### 追加模式与精确模式 {#ensure-and-exact}

`mode = "ensure"` 会将文件中缺少的每个已声明密钥单独添加为一行，其余各行保留原样。只要文件中有相同密钥类型和 Base64 内容，即视为密钥已存在，不受注释影响。如果文件使用其他选项授权了某个已声明密钥，mise 会保留该行并发出警告，因为替换它可能改变密钥的权限；如需替换，请使用精确模式。追加模式不会移除密钥。

`mode = "exact"` 会写入头部注释，并按声明顺序写入所有已声明的密钥，移除其他各行。替换内容不同的文件前，mise 会在同一目录中将旧文件另存为 `authorized_keys.mise-backup-<timestamp>`，沿用所有者并将权限设为 `0600`。试运行和应用都会按类型、SHA256 指纹及注释列出每个被移除的密钥，试运行还会打印差异。

### 防止失去访问权限 {#lockout-guard}

精确模式可能移除你当前登录时使用的密钥。mise 通过 SSH 运行（已设置 `SSH_CONNECTION`、`SSH_CLIENT` 或 `SSH_TTY`）或在 sudo 下运行时，若出现以下任一情况，会拒绝应用登录用户的精确模式条目：

- sshd 提供用于当前会话认证的密钥（使用 [`ExposeAuthInfo yes`](https://man.openbsd.org/sshd_config#ExposeAuthInfo)，从 `SSH_USER_AUTH` 读取），其中任意一把将被移除。要求两把密钥的登录（`AuthenticationMethods publickey,publickey`）需要保留两把密钥。或者
- sshd 未提供这些密钥，当前文件至少授权了一把密钥，且这些密钥均不会保留。或者
- sshd 未提供这些密钥，或提供了 mise 无法读取的密钥，且文件包含 mise 无法识别为密钥的行，例如不认识的密钥类型。精确模式会移除该行，但它可能是你用于登录的密钥。

只有当前授权该密钥的各行位于所声明的该密钥的所有行之前，且选项和顺序均一致时，才视为保留了密钥；该密钥的新增行应放在它们之后。sshd 会使用允许客户端登录的第一行，因此更改、重排或插入行可能影响选用的条目。给你当前用于登录的密钥添加 `from=` 或 `restrict` 可能拒绝你下次登录，mise 无法判断是否会发生，因此这种操作也需要 `--force`。

```text
mise ERROR refusing to apply [bootstrap.ssh.authorized_keys] in exact mode, which could lock you out of this SSH session:
  /Users/jdx/.ssh/authorized_keys: no key authorized now stays authorized with the same options
Add a key you log in with to the config, or run `mise bootstrap ssh apply --force` if you have another way in.
```

保护机制拒绝应用时不会写入任何内容。试运行只会发出警告。`mise bootstrap ssh apply --force` 仍会应用该条目；完整的 `mise bootstrap` 没有此选项，因此请先单独执行强制应用。通过 sudo 运行时，你的登录用户取自 `SUDO_USER`。

更改远程机器的密钥时，请保留第二个会话，并在关闭前测试能否建立新的登录。

### mise 写入的文件 {#files-mise-writes}

| 路径 | 所有者 | 权限模式 |
| -------------------------------------------- | -------- | ------ |
| `~<user>/.ssh` | 用户本人 | `0700` |
| `~<user>/.ssh/authorized_keys` | 用户本人 | `0600` |
| `~<user>/.ssh/authorized_keys.mise-backup-*` | 用户本人 | `0600` |

mise 写入的每一行末尾都有换行。在追加模式下，会先为末尾没有换行的文件补上换行，避免追加的密钥与最后一行粘在一起。`mise bootstrap ssh status` 会对已经拼接了两把密钥的行发出警告，因为只有第一把会生效。

对于你自己的用户，mise 以你的身份在 `$HOME` 下读写，不使用 sudo，因此文件仍归你所有。`~/.ssh/config` 也是如此。mise 无法读取或更改你的文件时，会报错并指出文件。如果 `$HOME` 指向其他用户的主目录（例如在 sudo 下），mise 会改用账户数据库中你的主目录，避免 root 将文件写到别人的主目录中。对于其他用户，mise 会写入账户数据库中指定的主目录，并将该用户及其主组设为所有者及所属组。和[系统文件](/bootstrap/files.html#how-mise-applies-changes)一样，此项变更始终以 root 身份进行，如果 mise 未以 root 运行，就会通过 sudo 执行。为比较而读取其他用户的文件也会使用 sudo。该用户必须已存在；创建方式见 [Linux 用户和用户组](/bootstrap/accounts.html)，`mise bootstrap` 会先应用这些账户设置。

## SSH 客户端的 Host 条目 {#client-host-entries}

`[bootstrap.ssh.config]` 将 `Host` 条目写入你的 `~/.ssh/config`。每个键是一个 Host 模式，也可以是多个以空格分隔的模式：

```toml
[bootstrap.ssh.config."build-*.internal"]
user = "ci"
port = 2222

[bootstrap.ssh.config.bastion]
hostname = "203.0.113.10"
identity_agent = "1password"
```

| 键 | ssh_config 选项 | 值 |
| ----------------- | ----------------- | ------------------------------------------------------------------------------ |
| `hostname` | `HostName` | 实际主机名或地址 |
| `user` | `User` | 用于登录的用户 |
| `port` | `Port` | 端口 |
| `identity_agent` | `IdentityAgent` | 代理套接字路径、`"none"`、`"SSH_AUTH_SOCK"` 或[代理名称](#agents) |
| `identity_file` | `IdentityFile` | 要提供的密钥；如果密钥在代理中，填写其 `.pub` 文件 |
| `identities_only` | `IdentitiesOnly` | 设为 `true` 以仅提供已配置的身份 |
| `os` | 无 | 操作系统或操作系统/架构选择器；其他平台上会跳过此条目 |

mise 将条目放在两条标记注释之间，保留文件其余内容：

```text
Host personal
  User me
# >>> mise:ssh >>> managed by mise — do not edit between markers
Host build-*.internal
  User ci
  Port 2222

Host bastion
  HostName 203.0.113.10
  IdentityAgent "~/Library/Group Containers/2BUA8C4S2C.com.1password/t/agent.sock"

# what follows applies to every host again
Match all
# <<< mise:ssh <<<
```

应用会替换标记之间的内容，文件没有标记时追加该区域，文件不存在时创建它。它的行为和[系统文件中的 `block`](/bootstrap/files.html#blocks)一样：`~/.ssh/config` 必须为普通文件，不能是作为符号链接的 dotfile。从配置中移除所有条目会留下上次写入的区域；请手动删除。

ssh 从上到下读取文件，并对每个选项使用找到的第一个值。条目按声明顺序写入，`Host *` 条目除外，会放到末尾，让更具体的条目可以覆盖它。你自己在该区域上方写的行会先读取，所以如果你有设置了 `IdentityAgent` 的 `Host *`，它会优先于区域中的设置；请将它移到该区域下方或纳入配置。区域以 `Match all` 结束，因此下方自己写的行会像没有该区域时一样应用到每台主机，范围不限于区域内最后一个条目。

含空格、撇号或以 `#` 开头的值会用双引号写入。含双引号或换行的值，以及含引号或撇号的 Host 模式，都会被拒绝。

条目在[配置层级](/configuration.html#configuration-hierarchy)中按 Host 模式合并：同一模式采用最接近项目的整条声明。

### 代理 {#agents}

`identity_agent` 接受在硬件或保险库中保存密钥的应用名称，并写入该应用的套接字路径：

| 名称 | 平台 | 套接字 |
| ------------- | -------- | --------------------------------------------------------------------------- |
| `"secretive"` | macOS    | `~/Library/Containers/com.maxgoedjen.Secretive.SecretAgent/Data/socket.ssh` |
| `"1password"` | macOS    | `~/Library/Group Containers/2BUA8C4S2C.com.1password/t/agent.sock`          |
| `"1password"` | Linux    | `~/.1password/agent.sock`                                                   |

当套接字尚不存在时，状态查询和应用会发出警告，通常意味着应用尚未安装或未运行。mise 不会自动安装这些应用。Secretive 是图形应用；若要通过 mise 安装，请将其 cask 添加到 [`[bootstrap.packages]`](/bootstrap/packages/brew-cask.html)：

```toml
[bootstrap.packages]
"brew-cask:secretive" = "latest"
```

### 运行 ssh-tpm-agent {#run-ssh-tpm-agent}

mise 尚未内置 ssh-tpm-agent 支持，不过可以通过现有配置段设置它。在 `bamboo` 上，代理作为某个用户的系统单元运行，并通过 `tss` 组访问 TPM：

```toml
# where your distribution packages ssh-tpm-agent
[bootstrap.packages]
"apt:ssh-tpm-agent" = "latest"

# add jdx to tss; other groups and fields of the account stay as they are
[bootstrap.users.jdx]
group = "jdx"
groups = ["tss"]

[bootstrap.files."/etc/systemd/system/ssh-tpm-agent-jdx.service"]
content = """
[Unit]
Description=ssh-tpm-agent for jdx

[Service]
User=jdx
SupplementaryGroups=tss
ExecStart=/usr/bin/ssh-tpm-agent -l /home/jdx/.ssh/tpm-agent.sock
Restart=on-failure

[Install]
WantedBy=multi-user.target
"""
notify = ["ssh-tpm-agent-jdx"]

[bootstrap.services.ssh-tpm-agent-jdx]
state = "running"
```

使用 `ssh-tpm-keygen` 创建一次由 TPM 封存的密钥，它会写入封存的私钥和对应的 `.pub` 文件；不要将封存的文件复制到其他机器。然后将 `.pub` 中的那一行加入它需要访问的每台主机的 `authorized_keys` 条目。

## 预览和应用 {#preview-and-apply}

```sh
mise bootstrap ssh status            # one row per user and one for ~/.ssh/config
mise bootstrap ssh status --json     # the same, with origin details
mise bootstrap ssh status --missing  # exit 1 if anything would change
mise bootstrap ssh apply --dry-run   # list removed keys, the diff, and each write
mise bootstrap ssh apply             # apply after a confirmation prompt
mise bootstrap ssh apply --yes       # apply without prompting
mise bootstrap ssh apply --authorized-keys  # only authorized_keys, no Host entries
```

`mise bootstrap` 会在[系统文件](/bootstrap/files.html)之后、[服务](/bootstrap/services.html)之前应用 `ssh`；可用 `--only ssh` 单独选择，或用 `--skip ssh` 跳过。`mise bootstrap status` 会列出相同的条目。
