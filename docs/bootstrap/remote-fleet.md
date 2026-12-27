---
description: "从清单中选择主机、转发 sudo 凭据，并在分批部署时执行健康检查。"
---

# 向多台主机部署 {#roll-out-to-several-hosts}

从[一台主机](/bootstrap/remote.html#first-run)开始。成功后，[选择一组主机](/bootstrap/remote.html#selecting-hosts)，并决定并行处理的数量。如果服务需要保持可用，请使用带健康检查的[滚动应用](#rolling-apply)。

## 多台主机 {#several-hosts}

默认情况下，mise 逐台初始化主机。一台主机失败后，会继续处理剩余主机，并在最后汇报所有失败。各主机彼此独立，一台主机失败不会影响下一台主机的变更安全，也不会因某台主机不可达而阻塞其余主机。要先在少数主机上试行变更，可给它们添加标签，再先运行 `--tag canary`，通过后运行 `--all`。

| 选项                      | 作用                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| `--parallel <N>` | 按[选定顺序](/bootstrap/remote.html#selecting-hosts)同时处理最多 N 台主机 |
| `--max-failures <N>` | 达到 N 台失败后停止启动后续主机，已启动的主机继续运行至结束 |
| `--fail-fast` | 等同于 `--max-failures 1` |
| `--rolling` | 分批应用并执行健康检查（见[滚动应用](/bootstrap/remote-fleet.html#rolling-apply)） |
| `--ask-sudo-password` | 提前询问每台主机的 sudo 密码，各询问一次（见 [sudo](/bootstrap/remote-fleet.html#sudo)） |
| `--sudo-askpass <CMD>` | 从本地命令取得每台主机的 sudo 密码（见 [sudo](/bootstrap/remote-fleet.html#sudo)） |

```sh
mise bootstrap remote --tag ci --ask-sudo-password --parallel 4 --max-failures 2
```

有多台主机时，每台主机输出的每一行都以主机名开头，并填充空格使各行对齐（`mac-mini-1 | ...`）。全部完成后，mise 会打印汇总表，列出每台主机的结果（`ok`、`failed`、因 `--max-failures` 限制而未启动时的 `skipped`，或[滚动应用](/bootstrap/remote-fleet.html#rolling-apply)后的 `unhealthy`）、耗时和 `Changes`。

`Changes` 根据主机上次应用的记录（与 `mise bootstrap status` 读取的记录相同）报告本次运行计划创建、更新或移除的资源数量。它只统计初始化计划中的资源，不包括点文件、工具或 `bootstrap` 任务。对失败的主机、试运行或 mise 不写入此类记录的主机，会显示 `-`。

`--parallel` 大于 1 时，SSH 还会使用 `BatchMode=yes`，避免多个连接同时在终端中询问密钥口令或要求确认新主机密钥。请使用 `ssh-agent`，并提前连接每台主机一次（不带 `--parallel` 运行即可），以便识别其主机密钥。

输出带前缀时，主机不会获得你的终端。多台主机以大于 1 的 `--parallel`、`--ask-sudo-password` 或 `--sudo-askpass` 运行时，或者终端无人值守时，都会这样。此时主机无法显示交互提示：sudo 会使用 mise 收集的密码，否则立即失败，且会拒绝 `--prompt-secrets`。若在终端中依次运行多台主机且未使用这些选项，每台主机会像单台主机一样依次获得终端，并输出不带前缀的内容。

### Sudo {#sudo}

对于 sudo 需要密码的主机，以前有人值守的运行也会多次询问密码：运行某个钩子时会问，文件步骤会问，每条任务命令又会问。sudo 只在一个终端会话中记住密码，而 mise 会在独立的会话中运行各个钩子和任务命令，所以之前输入的密码无法沿用。

`--ask-sudo-password` 会在更改主机之前询问该主机的密码，且只询问一次：

1. 启动任何主机前，mise 依次连接每台主机并运行 `sudo -k -n -v`。sudo 无需密码的主机不会询问（该账户的每条规则都是 `NOPASSWD`，或根本没有 sudo）。若主机 sudoers 将 `verifypw` 设为 `any` 或 `never`，任一规则为 `NOPASSWD` 就会通过此项检查，而运行时需要密码的 sudo 命令会失败。
2. 对于其余主机，mise 依次提示 `sudo password on <host>`，并通过 SSH 将输入交给主机上的 `sudo -k -S -v` 检查。如果 sudo 拒绝密码，最多会再次询问三次。即使设置了 `--parallel`，提示也不会交错。
3. 然后开始处理各主机；如果请求并行，主机会并行运行。每台主机上的初始化会优先在 `PATH` 中找到一个小型 `sudo` 包装程序，它会添加 `-A` 并移除 sudo 自身的 `-n`（该选项会拒绝使用提供的密码）；传入 `-S` 的调用仍从自己的标准输入读取。`SUDO_ASKPASS` 指定辅助程序，它通过 SSH 转发到本机 mise 的套接字读取密码。运行期间的每次 sudo 调用，无论来自钩子、步骤还是任务命令，都会从那里取得密码。

mise 安装到主机之后才开始提供密码，因此它涵盖了使用 `--adopt` 接管仓库及 `mise bootstrap` 运行的一切操作，但更早执行、用于将 mise 安装到主机的 [`bootstrap_command`](/bootstrap/remote-provisioning.html#provisioning-mise-itself) 除外。在主机没有终端的运行中，需要 sudo 的 `bootstrap_command` 必须获准免密执行（`NOPASSWD`）；单台主机有人值守时仍可用终端输入密码。

如果无法检查一台主机，或它拒绝所有输入，就会在更改前报告该主机失败，并立即计入 `--max-failures`。达到检查失败上限后，mise 不会再询问其他主机。此前已检查的主机会优先运行，其中第一台失败后，mise 不再继续启动后续主机。`--dry-run` 不做任何变更，因此不会询问密码。各主机分别询问，mise 不会在另一台主机上试用某台主机的密码。

对于定时任务等没有终端的运行，`--sudo-askpass <CMD>` 从本机命令获取密码。对于 sudo 需要密码的每台主机，mise 都会通过 `sh -c` 运行该命令一次，将 `MISE_REMOTE_HOST` 设为清单中的名称，并将 `MISE_REMOTE_DESTINATION` 设为 `[user@]host`，然后使用它输出的第一行：

```sh
mise bootstrap remote --tag ci --yes \
  --sudo-askpass 'op read "op://ci/$MISE_REMOTE_HOST/sudo-password"'
```

即使没有这两个选项，没有终端的运行也不会卡在 sudo 上：SSH 使用 `BatchMode=yes`，主机没有终端，sudo 会立即失败并显示 `a terminal is required` 或 `a password is required`。mise 自己的步骤会更早在 `sudo -n true` 检查处停止，并显示应手动运行的命令。

#### 密码的暴露范围 {#what-the-password-is-exposed-to}

运行期间，密码保留在本机的 mise 内存中（mise 完成后会清零自己的副本），不会出现在主机上的命令行、环境、日志或文件中。密码以两种方式传入主机：验证时通过 `sudo -k -S -v` 的标准输入传入一次，然后在每次 sudo 询问时通过转发的套接字读取。套接字位于主机的私有暂存目录中，只有 mise 用于登录的账户和 root 能连接，运行结束后即关闭。

这样做的代价是，在运行期间，主机上以该账户身份运行的任何进程都能从套接字读取密码，包括 sudo、任务命令和本次运行安装的工具。

其他进程较难读取终端中的 sudo 提示，但在运行期间以该账户身份执行的代码已能借助相同的应答使用 sudo，还可以替换 `PATH` 上的 `sudo`，影响之后的交互式登录。因此额外暴露的是密码本身，尤其是在与其他主机或服务共用密码时。如果无法接受这一风险，请为该主机上的账户使用独立密码，或为初始化执行的命令设置 `NOPASSWD` 规则。

`--sudo-askpass` 还涉及命令本身的暴露风险：其输出就是密码，因此请把密码保存在密码管理器或只有你能读取的文件里，避免直接回显。主机上的辅助程序是暂存的 mise（`mise ssh --sudo-askpass`），因此主机上需要此版本或更高版本的 mise 才能应答 sudo；除非将 `remote_mise` 或 `bootstrap_command` 指定为较旧的版本，否则这一条件通常已满足。

### 滚动应用 {#rolling-apply}

错误的变更若同时到达所有主机，可能导致整个集群宕机。滚动应用会分批变更主机（默认一次一台），并在每台主机应用后运行健康检查。当前批次全部主机应用成功且通过检查之后，才会启动下一批。若某台主机应用失败或检查不通过，发布会在当前批次结束后停止，并报告已完成、失败和未启动的主机：

```toml
[bootstrap.remote.rollout]
batch_size = 1
# on this machine: are the host's GitHub runners online again?
health_check = { local = "./scripts/runners-online.sh \"$MISE_REMOTE_HOST\"", timeout = "10m", interval = "15s" }

[bootstrap.remote.hosts.mac1]
host = "mac1.example.com"
tags = ["mac-ci"]

[bootstrap.remote.hosts.mac2]
host = "mac2.example.com"
tags = ["mac-ci"]
# on the host itself, over SSH; replaces the rollout's check for this host
health_check = { host = "launchctl print system/dev.mise.ci.actions-runner | grep -q 'state = running'" }
```

```text
rolling apply stopped after batch 1 of 2
  done: none
  failed: mac1 (health check `./scripts/runners-online.sh "$MISE_REMOTE_HOST"` did not pass within 10m00s (40 attempt(s)): exit status: 1)
  not started: mac2
```

健康检查是一个 Shell 命令，退出状态为 0 表示健康。它可在以下两个位置之一运行：

- `local`：在本机的当前目录中通过 `sh -c` 运行（Windows 上使用 `cmd /C`，变量以 `%MISE_REMOTE_HOST%` 等形式读取），适用于通过 GitHub API 等其他服务查询主机状态的检查。`MISE_REMOTE_HOST` 是主机的清单名称，`MISE_REMOTE_DESTINATION` 是其 `[user@]host`。
- `host`：通过 SSH 在主机上运行，并设置 `MISE_REMOTE_HOST`。与应用时一样，仅在有人值守且同时只运行一台主机时，才可能询问密钥口令或主机密钥。其他情况下 SSH 使用 `BatchMode=yes`。

检查失败时，mise 每隔 `interval`（默认 `10s`）重试，直到检查通过或超过 `timeout`（默认 `5m`，最长 7 天）。超时后会将主机记为 `unhealthy`，错误中会附上检查输出的末尾。最后一次等待会缩短，以便在截止时间再尝试一次。最后一次尝试和距截止不到一秒时启动的尝试仍有一秒钟（若 `timeout` 更短则按该值），在这段时间内通过仍然有效：主机最迟可以在 `timeout` 后一秒被判定为健康。

检查超时时，mise 会停止该次尝试及 `local` 检查启动的所有进程。对于 `host` 检查，mise 会停止 SSH 客户端，但 SSH 无终端运行命令，因此主机上的命令可能继续运行直到自行退出。可能挂起的命令需要在主机上设定时限，例如 `timeout 30 ./check.sh`。

主机自己的 `health_check` 会覆盖滚动应用中的检查；两者都未设置的主机只需应用配置。较接近项目的配置文件中，`[bootstrap.remote.rollout]` 下的每个键都会覆盖较远配置文件中的同名键。

此配置表会为每次读取该文件的 `mise bootstrap remote` 启用滚动应用。以下选项只影响当次运行：

| 选项                      | 作用                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------- |
| `--rolling` | 即使没有 `[bootstrap.remote.rollout]`，也进行滚动应用 |
| `--batch-size <N>` | 每批同时对 N 台主机应用配置（隐含 `--rolling`） |
| `--health-check-local <CMD>` | 在本机对每台主机运行此项检查，覆盖配置的检查 |
| `--health-check-host <CMD>` | 在每台主机上运行此检查，覆盖配置的检查 |
| `--health-check-timeout <DURATION>` | 每台主机的检查可重试的时长 |
| `--health-check-interval <DURATION>` | 各次尝试之间的等待时间 |
| `--no-rolling` | 关闭滚动应用；`--parallel` 和 `--max-failures` 恢复生效 |

```sh
# try one host first, then the rest two at a time
mise bootstrap remote mac1 --ask-sudo-password
mise bootstrap remote --tag mac-ci --batch-size 2 --ask-sudo-password
```

`--parallel`、`--max-failures` 和 `--fail-fast` 对滚动应用无效，它始终在首个出现失败的批次结束后停止。`--dry-run` 会打印应用顺序和每台主机的检查方式，并预览所有批次；由于未应用变更，不会执行检查。使用 `--ask-sudo-password` 或 `--sudo-askpass` 时，第一批开始前会检查每台主机的 sudo，只要一台主机未通过便会在任何变更前停止。

使用 [`[bootstrap.remote.hooks]`](/bootstrap/remote-fleet.html#controller-hooks) 时，主机的 `post-host` 钩子会在应用之后、健康检查之前运行。对 `post-run` 而言，健康检查不通过的主机也计为失败（`MISE_BOOTSTRAP_REMOTE_OUTCOME` 为 `failure`）。

## 在本机上于运行前后执行命令 {#controller-hooks}

`[bootstrap.remote.hooks]` 在执行 `mise bootstrap remote` 的机器上运行命令：整个运行前后各一次，每台主机的处理前后也各一次。可用它们在变更期间让主机退出服务，并在之后恢复。例如，在初始化自托管的 Mac mini 时让托管运行器处理 CI 作业：

```toml
[bootstrap.remote.hooks]
pre-run = "gh variable set MACOS_SELF_HOSTED --body false"

[bootstrap.remote.hooks.post-run]
description = "Send macOS jobs back to the self-hosted runners"
run = '''
if [ "$MISE_BOOTSTRAP_REMOTE_OUTCOME" = success ]; then
  gh variable set MACOS_SELF_HOSTED --body true
else
  echo "left MACOS_SELF_HOSTED off: $MISE_BOOTSTRAP_REMOTE_FAILED_HOSTS failed" >&2
fi
'''
```

[`[bootstrap.hooks]`](/bootstrap.html#hooks) 是另一类钩子，会作为 `mise bootstrap` 的一部分在每台主机上运行。

| 阶段 | 何时运行 | 失败时的行为 |
| ----------- | ---------------------------------------------------------------------------- | ---------------------------------------------------- |
| `pre-run` | 第一台主机开始前运行一次 | 不会启动任何主机；`post-run` 仍会运行 |
| `pre-host` | 在每台主机应用前 | 不应用配置，该主机计为失败 |
| `post-host` | 在每台主机应用后，即使应用或 `pre-host` 失败也会运行 | 该主机计为失败；已经失败的主机仍为失败 |
| `post-run` | 全部主机处理完成后运行一次，主机失败或按下 Ctrl-C 时也会运行 | 命令在报告主机错误后以失败退出 |

阶段可接受命令字符串、命令数组，或包含 `run` 及可选 `description` 的配置表。设置描述时，mise 会显示描述而不是命令。数组中的命令依次运行，首条失败的命令会使钩子停止。多个配置文件设置同一阶段时，先运行全局配置中的命令。

每条命令都会在当前目录中使用 [`unix_default_inline_shell_args`](/configuration/settings.html#unix_default_inline_shell_args) 指定的 Shell 运行，并收到以下变量：

| 变量 | 阶段 | 值 |
| ------------------------------------- | ----------------------- | ------------------------------------------------- |
| `MISE_BOOTSTRAP_REMOTE_PHASE` | 全部 | `pre-run`、`post-run`、`pre-host` 或 `post-host` |
| `MISE_BOOTSTRAP_REMOTE_HOSTS` | 全部 | 所选主机的名称，以空格分隔 |
| `MISE_BOOTSTRAP_REMOTE_HOST` | `pre-host`、`post-host` | 主机在清单中的名称 |
| `MISE_BOOTSTRAP_REMOTE_DESTINATION`   | `pre-host`, `post-host` | `[user@]host`                                     |
| `MISE_BOOTSTRAP_REMOTE_TAGS` | `pre-host`、`post-host` | 主机的标签，以空格分隔 |
| `MISE_BOOTSTRAP_REMOTE_OUTCOME`       | `post-host`, `post-run` | `success` or `failure`                            |
| `MISE_BOOTSTRAP_REMOTE_ERROR` | `post-host` | 主机失败时的错误 |
| `MISE_BOOTSTRAP_REMOTE_FAILED_HOSTS` | `post-run` | 失败的主机，以空格分隔 |
| `MISE_BOOTSTRAP_REMOTE_SKIPPED_HOSTS` | `post-run` | 未启动的主机 |

任一主机失败、`pre-run` 失败或运行中断时，`post-run` 会报告 `failure`；如果是中断，两份主机列表都为空。在即将启动主机时才会运行钩子：配置错误或所有主机都未通过 [sudo 检查](/bootstrap/remote-fleet.html#sudo)时，会在 `pre-run` 之前结束。主机未通过 sudo 检查，或因达到 `--max-failures` 而未启动时，均不会执行其 `pre-host` 或 `post-host` 钩子。

各主机钩子随其主机运行，所以 `--parallel` 会并行运行多台主机的钩子，输出会加主机前缀。输出带前缀时，钩子没有终端输入。`--dry-run` 会打印每个钩子的命令，无须执行。

### 信号与中断 {#signals-and-interrupts}

Ctrl-C、SIGTERM 或 SIGHUP 会中止运行，不再启动其他主机的操作或 `pre-*` 钩子。正在运行的钩子会收到信号，并与其启动的命令一起获得最多 10 秒的退出时间。超时后 mise 会强制终止它们，避免与清理钩子同时执行。

信号的传播方式取决于钩子是否占用终端：

- 输出带前缀的钩子与任务一样在独立进程组中运行，因此 mise 会向其中的每个命令发送信号并等待它们结束。如果 mise 本身在某个 mise 任务内运行，钩子会留在该任务的进程组内，停止任务也会停止钩子。
- 占用终端的钩子会留在终端的进程组中以便读取输入。Ctrl-C 会传给它的所有命令，而仅发送给 mise 的 SIGTERM 或 SIGHUP 只会转发给钩子的 Shell。
- 每按一次 Ctrl-C，各钩子只接收一次 SIGINT，以免清理用的 trap 被第二个信号提前中断。

正在运行的钩子退出后，已启动的主机对应的 `post-host` 钩子和 `post-run` 仍会运行。再次按 Ctrl-C 也可以停止这些钩子。若钩子因上述信号之一被终止，或以 129、130、143 退出，也会以相同方式中止运行。

这些命令来自你的配置并在本机运行，因此遵循与任务相同的信任规则：mise 仅从[受信任](/cli/trust.html)的配置文件读取 `[bootstrap]`。[安全模式](/security.html#safe-mode)和 `MISE_NO_HOOKS=1` 会像处理 `[bootstrap.hooks]` 一样跳过这些命令，并发出警告。

返回[远程主机](/bootstrap/remote.html)。
