---
description: "在 mise.toml 中通过 nftables、firewalld 或 UFW 管理 Linux 主机防火墙，也可管理 macOS 应用程序防火墙。"
socialDescription: "在 mise.toml 中管理 Linux 主机防火墙或 macOS 应用程序防火墙。"
---

# 主机防火墙

在 `[bootstrap.linux.firewall]` 中声明 Linux 主机防火墙，mise 会使用 nftables、firewalld 或 UFW 应用配置。mise 会将自己的规则与其他工具或用户添加的规则分开管理，因此也可以在已有防火墙的主机上启用。

在 macOS 上，请在 [`[bootstrap.macos.firewall]`](#macos) 中声明内置的应用程序防火墙。它按应用程序筛选流量，无需使用端口或地址，因此有一套独立且更少的键。

## 示例

以下示例会拒绝所有入站流量，仅允许来自任何地址的 HTTPS 流量，以及来自某个管理地址的 SSH 流量。应用前，请将 `203.0.113.10/32` 替换为你的网络地址，并将 `22` 替换为 SSH 端口。`backend = "auto"` 会使用已安装的防火墙，不会安装防火墙。

```toml
[bootstrap.linux.firewall]
backend = "auto"
default_incoming = "deny"
default_outgoing = "allow"

[[bootstrap.linux.firewall.rules]]
name = "https"
port = 443
protocol = "tcp"

[[bootstrap.linux.firewall.rules]]
name = "ssh-admin"
port = 22
protocol = "tcp"
source = "203.0.113.10/32"
action = "limit"
```

使用 [`mise bootstrap firewall status`](/cli/bootstrap/firewall/status.html) 检查策略，通过 `--dry-run` 预览命令，然后使用 [`mise bootstrap firewall apply`](/cli/bootstrap/firewall/apply.html) 应用配置：

```sh
mise bootstrap firewall status
mise bootstrap firewall apply --dry-run
mise bootstrap firewall apply
```

完整的 [`mise bootstrap`](/bootstrap.html) 会在软件包、文件和系统服务之后、Compose 项目之前应用防火墙配置。

## 避免将自己锁在主机外 {#ssh-lockout-protection}

通过 SSH 运行 mise 且入站策略设为 `deny` 或 `reject` 时，mise 会读取 `SSH_CONNECTION`。除非有一条有效的入站 TCP `allow` 或 `limit` 规则覆盖客户端地址、服务器地址和 SSH 端口，且未指定 `interface`，否则 mise 会拒绝应用配置。上方示例中的规则会允许来自 `203.0.113.10`、连接到 22 端口的客户端。

在存在覆盖连接的规则前，`mise bootstrap firewall apply` 和 `mise bootstrap` 会拒绝运行，且不会更改任何内容。只读命令 `mise bootstrap firewall status`、`apply --dry-run`、`mise bootstrap status`、`mise bootstrap plan` 和 `mise bootstrap --dry-run` 则会将防火墙状态报告为 `unknown` 并说明原因。此时 dry run 会警告需要手动处理，但仍以状态码 0 退出，因此 CI 中的 `mise bootstrap --dry-run` 检查无法发现锁定风险。以下情况 mise 也会拒绝应用：

- 缺少 `SSH_CONNECTION`（例如它被 `sudo` 移除），并且 mise 检测到父进程是 `sshd`，或无法检查进程的祖先关系。
- 覆盖当前连接的 `deny` 或 `reject` 规则排在 allow 规则之前（nftables 和 UFW），或者存在任何覆盖当前连接的规则（firewalld 无法保证 allow 规则优先生效）。

只有在你有其他方式访问主机时（例如云服务商控制台），才设置 `allow_lockout = true`。

各后端切换到新规则集时都不会出现空档：nftables 会在一个事务中替换规则表；firewalld 会修改永久策略后只重新加载一次；UFW 则先添加新规则，再移除旧规则，最后应用默认策略。规则集只应用一部分时不会中断当前会话。

## 选择后端 {#backends}

| `backend`          | mise 管理的内容                                                                                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"auto"`（默认）   | 若早先 mise 运行时使用的后端仍已安装，则继续使用；否则依次选择正在运行的 firewalld 或 UFW，再选择首先检测到的 nftables、firewalld 或 UFW |
| `"nftables"`       | 独立的 `inet mise_bootstrap` 表，保存到 `/etc/mise/bootstrap/firewall.nft`，并由 `mise-bootstrap-firewall.service` 在启动时加载 |
| `"firewalld"`      | 永久策略 `mise-bootstrap-in` 和 `mise-bootstrap-out`；如果 firewalld 未运行，mise 会启动它 |
| `"ufw"`            | 按声明顺序管理注释为 `mise:<name>` 的规则；规则就位后 mise 会启用 UFW |

无论 `default_incoming` 如何设置，nftables 输入链都会先于声明的规则接受已建立和相关连接、回环流量、ICMP 和 ICMPv6。mise 会在加载前检查生成的规则集；firewalld 则会在重新加载前验证其永久配置。

### 开机启动单元 {#boot-units}

每个后端都有一个 systemd 单元，用于在开机时加载规则：

| 后端 | 开机启动单元 | 设置 `state = "disabled"` 时 | 设置 `state = "absent"` 时 |
| ----------- | --------------------------------- | ------------------------------------------ | ---------------------------------------------------- |
| `nftables` | `mise-bootstrap-firewall.service` | 停止并禁用单元 | 禁用并删除单元、规则文件和表 |
| `firewalld` | `firewalld.service` | 保持原有运行状态和启用状态 | 如果是 mise 启用了开机启动，则禁用该单元 |
| `ufw` | `ufw.service` | 保持原有运行状态和启用状态 | 如果是 mise 启用了开机启动，则禁用该单元 |

应用启用防火墙的配置时，mise 会启用并启动或重新加载后端单元。因此 `systemctl is-active` 能反映规则是否已加载，重启后也会重新加载规则。启动单元时不会出现防护空档，nftables 单元在一次事务中加载同一组规则，`firewalld.service` 和 `ufw.service` 在规则已加载时不会执行任何操作。

对于 nftables，mise 先准备好规则文件和单元，再加载规则或在切换后端时移除另一后端的规则。因此若磁盘已满，应用会在任何更改发生前失败。规则加载成功后才会将文件移到目标位置，确保重新加载时不会读到不完整的规则集。两个同时发起的应用操作会依次执行。

如果应用时需要让 `firewalld.service` 或 `ufw.service` 随系统启动，mise 会先记录这一操作。切换到其他后端时，移除 mise 的规则后就会重新禁用原单元。成功应用其他后端的配置也会禁用上次应用中断后仍启用的单元（`status` 会报告此类偏差）。`state = "absent"` 则会禁用所有由 mise 启用的单元。

#### 开机启动单元的偏差与恢复 {#boot-unit-drift-and-recovery}

`mise bootstrap firewall status` 会在后端名称后显示单元状态，例如 `enabled via nftables; mise-bootstrap-firewall.service active, enabled`。以下情况视为偏差，下次应用时会修复：

- 单元已停止，或开机启动状态不是 `enabled`（`enabled-runtime` 会在下次重启时失效，因此应用时会永久启用单元）
- 单元已被屏蔽（应用会失败，不会跳过该单元，请用 `systemctl unmask` 解除屏蔽）
- `ufw.service` 或 `firewalld.service` 缺失（开机时将没有服务加载规则）

以下保护措施可避免主机只切换了一半或失去防护：

- 如果 `mise-bootstrap-firewall.service` 被屏蔽，或 nftables 规则未通过 `nft -c` 检查，切换到 nftables 的操作会在移除旧后端的规则前停止。
- 设置 `state = "absent"` 后，无论当前使用哪个后端，之前应用时遗留的 `mise-bootstrap-firewall.service`、规则文件或表都会被禁用并删除，防止开机时重新加载。
- 如果无法删除 nftables 表，应用会在更改单元或相关文件前停止，使旧规则在当前及开机时继续生效。
- 如果旧后端的规则已移除，但无法停止其单元，切换到其他后端时会删除单元文件和规则文件，发出警告并继续。使用 `state = "absent"` 时，无论指定哪个后端，都会报告失败。由于单元在文件删除后仍处于活动状态，下次应用时会将其停止。

nftables 后端不依赖也不会启动发行版的 `nftables.service`，该服务在 Ubuntu 和 Debian 上默认禁用。如果你使用此服务，其 `/etc/nftables.conf` 通常以 `flush ruleset` 开头，因此 `mise-bootstrap-firewall.service` 会在开机时于该服务之后加载，随它停止，并在它重启或重新加载时再次加载自己的表。例外情况是在 mise 单元运行期间启动 `nftables.service`，这会移除 mise 的表，但单元仍处于活动状态。`status` 会将此报告为偏差，应用时将重新加载表。

如果指定的后端命令未安装，apply 会失败，而不会回退到其他后端。`status` 和 `plan` 会显示当前使用的后端。后端发生变更时（例如从 UFW 改为 nftables），mise 会在 apply 过程中移除旧后端中的规则。

### 在同一次运行中安装后端

由于 `mise bootstrap` 会在软件包和系统服务之后应用防火墙，因此可以在一份配置中先安装后端，再应用策略：

```toml
[bootstrap.packages]
"apt:nftables" = "latest"

[bootstrap.linux.firewall]
backend = "nftables"
default_incoming = "deny"
# plus rules, such as the SSH rule from the example above
```

单独运行 `mise bootstrap firewall apply` 不会安装软件包，因此首次配置时请运行完整的 `mise bootstrap`。

## 编写规则

每个 `[[bootstrap.linux.firewall.rules]]` 条目代表一条规则。mise 根据 `name` 识别规则，因此请保持名称稳定。

| 字段          | 可用值                                     | 默认值       | 说明                                                           |
| ------------- | ------------------------------------------ | ------------ | -------------------------------------------------------------- |
| `name`        | 最多 64 个 ASCII 字母、数字、`-`、`_`        | 必填         | 在此防火墙内必须唯一                                           |
| `state`       | `"present"`、`"absent"`                    | `"present"`  | `"absent"` 会移除 mise 先前添加的规则                         |
| `direction`   | `"incoming"`、`"outgoing"`                | `"incoming"` |                                                                |
| `action`      | `"allow"`、`"limit"`、`"deny"`、`"reject"` | `"allow"`    | `"limit"` 仅支持入站 TCP，且 firewalld 不支持                  |
| `protocol`    | `"tcp"`、`"udp"`、`"sctp"`、`"dccp"`      | 任意         | UFW 只支持 `"tcp"` 和 `"udp"`                                |
| `port`        | 数字或范围，例如 `"8000-8010"`              | 任意         | 需要同时设置 `protocol`                                        |
| `source`      | IPv4 或 IPv6 CIDR，例如 `"10.0.0.0/8"`      | 任意         |                                                                |
| `destination` | IPv4 或 IPv6 CIDR                           | 任意         | 地址族必须与 `source` 相同                                     |
| `interface`   | 接口名称，例如 `"eth0"`                     | 任意         | 仅 nftables 和 UFW 支持                                        |

在 nftables 和 UFW 中，规则按声明顺序应用，以第一条匹配的规则为准。应用成功后，mise 的规则就按此顺序排列。调整声明顺序后，再次应用会移动现有规则。nftables 在一次事务中替换整张表。

### UFW 规则排序与恢复 {#ufw-rule-ordering-and-recovery}

UFW 分别检查入站和出站规则，因此 mise 会在 `/etc/ufw/user.rules`（IPv4）和 `user6.rules`（IPv6）中按方向分别排序。每条 mise 规则只能移到原先由 mise 规则占据的位置，因此未托管的规则保持原位，编辑后的规则也会回到原有相邻规则之间。如果 `/etc/default/ufw` 中设置了 `IPV6=no`，mise 只检查 IPv4 规则。

将 mise 规则移过非托管规则可能改变任一规则允许通过的流量，因此对已存在的规则，应用会在更改前拒绝这种排序，`--dry-run` 也只显示拒绝原因。从其他后端切换到 UFW 时，会在移除旧后端的规则前执行此检查。

mise 同样拒绝让规则越过应用期间新增或更改的非托管规则。请删除该规则，应用配置后再添加回来。应用期间应避免修改 UFW 规则，因为 mise 并非总能区分并发编辑和自身的更改。重写文件时，mise 会持有 UFW 自己的锁，因此并发执行的 `ufw` 命令会等待，避免更改被覆盖，但手动编辑这些文件不受该锁保护。

在末尾重新添加规则并将其移回原位之前，mise 会将原位置保存到 `/var/lib/mise/bootstrap/ufw-order.json`：

- 如果应用中途失败，`status` 会报告偏差，下次应用时会根据该文件恢复规则位置。
- 应用失败后可以增删非托管规则。对于新增的规则，mise 的规则会保持在新增时所在的那一侧。
- 如果你移动了非托管规则，mise 就无法确定它相对于自身规则的位置。请将该规则移回原处，或删除 `/var/lib/mise/bootstrap/ufw-order.json` 以保留 mise 规则的当前位置，否则 mise 会拒绝应用。

mise 使用 `iptables-restore -n` 加载每个重写的文件，在一次事务中替换对应地址族的 UFW 链。所有地址族都加载成功后才会写入文件：

- 如果加载或写入文件失败，mise 会为每个已更改的地址族重新加载并写回原顺序，使两个地址族的生效规则与文件重新一致（若某个文件无法写回，对应的生效规则也会保留新顺序）。
- 如果恢复原顺序失败，或 mise 在应用过程中被终止，UFW 的生效规则可能与文件不一致。错误信息会指出这一情况，请运行 `ufw reload` 从文件加载顺序。`status` 会读取文件，并持续报告偏差，直至下次应用完成。

### firewalld 的顺序和速率限制 {#firewalld-ordering-and-rate-limits}

无论顺序如何，firewalld 总会先检查策略中的所有 deny 和 reject 规则，再检查 allow 规则。如果所选后端缺少某条规则需要的功能，mise 会要求你更换后端，不会降低规则的限制。

`action = "limit"` 会限制每个来源地址的新建入站 TCP 连接速率。UFW 使用自身的限速机制：某地址在 30 秒内尝试连接 6 次后会被拒绝。nftables 后端允许先突发 5 次，之后会丢弃某地址每分钟超过 12 次的新连接。这两个后端的限速规则并不相同。firewalld 只能对整条规则进行限速，这会导致单个地址耗尽所有地址共享的限额，因此 mise 不接受 firewalld 上的 `limit` 规则。

## 配置的合并方式

多个配置文件声明 `[bootstrap.linux.firewall]` 时，每个顶层键都采用最靠近项目的值；规则则按 `name` 合并，更靠近项目的规则会替换同名继承规则。在同一个文件中重复声明名称会导致错误。

## 移除规则或防火墙 {#ownership-and-deletion}

从配置中删除一条规则或整个配置节，不会删除主机上的任何内容。mise 会保留已应用的规则，直到你显式移除它们，这样多个配置文件可以分别添加规则，互不删除。但规则的位置仍可能变化，详见下方列表。

- 要移除一条规则，请保留其 `name` 并将 `state` 设为 `"absent"`。
- 下次成功应用时，记录中保留的规则会移到所有已声明规则之后，彼此间的相对顺序不变。在 nftables 和 UFW 中，这能保证已无配置声明的规则不会覆盖仍有声明的规则。假设一条允许规则排在与其重叠的拒绝规则之前，删除其声明后，允许规则仍会保留，但会移到拒绝规则之后，不再放行这部分流量。
- `state = "disabled"` 会从运行中的防火墙移除 mise 的策略，但保留规则记录。对于 UFW，此设置会禁用整台主机上的 UFW。
- `state = "absent"` 会删除 mise 的规则及对应记录，但保留其他规则。
- `exclusive = true` 会删除当前配置未声明的所有 mise 规则。对于 UFW，此操作会运行 `ufw reset`，同时删除并非由 mise 创建的规则。

防火墙启用时，mise 有记录但配置已不再声明的规则仍然生效。因此，`status` 和 `plan` 会列出该规则，标注 `not declared, kept on record`，并给出两种移除方式。即使设置了 `state = "disabled"`，也会列出该规则，只是防火墙不会执行它。设置 `exclusive = true` 后，该规则会列为下次应用时要移除的规则。如果防火墙已禁用，则只会将其从记录中删除，已禁用的 UFW 仍会在自身规则中保留它。

删除整个 `[bootstrap.linux.firewall]` 节也会保留防火墙，但 mise 失去了比较依据，状态输出无法列出规则，只会提示之前的运行应用了当前配置均未声明的防火墙。重新声明此节即可查看规则，在其中设置 `state = "absent"` 则可移除规则。如果无法查找记录，例如 root 将其写入了其他用户无权进入的目录，状态会显示防火墙情况未知。请以 root 身份查看状态。

status 会通过 `coexisting` 或 `exclusive` 显示上一种选择。禁用或删除防火墙、移除规则以及使用 exclusive 模式时，确认提示会将其标记为破坏性变更。`--yes` 和非交互运行会跳过该提示，因此应用前请检查 `exclusive`。使用 UFW 时，`apply --dry-run` 预览会列出 exclusive 模式将运行的 `ufw --force reset` 和 `ufw default` 策略命令。

## 预览和应用

```sh
mise bootstrap firewall status            # backend, boot unit, policy, and each rule
mise bootstrap firewall status --json     # the same, as JSON
mise bootstrap firewall status --missing  # exit 1 if anything would change
mise bootstrap firewall apply --dry-run   # print the backend commands
mise bootstrap firewall apply             # apply after a confirmation prompt
mise bootstrap firewall apply --yes       # apply without prompting
```

plan 描述 mise 将执行的变更，不会检查服务是否可访问。mise 的规则只过滤进出主机本身的流量。转发流量（例如连接到 Docker 为容器发布的端口）不会经过这些规则；主机上的其他防火墙工具仍可能拦截或放行流量。请从使用各服务的网络测试其可达性。

## 参考

| 键                 | 可用值                                                        | 默认值      |
| ------------------ | ------------------------------------------------------------- | ----------- |
| `backend`          | `"auto"`, `"nftables"`, `"firewalld"`, `"ufw"`                | `"auto"`    |
| `state`            | `"enabled"`、`"disabled"`、`"absent"`                        | `"enabled"` |
| `default_incoming` | `"allow"`、`"deny"`、`"reject"`                             | `"deny"`    |
| `default_outgoing` | `"allow"`、`"deny"`、`"reject"`                             | `"allow"`   |
| `exclusive`        | `true` 会删除本配置未声明的 mise 规则                         | `false`     |
| `allow_lockout`    | `true` 会跳过 [SSH 锁定保护检查](#ssh-lockout-protection)      | `false`     |
| `rules`            | [规则](#write-rules)数组                                       | `[]`        |

### 权限

在 Linux 上，管理防火墙需要 root 权限，读取当前状态也是如此。当前用户不是 root 时，mise 会针对 `status`、`plan` 和 `apply`，通过 `sudo` 运行防火墙辅助程序，并从标准输入传入计划，全程不经过 Shell。设置 [`system_packages.sudo = false`](/configuration/settings.html#system_packages.sudo) 可禁止提权。mise 会在 `/var/lib/mise/bootstrap/firewall.json` 记录已应用的配置。

## macOS 应用程序防火墙 {#macos}

`[bootstrap.macos.firewall]` 可以开关 macOS 应用程序防火墙、配置其选项，以及允许或阻止各个应用程序的传入连接。mise 通过 `/usr/libexec/ApplicationFirewall/socketfilterfw` 应用配置。

```toml
[bootstrap.macos.firewall]
state = "enabled"
stealth_mode = true
allow_signed_downloaded = false

[bootstrap.macos.firewall.apps]
"/opt/homebrew/bin/node" = "allow"
"/Applications/Example.app" = "block"
"/Applications/Old.app" = "absent"
```

同样可使用 `mise bootstrap firewall status` 和 `mise bootstrap firewall apply` 管理该防火墙。若运行完整的 `mise bootstrap`，它会在与 Linux 防火墙相同的步骤应用。

| 键 | 取值 | 默认值 | `socketfilterfw` 选项 |
| ------------------------- | --------------------------------------- | ------------- | ------------------------------------------------- |
| `state`                   | `"enabled"`, `"disabled"`               | `"enabled"`   | `--setglobalstate`                                |
| `block_all` | `true`、`false` | 保持原值 | `--setblockall` |
| `stealth_mode` | `true`、`false` | 保持原值 | `--setstealthmode` |
| `allow_signed` | `true`、`false` | 保持原值 | `--setallowsigned` |
| `allow_signed_downloaded` | `true`、`false` | 保持原值 | `--setallowsignedapp` |
| `allow_lockout` | `true` 跳过 SSH 检查 | `false` | |
| `apps` | 路径 → `"allow"`、`"block"`、`"absent"` | `{}` | `--add`、`--unblockapp`、`--blockapp`、`--remove` |

- `allow_signed` 允许内置的已签名软件接收入站连接，例如 macOS 自带的服务。`allow_signed_downloaded` 对已下载且签名有效的软件执行同样的操作。较旧的 macOS 只会报告一项已签名软件设置；由于 mise 无法读取 `allow_signed_downloaded`，它会保留该项的原值。
- `stealth_mode` 让 Mac 忽略 ping 和发往关闭端口的连接请求。
- `apps` 中的每个键都是应用程序包或可执行文件的绝对路径；`~/` 代表你的主目录。如果应用尚未列出，`"allow"` 和 `"block"` 会将其添加到防火墙列表；`"absent"` 会移除它。

mise 从 `socketfilterfw` 读回所有信息，因此不保存应用记录。与 Linux 一样，声明此节会开启防火墙，除非你设置 `state = "disabled"`。合并后的配置未指定的其他选项和未列出的应用均保持原状。

`state` 是例外。合并后的配置省略该键时，默认值为 `"enabled"`，因此删除唯一一处 `state = "disabled"` 后，下次应用会开启防火墙。删除本地配置中的一行也可能让继承的配置值重新生效。多个配置文件声明 `[bootstrap.macos.firewall]` 时，每个键都以最接近当前目录的值为准，`apps` 则按路径合并。

变更顺序可以避免防火墙阻止你已允许的应用程序：mise 先添加和解除阻止应用程序，再设置选项，最后开启防火墙。若要关闭防火墙，则先执行关闭操作。

### 远程登录（SSH） {#macos-ssh}

防火墙开启时，允许内置已签名软件即可继续使用远程登录，这是 macOS 的默认设置。开启远程登录后，macOS 也会将 `/usr/libexec/sshd-keygen-wrapper` 列为允许项。以下三项设置仍可能中断 SSH：

- `block_all = true` 会阻止传入连接，DHCP 和 Bonjour 等基本互联网服务除外。无论 `apps` 允许哪些应用，这也会阻止远程登录。
- `allow_signed = false` 会取消对 sshd 的自动放行。
- 在 `apps` 中阻止或移除 `/usr/sbin/sshd`、`/usr/libexec/sshd-keygen-wrapper` 或 `/usr/libexec/sshd-session`。

mise 根据 `SSH_CONNECTION` 或 `sshd` 父进程识别 SSH 会话。通过 SSH 运行或无法判断是否使用 SSH 时，mise 会拒绝上述三项设置中的任何一项，除非设置了 `state = "disabled"` 或 `allow_lockout = true`。防火墙当前关闭时，mise 还会检查开启后将从 Mac 继承的设置。因此，若已设置阻止全部连接，即使配置只有 `state = "enabled"` 也会被拒绝。

设置 `state = "disabled"` 时，应用会先关闭防火墙并确认已关闭，再进行其他更改。如果某项更改重新开启防火墙，还会再次将其关闭。即使设置了 `state = "disabled"`，只要应用时需要开启阻止全部连接，`block_all = true` 仍会被拒绝，因为在较旧的 macOS 上，这一设置会重新开启防火墙（已经开启阻止全部连接的 Mac 可通过检查）。旧版 macOS 还会在关闭防火墙时清除阻止全部连接的设置，因此 `block_all = true` 与 `state = "disabled"` 无法同时生效，应用时会报告这一情况。

无论路径写法如何，都会识别 sshd，例如 `/usr/libexec/./sshd-keygen-wrapper` 或指向它的符号链接。如果防火墙按符号链接的目标列出某个应用（例如 Cellar 中的 Homebrew 可执行文件），也能匹配 `apps` 中的符号链接路径。应用路径不能包含 `..`。

当 `apps` 也允许 `/usr/libexec/sshd-keygen-wrapper` 时，可以设置 `allow_signed = false`：

```toml
[bootstrap.macos.firewall]
allow_signed = false

[bootstrap.macos.firewall.apps]
"/usr/libexec/sshd-keygen-wrapper" = "allow"
```

`apply` 会先变更应用程序规则，并回读验证。如果有一项未生效，它会在更改 `allow_signed` 或 `block_all` 之前停止，避免在未能成功放行 sshd 时关闭原本允许 SSH 访问的设置。

与 [Linux](#ssh-lockout-protection) 一样，只读命令会将防火墙报告为 `unknown` 并说明原因，试运行则会给出警告。请仅在能使用 Mac 自带的键盘或不依赖网络的管理工具访问它时，为 `block_all` 配置 `allow_lockout = true`。

### macOS 上的权限 {#privileges-on-macos}

`status` 和 `apply --dry-run` 无需 `sudo` 即可读取防火墙设置，因为任何用户都能通过 `socketfilterfw` 查看设置。`apply` 通过 `sudo` 以 root 身份执行变更，再读回防火墙设置；若设置无法更改，例如防火墙由配置描述文件管理，就会报错。标记为 `"allow"` 或 `"block"` 的应用在运行 `apply` 时必须已存在，因此请在同一次 `mise bootstrap` 中提前安装。规则标记为 `"absent"` 时无需应用程序存在，因此也能移除已卸载应用的规则。

## 其他平台 {#other-platforms}

Linux 防火墙仅在 Linux 上运行，应用程序防火墙仅在 macOS 上运行。在其他平台上，`mise bootstrap` 和 `mise bootstrap plan` 会跳过相应配置段，并警告 `ignoring [bootstrap.linux.firewall] on non-Linux host` 或 `ignoring [bootstrap.macos.firewall] on non-macOS host`。在只声明了 `[bootstrap.linux.firewall]` 的 Mac 上，或声明了任一防火墙配置段的 Windows 上，`mise bootstrap firewall apply` 会失败。如果没有防火墙配置段，则会报告未配置初始化防火墙，并成功退出。

mise 在所有平台上都会解析这两个配置段。例如，`backend = "iptables"` 这样的无效值在加载该配置的 Mac 上也会报错，与应用该配置的 Linux 机器一样。

要避免警告，请将各配置段放在只有对应平台才会加载的配置中，例如仅由这些机器选用的[机器模块](/bootstrap/modules.html)，或启用[平台环境](/configuration/environments.html#platform-environments)后的 `mise.linux.toml` 或 `mise.macos.toml` 文件。

## 故障排查

| 问题                                                        | 处理方法                                                                                                                                        |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| "refusing firewall default incoming deny over SSH"          | 添加一条覆盖客户端地址和 SSH 端口的入站 TCP 规则，或参阅[锁定保护](#ssh-lockout-protection)                                              |
| "firewall backend 'ufw' requires command 'ufw'"             | 安装该后端，或使用 `backend = "auto"`                                                                                                         |
| 规则报错 "select backend"                                   | 该规则使用了后端不支持的 `limit`、`interface` 或协议；请修改规则或更换后端                                                                    |
| 策略拒绝流量，但容器端口仍可访问                            | Docker 会绕过这些规则转发已发布端口；请在 Compose 文件中将端口发布到 `127.0.0.1`，或通过 Docker 限制访问                                    |
| Mac 上提示「only supported on Linux」 | `[bootstrap.linux.firewall]` 只适用于 Linux；在 Mac 上请使用 [`[bootstrap.macos.firewall]`](#macos)。参见[其他平台](#other-platforms) |
| 「refusing [bootstrap.macos.firewall] over SSH」 | 这些设置会阻止远程登录；参见[远程登录](#macos-ssh) |
| 「the Application Firewall did not take these changes」 | 防火墙可能由配置描述文件管理；请通过该描述文件修改 |

## 另请参阅

- [引导配置](/bootstrap.html#how-it-runs)：查看防火墙在执行顺序中的位置。
- [Docker Compose 项目](/bootstrap/compose.html)：了解如何暴露防火墙允许访问的服务。
