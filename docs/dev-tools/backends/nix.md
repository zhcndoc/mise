---
description: "借助 jdix，无须安装 Nix，即可通过 mise 安装 nixpkgs 工具，以及构建、运行或开发本地 Nix flake。"
---

# nix backend <Badge type="warning" text="experimental" />

借助 [jdix](https://github.com/jdx/jdix)，mise 原生支持 Nix，可从 [nixpkgs](https://search.nixos.org/packages) 安装工具并使用本地 Nix flake，无须安装 Nix、创建 `/nix`、运行守护进程或使用 root 权限。

选择方式之前，请检查[平台支持](#requirements)并启用下文所述的实验性功能。

- **我需要一个软件包。**在 Linux x64 或 Apple Silicon macOS 上从 nixpkgs [安装 jq](#install-tools)，无需 Flake。
- **仓库已有 Flake。**先[试用其开发 Shell](#try-flake) 运行一条命令，再将其纳入项目环境。
- **二进制文件引用 `/nix/store`。**了解 [jdix 如何迁移软件包](#private-store)，以及哪些场景适合用[系统存储](#system-store)。

如果要管理已有 Nix 安装的用户配置中的软件包或导出 NixOS 模块，请改用 `mise bootstrap` 的 [`nix` 包管理器](/bootstrap/packages/nix.html)。

::: warning 实验性功能
此后端和 `mise nix` 命令可能发生变化。使用前请先启用实验性功能：

```sh
mise settings experimental=true
```

:::

## 要求和平台支持 {#requirements}

| 功能 | 支持的平台 | 额外要求 |
| ----------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `[tools]` 中的 `nix:` 工具 | Linux x64、搭载 Apple 芯片的 macOS | 无 |
| 本地 flake（`--flake`、`mise nix`） | Linux x64/arm64、macOS x64/arm64 | Linux 上的开发 Shell 和本地构建需要 [Bubblewrap](https://github.com/containers/bubblewrap)（`bwrap`） |
| 可选的 `/nix/store`（[`nix.system_store`](#system-store)） | Linux x64/arm64、macOS x64/arm64 | 执行 `mise nix store setup` 时需要 `sudo` |

不支持 Windows。在 Linux 上，运行 flake 开发 Shell、沙箱中的 flake 应用或本地构建前，请先通过发行版的包管理器安装 Bubblewrap（例如 `sudo apt install bubblewrap`）。在 macOS 上，mise 使用内置的 Seatbelt 沙箱，无须额外工具。

mise 的标准 Linux 和 macOS 发行构建（包括静态 musl 构建）都包含 `nix` 功能。编译时未启用 `nix` 功能的自定义构建不支持此后端。

## 安装 nixpkgs 工具 {#install-tools}

<span id="install-a-tool"></span>

在当前项目中从 nixpkgs 安装工具并运行它：

```sh
mise use nix:jq
mise exec -- jq --version
```

`mise use` 会安装 `jq` 并将其添加到 `mise.toml`（传入 `-g` 可写入全局配置）：

```toml
[tools]
"nix:jq" = "latest"
```

`nix:` 后的名称是包在 nixpkgs 中的属性路径，支持嵌套属性。可在 [search.nixos.org](https://search.nixos.org/packages) 查找属性名：

```toml
[tools]
"nix:ripgrep" = "latest"
"nix:python3Packages.pip" = "latest"
```

要临时试用某个工具且不编辑 `mise.toml`：

```sh
mise exec nix:tree -- tree --version
```

`nix:` 工具始终安装到私有用户存储中，不能使用 `--system`、`--shared` 或显式指定安装目录。

### 版本、签名目录和锁文件 {#versions}

解析 `nix:` 工具时，mise 会依次检查两个来源：

1. `nix.jdx.dev` 上托管的签名目录，由 mise 自动刷新。查询目录速度快，无须在本地对 nixpkgs 求值。
2. 对于目录中没有的包，使用你的 mise 发行版中内嵌的固定 `nixpkgs` 修订版。首次查找时会在本地求值属性，通常只提供一个版本。

运行 `mise ls-remote nix:jq` 可列出当前平台的可用版本。请求不可用的版本会失败，并列出可用版本。设置 `MISE_NIX_INDEX=nixpkgs` 可跳过托管目录，直接对内嵌的 `nixpkgs` 求值。此模式下，mise 无法重现从托管目录记录的锁文件条目。

`"latest"` 跟踪目录中的最新版本，对于未编入索引的包，则跟踪当前 mise 发行版提供的版本。要让团队和 CI 使用完全相同的 Nix 存储路径和哈希值，请生成[锁文件](/dev-tools/mise-lock.html)：

```sh
mise lock
git add mise.toml mise.lock
```

随后，团队成员和 CI 可通过 `mise install --locked` 安装锁定的确切产物。

### 为注册表工具优先使用 nix {#prefer-nix}

<span id="prefer-nix-for-registry-tools"></span>

设置 [`nix.prefer`](/dev-tools/backends/nix.html#nix.prefer) 后，如果注册表简写在当前平台支持 `nix` 后端（例如 `jq`、`fd`、`fzf`、`just`、`hyperfine` 和 `zoxide`），就会默认使用该后端：

```toml
[settings]
experimental = true
nix.prefer = true
```

运行 `mise registry jq` 可查看某个简写在当前平台上的后端顺序。显式指定的后端前缀、`[tool_alias]`、`MISE_BACKENDS_<TOOL>` 覆盖项或已在 `mise.lock` 中固定的后端，优先级仍高于 `nix.prefer`。如果请求的版本不在 nixpkgs 中，请显式选择其他后端。

### 不支持的软件包 {#unsupported-packages}

<span id="tools-that-do-not-work"></span>

- 使用非自由许可证、或在 nixpkgs 中标记为损坏或不安全的软件包。请参阅[非自由软件包](#unfree-packages)。
- `cache.nixos.org` 中没有的包。`nix:` 工具只能从缓存安装，本地构建仅适用于 [flake](#flakes)。
- 超出 mise 求值限制的超大表达式。软件包达到此限制时，错误信息会明确指出。

对于这些工具，请使用其他[后端](/dev-tools/backends/)。

#### 非自由软件包 {#unfree-packages}

除非配置明确允许，nixpkgs 会拒绝非自由、损坏和不安全的软件包，mise 对 `nix:` 工具沿用这一默认行为。提供允许设置也很少有效，因为 `nix:` 工具仅从 `cache.nixos.org` 下载，而该缓存并不提供这类软件包中的大多数。

mise 也会忽略 `NIXPKGS_ALLOW_UNFREE` 和 Nix 自己的配置文件，因此你的本地环境不会改变项目获取的软件包。

要使用 nixpkgs 的非自由软件包，请在项目的 [Flake](#flakes) 中按名称允许。如果缓存中没有，mise 会在本地构建：

```nix
{
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  outputs = { nixpkgs, ... }: let
    systems = [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" ];
  in {
    devShells = nixpkgs.lib.genAttrs systems (system: let
      pkgs = import nixpkgs {
        inherit system;
        config.allowUnfreePredicate = pkg:
          builtins.elem (nixpkgs.lib.getName pkg) [ "terraform" ];
      };
    in {
      default = pkgs.mkShell { packages = [ pkgs.terraform ]; };
    });
  };
}
```

nixpkgs 从 26.11 起不再支持 Intel Mac。在 Intel Mac 上，可以用 `nixpkgs-26.05-darwin` 分支替代 `nixos-unstable`，并将 `"x86_64-darwin"` 添加到 `systems`。

## 使用本地 flake {#flakes}

mise 可以对本地目录中的 `flake.nix` 求值，并据此构建、运行和打开开发 Shell。如果 flake 位于 GitHub 或其他远程主机，请先克隆仓库。

有三种方式使用 Flake：

- 在 `mise.toml` 中设置 [`[flake]`](#project-flake)，使 Flake 的开发 Shell 成为项目 mise 环境的一部分。
- 向 `mise exec`、`mise run` 或 `mise env` 传入 `--flake`，将 flake 的开发 Shell 叠加到项目的 `mise.toml` 工具、环境和任务之上。
- 运行 [`mise nix`](/cli/nix.html) 子命令（`build`、`run`、`dev`、`eval`、`lock`、`update`），独立处理 flake，与 `mise.toml` 隔离。

`flake.lock` 与 `mise.lock` 相互独立。更新其中一个绝不会重写另一个。

### 信任与 Git 可见性 {#prepare-flake}

在本地目录运行任何 flake 命令之前：

1. 在 Git 中暂存 flake 文件。在 Git 仓库内，flake 只能看到 Git 索引中的文件，因此请对 `flake.nix`、`flake.lock` 以及它导入的所有新源文件运行 `git add`。
2. 由于对 flake 求值会运行项目代码，请先审查项目的 flake，再信任该项目：

   ```sh
   mise trust .
   ```

   即使仓库没有 `mise.toml`，信任目录也有效。如果 `config` 类别启用了[严格模式](/paranoid.html#config)，只信任目录还不够，需要在项目中添加 `mise.toml` 并信任该文件。完整规则参见 [Nix flake 信任机制](/security.html#flakes)。

### 试用一次项目 Shell {#try-flake}

在审阅过的检出副本中，确认项目已提交 `flake.lock`，且默认开发 Shell 中包含 Node，然后进入 `flake.nix` 所在目录。

```sh
mise nix lock --check
mise exec --flake -- node -p process.execPath
```

第一条命令会检查输入而不重写锁文件。如果失败，请先[审阅输入变更](#flake-lock)再继续。第二条命令会打印合并环境中的 Node 可执行文件。此 Flake 仅对当次调用有效。要使用命名 Shell，请用 [`--flake=.#ci`](#flake-layer)。要每次加载，请配置 [`[flake]`](#project-flake)。

### 锁定和更新 flake 输入 {#flake-lock}

mise 根据 `flake.lock` 中固定的修订版对 flake 求值。如果缺少该文件或其内容与 `flake.nix` 不符，请使用 [`mise nix lock`](/cli/nix/lock.html) 创建或补全它，并在 Git 中暂存：

```sh
mise nix lock
git add flake.lock
```

`mise nix lock` 会保留仍与 `flake.nix` 匹配的所有已锁定输入。要将全部输入或仅指定的输入（包括 `a/b` 等嵌套输入）更新到最新修订版，请运行 [`mise nix update`](/cli/nix/update.html)：

```sh
mise nix update
mise nix update nixpkgs
```

传入 `-n`（`mise -n nix lock` 或 `mise -n nix update`）可预览变化而不写入 `flake.lock`。在 CI 中，可以不写入或下载任何内容，直接验证 `flake.lock` 是否与 `flake.nix` 一致：

```sh
mise nix lock --check
```

只有 `mise nix lock` 和 `mise nix update` 会写入 `flake.lock`，安全模式会拒绝这两条命令。其他所有 flake 命令均不会改动检出目录。使用 mise 锁定时，请注意以下限制：

- 请为每个输入指定明确的 URL，例如 `github:NixOS/nixpkgs/nixos-unstable`。mise 不会在 flake 注册表中查找 `nixpkgs` 之类的简写名称。
- 目前尚无 `--override-input` 选项，请直接在 `flake.nix` 的 URL 中固定具体修订版。
- 请求通过 HTTPS 发送，不携带凭据，且除非配置了代理，否则只能访问公开主机（无法锁定私有仓库）。
- 锁定支持的输入类型多于 mise 能求值的类型（例如 GitLab 输入可以锁定，而 `mise nix build` 可对 GitHub 输入和 NixOS 发行版归档文件求值）。

### 在项目中使用 Flake 开发 Shell {#project-flake}

在项目的 `mise.toml` 中指定 Flake 开发 Shell：

```toml
[settings]
experimental = true

[flake]
shell = "default"
```

然后信任项目，并准备一次 Shell：

```sh
mise trust
mise install
```

此后，[`mise activate`](/cli/activate.html) 会在进入项目时加载 Shell，离开时卸载。`mise exec`、`mise run` 和 `mise env` 无需额外的标志即可使用它。只有 `flake.nix`、没有 `[flake]` 时，不会改变环境。

| `shell` | 开发 Shell |
| ------------ | ----------------------------------------------------- |
| `"default"` | `mise.toml` 同目录下 Flake 的默认 Shell |
| `"ci"` | 该 Flake 中名为 `ci` 的 Shell |
| `"./nix"` | `./nix` 中 Flake 的默认 Shell |
| `"./nix#ci"` | `./nix` 中 Flake 名为 `ci` 的 Shell |
| `false` | 禁用 Shell，即使父目录配置指定了 Shell |

**优先级。**项目的 `[tools]`、每个 `[env]` 以及任务自身的变量均优先于 Shell。Shell 又优先于项目之外的工具（例如全局配置中指定的工具）和终端原有的环境。所以项目可以主要使用 Flake 提供的工具，再在 `mise.toml` 中覆盖其中一个。

**只有 `mise install`、`mise exec`、`mise run`、`mise env` 和 `mise shell` 会求值、下载或构建。**终端提示符只应用上次准备的 Shell。如果还没有准备，或 Flake 此后已改变，mise 会提示一次并让你运行 `mise install`。在此之前，你将继续使用上次可用的 Shell，或留在未加载它的环境。因此，Flake 无法求值或网络不可用时，终端仍保持原来的状态。因 [`auto_install`](/configuration/settings.html#auto_install) 关闭或通过 Shim 运行而不能安装缺失工具的命令，与提示符处的行为相同。

**进入目录时不会运行代码。**在你信任项目之前，mise 不会处理 Flake。Flake 的 `shellHook` 不会运行；`BASH_ENV`、`PAGER` 和 `LD_PRELOAD` 等会让程序加载代码的变量和函数也会被排除，并列在警告里。要运行钩子，可以通过 [`mise exec --flake --hook`](#flake-layer) 显式请求，只对一条命令生效。

`MISE_FLAKE` 可以为整个终端选择一个 Shell，不受当前项目影响。它接收与 `--flake` 相同的引用，也一样叠加在 mise 环境[之上](#flake-layer)。`MISE_FLAKE=false` 可关闭 `[flake]`。[`mise shell`](/cli/shell.html) 可帮你设置它：

```sh
mise shell --flake          # the nearest flake's default shell
mise shell --flake=./nix#ci
mise shell --no-flake
mise shell --unset --flake  # back to what the project selects
```

命令上的 `--flake` 和 `--no-flake` 优先于 `MISE_FLAKE`，而后者优先于 `[flake]`。

- 应在项目配置中声明 `[flake]`。mise 会忽略全局和系统配置中的此项。
- 准备好的 Shell 会将输入保留在磁盘上，直到其 Flake 不再存在或连续 30 天无人使用。如果准备的 Shell 超过 mise 能保存的数量，可能需要为较早准备的 Shell 再运行一次 `mise install`。
- 某些 Flake 会读取或列出整个目录，例如 `src = ./.`，或读取自身的 Git 修订版本。命令每次运行都会重新检查，终端提示符则可能遗漏其中的改动，也不会察觉加入或移出 Git 索引的文件。
- 设置了 `sources` 的任务不会仅因 Shell 发生变化而重跑，和 `mise.lock` 更新工具的情况一样。如果输出依赖 Shell，请把 `flake.nix` 和 `flake.lock` 加入其 `sources`。
- 带[沙箱](/sandboxing.html)限制的命令和任务会在不加载该 Shell 的情况下运行，同时发出警告。

### 为单条命令添加 Flake 开发 Shell {#flake-layer}

<span id="add-the-development-shell-to-your-commands"></span>

向 `mise exec`、`mise run` 或 `mise env` 传入 `--flake`，即可在沙箱中对最近的 flake 的默认开发 Shell 求值，并将其导出的变量和 `PATH` 叠加到项目的 mise 环境之上：

```sh
mise exec --flake -- node --version
mise run --flake test
mise env --flake
```

要选择具名 Shell 或其他本地目录，请在 `=` 后传入 flake 引用：

```sh
mise exec --flake=.#ci -- node --version
```

必须使用 `=`。为了避免与要运行的命令混淆，`--flake` 后使用空格分隔的 flake 引用会被拒绝。传入 `--no-flake` 即可明确指定运行时不使用 flake 开发 Shell。

如果 Flake 和 `mise.toml` 都提供某个变量或可执行文件，以这种方式选定的 Flake 优先。由 [`[flake]`](#project-flake) 选定的 Flake 则排在项目自己的工具和变量之后。

默认情况下，mise 在沙箱中运行 `stdenv` 初始化，跳过 flake 的 `shellHook`（并丢弃 `BASH_ENV` 等 Shell 代码变量及 `MISE_PARANOID` 等 mise 信任变量）。要在执行命令前于主机上运行 `shellHook`，请向 `mise exec` 传入 `--hook`：

```sh
mise exec --flake --hook -- mise run test
```

只有 `mise exec` 接受 `--hook`。钩子在主机上的 Bash 中运行，使用你的权限并可访问你的文件。信任项目就足以运行钩子（在严格模式的 `config` 类别下，每当钩子文本发生变化时，mise 都会显示钩子内容，并要求你在终端中批准）。像上面那样包装 `mise run` 时，任务在钩子的环境中运行，项目的 `[tools]` 和 `[env]` 优先级更高。

### 运行独立的 flake 命令 {#mise-nix-commands}

<span id="work-with-the-flake-alone"></span>

`mise nix` 命令只操作 flake。即使从已激活 mise 的 Shell 中运行，flake 旁的 `mise.toml` 也不会将其 `[tools]` 或 `[env]` 添加到命令环境。

| 命令 | 用途 |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| [`mise nix build`](/cli/nix/build.html) | 构建软件包并打印其输出私有副本的路径 |
| [`mise nix run`](/cli/nix/run.html) | 运行 flake 应用 |
| [`mise nix dev`](/cli/nix/dev.html) | 在沙箱化的开发 Shell 中运行命令（别名 `develop`） |
| [`mise nix eval`](/cli/nix/eval.html) | 将软件包、应用或开发 Shell 解析为对应的存储路径，不进行构建 |
| [`mise nix lock`](/cli/nix/lock.html) | 创建或补全 `flake.lock`，或使用 `--check` 验证它 |
| [`mise nix update`](/cli/nix/update.html) | 更新 `flake.lock` 中全部或指定的输入 |

常用示例：

```sh
# Build the default package and keep a ./result symlink
mise nix build -o result

# Select a non-default output (--output replaces Nix's ref^out syntax)
mise nix build '.#zlib' --output dev

# Run the default app with arguments
mise nix run . -- --help

# Run tests inside a disposable writable snapshot of the flake
mise nix dev --snapshot -- make test

# Inspect a development shell's resolved derivation and outputs as JSON
mise nix eval '.#ci' --dev-shell --json
```

请注意以下几项行为差异：

- `mise nix build` 会打印 mise 的 Nix 根目录下私有副本的绝对路径，除非传入 `-o` / `--out-link`，否则不会创建 `./result`。如果没有受跟踪的 `--out-link` 指向某个输出，该输出连续七天未使用后可被自动清理（参见[移除工具并回收空间](#cleanup)）。
- `mise nix run` 在主机当前目录下以你的权限运行应用。在 Linux 上，传入 `--sandbox` 可在 Bubblewrap 内使用原始 `/nix/store` 路径运行应用，无法访问检出目录、主机环境或网络。
- `mise nix dev` 将命令隔离在使用临时主目录且无法联网的沙箱中。在 Linux（Bubblewrap）上，检出目录以只读方式挂载，`--shell-hook` 在沙箱中运行 `shellHook`，`--with-packages` 将 `mise.toml` 中锁定的 Nix `[packages]` 以只读方式挂载，供 `pkg-config` 和 CMake 使用。在 macOS（Seatbelt）上，命令无法访问实际检出目录或标准输入，输出会缓冲至命令退出。两个系统上都可传入 `--snapshot`，为命令提供求值所用 flake 源码的全新可写副本，退出时丢弃更改。在检出目录中进行日常交互式工作时，请使用 `mise exec --flake`。
- `mise nix eval` 会缓存求值结果，并在输入变化前重复使用（如果求值会导入生成的文件或获取额外的源，则每次都会重新求值）。

### 本地构建、授权与离线重现 {#local-builds}

与 Nix 一样，`mise nix build`、`mise nix run`、`mise nix dev` 和 `--flake` 会从 `cache.nixos.org` 下载所有可用对象，通过 HTTPS 获取未缓存的固定输出（如源码 tar 包）并校验其固定哈希值，然后在无法访问网络、凭据和主目录的沙箱中（Linux 使用 Bubblewrap，macOS 使用 Seatbelt）本地构建其余派生项。开始前，mise 会列出计划下载和构建的内容。

无网络环境存在一个例外：对于 mise 无法自行下载的依赖（例如 npm 软件包），由各自的构建器下载，并对照固定的哈希验证。使用这些构建器时：

- Linux 需要设备 `/dev/net/tun` 和 iproute2 的 `ip` 命令。容器常常缺少这两项：启动 Docker 或 Podman 时传入 `--device /dev/net/tun`，并安装 `iproute2` 软件包（Fedora 上是 `iproute`）。
- 构建器只使用类似 `https_proxy` 的环境变量指定的代理，不使用 macOS 系统设置中的代理。由于无法访问本机代理（`localhost`），mise 会拒绝以这种配置启动构建器。
- 如果 Go 设置（例如 `GOPRIVATE`）中指定了私有模块，mise 会拒绝启动可能运行 Go 的构建器，因为构建器可能将这些名称发往公共服务器。

要禁止本地构建并仅使用签名缓存中的替代品（相当于 Nix 的 `--max-jobs 0`），请传入 `--no-build`，或将 [`nix.local_builds`](/dev-tools/backends/nix.html#nix.local_builds) 设为 `false`：

```toml
[settings]
nix.local_builds = false
```

某些 flake 需要显式传入选项以表示同意，因为它们会提高资源限制、构建求值所需的生成输入，或获取额外的外部源：

- `--large-eval` 为大型 nixpkgs 表达式提高求值限制（每次尝试可能占用超过 2 GiB 的内存）。
- `--build-import <DRV^OUTPUT>` 允许在 Linux 上求值时构建一个需要导入的生成项。
- `--allow-shallow-git <PIN>` 允许在求值或本地构建时使用经过验证的浅克隆 Git 树。
- `--public-go-module`、`--public-go-sum`、`--go-vendor` 和 `--go-toolchain` 允许在本地构建期间从 `proxy.golang.org` 下载已审查的公开 Go 模块（切勿传入私有模块名）。

具体选项语法参见 [`mise nix build`](/cli/nix/build.html) 和 [`mise nix dev`](/cli/nix/dev.html)。

所有下载的缓存对象、固定输出和保存的记录都要经过签名和哈希验证，验证失败即停止。在线运行成功一次后，就可以设置 `MISE_OFFLINE=1` 离线运行同一命令（需再次传入在线时使用的授权选项）。离线模式会复用缓存的求值结果、签名记录和之前的本地构建，但无法为尚未在线运行过的新构建生成计划。下载 flake 时会遵循与 mise 其他下载相同的 [HTTP 代理设置](/faq.html#how-do-i-use-mise-with-http-proxies)，并根据固定哈希值验证每次下载。

## 存储管理 {#store-management}

### 私有存储与重定位 {#private-store}

默认情况下，mise 将 Nix 对象保存在归你所有的私有目录中（`~/.local/share/mise/nix` 或 `~/.mpkg`），并对下载的二进制文件进行重定位，使其无须 `/nix/store` 即可运行。如果数据目录路径过长，无法进行 ELF 路径重定位，mise 会自动选择较短的 `~/.mpkg` 路径。

如果你的主目录路径对于某个包的依赖闭包而言仍然太长，mise 会提示你将 `MISE_NIX_ROOT` 设为更短的自有私有目录，该目录必须位于 `/nix` 以及 mise 的数据、配置和状态目录之外（例如单用户机器上的 `/mise`）：

```sh
export MISE_NIX_ROOT=/mise
```

以后运行命令和卸载时，请保持 `MISE_NIX_ROOT` 指向同一目录。mise 不会在自定义的 `MISE_NIX_ROOT` 上执行自动清理、`mise nix store gc` 或 `mise nix store repair`。

### 可选的 `/nix/store`（无需重定位） {#system-store}

如果没有安装 Nix，并且希望 flake 命令将输入保留在原始 `/nix/store` 路径下，可以让 mise 创建一个归你所有的 `/nix/store`：

```sh
mise nix store setup --dry-run
mise nix store setup
mise nix store status
```

在 Linux 上，设置过程会创建归你所有的 `/nix` 和 `/nix/store`。在 macOS 上，它会通过 `/etc/synthetic.conf` 和 `/etc/fstab` 创建隐藏且区分大小写的 APFS 宗卷，挂载到 `/nix`。设置过程会打印每条 `sudo` 命令，在执行前询问，拒绝使用已有 Nix 安装或其他用户拥有的 `/nix`，并在全局配置中启用 [`nix.system_store = true`](/dev-tools/backends/nix.html#nix.system_store)。

使用 `/nix/store` 后，macOS 上的 flake 开发 Shell 无须复制输入或为其重新签名即可运行。请注意以下三点：

- 已安装的 `nix:` 工具（`mise install nix:<tool>`）仍使用 mise 的私有存储，`mise nix build` 和 `mise nix run` 也仍会对发布的输出进行重定位。
- 各存储分别保存各自的记录，因此先前从私有存储运行的离线 flake 命令在切换到 `/nix/store` 后需要先在线运行一次。
- 如果设置了 `nix.system_store = true` 但 `/nix/store` 尚未就绪，mise 会报错，不会静默回退。

要移除 mise 创建的 `/nix/store` 并取消设置 `nix.system_store`：

```sh
mise nix store teardown --dry-run
mise nix store teardown
```

在 macOS 上，空的 `/nix` 挂载点会在下次重启时消失。

### 移除工具并回收空间 {#cleanup}

<span id="remove-tools-and-free-space"></span>

卸载工具会移除其工具槽位，但会保留共享的 Nix 存储对象：

```sh
mise uninstall nix:jq@1.8.2
mise nix store gc --dry-run
mise nix store gc
```

mise 会在后台自动清理未使用的存储数据：

- 安装 Nix 软件包或移除工具后，mise 会检查自己创建且符合条件的存储，在 7 天宽限期过后，每个存储每天最多移除 8 个未被引用的对象。
- 执行 `mise nix build` 后，mise 每天最多清理一次，每次最多移除 8 个连续 7 天未使用且没有受跟踪的 `--out-link` 指向它们的构建输出。要保留构建输出，请使用 `-o` / `--out-link`。打印的路径以及你自行创建或移动的符号链接均不会被跟踪。

[`mise nix store gc`](/cli/nix/store/gc.html) 可按需清理存储，采用相同的 7 天宽限期，每次运行从每个存储最多移除 32 个对象。`--dry-run` 只统计可回收的对象，不会删除内容或推进宽限期计时。设置 `MISE_NIX_AUTO_GC=0` 可关闭自动清理。

### 修复损坏的对象和安装记录 {#repair}

安装工具时，对于重定位未改动的文件，mise 会直接从其 Nix 存储创建硬链接，因此原地编辑已安装的文件也会修改存储对象。一旦检测到存储对象损坏，mise 就会停止并提示运行 [`mise nix store repair`](/cli/nix/store/repair.html)：

```sh
mise nix store repair /nix/store/...
```

请先停止其他 mise 命令。`repair` 会将损坏的对象移到一旁，列出所有与它共享文件的已安装工具，以便你使用 `mise install --force <tool>@<version>` 逐一重新安装。

同样，当缓存的 flake 签名记录未通过验证时，mise 会保留该记录，拒绝静默回退。请使用错误信息中的选择条件，通过 [`mise nix store forget-receipt`](/cli/nix/store/forget-receipt.html) 显式清除该记录，以便下次在线运行时重新获取替代品并保存新的记录：

```sh
mise nix store forget-receipt output:/nix/store/...
```

## 设置和环境变量 {#settings}

<script setup>
import Settings from '/components/settings.vue';
</script>
<Settings child="nix" :level="3" />

### 环境变量 {#environment-variables}

除了上面列出的设置变量（`MISE_NIX_LOCAL_BUILDS`、`MISE_NIX_PREFER` 和 `MISE_NIX_SYSTEM_STORE`），mise 还会读取以下变量：

| 变量 | 值 / 格式 | 作用 |
| ------------------ | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MISE_NIX_ROOT` | `/nix` 之外的绝对目录路径 | 将 mise 的私有 Nix 存储移到更短的路径，便于 ELF 重定位，同时禁用该存储的自动垃圾回收、`mise nix store gc` 和 `repair`。 |
| `MISE_NIX_AUTO_GC` | `0`（禁用）或 `1` / `true` | 控制是否自动清理未被引用的存储对象和未跟踪的 `mise nix build` 输出。 |
| `MISE_NIX_INDEX` | 未设置（默认）、`hosted` 或 `nixpkgs` | 未设置时先尝试 `nix.jdx.dev` 上的托管目录，未锁定的查询可以回退到内嵌的 `nixpkgs`。`hosted` 只使用托管目录，`nixpkgs` 直接对内嵌的 `nixpkgs` 求值。 |

## 故障排查 {#troubleshooting}

| 现象                                                       | 检查内容                                                                                                               |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 实验性功能报错 | 使用 `mise settings experimental=true` 启用实验模式。 |
| `flake.lock` 缺失或过期 | 运行 `mise nix lock`（或用 `mise nix update` 刷新固定的输入），再通过 `git add flake.lock` 暂存文件。 |
| flake 找不到新创建的文件 | 在 Git 仓库中，flake 只能看到受跟踪的文件。请对 `flake.nix`、`flake.lock` 和导入的文件运行 `git add`。 |
| flake 因不受信任而被拒绝 | 审查 flake 后运行 `mise trust .`（在严格模式的 `config` 类别下，请改为添加并信任 `mise.toml`）。 |
| 无法启动 Linux 开发 Shell 或本地构建 | 通过发行版的包管理器安装 [Bubblewrap](https://github.com/containers/bubblewrap)（`bwrap`）。 |
| 非自由、损坏或未缓存的 `nix:` 软件包 | 使用其他[后端](/dev-tools/backends/)，或在 Flake 中允许对应的[非自由软件包](#unfree-packages)。`nix:` 工具只使用缓存。 |
| 路径过长 / `prefix cannot fit` | 将 `MISE_NIX_ROOT` 设为你拥有的路径较短的私有目录，位于 `/nix` 和 mise 各目录之外（例如 `/mise`）。 |
| 求值达到内存或递归限制 | 审查 flake 后，向 `mise nix` 命令传入 `--large-eval`（可能占用超过 2 GiB 内存）。 |
| 存储对象损坏 | 停止其他 mise 命令，运行 `mise nix store repair <PATH>`，再使用 `mise install --force <tool>@<version>` 重新安装列出的工具。 |
| flake 记录验证失败 | 确认失败符合预期，然后使用错误信息中打印的选择条件运行 `mise nix store forget-receipt <SELECTION>`，再联网重新运行。 |

实现：[`src/backend/nix_backend.rs`](https://github.com/jdx/mise/blob/main/src/backend/nix_backend.rs)。
