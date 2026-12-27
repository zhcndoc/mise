---
description: "为集成测试启动 PostgreSQL 和 Redis，并分配每个 Git 工作树的开发端口。"
---

# 服务与工作树 {#services-and-worktrees}

这些示例使用[实验性守护进程](/daemons.html#requirements)。请先设置 pitchfork，并在受信任的本地开发机器上操作。数据库预设面向本地使用，可以不启用身份验证。

## 为测试启动 PostgreSQL 和 Redis {#databases}

如果 Node 项目已安装依赖，且 npm 测试脚本会读取 `DATABASE_URL` 和 `REDIS_URL`，请将以下内容写入 `mise.toml`。

```toml
[settings]
experimental = true

[tools]
node = "24"

[daemons.db]
preset = "postgres"
version = "18"
port = "auto"

[daemons.cache]
preset = "redis"
version = "8"
port = "auto"

[tasks.integration]
daemons = ["db", "cache"]
run = "npm test"
```

运行 `mise run integration`。两个[预设](/daemons/presets.html)中的服务都应在测试脚本启动前就绪。用 `mise daemons status` 查看状态，使用完毕后运行 `mise daemons stop db cache` 停止服务。停止服务后，[数据](/daemons/data.html)会保留。

## 为每个工作树分配端口 {#ports}

在 Git 项目中，如果 `public` 目录包含可以安全地在本地提供的文件，请将以下内容保存为 `mise.toml`。提交文件，并基于同一提交创建第二个工作树。

```toml
[settings]
experimental = true

[tools]
python = "3.14"

[daemons.web]
run = "exec python -m http.server $WEB_PORT --bind 127.0.0.1 --directory public"
port = { auto = true, base = 8000 }
```

在每个受信任的检出副本中运行 `mise daemons start web` 和 `mise daemons urls`。主检出副本应使用 8000 端口，链接工作树应使用另一个端口。访问回环地址，确认两处都提供各自的文件。使用完毕后，在两个目录中都运行 `mise daemons stop web`。端口分配方式见[工作树隔离](/daemons/worktrees.html)。
