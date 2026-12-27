---
description: "从 nvm、pyenv、direnv 和 Make 迁移，在本地保存凭据，并在 uv 虚拟环境中运行 Python 测试。"
---

# 日常工作流 {#everyday-workflows}

每个示例都独立可用。将配置块保存为项目根目录下的 `mise.toml`，审阅后在该目录运行检查。

## 保留 nvm 和 pyenv 的版本文件 {#version-files}

从带有 `.nvmrc` 和 `.python-version` 的仓库开始，每个文件都包含一个支持的数字版本。如果 `.envrc` 只导出应用运行模式，可将该值移到同一份配置中。

```toml
[settings]
idiomatic_version_file_enable_tools = ["node", "python"]

[env]
APP_MODE = "development"

[tasks.versions]
run = ["node --version", "python --version", "node -p process.env.APP_MODE"]
```

运行 `mise install` 和 `mise run versions`。预期看到项目的两个版本，最后是 `development`。通过 `mise ls --current` 核对两个文件的路径。对于导出逻辑更复杂的脚本，请参照 [direnv 指南](/direnv.html)。

## 将凭据排除在 Git 之外 {#credentials}

使用 Git 和 POSIX Shell，在创建 `.env.local` **之前**，将其加入 `.gitignore`，并通过 `git check-ignore .env.local` 验证。先用一行虚拟值 `APP_TOKEN=example` 试验，并确保没有继承 `APP_TOKEN`。

```toml
[env]
APP_MODE = "development"
_.file = { path = ".env.local", redact = true }

[tasks.check-token]
run = 'test -n "$APP_TOKEN" && echo "Token present"'
```

`mise run check-token` 应输出 `Token present`，但不会打印具体值。文件仍以明文保存在磁盘上，子进程也能读取其中的变量。需要缩小访问范围时，请使用[密钥提供程序](/environments/secrets/)。只提交配置和忽略规则。

## 每次迁移一个 Make 目标 {#make}

对于已安装 Make 且有可用的 `make test` 目标的仓库，请先保留旧入口并教团队使用新入口。

```toml
[tasks.test]
run = "make test"

[tasks.check]
depends = ["test"]
```

运行 `mise run check`，将结果与 `make test` 对照。调用方开始使用任务后，就可以在配置中用实际测试命令替换 `make test`。避免让 Make 目标反过来调用同一任务。

## 使用 uv 运行 Python 测试 {#uv}

对于有 `tests` 目录、采用标准库 `unittest` 且没有外部依赖的 Python 软件包，可以让 uv 创建环境，并显式使用其解释器。本示例使用 POSIX 路径。

```toml
[tools]
python = "3.14"
uv = "latest"

[tasks.venv]
run = "uv venv --python python .venv"
outputs = [".venv/pyvenv.cfg"]
sources = ["mise.toml"]

[tasks.test]
depends = ["venv"]
run = ".venv/bin/python -m unittest discover -s tests"
```

在 Git 中忽略 `.venv/`。在新检出的副本中运行 `mise run test`，检查测试数量和 `OK`。如果已有 `uv.lock`，请改用 [uv sync](/mise-cookbook/python.html#mise-uv)。
