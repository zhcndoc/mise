---
description: "在不同提交上运行任务，并与当前检出副本的结果对照。"
---

# 测试其他 Git 修订版本 {#test-another-git-revision}

在不同提交上运行任务，并与当前检出副本的结果对照。

## 在其他修订版运行任务 {#run-tasks-at-another-revision}

`--at REV` 会在另一个 Git 提交中的状态下运行任务，不会更改当前检出目录。你可以用它回答“在 `main` 上运行这个测试也会失败吗？”之类的问题：

```sh
mise run --at main test
mise run --at HEAD~1 bench > before.txt
```

mise 会在状态目录下创建分离 HEAD 的 [`git worktree`](https://git-scm.com/docs/git-worktree) 并检出 REV，然后使用该修订版自己的配置、任务和工具运行任务。结束后会移除 worktree，任务失败、超时（`--timeout`）或按下 Ctrl-C 时也会清理。进程以任务的状态退出。REV 是提交，当前检出目录中的未提交变更不参与运行。

- 任务会在仓库根目录下与当前 mise 工作目录相同的相对目录中运行。worktree 目录使用当前检出目录的名称。
- 子模块初始化到 REV 所指定的状态，以现有克隆为参考，只获取其中缺少的对象。只有当前检出目录中运行位置或仓库内某个上级目录受信任，或者 REV 在该位置包含受信任的配置（如 `conf.d` 目录），才会初始化，因为子模块 URL 由 REV 决定。偏执模式下不会初始化子模块，即使配置通过 `trusted_config_paths` 获得信任。当前检出目录及 REV 仓库中的 Git 钩子均不会运行。
- 忽略的文件不会出现在新 worktree 中，例如 `target/`、`node_modules/` 或 `.env`。传入 `--at-setup CMD` 可进行准备。该命令会在任务启动前，以普通 shell 命令形式在 worktree 中与 mise 工作目录相对应的位置运行（不是任务的 `dir`），不会使用 mise 环境。`MISE_RUN_AT_SOURCE` 会设为当前检出目录，`MISE_RUN_AT_REV` 会设为该提交；任务运行时也会获得这两个变量：

  ```sh
  mise run --at main --at-setup 'cp -R "$MISE_RUN_AT_SOURCE/node_modules" .' test
  ```

  使用 `--dry-run` 时，mise 会打印准备命令而不执行。`--timeout` 只限制任务，不限制准备命令。

- 如果在一次 `--at` 运行中（即设置了 `MISE_RUN_AT_REV` 时）再次运行 `mise run --at`，命令会被拒绝。

- 仅在 worktree 内查找配置。因此，检出目录或 worktree 上方的 `mise.toml` 均不生效，全局配置除外。只有你可以读取该 worktree 的目录。

- 任务所需的[守护进程](/daemons.html)会像普通 `mise run` 一样在运行结束后继续运行，但其项目目录会随 worktree 一起删除。`mise daemons prune` 会停止这些守护进程并删除其状态。

REV 中的配置属于同一项目的另一个提交，因此它与仓库主检出目录共享[信任状态](/cli/trust.html)，和其他链接 worktree 一样。如果主检出目录未受信任，`--at` 会在任何内容启动前拒绝运行。mise 不会单独信任 REV 中的配置：不会通过提示、`--yes` 或 `mise run` 对当前运行目录配置采用的方式来信任。在[安全模式](/paranoid.html)中，信任与文件路径和内容绑定；由于每次运行都会创建新路径，REV 中的配置始终不受信任。

返回[运行任务](/tasks/running-tasks.html)。
