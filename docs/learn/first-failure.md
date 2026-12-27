---
description: "在干净的检出副本中补齐缺少的 Node 软件包，然后让 mise doctor project 解释构建产物缺失的问题。"
---

# 工具已安装，为什么测试还是失败？ {#i-installed-the-tools-why-does-the-test-fail}

检出副本可以使用正确的 Node 版本，却在第一项测试开始前就失败。在一个空目录中试试。唯一的依赖就在项目里，因此 npm 可以离线安装。

## 复现刚检出时的状态 {#reproduce-a-fresh-checkout}

创建 `greeting` 目录，再将这些文件保存到指定路径。

```toml [mise.toml]
[tools]
node = "24"
```

```json [package.json]
{
  "name": "hello-app",
  "private": true,
  "scripts": { "test": "node test.mjs" },
  "dependencies": { "hello-local": "file:./greeting" }
}
```

```json [greeting/package.json]
{ "name": "hello-local", "version": "1.0.0", "main": "index.cjs" }
```

```js [greeting/index.cjs]
module.exports = name => "Hello, " + name + "!"
```

```js [test.mjs]
import assert from "node:assert/strict"
import greet from "hello-local"

assert.equal(greet("Ada"), "Hello, Ada!")
console.log("Greeting passed")
```

在实际的检出副本中，请保留团队提交的 `package-lock.json`。本练习会生成相同的初始状态，同时保持 `node_modules` 为空。在 `mise.toml` 所在目录运行以下命令。

```sh
mise trust ./mise.toml
mise install
mise exec -- npm install --package-lock-only --offline --ignore-scripts
mise exec -- npm test
```

预期会看到 `hello-local` 的 `ERR_MODULE_NOT_FOUND`。Node 已经启动，重新安装 Node 无法解决这个问题。

## 安装缺少的软件包 {#install-the-missing-package}

运行 `mise exec -- node --version`。如果看不到 `v24.`，请先[检查选中的运行时](/diagnose.html)。否则，在 `package.json` 中查找 `hello-local`。源码位于 `greeting/` 中，但应用通过包名导入它。让 npm 创建链接后重试。

```sh
mise exec -- npm ci --offline
mise exec -- npm test
```

确认看到 `Greeting passed`。随应用提交 `package-lock.json`，并忽略 `node_modules/`。npm 锁文件记录应用软件包。[`mise.lock`](/dev-tools/mise-lock.html) 可固定用于安装这些包的运行时。要自动安装软件包，请参阅[项目依赖](/dev-tools/deps.html)（实验性）。

## 检查接下来缺少的内容 {#check-the-next-missing-piece}

如果失败信息指出某个**生成文件**，请检查写入它的构建步骤。如果提示**连接被拒绝**，请确认所需服务正在运行并监听预期端口。项目声明了检查时，请运行 `mise doctor project`。若没有声明检查，成功退出也无法说明服务的状态。

安装 Node 后、首次构建前，在另一个 [Web 应用与 API 项目](/tasks/web-api.html)中试试。将这项检查追加到该项目的 `mise.toml`。

```toml
[doctor.checks.routes]
description = "The API route list exists"
run = '''node -e "require('node:fs').accessSync('routes.json')"'''
hint = "Run mise run build from the project root."
```

```sh
mise doctor project
# FAIL routes
#   hint: Run mise run build from the project root.
mise run build
mise doctor project
# PASS routes
mise run check
```

检查会说明缺少哪个文件。任务的 `depends` 确保正常运行时会生成该文件。对于服务，请[检查连接](/configuration/project-diagnostics.html)或[在测试前启动服务](/mise-cookbook/services.html#databases)。
