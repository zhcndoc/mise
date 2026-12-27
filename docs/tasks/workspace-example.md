---
description: "比较同一命令在仓库根目录和软件包内的行为，并查看更改共享库会选中哪些测试。"
---

# 哪些软件包会运行任务？ {#which-packages-will-run}

在 [Hello](/learn/monorepo.html) 中，站点项目从根目录继承 Node。现在，让 Web 应用和 API 共用一个库。请在装有 Git 和 mise 的环境中，从新目录开始。任务会打印各自的软件包名称，无需安装应用依赖就能看出哪些包被选中。

```text
.
├── mise.toml
├── package.json
├── api/      mise.toml, package.json
├── web/      mise.toml, package.json
└── shared/   mise.toml, package.json, label.txt
```

## 描述工作区 {#describe-the-workspace}

创建三个目录。将这些文件保存在根目录。第一个文件列出包含任务定义的目录，第二个文件告诉 mise 哪些软件包属于 npm 工作区。

```toml [mise.toml]
monorepo_root = true

[monorepo]
config_roots = ["web", "api", "shared"]

[tools]
node = "24"

[tasks.check]
depends = ["//web:test", "//api:test", "//shared:test"]
```

```json [package.json]
{ "private": true, "workspaces": ["web", "api", "shared"] }
```

声明软件包依赖。两个应用都使用 `shared`。

```json [web/package.json]
{ "name": "web", "dependencies": { "shared": "*" } }
```

```json [api/package.json]
{ "name": "api", "dependencies": { "shared": "*" } }
```

```json [shared/package.json]
{ "name": "shared" }
```

给各个软件包定义名称相同、结果不同的任务。

```toml [web/mise.toml]
[tasks]
test = "echo web"
```

```toml [api/mise.toml]
[tasks]
test = "echo api"
```

```toml [shared/mise.toml]
[tasks]
test = "echo shared"
```

```text [shared/label.txt]
before
```

审阅文件，并在该新目录创建一个基线提交。你需要配置 Git 作者身份。安装工作区工具，再从根目录运行检查。确认三个软件包的名称都出现，顺序不限。

```sh
git init -b main
git add mise.toml package.json api web shared
git commit -m "Set up three workspace packages"
mise trust ./mise.toml
mise install --monorepo
mise run check
```

## 切换目录 {#change-directories}

在根目录和 `web/` 中各运行一次下面的命令。

| 命令 | 在根目录 | 在 `web/` |
| ------------------------ | ------------------------------------------------- | -------------------- |
| `mise config` | 根目录的 `mise.toml` | 还包括 `web/mise.toml` |
| `mise ls --current node` | 根目录的请求 `24` | 同一个根目录请求 |
| `mise tasks --all` | `//:check` 和三个软件包测试 | 同样的四个名称 |
| `mise run //web:test` | 打印 `web` | 打印 `web` |
| `mise tasks graph` | `node:api` 和 `node:web` 都依赖 `node:shared` | 相同的依赖关系 |

`mise config` 会说明当前目录使用的配置。[Monorepo 根目录](/tasks/monorepo.html#tools)可让 mise 查找当前目录以外的任务和安装工具。[项目关系图](/tasks/workspace-graph.html)则来自各软件包清单，无需运行 npm 就能检查。

## 预测 CI 会选择哪些任务 {#predict-the-ci-selection}

回到根目录。将 `shared/label.txt` 中的 `before` 改为 `after`，暂不提交。哪些测试应该运行？

```sh
mise run --affected --affected-uncommitted --affected-explain --dry-run test
mise run --affected --affected-uncommitted test
```

预期运行 `//shared:test`，因为某个跟踪文件发生了更改；还会运行 `//api:test` 和 `//web:test`，因为两个项目均依赖 `shared`。该标志把练习限定在基线后的编辑。如果列表为空，请检查 `git diff`。如果少了某个使用方，则运行 `mise tasks graph --explain` 检查依赖关系。

手动撤销文本改动，只改 `web/mise.toml` 中的消息。再次试运行。此次应只看到 `//web:test`。要在 CI 中处理已提交的改动，请[比较基准和当前修订版本](/tasks/workspace-graph.html#affected-tasks)。
