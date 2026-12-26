---
description: "使用 mise 内置的 Shell 运行任务脚本，让为 sh 编写的任务无须 bash 即可在 Windows、macOS 和 Linux 上以相同方式运行。"
socialDescription: "Windows、macOS 和 Linux 共用一份任务脚本，无须 bash。"
---

# 内置 Shell <Badge type="warning" text="实验性" />

mise 在 Linux 和 macOS 上通过 `sh -c` 运行任务的 `run` 脚本，在 Windows 上则使用 `cmd /c`。`rm -rf dist && FOO=1 cargo build` 这样的脚本能在 `sh` 下运行，却无法在 `cmd` 下运行，因此在 Windows 上需要 Git Bash 或 MSYS2，还得考虑相应的 bash 如何查找工具。

设置 `shell = "mise"` 后，mise 会自行运行脚本，在所有平台上使用相同的规则和命令：

```toml
[settings]
experimental = true

[tasks.build]
shell = "mise"
run = "rm -rf dist && mkdir -p dist && FOO=1 cargo build && cp target/*.wasm dist"
```

内置 Shell 采用 [`deno_task_shell`](https://github.com/denoland/deno_task_shell)，也是 `deno task` 运行 `package.json` 脚本时使用的跨平台 Shell。它支持 POSIX `sh` 的一部分语法，自带 `rm`、`cp`、`mkdir` 等命令，因此在 Windows 上无须安装 coreutils 也能使用这些命令。

## 启用方式 {#opting-in}

内置 Shell 是实验性功能。请在 `[settings]` 中设置 `experimental = true`，或设置 `MISE_EXPERIMENTAL=1`。

- 单个任务：在任务上设置 `shell = "mise"`。
- 项目内的所有任务：在 [`[task_config]`](/tasks/task-configuration.html#task_config.shell) 中设置 `shell = "mise"`。任务自身的 `shell` 优先。

  ```toml
  [task_config]
  shell = "mise"
  ```

- 单次运行：`mise run --shell mise build`。

值必须恰好为 `mise`，不带任何参数。文件任务通过 `#MISE shell="mise"` 文件头启用。内置 Shell 会读取该文件，并将任务参数传给最后一条命令。如果最后一条命令是子 Shell（如 `(cd sub && make)`），则文件不接受参数，传入任何参数都会报错。如果文件以赋值语句结尾，例如 `echo hi; FOO=bar`，则会在设置了 `FOO` 的情况下将参数作为命令执行，与把参数追加到 `sh` 命令后的效果相同。

与使用其他 `shell` 一样，在 Linux 和 macOS 上，可执行文件任务默认按 shebang 直接运行，除非设置了 [`use_file_shell_for_executable_tasks`](/configuration/settings.html#use_file_shell_for_executable_tasks)。

`unix_default_inline_shell_args` 和 `windows_default_inline_shell_args` 设置不接受 `mise`，因为它们还用于选择钩子、`postinstall` 和模板 `exec()` 的 Shell，而这些功能暂时无法使用内置 Shell。

## 工具和环境 {#tools-and-environment}

脚本启动的命令会获得任务环境，包括任务的 `[env]`、`PATH` 上各工具的 `bin` 目录，以及脚本通过 `NAME=value` 或 `export` 设置的所有内容。Shell 会自行在 `PATH` 上查找命令，在 Windows 上还会使用 `PATHEXT`，因此 `node` 能找到 `node.exe` 或 `node.cmd`。`PATH` 在各平台上均保留原生格式。

脚本在 mise 子进程中运行，因此使用内置 Shell 的任务与其他任务的行为一致。输出前缀、脱敏、超时和 Ctrl-C 的效果与使用 `sh -c` 时相同。

与 `sh -c` 一样，任务名称之后的参数会按 Shell 规则加上引号，并追加到脚本末尾：

```shell
mise run build -- --release
```

## 支持的功能 {#what-it-supports}

- 顺序执行和条件执行：`;`、`&&`、`||`，以及用于在后台运行命令的 `&`。
- 管道 `|` 和 `|&`，以及用于将退出码取反的 `!`。
- 重定向：`>`、`>>`、`<`、`2>&1` 和 `&>`。`> /dev/null` 在 Windows 上也能使用。
- `NAME=value command` 和 `NAME=value`、`export` 和 `unset`。
- `$NAME`、`$?`、用 `$(...)` 或反引号进行命令替换、用 `~` 表示主目录，以及 `{a,b}` 等花括号展开。
- 单引号、双引号和反斜杠转义。
- glob 模式：`*`、`?`、`[...]` 和 `**`，由 Shell 展开，在 Windows 上也一样。
- 子 Shell：`( ... )`。
- `set -e` 和 `set -o pipefail`，以及 `shopt -s nullglob`、`failglob` 和 `globstar`。
- `#` 注释。

## 内置命令 {#built-in-commands}

对于以下命令，Shell 会优先自行执行，不会先到 `PATH` 上查找：

| 命令 | 支持的内容 |
| -------------------- | ------------------------------------------------------- |
| `cat` | 文件和标准输入 |
| `cd` | 目录 |
| `cp` | `-r`（复制目录） |
| `echo` | 传入的参数 |
| `exit` | 退出码 |
| `export`、`unset` | 变量 |
| `head`               | `-n`                                                    |
| `mkdir`              | `-p`                                                    |
| `mv` | 文件和目录 |
| `pwd` | 当前目录 |
| `rm`                 | `-r`, `-f`, `-d`                                        |
| `set`、`shopt` | 上述选项 |
| `sleep` | 秒数，支持小数 |
| `test` | 文件和字符串测试（`-f`、`-d`、`-e`、`-z`、`-n` 等） |
| `true`、`false`、`:` | 退出码 |
| `xargs` | `-0`、`-d`（不支持 `-n`） |

其他命令（例如 `ls`、`grep`、`sed` 或 `touch`）都是由 Shell 在 `PATH` 上查找的程序。在 Windows 上，这些命令可由 Git for Windows、MSYS2、另行安装的 coreutils 或 mise 工具提供。

## 不支持的功能 {#what-it-does-not-support}

内置 Shell 只支持 `sh` 的一部分语法。脚本如果使用以下任一功能，就会在执行任何操作前因解析错误而失败：

- `if`、`case`、`for`、`while` 和 `until`。
- Here 文档（`<<EOF`）。
- `$$`、`$#` 和 `$*`。
- 同一命令使用多个重定向，例如 `> out.txt 2> err.txt`。

以下写法不会导致解析错误，但行为与 `sh` 不同：

- `${NAME}` 和 `${NAME:-default}` 等运算符会保留为字面文本。请使用 `$NAME`。
- `$@` 会保留为字面文本，`$1`、`$2` 等为空。任务名后的参数会直接追加到脚本末尾。
- `$((1 + 1))` 不会进行算术运算，而会将 `(1 + 1)` 作为命令运行。
- `name() { ...; }` 不会定义函数，而会将 `name` 作为命令运行。
- `wait`、`read`、`source`、`trap` 和 `ls` 等都不是内置命令。Shell 会在 `PATH` 上查找同名程序。

如果脚本需要这些功能，请将 [`shell`](/tasks/task-configuration.html#shell) 设为 `bash -c`，或使用 [shebang](/tasks/toml-tasks.html#shell-shebang) 或[文件任务](/tasks/file-tasks.html)。
