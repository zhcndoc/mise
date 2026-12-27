---
description: "为共享数据库、端口或其他资源的任务指定同一把锁，限制同时运行的任务数量。"
---

# 限制并发任务数 {#limit-concurrent-tasks}

为共享数据库、端口或其他资源的任务指定同一把锁，限制同时运行的任务数量。

## `lock`

类型：`bool | string | { name, count?, if_pool? } | (string | { name, count?, if_pool? })[]`。默认值：未设置。

任务运行命令期间持有的资源锁。如果某次运行需要的锁正被另一次运行持有，它会等待锁释放，让共享资源的任务依次执行，避免冲突。多个代理或终端在不同工作树中同时运行相同任务时，这项功能尤其有用。

```mise-toml
[tasks.test]
run = "pytest"
lock = "test-db"

[tasks."e2e:ios"]
run = "./scripts/e2e-ios.sh"
lock = ["ios-simulator", "test-db"]

[tasks.migrate]
run = "./scripts/migrate.sh"
lock = true
```

- 某个名称会在本机所有项目中被使用该名称的任务间共享。请使用具体名称，例如 `shop-test-db`，而不是 `db`。
- 锁名称可以使用[模板](/templates.html)，例如 <code v-pre>lock = "{{config_root}}/package-lock.json"</code> 会只在该项目的任务间共享，而不是在机器上的所有项目间共享。
- 设为 `true` 时，同一仓库的所有 worktree 中，同一任务同时只能运行一次。其他仓库中的同名任务不受影响。
- 对于锁数量超过 1 的情况，`{ name = "...", count = N }` 可以一次获取该锁的 N 个槽位，适用于 CPU 或内存等有容量上限而非唯一的资源。参见[具有多个槽位的锁](/tasks/resource-locks.html#locks-with-several-slots)。
- 设为 `{ name = "...", if_pool = true }` 时，仅在机器的 [`task.lock_pools`](/configuration/settings.html#task.lock_pools) 声明了该名称时获取锁，其他机器直接运行。这样，有 `xcode = "2"` 等锁池的机器可使用锁池，其他机器无需等待同一个排他锁。可与 `count` 一起使用。
- 设为 `false` 或空列表时不获取锁，可用于关闭模板设置的锁。

锁名不能包含逗号，也不能以 `:` 加数字结尾，因为 `MISE_TASK_LOCKS` 用逗号连接名称，并用冒号加数字表示锁的槽位编号。

任务在依赖全部完成、且 mise 确定它必须运行后获取锁。被 `skip_if` 或仍为最新的 `sources` 跳过，以及从[缓存](/tasks/incremental-builds.html#cache)恢复的任务都无需等待。锁会保留到最后一条命令（包括其 `run` 条目启动的任务）结束，无论如何结束都会释放。多个锁按名称排序获取。同一次 `mise run` 中指定同一锁的两个任务也会依次运行。

锁以文件形式保存在 `$MISE_STATE_DIR/task-locks` 下，并使用操作系统文件锁。因此，持有锁的 mise 进程一旦退出（即使被强制结束），锁就会释放。任务在后台遗留的命令不会继续持有锁。

如果每个工作树都可以拥有各自的资源副本，优先采用这种方式而不是加锁：[守护进程](/daemons/worktrees.html)会为每个工作树分配独立端口和数据。

### 等待锁 {#waiting-for-a-lock}

任务等待时会让出 `--jobs` 槽位，使同次运行中的其他任务可以继续。mise 会显示当前锁的持有者：

```text
[test] waiting for lock test-db, held by test in ~/src/shop-pr-42 (pid 4121, for 2m10s)
[test] got lock test-db after 3m02s
```

任务的 [`timeout`](/tasks/task-configuration.html#timeout) 从取得所有锁后开始计时。若要限制等待时长，请设置 [`task.lock_timeout`](/configuration/settings.html#task.lock_timeout) 或传入 `mise run --lock-timeout 5m`。超时后任务会失败并指出持有者。

任务会一次性获取锁、`--jobs` 名额和终端使用权，并持有到任务结束。其 `{ task = ... }` 和 `{ tasks = [...] }` 条目启动的任务会在同一名额下运行，不会另行获取锁。因此，持有锁的运行不会等待同一次运行中另一个任务持有的资源，而那个任务又在等待该锁。未设置 [`interactive`](/tasks/task-configuration.html#interactive) 的锁定任务会与其他任务共享终端，因此它启动的任务无法提示输入[密钥](/tasks/task-configuration.html#secrets)，而由它启动的交互任务会失败；请改为在锁定任务上设置 `interactive = true`。

### 嵌套任务中的锁 {#locks-in-nested-tasks}

任务命令可通过 `MISE_TASK_LOCKS` 查看当前持有的锁。通过嵌套 `mise run` 或 `{ task = ... }` 条目启动的子任务已继承这些锁，不会等待父任务。子任务只能再获取排序位置晚于继承锁的锁；否则会失败，并提示你将该锁添加到父任务，从而避免两个运行各持有对方正在等待的锁。

### 具有多个槽位的锁 {#locks-with-several-slots}

锁是一个槽位池。默认情况下每个名称只有一个槽位，因此同一时间只有一次运行可持有它。可在每台机器上通过 [`task.lock_pools`](/configuration/settings.html#task.lock_pools) 为名称配置多个槽位，再由任务按需获取：

```toml
# ~/.config/mise/config.toml
[settings.task.lock_pools]
cpu = "8"
```

```toml
[tasks.lint]
run = "..."
lock = "cpu" # one slot

[tasks.test]
run = "..."
lock = [{ name = "cpu", count = 4 }, "test-db"]
```

这里，只要 `lint` 和 `test` 合计需要的槽位不超过 8 个，就可以同时运行。槽位不足的运行会等待。任务会一次性获取全部 `count` 个槽位，或一个也不获取，因此不会有两个等待任务各占一部分槽位并互相等待。槽位不足的任务也会给需求更小的任务留出空间。`count` 超过锁池大小时会占用整个锁池。等待中的任务不排队，因此持续到来的小任务可能让大任务一直等下去。需要避免这种情况时，可让大任务获取整个锁池。

`MISE_TASK_LOCKS` 会列出任务持有的槽位，例如 `cpu,cpu:2,cpu:5,cpu:6`：第一个槽位使用裸名称，其余槽位追加 `:N`。任务可利用这些编号选择其他运行任务未占用的资源，例如测试数据库或端口。嵌套任务若需要的槽位数不超过父任务持有的数量，会共享父任务的槽位；若需要更多槽位则会失败，因为多个父任务可能分别等待对方占用的槽位。

请在每台机器的同一处配置槽位数量，通常使用全局配置，不要在每个项目中分别设置：如果不同运行对同一池使用不同容量，实际并发可能超过较小的配置值。

返回[任务配置](/tasks/task-configuration.html)。
