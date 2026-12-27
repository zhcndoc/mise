---
aside: false
sidebar: false
pageClass: playground-page
description: "在浏览器中编写 mise.toml：悬停查看键的说明，获取键和值的自动补全，并即时发现错误。"
---

# mise.toml 在线编辑器 {#misetoml-playground}

编辑配置，观察工具、环境变量和任务依赖随输入更新。这里不会执行任何命令。

```toml editor share
min_version = "2026.10.0"

[tools]
node = "24"
python = "3.13"
"github:cli/cli" = "latest"

[env]
NODE_ENV = "development"
_.path = ["./node_modules/.bin"]

[tasks.build]
description = "Build the app"
run = "npm run build"
depends = ["install", "syntax"]

[tasks.syntax]
run = "node --check main.js"

[tasks.install]
run = "npm install"
sources = ["package.json", "package-lock.json"]
outputs = ["node_modules/.package-lock.json"]

[settings]
experimental = true
```

## 动手试试 {#try-it}

- **查看配置键。**点击配置键，或按 <kbd>Ctrl</kbd> + <kbd>Enter</kbd>（Mac 上是 ⌘ + Enter）固定其参考说明。按 <kbd>Ctrl</kbd> + <kbd>Space</kbd> 显示补全。
- **更改任务关系图。**在**构建流水线**示例中，从 `build` 的依赖中移除 `"syntax"`。切换到**循环依赖**，移除一项 `depends` 配置来打破循环。用 [`mise tasks deps`](/cli/tasks/deps.html) 核对实际计划。
- **保留你的改动。**离开前下载 `mise.toml`。切换示例时会保留改动，直到刷新页面。**复制链接**会将当前配置放入 URL。打开链接的人以及接收链接的服务器都能读取它的内容。共享链接时请排除密钥。

预览会读取字面量工具请求、简单变量和按名称指定的本地依赖。它不会解析版本、读取文件、运行命令或求值模板。同一列中的任务可以同时运行。每个任务只等待自己的依赖。

要查找所有配置键，请参阅 [mise.toml 参考](/configuration/reference.html)，也可以对磁盘上的文件运行 [`mise config explain`](/cli/config/explain.html)。
