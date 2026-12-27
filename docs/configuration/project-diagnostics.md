---
description: "声明具有可操作失败信息的项目检查，并使用 mise doctor project 运行这些检查"
---

# 项目诊断 {#project-diagnostics}

`mise doctor project` runs the checks a project declares in `[doctor.checks]`
and reports every result. Use it for requirements that tool versions alone do
not cover, such as whether a compiler can find a native library or whether a
database accepts connections.

```mise-toml [mise.toml]
[doctor.checks.openssl]
description = "OpenSSL development files are discoverable"
run = "pkg-config --exists openssl"
hint = "Run `mise bootstrap packages apply` to install the declared build dependencies."
timeout = "5s"
os = ["linux", "macos"]

[doctor.checks.database]
description = "PostgreSQL accepts connections"
run = "pg_isready --quiet"
hint = "Start PostgreSQL, for example with `mise daemons start postgres`."
timeout = "5s"

[doctor.checks.signtool]
description = "The Windows SDK signing tool is installed"
run = "where signtool"
os = "windows"
```

On Linux, with PostgreSQL running and the OpenSSL headers missing:

```sh
mise doctor project
```

```text
PASS database: PostgreSQL accepts connections
FAIL openssl: OpenSSL development files are discoverable
  Command exited with exit status: 1
  Run `mise bootstrap packages apply` to install the declared build dependencies.
SKIP signtool: The Windows SDK signing tool is installed
  Check does not apply to this operating system
```

Results are listed by check name. One failing check does not stop the others.
Checks never run on their own: not when you `cd` into the project and not
before tasks. Plain [`mise doctor`](/cli/doctor.html) checks mise's own
installation and does not run them.

