---
description: "使用 mise run --on 通过 SSH 在另一台机器上运行任务命令，并取回命令输出和声明的输出文件。"
socialDescription: "通过 SSH 在另一台机器上运行任务并取回输出。"
---

# Remote task execution <Badge type="warning" text="experimental" />

`mise run --on <host>` 通过 SSH 在另一台机器上运行任务命令。mise 会发送任务声明为 `sources` 的文件，在远程机器上使用项目工具运行任务，将命令输出打印到你的终端，并将任务声明的 `outputs` 取回本地工作树。你可以在性能更强的机器上构建或运行测试套件，无须手动提交或复制任何内容。

::: warning 实验性功能
远程任务执行需要设置 `experimental = true`。它在你指定的一台主机上运行任务，暂不支持跨多台机器调度任务。
:::

## 首次运行 {#first-run}

为任务指定 `sources`，如果它会写入你想取回的文件，还需指定 `outputs`：

```toml
[settings]
experimental = true

[tools]
node = "24"

[tasks.build]
run = ["npm ci", "npm run build"]
sources = ["package.json", "package-lock.json", "index.html", "src/**"]
outputs = ["dist"]
```

然后指定一台你已经能通过 `ssh` 连接的主机：

```sh
mise run --on devbox build
```

```text
[build] $ mise run build (on devbox)
mise devbox: staging mise
mise devbox: using mise 2026.12.8 linux-x64 (2026-12-10)
> build
> vite build
```

现在，`dist` 就在你的工作树中了。任务的退出状态也是 `mise run` 的退出状态，因此任务在主机上失败时，本地运行也会失败。

## 要求 {#requirements}

