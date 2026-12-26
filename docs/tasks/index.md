---
description: "使用项目的工具和环境运行构建、测试和部署。"
---

# 任务

A task is a named command or script that runs with your project's tools and
environment variables. Use tasks for builds, tests, linters, development
servers, and other commands that teammates and CI should run the same way.

## 运行你的第一个任务

在项目目录的 `mise.toml` 中添加工具、环境变量和任务：

```mise-toml [mise.toml]
[tools]
node = "24"

[env]
APP_ENV = "development"

[tasks.check-env]
description = "Print the active Node version and APP_ENV"
run = 'node -e "console.log(process.version, process.env.APP_ENV)"'
```

Run it with [`mise run`](/cli/run.html):

```sh
mise run check-env
```

```text
[check-env] $ node -e "console.log(process.version, process.env.APP_ENV)"
v24.x.x development
```

mise 会先打印要运行的命令，再打印命令的输出。无须激活 Shell，`mise run` 会加载项目配置，将 `[tools]` 和 `[env]` 注入任务环境，并在任务启动前安装缺失的工具，除非关闭了 [`task.run_auto_install`](/configuration/settings.html#task.run_auto_install)。运行 `mise tasks ls` 可列出任务，运行 `mise tasks info check-env` 可查看任务的定义位置。

## 选择任务格式

| Format                               | Use it when                                                                       | Where it lives                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [TOML tasks](/tasks/toml-tasks.html) | The command fits on a line or two, or the task mostly runs other tasks.           | `[tasks.<name>]` in `mise.toml`                                 |
| [File tasks](/tasks/file-tasks.html) | The script is long enough to benefit from your editor's highlighting and linting. | An executable script in `mise-tasks/` or another task directory |

Both formats use the same runner and accept most of the same properties. Start
with TOML and move a script into a file when it grows. Either format can inherit shared
settings from a [task template](/tasks/templates.html).

## Write a task as a script

将脚本保存为 `mise-tasks/check-env`：

```sh [mise-tasks/check-env]
#!/usr/bin/env bash
#MISE description="Print the active Node version and APP_ENV"
set -euo pipefail
printf 'node %s (APP_ENV=%s)\n' "$(node --version)" "$APP_ENV"
```

在 Linux 和 macOS 上，先用 `chmod +x mise-tasks/check-env` 赋予它执行权限，再运行 `mise run check-env`。请只在该文件或上面的 TOML 任务中选择一处定义 `check-env`。[文件任务](/tasks/file-tasks.html#windows)介绍了 Windows 如何判断哪些文件是任务。

## Group tasks with dependencies

A task with only `depends` runs other tasks. The prerequisites can run in
parallel; their order in `depends` does not set a sequence:

```mise-toml [mise.toml]
[tools]
node = "24"

[tasks.check]
description = "Run linting and tests"
depends = ["lint", "test"]

[tasks.lint]
run = "npx eslint ."

[tasks.test]
env = { NODE_ENV = "test" }
run = "node --test"
```

`mise run check` 并行运行 `lint` 和 `test`，两者的 `PATH` 上都有 Node 24，`test` 还会设置 `NODE_ENV=test`。如果必须等上一步结束才能开始下一步，请改用[运行步骤](/tasks/architecture.html#run-steps-in-order)。

## 构建任务工作流

- [Running tasks](/tasks/running-tasks.html): select tasks by name or pattern,
  pass arguments, and control parallelism and output. Tasks also receive
  [variables that describe the task](/tasks/running-tasks.html#task-environment).
- [Task arguments](/tasks/task-arguments.html): give a task a command-line
  interface with validation, `--help`, and completions.
- [Dependencies and execution order](/tasks/architecture.html): choose between
  `depends`, `wait_for`, `depends_post`, and run steps.
- [Task discovery and precedence](/tasks/task-discovery.html): where mise finds
  tasks and which definition wins.
- [Task templates](/tasks/templates.html): share tools, environment variables,
  and arguments across tasks.
- [内置 Shell](/tasks/builtin-shell.html)：使用 `shell = "mise"` 在 Linux、macOS 和 Windows 上运行可移植的内联命令（实验性）。
- [矩阵运行](/tasks/matrix.html)：按工具版本的每种组合各运行一次任务，可以在本地运行，也可以让每个单元对应一个 CI 作业（实验性）。
- [Task caching](/tasks/caching.html): skip or restore work whose inputs have
  not changed.
- [远程任务缓存](/tasks/remote-cache.html)：在 CI 和开发者机器之间共享制品缓存条目（实验性）。
- [远程任务执行](/tasks/remote-execution.html)：使用 `mise run --on` 通过 SSH 在另一台机器上运行任务，并将声明的输出同步回来（实验性）。
- [Monorepo tasks](/tasks/monorepo.html): run tasks across several project
  roots.
- [工作区项目图](/tasks/workspace-graph.html)：从 Cargo、uv、Go、Gradle 和 Node.js 工作区推断项目及依赖关系，供 `--affected` 和上游任务使用。
- [OpenTelemetry](/tasks/opentelemetry.html)：导出每次运行的跟踪数据，查看哪些任务运行缓慢或失败（实验性）。
- [Task configuration reference](/tasks/task-configuration.html): every task
  property and `task.*` setting.
