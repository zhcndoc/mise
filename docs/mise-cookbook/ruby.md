---
description: "从 Rails 应用的 .ruby-version 读取 Ruby 版本，并将 Bundler 和 Rails 命令作为 mise 任务运行。"
---

# Ruby on Rails

根据现有 Rails 应用的 `.ruby-version` 固定 Ruby，配置环境默认值，将 Bundler 安装纳入任务，并可用守护进程管理 PostgreSQL 和 Redis。此示例假定项目有 `Gemfile`、`Gemfile.lock`、`bin/rails` 和 `.ruby-version`，且开发分组中包含 RuboCop。

## 使用应用的 `.ruby-version` {#a-ruby-on-rails-project}

```toml [mise.toml]
[settings]
idiomatic_version_file_enable_tools = ["ruby"]

[env]
RAILS_ENV = { default = "development" }
DATABASE_URL = { default = "postgres://localhost:5432/app_development" }
_.file = ".env"

[tasks.install]
description = "Install gem dependencies with Bundler"
alias = "i"
skip_if = "bundle check"
run = "bundle install"

[tasks.server]
description = "Start the Rails server"
alias = "s"
depends = ["install"]
interactive = true
run = "bin/rails server"

[tasks.test]
description = "Run the Rails test suite"
alias = "t"
depends = ["install"]
env = { RAILS_ENV = "test", DATABASE_URL = "${TEST_DATABASE_URL:-postgres://localhost:5432/app_test}" }
run = "bin/rails test"

[tasks.lint]
description = "Run RuboCop"
alias = "l"
depends = ["install"]
run = "bundle exec rubocop"
```

`idiomatic_version_file_enable_tools = ["ruby"]` 会让 mise 读取 `.ruby-version`（会忽略开头的 `ruby-`，如 `ruby-3.4.7`），因此团队及 CI 共用一份 Ruby 版本声明。如果应用没有 `.ruby-version`，则可以在 `[tools]` 下声明 `ruby = "4.0"`。mise 读取的其他文件见[版本文件](/lang/ruby.html#version-files)。

在 `[env]` 下，`RAILS_ENV` 和 `DATABASE_URL` 使用 [`default`](/environments/#defaults)，以便在没有 `.env` 文件设置它们时允许 CI 或 Shell 覆盖。[`_.file = ".env"`](/environments/#env-file) 会在 `.env` 存在时加载可选的本地覆盖（请将 `.env` 排除在版本控制之外）。`.env` 中的值优先于默认值和外层 Shell；若想让 Shell 优先，请从 `.env` 中省略该变量。由于 Rails 的测试环境也会读取 `DATABASE_URL`，`tasks.test` 会用 `TEST_DATABASE_URL`（回退到 `app_test`）覆盖 `DATABASE_URL`，避免测试触及 `app_development`。

`tasks.install` 使用 [`skip_if = "bundle check"`](/tasks/incremental-builds.html#skip-if)，因此运行 `depends = ["install"]` 时，如果当前 Ruby 已装好锁定的 gem，就会跳过 `bundle install`。`tasks.server` 设置 [`interactive = true`](/tasks/task-configuration.html#interactive)，让 Rails 服务器直接使用终端的标准输入、标准输出和标准错误，确保 ANSI 日志、Ctrl-C 退出和 `binding.irb` 等调试器提示正常工作。

从项目根目录运行 `mise run test`、`mise run lint` 或 `mise run server`。需要时，mise 会先安装 Ruby 并运行 `bundle install`。应用仍负责通过自身的 `bin/setup` 或 `bin/rails db:prepare` 创建和迁移数据库。

如果你的平台有对应的预编译构建，mise 会安装预编译版 Ruby。有关源码构建及所需系统库，请参阅[使用 ruby-build 编译](/lang/ruby.html#compiling-with-ruby-build)。

## 使用 `[deps.bundler]` 自动管理 gem {#manage-gems-with-deps-bundler}

实验性的 [`[deps.bundler]`](/dev-tools/deps.html) 提供程序会替代手动的 `install` 任务。当 gem 已过期时，它会在 `mise run` 和 `mise exec` 之前自动执行 `bundle install`。默认跟踪 `Gemfile`、`Gemfile.lock`、可选的 `vendor/bundle/` 和已解析的 Ruby 版本：

```toml [mise.toml]
[settings]
experimental = true
idiomatic_version_file_enable_tools = ["ruby"]

[deps.bundler]
auto = true
skip_if = "bundle check --dry-run"

[tasks.server]
description = "Start the Rails server"
alias = "s"
interactive = true
run = "bin/rails server"

[tasks.test]
description = "Run the Rails test suite"
alias = "t"
env = { RAILS_ENV = "test", DATABASE_URL = "${TEST_DATABASE_URL:-postgres://localhost:5432/app_test}" }
run = "bin/rails test"

[tasks.lint]
description = "Run RuboCop"
alias = "l"
run = "bundle exec rubocop"
```

设置 [`skip_if`](/dev-tools/deps.html#skip-if) 后，会用 Bundler 自身的检查替代 mise 对文件和 Ruby 版本的跟踪：只根据 `bundle check --dry-run` 的退出状态判断是否为最新状态。gem 位于项目目录外（例如由多个 Git 工作树共享）时，这会很方便。如果希望 `Gemfile`、`Gemfile.lock` 或当前 Ruby 版本一有变化，mise 就重跑 `bundle install`，请省略 `skip_if`。可以用以下命令检查提供程序是否已同步，或手动运行：

```sh
mise deps install bundler --explain
mise deps install bundler
```

## 通过守护进程运行 PostgreSQL 和 Redis {#run-services-with-daemons}

如果本地开发不使用单独的 Docker Compose 文件，可以用[服务预设](/daemons/presets.html)将 PostgreSQL 和 Redis 声明为实验性的[项目守护进程](/daemons.html)。预设会安装服务器、等待就绪检查通过，并导出 `DATABASE_URL` 和 `REDIS_URL` 等连接变量：

```toml [mise.toml]
[settings]
experimental = true
idiomatic_version_file_enable_tools = ["ruby"]

[deps.bundler]
auto = true

[daemons]
redis = "8"

[daemons.postgres]
preset = "postgres"
version = "18"
options.database = "app_development"

[tasks.server]
description = "Start the Rails server with PostgreSQL and Redis"
alias = "s"
daemons = ["postgres", "redis"]
interactive = true
run = "bin/rails server"

[tasks.test]
description = "Run the Rails test suite with PostgreSQL and Redis"
alias = "t"
daemons = ["postgres", "redis"]
env = { RAILS_ENV = "test", DATABASE_URL = "postgres://${PGUSER:-postgres}@${PGHOST:-127.0.0.1}:${PGPORT:-5432}/app_test" }
run = "bin/rails test"
```

运行 `mise run server` 或 `mise run test` 时，`[deps.bundler]` 会安装缺失或过期的 gem。如果 PostgreSQL 和 Redis 尚未运行，mise 会启动它们，并等到两者就绪。它们会在任务调用之间持续运行，加快反复测试；用完后请运行 `mise daemons stop`。请省略 `[env]` 中的顶层 `DATABASE_URL`，使 `tasks.server` 获取 `postgres` 预设中的 `DATABASE_URL`（`app_development`），而 `tasks.test` 会覆盖 `DATABASE_URL`，使用同一 PostgreSQL 服务器上单独的 `app_test` 数据库（以 `RAILS_ENV=test` 和该 `DATABASE_URL` 运行一次 `bin/rails db:prepare` 来创建它）。
