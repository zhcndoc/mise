---
description: "通过 mise 安装 Bun，并从 mise.toml、.bun-version 或 package.json 选择版本。"
---

# Bun

mise installs [Bun](https://bun.sh/) release binaries, including `bunx`, and
selects a version per project.

## Quick start

`mise.toml` 中已经有 Bun？请先[审阅检出副本](/learn/join.html)，再运行 `mise install` 并用 `mise ls --current bun` 检查结果。添加或更改版本请求时才需要 `mise use`。

为当前项目安装 Bun，并检查所选的可执行文件：

```sh
mise use bun@1
mise exec -- bun --version
```

`mise use` writes `bun = "1"` to `mise.toml`. Commit that file so teammates get
the same version request, and use `mise use -g bun@1` for a personal default
outside projects.

Update Bun with [`mise upgrade bun`](/cli/upgrade.html). `bun upgrade` replaces
the binary inside mise's install directory without changing the version mise
recorded.

## 在编辑器和 CI 中运行项目检查 {#project-checks}

对于包含 `*.test.ts` 文件的 Bun 项目，请将以下 `mise.toml` 放在项目根目录。

```toml
[tools]
bun = "1"

[tasks.test]
run = "bun test"
```

运行 `mise run test` 并确认执行的是预期的测试套件。在 [CI](/continuous-integration.html) 中，运行该任务前要安装相同的工具和项目依赖。要核对[编辑器设置](/ide-integration.html#diagnose-an-editor-mismatch)，请在项目根目录运行 `mise which bun`。

确认编辑器使用 Bun 运行测试。npm 脚本仍可通过 shebang 启动 Node。

## Choosing a version

在项目的日常使用中，[锁定或已安装的匹配项](/dev-tools/versions.html#how-requests-resolve)可以满足请求。重新查询时，`bun@1` 会选择最新的 1.x 发行版，`bun@1.3.14` 会选择指定版本，`bun@latest` 会选择最新发行版。用 `mise ls-remote bun` 列出可用版本。完整语法请参阅[版本请求](/dev-tools/versions.html)。

## 版本文件 {#version-files}

要读取 `.bun-version` 和 `package.json` 中的版本声明，请为 Bun 启用版本文件。

```sh
mise settings add idiomatic_version_file_enable_tools bun
```

This changes your global config. Add `--local` to enable it in the project's
`mise.toml` instead, so teammates get the same behavior. See
[idiomatic version files](/dev-tools/versions.html#idiomatic-version-files).

For example, this `package.json` selects Bun 1.3.14:

```json [package.json]
{
  "devEngines": {
    "runtime": { "name": "bun", "version": "1.3.14" }
  }
}
```

mise reads `devEngines.runtime` first, then `devEngines.packageManager`, then
the top-level `packageManager` field (for example,
`"packageManager": "bun@1.3.14"`). Each `devEngines` entry can be an object or
an array; mise reads the first entry of an array. The `engines` compatibility
field is not used to select a version.

When a `packageManager` declaration for the same version carries a
Corepack-style checksum, such as `bun@1.3.14+sha224.…`, mise installs Bun from
the npm registry and verifies the package against that checksum. See
[package-manager versions](/lang/node.html#package-manager-versions-in-package-json)
for the declaration formats.

## Global packages

mise sets no Bun environment variables. `bun add -g` installs packages under
Bun's own global directory (`~/.bun`, or `$BUN_INSTALL`) and their executables
in `~/.bun/bin`. mise does not add that `bin` directory to `PATH`. To install a CLI that every project can use, add it
as a tool with the [npm backend](/dev-tools/backends/npm.html), for example
`mise use -g npm:prettier`.

## How mise installs Bun

mise downloads the release archive for your platform from
[Bun's GitHub releases](https://github.com/oven-sh/bun/releases) and runs
`bun -v` to check it. On x64 CPUs without AVX2, mise picks Bun's `baseline`
build. On musl systems such as Alpine, or with the [`libc`](/configuration/settings.html#libc)
setting set to `musl`, it picks the `musl` build. Windows on arm64 gets the
native build from Bun 1.3.10 on, and the x64 baseline build for older versions.

归档会与 Bun 发布的 `SHASUMS256.txt` 校验和核对；[`mise lock`](/cli/lock.html) 会按平台记录该校验和。如果无法获取该文件或其中未列出该归档，安装会失败；只有从未发布校验和的版本才会在警告后跳过验证并安装。

An installed plugin named `bun` takes precedence over the built-in
installer. If mise behaves differently from this page, check
[`mise plugins ls`](/cli/plugins/ls.html) and see
[selecting another implementation](/core-tools.html#selecting-another-implementation).

## Tool options

Bun has no Bun-specific options. Generic options such as `install_env`,
`postinstall` and `os` work as described in
[tool options](/dev-tools/tool-options.html). `install_env` reaches the `bun -v`
check and `postinstall` commands, not the download. To download through a
proxy, set `https_proxy` in the environment that runs mise (see the
[FAQ](/faq.html#how-do-i-use-mise-with-http-proxies)).
