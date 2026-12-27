---
description: "将 Node 24 写入 mise.toml，并编写使用项目运行时的问候程序。"
---

# 2. 选择运行时 {#_2-choose-a-runtime}

在[第 1 章](/learn/run.html)创建的空 `hello` 目录中，运行 `mise use node@24`。默认设置下，该命令会按需安装 Node，并将这个请求写入 `mise.toml`。

```toml [mise.toml]
[tools]
node = "24"
```

将以下内容保存为同一目录下的 `hello.mjs`。

```js [hello.mjs]
export function greet(name) {
  return "Hello, " + name + "!"
}
```

```sh
mise exec -- node --input-type=module -e 'import { greet } from "./hello.mjs"; console.log(greet("world"))'
```

你应该看到 `Hello, world!`。命令中可以省略版本，因为 mise 会从项目配置中读取它。

**试一试。**运行 `mise ls --current`。找到请求 `24`、已安装的完整版本，以及指定该版本的文件路径。

[下一步 · 让名字可配置](/learn/env.html)
