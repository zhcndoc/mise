---
description: "通过 mise 安装项目在 .bazelversion 中固定的 Bazel 版本，或运行 Bazelisk。"
---

# Bazel

用 mise 运行 Bazel 构建、测试和 Starlark 格式化。如果项目的 `.bazelversion` 依赖 `last_green` 或 `rolling` 等选择器，请使用 Bazelisk；也可让 mise 直接安装 `.bazelversion` 中声明的确切 Bazel 版本。

## 用 Bazelisk 设置 Bazel 项目 {#using-bazelisk-instead}

Bazelisk 是一个启动器，会自行读取 `.bazelversion` 并下载指定 Bazel 版本，也支持 mise 无法解析的选择器。可以将其与 `buildifier` 配合使用，对 `BUILD` 和 Starlark 文件进行格式化：

```toml [mise.toml]
[tools]
bazelisk = "latest"
buildifier = "latest"

[env]
BAZELISK_HOME = "{{config_root}}/.cache/bazelisk"

[tasks.build]
description = "Build all Bazel targets"
alias = "b"
run = "bazelisk build //..."

[tasks.test]
description = "Run all Bazel tests"
alias = "t"
run = "bazelisk test --test_output=errors //..."

[tasks.fmt]
description = "Format BUILD and Starlark files"
run = "buildifier -r ."

[tasks.lint]
description = "Check BUILD and Starlark formatting"
alias = "l"
run = "buildifier -mode=check -r ."
```

`BAZELISK_HOME` 将 Bazelisk 下载的 Bazel 二进制文件保存在项目的 `.cache/bazelisk` 目录中（请将 `.cache/` 加入 `.gitignore`）。也可以省略这一行，让多个仓库共享 Bazelisk 默认的用户缓存。

在同时包含 `MODULE.bazel`（或 `WORKSPACE`）与 `.bazelversion` 的 Bazel 工作区运行：

```sh
mise install
mise exec -- bazelisk --version
mise run build
mise run test
mise run lint
```

`.bazelversion` 选择的是 Bazel 版本，而不是 Bazelisk 版本，因此为 `bazelisk` 启用惯用版本文件不会产生作用。

## 直接使用项目的 `.bazelversion` {#use-a-project-s-bazelversion}

如果 `.bazelversion` 固定了具体版本，而你希望 mise 自行管理、缓存和锁定 `bazel` 二进制文件，请在 `mise.toml` 中为 `bazel` 启用[工具原生的版本文件](/dev-tools/versions.html#idiomatic-version-files)：

```toml [mise.toml]
[settings]
idiomatic_version_file_enable_tools = ["bazel"]

[tools]
buildifier = "latest"

[tasks.build]
description = "Build all Bazel targets"
alias = "b"
run = "bazel build //..."

[tasks.test]
description = "Run all Bazel tests"
alias = "t"
run = "bazel test --test_output=errors //..."

[tasks.fmt]
description = "Format BUILD and Starlark files"
run = "buildifier -r ."

[tasks.lint]
description = "Check BUILD and Starlark formatting"
alias = "l"
run = "buildifier -mode=check -r ."
```

也可以从命令行添加这项设置：

```sh
mise settings add --local idiomatic_version_file_enable_tools bazel
```

`--local` 会将此设置写入项目的 `mise.toml`，因此所有克隆项目的人都会读取 `.bazelversion`。去掉 `--local` 则会改为在全局配置中启用，让你的所有项目都使用此设置。

例如，项目可通过以下文件选择 Bazel 9.2.0：

```text [.bazelversion]
9.2.0
```

在该项目目录中安装所选工具并检查 Bazel：

```sh
mise install
mise exec -- bazel --version
```

`mise tool bazel --requested` 会显示 mise 读取的版本请求。如果项目还在 `mise.toml` 的 `[tools]` 中设置了 `bazel`，请移除该条目，以 `.bazelversion` 为唯一版本来源。

## 检查 mise 可读取的值 {#supported-values}

mise 只读取 `.bazelversion` 的第一行。它接受具体的发行版本，包括候选版本和预发布版本：

| 值                                                       | mise 是否读取 |
| -------------------------------------------------------- | ------------- |
| `7.2.1`                                                  | 是            |
| `8.0.0rc1`                                               | 是            |
| `5.0.0-pre.20210317.1`                                   | 是            |
| `latest`, `latest-1`, `last_green`, `last_rc`, `rolling` | No            |
| `8.x`, `8.*`                                             | No            |
| 提交哈希或 `<FORK>/<VERSION>`                            | 否            |

遇到不支持的值时，即使后续行包含支持的版本，也不会生成版本请求。仓库需要使用这些选择器时，请使用上文的 [Bazelisk](#using-bazelisk-instead)。要独立于这种文件选择 Bazel，请在 `mise.toml` 中设置：

```sh
mise use bazel@9.2.0
```
