---
description: "通过 mise 安装 CMake，并为 C++ 项目定义配置、构建和清理任务。"
---

# C++ 与 CMake {#c-and-cmake}

为 C++ 项目固定 CMake 和 Ninja，在 `[env]` 中设置编译器标志和 `compile_commands.json`，使用 `[doctor.checks]` 检查主机构建依赖，并把配置、构建、测试和清理作为可缓存任务运行。

请先通过操作系统的开发工具安装 C++ 编译器，因为 CMake 和 Ninja 不会安装编译器。

## 构建和测试 CMake 项目 {#a-c-project-with-cmake}

此示例结合 CMake 和 Ninja，默认并行构建，并为 `clangd` 等语言服务器生成 `build/compile_commands.json`：

```toml [mise.toml]
[tools]
cmake = "4"
ninja = "1"

[env]
CMAKE_GENERATOR = "Ninja"
CMAKE_BUILD_TYPE = { default = "Debug" }
CMAKE_EXPORT_COMPILE_COMMANDS = "ON"

[tasks.configure]
description = "Configure the CMake build with Ninja"
sources = ["CMakeLists.txt"]
outputs = [
  "build/{{ env.CMAKE_BUILD_TYPE }}/build.ninja",
  "build/{{ env.CMAKE_BUILD_TYPE }}/compile_commands.json",
]
run = "cmake -S . -B build/{{ env.CMAKE_BUILD_TYPE }} -DCMAKE_BUILD_TYPE={{ env.CMAKE_BUILD_TYPE }}"

[tasks.build]
description = "Build the project"
alias = "b"
depends = ["configure"]
sources = [
  "CMakeLists.txt",
  "build/{{ env.CMAKE_BUILD_TYPE }}/build.ninja",
  "src/**/*",
]
outputs = ["build/{{ env.CMAKE_BUILD_TYPE }}/app{% if os() == 'windows' %}.exe{% endif %}"]
run = "cmake --build build/{{ env.CMAKE_BUILD_TYPE }}"

[tasks.test]
description = "Run tests with CTest"
alias = "t"
depends = ["build"]
run = "ctest --test-dir build/{{ env.CMAKE_BUILD_TYPE }} --output-on-failure"

[tasks.clean]
description = "Remove compiled targets and keep the CMake configuration"
alias = "c"
run = "cmake --build build/{{ env.CMAKE_BUILD_TYPE }} --target clean"
```

`CMAKE_BUILD_TYPE = { default = "Debug" }` 默认在 `build/Debug/` 中构建调试版。设置 `CMAKE_BUILD_TYPE=Release` 时，目标切换为 `build/Release/`。这样切换构建类型时，可以分别保留缓存和二进制文件，避免互相失效：

```sh
CMAKE_BUILD_TYPE=Release mise run test
```

`configure` 跟踪 `build.ninja` 和 `compile_commands.json`，`build` 则依赖 `build.ninja` 和 `src/**/*`。因此 `CMakeLists.txt` 未变时，mise 会跳过重新配置；`src/` 下的源文件早于已构建二进制文件时，会跳过重新编译。项目规模较大时，请扩充 `sources`，涵盖 `**/CMakeLists.txt`、`cmake/**/*.cmake` 和 `include/**/*` 等子目录。

要运行示例，请在 `mise.toml` 同目录添加 `CMakeLists.txt` 和 `src/main.cpp`。`cmake_minimum_required` 声明项目支持的最低 CMake 版本，`[tools]` 则选择实际用于构建的版本：

```cmake [CMakeLists.txt]
cmake_minimum_required(VERSION 3.20)
project(app LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(app src/main.cpp)

enable_testing()
add_test(NAME smoke COMMAND app)
```

```cpp [src/main.cpp]
#include <iostream>

int main() {
    std::cout << "Hello from CMake and Ninja\n";
}
```

在项目根目录运行完整的构建和测试流程：

```sh
mise run test
```

`mise run test` 会按需安装 CMake 和 Ninja、配置 `build/Debug/`、编译 `build/Debug/app` 并运行 CTest。直接执行 `./build/Debug/app` 可检查二进制文件，也可运行 `mise run clean` 移除编译目标并保留 CMake 缓存。将 `build/` 加入 `.gitignore`。

在 Windows 上，从 Visual Studio 开发人员命令提示符运行 Ninja 时，它会找到 MSVC 编译器，并写入 `build/Debug/app.exe`（与上面的条件输出路径一致）。如果移除 `CMAKE_GENERATOR = "Ninja"`，改用 Visual Studio 或 Ninja Multi-Config 等多配置生成器，请为 `cmake --build` 传入 `--config Debug`（或 `Release`），使用 `ctest -C Debug`，并按该生成器的布局更新 `configure.outputs`（例如改为 `build/CMakeCache.txt`）和 `build.outputs`。生成器选项见 [CMake 命令行参考](https://cmake.org/cmake/help/latest/manual/cmake.1.html)。

## 检查和安装系统依赖 {#system-prerequisites}

在 [`[doctor.checks]`](/configuration/project-diagnostics.html) 中声明检查，让队友和 CI 在构建前验证主机编译器和原生库。如果还希望 mise 按需安装缺少的操作系统软件包，请结合 [`[bootstrap.packages]`](/bootstrap/packages/) 使用：

```toml [mise.toml]
[doctor.checks.compiler]
description = "A C++ compiler is available"
run = "command -v c++ >/dev/null || command -v g++ >/dev/null || command -v clang++ >/dev/null"
hint = "Install a C++ compiler with `mise bootstrap packages apply` on Linux, or `xcode-select --install` on macOS."
os = ["linux", "macos"]

[doctor.checks.openssl]
description = "OpenSSL development headers are discoverable"
run = """
if [ "$(uname -s)" = "Darwin" ] && command -v brew >/dev/null; then
  export PKG_CONFIG_PATH="$(brew --prefix openssl@3)/lib/pkgconfig${PKG_CONFIG_PATH:+:$PKG_CONFIG_PATH}"
fi
pkg-config --exists openssl
"""
hint = "Run `mise bootstrap packages apply` to install pkg-config and OpenSSL development files."
os = ["linux", "macos"]

[bootstrap.packages]
"apt:build-essential" = "latest"
"dnf:gcc-c++" = "latest"
pkg-config = { names = { apt = "pkg-config", dnf = "pkgconf-pkg-config", brew = "pkgconf" } }
openssl = { names = { apt = "libssl-dev", dnf = "openssl-devel", brew = "openssl@3" } }
```

检查当前机器是否满足项目要求：

```sh
mise doctor project
```

预览并安装 `[bootstrap.packages]` 中声明但尚未安装的系统软件包：

```sh
mise bootstrap packages status
mise bootstrap packages apply --dry-run
mise bootstrap packages apply
```

`mise doctor project` 按需检查要求，不会自行安装软件包；`mise bootstrap packages apply` 只会安装主机软件包管理器适用的包。在 macOS 上，请确认 Homebrew 的 `bin` 目录位于 `PATH` 上（例如在 Apple Silicon 上使用 `eval "$(/opt/homebrew/bin/brew shellenv)"`），这样就能找到 `pkg-config`。此外，由于 Homebrew 的 `openssl@3` 配方仅安装在自己的目录中，请导出 `PKG_CONFIG_PATH="$(brew --prefix openssl@3)/lib/pkgconfig"`（如果使用 CMake 的 `find_package(OpenSSL)`，则导出 `OPENSSL_ROOT_DIR="$(brew --prefix openssl@3)"`）。
