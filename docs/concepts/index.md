---
description: "从配置发现、版本选择到环境构造和任务执行，追踪一条命令的全过程。"
---

# mise 如何工作 {#how-mise-works}

为什么 Hello 在我的电脑上向 Ada 问好，在 CI 中却向 world 问好？两次都从同一提交运行 `mise run hello`。用[共享项目](/learn/team.html)一节中的两个副本追踪命令，或[在浏览器中探索配置优先级](/concepts/explore.html)。

## 1. 查找输入 {#_1-find-the-inputs}

仓库包含[第 3 章](/learn/env.html)中的默认值。

```toml [mise.toml]
[tools]
node = "24"

[env]
GUEST = "world"
```

只有你的工作副本包含第二个文件。

```toml [mise.local.toml]
[env]
GUEST = "Ada"
```

在两个检出目录的根目录运行 `mise config`。两者都应列出 `mise.toml`。只有原始副本会列出 `mise.local.toml`，该文件对 `GUEST` 具有更高的[优先级](/configuration.html#configuration-hierarchy)。如果看到其他文件，请检查父目录和当前[配置环境](/configuration/environments.html)。在[信任文件](/security.html#configuration-trust)前先审阅不熟悉的文件。

## 2. 选择工具 {#_2-select-tools}

在两个副本中运行 `mise ls --current node`。两者都从共享文件请求 `24`。[Node 后端](/lang/node.html)可能选中满足[该请求](/dev-tools/versions.html#how-requests-resolve)的不同已安装版本。[锁文件](/dev-tools/mise-lock.html)可以固定版本。要了解问候语中的名字来自哪里，请沿着任务查看 `main.mjs`。

## 3. 构造环境 {#_3-construct-the-environment}

mise 将选中的 Node 加入任务的 `PATH`，并将最终采用的 `[env]` 值传给进程。`main.mjs` 中的这一行读取该值。

```js
console.log(greet(process.env.GUEST))
```

将 `GUEST` 移入 `[vars]` 后，[模板](/templates.html)可以使用它，但不会将它导出给 Node。将其保留在[`[env]`](/environments/)中，以便应用读取。

在每个目录运行 `mise run hello`。该任务运行 `node main.mjs`，所以 `hello` 在原始副本中输出 `Hello, Ada!`，在干净克隆中输出 `Hello, world!`。即使 Shell 没有[激活](/shell-setup.html)或 [Shim](/dev-tools/shims.html)，也能用 `mise exec -- node main.mjs` 验证相同的结果。

## 4. 调度任务 {#_4-schedule-work}

接下来在两个副本中运行 `mise run check`。用 `mise tasks info check` 查看[任务定义](/tasks/task-discovery.html)。它的两个[依赖](/tasks/architecture.html)可以同时运行。`syntax` 检查 `main.mjs` 而不执行它。`test` 运行[第 4 章的测试](/learn/tasks.html)，并传入自己的参数。

```js
assert.equal(greet("Ada"), "Hello, Ada!")
```

两项检查都会通过，因为它们都不依赖环境中的名字。提交共享默认值，并忽略 `mise.local.toml`。凭据应通过[密钥提供程序](/environments/secrets/)获取。

接下来，[在 CI 中运行检查](/learn/ci.html)，或在[交互试验场](/configuration/playground.html)中修改依赖。
