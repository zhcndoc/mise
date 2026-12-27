---
layout: home
title: 开发工具、环境变量和任务，一站式 CLI
description: 用一个 mise.toml 安装项目工具、设置环境变量并运行任务，让 shell、编辑器和 CI 使用同一套配置。
socialDescription: 用一份 mise.toml 管理工具、环境变量和任务。

# The custom HomeHero renders the hero. These values supply the llms.txt header.
hero:
  name: mise-en-place
  tagline: 开发工具、环境变量和任务，一站式 CLI
---

<script setup>
import ProjectSwitchDiagram from "./.vitepress/theme/ProjectSwitchDiagram.vue";
</script>

<section class="landing-page" aria-label="mise overview">
  <div class="landing-row">
    <div>
<p class="landing-kicker">GitHub · 实验性</p>
<h2>让 mise 发起更新拉取请求</h2>
<p>及时更新工具、软件包、GitHub Actions 和 Docker 镜像。在 <code>mise.toml</code> 中设置策略，先在本地预览更新分组，再由定时工作流发起拉取请求，供团队审查。</p>
<a class="landing-link" href="/dev-tools/upgrade-prs.html">预览首次更新 →</a>
    </div>
    <section class="landing-update" aria-label="Example pull request">
      <div class="update-branch">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="4" cy="4" r="2"/><circle cx="4" cy="16" r="2"/><circle cx="16" cy="16" r="2"/>
          <path d="M4 6v8m12 0V7a3 3 0 0 0-3-3H9m3-3L9 4l3 3"/>
        </svg>
        mise/upgrade-tools
      </div>
<h3>升级 2 个工具</h3>
      <dl>
        <div><dt>node</dt><dd>24.10.0 <span>→</span> <strong>24.11.0</strong></dd></div>
        <div><dt>ruff</dt><dd>0.14.0 <span>→</span> <strong>0.14.2</strong></dd></div>
      </dl>
<a class="landing-link" href="/dev-tools/update-migration.html">从 Renovate 迁移 →</a>
    </section>
  </div>

  <div class="landing-row">
    <div>
<p class="landing-kicker">工具注册表</p>
<h2>从 1,000 多种工具中选择</h2>
<p>从 <code>mise use node@24</code> 开始。再加入项目需要的 Python、Terraform 或其他工具。你也可以直接从 <a href="/dev-tools/backends/github.html">GitHub 发行版</a>、<a href="/dev-tools/backends/npm.html">npm</a>、<a href="/dev-tools/backends/cargo.html">Cargo</a> 和<a href="/dev-tools/backends/">其他来源</a>安装工具。</p>
<a class="landing-link" href="/registry.html">浏览注册表 →</a>
    </div>
    <section class="landing-nix" aria-labelledby="nix-heading">
<p class="landing-kicker">实验性 · 由 <a href="https://github.com/jdx/jdix">jdix</a> 提供支持</p>
<h3 id="nix-heading">无需安装 Nix 即可使用 nixpkgs</h3>
<p>在 Linux x64 或 Apple Silicon 上试用 <code>jq</code>。mise 将软件包放在主目录中，无需守护进程或 root 权限。</p>
      <code class="nix-command">MISE_EXPERIMENTAL=1 mise exec nix:jq -- jq --version</code>
<a class="landing-link" href="/dev-tools/backends/nix.html">探索 nixpkgs 和 Flake →</a>
    </section>
  </div>

  <div class="landing-row">
    <div>
<p class="landing-kicker">Shell 激活</p>
<h2>使用 <code>cd</code> 切换项目</h2>
<p>一个应用需要 Node 22，另一个需要 Node 24。<a href="/shell-setup.html">激活 mise</a> 并安装这两个版本后，切换目录时 Shell 会选用对应的版本，环境变量也会随之更新。</p>
<p>已有 <code>.nvmrc</code> 或 <code>.python-version</code>？<a href="/dev-tools/versions.html#idiomatic-version-files">可以继续使用</a>。</p>
<a class="landing-link" href="/concepts/explore.html">了解 mise 如何选择版本 →</a>
    </div>
    <ProjectSwitchDiagram />
  </div>

  <div class="landing-row">
    <div>
<p class="landing-kicker">从本机到 CI</p>
<h2>共享你的设置</h2>
<p>提交 <code>mise.toml</code>，让团队成员在新检出的副本中安装工具并运行测试。添加<a href="/dev-tools/mise-lock.html">锁文件</a>，可以在不同平台固定确切的版本并<a href="/security/verification.html#download-verification">验证下载内容</a>。</p>
<a class="landing-link" href="/learn/run.html">构建你的第一个项目 →</a>
    </div>
    <nav class="landing-paths" aria-label="More guides">
<a href="/learn/join.html">加入现有项目</a>
<a href="/learn/migrate.html">从其他工具迁移</a>
<a href="/ide-integration.html">连接编辑器</a>
<a href="/continuous-integration.html">在 CI 中运行任务</a>
<a href="/dotfiles.html">管理点文件</a>
<a href="/mise-cookbook/">在示例集中查找用法</a>
    </nav>
  </div>

  <div class="landing-end">
<p>开源 · 采用 MIT 许可证 · <a href="https://github.com/jdx/mise">GitHub</a></p>
<a href="/demo.html">阅读终端演示记录 →</a>
<a href="https://mr-boxington.jdx.dev/">使用 Mr Boxington 共享 Cargo 构建 ↗</a>
  </div>
</section>
