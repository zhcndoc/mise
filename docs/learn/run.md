---
description: "开始构建 Hello 项目，并在不更改 Shell 的情况下运行指定的 Node.js 版本。"
---

# 1. 运行工具 {#_1-run-a-tool}

使用 `mise --version` 确认[已安装 mise](/installing-mise.html)。在现有项目之外创建一个新目录。

```sh
mkdir hello
cd hello
mise exec node@24 -- node -p "process.versions.node"
```

预期看到以 `24.` 开头的版本。初次运行可能更久，因为 mise 会在需要时下载 Node。`--` 后的所有内容都是要启动的命令。只有这个进程及其子进程会获得临时环境。

**试一试。**直接运行 `node --version`。它可能输出其他版本，也可能提示找不到 Node。在新目录中查找 `mise.toml`。这两次调用都没有创建该文件。

[下一步 · 记录运行时](/learn/runtime.html)
