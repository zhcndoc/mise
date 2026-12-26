---
description: "Create, update, or remove the configured Linux and macOS users and groups"
---

<!-- 由 usage-cli 根据 usage 规范生成 -->
# `mise bootstrap accounts apply`

- **Usage:** `mise bootstrap accounts apply [FLAGS]`
- **影响：** 具有破坏性 — 可能删除或不可逆地覆盖
- **源代码：** [`src/cli/bootstrap.rs`](https://github.com/jdx/mise/blob/main/src/cli/bootstrap.rs)

Create, update, or remove the configured Linux and macOS users and groups

## Flags
- **`-n --dry-run`** — Show what would change without changing anything
- **`-y --yes`** — Skip the confirmation prompt
- **`--except-user <USER>`** — Leave this user as it is: its `[bootstrap.users]` entry, and any group declared absent that it is in; repeat for more
- **`-h --help`** — Print help

<!-- 生成的参考文档导航 -->

## 相关文档

- [Linux users and groups](/bootstrap/accounts.html).
- [`mise bootstrap accounts <SUBCOMMAND>`](/cli/bootstrap/accounts.html).
- [Global flags and argument syntax](/cli/#global-flags).
