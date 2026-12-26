---
description: "通过 mise.toml 设置机器的主机名和时区，Linux 使用 hostnamectl 和 timedatectl，macOS 使用 scutil 和 systemsetup。"
socialDescription: "使用 mise bootstrap 设置机器的主机名和时区。"
---

# 主机名和时区

新服务器的主机名和时区由服务提供商指定。在 `[bootstrap.settings.host]` 中声明它们，就能让 `mise bootstrap` 完成设置，无须手动执行 `hostnamectl set-hostname` 和 `timedatectl set-timezone`：

```toml
[bootstrap.settings.host]
hostname = "web-1"
timezone = "UTC"
```

两个键都是可选的。mise 从机器上读取各项值，与配置比较，只更改不同的项，因此第二次运行不会产生更改。更改这两项需要 root 权限，mise 会使用与处理[系统文件](/bootstrap/files.html)相同的提权辅助程序，通过 `sudo` 执行命令。

| 键 | 值 | Linux | macOS |
| ---------- | ------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------- |
| `hostname` | 主机名，例如 `web-1` 或 `web-1.example.com` | `hostnamectl set-hostname` 及 hosts 中的 `127.0.1.1` 条目 | 使用 `scutil --set` 设置 `HostName`、`LocalHostName` 和 `ComputerName` |
| `timezone` | IANA 时区名称，例如 `UTC` 或 `Europe/Berlin` | `timedatectl set-timezone` | `systemsetup -settimezone` |

主机名由一个或多个以点分隔的部分组成，可包含字母、数字和连字符。每部分为 1 到 63 个字符，不能以连字符开头或结尾，完整名称最长为 64 个字符。时区必须对应 `/usr/share/zoneinfo` 下的时区文件，不能是 `zone.tab` 之类的表格文件。精简容器镜像可能需要先安装 `tzdata` 包。找不到时区时，应用会在更改任一键前停止。

## 一份配置用于所有主机 {#templates}

