---
description: "Add, remove, list and link agent skills"
---

<!-- 由 usage-cli 根据 usage spec 生成 -->
# `mise skills`

- **用法：** `mise skills [SUBCOMMAND]`
- **别名：** `skill`
- **效果：** 只读
- **源代码：** [`src/cli/skills/mod.rs`](https://github.com/jdx/mise/blob/main/src/cli/skills/mod.rs)

Add, remove, list and link agent skills

An agent skill is a directory holding `SKILL.md` and whatever it references,
in the Agent Skills format. A tool installed with the `packslip:` backend may
ship one, and mise knows which version of each tool is active here, so it can
hand an agent the skill for exactly that version. `[skills]` in `mise.toml`
declares others, from GitHub repositories. mise also provides one of its own,
named `mise`, that describes the version that is running; see
<https://mise.jdx.dev/agents.html#mise-skill>

`mise skills add` writes such an entry from a GitHub URL, and
`mise skills remove` takes it out again.

With no subcommand, lists the skills (same as `mise skills ls`).
See <https://mise.jdx.dev/dev-tools/skills.html>

## Flags
- **`-h --help`** — Print help

## 子命令

- [`mise skills add [FLAGS] <SOURCE> [PATH]…`](/cli/skills/add.html)
- [`mise skills ls [-J --json]`](/cli/skills/ls.html)
- [`mise skills remove [FLAGS] <NAME>…`](/cli/skills/remove.html)
- [`mise skills sync [FLAGS]`](/cli/skills/sync.html)
- [`mise skills upgrade [FLAGS] [NAME]…`](/cli/skills/upgrade.html)

<!-- 生成的参考导航 -->

## 相关文档

- [Agent skills](/dev-tools/skills.html).
- [所有命令](/cli/)。
- [全局选项和参数语法](/cli/#global-flags)。
