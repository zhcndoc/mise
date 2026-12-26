---
description: "Show whether declared package manager plugins are installed and whether their git checkouts match the config"
---

<!-- 由 usage-cli 根据用法规范生成 -->
# `mise bootstrap plugins status`

- **用法：** `mise bootstrap plugins status [--missing]`
- **作用：** 只读
- **源代码：** [`src/cli/bootstrap.rs`](https://github.com/jdx/mise/blob/main/src/cli/bootstrap.rs)

Show whether declared package manager plugins are installed and whether their git checkouts match the config

## Flags
- **`--missing`** — Exit with status 1 if a declared plugin is not installed or its git checkout differs from the config
- **`-h --help`** — Print help

<!-- 生成的参考文档导航 -->

## 相关文档

- [Package manager plugins](/bootstrap/packages/plugins.html).
- [`mise bootstrap plugins <SUBCOMMAND>`](/cli/bootstrap/plugins.html).
- [Global flags and argument syntax](/cli/#global-flags).
