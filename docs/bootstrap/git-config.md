---
description: "在 mise.toml 中声明 Git 全局配置键值，由 mise bootstrap 通过 git config --global 管理。"
socialDescription: "Set global Git configuration keys from mise.toml with mise bootstrap."
---

# Git 配置 {#git-configuration}

`[bootstrap.settings.git]` 为 `git config --global` 所写入的 Git 全局配置文件设置键值。该文件可以是 `$GIT_CONFIG_GLOBAL`、`~/.gitconfig`，或在仅存后者时使用 `$XDG_CONFIG_HOME/git/config`（默认为 `~/.config/git/config`）。mise 使用 `git config` 读取各键，仅在读取值与声明不同时写入。Git、其他工具以及手动编辑仍可使用同一文件中的其他键。

`~/.gitconfig` 和 XDG 配置文件同时存在时，Git 读取两个文件并写入 `~/.gitconfig`。mise 也会从这两个文件读取。在 `~/.gitconfig` 写入某个键后，mise 会从 XDG 配置文件移除同一个键，使 Git 只读取你设置的值。如果 `~/.gitconfig` 是指向 XDG 配置文件的符号链接，则只会写入该文件一次。

`$GIT_CONFIG_GLOBAL` 为相对路径时，它相对于运行 mise 的目录。

[bootstrap 设置插件](/bootstrap/settings-plugins.html)仍处于实验阶段，Git 配置已可正式使用。

## 声明键 {#declare-keys}

每个 TOML 键对应 Git 键的一层。依次为节、可选的子节和名称。可以使用点分隔键或表：

```toml
[bootstrap.settings.git]
init.defaultBranch = "main"
pull.rebase = true
safe.directory = ["/srv/app", "/srv/web"]

[bootstrap.settings.git.user]
email = "me@example.com"

[bootstrap.settings.git.url."git@github.com:"]
insteadOf = "https://github.com/"
```

`[bootstrap.settings.git]` 下的 `user.email = …` 与 `[bootstrap.settings.git.user]` 下的 `email = …` 设置的是同一个键。只需给可以包含点的子节加引号，例如 `url."git@github.com:"` 或 `http."https://example.com/"`。加了引号的 `"user.email"` 会成为单个 TOML 键，mise 会拒绝并提示正确写法。

与 Git 一样，节和键名不区分大小写，子节区分大小写。`init.defaultBranch` 和 `init.defaultbranch` 是同一个键，因此更具体的配置文件即使使用不同大小写，也会覆盖它的值。

值可以是字符串、布尔值或整数。mise 按 Git 的读取方式比较布尔值和整数，因此已有的 `autocrlf = yes` 与 `core.autocrlf = true` 匹配。其他数字需要加引号，例如 `"1.5"`。

可以用数组设置 Git 允许出现多次的键，例如 `safe.directory` 或 `url.<base>.insteadOf`。数组列出键的所有值，mise 会移除未列出的值，`[]` 会移除该键。

## 预览并应用 {#preview-and-apply}

`mise bootstrap` 在 `settings` 步骤应用这一节，顺序在 `[tools]` 和 [dotfiles](/dotfiles.html) 之后。如果 mise 同时负责创建 `~/.gitconfig`，该文件会先就位。也可以单独应用这一节：

```sh
mise bootstrap settings status git
mise bootstrap settings apply git --dry-run
mise bootstrap settings apply git
```

试运行会列出将要更改的键及其当前值：

```text
mise would set git: init.defaultBranch (unset) -> "main"
mise would set git: safe.directory ["/old"] -> ["/srv/app","/srv/web"]
```

对于可能含有凭据的键，mise 用 `(hidden)` 代替其值。这包括名称中含有 `extraHeader`、`password`、`token` 或 `secret` 的键，以及名称以 `pass` 结尾的键，例如 `sendemail.smtpPass`。

当键值与配置不符时，`mise bootstrap settings status --missing` 会以状态码 1 退出，例如有人手动运行了 `git config --global`。mise 会从 `PATH` 和全局 `[tools]` 中查找 `git`，因此 `[tools]` 可以在同一次运行中安装它。找不到 `git` 时，mise 会跳过本节并在 `bootstrap: follow-up` 输出中列出。

与 `[bootstrap]` 的其余部分一样，各配置文件中的这一节会逐键合并，更具体的文件所设置的值优先。例如，全局配置可以设置 `user.name`，工作机器的配置只需设置 `user.email`。

## 搭配受管理的 `~/.gitconfig` {#with-a-managed-gitconfig}

mise 会将键写入 Git 使用的文件。如果 [`[dotfiles]`](/dotfiles/managed.html) 也管理该文件，此处的设置会改变这个 dotfile。Git 会通过符号链接写入 `~/.gitconfig` 的来源文件，或者使复制来的文件与其来源不再一致。

每个键应由一处管理。常见的做法是把共享设置存放在 dotfile 中，仅在此处声明因机器而异的键（如 `user.email`），并从 dotfile 中省略它们。

## 安装 hk 的 Git 钩子 {#hk}

[hk](https://hk.jdx.dev) 通过 `hk install --global` 将 Git 钩子安装到全局 Git 配置。之后，含有 `hk.pkl` 的任何仓库都会运行这些钩子。可以先让 `[tools]` 安装 hk，再从 bootstrap 钩子安装 Git 钩子：

```toml
[tools]
hk = "latest"

[bootstrap.hooks.post-tools]
description = "Install hk's Git hooks for every repository"
run = "mise exec -- hk install --global --mise"
```

`hk install --global` 需要 Git 2.54 或更高版本。`--mise` 通过 `mise exec` 执行各钩子，使仓库使用自身 `[tools]` 中的代码检查工具。
