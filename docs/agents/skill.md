---
description: "为代理提供随已安装的 mise 二进制文件发布的命令参考和指南。"
---

# 内置的 mise 技能 {#the-bundled-mise-skill}

为代理提供随已安装的 mise 二进制文件发布的命令参考和指南。

## mise 技能 {#mise-skill}

mise 自带一个名为 `mise` 的代理技能，与当前运行的版本相匹配。其 `SKILL.md` 会指引代理向 mise 查询合并后的配置，避免自行解析 `mise.toml`，并列出容易误判的规则。例如，`[vars]` 的值不能是由自定义键组成的表，遇到未知配置节时只会发出警告。旁边的 `docs/` 以 Markdown 格式保存本文档的所有页面，并提供索引和按节拆分的 [`mise.toml` 参考](/configuration/reference.html)，方便代理离线查询配置键、设置或命令。技能已编译进二进制文件，因此无论以何种方式安装，都与你的 mise 匹配：

```sh
mise skills ls
```

```text
Skill  Tool  Version    Path
mise   mise  2026.12.9  ~/.local/share/mise/builtin-skills/mise
```

在主目录下创建链接，让代理在所有项目中都能找到它：

```sh
mise skills sync --global
```

这会将技能链接到 `~/.agents/skills`，如果只有 `~/.claude/skills` 则链接到该目录，也可以链接到你[选择的目录](/dev-tools/skills.html#choose-a-skill-directory)。要仅在一个项目中使用，请指定目录，例如 `mise skills sync --dir .agents/skills`。直接运行 `mise skills sync` 只会链接项目自身工具的技能，对此技能的处理方式与全局工具的技能相同。开启 [`skills.auto_sync`](/configuration/settings.html#skills.auto_sync) 后，mise 会在下次安装后在主目录中创建链接。

链接指向的目录由 mise 原地重写，因此升级 mise 后链接依然有效。下次列出技能或安装工具时，mise 会更新其中的文件。

如果 [`[skills]`](/dev-tools/skills.html#declared-skills) 声明了名为 `mise` 的技能，或当前启用的工具提供了同名技能，就会用它替代内置技能。将 [`skills.builtin`](/configuration/settings.html#skills.builtin) 设为 `false` 即可排除内置技能。

### mise 发行版中的技能 {#mise-skill-packslip}

mise 的 [packslip](/dev-tools/backends/packslip.html) 也声明了同一技能，它以名为 `mise.skill.tar.gz` 的独立签名压缩包随 GitHub 发行版一起发布。任何能读取 packslip 的工具都可以链接该技能，无须运行随附的二进制程序。

这也包括用 mise 安装 mise 的情况：

```toml [mise.toml]
[tools]
"packslip:github.com/jdx/mise" = "latest"
```

该工具启用时，`mise skills ls` 会在该工具下列出一个 `mise` 技能，来自已安装的发行版。它描述的是该版本，可能与你正在运行的 mise 不同。由于它属于工具，`skills.builtin = false` 不会将它排除。为该工具设置 [`skills = false`](/dev-tools/skills.html#leave-out-a-tools-skills) 则会排除它，并重新列出内置技能。安装不含 `mise.skill.tar.gz` 的发行版时，也会使用内置技能。

## 以 Markdown 格式阅读文档 {#docs-as-markdown}

An agent without the skill can read the same pages from the site. Every page
has a Markdown copy at its own address with `.md` in place of `.html`, such as
<https://mise.jdx.dev/configuration.md>, and a section's first page is its
`index.md`, such as <https://mise.jdx.dev/tasks/index.md>. The copies have no
scripts to run: settings and the `mise.toml` reference are written out in full.

- <https://mise.jdx.dev/llms.txt> 列出所有页面，并为每页提供一行简介。其中的 CLI 概览链接到各个命令页面。
- <https://mise.jdx.dev/llms-full.txt> 将所有页面合并在一个文件中，大小约为 4 MB。

网站介绍最新发行版，技能介绍你安装的 mise 版本。

返回[编程代理](/agents.html)。
