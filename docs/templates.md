---
description: "使用 Tera 模板渲染配置值，了解 mise.toml、任务和 .miserc.toml 中可用的变量、函数、过滤器和测试。"
socialDescription: "在 mise 配置中使用 Tera 模板提供的变量、函数、过滤器和测试。"
---

# Tera 模板 {#tera-templates}

mise 会在配置值中渲染 [Tera](https://keats.github.io/tera/) 模板，因此值可以来自项目目录、环境变量、[`[vars]`](/configuration/vars.html) 或命令输出。这类字符串模板不同于通过 `extends` 共享任务定义的[任务模板](/tasks/templates.html)。

## 模板渲染位置 {#where-templates-are-rendered}

| 文件或配置段                                                  | 渲染内容                                                                                                                                                        | 额外上下文                                                      |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `mise.toml`                                                 | String values in most sections, such as `[env]`, `[tools]`, `[vars]`, `[hooks]`, and `[plugins]`. Keys are not rendered, and the file must be valid TOML first. | `config_source`                                               |
| `[settings]`                                                | 仅支持 `dotfiles.root`、`write_targets` 路径，以及 `age` 密钥和身份文件；详见[设置模板](#settings-templates) | 与 `.miserc.toml` 一样，受限 |
| `[bootstrap]`                                               | Some values only; see [bootstrap templates](/bootstrap.html#templates)                                                                                          | None                                                          |
| Task fields, such as `run`                                  | When the task runs                                                                                                                                              | `usage`, `tools`, [`task_source_files()`](#task-source-files) |
| [Dotfiles](/dotfiles/managed.html) with `mode = "template"` | The source file's content                                                                                                                                       | See the dotfiles page                                         |
| `.tool-versions`                                            | The whole file                                                                                                                                                  | `config_source`                                               |
| `.miserc.toml`                                              | The whole file, before it is parsed                                                                                                                             | Limited; see [below](#miserc-template-support)                |

When `mise use`, `mise unuse` or `mise upgrade --bump` edits a `.tool-versions` that has templates,
the lines it does not change are written back with their templates, including a template line that
renders to a comment or to nothing, which stays when the tool above it is removed. On the line it
changes, a version it keeps stays as written and a new version replaces the templated ones. mise
asks you to edit the file by hand instead when the line's tool name is a template, or when a kept
version may come from a template: a template renders to several versions or joins a version
written next to it (<span v-pre>`2 {{- ... }}`</span>), or the line has more than one template. A
`.tool-versions` with a template tag (<span v-pre>`{% ... %}`</span>, <span v-pre>`{# ... #}`</span>),
with a <span v-pre>`{{ ... }}`</span> or a value that spans lines, or with a
<span v-pre>`{{- ... }}`</span> that starts a line or a <span v-pre>`{{ ... -}}`</span> that ends
one, is not written at all.

## 示例 {#example}

```toml [mise.toml]
[env]
PROJECT_NAME = "{{ config_root | basename }}"
TERRAFORM_VERSION = "1.9"

[tools]
# an [env] value defined above
terraform = "{{ env.TERRAFORM_VERSION }}"
# NODE_VERSION from your shell, or 24 when it is unset
node = "{{ env.NODE_VERSION | default(value='24') }}"
```

在名为 `myproj` 的项目目录中，`mise env` 会包含 `export PROJECT_NAME=myproj`。在项目内构造路径时请使用 `config_root`：即使从子目录运行 mise，它仍指向项目根目录；`cwd` 则指向运行 mise 时所在的目录。

## 语法 {#syntax}

模板使用 Tera v2 语法，有三种定界符：

- <span v-pre>`{{ ... }}`</span> 表达式
- <span v-pre>`{% ... %}`</span> 语句，例如 `if` 和 `for`
- <span v-pre>`{# ... #}`</span> 注释

使用 `raw` 块可避免定界符被渲染：

<div v-pre>

```text
{% raw %}
  Hello {{ name }}
{% endraw %}
```

</div>

渲染结果为 <span v-pre>`Hello {{ name }}`</span>。

| 类型             | 语法                                                                      | 示例                                                  |
| ---------------- | ------------------------------------------------------------------------ | ----------------------------------------------------- |
| 字面量           | `''`、`""` 或反引号括起的字符串；数字；`true`、`false`；`[lists]` | <span v-pre>`{{ ["a", "b"] }}`</span>                 |
| 属性访问         | `a.b`、`a["b"]`                                                         | <span v-pre>`{{ env.HOME }}`</span>                   |
| 数学运算         | `+ - * / %`                                                              | <span v-pre>`{{ (num_cpus() \| int) * 2 }}`</span>    |
| 比较             | `== != < <= > >=`                                                        | <span v-pre>`{{ os() == "linux" }}`</span>            |
| 逻辑             | `and or not`                                                             | <span v-pre>`{{ a and not b }}`</span>                |
| 拼接             | `~`                                                                      | <span v-pre>`{{ config_root ~ "/bin" }}`</span>       |
| 成员判断         | `in`                                                                     | <span v-pre>`{{ os() in ["linux", "macos"] }}`</span> |

Apply a filter with `|`, as in <span v-pre>`{{ name | lower }}`</span>. Call a
function with named arguments, as in
<span v-pre>`{{ exec(command="date") }}`</span>. Check a value with `is`, as in
<span v-pre>`{% if path is dir %}`</span>. Filters can be chained. See Tera's
[expressions](https://keats.github.io/tera/#expressions) and
[control structures](https://keats.github.io/tera/#control-structures) for the
full syntax.

Tera v2 还支持切片（`parts[0:2]`、`parts[-1]`）、展开（`[first, ...rest]`、`{...base, "key": value}`）、列表推导式（`[t.name for t in tools if t.active]`）、可选链（`env?.NODE_ENV or "development"`）和条件表达式（`"prod" if release else "dev"`）。

## 变量 {#variables}

| 变量                                                                     | 值                                                                                                                                                                                                             | 可用位置                                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `env`                                                                  | Environment variables: the environment mise started with, plus `[env]` values resolved so far                                                                                                                 | Everywhere                                                                       |
| `vars`                                                                 | [Config variables](/configuration/vars.html)                                                                                                                                                                  | `mise.toml` and tasks                                                            |
| `cwd`                                                                  | The directory mise runs in                                                                                                                                                                                    | Everywhere                                                                       |
| `config_root`                                                          | The [config root](/configuration.html#config-root) of the file: the project directory, even for `.config/mise.toml`. In `[bootstrap.files]` content templates, the directory that contains the declaring file | Everywhere                                                                       |
| `config_source`                                                        | Absolute path of the config file the template is in, as reached; symlinks are not resolved                                                                                                                    | `mise.toml` values, `.tool-versions`, `[env]` directives, and a task's own `env` |
| `mise_bin`                                                             | Path of the running mise executable                                                                                                                                                                           | Everywhere except `.miserc.toml`                                                 |
| `mise_pid`                                                             | Process ID of the running mise                                                                                                                                                                                | Everywhere except `.miserc.toml`                                                 |
| `mise_env`                                                             | List of the [config environments](/configuration/environments.html) you selected. Undefined when none is selected, so check it with <span v-pre>`{% if mise_env is defined %}`</span>                         | Everywhere except `.miserc.toml`                                                 |
| `xdg_cache_home`, `xdg_config_home`, `xdg_data_home`, `xdg_state_home` | XDG base directories                                                                                                                                                                                          | Everywhere                                                                       |
| `mise_config_dir`                                                      | mise 解析出的配置目录：优先使用 `MISE_CONFIG_DIR`，否则为 `xdg_config_home` + `/mise` | 所有位置 |
| `system_brew_prefix`                                                   | The prefix of mise's built-in [Homebrew support](/bootstrap/packages/brew.html): `/opt/homebrew` on macOS, `/home/linuxbrew/.linuxbrew` elsewhere                                                             | Everywhere                                                                       |
| `tools`                                                                | Active tools that are installed (see below)                                                                                                                                                                   | Tasks, and `[env]` directives with `tools = true`                                |
| `usage`                                                                | Parsed task arguments; see [Task arguments](#task-arguments)                                                                                                                                                  | Task `run` scripts                                                               |

Task fields other than `env`, such as `run` and `dir`, and file task headers
have `config_root` but not `config_source`.

`config_source` lets a shared config symlinked into `conf.d` add its own `bin`
directory to `PATH`:

```toml
[env]
_.path = "{{ config_source | canonicalize | dirname }}/bin"
```

省略 `canonicalize` 后，得到的是访问该文件时经过的目录，而不是文件实际所在目录。

`tools` 会将每个当前启用的工具映射到其已安装的活动版本。映射键既包含配置中使用的名称（例如 `npm:prettier`），也包含该工具在后端中的名称（例如 `prettier`）。已安装但未选中，或已选中但尚未安装的版本都不会列入其中。

- 只有一个活动版本时：`tools.node.version` 是解析后的版本，例如 `"24.1.0"`；`tools.node.path` 是安装路径。
- 同时启用多个版本时，例如 `python = ["3.14", "3.13"]`，值是一个列表，可通过 `tools.python[0].version`、`tools.python[1].path` 等访问。

## 函数 {#functions}

`[]` 表示可选参数。

| 函数                                                      | 返回值  | 说明                                                                                                                                                                                                                                                  |
| --------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exec(command, [cache_key], [cache_duration])`            | 字符串  | 使用默认内联 shell 运行 `command`，并返回去掉末尾换行符的输出。参见 [`exec()`](#exec)。                                                                                                                                                                   |
| `read_file(path)`                                         | 字符串  | 返回文件内容。相对路径以模板所在目录为基准，而不是 `cwd`；参见 [`exec()`](#exec)。                                                                                                                                                                      |
| `read_json(path)`                                         | 任意    | 读取并解析 JSON 文件。参见 [`read_json()`](#read-structured)。                                                                                                                                                                                          |
| `read_yaml(path)`                                         | 任意    | 读取并解析 YAML 文件。参见 [`read_json()`](#read-structured)。                                                                                                                                                                                          |
| `read_toml(path)`                                         | 任意    | 读取并解析 TOML 文件。参见 [`read_json()`](#read-structured)。                                                                                                                                                                                          |
| `get_env(name, [default])` | string | 返回 mise 启动时环境中的变量。变量未设置时返回 `default`，如果未提供 `default` 则报错。空值会原样返回。它无法读取 `[env]` 中的值，建议使用 <span v-pre>`{{ env.NAME \| default(value="...") }}`</span>。 |
| `arch([x64=...], [arm64=...])`                            | 字符串  | 返回 CPU 架构：`x64`、`arm64` 或其他 Rust 架构名称。可传入以架构命名的关键字来重命名，例如 <span v-pre>`{{ arch(x64="amd64", arm64="aarch64") }}`</span>。                                                                                          |
| `os([linux=...], [macos=...], [windows=...])`             | 字符串  | 返回操作系统：`linux`、`macos` 或 `windows`。可用关键字重命名，例如 <span v-pre>`{{ os(macos="darwin") }}`</span>。                                                                                                                                     |
| `os_family()`                                             | 字符串  | 返回 `unix` 或 `windows`。                                                                                                                                                                                                                             |
| `libc([gnu=...], [musl=...])`                             | 字符串  | 返回宿主机的 C 库：`musl` 或 `gnu`。只有 Linux 提供 musl 构建；[`libc`](/configuration/settings.html#libc) 设置会覆盖自动检测。可用关键字重命名，例如 <span v-pre>`{{ libc(gnu="", musl="-musl") }}`</span>。 |
| `avx2([yes=...], [no=...])`                               | 字符串  | 返回宿主机 CPU 是否支持 AVX2：`yes` 或 `no`。除 x86-64 外的 CPU 都返回 `yes`。可用关键字重命名，例如 <span v-pre>`{{ avx2(yes="", no="-baseline") }}`</span>。                                                                         |
| `num_cpus()`                                              | 字符串  | 返回 CPU 数量。需要进行算术运算时可使用 <span v-pre>`{{ (num_cpus() \| int) * 2 }}`</span>。                                                                                                                                                           |
| `choice(n, alphabet)`                                     | 字符串  | 从 `alphabet` 中随机选取 `n` 个字符。`choice(n=64, alphabet="0123456789abcdef")` 会生成随机的 64 位十六进制字符串。                                                                                                                                    |
| `haiku([words], [separator], [digits])`                   | 字符串  | 生成易读的随机名称，例如 `blazing-shadow-46`。默认使用 2 个单词、`-` 分隔符和 2 位数字。                                                                                                                                                                |
| `now([timezone])`                                         | 字符串  | 返回当前日期和时间。默认时区为 UTC，也可使用 `America/New_York` 等 IANA 时区名称。使用 `date` 格式化：<span v-pre>`{{ now() \| date(format="%Y") }}`</span>。                                                                                          |
| `get_random(start, end, [seed])`                          | 数值    | 返回指定范围内的随机整数。设置 `seed` 后结果可重复。                                                                                                                                                                                                     |
| `range(end, [start], [step_by])`                          | 列表    | 返回从 `start`（默认为 0）开始、到 `end` 之前为止的整数，可指定步长。                                                                                                                                                                                |
| `throw(message)`                                          | 无      | 停止渲染并报错。                                                                                                                                                                                                                                      |
| [`task_source_files([only_changed])`](#task-source-files) | 列表    | 返回任务的源文件。仅限任务中使用。                                                                                                                                                                                                                    |

### exec() 与 read_file() {#exec}

`exec()` 的运行目录和相对 `read_file()` 路径的起点，都是含有模板的配置文件所在目录。对于 `.config/mise.toml`，该目录是 `.config/`，不是项目根目录。在任务运行脚本中，使用的是任务工作目录（它的 `dir`，默认为配置根目录）。始终不使用启动 mise 时所在的目录。在 `[env]` 中，`exec()` 还能看到更早的 `[env]` 条目设置的变量；在其他位置，它只能看到启动 mise 时的环境，不包括 mise 自身做出的改动。因此，`mise activate` 或 `mise exec` 放入 `PATH` 的工具和 Shim 在此不可用；要调用来自 `[tools]` 的工具，请使用 `mise exec -- <command>`。[`[dotfiles]`](/dotfiles/content.html#templates) 中的模板例外，可在 `PATH` 上找到已安装的工具。

```toml
[env]
GIT_SHA = "{{ exec(command='git rev-parse --short HEAD') }}"
VERSION = "{{ read_file(path='VERSION') | trim }}"
```

传入 `cache_key` 或 `cache_duration` 可将输出缓存到 `MISE_CACHE_DIR`。缓存键由命令、执行目录和 `cache_key` 组成，因此更改 `cache_key` 会重新运行命令。`cache_duration`（例如 `"1h"` 或 `"1d"`）会使缓存输出在指定时间后过期。省略时，mise 会复用输出，直到缓存被清除。缓存输出不加密。在 Unix 上，mise 将其保存在仅当前用户可读取的目录中：

```toml
[env]
AWS_ACCOUNT_ID = "{{ exec(command='aws sts get-caller-identity --query Account --output text', cache_key='aws-account', cache_duration='1d') }}"
```

两个函数都需要[受信任](/security.html#configuration-trust)的配置。在[安全模式](/security.html#safe-mode)（`MISE_SAFE=1`）下，调用它们会报错，两者也都不能用于 `.miserc.toml`。安全模式还会拒绝 `get_env()` 及 `hash_file`、`file_size`、`last_modified` 和 `worktree_slot` 过滤器。在全局和系统配置文件之外，`env` 和 `vars` 均为空。

::: warning
每次渲染模板时都会运行 `exec()`，包括使用 `--dry-run` 时。因此只能用它运行没有副作用的命令。
`mise bootstrap --dry-run` 会禁用 `[bootstrap.hooks]` 命令中的 `exec()`；如果钩子命令调用了 `exec()`，预览会因 `exec() is disabled during dry run` 而中止。配置加载时仍会渲染 `[vars]` 和 `[env]`，因此其中的 `exec()` 即使在 `--dry-run` 下也会运行。
:::

### read_json()、read_yaml() 和 read_toml() {#read-structured}

这些函数会读取并解析文件，让模板可以使用文件中已有的值，而不必在 `mise.toml` 中重复定义。相对路径与 `read_file()` 相同，以配置文件所在目录为基准。

可通过 `["key"]` 和 `[0]` 访问解析结果：

```toml
[tools]
node = "{{ read_json(path='package.json')['volta']['node'] }}"
pnpm = "{{ read_json(path='package.json')['packageManager'] | split(pat='@') | last }}"
pulumi = "{{ read_yaml(path='Pulumi.yaml')['requiredPulumiVersion'] }}"
mytool = "{{ read_toml(path='pyproject.toml')['tool']['mytool']['version'] }}"
```

Tera does not parse `.key` straight after a call. To read several values from one
file, bind the result with `set` first, where `.key` works:
<span v-pre>`{% set pkg = read_json(path='package.json') %}{{ pkg.volta.node }}`</span>.

- A file that cannot be read or parsed fails with an error naming the function
  and the file.
- A key that is not there is an error. Add
  <span v-pre>`| default(value="...")`</span> for a fallback.
- TOML dates and times are strings.
- YAML 的布尔值规则与 mise 的其他 YAML 读取方式相同：只有 `true` 和 `false` 会识别为布尔值，因此 `yes` 和 `on` 仍是字符串。未加引号的数字（例如 `3.270`）会解析为数字并显示为 `3.27`，因此应在文件中将版本号加上引号。

与 `read_file()` 一样，这些函数需要[受信任](/security.html#configuration-trust)的配置，在[安全模式](/security.html#safe-mode)下会被禁用，且不能用于 `.miserc.toml`。

## 过滤器 {#filters}

`[]` 表示可选参数。Tera 自带的过滤器也可用；参见 [Tera 文档](https://keats.github.io/tera/#built-in-filters)。

### 字符串 {#string-manipulation}

| 过滤器                              | 说明                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `quote`                                                                                            | 为 POSIX shell 中的字符串添加引号。字符串中的单引号使用 `'\''` 形式，因此 `it's` 会变成 `'it'\''s'`。                                                                                                  |
| `lower`、`upper`                                                                                   | 转换为小写或大写                                                                                                                                                                                       |
| `capitalize`                                                                                       | 首字母大写，其余字母小写                                                                                                                                                                               |
| `title`                                                                                            | 将每个单词首字母大写：`"foo bar"` 会变成 `Foo Bar`                                                                                                                                                     |
| `replace(from, to)`                                                                                | 将所有 `from` 替换为 `to`                                                                                                                                                                              |
| `trim([pat])`、`trim_start([pat])`、`trim_end([pat])`                                                      | 删除两端、开头或末尾的空白字符或 `pat`：<span v-pre>`{{ "v1.2.3" \| trim_start(pat="v") }}`</span> 会得到 `1.2.3`                                                                                 |
| `truncate(length, [end])`                                                                          | 将字符串截断至 `length` 个字符，并在末尾添加 `end`（默认为 `…`）                                                                                                                                       |
| `split(pat)`                                                                                       | Splits a string into a list                                                                                                                                                                            |
| `regex_replace(pattern, rep)`                                                                      | 替换匹配正则表达式的内容                                                                                                                                                                               |
| `default(value, [boolean])`                                                                        | 输入未定义时返回 `value`。输入已定义但为空或为 false 时会保留原值；传入 `boolean=true` 后除外，例如 <span v-pre>`{{ env.NAME \| default(value="x", boolean=true) }}`</span>。 |
| `kebabcase`、`lowercamelcase`、`uppercamelcase`、`snakecase`、`shoutysnakecase`、`shoutykebabcase` | 转换命名格式：`kebab-case`、`lowerCamelCase`、`UpperCamelCase`、`snake_case`、`SHOUTY_SNAKE_CASE`、`SHOUTY-KEBAB-CASE`                                                                                |
| `slug`、`slugify`                                                                                  | 将字符串转换为适合 URL 的 slug                                                                                                                                                                         |
| `urlencode`、`urlencode_strict`                                                                    | 对字符串进行 URL 百分号编码；`urlencode_strict` 会编码所有非字母数字字符                                                                                                                                 |
| `b64_encode([url_safe], [padded])`、`b64_decode([url_safe])`                                        | 编码或解码 Base64                                                                                                                                                                                      |
| `striptags`、`spaceless`                                                                            | 删除 HTML 标签，或删除 HTML 标签之间的空白字符                                                                                                                                                         |

`quote` 始终针对 POSIX shell 添加引号，不适用于 PowerShell 或 cmd。唯一例外是在 Windows 上运行的[守护进程](/daemons.html) `run` 命令：pitchfork 使用 `cmd /C` 运行它，因此此处的 `quote` 会按 cmd 规则添加引号。

将模板值插入 shell 命令时请使用 `quote`。同一个参数中，已加引号的值可以与未加引号的文本拼接：

```mise-toml
[tasks.create-config]
run = "touch {{ config_root | quote }}/generated.toml"
```

### 路径 {#path-manipulation}

| 过滤器          | 返回值  | 说明                                                                                         |
| --------------- | ------- | -------------------------------------------------------------------------------------------- |
| `absolute`      | 字符串  | 将路径转换为绝对路径。目标路径无需存在。                                                   |
| `canonicalize`  | 字符串  | 将路径转换为绝对路径并解析符号链接。目标路径不存在时会失败。                               |
| `dirname`       | 字符串  | 将 `/foo/bar/baz.txt` 转换为 `/foo/bar`。                                                   |
| `basename`      | 字符串  | 将 `/foo/bar/baz.txt` 转换为 `baz.txt`。                                                    |
| `extname`       | 字符串  | 将 `/foo/bar/baz.txt` 转换为 `txt`，不包含前导点号。                                        |
| `file_stem`     | 字符串  | 将 `/foo/bar/baz.txt` 转换为 `baz`。                                                        |
| `file_size`     | 数值    | 文件大小，单位为字节。                                                                     |
| `last_modified` | 数值    | 文件修改时间，以 Unix 纪元起算的秒数表示。                                                 |
| `worktree_slot` | number | `0`，如果项目目录位于[链接的 Git 工作树](#worktree-slot)中，则为 `1` 到 `511` |
| `join_path`     | 字符串  | 拼接路径片段列表：<span v-pre>`{{ [config_root, "bar.txt"] \| join_path }}`</span>。      |

#### 工作树槽位 {#worktree-slot}

<span v-pre>`{{ config_root | worktree_slot }}`</span> 为每个链接的 Git 工作树分配一个编号，让不由 mise 运行的服务器可以在各个检出目录中使用不同的端口：

```toml
[env]
DEV_PORT_OFFSET = "{{ config_root | worktree_slot }}"
RSPACK_PORT = "{{ 9111 + (config_root | worktree_slot) }}"
```

主检出目录及链接工作树之外的目录会得到 `0`。链接工作树的编号根据目录路径得出，范围为 `1` 到 `511`。只要目录不移动，编号就保持不变，但升级 mise 可能会改变路径到数字的映射方式。

[守护进程自动端口](/daemons/worktrees.html#automatic-ports)使用的就是这个槽位。守护进程在基础端口上加上槽位与 `stride` 的乘积，并保留已经记录的端口，因此请从其[导出变量](/daemons/worktrees.html#port-variables)读取端口，不要自行根据槽位计算。两个工作树可能得到相同的槽位，mise 也不会检查按槽位计算的端口是否空闲。

### 哈希 {#hash}

| 过滤器                              | 说明                                                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `hash([algorithm], [len])` | 使用 `sha256`（默认）或 `blake3` 计算字符串哈希。`len` 可截短结果：<span v-pre>`{{ "foo" \| hash(len=8) }}`</span>。 |
| `hash_file([len])`         | 计算指定路径中文件的 BLAKE3 哈希。`len` 可截短结果。                                                                      |

### 列表、数字和格式化 {#collections}

| 过滤器                              | 说明                                                                                                                                                                       |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `first`、`last`                      | 列表中的第一项或最后一项                                                                                                                                                   |
| `join(sep)`                         | 将列表拼接为字符串：<span v-pre>`{{ ["a", "b"] \| join(sep=", ") }}`</span> 会得到 `a, b`。                                                                           |
| `length`                            | 字符串或列表的长度                                                                                                                                                         |
| `reverse`                           | 反转字符串或列表                                                                                                                                                           |
| `shuffle([seed])`                   | 随机打乱列表顺序                                                                                                                                                           |
| `int`、`float`                      | 将值转换为数字                                                                                                                                                             |
| `abs`                               | 数字的绝对值                                                                                                                                                               |
| `filesize_format`、`filesizeformat`  | 将字节数格式化为易读的文件大小                                                                                                                                             |
| `date(format, [timezone])`          | 格式化时间戳：<span v-pre>`{{ ts \| date(format="%Y-%m-%d") }}`</span>。参见 [`jiff` 格式参考](https://docs.rs/jiff/latest/jiff/fmt/strtime/index.html)。 |
| `format(spec)`                      | 使用 Rust 风格的格式化语法格式化值                                                                                                                                         |
| `json_encode([pretty])`             | 将值编码为 JSON                                                                                                                                                            |

## 测试条件 {#tests}

使用 `is` 调用测试条件，例如 <span v-pre>`{% if os() is starting_with(pat="mac") %}`</span>。测试条件使用命名参数。Tera 自带的测试条件也可用；参见 [Tera 文档](https://keats.github.io/tera/#built-in-tests)。

| 测试条件                                                    | 满足条件时为 true                                                                                                                                                      |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `defined`                                                   | 变量已定义                                                                                                                                                            |
| `string`、`number`                                          | 值是字符串或数字                                                                                                                                                      |
| `starting_with(pat)`, `ending_with(pat)`, `containing(pat)` | The value starts with, ends with, or contains `pat`                                                                                                                  |
| `divisible_by(divisor)`                                     | 数字可以被 `divisor` 整除                                                                                                                                              |
| `matching(pat)`                                             | 字符串匹配正则表达式 `pat`                                                                                                                                              |
| `dir`、`file`、`exists`                                     | 路径是目录、是文件或存在                                                                                                                                               |
| `before(other, [inclusive])`、`after(other, [inclusive])`   | 日期早于或晚于 `other`：<span v-pre>`{% if release_date is after(other="2026-01-01") %}`</span>                                                                        |
| `semver_matching(requirement)`                              | 版本符合语义化版本要求，例如 <span v-pre>`{% if v is semver_matching(requirement=">=1.2") %}`</span>。仅适用于符合语义化版本格式的版本。                                |

<div v-pre>

```toml
[env]
VENV_STATUS = "{% if config_root ~ '/.venv' is dir %}present{% else %}missing{% endif %}"
```

</div>

## 任务中的模板 {#templates-in-tasks}

试试[任务会读取哪个值？](/concepts/task-values.html)，比较加载配置和运行任务时同一表达式的结果。

任务运行时才会渲染其 `run` 脚本，因此脚本可以使用 [`tools`](#variables) 映射和下文介绍的辅助函数。

### 任务参数 {#task-arguments}

任务定义了 [usage 规范](/tasks/task-arguments.html)后，其 `run` 脚本可以从 `usage` 读取已解析的参数。键采用参数和标志名称的 snake_case 形式，因此 `--dry-run` 对应 <span v-pre>`{{ usage.dry_run }}`</span>，也与 `$usage_dry_run` 环境变量同名。标志的值为布尔值，普通参数为字符串，计数标志为整数（`count=#true` 时，`-vvv` 得到 `3`），可变参数则为列表。

值不会自动按 shell 规则加引号。即使模板表达式外加了双引号，也无法阻止其值被当作 shell 语法解析，因此请对字符串使用 `quote` 过滤器：

```mise-toml
[tasks.deploy]
usage = '''
arg "<environment>" help="目标环境"
flag "-v --verbose" help="启用详细输出"
arg "[tags]" var=#true
'''
run = '''
printf 'env=%s\n' {{ usage.environment | quote }}
printf 'verbose=%s\n' {{ usage.verbose | str | quote }}
printf 'tag count=%s\n' {{ usage.tags | length | str | quote }}
{% for tag in usage.tags %}
printf 'tag=%s\n' {{ tag | quote }}
{% endfor %}
'''
```

运行 `mise run deploy prod -v a b` 会输出：

```text
env=prod
verbose=true
tag count=2
tag=a
tag=b
```

### task_source_files() {#task-source-files}

`task_source_files([only_changed])` 会返回任务的 [`sources`](/tasks/incremental-builds.html#sources) 所匹配的文件，并展开 glob 和模板。未匹配任何文件的模式会被忽略；未声明 sources 的任务会得到空列表。

```mise-toml
[tasks.list-sources]
sources = ["src/**/*.ts", "package.json"]
run = '''
{% for file in task_source_files() %}
printf 'Processing: %s\n' {{ file | quote }}
{% endfor %}
'''
```

设置 `only_changed=true` 后，它只会返回任务上次成功以来发生修改的 sources，从而加快 lint 和格式化工具的运行：

```mise-toml
[tasks.lint]
sources = ["src/**/*.ts"]
run = "eslint{% for file in task_source_files(only_changed=true) %} {{ file | quote }}{% endfor %}"
```

任务从未成功运行时会返回所有 source。如果 source 均未更改，但任务仍然运行（例如传入 `--force` 或某项依赖任务执行过），也会返回所有 source。运行失败不会重置基准，因此这些文件会继续保留在列表中，直到任务成功为止。变更根据修改时间检测，因此 `touch` 和恢复缓存都会影响结果，与[任务缓存](/tasks/caching.html)的情况相同。

### Secrets in a task's env <Badge type="warning" text="experimental" /> {#secrets}

::: warning 实验性功能
mise 密钥功能仍处于实验阶段。请在 `[settings]` 下设置 `experimental = true` 启用。
:::

在任务自身的 `env` 值中，<span v-pre>`{{ secrets.NAME }}`</span> 会在任务启动时渲染 mise 密钥，并将对应键授予该任务。`secrets` 不能在其他位置使用。参见[组合值](/environments/secrets/fnox.html#compose-values)。

### 使用组件生成带参数的代码片段 {#parameterized-snippets-with-components}

[Tera 组件](https://keats.github.io/tera/#components)可以在一个任务脚本中使用不同参数多次展开同一代码片段：

```mise-toml
[tasks.restart]
run = """
{% component restart(service, region="us-east-1") %}
aws ecs update-service --region {{ region | quote }} --cluster prod --service {{ service | quote }} --force-new-deployment
{% endcomponent %}
{{ <restart service="api" /> }}
{{ <restart service="worker" /> }}
{{ <restart service="api" region="eu-west-1" /> }}
"""
```

每次调用会展开为一条命令，并使用该任务的工具、环境、工作目录和 shell 运行。`service` 是必填参数，`region` 默认为 `us-east-1`。字符串参数使用引号；表达式则放在花括号中传入，例如 `region={vars.region}`。

请在调用组件的同一个模板字符串中定义组件。只有[点文件模板](/dotfiles/content.html#template-includes)可以通过引入定义文件来共享组件。在 `[vars]` 中定义的组件会在加载配置时渲染，不会等到运行任务时才渲染（见[变量何时解析](/configuration/vars.html#when-vars-are-resolved)）。要共享整个任务，请使用[任务模板](/tasks/templates.html)；要在脚本之间共享 Shell 逻辑，请加载同一个 Shell 文件。组件需要默认的 Tera v2 引擎，不支持 `tera_v1`。

## 设置中的模板 {#settings-templates}

大多数设置会按字面值处理，不会渲染其中的模板。少数路径设置需要根据声明它们的文件解析，因此支持模板：

- [`dotfiles.root`](/configuration/settings.html#dotfiles.root)
- [`write_targets`](/configuration/settings.html#write_targets) paths
- [`age.key_file`](/configuration/settings.html#age.key_file),
  [`age.identity_files`](/configuration/settings.html#age.identity_files) and
  [`age.ssh_identity_files`](/configuration/settings.html#age.ssh_identity_files)

mise 读取设置时会渲染这些模板，因此它们可使用全局 [`.miserc.toml`](#miserc-template-support) 的受限上下文，以及 `config_source`。与项目 `.miserc.toml` 不同，项目 `mise.toml` 在此处也可以使用 `env`。`config_root` 是设置所在文件的[配置根目录](/configuration.html#config-root)，相对路径会基于该目录解析。

<div v-pre>

```toml [~/.dotfiles/mise.toml]
[settings]
dotfiles.root = "{{ mise_config_dir }}/home"
```

</div>

## Templates in .miserc.toml {#miserc-template-support}

mise 会先渲染 [`.miserc.toml`](/configuration.html#miserc)，再读取 `mise.toml` 或设置，因此此处只能使用操作系统提供的信息：

- `env`：仅在全局和系统文件中可访问 mise 启动时的环境（详见[下文](#miserc-project-templates)）
- `config_root`: the directory that holds the `.miserc.toml` file
- `cwd`
- `xdg_cache_home`, `xdg_config_home`, `xdg_data_home`, `xdg_state_home`
- `mise_config_dir`
- `system_brew_prefix`
- 无需项目上下文的函数，例如 `arch()`、`os()`、`os_family()`、`libc()`、`avx2()`、`num_cpus()`、`choice()` 和 `get_env()`
- 所有[过滤器](#filters)和[测试条件](#tests)

以下内容不可用：`mise_env`（由 `.miserc.toml` 自身设置）、`exec()`、`read_file()`、`read_json()`、`read_yaml()`、`read_toml()`、`mise_bin`、`mise_pid`、`vars` 和 `tools`。

<div v-pre>

```toml [~/.config/mise/miserc.toml]
# Stop the config search at your home directory
ceiling_paths = ["{{ env.HOME }}"]

# Ignore a config file under your XDG config directory
ignored_config_paths = ["{{ xdg_config_home }}/mise/shared.toml"]
```

</div>

渲染为空的块会留下空行，而 TOML 会忽略空行，因此可以使用条件语句：

<div v-pre>

```text [~/.config/mise/miserc.toml]
{% if os() == "linux" %}
ceiling_paths = ["{{ env.HOME }}/work"]
{% endif %}
```

</div>

If a template fails to render, for example because of an undefined variable or
a call to `exec()`, mise silently uses the file's raw, unrendered content. No
不会打印警告，因为 mise 会在启动日志记录前读取 `.miserc.toml`。在全局和系统文件中，若要保留字面量 <span v-pre>`{{`</span>，请使用 [`raw` 代码块](#syntax)。

### 项目 .miserc.toml 文件 {#miserc-project-templates}

项目中的 `.miserc.toml`、`.miserc.local.toml` 或 `.config/miserc.toml` 无需[信任](/security.html#configuration-trust)即可加载，因此其中的模板受到限制；全局和系统文件则仍具有上文列出的能力：

- `env` 为空，且无法使用 `get_env()`，因此仓库不能将你的环境复制到它选择的配置环境中。
- 唯一可用的语句是 `if`、`elif`、`else` 和 `endif`，因此模板不能循环。唯一可用的函数是 `arch()`、`os()`、`os_family()`、`libc()`、`avx2()` 和 `num_cpus()`。可用过滤器包括 `default`、`lower`、`upper`、`capitalize`、`title`、`trim`、`trim_start`、`trim_end`、`basename`、`dirname`、`extname`、`file_stem`、`first`、`last`、`length`、`str`、`int`、`float` 以及 `kebabcase` 等大小写转换过滤器；可用测试包括 `defined`、`undefined`、`string`、`number`、`starting_with`、`ending_with` 和 `containing`。
- 文件大小不得超过 16 KiB。

这些限制可避免模板无限占用时间或内存，否则项目下的每条 mise 命令（包括 Shell 提示符钩子）都可能卡住。违反限制的文件会保留未渲染状态，并显示警告。

<div v-pre>

```toml [.miserc.toml]
{% if os() == "macos" %}
env = ["mac"]
{% else %}
env = ["{{ config_root | basename }}"]
{% endif %}
```

</div>

## 从 Tera v1 迁移 {#tera-v2-migration}

mise 使用 Tera v2 渲染模板。大多数 Tera v1 辅助项仍可使用，但模板使用它们时会发出警告。mise 2027.4.0 将移除它们。请按下表替换：

| Tera v1 写法                                                                                   | Tera v2 替代写法                                                               |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `value \| trim_start_matches(pat="v")`                                                        | `value \| trim_start(pat="v")`                                                |
| `value \| trim_end_matches(pat="-beta")`                                                      | `value \| trim_end(pat="-beta")`                                              |
| `items \| slice(start=0, end=2)`                                                              | `items[0:2]`                                                                  |
| `[base] \| concat(with="file.txt")`                                                           | `[base, "file.txt"]`                                                          |
| `[...items] \| concat(with=extra_items)`                                                      | `[...items, ...extra_items]`                                                  |
| `items \| map(attribute="name")`                                                              | `[item.name for item in items]`                                               |
| `items \| filter(attribute="active")`                                                         | `[item for item in items if item.active]`                                     |
| `value \| as_str`                                                                             | `value \| str`                                                                |
| `value \| escape`                                                                             | `value \| escape_html`                                                        |
| `value \| linebreaksbr`                                                                       | `value \| newlines_to_br`                                                     |
| `value \| addslashes`                                                                         | 显式调用 `replace(from=..., to=...)`                                           |
| `value is divisibleby(divisor=3)`                                                             | `value is divisible_by(divisor=3)`                                            |
| `value is object`                                                                             | `value is map`                                                                |
| `value \| indent(prefix=">")`                                                                 | 改用 `value \| indent(width=1)`；仅适用于空格缩进                              |
| `value \| truncate`                                                                           | `value \| truncate(length=255)`                                               |
| `value \| int(default=0)`、`float(default=0)`，或对非数字输入使用 `int`/`float`                     | 先验证输入；Tera 2 会报错，而不是返回默认值或 0                                |
| 对空列表或元素不足的列表使用 `items \| first`、`last` 或 `nth(n=...)`                             | 先检查 `items \| length`；Tera 2 会返回 null，而不是 `""`                    |

mise's `unique` filter still compares case-insensitively, as Tera v1 did, until
2027.4.0, when it becomes Tera 2's case-sensitive `unique`.
`unique(case_sensitive=...)` warns and has no replacement that keeps
case-insensitive matching.

Tera v2 中的 `now()` 接受 `[timezone]` 参数。使用 `tera_v1` 时，则仍采用原来的 `now([timestamp], [utc])` 签名。

部分 Tera v1 行为在 v2 中没有对应功能：v2 遇到未定义变量会报错，也不支持宏（请改用[组件](#parameterized-snippets-with-components)）。更新模板前，可设置 [`tera_v1`](/configuration/settings.html#tera_v1)，让所有模板暂时使用 Tera v1 渲染。在共享的 `mise.toml` 中，建议将它设为环境变量；较旧版本的 mise 会忽略此变量，而不会因未知设置报错：

```toml
[env]
MISE_TERA_V1 = true
```

启用 `tera_v1` 会显示弃用警告，mise 2027.4.0 将移除该选项。它不适用于 `.miserc.toml`，因为 mise 会在读取设置前渲染该文件。
