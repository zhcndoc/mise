---
description: "使用 mise bootstrap 创建、更新和移除 Linux 和 macOS 上的本地用户和用户组。"
---

# 用户和用户组

`[bootstrap.groups]` 和 `[bootstrap.users]` 声明 Linux 和 macOS 上的本地账户，比如服务用户及其所属组。mise 会先应用这些声明，再写入[系统文件](/bootstrap/files.html)，因此可以把同一配置中声明的账户指定为文件所有者。

## 示例

以下配置会为缓存服务创建系统用户，并为其创建专属组；通过另一个组授予该用户读取容器日志的权限：

```toml
[bootstrap.groups.mise-cache]
system = true

[bootstrap.groups.container-readers]
system = true

[bootstrap.users.mise-cache]
system = true
group = "mise-cache"
groups = ["container-readers"]
home = "/var/lib/mise-cache"
shell = "/usr/sbin/nologin"
comment = "mise cache service"
create_home = true
```

先预览更改，再应用：

```sh
mise bootstrap accounts apply --dry-run
mise bootstrap accounts apply
```

关于 macOS，参见 [macOS 上的行为](#on-macos)。

<a id="before-you-apply"></a>

## 应用前须知

应用变更需要 root 权限。如果当前用户不是 root，mise 会通过 sudo 以提升后的权限启动自身的副本。在 Linux 上，该进程会调用 shadow-utils 中的 `groupadd`、`groupmod`、`groupdel`、`useradd`、`usermod` 和 `userdel`。在交互式终端中，sudo 可以提示输入密码，其余情况需要配置免密码 sudo。[`system_packages.sudo = false`](/configuration/settings.html#system_packages.sudo) 禁用提权，因此只有 root 能应用变更。名称会通过命令参数传入，无须经过 Shell。

精简镜像可能没有这些命令，此时 mise 会停止并提示 `required account command 'useradd' was not found`。请安装提供这些命令的软件包，例如 Alpine 上的 `shadow`。在 macOS 上，该进程使用 `dscl` 和 `dseditgroup`；参见 [macOS 上的行为](#on-macos)。

## 修改已有账户

mise 只管理你设置的字段，账户的其他部分保持不变。修改已有账户前请先检查试运行结果：即使是配置范围之外的文件，UID、GID 和组变更也会影响账户数据库。

- `uid` 和 `gid` 可固定数字 ID。如果请求的 ID 已属于其他账户，mise 会将资源报告为 `unknown`，且不会应用更改。
- 在 Linux 上，更改现有用户的 `uid` 或主组 `group` 时会运行 `usermod`，并更新其主目录和邮件池中文件的所有权。其他位置的文件保留原 ID，mise 不会修改它们。macOS 不支持修改现有账户的 ID；参见 [macOS 上的行为](#on-macos)。
- 在 Linux 上，更改用户组的 `gid` 只会更新组数据库。
- mise 创建账户时，`system = true` 会选用系统 ID 范围；它不会更改已有账户的类别。
- `groups` 会添加缺少的附属组，并保留未列出的现有组成员关系。设置 `exclusive_groups = true` 后，列表会被视为精确集合；`groups = []` 会移除所有附属组成员关系。
- 修改 `home` 只会更新账户条目；同时设置 `move_home = true` 才会移动现有主目录。
- mise 不会更改 UID 为 0 的用户或 GID 为 0 的组。如果实际状态与声明不同，mise 会报告 `unknown`，应用也会失败。

## 配置如何合并

多个配置文件声明了同一个用户或组时，会整体使用最靠近当前目录的声明；mise 不会跨文件合并字段。

一次运行中，mise 会先创建和更新组，再处理用户；然后处理将这些账户设为所有者或所属组的[系统文件和目录](/bootstrap/files.html)。移除时顺序相反：先移除用户，再移除其依赖的组。`mise bootstrap plan` 会显示这些依赖关系。

## 移除用户和组

删除声明不会移除账户。若要移除账户，请将其状态声明为 absent：

```toml
[bootstrap.users.old-service]
state = "absent"
remove_home = true

[bootstrap.groups.old-service]
state = "absent"
```

mise 会保留用户的主目录，设置 `remove_home = true` 后才会将它与邮件池一起删除。`remove_home` 仅适用于 Linux：在 macOS 上，请省略此项并在移除用户后自行删除主目录。mise 拒绝移除 UID 0、GID 0 或正在运行 mise 的用户，操作系统的检查也仍然适用；例如，`groupdel` 不允许删除仍是其他用户主组的组。

## 预览并应用

```sh
mise bootstrap accounts status
mise bootstrap accounts status --json
mise bootstrap accounts apply --dry-run
mise bootstrap accounts apply --yes
```

`mise bootstrap` 会先应用账户，再处理其他部分。若要通过 `--only` 将新账户设为文件所有者，请同时包含这两部分：`mise bootstrap --only accounts,files`。

## 参考

账户名最长 32 个字符，可以包含 ASCII 字母、数字、`_` 或 `-`，必须以字母或 `_` 开头，可以以 `$` 结尾。用户的 `group` 和 `groups` 也可以指定名称中带点号的现有用户组，例如 macOS 的 `com.apple.access_ssh`。同一类别中两个要求存在的账户不能声明相同的 `uid` 或 `gid`。

用户字段：

| 字段               | 默认值                                  | 说明                                                                       |
| ------------------ | --------------------------------------- | ------------------------------------------------------------------------- |
| `group`            | 除非 `state = "absent"`，否则必填        | 主组。请在同一配置中声明该组，或确保主机上已存在该组                   |
| `groups`           | 不管理                                   | 要添加的附属组                                                             |
| `exclusive_groups` | `false`                                 | 移除 `groups` 中未列出的附属组；需要同时设置 `groups`                     |
| `uid`              | 不管理                                   | 数字用户 ID                                                                |
| `home` | 不管理 | 主目录，以不含 `..` 的绝对路径指定 |
| `create_home`      | `true`；`system = true` 时为 `false`     | 为新用户创建主目录                                                         |
| `move_home`        | `false`                                 | 修改 `home` 时移动现有主目录；需要同时设置 `home`                          |
| `shell` | 不管理 | 登录 Shell，以不含 `..` 的绝对路径指定 |
| `comment` | 不管理 | 注释（GECOS）字段，在 macOS 上为 `RealName`，不能包含 `:` 或换行 |
| `system`           | `false`                                 | 在系统 ID 范围内创建用户                                                   |
| `state`            | `"present"`                             | `"absent"` 会移除用户；此时只接受 `remove_home`                            |
| `remove_home`      | `false`                                 | `state = "absent"` 时同时删除主目录和邮件暂存目录                          |
| `hidden` | 不管理 | 仅限 macOS：在登录窗口和用户列表中隐藏该用户 |

组字段：

| 字段     | 默认值      | 说明                                                               |
| -------- | ----------- | ------------------------------------------------------------------ |
| `gid`    | 不管理      | 数字组 ID                                                         |
| `system` | `false`     | 在系统 ID 范围内创建组                                            |
| `state`  | `"present"` | `"absent"` 会移除该组；此时不能设置 `gid` 或 `system`              |

## macOS 上的行为 {#on-macos}

mise 通过目录服务管理 macOS 上的本地账户：有提升权限的进程运行 `dscl .` 创建、更改和删除用户和用户组记录，再用 `dseditgroup` 修改组成员关系。这样，账户会像通过 `sysadminctl` 或系统设置创建的一样保存在本地节点。以下示例声明了一个 LaunchDaemon 的服务账户：

```toml
[bootstrap.groups.mise-ci]
gid = 450

[bootstrap.users.mise-ci]
uid = 450
group = "mise-ci"
home = "/opt/mise-ci/home"
shell = "/usr/bin/false"
comment = "mise CI"
hidden = true

[bootstrap.directories."/opt/mise-ci/work"]
owner = "mise-ci"
group = "mise-ci"
mode = "0750"
```

运行一次 `mise bootstrap` 会依次创建组、用户和该用户拥有的目录。该账户与 macOS 为个人创建的账户有以下区别：

- 该账户没有密码（`Password` 为 `*`），因此无法用密码登录；launchd 的 `UserName` 键无需密码，mise 也不会设置密码。SSH 公钥登录仍然可用，`/usr/bin/false` 等 Shell 也无法阻止端口转发。要禁止通过 SSH 登录，请将远程登录权限限制为 `com.apple.access_ssh` 组且不将该账户加入此组，或在 sshd 的 `DenyUsers` 中列出该账户。
- 该账户没有管理员权限。mise 只会将用户加入 `groups` 所列的组，因此只有列出 `admin` 才会加入 `admin`。
- `hidden = true` 会设置 `IsHidden`，使账户不出现在登录窗口和「用户与群组」列表中。`hidden = false` 会将 `IsHidden` 设为 `0`；登录窗口的 `Hide500Users` 等其他 macOS 设置仍可能隐藏该账户。
- 如果设置了 `home` 且未指定 `create_home = false`，mise 会以权限模式 `0700` 为新用户创建该目录，并将其所有者和所属组设为该用户及其组。如果目录已存在，则直接使用，保留原有所有者和权限模式。省略 `home` 时，主目录为 `/var/empty`，与 Apple 自带的服务账户相同。
- mise 只修改本地账户。macOS 只能通过 LDAP 等目录服务找到、却不在本地节点中的用户或组会显示为 `unknown`。如果要创建或更改的用户将此类组设为主组，或在 `groups` 中包含此类组，也会显示相同状态。

部分字段在 macOS 上的行为有所不同：

- 创建用户或组时必须提供 `uid` 和 `gid`，因为 `dscl` 不会分配 ID，也不会阻止两条记录使用同一个 ID。请选择尚未被使用的 ID：Apple 自带账户使用低于 500 的 ID，并会随着 macOS 更新增加；个人账户的 ID 从 501 开始。如果 ID 已被占用，mise 会将资源报告为 `unknown`，且不会应用该声明。
- mise 不会更改现有账户的 `uid` 或 `gid`。如果声明的 ID 不同于账户的 ID，会报告 `unknown` 并且应用失败。
- `groups` 比较并添加组的 `GroupMembership` 中列出的直接成员关系。系统授予所有账户的组成员关系（如 `everyone` 和 `localaccounts`）不会列出，也不参与比较。
- 如果创建账户中途失败，mise 会删除尚未写完的记录、撤销新加入的组成员关系，并删除刚创建且仍为空的主目录，以便下次运行重新创建。无法撤销的操作会在错误中列明。新用户的主目录先于账户记录创建。
- 写入前，mise 会再次确认记录仍不存在、UID 或 GID 未被其他记录占用、主组的 GID 仍符合计划，以及 `groups` 中的所有组均位于可编辑的本地目录节点。更新用户前，它会检查该名称对应的 UID 是否仍是用户原来的 UID，并且仅补充当时还缺少的组成员关系。两次 mise 运行不会同时写入账户。
- 移除用户时，也会将其从所有包含该用户的组中移除。若某个组依然是某位用户的主组，移除该组的操作会失败。
- 在 macOS 上设置 `system`、`exclusive_groups`、`move_home` 或 `remove_home` 会报错。在 Linux 上设置 `hidden` 会报错。

## Windows 上的行为 {#on-windows}

账户仅支持 Linux 和 macOS。在其他平台上，`mise bootstrap`、`mise bootstrap status` 和 `mise bootstrap plan` 会在发出警告后忽略这些声明，便于跨平台共用同一份配置，而显式运行 `mise bootstrap accounts` 命令会失败。如果[系统文件或目录](/bootstrap/files.html)将被忽略的账户指定为所有者或组，相应字段也会在发出警告后被忽略；文件的内容、权限模式以及其他所有者或组仍会应用。

## 另请参阅

- 账户在执行顺序中的位置，请参阅 [Bootstrap](/bootstrap.html#how-it-runs)。
- 这些账户所拥有的文件，请参阅[系统文件和目录](/bootstrap/files.html)。