两个值都支持[模板](/bootstrap.html#templates)，因此可用一份配置按[远程清单](/bootstrap/remote.html)中的条目名为每台机器命名：

```toml
[bootstrap.remote.hosts.web-1]
host = "203.0.113.10"
user = "admin"

[bootstrap.remote.hosts.web-2]
host = "203.0.113.11"
user = "admin"

[bootstrap.settings.host]
hostname = "{{ bootstrap.host.name }}"
timezone = "UTC"
```

`mise bootstrap remote web-1` 会将该主机命名为 `web-1`。在本地运行 `mise bootstrap` 时，<code v-pre>{{ bootstrap.host.name }}</code> 是机器当前运行时的主机名。如果主机名模板渲染出相同名称，mise 会保持主机名不变，不会将临时名称写入 `/etc/hostname`，也不会在 macOS 上覆盖电脑的其他名称。时区仍会设置。如果一个配置根目录的模板保留主机名，另一个却设置主机名，就会报错。模板也可以使用主机的 [`vars`](/bootstrap/remote.html#per-host-values)，例如 <code v-pre>{{ bootstrap.host.vars.hostname | default(value=bootstrap.host.name) }}</code>。

点文件和钩子在执行时渲染，因此主机设置步骤之后的点文件和钩子能通过 `bootstrap.host.hostname` 读到新名称，试运行预览也是如此。[系统文件](/bootstrap/files.html)、服务和 Compose 项目则在任何更改发生前就已渲染并检查，因此在重命名机器的这次运行中，它们仍会读到旧名称，本地运行时的 `bootstrap.host.name` 也是如此。请在这些模板中直接写入主机名。运行 `mise bootstrap remote` 时，`bootstrap.host.name` 是清单中的名称。如果它也是你设置的主机名，就可以在这些模板中使用。

## Linux

mise 从 `/etc/hostname` 读取已配置的主机名，从内核读取运行时主机名，并用需要 systemd 的 `hostnamectl set-hostname` 同时设置两者。

它还会在 `/etc/hosts` 中维护本机名称，以便 `sudo` 等工具可以解析它。第一条 `127.0.1.1` 记录中的原名称会被新名称替换，若使用完全限定域名，后面还会附上短名称，与 Debian 的写法一致：

```text
127.0.1.1 web-1.example.com web-1
```

如果 `127.0.1.1` 行中已列出该名称，则保持原样。没有这条记录时，mise 会添加一条，除非其他行（例如公网地址所在行）已包含本机名称。其余行保持不变。

时区由 `/etc/localtime` 指向的区域决定，通过 `timedatectl set-timezone` 设置。`UTC` 和 `Etc/UTC` 是不同的链接，如果不想改变现有机器的设置，请声明机器当前使用的名称。`posix/Europe/Berlin` 与 `Europe/Berlin` 表示相同时区。如果 `/etc/localtime` 是副本而非链接，mise 会将它与所声明时区的文件比较。

mise 会用新文件替换 `/etc/hosts`，因此写入失败时旧文件仍在原处。若 `/etc/hosts` 是挂载点（例如在容器中），或位于只读的 `/etc` 下，mise 会原地写入，并在写入成功前将旧内容保存在 `/etc/hosts.mise-bak` 或临时文件中。若上次写入失败留下了备份，则保留原备份，并将新备份保存到 `/etc/hosts.mise-bak.1`，依此类推。mise 不会通过链接写入。如果 `/etc/hosts` 是链接且需要写入新名称，状态会显示主机名未知，应用会在任何更改前拒绝执行。

::: tip 云镜像
除非 `preserve_hostname` 为 true，否则 cloud-init 每次开机都会根据服务提供商的元数据设置主机名。如果服务器重启后恢复了原来的名称，可以通过[系统文件](/bootstrap/files.html)让 cloud-init 保留主机名：

```toml
[bootstrap.files."/etc/cloud/cloud.cfg.d/99-preserve-hostname.cfg"]
content = "preserve_hostname: true\n"
```

:::

## macOS

`hostname` 使用 `scutil --set` 设置三个名称。`HostName` 和 `ComputerName` 设为主机名，Bonjour 名称 `LocalHostName` 不能包含点，因此只使用主机名的第一部分。查看状态时会比较这三个名称。

时区由 `/etc/localtime` 指向的区域决定，通过 `systemsetup -settimezone` 设置。systemsetup 只接受 `systemsetup -listtimezones` 列出的时区，其中不含 macOS 支持的部分时区，例如 `UTC` 和 `Etc/UTC`。对于这些时区，mise 会将 `/etc/localtime` 链接到对应的时区文件，与 systemsetup 处理其支持的时区的方式相同。

## 预览和应用 {#preview-and-apply}

`mise bootstrap` 会先应用此节，再处理账户和软件包，以便后续步骤及启动的服务使用新主机名和时区。此节属于 `settings` 部分，因此 `--skip settings` 会跳过它。

`mise bootstrap status`、`mise bootstrap plan` 和 `mise bootstrap --dry-run` 会显示将要进行的更改：

```text
$ mise bootstrap plan
Action  Resource       Phase  Current                                Desired  Config
update  host:hostname         debian (/etc/hosts 127.0.1.1: debian)  web-1
update  host:timezone         Europe/Berlin                          UTC

$ mise bootstrap --dry-run --only settings
mise bootstrap: host
mise host: would set hostname debian (/etc/hosts 127.0.1.1: debian) -> web-1
mise host: would set timezone Europe/Berlin -> UTC
```

当前值会列出所有不一致的部分，例如运行时主机名与 `/etc/hostname` 不同，或 `/etc/hosts` 中的某行包含其他名称。

`mise bootstrap settings` 也适用于此节：

```sh
mise bootstrap settings status host
mise bootstrap settings apply host --dry-run
```

多个配置文件设置同一个键时，越接近当前目录的配置优先级越高。若独立的初始化根目录为同一键设置不同的值，则会报错。

## Windows 上的行为 {#on-windows}

不支持 Windows。状态中各键均显示为未知，`mise bootstrap` 和 `mise bootstrap settings apply` 会失败，不会跳过你声明的主机名。

## 另请参阅 {#see-also}

- 通过[远程初始化](/bootstrap/remote.html)将配置应用到一组机器。
- Mac 的其他全局设置参见 [macOS 电源和主机检查](/bootstrap/macos-host.html)。
