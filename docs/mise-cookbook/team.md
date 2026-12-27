---
description: "在 monorepo 中共享检查、运行编程代理的检查、构建小型 Docker 镜像，并预览 macOS 设置。"
---

# 团队自动化 {#team-automation}

## 在根目录检查两个软件包 {#monorepo}

从 `packages/api` 和 `packages/web` 下的两个 npm 软件包开始。每个包都应已安装依赖，并有 `test` 脚本。在根目录的 `mise.toml` 中加入以下内容。

```toml
monorepo_root = true

[monorepo]
config_roots = ["packages/api", "packages/web"]

[tools]
node = "24"

[tasks.check]
depends = ["//packages/api:test", "//packages/web:test"]
```

将以下内容保存为**每个**软件包目录中的 `mise.toml`。

```toml
[tasks.test]
run = "npm test"
```

用 `mise tasks --all` 验证两个任务名称。`mise run check` 应在各自的目录中运行两组测试。要单独排查故障，请运行 `mise run //packages/api:test`。请参阅 [monorepo 任务](/tasks/monorepo.html)。

## 给编程代理提供检查命令 {#agents}

在 `tests/` 中包含 Python 标准库测试的仓库里，让非交互式代理可以使用 mise 二进制文件和一份审阅过的检出副本。

```toml
[tools]
python = "3.14"

[env]
APP_MODE = "test"

[tasks.verify]
run = ["python -V", "python -m unittest discover -s tests"]
```

在代理说明中加入 `Run mise run verify from the repository root`。先在新终端中运行 `mise run verify`。两个会话都应使用 Python 3.14，且测试数量一致。如果需要为任意命令配置环境，请参阅[编程代理](/agents.html)。

## 发布无需构建工具的静态二进制文件 {#docker}

如果 Linux 上的 Go 项目在根目录有 main 包、不需要 cgo，且没有运行时数据文件，请将以下内容保存为 `mise.toml`。

```toml
[tools]
go = "1.27"

[env]
CGO_ENABLED = "0"

[tasks.build]
run = "go build -o /app/server ."
```

在受信任的检出副本中，使用 Docker 与以下 `Dockerfile`。通过 `.dockerignore` 将私有文件、本地覆盖和 Git 元数据排除在构建上下文之外。

```dockerfile
FROM ghcr.io/jdx/mise:debian AS build
WORKDIR /app
COPY . .
RUN mise trust && mise run build

FROM scratch
COPY --from=build /app/server /server
USER 65532:65532
ENTRYPOINT ["/server"]
```

运行 `docker build -t hello-server .` 和 `docker run --rm hello-server`。确认程序输出正常的启动信息。只有可执行文件会进入最终镜像。如果服务会发起 TLS 请求，还需添加 CA 证书。固定构建镜像的方法见 [Docker 镜像](/mise-cookbook/docker.html)。

## 预览新 Mac 的设置 {#mac}

在安装了 mise 和 Zsh 的 macOS 上，从新建的个人设置目录开始，使用这份 `mise.toml`。

```toml
[bootstrap.mise_shell_activate]
zsh = true

[tools]
node = "24"
python = "3.14"

[tasks.bootstrap]
run = ["node --version", "python --version"]
```

用 `mise bootstrap --dry-run` 查看将修改的 Shell 文件和将安装的工具。要应用这些改动，运行 `mise bootstrap`。打开新 Shell 前，应已看到两个版本都完成安装。可保留此目录以便再次运行，或将设置合并到全局配置中。详情见[机器设置](/bootstrap/setup.html)。
