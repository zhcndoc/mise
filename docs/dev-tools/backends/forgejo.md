---
description: "从 Codeberg 或其他 Forgejo 服务器的发行版资源安装预编译工具。"
---

# forgejo 后端

`forgejo` 后端从 Forgejo 仓库的发行资源中安装工具。默认使用 [Codeberg](https://codeberg.org)，也可通过 `api_url` 指定其他 Forgejo 或 Gitea 服务器。它与 [github 后端](/dev-tools/backends/github.html)共用实现，除 GitHub 专属的证明和 SLSA 选项外，支持相同的[工具选项](/dev-tools/backends/github.html#tool-options)。

<a id="usage"></a>

## 用法

对于 Codeberg（默认主机）上的仓库，请省略 `api_url`。将 `owner/repo` 替换为发布了发行资源的 Codeberg 仓库：

```sh
mise use forgejo:owner/repo
```

```toml [mise.toml]
[tools]
"forgejo:owner/repo" = "latest"
```

对于其他 Forgejo 或 Gitea 服务器，请将 `api_url` 设为其 `/api/v1` 基础 URL。Forgejo Runner 在 `code.forgejo.org` 上发布 Linux 二进制文件，因此在 Linux 上可在当前项目中安装并运行它：

```sh
mise use 'forgejo:forgejo/runner[api_url=https://code.forgejo.org/api/v1,bin=forgejo-runner]'
mise exec -- forgejo-runner --version
```

请为参数加引号，避免 shell 展开方括号。上述命令会向 `mise.toml` 添加以下条目。若要将工具设为全局工具，请在 `mise use` 后添加 `-g`。

```toml
[tools]
"forgejo:forgejo/runner" = { version = "latest", api_url = "https://code.forgejo.org/api/v1", bin = "forgejo-runner" }
```

此操作只安装运行器的可执行文件，向服务器注册以及作为服务运行需要另行操作。

## 与 github 后端的差异

| 行为                                               | github                                                       | forgejo                                                                                |
| ------------------------------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| 默认 `api_url`                                    | `https://api.github.com`                                     | `https://codeberg.org/api/v1`                                                          |
| 自动查找的校验和                                   | GitHub 报告的摘要或发行版中的校验和文件                       | 发行版中的校验和文件                                                                   |
| GitHub 制品证明和 SLSA 来源信息                   | 会检查                                                     | 不支持；请使用 `checksum` 或 [mise.lock](/dev-tools/mise-lock.html) 固定制品            |

其他行为与 GitHub 相同。版本列表会读取相同数量的发行版；[`prerelease`](/dev-tools/backends/github.html#prerelease) 使用 Forgejo 的预发行标记：除非设置 `prerelease = true`，否则 `latest` 会解析为 Forgejo 标记的最新发行版。

mise 按照资源下载 URL 中的文件名保存下载内容，`mise.lock` 和后续锁定安装也使用该名称。如果归档文件的 URL 文件名没有归档扩展名，请设置 [`format`](/dev-tools/backends/github.html#format)，否则 mise 会将它作为原始可执行文件复制。原始二进制文件安装时会从文件名中移除平台后缀，例如 `app_linux_amd64` 变为 `app`。要指定其他命令名称，请设置 [`bin`](/dev-tools/backends/github.html#bin) 或 [`rename_exe`](/dev-tools/backends/github.html#rename-exe)。

## 身份验证

公开仓库无需令牌。对于私有仓库、其他服务器或速率限制问题，请设置 `MISE_FORGEJO_TOKEN` 或使用其他令牌来源；参见 [GitHub、GitLab 和 Forgejo 令牌](/dev-tools/github-tokens.html)。运行 `mise token forgejo` 可查看 mise 使用的令牌。

## 其他 Forgejo 服务器

将 `api_url` 设为服务器的 API 地址，并提供该主机对应的令牌，例如设置 `MISE_FORGEJO_ENTERPRISE_TOKEN`；参见[自托管主机](/dev-tools/github-tokens.html#github-enterprise)。mise 会通过该服务器下载发行版资源。

### `api_url` {#api-url}

Forgejo API 的基础 URL，默认为 `https://codeberg.org/api/v1`。

```toml
[tools]
"forgejo:user/repo" = { version = "latest", api_url = "https://forgejo.mycompany.com/api/v1" }
```

## 工具选项

`forgejo` 后端接受 [github 后端的工具选项](/dev-tools/backends/github.html#tool-options)，可用于选择资源和版本、解包文件及验证下载，各处差异见上文。GitHub 专属选项 `github_attestations`、`slsa_signer_identity` 和 `slsa_signer_issuer` 会使安装失败，例如 ``option `github_attestations` is not used by the forgejo backend``。

## 设置

[`forgejo` 设置](/configuration/settings.html#forgejo)用于选择 mise 发送的令牌；参见 [GitHub、GitLab 和 Forgejo 令牌](/dev-tools/github-tokens.html)。

## 故障排除 {#troubleshooting}

| 现象 | 原因和解决方法 |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 自托管实例返回 `404` 或 HTML | `api_url` 必须指向服务器的 `/api/v1` 基础 URL（例如 `https://forgejo.mycompany.com/api/v1`），不能指向仓库的网页 URL。 |
| 私有仓库返回 `401` 或 `404` | mise 按 `api_url` 中的主机查找令牌，且只将令牌发送到该来源。`MISE_FORGEJO_ENTERPRISE_TOKEN` 仅适用于 `codeberg.org` 以外的主机。请检查 `mise token forgejo <host>`。 |
| 下载的二进制文件名称不对或未解压 | mise 会将没有扩展名的下载内容作为原始二进制文件复制，并去掉平台后缀。对于没有扩展名的归档文件，请设置 [`format`](/dev-tools/backends/github.html#format)，或用 [`bin`](/dev-tools/backends/github.html#bin) / [`rename_exe`](/dev-tools/backends/github.html#rename-exe) 选择命令名称。 |
| 从 Gitea 服务器安装 | Gitea 提供与 Forgejo 相同的 `/api/v1` 发行版 API。请设置 `api_url = "https://<gitea-host>/api/v1"`，并为该主机配置 Forgejo 令牌。 |
