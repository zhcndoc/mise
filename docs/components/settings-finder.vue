<script setup>
import TomlTokens from "./toml-tokens.vue";
import { computed, ref, watch } from "vue";
import { data } from "../settings.data";
import { copyText } from "./clipboard";

const all = data.flatMap((item) => (item.type ? [item] : item.settings));
const query = ref("");
const scope = ref("");
const limit = ref(10);
const copied = ref("");
const normalize = (s) => s.toLowerCase().replace(/[_\.\s-]+/g, " ");
const index = all.map((setting) => ({
  setting,
  name: normalize(setting.key),
  env: normalize(setting.env ?? ""),
  text: normalize(
    setting.key +
      " " +
      (setting.env ?? "") +
      " " +
      setting.description.replace(/<[^>]+>/g, " "),
  ),
}));
const active = computed(() => query.value.trim() || scope.value);
const results = computed(() => {
  const term = normalize(query.value.trim());
  const words = term.split(" ");
  function rank(item) {
    if (item.name === term || item.env === term) return 0;
    return item.name.startsWith(term) || item.env.startsWith(term) ? 1 : 2;
  }
  return index
    .filter(({ setting, text }) => {
      if (scope.value && setting.location !== scope.value) return false;
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => rank(a) - rank(b))
    .map((item) => item.setting);
});
watch([query, scope], () => {
  limit.value = 10;
  copied.value = "";
});
async function copy(text) {
  copied.value = (await copyText(text)) ? text : "failed";
}
</script>
<template>
  <section class="finder" aria-label="查找设置">
    <div class="controls">
      <label
        >查找设置
        <input
          type="search"
          v-model="query"
          placeholder="名称、MISE_* 变量或关键词"
        />
      </label>
      <label
        >设置位置
        <select v-model="scope">
          <option value="">全部设置</option>
          <option value="project">项目或全局</option>
          <option value="global">仅全局</option>
          <option value="rc">.miserc.toml</option>
          <option value="env">仅环境变量</option>
        </select></label
      >
    </div>
    <div v-if="!active" class="row">
      Try
      <button
        type="button"
        v-for="term in ['MISE_NODE_COMPILE', 'jobs', 'cache']"
        :key="term"
        @click="query = term"
      >
        {{ term }}
      </button>
    </div>
    <template v-else>
      <div class="row">
        <span role="status"
          >{{ results.length }} of {{ all.length }} settings</span
        >
        <button
          type="button"
          @click="
            query = '';
            scope = '';
          "
        >
          Clear
        </button>
      </div>
      <p v-if="!results.length">
        试用更短的名称或选择其他位置。
      </p>
      <article v-for="item in results.slice(0, limit)" :key="item.key">
        <div class="row">
          <a :href="'#' + item.key"><code>{{ item.key }}</code> ↓</a>
          <span v-for="badge in item.badges" :key="badge.text">{{
            badge.text
          }}</span>
          <span v-if="item.deprecated">已弃用</span>
          <span v-if="item.experimental">实验性</span>
        </div>
        <p v-html="item.description"></p>
        <div class="row">
          <span>{{ item.type }}</span
          ><span>默认值 <span v-html="item.default"></span></span>
        </div>
        <div class="row" v-if="item.env">
          <code>{{ item.env }}</code>
          <button type="button" @click="copy(item.env)">
            {{ copied === item.env ? "已复制" : "复制变量名" }}
          </button>
        </div>
        <template v-if="item.snippet">
          <div class="row">
            <span
              >{{
                item.location === "rc"
                  ? ".miserc.toml"
                  : item.location === "global"
                    ? "全局配置"
                    : "项目或全局配置"
              }}
              · example</span
            >
            <button type="button" @click="copy(item.snippet)">
              {{ copied === item.snippet ? "已复制" : "复制 TOML" }}
            </button>
          </div>
          <pre><code><TomlTokens :code="item.snippet" /></code></pre>
        </template>
      </article>
      <button v-if="results.length > limit" type="button" @click="limit += 10">
        显示更多设置 ↓
      </button>
      <p v-if="copied === 'failed'" role="status">
        请选中文本并手动复制。
      </p>
    </template>
  </section>
</template>
<style scoped>
.finder {
  margin: 24px 0;
  background: var(--vp-c-bg-alt);
  border: 1px solid var(--vp-c-divider);
  padding: 20px;
  border-radius: 14px;
  font-size: 14px;
}
.controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 14px;
}
label {
  font-weight: 650;
}
input,
select {
  display: block;
  margin-top: 6px;
  padding: 9px 12px;
  border: 1px solid var(--vp-c-border);
  background: var(--vp-c-bg);
  width: 100%;
  border-radius: 8px;
  appearance: auto;
  font-weight: 450;
}
.row {
  display: flex;
  gap: 4px 12px;
  align-items: center;
  flex-wrap: wrap;
  margin-top: 10px;
  color: var(--vp-c-text-2);
  overflow-wrap: anywhere;
}
button {
  font-weight: 650;
  color: var(--vp-c-brand-1);
  padding: 5px 0;
}
button:hover {
  text-decoration: underline;
}
article {
  padding: 6px 0 18px;
  border-top: 1px solid var(--vp-c-divider);
  margin-top: 12px;
}
article a {
  font-size: 17px;
}
.finder p {
  margin: 8px 0;
}
pre {
  font: 13px/1.65 var(--vp-font-family-mono);
  background: var(--vp-c-bg);
  padding: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border-radius: 8px;
}
@media (max-width: 600px) {
  .controls {
    grid-template-columns: 1fr;
  }
  .finder {
    padding: 14px;
  }
}
</style>
