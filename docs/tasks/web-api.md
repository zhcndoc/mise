---
description: "为 Web 应用和 API 构建一次共享模块，在 CI 中检查两者，并为每个工作树分配独立端口。"
---

# 在 Web 应用与 API 之间共享一次构建 {#share-a-build-between-a-web-app-and-api}

假设 Web 应用和 API 都需要同一份路由列表。只生成一次，然后验证两方使用的路由是否一致。运行示例只需 mise 和一个空的项目目录。

## 生成共享模块 {#generate-the-shared-module}

将这些文件保存在一起。构建会写入 `routes.json`，可以在 Git 中忽略它。

```js [build.mjs]
import { writeFileSync } from "node:fs"

writeFileSync("routes.json", JSON.stringify({ health: "/health" }))
```

```js [api.mjs]
import { createServer } from "node:http"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"

const routes = JSON.parse(readFileSync("routes.json", "utf8"))
assert.equal(routes.health, "/health")

if (process.argv.includes("--serve")) {
  createServer((req, res) => {
    res.writeHead(req.url === routes.health ? 200 : 404)
    res.end()
  }).listen(Number(process.env.API_PORT), "127.0.0.1")
}
```

```js [web.mjs]
import { createServer } from "node:http"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"

const routes = JSON.parse(readFileSync("routes.json", "utf8"))
const link = new URL(routes.health, "http://127.0.0.1:" + (process.env.API_PORT || 4000))
assert.equal(link.pathname, "/health")

if (process.argv.includes("--serve")) {
  createServer((req, res) => {
    res.setHeader("Content-Type", "text/html")
    res.end(`<a href="${link}">Check API health</a>`)
  }).listen(Number(process.env.WEB_PORT), "127.0.0.1")
}
```

## 检查两处使用方 {#check-both-consumers}

```toml [mise.toml]
[tools]
node = "24"

[tasks.build]
run = "node build.mjs"
sources = ["build.mjs"]
outputs = ["routes.json"]

[tasks.api]
depends = ["build"]
run = "node api.mjs"

[tasks.web]
depends = ["build"]
run = "node web.mjs"

[tasks.check]
depends = ["api", "web"]
```

审阅文件，然后在项目根目录运行以下命令。

```sh
mise trust ./mise.toml
mise install
mise tasks deps check
mise run check
mise run check
```

两个使用方都请求[带有相同参数的同一个任务](/tasks/architecture.html#how-mise-schedules-a-run)，因此首次运行只构建一次。接下来，两项检查可以同时运行。第二次运行时，`build` 可以[跳过无变化的构建](/tasks/caching.html)，但仍会进行两项检查。将 `build.mjs` 中的 `/health` 改成 `/ready`，然后再运行 `mise run check`。构建会重新生成文件，两项检查会发现变化。恢复 `/health` 后，再运行一次检查。

如果队友可能在构建前就启动服务器，可以[添加生成文件检查](/learn/first-failure.html#check-the-next-missing-piece)。

## 在 CI 中运行 {#ci}

提交三个脚本和 `mise.toml`。检出并[设置 CI](/continuous-integration.html) 后，从仓库根目录运行 `mise install` 和 `mise run check`。新的检出副本会从头构建 `routes.json`。请将两项检查放在同一个执行器上，以便共享构建结果。如果想在相互隔离的执行器之间[拆分运行](/tasks/ci.html)，则每个执行器都需要一份输出副本。

## 试用彼此隔离的工作树端口 {#ports}

本地开发时，可以同时运行两个服务器。这个可选步骤使用[实验性守护进程](/daemons.html#requirements)。先检查要求，然后将以下内容追加到 `mise.toml`。

```toml
[settings]
experimental = true

[daemons.api]
run = "node api.mjs --serve"
port = { auto = true, base = 4000 }

[daemons.web]
run = "node web.mjs --serve"
port = { auto = true, base = 3000 }
```

在包含这些文件的每个检出副本中，先运行 `mise run build` 再启动服务器。两者启动时都会读取生成文件。

```sh
mise daemons start
mise exec -- node -p "process.env.WEB_PORT"
mise exec -- node -p "process.env.API_PORT"
```

在主检出副本中打开 `http://127.0.0.1:3000`。链接应从 4000 端口返回 HTTP 200。在链接的 Git 工作树中，使用打印出来的 Web 端口，并确认链接指向该工作树的 API 端口。mise 会为每个基础端口加上[相同的偏移量](/daemons/worktrees.html#automatic-ports)。完成后，在各个检出副本中运行 `mise daemons stop`。
