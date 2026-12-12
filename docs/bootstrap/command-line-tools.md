---
description: "使用 mise bootstrap 在新 Mac 上安装 Xcode Command Line Tools，无需打开图形对话框，因此支持通过 SSH 安装。"
socialDescription: "使用 mise bootstrap 无界面安装 Xcode Command Line Tools。"
---

# Xcode Command Line Tools

新 Mac 安装了 Xcode Command Line Tools 才能使用 `git`、`clang` 和 `make`。`xcode-select --install` 会打开对话框，通过 SSH 设置的机器（例如使用 [`mise bootstrap remote`](/bootstrap/remote.html) 配置的 CI 运行器）上无法点击它。可让 `mise bootstrap` 安装这些工具：

```toml
[bootstrap.macos]
command_line_tools = true
```

之后，`mise bootstrap` 会在安装软件包管理器插件和[系统软件包](/bootstrap/packages/)前检查这些工具，以便克隆 Homebrew tap 并从源码构建没有 bottle 的 formula。若工具缺失，mise 会通过 `softwareupdate` 安装，可能需要几分钟。Linux 和 Windows 会忽略这个设置，因此跨平台配置可保留该项。`--skip packages` 会同时跳过检查和软件包安装。

## mise 如何检查和安装工具 {#how-mise-checks-and-installs-the-tools}

当 `xcode-select -p` 指向现有目录，且 `/Library/Developer/CommandLineTools/usr/bin/git` 存在时，即视为已安装这些工具。单凭 `/usr/bin/git` 无法判断：工具尚未安装时，它只会打开对话框。

安装时，mise 会通过 `sudo` 以 root 身份运行辅助程序（见 [root 权限和 sudo](/bootstrap/packages/#sudo)）。该程序会执行对话框在后台执行的操作。如果磁盘上已有 `/Library/Developer/CommandLineTools/usr/bin/git`，则跳过前四步：

1. 创建 `/tmp/.com.apple.dt.CommandLineTools.installondemand.in-progress`，让 `softwareupdate` 提供这些工具。
2. 读取 `softwareupdate --list` 并选取一个「Command Line Tools for Xcode」标签：优先选择正式版（只有没有正式版时才用测试版），如果有推荐版本则优先选用，并在这些版本中选择最新的。
3. 运行 `softwareupdate --install "<label>" --verbose`。
4. 移除标记文件，即使安装失败也会移除。
5. 如果 `xcode-select -p` 未指向现有目录，则运行 `xcode-select --switch /Library/Developer/CommandLineTools`。

之后 mise 会再次检查，如果仍找不到工具就报错。

## 预览和应用 {#preview-and-apply}

无论配置是否设置 `command_line_tools`，这些命令都可以运行：

```sh
mise bootstrap macos command-line-tools status
mise bootstrap macos command-line-tools apply --dry-run
mise bootstrap macos command-line-tools apply
```

如果工具未安装，`status --missing` 会以状态码 1 退出，`status --json` 会以 JSON 输出状态。`mise bootstrap --dry-run` 会说明是否会安装这些工具。配置了 `command_line_tools = true` 时，`mise bootstrap status` 也会列出这些工具，未安装时 `mise bootstrap status --missing` 会失败。

安装后，可像更新其他 macOS 组件一样，通过「系统设置」或 `softwareupdate` 更新这些工具；mise 不会升级或移除它们。
