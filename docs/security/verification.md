---
description: "检查后端如何验证下载，并确定验证依赖哪些上游密钥或摘要。"
---

# 校验下载内容 {#verify-downloads}

检查后端如何验证下载，并确定验证依赖哪些上游密钥或摘要。

## Download verification

<a id="software-verification"></a>

What mise checks depends on the backend and on what the upstream project
publishes. A checksum shows that the bytes match an expected digest. A signature
or provenance check also ties the artifact to a signer or a build. The expected
checksum, key or identity has to come from a source you trust.

要查看某个工具适用哪些检查，请运行 [`mise tool`](/cli/tool.html)，查看 `Security` 行：

```sh
mise tool jq
# Security: checksum (sha256), github_attestations
```

| 后端或工具                  | 检查项目                                                                                                                                     | 设置和选项                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aqua:`                     | Checksums, Cosign and Minisign signatures, SLSA provenance and GitHub artifact attestations, as the aqua registry declares them for the tool                                                                                      | [`aqua.cosign`](/configuration/settings.html#aqua.cosign), [`aqua.minisign`](/configuration/settings.html#aqua.minisign), [`aqua.slsa`](/configuration/settings.html#aqua.slsa), [`aqua.github_attestations`](/configuration/settings.html#aqua.github_attestations)                                                                                            |
| `github:`                   | GitHub artifact attestations when a github.com release publishes them; SLSA provenance when the tool names its signer                                                                                                             | [`github.github_attestations`](/configuration/settings.html#github.github_attestations), [`github.slsa`](/configuration/settings.html#github.slsa), and the [`github_attestations`](/dev-tools/backends/github.html#github-attestations) and [`slsa_signer_identity`](/dev-tools/backends/github.html#slsa-signer-identity-and-slsa-signer-issuer) tool options |
| `packslip:`                 | A signed release manifest, artifact digests and a pinned signer; see [verification and policy](/dev-tools/packslip-verification.html)                                                                                             | [Tool options](/dev-tools/backends/packslip.html#tool-options)                                                                                                                                                                                                                                                                                                  |
| Node.js                     | `SHASUMS256.txt` 中的校验和及其 OpenPGP 签名；非官方构建除外，其他发布必须提供签名 | [`node.verify`](/configuration/settings.html#node.verify)、[`node.gpg_verify`](/configuration/settings.html#node.gpg_verify) |
| `npm:` | 工具软件包发布的 Sigstore 来源证明。仅支持内嵌 aube 包管理器，且不适用于直接从下载归档进行的未锁定安装（[详情](/dev-tools/backends/npm.html#provenance)） | [`npm.provenance`](/configuration/settings.html#npm.provenance) |
| Go、Deno 和 Bun | 各发行版发布的 SHA-256 校验和 | [`go.skip_checksum`](/configuration/settings.html#go.skip_checksum)，适用于 Go |
| Swift on Linux              | OpenPGP signatures                                                                                                                                                                                                                | [`swift.gpg_verify`](/configuration/settings.html#swift.gpg_verify)                                                                                                                                                                                                                                                                                             |
| Zig                         | Minisign signatures, always                                                                                                                                                                                                       | None                                                                                                                                                                                                                                                                                                                                                            |
| Precompiled Ruby and Python | GitHub artifact attestations                                                                                                                                                                                                      | [`ruby.github_attestations`](/configuration/settings.html#ruby.github_attestations), [`python.github_attestations`](/configuration/settings.html#python.github_attestations)                                                                                                                                                                                    |

这些检查默认开启。将全局 [`github_attestations`](/configuration/settings.html#github_attestations) 或 [`slsa`](/configuration/settings.html#slsa) 设为 `false`，会关闭 `aqua:` 和 `github:` 后端的对应检查。对于预编译 Python 和 Ruby，`github_attestations` 只是默认值，可以由明确设置的 `python.github_attestations` 或 `ruby.github_attestations` 覆盖。

mise verifies OpenPGP, Cosign, Minisign, SLSA and attestations itself, so it
needs no `gpg`, `cosign` or `gh` executable. If a check fails, read the
underlying error before you turn a setting off; see
[checksum errors](/errors.html#checksum-mismatch).

[锁文件](/dev-tools/mise-lock.html#provenance-and-security)记录校验和及 mise 已验证的来源证明，后续安装可复用结果。若要每次安装都重新验证，请设置 [`locked_verify_provenance`](/configuration/settings.html#locked_verify_provenance) 或开启[偏执模式](/paranoid.html)。这两种方式均不会重新检查已经安装的工具。`npm:` 的来源证明检查不会复用锁文件中的结果。它在上表列出的情况下每次安装都运行。锁文件记录证明所指的仓库，后续安装该版本时也必须证明来自同一仓库。详见 [npm 来源证明](/dev-tools/backends/npm.html#provenance)。

mise checks its own releases too: `mise self-update` verifies each release's
signature before it replaces the binary. See
[self-update verification](/dev-tools/packslip-verification.html#self-update)
for the checks and [Updating mise](/installing-mise.html#updating) for the
commands.

对照查看[风险和默认保护措施](/security.html#what-mise-protects-against)。
