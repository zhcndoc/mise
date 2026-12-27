<script setup lang="ts">
import TomlTokens from "./toml-tokens.vue";
import { computed, ref, watch } from "vue";
import {
  platforms,
  projectConfig,
  runtimes,
  shells,
  type Shell,
} from "./setup-plan";
import { playgroundUrl } from "./playground-url";
import { copyText } from "./clipboard";

const platform = ref<keyof typeof platforms>("macOS");
const shell = ref<Shell>("Zsh");
const selected = ref(["node"]);
watch(platform, (os) => {
  shell.value = platforms[os][0];
});
const windows = computed(() => platform.value === "Windows");
const config = computed(() => projectConfig(selected.value));
const steps = computed(() => [
  {
    title: "安装 mise",
    body: windows.value
      ? "irm https://mise.run/powershell | iex"
      : "curl -fsSL https://mise.run | sh",
    note: windows.value
      ? "打开新的 PowerShell 窗口，以便从 PATH 找到 mise。"
      : "安装程序会将 mise 放在 ~/.local/bin。",
  },
  {
    title: "激活 " + shell.value,
    body: shells[shell.value].activate,
    note:
      "将这一行添加到 " +
      shells[shell.value].profile +
      "，再打开新的 Shell。只需添加一次。" +
      (shell.value === "Bash" && platform.value === "macOS"
        ? " 如果是登录 Shell，请确认 ~/.bash_profile 会加载 ~/.bashrc。"
        : ""),
  },
  {
    title: "保存 mise.toml",
    body: config.value,
    note: "从空项目目录开始。如果已有配置，请保留它并合入所需的条目。",
  },
  {
    title: "检查工具",
    body: "mise install\nmise run versions",
    note: "收到信任提示时，请先审阅文件。每个工具都应该打印其版本。首次安装可能需要几分钟。",
  },
]);
const message = ref("");
watch(steps, () => {
  message.value = "";
});
async function copy(body: string) {
  const ok = await copyText(body);
  message.value = ok ? body : "failed";
}
</script>

<template>
  <div class="planner">
    <div class="choices">
      <label
        >操作系统<select v-model="platform">
          <option v-for="(_, os) in platforms" :key="os">{{ os }}</option>
        </select></label
      >
      <label
        >Shell<select v-model="shell">
          <option v-for="s in platforms[platform]" :key="s">{{ s }}</option>
        </select></label
      >
      <fieldset>
        <legend>语言</legend>
        <label v-for="runtime in runtimes" :key="runtime.tool">
          <input type="checkbox" v-model="selected" :value="runtime.tool" />
          {{ runtime.name }}</label
        >
      </fieldset>
    </div>
    <p v-if="!config" role="status">
      请至少选择一种项目语言。
    </p>
    <ol v-else>
      <li v-for="step in steps" :key="step.title">
        <div class="bar">
          <strong>{{ step.title }}</strong>
          <button
            type="button"
            @click="copy(step.body)"
            :aria-label="'复制步骤：' + step.title"
          >
            {{ message === step.body ? "已复制" : "复制" }}
          </button>
        </div>
        <p>{{ step.note }}</p>
        <pre><code><TomlTokens v-if="step.body===config" :code="config" /><template v-else>{{step.body}}</template></code></pre>
        <div v-if="step.body === config" class="links">
          <a
            download="mise.toml"
            :href="
              'data:text/plain;charset=utf-8,' + encodeURIComponent(config)
            "
            >↓ 下载 mise.toml</a
          >
          <a :href="playgroundUrl(config)">在交互试验场中编辑 →</a>
        </div>
      </li>
    </ol>
    <p v-if="message === 'failed'" role="status">
      请选中文本并手动复制。
    </p>
  </div>
</template>
<style scoped>
.choices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  background: var(--vp-c-bg-alt);
  padding: 22px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
}
label,
legend,
.links,
button {
  font-size: 14px;
  font-weight: 650;
}
select {
  appearance: auto;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-border);
  border-radius: 8px;
  padding: 9px;
  margin-top: 6px;
  display: block;
  width: 100%;
}
fieldset {
  grid-column: 1/-1;
  border: none;
  min-width: 0;
  padding: 0;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
legend {
  margin-bottom: 8px;
}
fieldset label {
  display: flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  background: var(--vp-c-bg);
  padding: 6px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
}
fieldset label:has(:checked) {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  border-color: currentColor;
}
input {
  accent-color: var(--vp-c-brand-1);
}
.planner ol {
  list-style: none;
  counter-reset: step;
  padding: 0;
}
.planner li {
  margin: 0;
  padding: 24px 0 24px 42px;
  position: relative;
  border-bottom: 1px solid var(--vp-c-divider);
}
li::before {
  counter-increment: step;
  content: counter(step);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  position: absolute;
  left: 0;
  border-radius: 50%;
  width: 30px;
  text-align: center;
  font: 600 14px/30px var(--vp-font-family-mono);
}
.bar,
.links {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.bar {
  justify-content: space-between;
  font-size: 18px;
}
button {
  color: var(--vp-c-brand-1);
  padding: 4px 10px;
  background: var(--vp-c-bg-soft);
  border-radius: 6px;
}
button:hover {
  text-decoration: underline;
}
.planner p {
  color: var(--vp-c-text-2);
  font-size: 15px;
  margin: 8px 0;
}
pre {
  background: var(--vp-code-block-bg);
  padding: 14px;
  border-radius: 10px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: 14px/1.7 var(--vp-font-family-mono);
}
.links {
  margin-top: 12px;
}
@media (max-width: 480px) {
  .choices {
    grid-template-columns: 1fr;
  }
  .planner li {
    padding-left: 0;
  }
  .bar {
    padding-left: 40px;
  }
}
</style>
