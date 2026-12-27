---
description: "检查恢复后的缓存包含哪些内容，再对照锁定的制品验证已安装的工具。"
---

# 验证已安装工具 {#verify-installed-tools}

检查恢复后的缓存包含哪些内容，再对照锁定的制品验证已安装的工具。

## Restored caches and installed tools {#restored-caches}

::: warning
`mise.lock` 验证 mise 下载的内容，不验证磁盘上已有的内容。除非启用 [`verify_installs`](/dev-tools/verify-tools.html#verifying-installed-tools) 检查其支持的工具，否则 mise 会直接信任恢复的 CI 缓存或共享的解压存储。
:::

校验和针对下载的制品，而安装内容本就允许变化，工具可能自行更新，`postinstall` 钩子也可能改动文件。对于 Ruby 等从源码编译的工具，锁文件无法保证编译产物的完整性。自行下载源码的工具甚至可能完全不记录源码的校验和。

下载文件的缓存规则不同。mise 只会在服务器确认文件未变，或文件哈希与固定校验和一致且下载自同一 URL 时复用缓存。锁文件校验和不会让 mise 复用由其他 URL 提供的文件；来自 [mise-versions](/dev-tools/mise-lock.html#checksums) 的校验和则完全不会复用缓存文件。固定校验和总会在下载后验证；如果没有固定校验和，则任何人都能写入的缓存都会被视为可信。使用 `--locked` 时，只会复用带固定校验和的下载，因此可安全信任恢复的下载缓存。详见 [`download_cache`](/configuration/settings.html#download_cache) 和 [在 CI 中缓存下载](/continuous-integration.html#trusted-cache)。

So treat a cache of installed files as trusted build input:

- Don't restore caches written by untrusted refs or triggers.
- Record a manifest of the cache outside it, in trusted CI metadata, and check
  the restored files against it. A manifest stored in the cache can be replaced
  along with it. That proves the cache is unchanged since CI saved it, not that
  it matches the lockfile.
- To check an install against the lockfile, run `mise install --locked` with an
  empty data directory. Every artifact is then downloaded and checked against
  the checksum the lockfile records, for the backends that record one.

### Verifying installed tools <Badge type="warning" text="experimental" /> {#verifying-installed-tools}

对于只需解压发行制品即可安装的工具，mise 可以记录安装目录应有的内容，并据此检查已安装的工具。请在项目中开启 [`verify_installs`](/configuration/settings.html#verify_installs)，让 `mise lock` 写入记录，CI 执行检查：

```toml
[settings]
experimental = true
verify_installs = true
```

此后，`mise lock` 和 `mise install` 会在每个平台的 `checksum` 旁记录 `tree` 摘要。该摘要在执行任何 `postinstall` 钩子之前计算，涵盖安装时解压出的每个文件、目录、执行权限位和符号链接。`mise lock` 会为所有平台记录摘要，因此即使在 Mac 上也会写入 Linux 条目。

Windows 条目有独立的摘要，写作 `windows-v1-sha256:`。在 Windows 上安装与在 Linux 或 macOS 上运行 `mise lock` 时，计算方式相同。Windows 没有执行权限位，而且会复制其他平台通过链接使用的文件（`filter_bins` 创建的 `.mise-bins` 条目），因此 Windows 摘要不计执行权限位，并将符号链接视为其指向的文件。如果 Windows 机器不允许创建符号链接，安装时会用目标文件的副本替换 tar 归档中的符号链接，结果同样匹配。Windows 上的 mise 只记录 Windows 条目，因为它无法创建 Linux 或 macOS 安装所需的执行权限位和符号链接。在所有主机上，`mise lock` 都按默认的 [`windows_executable_extensions`](/configuration/settings.html#windows_executable_extensions) 为 Windows 安装选择程序（用于 `bin`、`rename_exe` 和 `filter_bins`），因此 Windows 机器自身的设置不会改变 `mise lock` 记录的内容。如果 Windows 机器修改了该设置，安装时既不记录也不检查摘要，并将工具报告为未验证。如果为 Windows 解包得到的文件布局与在 Windows 上实际安装的结果不同，`mise lock` 不会为该条目记录摘要，该工具在 Windows 上也不会得到验证：

- 符号链接指向目录、不存在的目标或安装目录之外的位置
- 两个路径仅大小写不同，或只有忽略大小写才能找到某个文件（例如目录名为 `Bin`，或 `filter_bins` 用 `TOOL.exe` 指代 `tool.exe`），导致 Windows 能找到而其他主机找不到
- Windows 不允许的名称，例如含 `:`、以点结尾或使用 `NUL`、`CON.txt` 等设备名的名称。

对于公开制品，`mise lock` 会先向 [mise-versions](/configuration/settings.html#use_versions_host) 请求制品内容列表，其中包含每个条目的路径、模式、链接目标和 sha256。mise 对该列表应用自己的安装步骤（剥离顶层目录、`bin`、`rename_exe`、`filter_bins` 等），无须下载制品即可得到与在该平台上实际安装一致的摘要。此类摘要会标记为 `tree_source = "mise-versions"`，直到安装时确认。如果 mise-versions 还没有相应列表，它会为下次请求生成列表，`mise lock` 则会像以前一样自行下载并解压制品。对于文件布局取决于文件内容的 Windows 条目，也会自行下载解压。在 Windows 上，即使文件没有可执行扩展名，只要以 shebang 开头，`bin` 和 `rename_exe` 也会将其视为程序，而列表中没有文件内容。

mise 只查询有 sha256 校验和、使用 `https` URL 且无独立登录要求或自定义请求头（如 http 后端的 `headers` 选项）的制品，主机必须是 `github.com`、`gitlab.com`、`codeberg.org`、`code.forgejo.org` 或 [aqua 注册表](https://github.com/aquaproj/aqua-registry)使用的下载主机。`http` 制品从不通过列表处理，因为安装时会根据重定向后的 URL 命名，而列表无法提供该信息，因此 `mise lock` 会下载它。对于 packslip 制品，如果声明中签名的 URL 位于上述主机之一且未设置 `versions_host_exclude`，就会查询列表。`s3://` URL 不会查询列表。GitLab 或 Forgejo 发行版可能链接到其他主机，只有目标主机本身也在上述范围内才会查询。自托管的 GitLab 或 Forgejo 不在其中。只有 `/attachments/` API URL 的 Forgejo 资源（例如默认 Codeberg 发行版中的资源）也不在其中，`mise lock` 会自行下载。下载发行版时发送的 GitHub 令牌不计入上述登录限制，因此私有仓库的资源 URL 也会被发送，与使用 mise-versions 的 GitHub 镜像时发送仓库名类似，但 mise-versions 无法下载该资源。对于 [`versions_host_exclude`](/configuration/settings.html#versions_host_exclude) 中的仓库，或关闭了 [`use_versions_host`](/configuration/settings.html#use_versions_host) 的情况，mise 绝不会发起查询。

```toml [mise.lock]
[tools."github:BurntSushi/ripgrep"."platforms.linux-x64"]
checksum = "sha256:4cf9f2741e6c465ffdb7c26f38056a59e2a2544b51f7cc128ef28337eeae4d8e"
url = "https://github.com/BurntSushi/ripgrep/releases/download/14.1.1/ripgrep-14.1.1-x86_64-unknown-linux-musl.tar.gz"
tree = "v1-sha256:a5146671af4f3bf736d28174a8282fec0b798a61e36f0fae3c2d69e134eb4717"
```

<!-- cli: skip -->

`mise install` 会计算每个已安装工具的哈希值，并与对应平台的摘要比较。如果文件不同，即使只是在可执行文件旁多了一个文件，也会发出警告，并从通过校验和验证的下载内容重新安装工具：

```text
mise WARN  github:BurntSushi/ripgrep@14.1.1: the installed files differ from mise.lock (tree v1-sha256:b886… for linux-x64, found v1-sha256:3f1a…); reinstalling
```

最后，`mise install` 会报告匹配的已安装工具数量，并列出所有无法检查的工具。无须开启该设置，`mise install --verify` 即可执行一次检查，`mise lock --verify` 则可记录一次摘要。

要在不更改任何内容的情况下检查，请开启此设置并运行 `mise doctor`。其 `install_trees` 部分会列出当前工具集中各个已安装版本的检查结果。如果工具文件不同，检查就会失败，不会重新安装任何内容或写入 `mise.lock`。在 CI 中，可以用它阻止构建，避免自动修复工具：

```sh
MISE_EXPERIMENTAL=1 MISE_VERIFY_INSTALLS=1 mise doctor
```

<!-- cli: skip -->

```text
install_trees:
  github:BurntSushi/ripgrep@14.1.1  differs from mise.lock
  github:sharkdp/fd@10.2.0          verified
  npm:prettier@3.4.2                not verified: its backend is not covered

1 problem found:

1. github:BurntSushi/ripgrep@14.1.1: the installed files differ from mise.lock (tree v1-sha256:b886… for linux-x64, found v1-sha256:3f1a…); run `mise install --verify` with `MISE_EXPERIMENTAL` set to 1 to reinstall it
```

`mise doctor --json` 通过 `install_trees` 报告相同的信息，每个工具对应一个对象，其中包含 `tool`、`version`、`status`（`verified`、`not_verified` 或 `differs`）以及 `reason`，或者 `platform` 与 `recorded`、`actual` 两个摘要。如果重新安装会删除你放入安装目录的文件（例如 `go install` 写入的命令），`kept` 会列出这些文件，问题描述会提示将其移出或对该工具运行 `mise install --force`。如果工具文件与 mise-versions 提供但尚未通过安装确认的摘要不同，或无法读取文件来检查此类摘要，就会像 `mise install` 一样，将工具列为未验证并发出警告，不计为问题。如果设置了 `verify_installs` 却未设置 `experimental = true`，`mise doctor` 会将其报告为问题，不会跳过检查。

`mise doctor` 只负责报告，不会阻止任何程序运行。检查文件前，它会像其他 mise 命令一样加载配置及其环境。如果已激活 mise（设置了 `MISE_SHELL`），还会运行 `$SHELL --version`。请在恢复的工具尚未加入 `PATH`、未被配置使用且未被 `SHELL` 指定的作业中运行检查。检查失败时应丢弃缓存，仅修复工具并不足够。

如果全新安装解包后的内容与标有 `tree_source = "mise-versions"` 的摘要不同，应以安装结果为准，因为制品已经通过校验和验证。mise 会警告 mise-versions 提供的摘要有误并记录自己计算的摘要。使用 `--locked` 时，它会提示你在不带 `--locked` 的情况下运行 `mise install --force` 来记录摘要，因为普通的 `mise install` 会保留现有安装，而只要制品不变，`mise lock` 也会保留原摘要。若摘要匹配，不带 `--locked` 的安装会移除标记，锁定安装则不会改动 `mise.lock`。合并两个锁文件时，如果相同工具选项下得到的摘要不同，mise 自行计算的摘要也会替换来自 mise-versions 的摘要。

如果已安装工具的文件与带标记的摘要匹配，会保留工具，但仍报告为未验证，因为只有 mise-versions 为该摘要提供保证。若与带标记的摘要不同，也会保留工具并发出警告，因为可能出错的是列表，而且重新安装会先删除旧文件再获取新文件。运行 `mise install --force`（不带 `--locked`）会从已验证的制品重新安装并移除标记。

摘要涵盖文件解包后的内容。mise 写在安装目录顶层的安装元数据（`.mise-install.toml`、`.mise.published-at`、`.mise.checksum`、`.mise-additional-assets.toml` 和 `.mise-install-options.toml`）不计入摘要；其他文件无论名称如何都计入。

制品解包后的内容还取决于工具选项，例如 `bin_path`、`filter_bins` 或 `rename_exe`。对于设置了选项的工具，摘要以 `;options=` 和选项指纹结尾。更改选项后，工具会显示为未验证，直到 `mise lock` 再次记录摘要。

下列工具不在验证范围内，会显示为未验证：

- 除 `github`、`gitlab`、`forgejo`、`aqua`、`http`、`s3`、`packslip` 以及核心工具 `node` 和 `go` 以外的后端，后两种工具有[单独的规则](/dev-tools/verify-tools.html#verifying-node-and-go)。通过 `platforms.<target>.url` 回退地址安装的 `aqua` 平台尚不支持验证。`aqua` 的 DMG 或 PKG 需要在 macOS 上运行 `mise lock` 才能获取摘要，其他主机没有原生解包工具，只记录校验和。如果 `http` 工具设置了 `shared_extraction = true`，或者 URL 文件名未指明归档格式且没有 `format` 选项，也不在验证范围内。对于 `s3://` URL，mise 会下载制品来记录摘要，mise-versions 不提供其文件列表。安装 packslip 制品时还会写入已验证的声明和 packslip 从制品外部获取的所有资源，这些文件也包含在摘要中。`npm` 和 `pipx` 等包管理器后端以及源码构建无法通过这种方式检查。
- 从源码构建的 `node`（`mise.lock` 中的 `install = "source"`），因为在不同机器上构建会产生不同的文件。
- 带有 `postinstall` 钩子的工具，因为钩子会更改文件。
- 在 Windows 上运行 `mise lock` 时的 Linux 和 macOS 条目。
- 通过已弃用的 [`lockfile_mode = "merge"`](/configuration/settings.html#lockfile_mode) 锁定的条目，该模式只记录执行安装的平台的摘要。

#### node 和 go {#verifying-node-and-go}

对于 mise 使用预构建归档文件安装的每个平台，`node` 和 `go` 都会记录摘要。摘要涵盖归档的顶层目录，对于非 Windows 平台上的 node，还包括 [`node.npm_shim`](/configuration/settings.html#node.npm_shim) 的 `bin/npm` 包装脚本，Windows 上 mise 不会添加包装脚本。`node.npm_shim = false` 属于选项指纹的一部分。`mise lock` 只向 mise-versions 请求默认下载主机上归档文件的列表。如果 [`node.mirror_url`](/configuration/settings.html#node.mirror_url) 或 [`go.download_mirror`](/configuration/settings.html#go.download_mirror) 设为了其他 URL，它会自行下载并解压归档文件，不会发送这些 URL。如果 [`node.corepack`](/configuration/settings.html#node.corepack) 或默认软件包文件向安装目录中添加了文件，就不会记录摘要。

两者都是将软件包放在安装目录内的包管理器，因此只有在没有其他程序写入该目录时才会检查：

- `node` 只记录摘要，从不检查。其安装目录是 npm 的全局前缀，因此 `npm install --global` 会将包写入其中，而发现不匹配后重新安装会删除这些包。它会显示为未验证。
- 只有当 `go install` 将内容写入其他位置时，才会检查 `go`。默认情况下，mise 会将 `GOBIN` 设为安装目录中的 `bin`，除非 `GOBIN` 已指向其他目录。要启用检查，请设置 [`go.set_gobin = false`](/configuration/settings.html#go.set_gobin)，或将 `GOBIN` 设到安装目录之外。只要环境、`[env]` 或 `go env -w` 中的 `GOBIN`、`GOPATH`、`GOMODCACHE` 或 `GOCACHE` 指向安装目录内，即使是通过 `installs/go/1.23` 之类的版本链接指向其中，也不会检查。使用已弃用的 `go.set_gopath` 时同样不会检查，因为它会将 `GOPATH` 放在那里。

开启此功能前 `go install` 写入安装目录的内容会留在原处，例如 `bin` 中的命令、模块缓存或 `GOPATH` 目录。mise 解压 Go 归档文件时会列出其中的内容，安装目录内的其他所有内容无论位于何处都会保留。如果已安装的文件与 `mise.lock` 不同，mise 不会重新安装 go，以免删除这些内容。`mise install` 和 `mise install --dry-run` 会失败并列出这些文件。请将它们移出，或运行 `mise install --force go` 替换此安装。较早版本的 mise 安装的 go 没有这种清单，因此只要发生不匹配就需要 `--force`。重新安装会在获取新版本之前移除旧的 go，所以下载失败后，在后续安装成功之前都无法使用 go。如果此时有 `go install` 向安装目录写入内容，写入的数据也会丢失。

```toml
[settings]
experimental = true
verify_installs = true
go.set_gobin = false
```

摘要的可信度取决于提供它的 `mise.lock`。请从正在构建的提交获取锁文件，不要从缓存获取。

只有在 `mise install` 处理到某个工具时才会检查它，mise 启动时不会检查。[`preinstall` 钩子](/hooks.html#preinstall-postinstall-hook)在检查之前运行，其 `PATH` 上已有安装的工具。`mise exec` 等其他命令或垫片完全不会执行检查。在 CI 中，请先运行 `mise install`，再让任何程序使用恢复的工具。

不支持此功能的 mise 版本在重写 `mise.lock` 时会丢弃摘要。对于没有摘要的工具，mise 会报告未验证，安装不会因此失败。请确保所有更新锁文件的人都使用能记录摘要的 mise 版本。如果某个提交移除了摘要，请重新运行 `mise lock`。

返回[锁文件指南](/dev-tools/mise-lock.html)。
