---
description: "使用 mise 配置 Python 项目：requirements.txt 虚拟环境、uv 项目，以及带内联依赖的 uv 脚本。"
socialDescription: "使用 mise 配置 requirements.txt 虚拟环境、uv 项目或 uv 脚本。"
---

# Python

用 mise 设置 Python 项目：可以是基于 `requirements.txt` 和虚拟环境的项目、使用任务或 `[deps.uv]` 的完整 uv 项目，也可以是带内联依赖的独立脚本。Python 安装和虚拟环境设置请参阅 [Python](/lang/python.html)。

## Use a `requirements.txt` project with a virtualenv {#a-python-project-with-virtualenv}

本示例需要 `requirements.txt`、`app.py` 和 `tests/` 目录，且 `requirements.txt` 中包含 `pytest`。mise 会创建并激活 `.venv`，只有 `requirements.txt` 发生变化或缺少标记文件时，`install` 任务才会向虚拟环境安装依赖：

```toml [mise.toml]
[tools]
python = "3.14"
uv = "latest"
ruff = "latest"

[env]
_.python.venv = { path = ".venv", create = true }

[tasks.install]
description = "Install dependencies from requirements.txt"
alias = "i"
sources = ["requirements.txt"]
outputs = [".venv/.installed"]
run = [
  "uv pip install -r requirements.txt",
  '''python -c "from pathlib import Path; Path('.venv/.installed').touch()"''',
]

[tasks.app]
description = "Run the application"
depends = ["install"]
run = "python app.py"

[tasks.test]
description = "Run tests"
alias = "t"
depends = ["install"]
run = "python -m pytest tests/"

[tasks.lint]
description = "Lint the code"
alias = "l"
run = "ruff check ."
```

`install` 跟踪的是 `.venv/.installed` 而非 `.venv`，因为 `_.python.venv` 会在任务前创建空的 `.venv` 目录。如果 `requirements.txt` 通过 `-r` 引入其他文件（例如 `-r base.txt`），请也将这些文件加入 `sources`，以便改动后触发重新安装。设置 `depends = ["install"]` 后，运行 `mise run test` 或 `mise run app` 会自动安装缺失或已更新的软件包；没有改动时会跳过 `uv pip install`。要从头安装每个软件包，请移除 `.venv` 并运行 `mise run install`，或者运行 `mise exec -- uv pip install --reinstall -r requirements.txt`。

