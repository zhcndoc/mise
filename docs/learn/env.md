---
description: "通过环境给 Hello 传入一个名字，并让个人设置留在版本控制之外。"
---

# 3. 加载变量 {#_3-load-variables}

保留[第 2 章](/learn/runtime.html)中的 `hello.mjs`。在另一个文件中添加命令行入口。

```js [main.mjs]
import { greet } from "./hello.mjs"

console.log(greet(process.env.GUEST))
```

在 `mise.toml` 中添加共享默认值。完整文件如下

```toml [mise.toml]
[tools]
node = "24"

[env]
GUEST = "world"
```

运行 `mise exec -- node main.mjs`。预期输出 `Hello, world!`。

## 保留个人覆盖设置 {#keep-a-personal-override}

创建 `mise.local.toml` 之前，先将它加入 `.gitignore`。本练习请使用无关紧要的值。

```toml [mise.local.toml]
[env]
GUEST = "Ada"
```

**试一试。**再次运行命令。由于本地文件优先，你应看到 `Hello, Ada!`。[查看配置顺序](/concepts/explore.html)，并把值换成你自己的名字。后面的示例假设本地名字为 Ada。

忽略规则只会阻止 Git 纳入尚未跟踪的文件。凭据请使用[密钥提供程序](/environments/secrets/)，并避免在任务或日志中打印相关值。

[下一步 · 添加测试和任务](/learn/tasks.html)
