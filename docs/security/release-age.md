---
description: "选择接受新发布版本前的等待时间，并检查策略涵盖的请求。"
---

# 延迟采用新版本 {#delay-new-releases}

选择接受新发布版本前的等待时间，并检查策略涵盖的请求。

## Minimum release age

mise skips versions published more recently than a cutoff when it picks a
version for a request such as `node@24` or `latest`. The default cutoff is 24
hours. The delay gives the community time to notice a compromised release; it
does not make an older release trustworthy.

```toml
[settings]
minimum_release_age = "7d" # raise the default 24h delay to 7 days
```

[`minimum_release_age`](/configuration/settings.html#minimum_release_age) 接受相对时长（`7d`、`6mo`、`1y`）和日期（`2024-06-01`、`2024-06-01T12:00:00Z`）。设置为 `0s` 可关闭延迟。

### 各后端的时长限制适用范围 {#which-backends-have-a-default}

未显式配置时，mise 会对所有后端应用 24 小时默认延迟。可使用 [`minimum_release_age_excludes`](/configuration/settings.html#minimum_release_age_excludes) 排除某个工具或后端。

后端只能筛选其已知发布日期的版本：

| 能力                                              | 后端                                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| 筛选工具自身的版本                                | 会报告发布日期的后端，例如 `aqua:`、`cargo:`、`github:`、`gitlab:`、`go:`、`npm:`、`pypi:` 和大多数内置工具                     |
| 筛选安装时解析的依赖 | `conda:`、`npm:` 和 `pypi:`（`pipx:` 是其别名） |

没有发布日期的版本不会被筛掉。mise 安装这些版本时会发出警告，说明无法检查截止条件，该版本未受时长限制。可以换用报告日期的后端，或将工具排除在限制之外以消除警告。

各后端获取发布日期的方式：

- Node.js 以首个文件的构建日期列出发行版，安全版本的这一日期可能比实际发布日期早几天。对于所列日期在截止时间前 30 天内的发行版，mise 会将截止时间与 [`node.mirror_url`](/configuration/settings.html#node.mirror_url) 上 `SHASUMS256.txt` 的 `Last-Modified` 响应头比较。如果无法读取该响应头（安装时会发出警告），或响应头中的时间比所列日期晚 30 天以上（例如镜像重新上传过），mise 就会回退到所列日期。
- Git 标签版本（如带 `github_tag` 的 `aqua:` 包）使用标签所指提交的提交者日期。推送标签的人可以设置这一日期，因此在回填了更早日期的提交上添加新标签可以立即满足时间限制。请先审查版本，再固定它或将其记录到 [`mise.lock`](/dev-tools/mise-lock.html) 中。从 GitHub 发行版下载的 `aqua:` 包即使通过标签列出版本，也会使用发行版的发布日期。
- [已声明技能](/dev-tools/skills.html#upgrading-declared-skills)的分支也按相同方式根据提交者日期延后更新。提交 `mise.lock` 中的新提交引用之前，请审查技能的更改。
- `conda:` 在解析环境时会排除截止时间后发布的软件包，因此旧版工具或依赖的新构建也会延后采用（参见[精确版本的例外情况](/security/release-age.html#what-the-cutoff-applies-to)）。发布日期来自渠道索引时间，未编入索引时则使用构建者的构建时间。两者都没有的包会保留。
- 除 `conda:`、`npm:` 和 `pypi:` 以外的后端，只会延后采用工具自身的新版本，不会限制其安装器或编译器获取的依赖。[npm](/dev-tools/backends/npm.html) 和 [PyPI](/dev-tools/backends/pypi.html) 后端页面介绍了如何将截止时间传给各自的包管理器。

### What the cutoff applies to

mise 在必须选择版本时（例如处理 `node@24` 这样的前缀请求或 `latest`）会应用时长限制。以下版本不会被筛选：

- `node@24.0.0` 等确切版本。对于 `conda:`，确切版本不指定构建或依赖项，因此求解时仍会在旧包可用的情况下排除截止时间后发布的包。如果版本有较旧的构建，就从中安装；否则会使用较新的构建。如果较新的构建无法与旧依赖项联合求解，就会允许新依赖项，然后 mise 会逐一尝试去掉无需引入其他新依赖项即可去掉的项。
- [`mise.lock`](/dev-tools/mise-lock.html) 中记录的版本，使已审查的选择在发行版尚处于时间窗口内时仍可复现。`npm:` 和 `pypi:` 仍会对锁文件未记录的传递依赖项应用截止时间。安装锁文件已记录的平台时不会重新求解，不过 `conda:` 在运行 `mise lock` 或锁文件未记录某个平台时会重新求解。在这种情况下，`latest` 或前缀请求没有例外，因此如果该平台仅有窗口内发布的记录版本构建，求解可能失败。
- 已安装且符合请求的版本。时长限制只约束 mise 下载哪些新版本，不会停用已有版本。若要重新检查已安装版本是否符合时长限制，需在 `mise lock` 中显式配置该时长，而不能依赖默认值。

同一个版本可以有两种标签写法，例如 `2.0.0` 和 `v2.0.0`。对于 `github:`、`gitlab:` 和 `forgejo:` 工具，按截止条件选中的版本会从该版本早于截止时间的发行版安装。如果 mise 只能找到更晚发布的发行版，安装会失败。

对于 `packslip:` 工具，mise 会将时长限制与已验证的发布透明日志时间进行比较；详见 [packslip 验证](/dev-tools/packslip-verification.html#minimum-release-age)。安装脚本和 `mise self-update` 会对 mise 自身的发布版本应用独立延迟，参见[安装器选项](/installing-mise.html#installer-options)和[更新 mise](/installing-mise.html#updating)。

### 单个工具的限制与排除项 {#per-tool-cutoffs-and-exclusions}

可将 `minimum_release_age` 设为工具选项，为某个工具覆盖全局值：

```toml
[settings]
minimum_release_age = "7d"

[tools.trivy]
version = "latest"
minimum_release_age = "1d" # security scanner updates are time-sensitive
```

`mise install`、`mise use`、`mise upgrade` 和 `mise lock` 等命令的 `--minimum-release-age` 标志会覆盖前两者。优先级依次为：命令行标志、工具选项、设置或内置默认值。

若要在某个较新版本达到时长限制前单独安装它，可对该工具将时长设为 `0s`，例如运行 `mise upgrade --minimum-release-age 0s gh`。此标志只对当前命令生效。之后运行 `mise upgrade` 时，即使解析到较旧版本，也不会将以此方式安装的版本降级。

To exempt tools from the setting and the default, list them in
[`minimum_release_age_excludes`](/configuration/settings.html#minimum_release_age_excludes):

```toml
[settings]
minimum_release_age = "7d"
minimum_release_age_excludes = ["trivy", "npm:*"]
```

条目可以是后端通配符（`npm:*`）、工具简称（`trivy`）或完整后端 ID（`npm:prettier`）。工具选项或命令行标志仍会对已排除的工具生效。多个配置文件中的排除项会合并，因此项目可以在全局列表基础上追加条目，无需重复列出。

对照查看[风险和默认保护措施](/security.html#what-mise-protects-against)。
