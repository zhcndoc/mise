---
description: "只声明一次初始化条目并按项应用，数量或列表取自主机清单中的 vars。"
---

# 重复条目

有些机器需要多份相同配置：每个槽位一个 CI 运行器、每个客户一个站点，或每个 CPU 一个工作进程。`[bootstrap.repeat.<name>]` 只声明一次条目，`for_each` 指定创建多少份。每份配置的键和字符串都是可以读取 <code v-pre>{{ repeat.item }}</code> 和 <code v-pre>{{ repeat.index }}</code> 的[模板](/bootstrap.html#templates)，因此每份配置都有自己的名称、路径和值。

这里一台 Mac mini 运行三个 GitHub Actions 运行器，另一台运行两个。数量在各主机的[清单 `vars`](/bootstrap/remote.html#per-host-values)中指定，每个运行器都有自己的工作目录和 LaunchDaemon：

```toml
[bootstrap.remote.hosts.mini-1]
host = "mini-1.lan"
vars = { runners = 3 }

[bootstrap.remote.hosts.mini-2]
host = "mini-2.lan"
vars = { runners = 2 }

[bootstrap.repeat.runners]
for_each = "{{ bootstrap.host.vars.runners | default(value=1) }}"

[bootstrap.repeat.runners.directories."/opt/mise-ci/actions-runner{% if repeat.index > 0 %}-{{ repeat.item }}{% endif %}"]
owner = "mise-ci"
group = "mise-ci"
mode = "0755"

[bootstrap.repeat.runners.macos.launchd.daemons."ci.actions-runner{% if repeat.index > 0 %}-{{ repeat.item }}{% endif %}"]
user = "mise-ci"
group = "mise-ci"
program = "/opt/mise-ci/actions-runner{% if repeat.index > 0 %}-{{ repeat.item }}{% endif %}/run.sh"
working_directory = "/opt/mise-ci/actions-runner{% if repeat.index > 0 %}-{{ repeat.item }}{% endif %}"
environment = { HOME = "/opt/mise-ci/home{% if repeat.index > 0 %}-{{ repeat.item }}{% endif %}" }
run_at_load = true
keep_alive = true
requires_paths = ["/opt/mise-ci/actions-runner{% if repeat.index > 0 %}-{{ repeat.item }}{% endif %}/.runner"]
```

`mise bootstrap remote mini-1` 声明目录 `/opt/mise-ci/actions-runner`、`actions-runner-2`、`actions-runner-3`，以及守护进程 `dev.mise.ci.actions-runner`、`-2`、`-3`。`mini-2` 获得各自的前两项。本地 `mise bootstrap` 没有清单 `vars`，因此 `default` 会给它分配一个运行器。

## `for_each`

| 值 | 条目 |
| ----------------- | --------------------------------------------------------- |
| 数字 N | 从 `1` 到 `N`；`0` 不声明任何条目 |
| 数组 | 每个元素，可以是字符串、数字或表 |
| 模板字符串 | 渲染得到的值：整数或 JSON 数组 |

读取列表的模板通过 `json_encode()` 渲染，以便 mise 读回各项：

```toml
[bootstrap.remote.hosts.web-1]
host = "web-1.lan"
vars = { sites = [{ name = "shop", port = 8001 }, { name = "blog", port = 8002 }] }

[bootstrap.repeat.sites]
for_each = "{{ bootstrap.host.vars.sites | default(value=[]) | json_encode() }}"

[bootstrap.repeat.sites.files."/etc/nginx/sites-enabled/{{ repeat.item.name }}.conf"]
owner = "root"
mode = "0644"
template = true
content = """
server {
  listen {{ repeat.item.port }};
  server_name {{ repeat.item.name }}.example.com;
}
"""
```

`for_each` 为必填项。若要声明零份副本，请让它渲染出 `0` 或 `[]`；模板完全没有输出时会报错。每个块最多展开成 1000 份。

## 每份配置可使用的值 {#what-a-copy-can-use}

| 值 | 含义 |
| ------------------------------------- | ----------------------------------------------------------------- |
| <code v-pre>{{ repeat.item }}</code> | 当前项：指定数量时为 `1`、`2` 等，否则为数组元素 |
| <code v-pre>{{ repeat.index }}</code> | 当前项的位置，从 `0` 开始 |
| <code v-pre>{{ repeat.name }}</code> | 配置块名称，例如 `runners` |

初始化模板的其余上下文也可用，包括 <code v-pre>{{ bootstrap.host }}</code>、`vars`、`env` 和 <code v-pre>{{ config_root }}</code>。`exec()` 不可用：与单元和代理的值一样，副本在 `status`、`plan` 和 `--dry-run` 中以相同方式渲染，无需执行命令。

mise 会渲染副本中的每个键和字符串，包括原配置段本会按原样使用的键和值，例如目录路径或用户名。文件的 `content` 和 `block` 除外，仍遵守 [`template = true`](/bootstrap/files.html#render-content-as-a-template) 规则，因此除非启用模板，否则其中字面形式的 <code v-pre>{{ ... }}</code> 会按原样保留。设置 `template = true` 后，它们在应用文件时渲染，可以使用 `repeat`、`target` 和 `secret()`。必须为数字或布尔值的字段（例如用户的 `uid`）不能来自模板。

## 配置块可包含的配置段 {#sections-a-block-can-hold}

一个块可以声明下列配置段的条目，使用与对应配置段相同的键写入该块：

| 块中的写法 | 展开为 |
| ---------------------------------- | ----------------------------------------------------------------------- |
| `files`, `directories`             | [`[bootstrap.files]`, `[bootstrap.directories]`](/bootstrap/files.html) |
| `users`, `groups`                  | [`[bootstrap.users]`, `[bootstrap.groups]`](/bootstrap/accounts.html)   |
| `tools`                            | [`[bootstrap.tools]`](/bootstrap/account-tools.html)                    |
| `services`                         | [`[bootstrap.services]`](/bootstrap/services.html)                      |
| `compose`                          | [`[bootstrap.compose]`](/bootstrap/compose.html)                        |
| `repos`                            | [`[bootstrap.repos]`](/bootstrap/repos.html)                            |
| `macos.launchd.agents`, `.daemons` | [`[bootstrap.macos.launchd]`](/bootstrap/launchd.html)                  |
| `linux.systemd.units`              | [`[bootstrap.linux.systemd.units]`](/bootstrap/systemd.html)            |

## 副本的处理方式 {#how-copies-behave}

mise 在其他操作读取配置之前，先将块展开为声明该块的文件中的普通条目。`status`、`plan`、`apply`、[最近应用记录](/bootstrap.html#last-applied)以及跨配置文件合并时，会像处理手写条目一样处理副本：

- 较接近项目的配置文件会覆盖同键副本，方式与覆盖其他条目相同。
- 在块外写入的条目优先于同键副本，mise 会对该副本发出警告。
- [被包含的配置](/configuration.html#include)中的块即使与包含它的文件中的块同名，也会与后者分别展开。被包含的块仅补充包含方文件没有声明的键。
- 每个副本都需要自己的键。如果键不随条目变化，例如每个运行器都共用一个日志目录，就会报错；请在块外声明该键。
- 减少数量相当于从文件中删除不再存在的副本。mise 停止管理这些副本，并像处理任何已删除的条目一样，保留它们创建的内容。请自行清理；如果对应配置段支持 `state = "absent"`，也可以在减少数量之前先将它们声明为不存在。
- 无法展开的块会导致 `mise bootstrap`、`mise bootstrap plan` 和 `mise bootstrap status` 在更改或报告任何内容之前失败。这包括无法渲染的 `for_each`、键或字符串，缺失或未渲染为数字或列表的 `for_each`，以及无效的副本条目。错误会列出配置块、所在的文件和模板错误。`mise bootstrap files apply` 等只处理一部分的子命令会发出警告并跳过该块。

## 另请参阅 {#see-also}

- [远程主机](/bootstrap/remote.html#per-host-values)介绍了清单中的 `vars`。
- [模板](/bootstrap.html#templates)介绍了初始化时渲染的内容及所用的上下文。
