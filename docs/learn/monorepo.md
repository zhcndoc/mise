---
description: "给第二个项目添加自己的任务，同时沿用 Hello 仓库的 Node 版本。"
---

# 8. 添加第二个项目 {#_8-add-a-second-project}

为 [Hello 仓库](/learn/lock.html)添加一个文档项目。创建 `site` 目录。将根目录的 `mise.toml` 替换为以下内容。根级标志应放在第一个表前，使其作用于整个文件。

```toml [mise.toml]
monorepo_root = true

[monorepo]
config_roots = ["site"]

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

创建子项目配置。

```toml [site/mise.toml]
[tasks.preview]
run = """node -e "console.log('Site on ' + process.version)" """
```

审阅两份配置后，在根目录运行 `mise tasks --all`，查找 `//site:preview`。用 `mise run //site:preview` 运行它，预期看到 `Site on v24.`，后面接着完整的版本号。文档项目从根目录继承 Node。

**试一试。**进入 `site` 并运行 `mise run preview`。比较这次运行和使用限定名称时的结果。回到根目录运行 `mise run check`。要在 CI 中纳入文档项目，请参阅 [monorepo 任务](/tasks/monorepo.html)。

**进一步尝试。**在另一个项目中[修改共享库](/tasks/workspace-example.html)，并预测 CI 会测试哪些软件包。

[下一步 · 预览机器设置](/learn/machine.html)
