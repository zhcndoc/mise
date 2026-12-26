---
description: "无需预先安装 conda，即可从 conda-forge 或其他频道安装 conda 软件包及其依赖。"
---

# conda 后端

The `conda` backend installs command-line packages and their dependencies from
[conda-forge](https://conda-forge.org/) or another conda channel. mise solves
and downloads the packages itself, so you do not need conda, mamba or
micromamba.

## Requirements

<span id="dependencies"></span>
<span id="platform-support"></span>

Nothing beyond mise. The package must be built for your platform, or be a
`noarch` package; mise picks the platform's conda subdirectory:

| Platform    | Conda subdir    |
| ----------- | --------------- |
| Linux x64   | `linux-64`      |
| Linux ARM64 | `linux-aarch64` |
| macOS x64   | `osx-64`        |
| macOS ARM64 | `osx-arm64`     |
| Windows x64 | `win-64`        |

The solver also considers `noarch` packages. A `noarch` package can still
depend on platform-specific packages, so it is not guaranteed to install on
every host. Native requirements such as a compatible libc or GPU driver still
come from the host.

## 用法

Install FFmpeg in the current project and run it:

```sh
mise use conda:ffmpeg
mise exec -- ffmpeg -version
```

This writes the following to `mise.toml`. Add `-g` for your global config.

```toml
[tools]
"conda:ffmpeg" = "latest"
```

运行 `mise search conda:ffmpeg` 可在 [`conda.channel`](/dev-tools/backends/conda.html#conda.channel) 渠道中按名称查找包。对于非 anaconda.org 托管或通过[镜像](#mirrors)获取的渠道，只能找到名称完全匹配的包。

<span id="specifying-a-version"></span>

Run `mise ls-remote conda:ffmpeg` to list versions, and pin one with
`mise use conda:ffmpeg@8.1.2`.

## How commands run

<span id="limitations"></span>

每个软件包及其依赖项会安装到独立的 conda 前缀。只有请求的软件包自身的命令会加入 `PATH`。从请求的软件包拆出的包算作它的一部分：包名形如 `<package>-…`，版本与请求的软件包相同，且后者依赖该包的确切构建。conda-forge 在此类 `postgresql-client` 包中为 `conda:postgresql` 19 提供 `psql` 和 `pg_isready`。如果所需版本是在 mise 支持此行为前安装的，需运行 `mise install --force` 来获得这些命令。

If the prefix needs activating (the package ships `etc/conda/activate.d`
scripts, the prefix's `bin` directory holds executables from its dependencies,
or one of its commands is a script), mise starts its commands through a
launcher. The launcher sets `CONDA_PREFIX`, puts the prefix's executables ahead
of your `PATH`, and runs the activation scripts. Programs the command starts
inherit that `PATH`.

A single-binary package such as `conda:ripgrep` needs no activation, so on Unix
mise symlinks its commands directly. They start without an extra shell process
but do not see `CONDA_PREFIX`. On Windows every command goes through a launcher.

mise solves one package per tool in an isolated prefix. It does not read or
maintain an `environment.yml`.

## Mirrors

To fetch conda-forge or another channel through a mirror, map its URL with
[`url_replacements`](/url-replacements.html). mise applies the replacements to
channel metadata and package downloads, and refuses a replacement that would
send credentials from an `https://` URL to an `http://` one.

私有渠道或镜像可从 [netrc](/url-replacements.html#netrc) 获得登录凭据：为 URL 重写后 mise 实际请求的主机添加条目。与其他下载一样，如果服务器对此次登录返回 401，mise 会在不带凭据的情况下重试一次。

## Tool options

Set these on the tool's entry in `[tools]`, or inline, as in
`'conda:my-tool[channel=my-team]'`. Options every backend accepts are described
under [tool options](/dev-tools/tool-options.html).

### `channel`

<span id="using-a-different-channel"></span>
<span id="common-channels"></span>

Install one package from a channel other than [`conda.channel`](/dev-tools/backends/conda.html#conda.channel),
which defaults to `conda-forge`:

```toml
[tools]
"conda:my-tool" = { version = "latest", channel = "my-team" }
```

The value can be a channel name on anaconda.org or a full channel URL, such as
`https://conda.example.com/my-team`, for a private or mirrored conda server.

mise solves against that one channel, so the package and all of its
dependencies must come from it. Channels that build on conda-forge, such as
bioconda, usually cannot be used on their own for this reason.

## 设置

<script setup>
import Settings from '/components/settings.vue';
</script>
<Settings child="conda" :level="3" />

## Troubleshooting

| Symptom                  | What to check                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Command not found        | Check that the package itself provides that command. Commands from its dependencies are not put on your `PATH`. |
| Solving fails            | Check that the package and every dependency exist in the selected channel for the platform named in the error.  |
| Package is not available | It may not be built for your platform; look for your subdir in the package's files on anaconda.org.             |

Implementation: [`src/backend/conda.rs`](https://github.com/jdx/mise/blob/main/src/backend/conda.rs).
