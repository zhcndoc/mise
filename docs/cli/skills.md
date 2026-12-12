---
description: "Add, list and link agent skills"
---

<!-- 由 usage-cli 根据 usage spec 生成 -->
# `mise skills`

- **用法：** `mise skills [SUBCOMMAND]`
- **别名：** `skill`
- **效果：** 只读
- **源代码：** [`src/cli/skills/mod.rs`](https://github.com/jdx/mise/blob/main/src/cli/skills/mod.rs)

Add, list and link agent skills

An agent skill is a directory holding `SKILL.md` and whatever it references,
in the Agent Skills format. A tool installed with the `packslip:` backend may
ship one, and mise knows which version of each tool is active here, so it can
hand an agent the skill for exactly that version. `[skills]` in `mise.toml`
declares others, from GitHub repositories.

`mise skills add` writes such an entry from a GitHub URL.

With no subcommand, lists the skills (same as `mise skills ls`).
See <https://mise.jdx.dev/dev-tools/packslip-resources.html#skills>

## Flags
- **`-h --help`** — Print help

## 子命令

- [`mise skills add [FLAGS] <SOURCE> [PATH]…`](/cli/skills/add.html)
- [`mise skills ls [-J --json]`](/cli/skills/ls.html)
- [`mise skills sync [FLAGS]`](/cli/skills/sync.html)
- [`mise skills upgrade [FLAGS] [NAME]…`](/cli/skills/upgrade.html)

<!-- 生成的参考导航 -->

## 相关文档

- [Skills 和其他 Packslip 资源](/dev-tools/packslip-resources.html)。
- [所有命令](/cli/)。
- [全局选项和参数语法](/cli/#global-flags)。