[试运行一项故意失败的检查](/learn/first-failure.html#check-the-next-missing-piece)，看看提示如何帮助队友找到缺少的文件并修复构建。要在真实项目中检查编译器，可使用 [C++ 和 CMake 示例](/mise-cookbook/cpp.html)。

## Check fields

Each `[doctor.checks.<name>]` table accepts:

| Field         | Meaning                                                                                                                                                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `run`         | Required. Shell command; exit status 0 passes.                                                                                                                                                                                                                                                                     |
| `description` | The requirement in words. Text output shows the check name when it is missing.                                                                                                                                                                                                                                     |
| `hint`        | What to do after a failure or error. mise prints it and never runs it.                                                                                                                                                                                                                                             |
| `timeout`     | A duration such as `500ms` or `5s`. Defaults to `10s`.                                                                                                                                                                                                                                                             |
| `dir`         | Working directory. Defaults to the [config root](/configuration.html#config-root) of the declaring file, and relative paths resolve from it; `~/` and absolute paths are used as given. In global or system config, the directory mise runs in takes the place of the config root.                                 |
| `shell`       | Program and arguments, including the command flag, such as `"bash -c"` or `"pwsh -Command"`. Defaults to [`unix_default_inline_shell_args`](/configuration/settings.html#unix_default_inline_shell_args) or [`windows_default_inline_shell_args`](/configuration/settings.html#windows_default_inline_shell_args). |
| `os`          | An OS or OS/architecture selector, or a list of them, such as `"linux/arm64"` or `["linux", "macos"]`. Omit it to run everywhere.                                                                                                                                                                                  |
| `depends`     | 必须先通过的检查名称或名称列表。若其中一项未通过，此检查会报告为 `blocked`，且不会运行其命令。 |

`run`、`description` 和 `hint` 会在声明它们的文件上下文中作为模板渲染，因此可使用 <code v-pre>{{ vars.name }}</code>、<code v-pre>{{ env.NAME }}</code> 等[模板](/templates.html)值；`run` 中的路径请使用 `quote` 过滤器。`os` 接受与工具筛选器相同的别名，例如 `darwin`、`win` 和
`amd64`; an empty list is rejected. `dir` can point outside the project, such as
a sibling checkout, and is not rendered as a template. A `shell` override follows
task quoting rules and honors
[`windows_powershell_no_profile`](/configuration/settings.html#windows_powershell_no_profile).

Checks follow the [config hierarchy](/configuration.html#configuration-hierarchy),
including [config environments](/configuration/environments.html). A check with
the same name in a higher-precedence file replaces the whole check, including
its hint and `dir`.

Checks run in parallel, up to [`jobs`](/configuration/settings.html#jobs) at a
time. Set `jobs = 1` to run them one at a time.

## 依赖其他检查 {#depend-on-another-check}

如果某项检查只有在其他检查通过后才有意义，请使用 `depends`。依赖项会等待其指定的检查完成，这样同一个根本原因只会报告一次，而不会显示为多个错误：

```toml
[doctor.checks."examplectl:auth"]
description = "Logged in to examplectl"
run = "examplectl auth status"
hint = "examplectl auth login"

[doctor.checks."examplectl:project"]
description = "The default project is set"
depends = ["examplectl:auth"]
run = 'test -n "$(examplectl config get project)"'
hint = "examplectl config set project <name>"
```

`examplectl:auth` 失败时，`examplectl:project` 的状态为 `blocked`，此时不会运行或显示提示。依赖项最终状态为 `fail`、`error`、`skipped`（被 `os` 排除）或 `blocked` 时，依赖它的检查都会被阻止。如果 `depends` 指定了未知检查，或检查之间存在循环依赖，则会报错且不会运行任何检查。

## What a check sees

A check runs with the project's environment and tool `PATH`, as
[`mise exec`](/cli/exec.html) would set them. `mise doctor project` does not
install missing tools, and it does not run task dependencies or hooks. Checks
are not sandboxed and `[env]` directives run as usual, so write checks that only
inspect state. In [safe mode](/security.html#safe-mode), checks that apply to
the current platform report `error` instead of running.

An unknown field inside a check is an error, which catches typos. An unknown
key directly under `[doctor]` produces a warning.

## Results

Each check ends with one of these statuses:

| Status    | Meaning                                                                                                                                                                            |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pass`    | The command exited with status 0.                                                                                                                                                  |
| `fail`    | The command exited with another status. A shell that reports a missing command this way also counts as `fail`.                                                                     |
| `error`   | mise could not run or finish the check: a timeout, too much output, invalid options, a shell that failed to start, or an unavailable project environment.                          |
| `blocked` | A check named in `depends` did not pass, so the command was not run. `blocked` does not fail the run by itself: a `fail` or `error` dependency does, but a `skipped` one does not. |
| `skipped` | The check's `os` selection excludes this machine.                                                                                                                                  |

`mise doctor project` exits with status 1 when any check fails or errors. With
no checks, or only skipped ones, it exits with status 0.

`--json` prints the whole report. `errors` lists config loading errors; when it
is not empty, `checks` is empty. Otherwise each declared check has an entry in
`checks`, and optional fields are `null` when absent:

```json
{
  "errors": [],
  "checks": [
    {
      "name": "openssl",
      "description": "OpenSSL development files are discoverable",
      "source": "/home/user/src/app/mise.toml",
      "status": "fail",
      "message": "Command exited with exit status: 1",
      "hint": "Run `mise bootstrap packages apply` to install the declared build dependencies."
    }
  ]
}
```

When config loads but the tool environment cannot be prepared, each check that
applies to the machine reports `error`, and checks excluded by `os` stay
`skipped`.

## Run checks in CI

```yaml
- run: mise install
- run: mise doctor project
```

The step fails when any check fails or errors.

## Limits

mise stops a check when it reaches its `timeout` or writes more than 64 KiB of
combined stdout and stderr, and ends the processes the check started. Command
output is discarded, so a probe cannot leak a credential into the report. To see
why a check failed, run its command yourself:

```sh
mise exec -- pkg-config --exists openssl
```

Interrupting `mise doctor project` stops every running check.

A passing report says that this machine meets the declared requirements. It
does not make the environment reproducible; keep tool and application
lockfiles for that.
