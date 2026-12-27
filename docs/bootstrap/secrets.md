---
description: "声明 bootstrap 模板所需的密钥值，而无需将密钥存入 mise 配置。"
---

# 密钥输入 {#secret-inputs}

`[bootstrap.secrets]` names the secret values your bootstrap needs, such as
tokens and passwords, without storing them in mise configuration. mise reads
each value from an environment variable at run time, so you can set it however
you like: with [fnox](https://fnox.jdx.dev/), a CI secret, or your shell.

This is separate from [`[env]` secrets](/environments/secrets/), which load
values into your shell environment.

## Example

Declare each input, then use it in a template with `secret()`:

```toml
[bootstrap.secrets]
cache_token = "MISE_CACHE_TOKEN"

[bootstrap.secrets.database_password]
env = "PRODUCTION_DATABASE_PASSWORD"
description = "Production database password"

[bootstrap.files."/etc/example/service.env"]
content = '''
CACHE_TOKEN={{ secret(name="cache_token") }}
DATABASE_PASSWORD={{ secret(name="database_password") }}
'''
template = true
owner = "root"
group = "root"
mode = "0600"
```

Then [supply the values](#supply-values) when you apply.

## Declare inputs

The short form maps a name to an environment variable, as in
`cache_token = "MISE_CACHE_TOKEN"`. The table form takes these keys:

| Key            | Default  | Meaning                                                          |
| -------------- | -------- | ---------------------------------------------------------------- |
| `env`          | Required | Environment variable that holds the value                        |
| `description`  | None     | Text mise shows when it prompts for the value                    |
| `allow_empty`  | `false`  | Accept an empty value, which mise otherwise rejects              |
| `fnox` | 无 | `env` 没有值时要从 [fnox](#fetch-from-fnox) 获取的密钥 |
| `fnox_profile` | 无 | `fnox` 使用的 fnox 配置档案 |

Names use ASCII letters, digits, `.`, `_`, and `-`. The environment variable
name must be a valid shell variable name.

## Use them in templates

These templates can call <code v-pre>{{ secret(name="...") }}</code>:

- [`[bootstrap.files]`](/bootstrap/files.html) content with `template = true`
- [`[dotfiles]`](/dotfiles.html) entries with `mode = "template"`
- [`[dotfiles]`](/dotfiles/edits.html#merge-secrets) `merge = "missing"` entries
  with `template = "tera"`

`[dotfiles]` 中的代码块、单行和强制应用的 `merge = true` 编辑项不支持密钥。同样可以在 `[dotfiles]` 模板中使用密钥；例如，`dotfiles/credentials.tmpl` 可能
contain <code v-pre>token = {{ secret(name="cache_token") }}</code> for this
entry:

```toml
[dotfiles."~/.config/example/credentials"]
source = "dotfiles/credentials.tmpl"
mode = "template"
```

mise 只解析本次要渲染的模板所用的输入，因此未使用的声明不会阻塞流程。完整的 `mise bootstrap` 在进行任何更改前会解析这些输入并渲染全部模板；如果缺少某个值，流程会在写入不完整的文件或运行前置步骤之前停止。两类模板例外，密钥不可用会让流程在更晚阶段停止，并保留此前的改动：

- `merge = "missing"` 模板只在目标缺少某个配置键时才需要该键的密钥，应用过程处理到该条目时才能确定这一点。
- 设置了 [`requires_tools = true`](/dotfiles/lifecycle.html#requires-tools) 的模板会在安装 `[tools]` 后渲染。

试运行不会产生更改，因此 `mise bootstrap --dry-run` 和 `mise bootstrap files apply --dry-run` 遇到无法获取密钥的 `[bootstrap.files]` 模板时不会停止，而是将其标记为未检查，继续预览其余内容。

`secret()` inserts the value as it is. It does not quote or escape it for a
shell, JSON, TOML, or any other format, so the `.env` example above works only
for values that fit on one line without quoting. Encode the value for the format
the service reads, especially when it can contain quotes or newlines.

## 从 fnox 获取 {#fetch-from-fnox}

将 `fnox` 设为 [fnox](https://fnox.jdx.dev/) 密钥的名称，mise 就会运行 `fnox get` 获取它，无须使用 `fnox exec` 包装命令：

```toml
[bootstrap.secrets.cache_token]
env = "MISE_CACHE_TOKEN"
fnox = "CACHE_TOKEN"
fnox_profile = "prod" # optional

[dotfiles."~/.config/example/credentials"]
source = "dotfiles/credentials.tmpl"
merge = "missing"
template = "tera"
```

环境变量仍然优先，因此使用 CI 密钥或自行导出的值时会跳过 fnox。如果环境变量没有值，mise 只会向 fnox 请求模板实际使用的密钥。它会从声明密钥的配置根目录（对于 `/project/.mise/config.toml`，根目录是 `/project`）运行 `fnox get`，以便 fnox 找到项目的 `fnox.toml`。对于设置了 `merge = "missing"` 的点文件，只有目标缺少需要该密钥的键时，mise 才会请求密钥。如果所有键都已存在，fnox 就不会运行。其他钩子和安装器不会继承该值，`mise bootstrap secrets status` 会将输入列为 `fnox`，无须访问 fnox。

mise 解析密钥时，fnox 必须已通过 [`[tools]`](/dev-tools/) 安装，或已经位于 `PATH` 上。在[安全模式](/security.html#safe-mode)中，mise 只会使用 `PATH` 上的 fnox，不会考虑 `mise activate` 和 Shim 加入的目录。完整的 `mise bootstrap` 会在产生改动前渲染大多数模板，因此请提前安装 fnox。`merge = "missing"` 模板例外，mise 在应用该条目时才解析其密钥，所以可以在更早的初始化阶段安装 fnox。设置 [`requires_tools = true`](/dotfiles/lifecycle.html#requires-tools) 的点文件在安装 `[tools]` 前不会渲染，因此可以使用本次运行安装的 fnox 来获取密钥。

如果两个[配置根目录](/bootstrap.html)声明相同的 fnox 输入，即使设置完全相同也会发生冲突，因为两者各自读取自己的 `fnox.toml`。

## Supply values

mise does not care where a value comes from. [fnox](https://fnox.jdx.dev/) can
inject values from a secret provider into the bootstrap process:

```sh
fnox exec -- mise bootstrap --yes
fnox exec -- mise bootstrap plan
```

A machine whose environment already has the variables does not need fnox, and
a value from a CI secret, a systemd credential, or your shell works the same
way.

For an attended run, `--prompt-secrets` asks for each missing value without
echoing it. Prompted values stay in memory for that run and are not exported:

```sh
mise bootstrap --prompt-secrets --yes
mise bootstrap files apply --prompt-secrets
mise dot apply --prompt-secrets
mise bootstrap plan --prompt-secrets
```

## Check what is available

```sh
mise bootstrap secrets status
```

```text
cache_token        MISE_CACHE_TOKEN              available
database_password  PRODUCTION_DATABASE_PASSWORD  missing
```

Each input is `available`, `missing`, `empty`, or `invalid_unicode`. Status
never prints values. Add `--json` for machine-readable output, or `--missing`
to exit 1 when any input is unavailable.

## How configs combine

When several config files declare the same name, the most local declaration
wins. `mise bootstrap status` includes the same secrets list as
`mise bootstrap secrets status`.

## Remote hosts

[`mise bootstrap remote`](/bootstrap/remote.html) 不会将本地环境复制到主机，所以本机设置的值需要转发后才能在主机上使用。如果不转发，请直接在主机上提供值，或在有人值守时使用 `--prompt-secrets`。

### 从本机转发机密输入 {#forward-to-remote-hosts}

`[bootstrap.remote.forward]` 列出由 `mise bootstrap remote` 在发起运行的机器上解析并交给每台主机初始化过程的输入。这适用于只有本机能取得的值，例如通过已登录的 `gh` 获取的短期 GitHub Actions 运行器注册令牌：

```toml
[bootstrap.secrets]
runner_token = "ACTIONS_RUNNER_INPUT_TOKEN"
cache_token = "MISE_CACHE_TOKEN"

[bootstrap.remote.forward]
# forward the value this machine's environment has (or --prompt-secrets asks for)
cache_token = true

[bootstrap.remote.forward.runner_token]
command = "gh api -X POST repos/acme/app/actions/runners/registration-token --jq .token"

[tasks.bootstrap]
run = "./register-runner.sh"
```

每个条目都要指定一个 `[bootstrap.secrets]` 输入，可设为以下值之一：

| 值 | 含义 |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `true` | 转发本机上该输入对应的变量值，或通过 `--prompt-secrets` 提示输入 |
| `{ command = "..." }` | 同上，但如果变量未设置，则在本机运行命令并使用其标准输出 |
| `false` | 不转发，覆盖位置更远的配置文件 |

在目标主机上，该值在整个 `mise bootstrap` 运行期间都位于此输入的环境变量中，因此钩子、`bootstrap` 任务和 `secret()` 模板都可使用它。示例中，`register-runner.sh` 可以运行运行器的 `config.sh`，后者自行读取 `ACTIONS_RUNNER_INPUT_TOKEN`，因此无须通过 `--token` 参数传入令牌。

mise 会在初始化每台主机前，使用默认内联 Shell（Unix 上为 `sh -c`）运行该命令一次，并将 `MISE_BOOTSTRAP_REMOTE_HOST` 设为主机名。命令的标准错误和标准输入仍连接到终端，因此它可以要求你登录；输出末尾的换行会被移除。从环境或交互提示取得的值只读取一次，之后所有主机共用。值最大为 64 KiB，无法放入会改变主机运行 mise 方式的变量，例如 `PATH`、`IFS`、`HOME`、`MISE_ENV`、`MISE_NO_CONFIG`、`LD_` 或 `DYLD_` 开头的变量。命令以非零状态退出或没有输出时，mise 会停止该主机的初始化，并指出对应的机密输入。如果待转发的输入在本机未设置且没有配置命令，mise 会在连接任何主机前停止运行。

机密值的传递过程：

- 经主机现有的 SSH 连接，通过标准输入写入私有暂存目录中只有 SSH 用户可以读取的文件。包装程序会在 mise 启动前将文件内容读入环境并删除文件。
- 机密值在本机和主机上均不进入命令行，也不包含在 mise 发送的项目归档中。
- mise 会在本机的自身输出中遮盖机密值。在主机上，`mise bootstrap` 从运行开始便会遮盖从环境中读到的每个已声明输入，因此通过模板将机密值嵌入的钩子命令行也会遮盖。钩子或任务自行打印的输出由其负责，所以不要回显该值。
- 主机上的 mise 版本必须支持转发。mise 会在解析值之前检查版本；如果主机版本过旧，无法遮盖该值，就会报错并停止该主机的初始化。
- `--dry-run` 不运行命令，也不发送值。主机上的计划会将需要该机密的模板标记为未检查。

和其他环境变量一样，初始化运行期间，以 SSH 用户或 root 身份运行的其他进程可以读取该值。

## What mise never prints

mise redacts resolved values from its output. Plans, dry runs, status output,
and the output of its privileged helper contain no rendered file content, and no
command reveals a bootstrap secret.

## See also

- [System files and directories](/bootstrap/files.html) for the files these
  templates write.
- [Bootstrap](/bootstrap.html#templates) for which bootstrap values are
  templates.