将 `.venv/` 加入 `.gitignore`。其他选项请参阅 [`_.python.venv`](/lang/python.html#python-venv)。

## Use a uv project {#mise-uv}

此示例用于通过 `uv init` 创建的项目（包含 `pyproject.toml`、`.python-version` 和 `uv.lock`，开发依赖中有 `pytest` 与 `ruff`）。mise 从 `.python-version` 读取 Python 版本，通过 `UV_PYTHON` 让 uv 使用 mise 的解释器，自动激活 `.venv`，并以任务形式提供常用项目命令：

```toml [mise.toml]
[settings]
idiomatic_version_file_enable_tools = ["python"]
python.uv_venv_auto = "create|source"

[tools]
uv = "latest"

[env]
UV_PYTHON = { value = "{{ tools.python.path }}", tools = true }

[tasks.sync]
description = "Sync locked dependencies"
sources = ["pyproject.toml", "uv.lock"]
outputs = ["{{ env.UV_PROJECT_ENVIRONMENT | default(value='.venv') }}/.synced"]
run = [
  "uv sync --locked",
  '''python -c "import os; from pathlib import Path; Path(os.environ.get('UV_PROJECT_ENVIRONMENT') or '.venv', '.synced').touch()"''',
]

[tasks.test]
description = "Run tests"
alias = "t"
depends = ["sync"]
run = "uv run --locked pytest"

[tasks.lint]
description = "Lint with ruff"
alias = "l"
depends = ["sync"]
run = "uv run --locked ruff check ."

[tasks.fmt]
description = "Format with ruff"
depends = ["sync"]
run = "uv run --locked ruff format ."
```

带有 `tools = true` 的 `UV_PYTHON` 会在 mise 加载 Python 后解析，因此 `uv sync` 和 `uv run` 会使用 mise 安装的解释器，无需另行下载。`tasks.sync` 会在当前 uv 环境（`.venv`，或设置了 `UV_PROJECT_ENVIRONMENT` 时指定的目录）中写入 `.synced` 标记，以免 `python.uv_venv_auto = "create|source"` 创建的空 `.venv` 让 `sync` 错以为依赖已经是最新的。

对于还没有 `uv.lock` 的新仓库，先运行 `mise install`，再执行一次 `mise exec -- uv sync`，生成 `uv.lock` 和 `.venv`。mise 通过 `uv.lock` 发现 uv 项目，所以该文件存在后，[`python.uv_venv_auto`](/lang/python.html#uv-projects)才会生效。如果只允许 uv 创建 `.venv`，请使用 `"source"` 代替 `"create|source"`。

在项目根目录运行 `mise run test`、`mise run lint` 或 `mise run fmt`。在已激活的 Shell 中，到下一个提示符时，`python` 也会解析到 `.venv/bin/python`。可不激活 Shell 直接验证：

```sh
mise exec -- python -c 'import sys; print(sys.executable)'
# /path/to/project/.venv/bin/python
```

### 使用 `[deps.uv]` 自动同步依赖 {#sync-with-deps-uv}

实验性的 [`[deps.uv]`](/dev-tools/deps.html) 提供程序会替代 `sync` 任务。只要 `pyproject.toml` 或 `uv.lock` 有变化，或缺少 `.venv`，它就会在 `mise run` 和 `mise exec` 前自动执行 `uv sync`。保留 `python.uv_venv_auto = "source"`，由 `[deps.uv]` 创建 `.venv`，并由 mise 激活：

```toml [mise.toml]
[settings]
experimental = true
idiomatic_version_file_enable_tools = ["python"]
python.uv_venv_auto = "source"

[tools]
uv = "latest"

[env]
UV_PYTHON = { value = "{{ tools.python.path }}", tools = true }

[deps.uv]
auto = true
run = "uv sync --locked"

[tasks.test]
description = "Run tests"
alias = "t"
run = "uv run --locked pytest"

[tasks.lint]
description = "Lint with ruff"
alias = "l"
run = "uv run --locked ruff check ."

[tasks.fmt]
description = "Format with ruff"
run = "uv run --locked ruff format ."
```

设置 `run = "uv sync --locked"`，可以防止自动提供程序在带 `--locked` 的任务运行前重写陈旧的 `uv.lock`。刚克隆项目且还没有 `.venv` 时，请在 `mise exec -- python` 前运行一次 `mise deps install uv`，使 `python.uv_venv_auto = "source"` 在第一条命令就能找到并激活 `.venv`（`uv run --locked ...` 任务已经在 `.venv` 中运行）。可以用以下命令检查提供程序状态或手动同步：

```sh
mise deps install uv --explain
mise deps install uv
```

### Share Python installs with uv {#syncing-python-versions-installed-by-mise-and-uv}

[`mise sync python --uv`](/cli/sync/python.html) makes the Python versions
installed by mise and by uv available to both. It shares installed
interpreters only: it does not change `.python-version`, select the project's
version, or sync packages. Use `uv sync` for project dependencies.

## Run scripts with inline dependencies {#uv-scripts}

A file task can run with `uv run` in its shebang and declare its dependencies
in a [PEP 723](https://peps.python.org/pep-0723/) block. uv installs them into a
cached environment the first time the script runs:

```python [mise-tasks/print_peps.py]
#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["requests<3", "rich"]
# ///

import requests
from rich.pretty import pprint

resp = requests.get("https://peps.python.org/api/peps.json", timeout=30)
resp.raise_for_status()
data = resp.json()
pprint([(k, v["title"]) for k, v in data.items()][:10])
```

`--script` is required when the file name does not end in `.py`. Declare uv in
`[tools]` as in the uv project recipe, make the file executable with
`chmod +x mise-tasks/print_peps.py`, and run it:

```sh
mise run print_peps
```

```text
[print_peps] $ ~/uv-project/mise-tasks/print_peps.py
Installed 9 packages in 8ms
[
│   ('1', 'PEP Purpose and Guidelines'),
│   ('2', 'Procedure for Adding New Modules'),
    #...
]
```

The same script also works inline as a `run` value in `mise.toml`; see
[TOML tasks](/tasks/toml-tasks.html#other-languages).
