---
description: "在 GitHub Actions 中运行 Hello 的检查任务，使用与本机相同的 mise.toml。"
---

# 6. 在 CI 中运行 {#_6-run-in-ci}

在原来的 [Hello 仓库](/learn/team.html)中，将以下内容保存为 `.github/workflows/check.yml`。本示例使用 GitHub Actions。对于其他 CI 系统，请[在执行器上安装 mise](/continuous-integration.html)，再运行同一任务。

```yaml [.github/workflows/check.yml]
name: Hello
on: [push]
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: jdx/mise-action@v5
      - run: mise run check
```

此 Action 会安装 mise 和项目所需工具。任务会自行加载环境，因此工作流无需激活 Shell 或另行指定 Node 版本。提交工作流。下次推送到启用了 Actions 的 GitHub 仓库时，在 **Hello** 下应看到一项通过的测试。

**试一试。**添加一个包含 `run: mise run hello` 的步骤。预测执行器会打印哪个名字。如果不使用 GitHub，可使用第 5 章的干净克隆在本地验证。执行器从已提交的 `mise.toml` 读取 `world`。如果这个值出乎意料，请[比较两份检出副本](/concepts/)。

[下一步 · 锁定运行时](/learn/lock.html)
