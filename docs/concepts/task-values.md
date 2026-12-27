---
description: "预测本地变量覆盖共享值时任务的输出，然后将一个值和一个参数传给子进程。"
---

# 我的任务会读到哪个值？ {#which-value-does-my-task-see}

预测 `mise run show` 会输出什么。将此文件保存到空目录。审阅文件，运行 `mise trust ./mise.toml`，然后试运行任务。

```toml [mise.toml]
[vars]
mode = "headless"
args = "--mode={{ vars.mode }}"

[tasks.show]
vars = { mode = "headed" }
run = "echo {{ vars.mode }} {{ vars.args }}"
```

```text
headed --mode=headless
```

第一个词来自任务的 `mode`。第二个词来自 mise 加载顶层 `[vars]` 时预先构造的字符串。修改任务中的 `mode` 不会影响该字符串。

## 运行任务时构造参数 {#build-the-argument-when-the-task-runs}

将 `run` 行替换为以下内容。

<!-- schema: skip -->

```toml
run = "echo {{ vars.mode }} --mode={{ vars.mode }}"
```

再运行一次 `mise run show`。两个引用现在都使用任务的值，因此结果是 `headed --mode=headed`。这两个模式都是固定字符串。要处理可能带有 Shell 语法的值，请参阅[为任务参数加引号](/templates.html#task-arguments)。

## 将值传递给程序 {#pass-a-value-to-a-program}

程序可以直接读取环境变量，无需了解 mise 如何渲染模板。将以下节添加到文件末尾，并把 `show.mjs` 保存在同一目录。

```toml
[tools]
node = "24"

[env]
MODE = "{{ vars.mode }}"

[tasks.inspect]
usage = 'arg "<suite>"'
vars = { mode = "headed" }
run = "node show.mjs"
```

```js [show.mjs]
console.log(process.env.MODE, process.env.usage_suite)
```

用 `mise install` 安装 Node，然后运行 `mise run inspect smoke`。预期输出 `headless smoke`。项目在任务覆盖前导出了 `MODE`。参数 `smoke` 则单独作为 `usage_suite` 传入。

现在在 `[tasks.inspect]` 内添加 <code v-pre>env = { MODE = "{{ vars.mode }}" }</code>。运行同一命令，程序应输出 `headed smoke`。

## 将值放在哪里 {#where-to-put-the-value}

| 所需的值 | 放置位置 | 值何时可用 |
| ---------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 模板共享的值 | [`[vars]`](/configuration/vars.html#when-vars-are-resolved) | 加载配置时，在该条目解析后 |
| 项目程序使用的变量 | [`[env]`](/environments/) | 项目的进程环境中 |
| 单个任务的专用值 | [任务的 `vars` 和 `env`](/tasks/task-configuration.html#environment-and-tools) | mise 准备任务时 |
| 调用方选择的值 | [任务参数](/tasks/task-arguments.html) | 解析参数后，包括子进程中的 `usage_*` |
| 脚本内部计算的值 | 脚本本身 | Shell 或运行时执行该行时 |

要了解两个文件如何为同一应用提供不同的默认值，请查看[从配置到进程追踪 Hello](/concepts/)。
