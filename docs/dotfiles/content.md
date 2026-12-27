---
description: "根据用途选择模板、内联内容或 fnox，分别处理因机器而异的值、较短的字面量文件或加密源。"
---

# 模板与文件内容 {#templates-and-file-contents}

根据用途选择模板、内联内容或 fnox，分别处理因机器而异的值、较短的字面量文件或加密源。

## 模板 {#templates}

每次应用时，`template` 条目都会使用 mise 的 [Tera 模板](/templates.html)渲染其来源：

```toml
[dotfiles]
"~/.gitconfig" = { source = "dotfiles/gitconfig.tera", mode = "template" }

[vars]
email = "you@example.com"
```

<div v-pre>

```jinja
[user]
    email = {{ vars.email }}
{% if os() == "macos" %}
[credential]
    helper = osxkeychain
{% endif %}
```

</div>

Templates can use `env`, `vars`, `exec()`, and the rest of the
[template context](/templates.html#variables). They can also read a declared
[bootstrap secret input](/bootstrap/secrets.html) with
<span v-pre>`{{ secret(name="logical_name") }}`</span>。向点文件命令传入 `--prompt-secrets`，可安全地提示输入缺少的值。应用模板时会写入渲染后的内容，并给目标文件设置源文件的权限，或采用 [`permissions`](/dotfiles/lifecycle.html#permissions) 指定的权限。再次应用模板时也会修复被更改的权限。

即使启动 mise 的 Shell 未激活这些工具，`exec()` 也能在 `PATH` 上找到 [`[tools]`](/dev-tools/) 中已安装的工具。它还会获取这些工具设置的变量，例如 `JAVA_HOME`，而不会读取你的 `[env]`。尚未安装的工具不会出现在这里，mise 也不会为渲染模板而安装它们。

`status`、`diff` 和 `apply` 会渲染模板并比较输出，因此会在受信任的配置下运行模板中的 `exec()` 调用。密钥值会在差异和其他命令输出中脱敏。使用 `--dry-run` 时，mise 会跳过 dotfile 模板渲染，并将其标记为 `(if changed)`。试运行期间仍可能执行其他配置表达式，因此只应对受信任的配置使用该选项。

实验性的 [`mise oci build`](/dev-tools/mise-oci.html#bootstrap-and-dotfiles-in-oci-images) 会在受限上下文中渲染模板；该页面列出了它会拒绝的内容。

### 在文件之间共享模板片段 {#template-includes}

点文件模板可以引入另一个文件。渲染时会替换为该文件的内容，并使用相同的变量和函数。这里两个目标共享一个内容块：

```toml
[dotfiles]
"~/.claude/CLAUDE.md" = { source = "claude.tera", mode = "template" }
"~/.codex/AGENTS.md" = { source = "codex.tera", mode = "template" }

[vars]
who = "Ada"
```

`claude.tera` 有自己的标题，接下来是共享部分：

<div v-pre>

```jinja
# Claude Code
{% include "shared.tera" %}
```

</div>

`shared.tera` 本身也是一个模板：

<div v-pre>

```jinja
Rules for {{ vars.who }}.
{% if os() == "macos" %}Install packages with brew.{% endif %}
```

</div>

与 [`read_file()`](/templates.html#exec) 一样，相对路径从声明条目的配置文件目录开始，在被引入的文件中也是如此。名称必须是字符串字面量。被引入的文件可以引入其他文件，但不能引入任何已经引入它的文件。缺少文件时会报错。

被引入的文件享有与引入它的模板相同的能力，例如可通过 `exec()` 运行命令。请仅引入受信任的文件。

从模板中可以调用被引入文件定义的[组件](/templates.html#parameterized-snippets-with-components)。

设置 `template = "tera"` 时，[内容块和合并源](/dotfiles/edits.html)也支持 `include`。它不适用于 `mise.toml` 中的值，[安全模式](/security.html#safe-mode)也不允许使用它。

### 模板渲染为空时移除目标 {#remove-empty}

通常情况下，即使模板输出为空，也会照常写入。设置 `remove_empty = true` 后，如果输出为空或只包含空白字符，mise 会改为移除目标文件。这样，模板就可以决定文件是否存在，例如仅用于工作环境的配置：

```toml
[dotfiles]
"~/.config/app/work.toml" = { source = "work.toml.tera", mode = "template", remove_empty = true }
```

<div v-pre>

```jinja
{% if env.WORK == "1" %}
[proxy]
url = "http://proxy.example.com"
{% endif %}
```

</div>

设置 `WORK=1` 时，`mise dot apply` 会写入文件；未设置时，模板渲染结果为空，下次应用会删除文件。再次设置该变量即可重新创建文件。应用前，`status` 和 `diff` 会显示待删除状态。

只有当目标文件为空、只包含空白字符，或内容仍与 mise 上次写入的内容完全一致时，mise 才会将其删除。如果你编辑过该文件，应用操作会报告[冲突](/dotfiles/managed.html#conflicts)并保留文件；使用 `mise dot apply --force` 则会强制删除。目标路径是目录，或 mise 无法读取目标（例如权限为 `permissions = "0200"`）时，也会产生冲突。mise 写入内容的记录会[保存在本地](/dotfiles/reference.html#state-files)，因此在从未应用过该模板的机器上，如果目标已存在且内容不同，也会产生冲突。

mise 为目标创建的父目录在变为空目录后会随目标一并删除。例如，如果首次应用前 `~/.config/app` 不存在，删除 `work.toml` 时也会移除 `app`。原本已存在、仍包含其他文件，或其他条目仍需要的目录会保留。mise 只会删除物理位置位于主目录内的目录，绝不会删除主目录本身：目标为 `/opt/app/app.toml` 时会保留 `/opt/app`；如果 `~/.config` 是指向主目录外目录的符号链接，也会保留 `~/.config/app`。

`remove_empty` 需要 `mode = "template"`。目标同时被[跟踪](/dotfiles/history.html)时，`mise dot rollback` 和 `mise dot undo` 可以恢复被移除的文件。

## 内联内容 {#inline-content}

使用 `content` 可直接从配置中的字符串写入整个文件，而无需单独维护来源文件。在 Unix 上，文件权限默认为 `0600`，只有所有者可以读写；除非通过 [`permissions`](/dotfiles/lifecycle.html#permissions) 设置其他权限：

```toml
[dotfiles]
"~/.config/example.conf" = { content = "enabled = true\n" }
```

`content` 替代 `source` 和 `mode`。它可以和 `permissions`、[`create_if_missing`](/dotfiles/managed.html#create-if-missing)、`enabled`、`depends`、`requires_tools` 以及仅用于筛选的 `variants` 一起使用。完整的兼容性列表请参阅[模式和配置键](/dotfiles/reference.html#modes-and-keys)。

## 将文件存储在 fnox 中 {#fnox}

`mode = "fnox"` 会部署由 [fnox](https://fnox.jdx.dev) 保存内容的文件，例如凭据文件，因此文件内容不会存放在 dotfiles 版本库中。fnox 使用与目标相同的路径作为文件标识，所以此条目不需要 `source`：

```toml
[dotfiles]
"~/.npmrc" = { mode = "fnox" }
```

请先使用 fnox 1.44.0 或更高版本保存该文件。fnox 会通过 age 等提供程序加密文件，并将其保存在全局配置中：

```sh
mise use -g fnox
fnox set --file ~/.npmrc
```

`mise dot apply` 对目标运行 `fnox get --file`，并以 `0600` 权限写入结果，除非 [`permissions`](/dotfiles/lifecycle.html#permissions) 指定了其他权限。`mise dot edit ~/.npmrc` 运行 `fnox edit --file`，它会将改动保存在 fnox 中；再次应用即可部署。mise 优先使用通过 `[tools]` 安装的 `fnox`，否则使用 `PATH` 上的 fnox。在[安全模式](/security.html#safe-mode)中只会使用 `PATH` 上的 fnox。当变体选择另一个 `target` 时，fnox 会按该路径查找文件，因此请用 `fnox set --file` 在那个路径保存。`mise dot add` 不会收录 fnox 文件，因为这会把密钥复制到点文件仓库中。

从 fnox 读取文件时可能会出现提示，例如要求输入密码短语。`--dry-run` 会列出 fnox 条目但不读取文件；`mise dot diff` 会说明内容存在差异，但不会打印内容。与渲染模板一样，`mise dot status` 会读取文件进行比较。`mise oci build` 会跳过 fnox 条目，因为任何能够拉取镜像的人都可以读取镜像层。

返回[管理文件](/dotfiles/managed.html)。
