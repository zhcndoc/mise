---
description: "查看 CLI 命令对应的 mise.toml 配置项、设置、影响和故障排除指南。"
---

# Reference

| 想查找的内容 | 参考资料 |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 语法、标志和示例 | [CLI 命令](/cli/) |
| 文件结构、类型和默认值 | [mise.toml 配置键](/configuration/reference.html) · [任务字段](/tasks/task-configuration.html) |
| 偏好设置和覆盖 | [设置](/configuration/settings.html) · [MISE_* 变量](/configuration/environment-variables.html) |
| 工具名称和来源 | [注册表](/registry.html) · [后端](/dev-tools/backends/) |
| 磁盘上的文件 | [配置文件位置](/configuration.html#mise-toml) · [目录](/directories.html) · [锁文件格式](/dev-tools/mise-lock-reference.html) |

## 从命令到配置 {#from-command-to-config}

每个示例都从受信任的项目开始，并在默认设置下使用一份空的 `mise.toml`。示例展示的是等效值，格式和表布局可能不同。选择代码示例中的配置键可查看模式详情，也可以[编辑完整项目](/configuration/playground.html)。

### 选择工具 {#tools}

[`mise use node@24`](/cli/use.html) 会在需要时安装 Node 并记录请求。仅运行 [`mise install`](/cli/install.html) 会读取已有的请求。[`mise exec node@24 -- node -v`](/cli/exec.html) 可试用该版本而不保存请求。

```toml
[tools]
node = "24"
```

用 `mise ls --current` 检查选中的版本及其来源。如果修改了错误的文件，请检查[写入目标](/configuration.html#target-file-for-write-operations)和[固定版本](/configuration/settings.html#pin)。共享文件更改后，已有的本地覆盖仍可能优先。

### 设置项目变量 {#env}

[`mise set NODE_ENV=test`](/cli/set.html) 会记录该值。[`mise unset NODE_ENV`](/cli/unset.html) 会删除该条目。

```toml
[env]
NODE_ENV = "test"
```

已安装 Node 时，可使用 `mise exec -- node -p process.env.NODE_ENV`。如果提示符仍读取旧值，请检查 [Shell 激活](/shell-setup.html)。要加载整个文件，请使用 [env 指令](/environments/#env-file)。

### 为命令命名 {#tasks}

[`mise tasks add test -- npm test`](/cli/tasks/add.html) 会创建任务。[`mise run test`](/cli/run.html) 会执行它。请在有 npm 测试脚本且已安装其依赖的项目中尝试。

```toml
[tasks.test]
run = "npm test"
```

使用 `mise tasks info test` 查看来源。如果选中了其他任务，请参阅[任务优先级](/tasks/task-discovery.html)。

### 锁定工具版本 {#settings}

[`mise lock`](/cli/lock.html) 会写入锁文件。启用[锁文件设置](/configuration/settings.html#lockfile)后，安装与升级会自动维护它。

```toml
[settings]
lockfile = true
```

提交前请检查差异。[缺少平台条目](/errors.html#not-in-lockfile)可能导致其他机器上的锁定安装失败。
