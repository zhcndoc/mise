---
description: "查找有关项目工具、任务、服务、Docker、CI、编程代理和机器设置的可运行示例。"
---

# 示例集 {#cookbook}

<script setup>
import RecipeFilter from '/components/recipe-filter.vue'
</script>

每篇示例都提供一种项目或工作流所需的配置和命令。请选择最接近你需求的示例，再按项目情况调整版本、路径和命令。

<RecipeFilter />

| 示例                                                     | 配置内容                                                                           |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [切换版本管理器](/mise-cookbook/workflows.html#version-files) | 保留 nvm 和 pyenv 的版本文件，并迁移 direnv 导出的变量 |
| [本地凭据](/mise-cookbook/workflows.html#credentials) | 使用 Git 忽略的环境变量文件保存密钥 |
| [迁移 Make](/mise-cookbook/workflows.html#make) | 每次迁移一个 Makefile 目标 |
| [使用 uv 的 Python 项目](/mise-cookbook/workflows.html#uv) | 为 unittest 创建虚拟环境 |
| [集成测试](/mise-cookbook/services.html#databases) | 为 npm 测试脚本启动 PostgreSQL 和 Redis |
| [Git 工作树](/mise-cookbook/services.html#ports) | 在不同端口为各个检出副本提供服务 |
| [Monorepo](/mise-cookbook/team.html#monorepo) | 运行两个 npm 软件包的检查 |
| [编程代理](/mise-cookbook/team.html#agents) | 在非交互式 Shell 中运行 Python 检查 |
| [最小 Docker 镜像](/mise-cookbook/team.html#docker) | 构建静态 Go 服务，最终镜像基于 scratch |
| [新 Mac](/mise-cookbook/team.html#mac) | 预览带 Zsh、Node 和 Python 的 macOS 初始化 |
| [CI 检查](/learn/ci.html) | 在 GitHub Actions 中运行共享的检查任务 |
| [技巧与窍门](/tips-and-tricks.html)                    | 日常命令、脚本、配置和 shell 提示符的简短示例                                     |
| [Bazel](/mise-cookbook/bazel.html) | Bazelisk、buildifier、Bazel 任务，以及直接读取 `.bazelversion` |
| [C++ 和 CMake](/mise-cookbook/cpp.html) | 使用 CMake 和 Ninja，配置可缓存的配置与构建任务、CTest 和项目诊断 |
| [Neovim](/mise-cookbook/neovim.html) | `mise lsp`、`PATH` 上的 Shim、Treesitter 脚本高亮，以及通过 `otter.nvim` 按范围启用 LSP |
| [Node.js](/mise-cookbook/nodejs.html)                   | 将 npm 脚本设为任务、使用 pnpm 或 aube，以及不依赖 Corepack 的包管理器             |
| [Python](/mise-cookbook/python.html) | 带缓存的 `requirements.txt` 虚拟环境、使用 `[deps.uv]` 的完整 uv 项目和 uv 脚本 |
| [Ruby on Rails](/mise-cookbook/ruby.html) | 从 `.ruby-version` 选择 Ruby、Bundler 任务或 `[deps.bundler]`，以及 PostgreSQL 和 Redis 守护进程 |
| [项目脚手架任务](/mise-cookbook/presets.html) | 由 `--force` 保护的全局脚手架任务、共享任务模板及 Git 引入规则 |
| [Terraform 和 OpenTofu](/mise-cookbook/terraform.html) | 子目录任务、缓存的 `init`、保存的执行计划、`MISE_ENV` 环境和密钥 |
| [Docker](/mise-cookbook/docker.html) | 在容器镜像中使用 mise，在构建阶段安装工具 |

有些示例会通过 install 任务安装项目依赖。实验性的 [`mise deps`](/dev-tools/deps.html) 可以替代此任务，仅在清单或锁文件发生变化，或依赖产物缺失时运行包管理器。

有关示例中用到的功能，请参阅[任务配置](/tasks/task-configuration.html)、[环境变量](/environments/)和[开发工具](/dev-tools/)。

## 分享实践指南 {#contributing}

在[实践指南讨论区](https://github.com/jdx/mise/discussions/3645)发布指南，并附上前置条件、完整配置、运行命令和预期结果。
