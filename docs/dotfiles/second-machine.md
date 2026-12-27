---
description: "在两个临时主目录中演练共享点文件，发生冲突时保留本地改动，并查看相应 Git 历史。"
---

# 在第二台机器上保留改动 {#keep-an-edit-on-a-second-machine}

连接真实机器之前，可以先模拟一次冲突。本练习使用两个空的主目录和一个本地 Git 仓库。你会看到哪些内容会在机器间传递，以及哪个命令会写入文件。

## 选择仓库布局 {#choose-the-repository-layout}

| 要共享的内容 | 在下一台机器上的位置 |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [全局 mise 配置](/bootstrap/from-repository.html#global-mise-configuration) | 检出到 `~/.config/mise` 的 Git 仓库 |
| [受管理文件](/dotfiles/managed.html) | 源文件，例如 `~/.dotfiles/.inputrc`，以及目标文件，例如 `~/.inputrc` |
| [跟踪的历史](/bootstrap/from-repository.html#shared-dotfile-history) | 本地历史记录存储，以及位于原路径的生效文件 |

本练习使用跟踪历史的方式，只共享名为 `.demo-theme` 的示例文件。对于实际的文件，请[在连接前审阅全部历史](/dotfiles/sync.html#before-you-connect)。

## 创建两个临时主目录 {#make-two-temporary-homes}

在 Linux 或 macOS 上使用 Bash，并确保 Git 和 mise 都位于 PATH 上。在同一个 Shell 中运行下面几段命令。辅助函数为每台机器设置专用的 `HOME`，将 mise 指向一个空的系统配置目录，并在 `$lab` 停止查找项目配置。仓库只保存在本机。

```bash
lab=$(mktemp -d) &&
  lab=$(cd "$lab" && pwd -P) &&
  mkdir "$lab/laptop" "$lab/desktop" "$lab/system" &&
  git init --bare -b main "$lab/setup.git"

demo_home() (
  cd "$lab/$1" || exit 1
  shift
  env -i HOME="$PWD" PATH="$PATH" MISE_YES=1 \
    MISE_SYSTEM_CONFIG_DIR="$lab/system" MISE_CEILING_PATHS="$lab" \
    GIT_AUTHOR_NAME=Demo GIT_AUTHOR_EMAIL=demo@example.org \
    GIT_COMMITTER_NAME=Demo GIT_COMMITTER_EMAIL=demo@example.org "$@"
)
```

如果任何设置命令失败，请停止。`MISE_YES=1` 仅用于这个可丢弃的示例，且本地仓库已知。在实际机器上，请先查看预览再批准连接。

## 共享笔记本上的副本 {#share-the-laptop's-copy}

创建两个文件。笔记本偏好浅色主题，台式机已经使用深色主题。只跟踪笔记本的文件，并连接空的远端仓库。

```bash
echo theme=light > "$lab/laptop/.demo-theme"
echo theme=dark > "$lab/desktop/.demo-theme"
demo_home laptop mise dot track "$lab/laptop/.demo-theme"
demo_home laptop mise dot origin set "$lab/setup.git" --sync manual
```

跟踪操作会保存第一个检查点。即使在手动模式下，连接也会发布该检查点。后续改动则需要保存并同步。

## 保留台式机上的副本 {#keep-the-desktop's-copy}

```bash
demo_home desktop mise bootstrap --adopt "$lab/setup.git"
```

预期会在接管时遇到冲突并停止。选择保留哪一方前，请对照传入的改动和实际文件。台式机没有早期检查点，因此仅查看冲突差异，可能只会看到传入内容。

```bash
demo_home desktop mise dot status
demo_home desktop mise dot conflicts "$lab/desktop/.demo-theme"
cat "$lab/desktop/.demo-theme"
```

保留 `theme=dark`。在这台没有检查点的新机器上，`--keep-local` 会记录当前文件。在已配置好的机器上，请[先保存改动](/dotfiles/sync.html#resolve-a-conflict)。

```bash
demo_home desktop mise dot pull --keep-local "$lab/desktop/.demo-theme"
demo_home desktop mise dot sync
git --git-dir="$lab/setup.git" log -2 --oneline
```

查找最初的跟踪提交和一个更新的检查点。台式机保留并发布了自己的版本。笔记本仍然使用 `theme=light`。

## 将改动同步回来 {#bring-the-change-back}

```bash
demo_home laptop mise dot sync --fetch-only
demo_home laptop mise dot pull --dry-run
cat "$lab/laptop/.demo-theme"
demo_home laptop mise dot pull
cat "$lab/laptop/.demo-theme"
```

第一次运行 `cat` 会显示 `theme=light`。拉取后会显示 `theme=dark`。已跟踪的文件无需单独应用，而[复制或模板](/dotfiles/sync.html#pull-and-apply)还需要部署。

## 停止跟踪台式机上的副本 {#stop-tracking-the-desktop-copy}

```bash
demo_home desktop mise dot untrack "$lab/desktop/.demo-theme"
cat "$lab/desktop/.demo-theme"
demo_home desktop mise dot status
```

文件仍然包含 `theme=dark`。Git 中保留着早期版本。笔记本有自己的跟踪条目。要在机器上继续保存版本而不共享，请使用[仅本地历史记录](/dotfiles/history.html#local-only)。两个临时主目录和仓库都位于 `$lab` 下。练习结束后可删除该目录。
