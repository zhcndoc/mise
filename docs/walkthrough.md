---
description: "在现有仓库中引入 mise，与团队共享配置，并将项目命令作为任务运行。"
socialDescription: "在现有仓库中引入 mise，并与团队共享配置。"
---

# 在现有项目中使用 mise {#use-mise-in-an-existing-project}

从队友可以在干净克隆中验证的小改动开始。选择团队已经在用的一条命令，例如 `npm test`。改动前记录运行时版本和测试结果。

试用期间保留现有设置。有需要的话，请[安装 mise](/installing-mise.html)。这些示例使用 `mise exec` 和 `mise run`，无需修改 Shell 启动文件。如果团队已经采用 mise，请[按检出副本指南操作](/learn/join.html)。

## 声明项目所需的工具 {#installing-dev-tools}

先从项目已有的版本文件开始。mise 无需额外配置即可读取 `.tool-versions`：

```sh
cat .tool-versions
# nodejs 24
mise ls --current
# node  24.x.x  ~/src/app/.tool-versions  24
```

`.nvmrc`、`.node-version`、`.python-version` 和 `.ruby-version` 等其他版本管理器使用的文件属于[惯用版本文件](/dev-tools/versions.html#idiomatic-version-files)。mise 只会读取已启用工具对应的文件，因此请在项目配置中启用这些工具，让原有文件继续作为版本来源：

```toml [mise.toml]
[settings]
idiomatic_version_file_enable_tools = ["node", "python"]
```

对于项目尚未声明的工具，请在项目根目录运行 [`mise use`](/cli/use.html)。该命令会安装工具，并将版本请求写入 `mise.toml`：

```sh
mise use node@24 python@3.14
```

```toml [mise.toml]
[tools]
node = "24"
python = "3.14"
```

如果目录只有 `.tool-versions` 而没有 `mise.toml`，`mise use` 会将工具添加到 `.tool-versions`。若要在那里使用 `mise.toml`，请先通过 `touch mise.toml` 创建空文件，详见 [mise 写入哪个文件](/configuration.html#target-file-for-write-operations)。

每个版本请求都可以选择精确程度。`node@24` 这样的前缀接受任意 Node.js 24 版本，因此不同机器可能解析出不同版本。`mise use --pin` 会写入精确版本；也可以在 `mise.toml` 中保留版本前缀，并通过[锁文件](#share-the-setup)记录精确版本。如果不指定版本，`mise use node` 会写入 `node = "latest"`。各形式的解析规则请参阅[版本请求](/dev-tools/versions.html)；[`mise use` 与 `mise install` 的区别](/dev-tools/#choose-the-right-command)请参阅相应说明。

语言包管理器也可以作为后端使用。请同时声明它们所需的运行时：

```sh
mise use node@24 'npm:@antfu/ni'
mise use rust@stable cargo:starship
```

mise 支持的其他安装来源请参阅[后端](/dev-tools/backends/)。[`mise edit`](/cli/edit.html) 会打开 `mise.toml` 的交互式编辑器，还可以在注册表中搜索工具。

## 将个人设置保留在本地 {#mise-toml-configuration}

`mise.toml` 会与所有克隆项目的人共享。请将个人覆盖项（例如用于测试的其他版本或本机的 `DATABASE_URL`）放入同目录下的 `mise.local.toml`，并将该文件加入 `.gitignore`：

```sh
echo 'mise.local.toml' >> .gitignore
echo 'mise.local.lock' >> .gitignore
echo '.mise/locks/mise.local/' >> .gitignore
mise use --env local node@26
```

mise 会合并当前目录及所有父目录中的配置文件，以及全局配置。越接近当前目录的文件优先级越高：

1. `~/.config/mise/config.toml`：全局默认设置
2. `~/work/mise.toml`：`~/work` 下所有项目的设置
3. `~/work/app/mise.toml`：项目共享配置
4. `~/work/app/mise.local.toml`：项目个人覆盖配置

运行 [`mise config ls`](/cli/config/ls.html) 可查看当前生效的文件；mise 会读取的所有位置请参阅[配置文件](/configuration.html#mise-toml)。

`mise.local.toml` 是纯文本文件，文件名不会对其加密，也不会自动阻止它进入 Git。不要将密钥放入已提交的配置；需要保密的值请使用[密钥提供方](/environments/secrets/)。

## 共享项目配置 {#share-the-setup}

如果团队希望记录确切的版本和下载校验和，请运行 `mise lock`。添加任务后，将生成的 `mise.lock` 与最终配置一起提交。

如何更新和强制使用锁文件，请参阅[锁文件](/dev-tools/mise-lock.html)。如果配置使用了近期 mise 版本新增的功能，请通过 [`min_version`](/configuration.html#minimum-mise-version) 声明最低版本，而不是要求所有人安装同一个精确版本：

```toml [mise.toml]
min_version = "2026.10.0"
```

克隆项目后，团队成员应先阅读项目配置，因为任务、钩子和 `[env]` 都可能运行代码，然后再执行：

```sh
mise install    # installs the declared tools and trusts the project
mise tasks ls   # lists the project's tasks
```

信任配置后允许执行哪些操作，请参阅[配置的信任机制](/security.html#configuration-trust)。

对于尚未安装 mise 的贡献者，可以提交一个包装脚本，在首次使用时下载固定版本的 mise：

```sh
mise generate install-script --localize --write
./bin/mise install
```

包装脚本的选项（包括 Windows 启动器）请参阅[持续集成](/continuous-integration.html#bootstrapping)。

## 将项目命令定义为任务 {#tasks}

将项目已有命令包装为任务，即可让它们使用 mise 管理的工具和环境：

```toml [mise.toml]
[tasks]
build = "npm run build"
test = "npm test"
```

```sh
mise run test
```

无论是否启用 Shell 激活，`mise run test` 都会安装缺少的工具、设置 `[env]`，然后运行 `npm test`。

任务也可以是 `mise-tasks/` 中的可执行脚本。不要在 `mise.toml` 和 `mise-tasks/` 中定义同名任务：

```sh [mise-tasks/build]
#!/usr/bin/env bash
npm run build
```

在 Unix 上，使用 `chmod +x mise-tasks/build` 将脚本设为可执行文件。文件任务可以在 `#USAGE` 注释中声明标志和参数；mise 会解析这些声明、添加 `--help`，并在 Shell 中提供补全。详见[任务参数](/tasks/task-arguments.html)。

若要直接调用项目 npm 软件包中的可执行文件，请将 `node_modules/.bin` 加入项目的 `PATH`：

```toml [mise.toml]
[env]
_.path = "./node_modules/.bin"
```

该路径相对于 `mise.toml` 所在目录，因此从子目录运行时也有效。更多信息请参阅[环境变量](/environments/)。

## 在另一份检出副本中验证改动 {#prove-the-change-in-a-second-checkout}

暂存完成的 `mise.toml`、忽略规则及新增的任务文件。如果团队使用锁文件，请再次运行 `mise lock` 将任务所需工具纳入锁定，然后暂存 `mise.lock` 及其[共享附属文件](/dev-tools/mise-lock-reference.html#sidecar-locations)。

查看 `git diff --cached` 和 `git status --short`。确认最后修改的任务已暂存，且 `mise.local.toml`、`mise.local.lock` 和 `.mise/locks/mise.local/` 均未纳入 Git。将设置改动与应用改动分别提交。

重新克隆该提交，[审阅并安装项目](/learn/join.html)。重复原本的依赖安装和测试步骤。例如，对于已提交 `package-lock.json` 且带有测试脚本的 npm 项目，运行 `mise exec -- npm ci` 和 `mise exec -- npm test`，然后与基线对照。如果不一致，请[检查 PATH 和选中的运行时](/diagnose.html)。

在团队和 CI 都验证试用成功之前，请保留原来的说明。要撤回改动，请还原设置提交，再次运行原来的命令。还原会保留本机已经安装的工具和个人配置。

## 保持工具为最新版本 {#upgrading-dev-tools}

[`mise outdated`](/cli/outdated.html) 会列出有新版本的工具；[`mise upgrade`](/cli/upgrade.html) 会在 `mise.toml` 指定的版本请求范围内安装新版本。有关 `--bump`、锁文件和自动更新，请参阅[升级工具](/dev-tools/#upgrade-tools)。

## 常用命令 {#common-commands}

| 用途                           | 命令                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| 查看生效的配置文件             | [`mise config ls`](/cli/config/ls.html)                                                |
| 查看已选择的工具版本           | [`mise ls --current`](/cli/ls.html)                                                    |
| 查找可用版本                   | [`mise ls-remote TOOL`](/cli/ls-remote.html)                                           |
| 查看有更新的工具               | [`mise outdated`](/cli/outdated.html)                                                  |
| 列出项目任务                   | [`mise tasks ls`](/cli/tasks/ls.html)                                                  |
| 诊断环境问题                   | [`mise doctor`](/cli/doctor.html)                                                      |
| 更新 mise 本身                 | [`mise self-update`](/cli/self-update.html)，或使用安装 mise 时所用的包管理器             |

## 延伸阅读 {#final-thoughts}

- [开发工具](/dev-tools/)：版本、后端和工具选项
- [环境](/environments/)：变量、`.env` 文件和密钥
- [任务](/tasks/)
- [配置](/configuration.html)和[设置](/configuration/settings.html)
- [注册表](/registry.html)：`node` 等简短名称及其对应的后端
- [CLI 参考](/cli/)
