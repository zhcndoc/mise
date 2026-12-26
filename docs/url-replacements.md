---
description: "使用 url_replacements 重写 mise 请求的 URL，通过镜像或代理获取下载文件和发行版本元数据。"
socialDescription: "重写 mise 请求的 URL，通过镜像或代理获取下载文件和元数据。"
---

# URL 替换

`[url_replacements](/configuration/settings.html#url_replacements) 设置会重写 mise HTTP 客户端发出的请求 URL，使发行版元数据和制品下载可以通过内部镜像或代理。它也适用于 Conda channel 元数据，以及 vfox 插件通过 `http` 模块发出的 HTTP 请求。它不会重写 asdf 插件脚本、插件运行的命令（如 `curl`）、Git 或外部软件包管理器发出的请求；这些客户端需要单独配置。

替换规则会更改请求的目标位置，但不会更改后端选择的制品，不会创建镜像，也不会生成新的校验和。对于 Conda，锁文件仍保留上游 URL；请求发送时才应用替换规则。

```toml [~/.config/mise/config.toml]
[settings.url_replacements]
"https://releases.hashicorp.com/" = "https://hashicorp-mirror.example.com/"
```

仅供单台机器使用的镜像请写入全局配置；如果项目中的所有人都能访问镜像，也可以写入 `mise.toml`。请将示例主机名替换为你运营或信任的服务器；这些服务器必须提供与原始地址相同的路径和元数据。

## 通过代理转发 GitHub 请求

普通匹配键会保留 URL 的其余部分，因此通过路径前缀镜像 GitHub 的代理无需使用正则表达式：

```toml
[settings.url_replacements]
"https://github.com/" = "http://pkgproxy.internal:8080/generic/github/"
"https://api.github.com/" = "http://pkgproxy.internal:8080/generic/github-api/"
```

| 原始请求                                                               | 替换后的地址                                                                             |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `https://github.com/owner/repo/releases/download/v1.0.0/file.tar.gz`   | `http://pkgproxy.internal:8080/generic/github/owner/repo/releases/download/v1.0.0/file.tar.gz` |
| `https://api.github.com/repos/owner/repo/releases`                     | `http://pkgproxy.internal:8080/generic/github-api/repos/owner/repo/releases`             |

