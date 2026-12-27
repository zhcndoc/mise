# 社交预览 {#social-previews}

文档构建会根据每个页面的标题和 mise 现有的 logo，以及一条简短副标题，为每个页面生成一张 1200×630 的 PNG 图片。主页使用产品宣传标题。图片通过 resvg 在本地渲染，并使用随附的采用 OFL 许可的 Space Grotesk 字体；无需渲染服务或系统字体。图片 URL 包含最终 PNG 字节内容的哈希值，因此标题、图稿、字体和渲染器发生变化时都会生成新的 URL。

每个 Markdown 页面都必须在 frontmatter 中提供非空字符串 `description`。缺失、为空或非字符串的描述会使文档构建失败，并显示页面路径。不会自动回退到页面正文或网站描述。CLI 生成会根据命令帮助写入此字段，CLI 索引使用专用摘要；不要手动编辑生成的 CLI 页面。VitePress 内置的 404 页面使用其内置描述，并继续标记为 noindex。

必需的 `description` 会提供 HTML、Open Graph、Twitter 和结构化元数据。当图片需要更短的编辑性副标题时，可设置可选的 `socialDescription`，例如：

```yaml
description: Install tools from signed release manifests with mise.
socialDescription: Signed releases and verified downloads.
```

副标题限制为大约 100 个字符和两行测量行。标题最多使用三行，必要时会缩小并截断。标题和副标题都拥有独立于 logo 和页脚的预留空间。即使提供了 `socialDescription`，空的页面摘要也会使构建失败。

`docs:build` 会测试文本换行和 PNG 渲染，然后检查构建后的 HTML，确认其 Open Graph／Twitter 元数据与每个页面标题和副标题所对应的预期图片相匹配。检查还涵盖描述一致性、规范 URL、图片类型和尺寸，以及错误页面的 noindex 指令。回归测试会拒绝图片错配和空 alt 文本。编辑 `social-images.mjs` 可调整颜色或布局。

## 将 showreel 用作 og:video {#the-showreel-as-ogvideo}

When the build has a rendered showreel (`mise run docs:showreel`, which the
docs deploy runs), the homepage is an Open Graph `video.other` and offers the
60 fps `showreel.mp4` as `og:video`, with a `?v=` content hash, for link
previews that play video. X ignores `og:video` and keeps the large image
card. Every other page, and the homepage in a build without a render, is a
`website` with no video tags, so `og:type` is set per page in `transformHead`
rather than in the site-wide head. The built-page check also requires the
homepage player to start on the deployed video and poster, the 120 fps file
to be the one the player's script switches to, and "Watch video tour" to link
`/#showreel` only when the player is there.
