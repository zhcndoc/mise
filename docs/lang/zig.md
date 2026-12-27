---
description: "通过 mise 从 ziglang.org 或其镜像安装 Zig，包括 nightly 和 Mach 版本。"
---

# Zig

mise installs [Zig](https://ziglang.org/) from ziglang.org or its community
mirrors and verifies each download against the Zig Software Foundation's
signing key.

## Quick start

`mise.toml` 中已经有 Zig？请先[审阅检出副本](/learn/join.html)，再运行 `mise install` 并用 `mise ls --current zig` 检查结果。添加或更改版本请求时才需要 `mise use`。

Install Zig for the current project and check the selected compiler:

```sh
mise use zig@0.17
mise exec -- zig version
```

Use `mise use -g zig@0.17` for a personal default.

## 在编辑器和 CI 中运行项目检查 {#project-checks}

对于 `build.zig` 中有 `test` 步骤的 Zig 项目，请将以下 `mise.toml` 放在项目根目录。

```toml
[tools]
zig = "0.17"

[tasks.test]
run = "zig build test"
```

运行 `mise run test` 并确认执行的是预期的测试套件。在 [CI](/continuous-integration.html) 中，运行该任务前要安装相同的工具和项目依赖。要核对[编辑器设置](/ide-integration.html#diagnose-an-editor-mismatch)，请在项目根目录运行 `mise which zig`。

如果没有测试步骤，请查看 `mise exec -- zig build --help` 的输出。确认语言服务器支持该项目的编译器。

## Choosing a version

这些示例显示重新查询的结果。项目可以继续使用[锁定或已安装的匹配项](/dev-tools/versions.html#how-requests-resolve)。

| 请求 | 重新查询结果 |
| ----------------- | ----------------------------------------------- |
| `zig@0.17`        | The newest release in the 0.17 series           |
| `zig@latest`      | The newest stable release                       |
| `zig@master`      | The current nightly build                       |
| `zig@mach-latest` | The newest version nominated by the Mach engine |

`mise ls-remote zig` lists the ziglang.org releases.

### Nightly builds (`master`)

`zig@master` follows Zig's nightly builds. mise installs the nightly that is
current at install time under its dev version (an `X.Y.0-dev.N+commit` build).
[`mise outdated`](/cli/outdated.html) reports newer nightlies, and
[`mise upgrade zig`](/cli/upgrade.html) installs the current one.

### Mach versions

[Mach](https://machengine.org/) nominates its own Zig versions, which
`mise ls-remote zig` does not list. List them from Mach's version index (this
needs `curl` and `jq`), then install one by name, such as `zig@mach-latest`:

```sh
curl --fail --show-error --silent --location https://machengine.org/zig/index.json | jq 'keys'
```

## Version files

要读取 `.zig-version`，请为 Zig 启用版本文件：

```sh
mise settings add idiomatic_version_file_enable_tools zig
```

此命令会修改全局配置。添加 `--local` 可改为在项目的 `mise.toml` 中启用。另请参阅[惯用版本文件](/dev-tools/versions.html#idiomatic-version-files)。

## Zig language server (ZLS) {#zig-language-server}

The Zig language server, [ZLS](https://github.com/zigtools/zls), is a separate
tool. Install it with a version that matches your Zig:

```sh
mise use zig@0.16 zls@0.16
mise exec -- zls --version
```

ZLS releases can trail Zig's, so the newest Zig may have no matching ZLS yet.
Check `mise ls-remote zls` and use a Zig version that has one.

Installing both at `latest` does not check that they are compatible; see the
[ZLS installation guide](https://zigtools.org/zls/install/). There is no
Mach-specific ZLS release.

## How mise installs Zig

mise reads the release index at `ziglang.org/download/index.json`, or Mach's
index for Mach versions. With [`zig.use_community_mirrors`](/lang/zig.html#zig.use_community_mirrors)
on, it tries the community mirrors listed by ziglang.org, in random order,
before ziglang.org itself; the mirror list is cached for a day. Whichever
server it downloads from, mise checks the archive's minisign
signature against the Zig Software Foundation's key, then runs `zig version`.
mise sets no Zig environment variables.

An installed plugin named `zig` takes precedence over the built-in
installer. If mise behaves differently from this page, check
[`mise plugins ls`](/cli/plugins/ls.html) and see
[selecting another implementation](/core-tools.html#selecting-another-implementation).

## Tool options

Zig has no Zig-specific options. Generic options such as `install_env`,
`postinstall` and `os` work as described in
[tool options](/dev-tools/tool-options.html). `install_env` reaches the
`zig version` check and `postinstall` commands, not the download. To download
through a proxy, set `https_proxy` in the environment that runs mise (see the
[FAQ](/faq.html#how-do-i-use-mise-with-http-proxies)).

## 设置 {#settings}

<script setup>
import Settings from '/components/settings.vue';
</script>
<Settings child="zig" :level="3" />