- 发起运行的机器需要 Linux 或 macOS，以及 OpenSSH 的 `ssh`。
- 目标主机需要 POSIX Shell 和 `cksum`、`mktemp`、`tar`、`uname`。不支持 Windows 主机。
- 本次运行中的每个任务（包括会运行的依赖任务）都必须声明 [`sources`](/tasks/incremental-builds.html#sources)。mise 不会发送任务未声明的任何文件，因此在建立连接之前就会拒绝没有 `sources` 的任务：

  ```text
  task test cannot run with --on: it declares no `sources`, so mise cannot tell which files to send; declare the files it reads
  ```

如果项目通过 `[flake]` 选择了 [Flake 开发 Shell](/dev-tools/backends/nix.html#project-flake)，远程主机也会使用收到的文件准备该 Shell。将 `flake.nix`、`flake.lock` 和它们读取的文件纳入需要该 Shell 的任务的 `sources`。传入 `--no-flake` 可在不使用此 Shell 的情况下运行。这样的运行不会在本机准备 Shell：`skip_if`、`confirm` 和 `cache.command_inputs` 会在不使用其工具的情况下运行，并且不会采用本机保存在[制品缓存](#freshness-and-the-artifact-cache)中的结果。

mise 还会在连接前拒绝以下情况：

- 设置了 `raw = true` 或 `interactive = true` 的任务，以及 `--raw` 选项，因为主机上的任务不会获得终端
- 接收 [`secrets`](/tasks/task-configuration.html#secrets) 的任务，以及 `--secrets` 选项
- 含有启动其他任务或并行脚本的 `run` 条目的任务（`{ task = ... }`、`{ tasks = [...] }`、`{ parallel = [...] }`），请改为将这些任务设为[依赖](#dependencies)
- 设置了 [`matrix`](/tasks/task-configuration.html#matrix) 的任务，因为本机每运行一个组合，主机就会运行所有组合
- 需要 [`daemons`](/tasks/dependency-order.html#daemons) 的任务，因为 mise 会在本机而非目标主机上启动它们
- 全局任务、目录或源文件位于项目之外的任务（包括通过项目中的链接目录指向外部的情况），以及在一次运行中来自两个无关项目的任务
- 由依赖方传入环境变量的依赖任务（`depends = ["MODE=release build"]`），因为主机会按名称加载 `build`，看不到这些变量
- `--allow-*` 和 `--deny-*` 沙箱标志、`--shell`、`--tool`，以及通过 `--flake` 或 `MISE_FLAKE` 选择的 Flake Shell。

`--dry-run` 会像不带 `--on` 时一样打印任务，不会建立任何连接。

## 选择主机 {#choose-a-host}

`--on` 接受 [`[bootstrap.remote.hosts]` 清单](/bootstrap/remote.html#inventory-configuration)中的主机名，或 `devbox`、`ci@build.example.com` 等 SSH 目标：

```toml
[bootstrap.remote.hosts.build-box]
host = "build.example.com"
user = "ci"
identity_file = "~/.ssh/build-box"
install_mise = true
```

```sh
mise run --on build-box test
```

清单中的主机会使用其 `user`、`port`、`identity_file` 和 `ssh_options`。mise 也会读取你的 `~/.ssh/config`，并保留 OpenSSH 的主机密钥检查。

mise 进入主机的方式与 [`mise bootstrap remote`](/bootstrap/remote-provisioning.html#provisioning-mise-itself) 相同。默认会将你正在运行的 mise 上传到本次运行的临时目录。如果主机平台不同，则下载同版本的官方发行版。清单中的主机也可改为设置 `mise_bin`、`remote_mise`、`bootstrap_command` 或 `install_mise`。设置 `install_mise = true` 后，mise 会保留在主机上，只要版本匹配就不会重复上传。`remote_mise` 不能是 `./bin/mise` 之类的项目内路径，因为 mise 会在项目文件到达主机前就在主机上查找。

## 发送和取回的内容 {#what-is-sent-and-what-comes-back}

对于每个实际运行的任务，mise 会发送：

- 任务的 `sources` 选中的文件，以及[文件任务](/tasks/file-tasks.html)的脚本。指向文件的符号链接会按链接发送，并附上它指向的项目内文件。指向项目内部的绝对链接会改为相对链接，确保在主机上仍指向同一文件。指向项目外文件的链接只发送链接本身。与检查[是否为最新](/tasks/incremental-builds.html#sources)时一样，这里的 `sources` 选择的是文件。指向目录的链接或悬空链接即使被列出也不会发送。请改为选择任务在链接目录下读取的文件
- mise 加载的项目配置文件、各文件旁的 [`mise.lock`](/dev-tools/mise-lock.html)，以及它为 npm 和 pipx 工具固定的依赖图（`.mise/locks/`）。如果依赖图中有包含凭据的 URL（旧版 mise 可能这样保存），运行会在发送前停止。使用 `mise lock` 可重新保存并去掉凭据
- 任务直接依赖的其他任务所声明的 `outputs`，以本地工作树中的内容为准，不含这些任务通过 `!` 模式排除的内容。

本机不会发送其他内容，包括其余项目文件、`.git`、全局配置以及 Shell 环境（[环境和密钥](#environment-and-secrets)中列出的变量除外）。如果任务读取了未声明的文件，主机上就会缺少该文件，导致任务失败。请将它列在 `sources` 中，或通过 [`task_config.global_inputs`](/tasks/caching.html#inputs-shared-by-every-task) 共享。

即使源文件、符号链接或输出指向 `.git` 内部，也不会发送其中的任何内容。`.git` 文件指定的目录（例如使用 `git init --separate-git-dir` 时）也一样。指向这些位置的符号链接将按链接发送，不附带所指向的文件。

文件会发送到主机上由 `mktemp` 在 `/tmp` 下创建的目录，仅 SSH 用户可读。无论任务成功还是失败，mise 都会在运行结束时移除该目录。同一次运行中的任务共享此目录，因此后续任务也能找到先前任务留下的内容，例如 `node_modules` 或 `target` 目录。每个文件在一次运行中只发送一次，除非文件发生变化。若先前已发送的文件在后续任务启动时已从本机消失，远程副本也会被移除。主机上的 mise 记录的运行信息（如任务历史）保存在该目录中，会随目录一起移除。只有安装的工具及下载缓存会保留在主机上。

任务成功后，mise 会用主机上的文件替换本地工作树中任务声明的 `outputs`。任务未在主机上生成的输出会在本地被移除，通过 `!` 模式从输出中排除的内容则在本机保持原样。任务写入却未声明的文件会留在主机上，随目录一起移除。如果设置了 `outputs = []`，或任务有 `sources` 但没有 `outputs`，就只会返回命令输出和退出状态。

## 依赖 {#dependencies}

mise 照常在本机解析任务图，所有需要运行的任务都在主机上执行。[已是最新](/tasks/caching.html#what-makes-a-task-stale)或从[制品缓存](/tasks/caching.html#enable-artifact-caching)恢复的依赖不会在任何地方运行。当依赖它的任务在主机上运行时，mise 会将该依赖的输出发送到主机。

```toml
[tasks.build]
run = "cargo build --release"
sources = ["Cargo.toml", "Cargo.lock", "src/**"]
outputs = ["target/release/app"]

[tasks.smoke]
depends = ["build"]
run = "./target/release/app --self-test"
sources = ["tests/smoke/**"]
outputs = []
```

`mise run --on devbox smoke` 在主机上构建，取回 `target/release/app`，然后在主机上运行冒烟测试。`--jobs` 照常生效，可以并行的任务会通过同一条 SSH 连接同时运行。

任务能看到直接依赖的输出。若要读取间接依赖写入的文件，请将其列在 `sources` 中。

同一次运行的任务共享主机上的目录，就像它们在本机共享项目一样。任务在该目录中进行的更改和删除会影响本次运行的后续任务，只有它声明的 `outputs` 会被取回。

## 工具和 `[deps]` {#tools-and-deps}

与本机上的 `mise run` 一样，主机上的 mise 会读取发送过去的配置文件，在运行任务之前安装任务的工具。如果有[锁文件](/dev-tools/mise-lock.html)，主机会安装你锁定的版本。这些工具会留在主机上 SSH 用户的 mise 数据目录中，后续运行时可以直接使用。

你在全局配置中声明的工具在主机上不可用，请在项目配置中声明任务所需的工具。主机自身的全局配置、设置和非交互式 SSH Shell 环境会在主机上生效。

设置了 `auto = true` 的 [`[deps]` 提供程序](/dev-tools/deps.html)会在任务之前使用发送到主机的文件在主机上运行。提供程序需要相应的清单和锁文件，因此请将它们列在任务的 `sources` 中。`--no-deps` 会在两台机器上都跳过这些提供程序。

mise 仍会先在本机安装项目工具，因为 `skip_if`、`confirm` 和 [`cache.command_inputs`](/tasks/caching.html#command-inputs) 在本机运行。如果它们都不需要这些工具，请传入 `--skip-tools`。

## 环境和密钥 {#environment-and-secrets}

主机上的 mise 会根据收到的配置文件构建任务环境，包括 `[env]`、任务自己的 `env` 和 `[vars]`。其中的模板在主机上渲染，因此 <code v-pre>{{ env.HOME }}</code> 表示 SSH 用户的主目录。

- 你的 Shell 环境不会被发送，例外是任务在 [`cache.env`](/tasks/caching.html#environment-variables-and-cache-keys) 中指定的变量。对于含有 `cache` 表的任务，还会加入 `task_config.global_env` 指定的变量。由于这些变量会影响任务结果，主机会获得你设置的值，如果本机没有设置，主机也会取消设置。变量值通过仅 SSH 用户可读的文件传输，文件在任务启动前删除。这些值绝不会出现在命令行中。
- 只有当任务在 `sources` 中列出 `[env]` 加载的文件（例如 `_.file = ".env"`）时，主机上才会有该文件。
- 不会发送 `pass_through_env` 变量。
- 不会发送密钥。带有 `secrets` 的任务和 `--secrets` 选项都会被拒绝。`[env]` 从密钥提供程序读取的值会在主机上使用主机自身的凭据读取。
- 你通过 `-E` 或 `MISE_ENV` 选择的[配置环境](/configuration/environments.html)也会在主机上选中。

`skip_if` 和 `confirm` 会在发送任务之前于本机检查。

## 新鲜度和制品缓存 {#freshness-and-the-artifact-cache}

远程执行只改变任务命令的运行位置，不影响 mise 判断是否需要运行任务的方式。发送任务之前，mise 会在本机检查任务[是否为最新](/tasks/caching.html#skip-up-to-date-tasks)。如果任务设置了 `cache = { enabled = true }`，还会检查[制品缓存](/tasks/caching.html)。对于已是最新或已有缓存条目的任务，mise 会直接跳过或恢复，无须建立连接。

任务在主机上运行并取回输出后，mise 会像本地运行后一样将其记录为最新。结果不会存入制品缓存，因为缓存键包含本机解析出的信息（本机平台和本地配置渲染出的值），而输出是主机根据自身信息生成的。因此，之后不带 `--on` 运行时，启用了缓存的任务会在本机运行一次，并将这次的结果存入缓存：

```sh
mise run --on devbox build   # runs on devbox
rm -rf dist
mise run build               # runs here, and stores the result
rm -rf dist
mise run --on devbox build   # restored outputs from cache 7ede…, no connection
```

### 不同平台的主机 {#a-host-on-another-platform}

如果目标主机与本机的操作系统或架构不同，mise 每次运行都会警告一次：

```text
mise WARN  remote host 'devbox' is linux-x86_64, not this machine's macos-aarch64: what the tasks build there is for that platform
```

输出仍会取回，但它们是为主机生成的。例如，在 Linux 主机上构建的二进制文件放进本地工作树后，仍是 Linux 二进制文件。由于输出比源文件新，任务随后会被视为最新。请带上 `--force` 运行，为本机构建。

## 输出、超时和 Ctrl-C {#output-timeouts-and-ctrl-c}

任务的标准输出和标准错误会实时传回，像本地任务一样按本次运行的[输出样式](/tasks/running-tasks.html#output)处理，包括任务前缀、脱敏和 `silent` 设置。主机上的 mise 在安装工具期间打印的内容会通过标准错误传回。

任务的 [`retry`](/tasks/task-configuration.html#retry) 和 `--retry` 在本机计数。每次重试都会发送发生变化的内容，并在主机上再次运行任务。

任务的 `timeout`、`--timeout` 和 Ctrl-C 会终止 SSH 客户端，但没有终端的任务察觉不到这一点。因此，任务失败或超时时，mise 会立即终止该任务在主机上仍运行的命令及其启动的进程，以免与重试同时运行。移除运行目录之前，mise 对每个任务都会这样处理。它先请求进程结束，五秒后强制终止剩余进程，如果仍有进程存活就发出警告。此操作要求主机上有 `ps` 和 `awk`，否则任务会一直运行到下次写入输出时。已自行脱离任务的进程无法被发现。

如果运行结束时 mise 仍在连接主机或向主机传送 mise，就会停止等待，如果目录已创建则会移除它。主机上已经运行的 `bootstrap_command` 不会停止。

## 限制 {#limitations}

这是首个版本，目前还不支持：

- 在多台主机中选择，或将一次运行中的任务分配到多台主机
- 在两次运行之间保留主机上的工作区，因此每次运行都只从已声明的源文件开始
- 转发密钥或 `pass_through_env` 变量
- 像初始化时的 [GitHub 中继](/bootstrap/github-relay.html)一样，让主机使用本机的 GitHub 凭据下载工具
- 从 Windows 发起运行
- 让 Linux 主机上使用 [`cache.sandbox`](/tasks/caching.html#cache-sandbox) 的任务读取其依赖的输出，请将这些输出列在任务的 `allow_read` 或 `sources` 中。
