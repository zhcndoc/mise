import { type Command, commands } from "./cli_commands.ts";

// Shared between the VitePress config and the llms.txt generator
// (docs/.vitepress/llms.ts), so both describe the same set of pages.
export type SidebarItem = {
  text: string;
  link?: string;
  collapsed?: boolean;
  items?: SidebarItem[];
};

export const sidebar: SidebarItem[] = [
  {
    text: "Learn",
    items: [
      { text: "选择起点", link: "/learn/" },
      { text: "设置项目", link: "/learn/setup" },
      { text: "入门项目", link: "/learn/starters" },
      { text: "加入项目", link: "/learn/join" },
      { text: "修复无法运行的检出副本", link: "/learn/first-failure" },
      { text: "切换到 mise", link: "/learn/migrate" },
    ],
  },
  {
    text: "Build a project",
    items: [
      { text: "1. 运行工具", link: "/learn/run" },
      { text: "2. 选择运行时", link: "/learn/runtime" },
      { text: "3. 加载变量", link: "/learn/env" },
      { text: "4. 编写任务", link: "/learn/tasks" },
      { text: "5. 共享项目", link: "/learn/team" },
      { text: "6. 在 CI 中运行", link: "/learn/ci" },
      { text: "7. 锁定并升级", link: "/learn/lock" },
      { text: "8. 添加第二个项目", link: "/learn/monorepo" },
      { text: "9. 设置机器", link: "/learn/machine" },
    ],
  },
  {
    text: "Setup",
    items: [
      { text: "入门指南", link: "/getting-started" },
      { text: "安装 mise", link: "/installing-mise" },
      { text: "Shell 设置", link: "/shell-setup" },
      { text: "现有项目", link: "/walkthrough" },
    ],
  },
  {
    text: "Guides",
    items: [
      { text: "查找指南", link: "/guides/" },
      {
        text: "自动创建更新拉取请求（实验性）",
        link: "/dev-tools/upgrade-prs",
        collapsed: true,
        items: [
          {
            text: "更新分组与最低发布时长",
            link: "/dev-tools/update-groups",
          },
          {
            text: "自动化审查与修复",
            link: "/dev-tools/update-automation",
          },
          {
            text: "从 Renovate 或 Dependabot 迁移",
            link: "/dev-tools/update-migration",
          },
        ],
      },

      { text: "编辑器与 IDE", link: "/ide-integration" },
      { text: "持续集成", link: "/continuous-integration" },
      { text: "Docker", link: "/mise-cookbook/docker" },
      {
        text: "编程代理",
        link: "/agents",
        collapsed: true,
        items: [
          { text: "代理的 Shell 设置", link: "/agents/shells" },
          { text: "内置的 mise 技能", link: "/agents/skill" },
          { text: "沙箱设置与工作树", link: "/agents/sandbox" },
        ],
      },
      { text: "AI 助手（MCP）", link: "/mcp" },
    ],
  },
  {
    text: "Cookbook",
    collapsed: true,
    items: [
      { text: "示例集概览", link: "/mise-cookbook/" },
      { text: "日常工作流", link: "/mise-cookbook/workflows" },
      { text: "服务与工作树", link: "/mise-cookbook/services" },
      { text: "团队自动化", link: "/mise-cookbook/team" },
      { text: "技巧", link: "/tips-and-tricks" },
      { text: "Bazel", link: "/mise-cookbook/bazel" },
      { text: "C++ 和 CMake", link: "/mise-cookbook/cpp" },
      { text: "Neovim", link: "/mise-cookbook/neovim" },
      { text: "Node.js", link: "/mise-cookbook/nodejs" },
      { text: "Python", link: "/mise-cookbook/python" },
      { text: "Ruby on Rails", link: "/mise-cookbook/ruby" },
      { text: "项目脚手架任务", link: "/mise-cookbook/presets" },
      { text: "Terraform and OpenTofu", link: "/mise-cookbook/terraform" },
    ],
  },
  {
    text: "Languages",
    collapsed: true,
    items: [
      { text: "核心工具概览", link: "/core-tools" },
      { text: "Bun", link: "/lang/bun" },
      { text: "Deno", link: "/lang/deno" },
      { text: ".NET", link: "/lang/dotnet" },
      { text: "Elixir", link: "/lang/elixir" },
      { text: "Erlang", link: "/lang/erlang" },
      { text: "Go", link: "/lang/go" },
      { text: "Java", link: "/lang/java" },
      { text: "Node.js", link: "/lang/node" },
      { text: "Python", link: "/lang/python" },
      { text: "Ruby", link: "/lang/ruby" },
      { text: "Rust", link: "/lang/rust" },
      { text: "Swift", link: "/lang/swift" },
      { text: "Zig", link: "/lang/zig" },
    ],
  },
  {
    text: "Dev tools",
    collapsed: true,
    items: [
      { text: "概览", link: "/dev-tools/" },
      {
        text: "版本请求和版本文件",
        link: "/dev-tools/versions",
      },
      { text: "工具选项", link: "/dev-tools/tool-options" },
    ],
  },
  {
    text: "Managing tools",
    collapsed: true,
    items: [
      { text: "垫片", link: "/dev-tools/shims" },
      { text: "工具别名", link: "/dev-tools/aliases" },
      { text: "工具存根", link: "/dev-tools/tool-stubs" },
      { text: "代理技能", link: "/dev-tools/skills" },
      { text: "自动更新工具", link: "/dev-tools/self-updating-tools" },
      {
        text: "锁定文件（mise.lock）",
        link: "/dev-tools/mise-lock",
        collapsed: true,
        items: [
          { text: "审查更新", link: "/dev-tools/review-lock" },
          { text: "在 CI 中使用锁文件", link: "/dev-tools/lock-ci" },
          { text: "验证已安装工具", link: "/dev-tools/verify-tools" },
          {
            text: "mise.lock 参考",
            link: "/dev-tools/mise-lock-reference",
          },
        ],
      },
      { text: "Git 提供商令牌", link: "/dev-tools/github-tokens" },
      { text: "系统安装", link: "/dev-tools/system-installs" },
      { text: "OCI 镜像（实验性）", link: "/dev-tools/mise-oci" },
      {
        text: "身份安装布局（实验性）",
        link: "/dev-tools/install-layout",
      },
      { text: "从 asdf 迁移", link: "/dev-tools/comparison-to-asdf" },
    ],
  },
  {
    text: "环境",
    collapsed: true,
    items: [
      { text: "环境变量", link: "/environments/" },
      {
        text: "密钥",
        link: "/environments/secrets/",
        collapsed: true,
        items: [
          { text: "fnox（实验性）", link: "/environments/secrets/fnox" },
          { text: "SOPS 文件", link: "/environments/secrets/sops" },
          {
            text: "age 值（实验性）",
            link: "/environments/secrets/age",
          },
        ],
      },
      { text: "Shell 别名", link: "/shell-aliases" },
      { text: "钩子", link: "/hooks" },
      { text: "从 direnv 迁移", link: "/direnv" },
    ],
  },
  {
    text: "任务",
    collapsed: true,
    items: [
      { text: "概览", link: "/tasks/" },
      { text: "任务依赖字段", link: "/tasks/dependency-order" },
      { text: "跳过无变化的工作", link: "/tasks/incremental-builds" },
      { text: "限制并发任务数", link: "/tasks/resource-locks" },
      { text: "TOML 任务", link: "/tasks/toml-tasks" },
      { text: "文件任务", link: "/tasks/file-tasks" },
      { text: "任务参数", link: "/tasks/task-arguments" },
      {
        text: "运行任务",
        link: "/tasks/running-tasks",
        collapsed: true,
        items: [
          { text: "选择并拆分 CI 任务", link: "/tasks/ci" },
          { text: "测试其他 Git 修订版本", link: "/tasks/revisions" },
        ],
      },
      { text: "任务发现和优先级", link: "/tasks/task-discovery" },
      { text: "依赖与执行顺序", link: "/tasks/architecture" },
      { text: "Web 应用与 API", link: "/tasks/web-api" },
      { text: "任务模板", link: "/tasks/templates" },
      { text: "内置 Shell（实验性）", link: "/tasks/builtin-shell" },
      { text: "矩阵运行（实验性）", link: "/tasks/matrix" },
      {
        text: "任务缓存",
        link: "/tasks/caching",
        collapsed: true,
        items: [
          { text: "远程任务缓存", link: "/tasks/remote-cache" },
          {
            text: "远程缓存协议",
            link: "/tasks/remote-cache-protocol",
          },
        ],
      },
      { text: "远程任务执行", link: "/tasks/remote-execution" },
      {
        text: "Monorepo 任务",
        link: "/tasks/monorepo",
        collapsed: true,
        items: [
          {
            text: "哪些软件包会运行任务？",
            link: "/tasks/workspace-example",
          },
          {
            text: "工作区项目关系图",
            link: "/tasks/workspace-graph",
          },
        ],
      },
      { text: "项目依赖（实验性）", link: "/dev-tools/deps" },
      { text: "OpenTelemetry（实验性）", link: "/tasks/opentelemetry" },
    ],
  },
  {
    text: "守护进程（实验性）",
    collapsed: true,
    items: [
      { text: "概览", link: "/daemons" },
      {
        text: "设置开发环境服务栈",
        link: "/daemons/development-stack",
      },
      { text: "Service presets", link: "/daemons/presets" },
      { text: "容器守护进程", link: "/daemons/containers" },
      { text: "Ports, URLs, and worktrees", link: "/daemons/worktrees" },
      { text: "Share daemons across projects", link: "/daemons/sharing" },
      { text: "Data and cleanup", link: "/daemons/data" },
    ],
  },
  {
    text: "初始化",
    collapsed: true,
    items: [
      { text: "概览", link: "/bootstrap" },
      { text: "设置机器", link: "/bootstrap/setup" },
      {
        text: "从仓库初始化",
        link: "/bootstrap/from-repository",
      },
      { text: "机器模块", link: "/bootstrap/modules" },
      {
        text: "远程主机",
        link: "/bootstrap/remote",
        collapsed: true,
        items: [
          {
            text: "预配远程主机",
            link: "/bootstrap/remote-provisioning",
          },
          {
            text: "向多台主机部署",
            link: "/bootstrap/remote-fleet",
          },
          { text: "GitHub 中继（mise ssh）", link: "/bootstrap/github-relay" },
        ],
      },
      { text: "拉取模式", link: "/bootstrap/pull" },
      {
        text: "软件包",
        link: "/bootstrap/packages/",
        collapsed: true,
        items: [
          { text: "apk", link: "/bootstrap/packages/apk" },
          { text: "apt", link: "/bootstrap/packages/apt" },
          { text: "aur", link: "/bootstrap/packages/aur" },
          { text: "brew", link: "/bootstrap/packages/brew" },
          { text: "brew-cask", link: "/bootstrap/packages/brew-cask" },
          { text: "choco", link: "/bootstrap/packages/choco" },
          { text: "dnf", link: "/bootstrap/packages/dnf" },
          { text: "flatpak", link: "/bootstrap/packages/flatpak" },
          { text: "macos-app", link: "/bootstrap/packages/macos-app" },
          { text: "macports", link: "/bootstrap/packages/macports" },
          { text: "mas", link: "/bootstrap/packages/mas" },
          { text: "nix", link: "/bootstrap/packages/nix" },
          { text: "pacman", link: "/bootstrap/packages/pacman" },
          { text: "scoop", link: "/bootstrap/packages/scoop" },
          { text: "snap", link: "/bootstrap/packages/snap" },
          { text: "winget", link: "/bootstrap/packages/winget" },
          { text: "zypper", link: "/bootstrap/packages/zypper" },
          {
            text: "软件包管理器插件",
            link: "/bootstrap/packages/plugins",
          },
        ],
      },
      {
        text: "主机设置",
        items: [
          { text: "主机名和时区", link: "/bootstrap/host" },
          { text: "Linux 用户和用户组", link: "/bootstrap/accounts" },
          {
            text: "其他账户的工具",
            link: "/bootstrap/account-tools",
          },
          { text: "系统文件和目录", link: "/bootstrap/files" },
          { text: "SSH 密钥和代理", link: "/bootstrap/ssh" },
          { text: "机密输入", link: "/bootstrap/secrets" },
          { text: "服务", link: "/bootstrap/services" },
          { text: "主机防火墙", link: "/bootstrap/firewall" },
          { text: "Docker Compose 项目", link: "/bootstrap/compose" },
          { text: "重复条目", link: "/bootstrap/repeat" },
        ],
      },
      {
        text: "你的环境",
        items: [
          { text: "Git 仓库", link: "/bootstrap/repos" },
          { text: "Git 配置", link: "/bootstrap/git-config" },
          {
            text: "Shell 激活和登录 Shell",
            link: "/bootstrap/shell",
          },
        ],
      },
      {
        text: "特定平台",
        items: [
          {
            text: "Xcode Command Line Tools",
            link: "/bootstrap/command-line-tools",
          },
          { text: "macOS 默认设置", link: "/bootstrap/macos-defaults" },
          {
            text: "macOS 电源设置和主机检查",
            link: "/bootstrap/macos-host",
          },
          { text: "macOS LaunchAgents", link: "/bootstrap/launchd" },
          { text: "systemd 用户单元", link: "/bootstrap/systemd" },
          {
            text: "初始化设置插件",
            link: "/bootstrap/settings-plugins",
          },
        ],
      },
    ],
  },
  {
    text: "点文件",
    collapsed: true,
    items: [
      { text: "概览", link: "/dotfiles" },
      {
        text: "托管文件",
        link: "/dotfiles/managed",
        collapsed: true,
        items: [
          { text: "模板与文件内容", link: "/dotfiles/content" },
          { text: "目录与目标路径", link: "/dotfiles/targets" },
          { text: "权限与移除", link: "/dotfiles/lifecycle" },
        ],
      },
      { text: "分组", link: "/dotfiles/groups" },
      { text: "编辑文件的部分内容", link: "/dotfiles/edits" },
      {
        text: "历史",
        link: "/dotfiles/history",
        collapsed: true,
        items: [
          {
            text: "在第二台机器上保留改动",
            link: "/dotfiles/second-machine",
          },
          { text: "在多台机器间同步", link: "/dotfiles/sync" },
          { text: "加密文件", link: "/dotfiles/encryption" },
        ],
      },
      { text: "点文件参考", link: "/dotfiles/reference" },
    ],
  },
  {
    text: "插件",
    collapsed: true,
    items: [
      { text: "插件", link: "/plugins" },
      {
        text: "编写插件",
        items: [
          { text: "工具插件", link: "/tool-plugin-development" },
          { text: "后端插件", link: "/backend-plugin-development" },
          { text: "环境插件", link: "/env-plugin-development" },
          {
            text: "软件包管理器插件",
            link: "/package-plugin-development",
          },
          {
            text: "设置插件（实验性）",
            link: "/settings-plugin-development",
          },
          { text: "插件 Lua 参考", link: "/plugin-lua-modules" },
          { text: "发布插件", link: "/plugin-publishing" },
        ],
      },
      { text: "asdf 插件（旧版）", link: "/asdf-legacy-plugins" },
    ],
  },
  {
    text: "Concepts",
    items: [
      { text: "mise 的工作原理", link: "/concepts/" },
      { text: "任务会读取哪个值？", link: "/concepts/task-values" },
      { text: "探索项目", link: "/concepts/explore" },
      { text: "mise.toml 沙盒", link: "/configuration/playground" },
    ],
  },
  {
    text: "配置",
    collapsed: true,
    items: [
      { text: "mise.toml", link: "/configuration" },

      { text: "语言服务器", link: "/lsp" },
      { text: "配置环境", link: "/configuration/environments" },
      { text: "配置变量", link: "/configuration/vars" },
      { text: "Tera 模板", link: "/templates" },

      { text: "目录", link: "/directories" },
      { text: "缓存", link: "/cache-behavior" },
      { text: "URL 替换", link: "/url-replacements" },
      {
        text: "项目诊断",
        link: "/configuration/project-diagnostics",
      },
    ],
  },
  {
    text: "安全",
    collapsed: true,
    items: [
      {
        text: "安全概览",
        link: "/security",
        collapsed: true,
        items: [
          { text: "验证下载", link: "/security/verification" },
          { text: "盘点项目工具", link: "/security/inventory" },
          { text: "延迟采用新版本", link: "/security/release-age" },
        ],
      },
      { text: "偏执模式", link: "/paranoid" },
      { text: "沙箱", link: "/sandboxing" },
    ],
  },
  {
    text: "Reference",
    items: [
      { text: "参考索引", link: "/reference/" },

      { text: "mise.toml keys", link: "/configuration/reference" },
      { text: "设置", link: "/configuration/settings" },
      {
        text: "MISE_* 变量",
        link: "/configuration/environment-variables",
      },
      { text: "Task configuration", link: "/tasks/task-configuration" },
      { text: "Tool registry", link: "/registry" },
      {
        text: "后端",
        link: "/dev-tools/backends/",
        collapsed: true,
        items: [
          { text: "aqua", link: "/dev-tools/backends/aqua" },
          { text: "asdf（旧版）", link: "/dev-tools/backends/asdf" },
          { text: "cargo", link: "/dev-tools/backends/cargo" },
          { text: "conda", link: "/dev-tools/backends/conda" },
          { text: "dotnet", link: "/dev-tools/backends/dotnet" },
          { text: "forgejo", link: "/dev-tools/backends/forgejo" },
          { text: "gem", link: "/dev-tools/backends/gem" },
          { text: "github", link: "/dev-tools/backends/github" },
          { text: "gitlab", link: "/dev-tools/backends/gitlab" },
          { text: "go", link: "/dev-tools/backends/go" },
          { text: "http", link: "/dev-tools/backends/http" },
          { text: "nix（实验性）", link: "/dev-tools/backends/nix" },
          { text: "npm", link: "/dev-tools/backends/npm" },
          {
            text: "packslip",
            link: "/dev-tools/backends/packslip",
            collapsed: true,
            items: [
              {
                text: "验证与策略",
                link: "/dev-tools/packslip-verification",
              },
              {
                text: "手册页、补全和技能",
                link: "/dev-tools/packslip-resources",
              },
            ],
          },
          { text: "pypi", link: "/dev-tools/backends/pypi" },
          { text: "s3", link: "/dev-tools/backends/s3" },
          { text: "spinel（实验性）", link: "/dev-tools/backends/spinel" },
          { text: "spm", link: "/dev-tools/backends/spm" },
          { text: "Migrate off ubi", link: "/dev-tools/backends/ubi" },
          { text: "vfox", link: "/dev-tools/backends/vfox" },
        ],
      },
    ],
  },
  {
    text: "CLI 参考",
    collapsed: true,
    items: [{ text: "CLI 概览", link: "/cli/" }, ...cliReference(commands)],
  },
  {
    text: "关于",
    collapsed: true,
    items: [
      { text: "关于 mise", link: "/about" },
      { text: "版本发布", link: "/releases" },
      { text: "联系", link: "/contact" },
      { text: "演示", link: "/demo" },
      { text: "mise run：歌曲", link: "/mise-en-place" },
      { text: "外部资源", link: "/external-resources" },
    ],
  },
  {
    text: "贡献指南",
    collapsed: true,
    items: [
      { text: "贡献指南", link: "/contributing" },
      { text: "向注册表添加工具", link: "/contributing/registry" },
      { text: "代码库架构", link: "/architecture" },
      { text: "打包 mise", link: "/packaging" },
    ],
  },
  {
    text: "Troubleshoot",
    items: [
      { text: "引导式诊断", link: "/diagnose" },
      { text: "故障排除", link: "/troubleshooting" },
      { text: "错误消息", link: "/errors" },
      { text: "常见问题", link: "/faq" },
      { text: "术语表", link: "/glossary" },
    ],
  },
];

function cliReference(
  commands: { [key: string]: Command },
  parent: string[] = [],
): SidebarItem[] {
  return Object.keys(commands)
    .map((name) => [name, commands[name]] as [string, Command])
    .filter(([_name, command]) => command.hide !== true)
    .map(([name, command]) => {
      const path = [...parent, name];
      const item: SidebarItem = {
        text: `mise ${path.join(" ")}`,
        link: `/cli/${path.join("/")}`,
      };
      if (command.subcommands) {
        item.collapsed = true;
        item.items = cliReference(command.subcommands, path);
      }
      return item;
    });
}
