---
description: "下载可运行的 Node.js、Python、Go、Rust 或 monorepo 项目，并用 mise 运行测试。"
---

# 入门项目 {#starter-projects}

<script setup>
import StarterDownload from "../components/starter-download.vue"
</script>

选择一个项目并解压到空目录。每个 ZIP 都包含对应小节中展示的文件。审阅文件后，在顶层 `mise.toml` 所在目录运行命令。

```sh
mise install
mise run check
```

检查成功时，退出状态为零。将预期答案从 42 改为 41，然后重跑以观察失败。在[加入 CI](/learn/ci.html) 之前恢复测试。

## Node.js {#node}

<StarterDownload name="node" />

使用 [Node.js](/lang/node.html) 测试运行器，无需 npm 依赖。

```toml [mise.toml]
[tools]
node = "24"

[tasks.check]
run = "node --test double.test.mjs"
```

```js [double.mjs]
export const double = (n) => n * 2
```

```js [double.test.mjs]
import assert from "node:assert/strict"
import test from "node:test"
import { double } from "./double.mjs"

test("doubles a number", () => assert.equal(double(21), 42))
```

## Python {#python}

<StarterDownload name="python" />

从 [Python](/lang/python.html) 及其内置的 unittest 测试发现功能开始。

```toml [mise.toml]
[tools]
python = "3.14"

[tasks.check]
run = "python -m unittest discover"
```

```python [double.py]
def double(n):
    return n * 2
```

```python [test_double.py]
import unittest
from double import double

class DoubleTest(unittest.TestCase):
    def test_double(self):
        self.assertEqual(double(21), 42)
```

## Go {#go}

<StarterDownload name="go" />

在此 [Go](/lang/go.html) 模块的每个包中运行测试。

```toml [mise.toml]
[tools]
go = "1.25"

[tasks.check]
run = "go test ./..."
```

```text [go.mod]
module example.com/double

go 1.25
```

```go [double.go]
package double

func Double(n int) int { return n * 2 }
```

```go [double_test.go]
package double

import "testing"

func TestDouble(t *testing.T) {
    if got := Double(21); got != 42 {
        t.Fatalf("unexpected result %d", got)
    }
}
```

## Rust {#rust}

<StarterDownload name="rust" />

用 Cargo 测试一个小型库。[Rust](/lang/rust.html) 需要系统链接器。在 Windows 上，请先安装 Visual Studio C++ Build Tools。

```toml [mise.toml]
[tools]
rust = "1.92.0"

[tasks.check]
run = "cargo test"
```

<!-- schema: skip -->

```toml [Cargo.toml]
[package]
name = "double"
version = "0.1.0"
edition = "2024"
```

```rust [src/lib.rs]
pub fn double(n: i32) -> i32 {
    n * 2
}

#[test]
fn doubles_a_number() {
    assert_eq!(double(21), 42);
}
```

## Monorepo {#monorepo}

<StarterDownload name="monorepo" />

在两个项目间共享 Node。从根目录执行 `mise run check` 会运行两组测试。只运行 API 测试时，请使用 `mise run //api:test`。大型工作区请参阅 [monorepo 任务](/tasks/monorepo.html)。

```toml [mise.toml]
monorepo_root = true

[monorepo]
config_roots = ["api", "web"]

[tools]
node = "24"

[tasks.check]
depends = ["//api:test", "//web:test"]
```

```toml [api/mise.toml]
[tasks.test]
run = "node --test api.test.mjs"
```

```js [api/api.test.mjs]
import assert from "node:assert/strict"
import test from "node:test"

test("API returns a total", () => {
  const response = { total: 21 * 2 }
  assert.equal(response.total, 42)
})
```

```toml [web/mise.toml]
[tasks.test]
run = "node --test web.test.mjs"
```

```js [web/web.test.mjs]
import assert from "node:assert/strict"
import test from "node:test"

test("show the total", () => {
  const label = (total) => "Total: " + total
  assert.equal(label(42), "Total: 42")
})
```