`https://github.com/` 与 `https://api.github.com/` 不匹配，因此两条规则不会重叠。只有当代理也提供 API 时才改道 API：改道后 mise 也无法使用 [mise-versions](/configuration/settings.html#use_versions_host) 获取 GitHub 发布和证明元数据。改道后的 API 同样无法确认仓库改名或转移，因此 GitHub 制品证明和 SLSA 来源证明必须准确使用你配置的仓库名称。如果代理只镜像发布下载，请仅保留第一条规则。

## 规则匹配方式

普通键可以匹配 URL 中的任意位置，包括路径和查询字符串，所有匹配都会替换。`github.com` 也会匹配 `api.github.com` 和 `github.com.example.org`。要匹配特定主机，请包含协议和结尾斜杠，例如 `https://github.com/`。如果这段文本出现在另一主机 URL 的路径或查询字符串中，仍会匹配。只有以 `^` 锚定的正则表达式才仅匹配 URL 开头。

规则匹配时会去除 URL 自带的 `user:password@`。因此，`https://github.com/` 也能匹配 `https://user:token@github.com/...`，捕获组不会包含登录信息。

以 `regex:` 开头的键会被视为正则表达式；详见[正则规则](#regex-rules)。

规则按照配置中的顺序执行。mise 使用第一条能将 URL 改写为另一个有效 URL 的规则，然后停止，因此替换不会级联。若规则未改变 URL 或生成了无效 URL，mise 会跳过该规则；无效正则表达式会产生警告并被跳过。没有规则改写 URL 时，mise 会发送原始请求。请将具体规则放在宽泛规则之前。

多个配置文件中的规则会合并，因此项目可以添加规则并保留全局或系统规则。较高优先级文件中的规则先执行。若其他文件也设置了同一个键，以较高优先级文件的替换值为准。`MISE_URL_REPLACEMENTS` 会替换合并后的规则。参见[哪个值生效](/configuration/settings.html#which-value-wins)。

URL 替换是路由规则，不是允许列表。如果必须禁止流量访问某个上游主机，请在 mise 之外配置网络策略。

## 正则规则

下方示例中的正则匹配键使用 TOML 字面字符串（单引号），因此反斜杠无需重复。在双引号 TOML 字符串中，应写作 `\\.` 而不是 `\.`。

使用 `^` 锚定开头、`(.+)` 捕获内容，并使用 `[^/]+` 匹配一个路径部分。替换字符串中可通过 `$1`、`$2` 或名称引用捕获内容。如果捕获内容后面紧跟字母或数字，请加上花括号，例如 `${1}suffix`。语法详见 [Rust regex 文档](https://docs.rs/regex/latest/regex/#syntax)；不支持在模式中使用反向引用和环视。

如需精确匹配一个主机，请锚定 URL 开头，并在主机名后添加斜杠：

```toml
[settings.url_replacements]
'regex:^https://github\.com/' = "https://mirror.example.com/"
```

省略末尾斜杠后，`^https://github\.com` 也会匹配 `https://github.com.example.org/`。

### 重组 GitHub 发行版路径

此规则会将 `https://github.com/owner/repo/releases/download/v1.0.0/file.tar.gz` 转发到 `https://hub.example.com/artifactory/github/owner/repo/v1.0.0/file.tar.gz`：

```toml
[settings.url_replacements]
'regex:^https://github\.com/([^/]+)/([^/]+)/releases/download/(.+)' = "https://hub.example.com/artifactory/github/$1/$2/$3"
```

它不会重写 `api.github.com` 请求；如果发行版元数据也必须通过镜像获取，请另行添加规则。

### 将子域名改为路径

此规则会将 `https://eu.cdn.example.com/tool.tar.gz` 转发到 `https://unified-cdn.example.com/eu/tool.tar.gz`：

```toml
[settings.url_replacements]
'regex:^https://([^./]+)\.cdn\.example\.com/(.+)' = "https://unified-cdn.example.com/$1/$2"
```

### 将具体规则放在通用规则之前

第一条规则处理 Microsoft 仓库，第二条处理其他所有 GitHub 路径，第三条处理 HashiCorp 下载：

```toml
[settings.url_replacements]
'regex:^https://github\.com/microsoft/(.+)' = "https://internal.example.org/microsoft/$1"
'regex:^https://github\.com/(.+)' = "https://public.example.org/github/$1"
"https://releases.hashicorp.com/" = "https://hashicorp.example.net/"
```

### 将 HTTP 改为 HTTPS

```toml
[settings.url_replacements]
'regex:^http://(.+)' = "https://$1"
```

只有目标服务器支持 HTTPS 时才能使用此规则。更改协议并不会让不受信任的服务器变得可信。

## 凭据

规则将请求发送到另一台服务器（不同主机，或同一主机的其他端口）时，mise 会移除发给原 URL 的凭据，包括 `Authorization`、`Proxy-Authorization` 和 `Cookie` 头、名称表明是 API 密钥、令牌、密钥或凭据的请求头，以及原 URL 中的 `user:password`。目标是不同主机时，会附加该主机的 [netrc](#netrc) 凭据（如果存在）。目标是同一主机的其他端口时，则不会附加任何凭据。如果规则保留主机和端口，凭据会保留，包括只在各自默认端口之间切换 HTTP 与 HTTPS 的规则。

替换文本含有 `user:password@` 的规则，仅当改写后的 URL 将其作为自己的登录信息，并使用替换文本指定的协议、主机和端口时才适用。如果键匹配其他位置，例如另一主机 URL 的路径或查询字符串，mise 会跳过该规则并尝试下一条，避免将登录信息带入发往其他服务器的请求。

HTTPS 降级为 HTTP 的改写，仅在请求仍会通过明文 HTTP 发送下列凭据时被拒绝：

- 规则保留主机和端口时，原始请求的凭据。
- 写在规则自身的 `user:password`，无论它指定哪个主机。
- 规则保留主机和端口时，原主机的 netrc 登录信息。

其他降级仍会执行。发往原主机另一个端口的请求不带上述凭据，发往其他主机的请求则会携带该主机的 netrc 登录信息（如果有）。netrc 以主机为键，即使不执行改写，它也会把登录信息发送到该主机的明文 HTTP URL。这些规则同样适用于 Conda 频道。对于 GitHub 构件证明请求，规则改换主机时，mise 会移除 GitHub 令牌。如果 HTTPS 降级时目标主机相同，mise 会拒绝该改写。对于 Sigstore TUF 元数据，mise 会忽略这种改写，继续使用默认 HTTPS URL。

::: warning
mise 不会自动移除查询字符串中的凭据。查询中的令牌（例如签名 URL 的签名）会到达替换服务器，除非规则本身改写或移除了它。降级后它会通过明文 HTTP 发送。请勿将签名 URL 或查询字符串含有密钥的 URL 改写到 `http://`。
:::

请勿将凭据写入替换 URL，以免它们出现在日志中。请求只能转发到同时受信任且可安全交付制品和凭据的服务器。

### netrc 文件 {#netrc}

mise 会在重写 URL 后查找 netrc 凭据，因此请在 `~/.netrc` 中填写替换后的主机名（Windows 使用 `~/_netrc`，并以 `~/.netrc` 作为回退）。[`netrc_file`](/configuration/settings.html#netrc_file) 设置可指定其他文件。

```netrc
machine mirror.example.com
  login myusername
  password mypassword
```

在 Unix 上，请使用 `chmod 600 ~/.netrc` 限制该文件的权限。

netrc 凭据用于回退，已有 `Authorization` 头优先。规则改换主机时会移除该请求头，并使用新主机的 netrc 凭据。如果切换到同一主机的另一个端口，会移除请求头且不添加 netrc 凭据，因为 netrc 条目按主机指定，不区分各端口上的服务器。只更改路径或查询字符串则会保留已有的 `Authorization`。
上游令牌的来源见 [GitHub、GitLab 和 Forgejo 令牌](/dev-tools/github-tokens.html)。

### 从命令或 Git 获取凭据 {#http-credentials}

如果镜像的令牌应来自钥匙串或辅助程序而非文件，请使用 [`http.credentials`](/configuration/settings.html#http.credentials)。它指定主机以及向该主机发送请求时获取密钥的方式，无须将任何内容写入磁盘：

```toml [~/.config/mise/config.toml]
[settings.url_replacements]
"https://github.com/" = "https://artifacts.example.com/github/"

[settings.http.credentials."artifacts.example.com"]
command = "my-token-helper"   # prints a token, sent as `Authorization: Bearer <token>`

[settings.http.credentials."nexus.example.com"]
git_credentials = true        # asks `git credential fill`, so your Git credential helpers apply
```

它遵循与 netrc 相同的规则，仅适用于重写后请求实际发往的主机，绝不会用于其他主机。URL 中的登录信息优先，对于同一主机，会先尝试此方式，再尝试 netrc。由于核心工具镜像（`node.mirror_url`）、版本查询和 `http:` 后端均通过 mise 的 HTTP 客户端发送请求，因此都支持此方式。只有全局配置可以设置它。

## 通过环境变量设置规则

`MISE_URL_REPLACEMENTS` 接受相同规则组成的 JSON 对象，适合用于单条命令或 CI 作业：

```sh
MISE_URL_REPLACEMENTS='{"https://github.com/":"https://mirror.example.com/github/"}' mise install
```

## 检查规则

设置 `MISE_LOG_HTTP=1` 可打印 mise 重写后发送的每个请求及其响应状态。使用上一示例中的规则安装 jq 时，会输出类似以下日志：

```sh
export MISE_URL_REPLACEMENTS='{"https://github.com/":"https://mirror.example.com/github/"}'
MISE_LOG_HTTP=1 mise install jq@1.8.1
```

```text
GET https://mirror.example.com/github/jqlang/jq/releases/download/jq-1.8.1/jq-linux-amd64 200 OK
```

版本列表会被缓存；测试元数据请求规则时，请先运行 `mise cache clear <tool>`。
