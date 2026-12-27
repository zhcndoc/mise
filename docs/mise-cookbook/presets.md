---
description: "编写全局 mise 任务，为新项目添加工具和任务，例如 Python 与 uv 环境。"
---

# 项目脚手架任务 {#project-scaffolding-tasks}

脚手架任务是全局配置中的[文件任务](/tasks/file-tasks.html)，使用 `mise use` 和 `mise tasks add` 初始化新项目的 `mise.toml`。

如果想让项目实时共享任务定义，无需向每个仓库复制任务，请在同一 monorepo 内用[任务模板](/tasks/templates.html)，或在不同仓库间用[远程 Git 引入](/tasks/task-discovery.html#remote-git-includes)。

## Scaffold a Python project {#example-python-preset}

创建全局任务目录：

```sh
mkdir -p ~/.config/mise/tasks/scaffold
```

File tasks in `~/.config/mise/tasks` are
[global tasks](/tasks/task-discovery.html#global-tasks), available in every
directory. Save this script as `~/.config/mise/tasks/scaffold/python`:

```bash [~/.config/mise/tasks/scaffold/python]
#!/usr/bin/env bash
#MISE description="Add Python, uv, ruff, and standard tasks to the current project"
#MISE dir="{{cwd}}"
#USAGE arg "[version]" default="3.14" help="Python version"
#USAGE flag "--force" help="Replace existing tasks with the same names"
set -euo pipefail

existing_tasks="$(mise tasks ls --no-global --hidden --name-only | sed 's|^//[^:]*:||; s|^:||')"

add_task() {
  local name="$1"
  shift
  if [[ "${usage_force:-false}" != "true" ]] && printf '%s\n' "$existing_tasks" | grep -qxF "$name"; then
    echo "Skipping existing task '$name' (pass --force to replace it)"
    return
  fi
  if [[ "${usage_force:-false}" == "true" ]]; then
    mise tasks add --force "$name" "$@"
  else
    mise tasks add "$name" "$@"
  fi
}

mise use "python@${usage_version}" uv@latest ruff@latest

add_task sync \
  --description "Sync locked dependencies" \
  -- uv sync --locked

add_task lint \
  --description "Lint with ruff" \
  --alias l \
  -- ruff check .

add_task test \
  --description "Run tests with pytest" \
  --alias t \
  --depends sync \
  -- uv run --locked pytest
```

<span v-pre>`#MISE dir="{{cwd}}"`</span> 会在调用任务的目录运行任务，而不是在 `~/.config/mise`。子目录名称会成为任务的命名空间（`scaffold:python`），而 `#USAGE` 注释会声明可选的 `version` 参数（`$usage_version`）及 `--force` 标志（`$usage_force`）。

`add_task` 辅助函数会在添加每个任务前检查 `mise tasks ls --no-global --hidden --name-only` 的结果（会去掉 `//projects/api:` 等 monorepo 路径前缀），若 `mise tasks ls` 失败则会停止。仓库已定义 `sync`、`lint` 或 `test` 时，除非显式传入 `--force`，否则脚本会保留这些任务，避免触发 `mise tasks add` 已弃用的隐式覆盖。`mise tasks add --force` 会更新 `mise.toml`；如果 `mise.local.toml` 等更高优先级的文件也定义了同名任务，请在那里更新或移除该任务（或传入 `--env local`），以免覆盖生成的任务。

Make the script executable:

```sh
chmod +x ~/.config/mise/tasks/scaffold/python
```

## Use it in a new project {#use-it-in-a-new-project}

```sh
mkdir my-project
cd my-project
mise run scaffold:python
mise exec -- uv init --bare
mise exec -- uv add --dev pytest
```

可传入版本参数，例如 `mise run scaffold:python 3.13`，选择另一个 Python 发行版，或传入 `--force` 替换现有任务。该任务会安装 Python、uv 和 ruff，并写入以下 `mise.toml`：

```toml [mise.toml]
[tools]
python = "3.14"
ruff = "latest"
uv = "latest"

[tasks.sync]
description = "Sync locked dependencies"
run = "uv sync --locked"

[tasks.lint]
description = "Lint with ruff"
alias = "l"
run = "ruff check ."

[tasks.test]
description = "Run tests with pytest"
alias = "t"
depends = ["sync"]
run = "uv run --locked pytest"
```

随后 uv 会创建 `pyproject.toml`、`uv.lock` 和 `.venv`。添加代码和测试后，运行 `mise run test` 或 `mise run lint`。提交 `mise.toml`、`pyproject.toml` 和 `uv.lock`，并将 `.venv/` 加入 `.gitignore`。

## 无需复制即可共享可复用任务 {#share-reusable-tasks}

脚手架会将任务定义复制到每个项目，因此各仓库可独立定制。团队仓库需要随同一套任务保持同步时：

- 在 monorepo 内使用 [`[task_templates]`](/tasks/templates.html)，让各个软件包通过 `extends = "..."` 继承共享模板。
- 使用 [`task_config.includes`](/tasks/task-discovery.html#remote-git-includes) 和固定修订版本的 `git::` URL（实验性），从中央仓库拉取共享任务：

```toml [mise.toml]
[settings]
experimental = true

[task_config]
includes = [
  "git::https://github.com/myorg/shared-tasks.git//python?ref=v1.0.0",
  "mise-tasks",
  ".mise/tasks",
]
```

引入远程 `git::` 任务需要 `experimental = true`。由于 `task_config.includes` 会替换 mise 的[默认任务目录](/tasks/task-discovery.html#default-task-directories)，请将仓库使用的本地任务目录列在 `git::` 条目之后，以便继续加载本地已有任务，并允许其覆盖共享任务。
