// Key links by chapter ID. The two edits have different timings.
export const guides: Record<
  string,
  { page: string; title: string; description?: string }
> = {
  mise: {
    page: "getting-started.md",
    title: "开始使用",
    description:
      "视频打开了 mise 帮助界面。标题为“mise-en-place — Dev tools, env vars, and tasks in one CLI”。",
  },
  versions: { page: "dev-tools/versions.md", title: "选择工具版本" },
  "dev-tools": { page: "dev-tools/index.md", title: "安装工具" },
  environments: {
    page: "environments/index.md",
    title: "设置环境变量",
  },
  tasks: { page: "tasks/index.md", title: "编写任务" },
  dotfiles: { page: "dotfiles.md", title: "管理点文件" },
  everywhere: { page: "dev-tools/mise-lock.md", title: "锁定工具版本" },
  "new-machine": { page: "bootstrap.md", title: "初始化机器" },
  install: {
    page: "installing-mise.md",
    title: "安装 mise",
    description:
      "视频结尾显示了 Shell 安装命令 curl https://mise.run | sh。安装指南也涵盖 Windows 和软件包管理器的用法。",
  },
};

export function chapterUrl(id: string, overview = false) {
  return (
    "/?chapter=" +
    encodeURIComponent(id) +
    (overview ? "&edition=overview" : "") +
    "#showreel"
  );
}
