---
description: "阅读 mise.lock 中的 Node 更新，核对各平台的下载内容，并在干净的检出副本中演练回滚。"
---

# 审查锁文件更新 {#review-a-lockfile-update}

假设队友或[更新拉取请求](/dev-tools/upgrade-prs.html)提出更新到一个新的 Node 版本。哪些行应该变化？先看 `mise.toml` 中的请求。这个项目请求 `node = "24"`，并运行 `mise run check`。

## 逐个平台检查 {#read-one-platform-at-a-time}

以下是一次真实的 `mise lock --bump node` 差异的一部分，包括共用版本和 Linux x64 条目。其他平台以及各校验和的中间部分已省略。

```diff
 [[tools.node]]
-version = "24.14.0"
+version = "24.24.0"
 backend = "core:node"
 specifiers = ["24"]

 [tools.node."platforms.linux-x64"]
-checksum = "sha256:dbf5b866…dfc6d355"
-url = "https://nodejs.org/dist/v24.14.0/node-v24.14.0-linux-x64.tar.gz"
+checksum = "sha256:dde10a3a…fd6ea937"
+url = "https://nodejs.org/dist/v24.24.0/node-v24.24.0-linux-x64.tar.gz"
```

1. **请求与版本。**两个版本均满足 `24`。如果 `specifiers` 有改动，还需要检查[项目配置](/configuration.html)。如果固定了确切版本，可能要先更改请求。
2. **来源。**后端和下载主机没有变化。更换后端或主机就会改变二进制文件的来源。运行更新前，请核实改动原因及[后端如何验证下载](/security/verification.html)。
3. **平台与校验和。**Linux 压缩包发生了变化，哈希值也随之更新。请在实际差异中查看完整值。如果 URL 和版本相同，但校验和发生变化，需要调查原因。请参阅[校验和不匹配](/errors.html#checksum-mismatch)。
4. **其他文件。**检查各执行器的平台。新增平台条目可能只会增加 URL 和校验和，版本本身保持不变。对于软件包工具，请同时审查[依赖关系图文件](/dev-tools/mise-lock-reference.html#sidecar-locations)和锁文件的变化。

## 演练更新 {#rehearse-the-change}

使用一个可丢弃的、已审查项目的克隆，其中包含已提交的 `mise.lock` 和 `check` 任务。开始时 `git status --short` 应无输出。先运行前两条命令建立基线，然后更新 Node。

```sh
mise install --locked
mise run check
mise lock --bump node
git diff -- mise.toml mise.lock
git status --short
```

差异为空可能表示记录中已经是最新版本。否则，请审查上面提到的变化。本练习只更新 Node，应当只更改 `mise.lock`。其他改动请单独处理。

```sh
mise install --locked
mise exec -- node --version
mise run check
```

将打印出的版本与新条目对照。让 [CI](/dev-tools/lock-ci.html) 在每个目标平台的干净环境中重新安装。如果任务恢复了现有安装，请确认[缓存涵盖哪些内容](/dev-tools/verify-tools.html#restored-caches)。

## 再次试用旧版本 {#try-the-previous-version-again}

如果可丢弃的克隆中唯一的改动是刚做的、**未暂存**的锁文件更新，可以丢弃该改动并重新安装。

```sh
git restore -- mise.lock
mise install --locked
mise exec -- node --version
mise run check
```

本示例会回到 `v24.14.0`。较新的版本可以保留在本机。如果更新已合并，应整体还原更新提交，让请求、锁文件和共享依赖文件保持一致。
