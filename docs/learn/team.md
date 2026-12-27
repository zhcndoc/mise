---
description: "提交 Hello，并验证不依赖个人配置的干净克隆可以正常运行。"
---

# 5. 共享项目 {#_5-share-the-project}

你需要在 Git 中配置作者身份。在完成[第 4 章](/learn/tasks.html)后的项目根目录，确认 `.gitignore` 包含 `mise.local.toml`。初始化仓库，只暂存共享文件。

```sh
git init -b main
git add .gitignore mise.toml hello.mjs main.mjs hello.test.mjs
git status --short
git check-ignore mise.local.toml
```

最后一条命令应输出 `mise.local.toml`。否则先修正忽略规则。提交前查看暂存差异。

```sh
git commit -m "feat: add greeting and checks"
git clone . ../hello-clean
cd ../hello-clean
```

审阅克隆中的配置，信任该副本后运行它。

```sh
mise trust ./mise.toml
mise install
mise run check
mise run hello
```

预期同一测试通过，并输出 `Hello, world!`。在原目录中结果是 `Hello, Ada!`。如果想知道两处为何都通过，请[追踪两次运行](/concepts/)。

**试一试。**用 `cd ../hello` 回到原副本并运行 `mise run hello`。说明两个目录虽然位于同一提交，名字却不同的原因。将[新检出副本指南](/learn/join.html)分享给队友。

[下一步 · 在 CI 执行器中运行](/learn/ci.html)
