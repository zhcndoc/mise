---
description: "用可以撤销的第一步，从 asdf、nvm、pyenv、direnv、Make 或软件包脚本迁移。"
---

# 切换到 mise {#switch-to-mise}

记录当前可用的版本和测试命令。选择一个项目，先通过 `mise exec` 试运行，再更改 Shell 启动文件。这样可以继续使用平常的 Shell 来比较结果。

| 目前使用 | 第一步 | 检查 |
| ------------ | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| asdf | 保留 [.tool-versions](/dev-tools/comparison-to-asdf.html) 并运行 `mise install` | 查看 `mise ls --current` |
| nvm 或 pyenv | 启用下面的版本文件 | 对比 `mise exec -- node -v` 或 `mise exec -- python -V` 与原有结果 |
| direnv | 将一个字面量导出移到 [env](/direnv.html) | 在子进程中对比一个非机密变量 |
| Make 或 npm | 将一个目标包装为[任务](/mise-cookbook/workflows.html#make) | 在同一检出副本中运行两个入口 |

对于依赖自动化，请先[对比 Renovate 和 Dependabot 规则](/dev-tools/update-migration.html)与 mise 的实验性 GitHub 更新拉取请求，再更改调度时间。

## 保留现有版本文件 {#keep-existing-version-files}

如果项目使用 `.nvmrc` 和 `.python-version`，请把以下内容加入 `mise.toml` 并运行 `mise install`。移除不使用的运行时对应的条目。

```toml
[settings]
idiomatic_version_file_enable_tools = ["node", "python"]
```

将版本请求添加到 `[tools]` 之前，先检查 `mise ls --current` 显示的来源。为同一版本定义第二个来源，可能会掩盖第一个来源的更新。

## 最后切换 Shell {#switch-the-shell-last}

通过 mise 运行现有的测试命令。结果一致后，禁用旧管理器用于该运行时的启动行，[激活 mise](/shell-setup.html)，然后打开新终端。再次比较直接运行命令的结果。如果出现差异，请恢复原有启动行并[检查 PATH 顺序](/diagnose.html)，再移除任何已安装的内容。团队推广请参阅[在仓库中采用 mise](/walkthrough.html)。
