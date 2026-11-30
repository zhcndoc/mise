---
description: "mise 已移除 ubi 后端。请将 ubi: 工具迁移到 github、gitlab 或 http 后端。"
---

# 迁移出 ubi 后端 <Badge type="danger" text="已移除" /> {#migrating-off-the-ubi-backend}

`ubi` 后端曾使用 [ubi](https://github.com/houseabsolute/ubi) 库从 GitHub 和 GitLab 的发行版安装单个可执行文件。mise 2026.4.0 弃用了它，2026.11.14 之后的版本已移除该后端。请将各 `ubi:` 工具迁移到 [github](/dev-tools/backends/github.html)、[gitlab](/dev-tools/backends/gitlab.html) 或 [http](/dev-tools/backends/http.html) 后端。

`ubi:` 条目的选项无法逐一对应，且新后端会将工具安装到不同的目录，因此需要手动迁移。配置、锁文件或命令如果还在指定 `ubi:` 工具，将无法安装并收到指明替代后端的错误：

```text
ubi:cli/cli: the ubi backend was removed from mise. Use github:cli/cli (gitlab:cli/cli for a GitLab project) instead. See https://mise.jdx.dev/dev-tools/backends/ubi.html for how ubi options map to it
```

`mise ls-remote ubi:cli/cli` 等指定工具名称的命令也会报同样的错误。`mise ls` 和 `mise env` 等不指定名称、直接读取配置中全部工具的命令，则会跳过该工具并打印警告。

## 迁移工具 {#usage}

请逐个迁移工具，并在替代工具确认可用前保留旧安装。

1. 更改后端前缀：

   | ubi 条目                                    | 替代写法                                                                                   |
   | ------------------------------------------- | ------------------------------------------------------------------------------------------ |
   | `ubi:owner/repo`                            | `github:owner/repo`                                                                        |
   | `ubi:owner/repo` with `provider = "gitlab"` | `gitlab:owner/repo`                                                                        |
   | `ubi:https://...`, a direct download URL    | An `http:` tool with that [`url`](/dev-tools/backends/http.html#usage) and a version label |

   通过注册表名称配置的工具（`gh = "2"`）无需改动前缀。如果 `mise.lock` 中该工具的条目记录了 `ubi:` 后端，请删除这些条目，以便改用注册表指定的后端安装。

2. 根据[选项映射](#option-mapping)替换工具选项。
3. 安装并运行该工具：

   ```sh
   mise install
   mise exec -- <command> --version
   ```

   通过注册表名称配置的工具请运行 `mise install --force <tool>`。旧安装位于注册表后端的安装目录中（`gh` 对应 `installs/gh`），省略 `--force` 会使 mise 继续使用 ubi 装在那里的版本。`--force` 只会替换配置选中的版本。ubi 安装在该目录中的其他版本可以用 `mise prune <tool>` 清理，配置仍在使用的版本会保留。prune 无法判断版本来自哪个后端，另一个项目选中的版本会继续使用 ubi 的安装。请在各个使用该工具的项目中移除相应的 `ubi:` 锁文件条目后，再运行 `mise install --force <tool>`。`mise prune --dry-run <tool>` 会列出将删除的内容。

4. 如果使用锁文件，请运行 `mise lock` 为新工具写入条目。`ubi:owner/repo` 工具的旧安装仍保存在 mise 的数据目录中，不再需要时可删除其 `installs/ubi-owner-repo` 目录。

如果工具通过 `exe` 指定可执行文件名称，迁移到新后端后通常无需设置该选项，因为 github 后端会解压归档并查找可执行文件：

```toml
[tools]
# was: "ubi:BurntSushi/ripgrep" = { version = "14.1.1", exe = "rg" }
"github:BurntSushi/ripgrep" = "14.1.1"
```

若要保留重命名后的可执行文件，请按文件名进行重命名：

```toml
[tools]
# was: "ubi:cli/cli" = { version = "latest", exe = "gh", rename_exe = "gh-cli" }
"github:cli/cli" = { version = "latest", rename_exe = { "gh" = "gh-cli" } }
```

GitLab 工具应迁移到 gitlab 后端：

```toml
[tools]
# was: "ubi:gitlab-org/cli" = { version = "latest", exe = "glab", provider = "gitlab" }
"gitlab:gitlab-org/cli" = "latest"
```

<a id="option-mapping"></a>

## 选项映射

| ubi 选项          | 替代方式                                                                                                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exe`            | 通常可删除：github 和 gitlab 后端会解压整个归档并查找可执行文件。若只需公开其中一部分，请使用 [`filter_bins`](/dev-tools/backends/github.html#filter-bins)。 |
| `rename_exe`     | 使用 [`rename_exe`](/dev-tools/backends/github.html#rename-exe)。如果 `exe` 指定的文件名与仓库名不同，请使用表格形式，例如 `rename_exe = { "gh" = "gh-cli" }`。 |
| `matching`       | 使用 [`matching`](/dev-tools/backends/github.html#matching)，它会在平台检测前筛选资源；参见[行为差异](#behavior-differences)。 |
| `matching_regex` | [`matching_regex`](/dev-tools/backends/github.html#matching-regex)                                                                                                                           |
| `provider`       | 使用 `github:` 或 `gitlab:` 前缀                                                                                                                                                             |
| `api_url`        | [`api_url`](/dev-tools/backends/github.html#api-url)                                                                                                                                         |
| `extract_all`    | 删除此选项：这些后端始终会解压整个归档。                                                                                                                                                       |
| `bin_path`       | 使用 [`bin_path`](/dev-tools/backends/github.html#bin-path)。github 后端会移除单个顶层目录，除非设置了 `bin_path`；请根据归档内容检查路径。 |
| `tag_regex`      | 没有等价选项。使用 [`version_prefix`](/dev-tools/backends/github.html#version-prefix) 只保留以固定前缀开头的标签。                                                                             |

## 行为差异

| 行为                           | ubi                                                                                                | github 和 gitlab 后端                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `matching`                    | 在已匹配当前平台的资源中解决并列情况；只有一个匹配项时忽略此选项                                            | 在平台检测前筛选资源；当前平台没有匹配资源时会报错                                                               |
| 安装内容                       | 除非设置 `extract_all`，否则只安装一个可执行文件                                                            | 安装整个归档；含可执行文件的目录会加入 `PATH`，因此归档中的其他可执行文件也可能出现在其中                           |
| 没有发行版的仓库               | 将 Git 标签列作版本                                                                                         | 只列出带有资源的发行版，因此只发布标签的仓库没有可用版本                                                       |
| 验证 | 记录已安装可执行文件的校验和，设置 `extract_all` 时记录整个安装的校验和 | 检查发行版摘要或校验和文件及 GitHub 构件证明，并将下载 URL 记录到 `mise.lock` |

这两个后端都不会将相同 `owner/repo` 的不同条目视为独立工具：`ubi:owner/repo[matching=a]` 和 `ubi:owner/repo[matching=b]` 会解析为同一工具，并且只安装第一个条目。若要从同一个发行版安装多个二进制文件，请为每个文件创建指向 `github:owner/repo` 的[工具别名](/dev-tools/backends/github.html#multiple-assets-from-the-same-release)。
