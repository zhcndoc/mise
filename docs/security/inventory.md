---
description: "为项目生成 CycloneDX 清单，并核对其中涵盖的工具和制品。"
---

# 盘点项目工具 {#inventory-project-tools}

为项目生成 CycloneDX 清单，并核对其中涵盖的工具和制品。

## 软件物料清单 {#software-bill-of-materials}

[`mise sbom`](/cli/sbom.html) 会以 [CycloneDX](https://cyclonedx.org/) 1.6 JSON 文档的形式列出项目使用的工具，供需要此类清单的安全或合规流程使用：

```sh
mise lock
```

```sh
mise sbom --no-global > mise.cdx.json
```

它涵盖的工具与 [`mise audit`](/cli/audit.html) 相同，后者会检查已知漏洞。它也接受相同的 `--monorepo` 和 `--no-global` 标志。任何配置都没有请求的已安装版本会被排除；可用 `mise audit --inactive` 检查这些版本。未使用 `--no-global` 时，也会列出全局配置中的工具。如果某个工具的 [`os`](/dev-tools/#tool-options) 排除了当前运行命令的机器，就会跳过它并给出警告。

每个工具版本对应一个组件。来自两个来源（例如通过工具选项设置的两个注册表）的同一版本会计为两个组件，可通过 `mise:option:*` 属性区分：

| 字段 | 内容 |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `name`、`version` | 配置中的名称及解析出的版本 |
| `purl` | 工具的[包 URL](https://github.com/package-url/purl-spec)（如果有） |
| `externalReferences` | 每个锁定制品的 `distribution`（URL、哈希值、平台）和 `vcs` 仓库 |
| `properties` | `mise:backend`、`mise:requested`、`mise:source`、`mise:locked`、来源证明和签名者 |

例如，下面是某个项目的精简版 jq 条目，该项目请求 `"github:jqlang/jq" = "1.7"` 且已锁定 Linux 平台：

```json
{
  "type": "application",
  "bom-ref": "pkg:github/jqlang/jq@jq-1.7",
  "name": "github:jqlang/jq",
  "version": "1.7",
  "purl": "pkg:github/jqlang/jq@jq-1.7",
  "externalReferences": [
    { "type": "vcs", "url": "https://github.com/jqlang/jq" },
    {
      "type": "distribution",
      "url": "https://github.com/jqlang/jq/releases/download/jq-1.7/jq-linux-amd64",
      "comment": "linux-x64",
      "hashes": [{ "alg": "SHA-256", "content": "5942c9b0…" }]
    }
  ],
  "properties": [{ "name": "mise:source", "value": "mise.toml" }]
}
```

### 平台 {#platforms}

文档会列出 [`mise.lock`](/dev-tools/mise-lock.html) 中所有平台的制品，范围不限于当前平台。因此无论在哪里生成，它都能描述项目可以安装的内容。请先运行 [`mise lock`](/cli/lock.html)。没有锁文件条目的工具仍会列出，但不含制品，且 `mise:locked` 设为 `false`。

### 无法解析的版本 {#versions-that-do-not-resolve}

当 mise 无法确定请求对应的版本时，工具仍会列出，但不附版本，命令以状态码 1 退出。无法查询的滚动发布渠道和未安装的 asdf 或 vfox 插件都会出现这种情况，除非 `mise.lock` 中记录了该版本或已安装了该版本。

### 包 URL {#package-urls}

- `npm:`、`pipx:`、`cargo:`、`gem:` 和 `dotnet:` 工具使用对应注册表中的包 URL，`go:` 工具则使用其模块路径（截至 `/cmd/` 之前）。
- 通过 GitHub 发布的工具（`github:`、`aqua:`、`packslip:`）以及核心工具 Node、Python、Deno、Bun 和 Erlang 使用其仓库和发行标签。核心工具 Go 使用 `pkg:golang/stdlib`。发行标签取自 `mise.lock` 或工具的版本列表。两者均不可用时（例如离线且未锁定任何版本），URL 不含版本。
- GitLab 发行版使用带 `vcs_url` 的 `pkg:generic`。其他工具和私有注册表中的包没有 `purl`，但仍会列出。

### 限制 {#limits}

文档列出 mise 安装的内容，不列出其内部组成。npm 包、Python 包或 conda 环境的依赖以及许可证均不会列出。依赖完整性标记为 `unknown`。下载 URL 会移除登录信息和凭据参数（对于使用自定义 API 的托管平台，会使用 mise 下载时访问的 API URL）。配置路径则相对于仓库或 `~` 给出。

对照查看[风险和默认保护措施](/security.html#what-mise-protects-against)。
