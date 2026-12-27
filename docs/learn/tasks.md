---
description: "为 Hello 编写测试，并为本地开发和 CI 提供同一个检查任务。"
---

# 4. 编写任务 {#_4-write-tasks}

在不依赖[第 3 章](/learn/env.html)所设本地名字的情况下测试函数。在项目根目录创建 `hello.test.mjs`。

```js [hello.test.mjs]
import assert from "node:assert/strict"
import test from "node:test"
import { greet } from "./hello.mjs"

test("greets the guest", () => {
  assert.equal(greet("Ada"), "Hello, Ada!")
})
```

将共享的 `mise.toml` 替换为这个完整版本。

```toml [mise.toml]
[tools]
node = "24"

[env]
GUEST = "world"

[tasks]
hello = "node main.mjs"
test = "node --test hello.test.mjs"
syntax = "node --check main.mjs"

[tasks.check]
depends = ["syntax", "test"]
```

运行 `mise run hello` 查看问候语，再用 `mise run check` 检查语法并运行测试。有空闲执行器时，两项依赖可同时开始。确认有一项测试通过并成功退出。

**试一试。**更改测试预期问候语中的标点。再次检查，找出失败的断言。继续前请恢复原来的预期值。再试着在[任务关系图](/configuration/playground.html)中修改依赖。

[下一步 · 共享干净的检出副本](/learn/team.html)
