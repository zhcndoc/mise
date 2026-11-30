---
layout: home
title: 开发工具、环境变量和任务，一条命令搞定
description: 用一个 mise.toml 安装项目工具、设置环境变量并运行任务，让 shell、编辑器和 CI 使用同一套配置。
socialDescription: 用一份 mise.toml 管理工具、环境变量和任务。

# The custom HomeHero renders the hero. These values supply the llms.txt header.
hero:
  name: mise-en-place
  tagline: 开发工具、环境变量和任务，一站式 CLI
---

<script setup>
import ProjectSwitchDiagram from "./.vitepress/theme/ProjectSwitchDiagram.vue";
import { data as showreel } from "./.vitepress/showreel.data";
</script>

<section class="landing-page" aria-label="mise 概览">
  <div class="landing-section landing-stations">
    <p class="landing-kicker"><span>01</span> 基础功能</p>
    <h2>从工具开始。按需添加。</h2>
    <div class="stations-grid">
      <a class="station pillar-tools" href="/dev-tools/">
        <p class="station-cmd">$ mise use node@24</p>
        <h3>开发工具</h3>
        <p>
          安装 1,000 多种工具，为每个项目指定版本，并在切换目录时自动切换。
        </p>
        <span class="card-link">阅读开发工具指南</span>
      </a>
      <a class="station pillar-env" href="/environments/">
        <p class="station-cmd">$ mise env</p>
        <h3>环境</h3>
        <p>
          进入项目目录时，从 <code>mise.toml</code>、.env 文件和密钥加载环境变量。
        </p>
        <span class="card-link">阅读环境变量指南</span>
      </a>
      <a class="station pillar-tasks" href="/tasks/">
        <p class="station-cmd">$ mise run test</p>
        <h3>任务</h3>
        <p>
          将构建、测试、检查和部署命令与所需工具及环境变量一起定义，并设置依赖关系和并行执行。
        </p>
        <span class="card-link">阅读任务指南</span>
      </a>
      <a class="station pillar-boot" href="/bootstrap.html">
        <p class="station-cmd">$ mise bootstrap</p>
        <h3>引导</h3>
        <p>
          配置整台机器：系统软件包、dotfiles、代码仓库、服务、macOS 默认设置和开发工具。
        </p>
        <span class="card-link">阅读机器初始化指南</span>
      </a>
    </div>
    <p class="landing-note version-files-note">各部分可以独立使用，因此可以从一个工具或一项任务开始。已有 <code>.nvmrc</code> 或 <code>.python-version</code> 的项目可以保留该文件，mise 会在<a href="/dev-tools/versions.html#idiomatic-version-files">启用后读取</a>。</p>
  </div>

  <div class="landing-section landing-switch">
    <p class="landing-kicker"><span>02</span> 日常使用</p>
    <div class="landing-switch-grid">
      <div>
        <h2>切换目录。<em>一切随之而变。</em></h2>
        <p class="landing-lede">
          只需在 shell 中激活一次 mise。之后，进入项目时，其已安装的工具版本会加入你的 <code>PATH</code>，并加载项目的环境变量。离开项目后，mise 会为新目录恢复环境。
        </p>
        <ul class="landing-checklist">
          <li>支持 bash、zsh、fish、Nushell、PowerShell 等 <a href="/shell-setup.html">多种 shell 的激活方式</a></li>
          <li>为不会读取 shell 启动文件的<a href="/ide-integration.html">编辑器</a>和脚本提供 shims</li>
          <li>可在脚本和容器中使用 <code>mise exec</code>，也可在 CI 中使用 <a href="/continuous-integration.html">GitHub Action</a></li>
        </ul>
      </div>
      <ProjectSwitchDiagram />
    </div>
  </div>

  <div class="landing-pantry" aria-label="支持的工具">
    <div class="landing-pantry-inner">
      <div class="pantry-head">
        <p class="landing-kicker"><span>—</span> 工具注册表</p>
        <p class="pantry-stat">1,000+<small>种工具，涵盖 node 到 terraform</small></p>
      </div>
      <div class="landing-tools-list">
        <a href="https://mise-versions.jdx.dev/tools/node">node</a>
        <a href="https://mise-versions.jdx.dev/tools/python">python</a>
        <a href="https://mise-versions.jdx.dev/tools/ruby">ruby</a>
        <a href="https://mise-versions.jdx.dev/tools/go">go</a>
        <a href="https://mise-versions.jdx.dev/tools/rust">rust</a>
        <a href="https://mise-versions.jdx.dev/tools/java">java</a>
        <a href="https://mise-versions.jdx.dev/tools/deno">deno</a>
        <a href="https://mise-versions.jdx.dev/tools/bun">bun</a>
        <a href="https://mise-versions.jdx.dev/tools/terraform">terraform</a>
        <a href="https://mise-versions.jdx.dev/tools/kubectl">kubectl</a>
        <a href="https://mise-versions.jdx.dev/tools/zig">zig</a>
        <a href="https://mise-versions.jdx.dev/tools/swift">swift</a>
        <a href="https://mise-versions.jdx.dev/tools/php">php</a>
        <a href="https://mise-versions.jdx.dev/tools/elixir">elixir</a>
        <a href="https://mise-versions.jdx.dev/tools/erlang">erlang</a>
        <a href="https://mise-versions.jdx.dev/tools/dotnet">dotnet</a>
        <a href="https://mise-versions.jdx.dev/tools/pnpm">pnpm</a>
        <a href="https://mise-versions.jdx.dev/tools/uv">uv</a>
        <a href="https://mise-versions.jdx.dev/tools/awscli">awscli</a>
        <a href="https://mise-versions.jdx.dev/tools/gh">gh</a>
        <a href="https://mise-versions.jdx.dev/tools/jq">jq</a>
        <a href="https://mise-versions.jdx.dev/tools/ripgrep">ripgrep</a>
        <a class="more" href="/registry.html">浏览注册表</a>
      </div>
      <p class="pantry-backends">
        支持来自
        <a href="/dev-tools/backends/packslip.html">packslip</a>,
        <a href="/dev-tools/backends/aqua.html">aqua</a>,
        <a href="/dev-tools/backends/github.html">GitHub releases</a>,
        <a href="/dev-tools/backends/cargo.html">cargo</a>,
        <a href="/dev-tools/backends/npm.html">npm</a>,
        <a href="/dev-tools/backends/pypi.html">PyPI</a>,
        <a href="/dev-tools/backends/go.html">go</a>,
        <a href="/dev-tools/backends/gem.html">gem</a>,
        <a href="/dev-tools/backends/http.html">http</a>,
        <a href="/dev-tools/backends/vfox.html">vfox</a>，以及
        <a href="/dev-tools/backends/">更多后端</a>。
      </p>
    </div>
  </div>

  <div class="landing-section landing-lock">
    <div class="landing-lock-grid">
      <figure class="landing-terminal lock-card" aria-label="mise.lock 文件节选">
        <div class="terminal-bar"><span>mise.lock</span><span>由 mise lock 生成</span></div>
        <div class="terminal-lines">
          <div><span class="key">[[tools.node]]</span></div>
          <div>version = <span class="ok">"24.21.0"</span></div>
          <div>backend = <span class="ok">"core:node"</span></div>
          <div>&nbsp;</div>
          <div><span class="key">[tools.node."platforms.linux-x64"]</span></div>
          <div>checksum = <span class="ok">"sha256:6e1db87ef58b…"</span></div>
          <div>url = <span class="ok">"https://nodejs.org/dist/v24.21.0/node-v24.21.0-linux-x64.tar.gz"</span></div>
          <div>&nbsp;</div>
          <div><span class="key">[tools.node."platforms.macos-arm64"]</span></div>
          <div>checksum = <span class="ok">"sha256:bed7eea5325e…"</span></div>
          <div>url = <span class="ok">"https://nodejs.org/dist/v24.21.0/node-v24.21.0-darwin-arm64.tar.gz"</span></div>
        </div>
      </figure>
      <div>
        <h2>锁定并验证安装内容</h2>
        <p class="landing-lede">
          <code>mise.toml</code> 中的 <code>node = "24"</code> 是版本请求。<code>mise lock</code> 会解析该请求，并将确切版本及各锁定平台的下载 URL 和校验和写入 <code>mise.lock</code>。提交该文件后，<code>mise install --locked</code> 会严格按记录安装。
        </p>
        <ul class="landing-checklist">
          <li><a href="/security.html#download-verification">校验和、签名和构建证明</a>由工具发布、mise 直接验证，无需安装 <code>gpg</code> 或 <code>cosign</code></li>
          <li><a href="/security.html#minimum-release-age">最低发布时长</a>：对于提供发布日期的后端，mise 为 <code>node@24</code> 等前缀或为 <code>latest</code> 选择版本时，默认跳过过去 24 小时发布的版本</li>
          <li><a href="/security.html#configuration-trust">配置文件信任</a>：在 CI 之外，能执行代码的配置只有在授予信任后才会加载。可以通过提示确认，或在项目中运行 <code>mise install</code>、<code>mise run</code> 等命令来授予信任</li>
        </ul>
        <p class="landing-note"><a href="/dev-tools/mise-lock.html">阅读锁文件指南</a>或<a href="/security.html">安全概览</a>。</p>
      </div>
    </div>
  </div>

  <div class="landing-section landing-machine">
    <div class="landing-machine-grid">
      <div>
        <h2>用 mise bootstrap 初始化机器</h2>
        <p class="landing-lede">
          声明机器需要的软件包、代码仓库、dotfiles 和服务，再使用 <code>mise bootstrap</code> 应用。这些是机器级配置，通常放在全局配置或你自己的仓库中。
        </p>
        <ul class="landing-checklist">
          <li><a href="/bootstrap/packages/">软件包</a>，支持 apt、dnf、pacman、Homebrew、scoop、winget 等包管理器</li>
          <li><a href="/dotfiles.html">Dotfiles</a> 可原位跟踪并回滚历史，也可通过符号链接、副本和模板部署</li>
          <li><a href="/bootstrap/remote.html">远程主机</a>可通过 SSH 使用 <code>mise bootstrap remote</code> 初始化</li>
        </ul>
        <p class="landing-note">从存放 <code>mise.toml</code> 的仓库初始化新机器：</p>
        <div class="landing-inline-cmd"><code>mise bootstrap --from git@github.com:you/dotfiles.git</code></div>
        <p class="landing-note"><a href="/bootstrap.html">阅读机器初始化指南</a>或 <a href="/dotfiles.html">dotfiles 指南</a>。</p>
      </div>
      <figure class="bootstrap-diagram" aria-label="mise bootstrap 将一个配置应用于软件包、代码仓库、dotfiles 和服务">
        <div class="bootstrap-source">
          <span class="bootstrap-label">声明机器配置</span>
          <strong>mise.toml</strong>
          <code>[bootstrap.packages]<br>[bootstrap.repos]<br>[dotfiles]<br>[bootstrap.services]</code>
        </div>
        <div class="bootstrap-connector"><span aria-hidden="true">↓</span> <code>mise bootstrap</code></div>
        <div class="bootstrap-resources">
          <div><strong>软件包</strong><span>brew · apt · scoop · winget · choco</span></div>
          <div><strong>代码仓库</strong><span>项目检出目录</span></div>
          <div><strong>Dotfiles</strong><span>跟踪 · 链接 · 模板</span></div>
          <div><strong>服务</strong><span>后台进程</span></div>
        </div>
        <figcaption>运行 <code>mise bootstrap --dry-run</code> 可在应用前预览变更。</figcaption>
      </figure>
    </div>
  </div>

  <div class="landing-section landing-recipe">
    <p class="landing-kicker"><span>04</span> 快速开始</p>
    <h2>运行你的第一个项目任务。</h2>
    <ol class="recipe">
      <li class="recipe-row">
        <div class="recipe-text">
          <span class="recipe-num">第 1 步</span>
          <h3>安装 mise</h3>
          <p>在 macOS 或 Linux 上运行安装程序。它会将 mise 安装到 <code>~/.local/bin</code>；如果该目录不在 <code>PATH</code> 中，请在接下来的两步中使用 <code>~/.local/bin/mise</code>。在 Windows 上，请在 PowerShell 中运行 <code>irm https://mise.run/powershell | iex</code>。其他安装方式请参阅<a href="/installing-mise.html">安装 mise</a>。</p>
        </div>
        <div class="recipe-code terminal-lines">
          <div><span class="prompt">$</span> curl -fsSL https://mise.run | sh</div>
          <div><span class="prompt">$</span> ~/.local/bin/mise --version</div>
        </div>
      </li>
      <li class="recipe-row">
        <div class="recipe-text">
          <span class="recipe-num">第 2 步</span>
          <h3>试用工具</h3>
          <p><code>mise exec</code> 会在需要时安装 Node.js 24，并使用它运行一条命令，不会改动 shell 或配置文件。</p>
        </div>
        <div class="recipe-code terminal-lines">
          <div><span class="prompt">$</span> mise exec node@24 -- node --version</div>
          <div>v24.x.x</div>
        </div>
      </li>
      <li class="recipe-row">
        <div class="recipe-text">
          <span class="recipe-num">第 3 步</span>
          <h3>配置项目</h3>
          <p>这些命令会将 <code>[tools]</code>、<code>[env]</code> 和 <code>[tasks.hello]</code> 写入项目的 <code>mise.toml</code>。任务会使用项目指定的 Node.js 和 <code>NODE_ENV</code> 运行。提交 <code>mise.toml</code>，让团队成员和 CI 使用相同配置。</p>
        </div>
        <div class="recipe-code terminal-lines">
          <div><span class="prompt">$</span> mkdir my-project &amp;&amp; cd my-project</div>
          <div><span class="prompt">$</span> mise use node@24</div>
          <div><span class="dim">mise ~/my-project/mise.toml tools: node@24.x.x</span></div>
          <div><span class="prompt">$</span> mise set NODE_ENV=development</div>
          <div><span class="prompt">$</span> mise tasks add hello -- node -p process.env.NODE_ENV</div>
          <div><span class="prompt">$</span> mise run hello</div>
          <div><span class="dim">[hello] $ node -p process.env.NODE_ENV</span></div>
          <div>development</div>
        </div>
      </li>
      <li class="recipe-row">
        <div class="recipe-text">
          <span class="recipe-num">第 4 步（可选）</span>
          <h3>在 shell 中激活 mise</h3>
          <p>激活后，进入项目时项目所需的工具和环境变量会自动载入 shell，因此无需 <code>mise exec</code> 也能运行 <code>node</code>。按所用 shell 运行一次对应命令，然后打开新的 shell。PowerShell、Nushell 等的设置方式请参阅 <a href="/shell-setup.html">shell 配置</a>。</p>
        </div>
        <div class="recipe-code terminal-lines">
          <div><span class="dim"># bash</span></div>
          <div><span class="prompt">$</span> echo 'eval "$(~/.local/bin/mise activate bash)"' &gt;&gt; ~/.bashrc</div>
          <div><span class="dim"># zsh</span></div>
          <div><span class="prompt">$</span> echo 'eval "$(~/.local/bin/mise activate zsh)"' &gt;&gt; "${ZDOTDIR:-$HOME}/.zshrc"</div>
          <div><span class="dim"># fish</span></div>
          <div><span class="prompt">$</span> mkdir -p ~/.config/fish</div>
          <div><span class="prompt">$</span> echo '~/.local/bin/mise activate fish | source' &gt;&gt; ~/.config/fish/config.fish</div>
        </div>
      </li>
    </ol>
  </div>

  <div class="landing-section landing-next">
    <h2>将 mise 用于现有工作流程</h2>
    <div class="next-grid">
      <a href="/walkthrough.html">
        <h3>现有项目</h3>
        <p>为已有版本文件、脚本和 CI 的仓库引入 mise。</p>
      </a>
      <a href="/continuous-integration.html">
        <h3>持续集成</h3>
        <p>在 GitHub Actions、GitLab CI 等 CI 系统中安装相同的工具并运行相同的任务。</p>
      </a>
      <a href="/ide-integration.html">
        <h3>编辑器与 IDE</h3>
        <p>让编辑器访问项目的工具和环境变量。</p>
      </a>
      <a href="/agents.html">
        <h3>编程智能体</h3>
        <p>让智能体查找并运行项目的工具和任务。</p>
      </a>
      <a href="/environments/secrets/">
        <h3>密钥</h3>
        <p>将密文放在配置旁，在加载环境时解密。</p>
      </a>
      <a href="/tasks/monorepo.html">
        <h3>Monorepo</h3>
        <p>为各软件包声明专用工具和任务，并在整个仓库中运行它们。</p>
      </a>
    </div>
  </div>

  <div class="landing-cta">
    <p class="landing-kicker"><span>—</span> 安装 mise</p>
    <h2>出发，配好你的开发环境。</h2>
    <div class="landing-mini-install"><code>curl -fsSL https://mise.run | sh</code></div>
    <div class="landing-links">
      <a href="/getting-started.html">快速开始</a>
      <a :href="showreel ? '/#showreel' : '/demo.html'">观看演示</a>
      <a href="https://github.com/jdx/mise">GitHub</a>
    </div>
  </div>

  <a class="landing-special landing-related" href="https://mr-boxington.jdx.dev/" aria-label="试用 Mr Boxington">
    <div>
      <p class="landing-kicker"><span>—</span> 相关项目</p>
      <h2>用 Mr Boxington 共享 Cargo 构建缓存</h2>
      <p>让每个 Cargo 检出目录在本地和 CI 中共用一个自动清理的编译缓存。</p>
    </div>
    <span class="card-link">mr-boxington.jdx.dev</span>
  </a>
</section>
