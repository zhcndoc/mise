<script setup lang="ts">
import { computed, ref } from "vue";
import { runtimes } from "./setup-plan";
type Step = {
  question: string;
  command?: string;
  choices?: Record<string, string>;
  link?: string;
};

const choices = [
  ...runtimes,
  { name: "Ruby", check: "ruby --version" },
  { name: "Java", check: "java -version" },
  { name: "Bun", check: "bun --version" },
  { name: "Deno", check: "deno --version" },
];
const runtime = ref(choices[0]);
const steps = computed<Record<string, Step>>(() => {
  const { name, check } = runtime.value;
  const bin = check.split(" ")[0];
  return {
    start: {
      question: "遇到了什么问题？",
      choices: {
        [`${name} 版本错误或缺失`]: "selection",
        "配置与预期不符": "config",
        "Shell 激活": "activation",
        "仅在 CI 中失败": "ci",
        "安装失败": "install",
        "任务缺失或失败": "task",
      },
    },
    selection: {
      question: `${name} 行显示的请求和来源是否符合预期？`,
      command: "mise ls --current",
      choices: {
        "是": "exec",
        "文件不符或缺少该行": "config",
        "标记为缺失": "missing",
      },
    },
    config: {
      question: "mise 在此目录加载了哪些文件？",
      command: "mise config",
      choices: {
        "只有父目录或全局配置": "directory",
        "存在意外的覆盖设置": "override",
        "没有显示版本文件": "idiomatic",
        "项目未受信任": "trust",
      },
    },
    directory: {
      question:
        "进入项目目录后重试。在 monorepo 中，请比较根目录和实际运行命令的软件包目录。",
      command: "mise ls --current",
      link: "/configuration.html",
    },
    override: {
      question:
        "将来源列与 mise.local.toml 和专用于各环境的文件对照。编辑共享配置前，请先检查 MISE_ENV 和 -E 标志。",
      command: "mise ls --current",
      link: "/concepts/explore.html",
    },
    idiomatic: {
      question:
        "确认工具是否支持这个文件，以及全局设置中是否已启用它。",
      command: "mise settings idiomatic_version_file_enable_tools",
      link: "/dev-tools/versions.html#idiomatic-version-files",
    },
    trust: {
      question:
        "信任目录之前，请先阅读项目配置和脚本。仅当信任其来源时才继续。",
      link: "/cli/trust.html",
    },
    missing: {
      question: `审阅项目后安装选中的工具，再检查 ${name} 所在的行。`,
      command: "mise install",
      link: "/errors.html#missing",
    },
    exec: {
      question: `通过 mise 运行 ${name} 时，打印的是预期版本吗？`,
      command: `mise exec -- ${check}`,
      choices: { "是": "direct", "否": "binary", "安装报错": "install" },
    },
    binary: {
      question: `查看 ${bin} 来自哪一份安装，并将它的路径与列表中显示的版本和来源对照。`,
      command: `mise which ${bin}`,
      link: "/troubleshooting.html#the-wrong-version-of-a-tool-is-being-used",
    },
    direct: {
      question: "直接运行的版本是否相同？",
      command: check,
      choices: {
        "否": "activation",
        "是，只有编辑器中失败": "editor",
        "是，只有 CI 中失败": "ci",
        "是，现在可以正常运行": "done",
      },
    },
    activation: {
      question: "mise doctor 是否报告当前 Shell 已激活或使用 Shim？",
      command: "mise doctor",
      choices: {
        "是": "shell",
        "否": "profile",
        "只有编辑器中失败": "editor",
      },
    },
    profile: {
      question:
        "将激活语句加入 Shell 启动文件并打开新终端，然后在项目目录再次检查。",
      command: "mise doctor",
      link: "/learn/setup.html",
    },
    shell: {
      question:
        "查看 Shell 具体执行的命令，包括别名，并与 mise 构造的 PATH 比较。",
      command: `# Bash, Zsh or Fish\ntype -a ${bin}\n# PowerShell\nGet-Command ${bin} -All\n# Compare with mise\nmise doctor path --full`,
      link: "#activation",
    },
    editor: {
      question:
        "检查解释器路径，并在更改 PATH 后重启编辑器。",
      link: "/ide-integration.html",
    },
    ci: {
      question:
        "在失败的步骤中检出仓库后运行此命令。执行器报告了什么？",
      command: "mise ls --current",
      choices: {
        "配置或版本错误": "config",
        "缺少工具": "ciInstall",
        "锁定安装失败": "ciLock",
        "版本正确，但可执行文件不对": "ciPath",
      },
    },
    ciLock: {
      question:
        "确认已提交的锁文件涵盖执行器的操作系统和架构。在受信任的检出副本中更新锁文件，并审查差异。",
      command: "mise lock --check",
      link: "/dev-tools/lock-ci.html#checking-the-lockfile",
    },
    ciInstall: {
      question:
        "检出后在任务的工作目录安装工具。如果项目提交了锁文件，请使用 mise install --locked。",
      command: "mise install",
      link: "/continuous-integration.html",
    },
    ciPath: {
      question:
        "CI 的 Shell 通常跳过启动文件，请在同一工作目录中通过 mise 运行命令，或直接使用任务。",
      command: `mise exec -- ${check}`,
      link: "/continuous-integration.html",
    },
    done: {
      question:
        "两个命令的结果一致。请在最初出现问题的目录中再次检查。",
      link: "/troubleshooting.html",
    },
    install: {
      question: "最先出现的是哪个错误？",
      choices: {
        "锁文件缺少条目": "lock",
        "401 或 403": "http",
        "校验和不匹配": "checksum",
        "其他": "log",
      },
    },
    lock: {
      question:
        "重新生成前，先检查 mise.lock 中的平台和版本。",
      link: "/errors.html#not-in-lockfile",
    },
    http: {
      question:
        "检查下载主机、频率限制和凭据。避免在日志中输出令牌。",
      link: "/dev-tools/github-tokens.html",
    },
    checksum: {
      question:
        "停止安装，先验证制品来源，再信任新的校验和。",
      link: "/errors.html#checksum-mismatch",
    },
    log: {
      question:
        "在详细输出中查找安装程序的首个错误。分享前先在本地审阅日志。",
      command: "mise install --verbose",
      link: "/errors.html#failed-to-install",
    },
    task: {
      question: "该项目是否列出了这项任务？",
      command: "mise tasks ls",
      choices: {
        "有，但任务失败": "failure",
        "仅列出了其他名称": "monorepo",
        "否": "discovery",
      },
    },
    failure: {
      question:
        "检查任务的命令和依赖。将 test 换成实际的任务名。",
      command: "mise tasks info test",
      link: "/errors.html#command-failed",
    },
    monorepo: {
      question:
        "查找 //path:task 形式的限定名称，然后从根目录运行。",
      command: "mise tasks --all",
      link: "/tasks/monorepo.html",
    },
    discovery: {
      question:
        "检查加载了哪些配置文件，以及在哪里定义了该任务。",
      command: "mise config",
      link: "/errors.html#task-not-found",
    },
  };
});
const history = ref(["start"]);
const step = computed(() => steps.value[history.value.at(-1)!]);
</script>
<template>
  <section class="diagnosis" aria-live="polite">
    <label
      >运行时
      <select v-model="runtime" @change="history = ['start']">
        <option v-for="r in choices" :value="r" :key="r.name">
          {{ r.name }}
        </option>
      </select>
    </label>
    <strong>{{ step.question }}</strong>
    <code v-if="step.command">{{ step.command }}</code>
    <div class="choices">
      <button
        v-for="(next, label) in step.choices"
        :key="label"
        type="button"
        @click="history.push(next)"
      >
        {{ label }} →
      </button>
      <a v-if="step.link" :href="step.link">查看详细步骤 →</a>
    </div>
    <div v-if="history.length > 1" class="controls">
      <button type="button" @click="history.pop()">← 返回</button>
      <button type="button" @click="history = ['start']">重新开始</button>
    </div>
  </section>
</template>
<style scoped>
.diagnosis {
  background: var(--vp-c-bg-soft);
  border-radius: 12px;
  padding: 20px;
}
label {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  font-size: 14px;
}
select {
  background: var(--vp-c-bg);
  color: inherit;
  border: 1px solid var(--vp-c-divider);
  padding: 6px 12px;
  border-radius: 6px;
  appearance: auto;
}
code {
  display: block;
  white-space: pre-wrap;
  margin-top: 12px;
  padding: 10px;
  background: var(--vp-c-bg);
}
.choices,
.controls {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
button {
  color: var(--vp-c-brand-1);
  font-weight: 600;
  font-size: 14px;
  text-align: left;
}
.choices button {
  border: 1px solid var(--vp-c-divider);
  padding: 10px 14px;
  background: var(--vp-c-bg);
  border-radius: 8px;
}
.choices button:hover {
  border-color: currentColor;
}
.controls {
  justify-content: space-between;
}
</style>
