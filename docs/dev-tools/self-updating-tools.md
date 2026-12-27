---
description: "通过 mise 更新带有自更新功能的工具（如编程智能体），并将正在运行的会话迁移到新版本。"
socialDescription: 通过 mise 更新工具，并将运行中的会话切换到新版本。
---

# 自动更新工具

如果你编写的工具可以自行更新，例如编程智能体、编辑器或长时间运行的 CLI，请让通过 mise 安装的副本使用 mise 更新。工具可识别 mise 安装，向 mise 查询更新，由 mise 安装新版本，再使用新版本重启正在运行的会话。

A built-in updater doesn't know about mise's install directory. It either
writes the new version over the files in `installs/<tool>/<version>/`, so the
directory names one version and holds another, or installs a second copy
elsewhere that mise doesn't manage. mise then reports the old version, offers
an update that is already installed, and can't verify the files against the
lockfile. Updating through mise avoids all of that, and the update follows
the user's version request,
[`minimum_release_age`](/security/release-age.html#minimum-release-age), and `locked`
setting.

Users who want mise to update tools on its own can set
[`auto_update`](/dev-tools/#automatic-tool-updates) instead. The steps below
work with or without it.

## Detect a mise install

解析可执行文件的实际路径（对于脚本，请解析脚本本身的路径，而非解释器的路径），然后逐级检查父目录。如果任一目录包含以下两个文件之一，或其旁边有按标识布局的安装记录（表格下列出的第二个位置），则该程序由 mise 安装：

| File                 | Layout                                                           | Tool name              |
| -------------------- | ---------------------------------------------------------------- | ---------------------- |
| `.mise.backend.toml` | `installs/<tool>/<version>/`; the file is in `installs/<tool>/`  | the `short` key        |
| `.mise-install.toml` | [按标识布局](/dev-tools/install-layout.html)，见下文 | `requested_as` 键 |

在按标识布局中，安装记录是一个 TOML 文件。请依次尝试以下位置，其中 `<store>` 是安装目录的父目录，`<dir>` 是安装目录的名称：

1. `<store>/<dir>/.mise-install.toml`，位于安装目录内部，旧版 mise 将记录写在这里。
2. `<store>/.mise-receipts/<dir>`，即安装记录文件本身。

使用首个能成功解析且 `dir` 键等于 `<dir>` 的文件。如果第一个位置的文件指定了其他目录，它就不是本次安装的记录，请继续尝试第二个位置。

Pass that tool name to the commands below. Don't detect mise from environment
variables: child processes inherit them, so a tool started by yours would think
mise installed it too.

## Check for an update

```sh
mise outdated --global claude --json
```

```json
{
  "claude": {
    "name": "claude",
    "requested": "latest",
    "current": "2.1.3",
    "bump": null,
    "latest": "2.1.5",
    "source": {
      "type": "mise.toml",
      "path": "/home/me/.config/mise/config.toml"
    }
  }
}
```

出现工具条目表示全局配置的请求范围内有较新版本。`{}` 表示已是最新版本，或全局配置未列出该工具。即使在指定了自身版本的项目中，`--global` 也会检查用户全局配置中的请求，这正是 `mise upgrade --global` 更新的请求。工具应根据这个结果显示更新通知，以便与 mise 实际安装的版本一致。仍受用户 `minimum_release_age` 限制的发行版不会列出，请遵守该时限。

## Install the update

```sh
mise upgrade --global claude
```

This installs the newest version the request in the global or system config
allows, into the system installs directory if the current version was
[installed there](/dev-tools/system-installs.html), and moves the global
lockfile entry if one pins the tool. It runs as if from outside any project, so
a project's config, lockfile, and `[env]` are neither read nor changed.
Progress goes to stderr and a summary to stdout, and the command exits non-zero
if the update fails. Run it non-interactively, with stdin closed. Updates run
one at a time; one started from a hook of another mise update skips with a
warning.

The version you upgraded from stays installed while any process still runs from
it, and for [`upgrade.prune_after`](/configuration/settings.html#upgrade.prune_after)
after that, so running sessions keep working.

## Switch a running process to the new version

A process can't change its own code while it runs, but it can replace itself.
To move a long-running session onto the new version:

1. Find the executable mise runs in the session's directory:
   `mise which claude`. If it is the one you are running from, stop here. This
   is also how a project that pins its own version shows up: the global update
   doesn't change what runs there.
2. Wait for a safe point, such as between turns with no tool call running, and
   save the session.
3. Replace the process with `mise x -- claude <resume arguments>`, started in
   the session's working directory. On Unix, `exec` it so the process ID and
   terminal stay the same. Windows has no `exec`: start it as a child and exit.

Start the new version through `mise x`, not through your own path, `argv[0]`,
or a `PATH` lookup. Those all lead back to the old version: with
[shell activation](/shell-setup.html), the `PATH` your process inherited names the
old version's directory. `mise x` resolves the version again, and the
processes the new session starts (MCP servers, hooks, subagents) get the new
`PATH`.

Guard against loops: if the version you land on is the one you left, don't
switch again.
