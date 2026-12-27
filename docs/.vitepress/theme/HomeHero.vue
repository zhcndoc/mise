<script setup lang="ts">
import TomlTokens from "../../components/toml-tokens.vue";
import { computed, onUnmounted, ref } from "vue";
import { copyText } from "../../components/clipboard";
import { playgroundUrl } from "../../components/playground-url";
import { data as showreel } from "../showreel.data";

// Preview builds without MP4s can still link to the published player.
const videoLink = showreel ? "/#showreel" : "https://mise.jdx.dev/#showreel";

const examples = [
  {
    name: "Node.js",
    tool: "node",
    version: "24",
    variable: "NODE_ENV",
    value: "development",
    run: "node -p process.env.NODE_ENV",
  },
  {
    name: "Python",
    tool: "python",
    version: "3.14",
    variable: "PYTHONUSERBASE",
    value: "./.local",
    run: "python -m site --user-base",
  },
  {
    name: "Bun",
    tool: "bun",
    version: "1",
    variable: "PORT",
    value: "3000",
    run: "bun -p Bun.env.PORT",
  },
];
const active = ref(examples[0]);
const lines = computed(() => [
  "[tools]",
  `${active.value.tool} = "${active.value.version}"`,
  "",
  "[env]",
  `${active.value.variable} = "${active.value.value}"`,
  "",
  "[tasks.check]",
  `run = "${active.value.run}"`,
]);
const copyState = ref("复制");
const installCommand = "curl -fsSL https://mise.run | sh";
const installCode = ref<HTMLElement | null>(null);
let copyTimeout: ReturnType<typeof setTimeout> | undefined;

async function copyInstall() {
  const copied = await copyText(installCommand);
  clearTimeout(copyTimeout);
  if (!installCode.value) return;
  if (copied) {
    copyState.value = "已复制！";
    copyTimeout = setTimeout(() => (copyState.value = "复制"), 2500);
  } else {
    const selection = window.getSelection();
    if (selection) {
      installCode.value.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(installCode.value);
      selection.removeAllRanges();
      selection.addRange(range);
      copyState.value = "按 Ctrl/Cmd+C";
    } else {
      copyState.value = "选择以复制";
    }
  }
}
onUnmounted(() => clearTimeout(copyTimeout));
</script>

<template>
  <section class="home-hero" aria-labelledby="home-title">
    <div class="hero-copy">
      <div class="hero-top">
        <p class="hero-name">mise-en-place <span>/meez/</span></p>
        <a href="/mise-en-place.html"
          ><span aria-hidden="true">♫</span> mise run 主题曲视频</a
        >
      </div>
      <h1 id="home-title">
        你的开发环境，<br />
        <em
          >一个文件搞定。<svg aria-hidden="true" viewBox="0 0 330 18" fill="none">
            <path
              d="M4 15C87 2 205 -1 326 10C229 6 99 9 22 17Z"
              fill="currentColor"
            /></svg
        ></em>
      </h1>
      <p class="hero-lede">
        mise 通过一个 <code>mise.toml</code> 安装工具、加载环境变量并运行任务。Shell、编辑器和 CI 均可使用这份配置。
      </p>
      <div class="hero-actions">
        <a class="hero-start" href="/learn/"
          >开始使用 <span aria-hidden="true">→</span></a
        >
        <a :href="videoLink"
          ><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
            <circle
              cx="9"
              cy="9"
              r="8"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            />
            <path d="M7 5.5v7L13 9Z" fill="currentColor" /></svg
          >观看视频演示</a
        >
      </div>
      <div class="hero-install">
        <span aria-hidden="true">$</span>
        <code ref="installCode" tabindex="-1">{{ installCommand }}</code>
        <button
          type="button"
          aria-label="复制 mise 安装命令"
          @click="copyInstall"
        >
          <svg
            v-if="copyState === '复制'"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <rect x="8" y="8" width="13" height="13" rx="2" />
            <path
              d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"
            />
          </svg>
          <span aria-live="polite">{{
            copyState === "复制" ? "" : copyState
          }}</span>
        </button>
      </div>
      <p class="hero-install-note">
        macOS &amp; Linux ·
        <a href="/installing-mise.html#windows">Windows</a> ·
        <a href="/installing-mise.html">所有安装方式</a>
      </p>
    </div>
    <div class="hero-editor">
      <div class="editor-head">
        <span>mise.toml</span>
        <div role="group" aria-label="运行时示例">
          <button
            v-for="example in examples"
            :key="example.tool"
            type="button"
            :aria-pressed="active.tool === example.tool"
            @click="active = example"
          >
            {{ example.name }}
          </button>
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <pre><code><span v-for="(line, i) in lines" :key="i" class="editor-line"><TomlTokens :code="line" />
</span></code></pre>
        <div class="editor-result">
          <code
            ><span aria-hidden="true">$</span> mise run check<br />{{
              active.value
            }}</code
          >
          <a :href="playgroundUrl(lines.join('\n'))"
            >在交互试验场中编辑 <span aria-hidden="true">→</span></a
          >
        </div>
      </div>
    </div>
  </section>
  <nav class="hero-guides" aria-label="mise 管理的内容">
    <a href="/dev-tools/" class="pillar-tools">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5"
        />
      </svg>
      <strong>开发工具</strong>
      按项目固定版本
    </a>
    <a href="/environments/" class="pillar-env">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 7h3m6 0h9M3 17h9m6 0h3" />
        <circle cx="9" cy="7" r="3" />
        <circle cx="15" cy="17" r="3" />
      </svg>
      <strong>环境</strong>
      加载变量和密钥
    </a>
    <a href="/tasks/" class="pillar-tasks">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="4" width="20" height="16" rx="3" />
        <path d="m6 9 3 3-3 3m6 0h5" />
      </svg>
      <strong>任务</strong>
      并行运行命令
    </a>
    <a href="/bootstrap.html" class="pillar-boot">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <path d="M12 17v4m-5 0h10M9 10l2 2 4-4" />
      </svg>
      <strong>初始化</strong>
      设置新机器
    </a>
  </nav>
</template>
