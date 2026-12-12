---
description: "使用 pmset 配置 macOS 电源设置，并检查 mise 无法设置的主机状态，例如 FileVault、自动登录和锁屏。"
socialDescription: "通过 mise.toml 配置 macOS 电源设置并检查主机状态。"
---

# macOS 电源设置和主机检查

无人值守的 Mac（例如用作 CI 运行器的设备）需要在断电或重启后自行恢复运行。为此需要整机设置：`pmset` 电源选项、`/Library/Preferences` 中的偏好设置，以及只能手动更改的主机状态。`[bootstrap.settings.macos]` 涵盖这三类：

```toml
# never sleep, restart after a power loss, wake for network access
[bootstrap.settings.macos.power]
sleep = 0
disksleep = 0
displaysleep = 0
autorestart = true
womp = true
powernap = false
standby = 0

# a machine-wide preference in /Library/Preferences
[[bootstrap.settings.macos.defaults_entries]]
domain = "com.apple.loginwindow"
key = "DisableScreenLock"
scope = "system"
value = true

# state mise reports but cannot set
[bootstrap.settings.macos.expect]
filevault = false
auto_login = true
screen_lock = false
```

[`mise bootstrap`](/bootstrap.html) 会在 `macos-defaults` 步骤中应用这些设置，也可以通过 `mise bootstrap macos defaults apply` 应用。电源设置和系统偏好设置需要 root 权限，mise 会通过写入[系统文件](/bootstrap/files.html)时使用的同一个特权辅助程序，以 `sudo` 写入设置。

## 电源设置 {#power}

`[bootstrap.settings.macos.power]` 下的每个键都是 `pmset -a` 接受的设置，值为数字或布尔值。`true` 和 `false` 分别写为 `1` 和 `0`。

mise 会读取 `pmset -g custom` 并仅写入不匹配的值，每种电源使用一条 `pmset -a` 命令。笔记本电脑的电池和交流电设置各自独立，若两者不同，状态会同时显示两套设置。硬件不支持的设置不会出现在 `pmset -g custom` 中，因此状态会将其报告为 `unset`，每次应用都会重新设置。

```sh
mise bootstrap macos defaults apply --dry-run
# sudo pmset -a sleep 0 autorestart 1
```

运行 `man pmset` 查看你的 Mac 支持的设置。同名设置采用最接近项目的配置值，并应用各文件中出现的所有设置名称。`[bootstrap].config_roots` 选中的根目录也都会应用；两个根目录对同一名称指定不同的值，或对同一主机检查要求不同的状态，都会报错。其他平台会跳过这些配置段，因此不会因冲突报错。

## 整机偏好设置 {#system-preferences}

为 [`[[bootstrap.settings.macos.defaults_entries]]`](/bootstrap/macos-defaults.html#explicit-entries) 条目指定 `scope = "system"`，会将所有用户都读取的整机偏好设置写入 `/Library/Preferences/<domain>.plist`，相当于 `sudo defaults write /Library/Preferences/<domain>` 的写入操作。`scope = "user"` 是默认值。

```toml
[[bootstrap.settings.macos.defaults_entries]]
domain = "com.apple.loginwindow"
key = "PowerOffDisabled"
scope = "system"
value = true
```

状态查询以当前用户的身份读取 plist，并将域标记为 `(system)`。应用时以当前用户身份准备各个值，包括 [`path`](/bootstrap/macos-defaults.html#targeted-dictionary-updates) 更新，然后由特权辅助程序写入。系统条目不能使用 `host = "current"`。用户和系统偏好设置相互独立，因此可在两者中声明相同的域和键。

## 主机检查 {#expect}

某些状态需要输入密码或在屏幕前操作，bootstrap 无法直接设置。`[bootstrap.settings.macos.expect]` 声明这些设置的预期状态。`mise bootstrap status` 会报告每项检查，若有检查失败，`mise bootstrap` 会在完成其余应用操作后报错，列出所有失败的检查以及手动修复方式：

```text
mise ERROR 2 macOS host check(s) in [bootstrap.settings.macos.expect] failed; mise cannot change these:
  filevault: expected off, found FileVault is On.; fix by hand: turn FileVault off in System Settings > Privacy & Security > FileVault, or run `sudo fdesetup disable`, then wait for decryption to finish
  screen_lock: expected off, found screenLock delay is immediate; fix by hand: run `sysadminctl -screenLock off -password -` as this user, or set "Require password after screen saver begins or display is turned off" to Never in System Settings > Lock Screen
```

试运行只会发出警告。

| 键 | 值 | mise 读取的内容 |
| ------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `filevault` | 布尔值：FileVault 磁盘加密是否开启 | `fdesetup status`；正在加密或解密时视为开启 |
| `auto_login` | 用户名，`true` 表示运行初始化的用户，`false` 表示不自动登录 | `/Library/Preferences/com.apple.loginwindow` 中的 `autoLoginUser`，以及 `/etc/kcpassword` |
| `screen_lock` | 布尔值：睡眠或屏幕保护程序退出后是否要求输入密码 | 运行初始化的用户的 `sysadminctl -screenLock status` |

以 root 运行 [`mise bootstrap pull`](/bootstrap/pull.html) 并指定 `--user` 时，该参数指定的账户会被视为执行初始化的用户，和 `mise bootstrap remote` 一样。

自动登录检查只有在 `/etc/kcpassword` 也存在且 FileVault 已关闭时才会通过，因为 FileVault 会在 macOS 登录任何用户前要求密码。在「系统设置」→「用户与群组」→「自动登录为」中输入用户密码时，macOS 会写入 `/etc/kcpassword`。

如果 mise 无法执行一项检查，例如 `sysadminctl` 失败，就会将其报告为失败且状态未知，其余检查仍会报告。读取 `pmset` 失败时也类似：状态会将每项电源设置列为未知，而 `mise bootstrap` 会在其余步骤完成后，将错误与失败的检查一并报告。

这些检查是内置的，因此在每台 Mac 上都能以相同方式解析输出，并说明如何修复。对于缺少内置检查的状态，可以使用[钩子](/bootstrap.html#hooks)或 `bootstrap` 任务。

在 `mise bootstrap plan` 中，检查失败会被视为状态未知的资源，因此 `mise bootstrap plan --detailed-exitcode` 会失败，直到修复为止。

## Linux 和 Windows

其他平台会忽略这些配置段。状态会将它们列为已跳过。

## 另请参阅 {#see-also}

- [macOS 默认设置](/bootstrap/macos-defaults.html)：管理用户偏好设置。
- [macOS LaunchAgents](/bootstrap/launchd.html)：了解如何在登录时运行程序。
- [远程初始化](/bootstrap/remote.html)可将配置应用到多台机器。
