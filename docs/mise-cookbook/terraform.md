---
description: "将针对子目录的 Terraform 或 OpenTofu 命令定义为 mise 任务：init、check、plan 和 apply。"
---

# Terraform 与 OpenTofu {#terraform-and-opentofu}

为项目固定 Terraform 或 OpenTofu 的版本，在 `terraform/` 子目录中运行 init、validate、plan 和 apply，无需反复传入 `-chdir`。可以在运行之间缓存 `init`、安全地应用已保存的计划文件，并用 `MISE_ENV` 切换环境。

此示例假设 `terraform/` 目录包含 `.tf` 文件和 `.terraform.lock.hcl`，且当前环境已提供相应的提供程序凭据。

## 从子目录运行 Terraform {#managing-terraform-opentofu-projects}

[任务模板](/tasks/templates.html)为所有 Terraform 任务统一设置 `dir = "terraform"`，同时让其他项目任务继续在仓库根目录运行。如果仓库仅包含 Terraform 任务，也可以在 [`[task_config]`](/tasks/task-configuration.html#task_config.dir) 下设置 `dir = "terraform"`。

```toml [mise.toml]
[tools]
terraform = "1"

[task_templates.terraform]
dir = "terraform"

[tasks."terraform:init"]
extends = "terraform"
description = "Initialize providers and backend"
sources = ["**/*.tf", ".terraform.lock.hcl"]
outputs = [".terraform"]
run = "terraform init"

[tasks."terraform:format"]
extends = "terraform"
description = "Format Terraform files"
run = "terraform fmt -recursive"

[tasks."terraform:format-check"]
extends = "terraform"
description = "Check formatting without modifying files"
run = "terraform fmt -check -recursive"

[tasks."terraform:validate"]
extends = "terraform"
description = "Validate the configuration"
depends = ["terraform:init"]
run = "terraform validate"

[tasks."terraform:check"]
description = "Check formatting and validate the configuration"
depends = ["terraform:format-check", "terraform:validate"]

[tasks."terraform:plan"]
extends = "terraform"
description = "Create an execution plan for the active workspace"
depends = ["terraform:init"]
run = '''terraform plan -out="tfplan-{{ env.TF_WORKSPACE | default(value='default') }}"'''

[tasks."terraform:apply"]
extends = "terraform"
description = "Apply the saved execution plan"
confirm = { message = "Apply the saved Terraform plan?", default = "no" }
run = [
  '''terraform apply "tfplan-{{ env.TF_WORKSPACE | default(value='default') }}"''',
  '''rm -f "tfplan-{{ env.TF_WORKSPACE | default(value='default') }}"''',
]
run_windows = [
  '''terraform apply "tfplan-{{ env.TF_WORKSPACE | default(value='default') }}"''',
  '''del /f /q "tfplan-{{ env.TF_WORKSPACE | default(value='default') }}"''',
]

[tasks."terraform:destroy"]
extends = "terraform"
description = "Destroy the managed infrastructure"
depends = ["terraform:init"]
interactive = true
run = "terraform destroy"
```

由于 `sources` 和 `outputs` 都相对于任务的 `dir` 解析，`terraform:init` 会将 `terraform/**/*.tf` 和 `terraform/.terraform.lock.hcl` 与 `terraform/.terraform` 对照，并在没有变化时跳过 `terraform init`。升级提供程序、修改 `.tf` 文件以外的后端配置，或上次 `terraform:init` 中途失败、留下不完整的 `.terraform` 目录时，使用 `mise run --force terraform:init`。对于不带后端凭据执行 `terraform validate` 的 CI 任务，请在专用 CI 任务中运行 `terraform init -backend=false`。

运行检查，生成并审阅计划，然后应用这份具体的计划：

```sh
mise run terraform:check
mise run terraform:plan
mise run terraform:apply
```

`terraform:plan` 根据 `TF_WORKSPACE` 写入 `terraform/tfplan-<workspace>`（如果没有设置 `TF_WORKSPACE`，默认使用 `terraform/tfplan-default`），将预发布环境和生产环境的计划分开。请通过 `TF_WORKSPACE` 或 `mise -E <env>` 选择工作区，无需使用 `terraform workspace select`，这样计划文件名便始终与当前工作区一致。`terraform:apply` 会通过 [`confirm`](/tasks/task-configuration.html#confirm) 提示确认（默认为 `no`），随后应用该工作区保存的计划，确保审阅和应用之间没有偏差，最后移除已经应用的计划文件。`terraform:destroy` 设置 [`interactive = true`](/tasks/task-configuration.html#interactive)，让 Terraform 自身的确认提示使用终端。

将 `terraform/.terraform/` 和 `terraform/tfplan-*` 加入 `.gitignore`，因为保存的计划文件可能包含敏感值。

## 使用 OpenTofu {#use-opentofu}

将 `terraform = "1"` 替换为 `opentofu = "1"`，然后将每个任务中的 `terraform` 命令替换为 `tofu`。可以保留 `terraform/` 目录和任务名称，也可以按仓库惯例重命名。

## 从 `.terraform-version` 读取版本 {#read-the-version-from-terraform-version}

如果项目已有 `.terraform-version`（tfenv）或 `.opentofu-version`（tofuenv）文件，请将其启用为[工具原生的版本文件](/dev-tools/versions.html#idiomatic-version-files)，这样无需在 `[tools]` 下设置版本：

```toml [mise.toml]
[settings]
idiomatic_version_file_enable_tools = ["terraform"]
```

对于 `.opentofu-version`，请使用 `"opentofu"`。

## 用 `MISE_ENV` 管理预发布和生产环境 {#multi-environment-with-mise-env}

使用[配置环境](/configuration/environments.html)，将各环境的 Terraform 变量和工作区名称分别保存在与 `mise.toml` 同目录的文件中：

::: code-group

```toml [mise.staging.toml]
[env]
TF_WORKSPACE = "staging"
TF_VAR_environment = "staging"
```

```toml [mise.prod.toml]
[env]
TF_WORKSPACE = "prod"
TF_VAR_environment = "prod"
```

:::

使用 `-E` 或 `MISE_ENV` 选择环境：

```sh
mise -E staging run terraform:plan
mise -E staging run terraform:apply
mise -E prod run terraform:plan
```

由于加载环境文件时仍保留 `mise.toml` 作为基础配置，同一组 `terraform:*` 任务会指向你选定的环境。

## 提供凭据和敏感变量 {#load-credentials-from-a-dotenv-file}

本地开发使用未跟踪的 dotenv 文件时，可用 [`_.file`](/environments/#env-file) 加载它，并启用 `redact = true`，让 mise 在采集任务输出时隐藏这些值：

```toml [mise.toml]
[env]
_.file = { path = ".env", redact = true }
```

明文 `.env` 和 `*.tfvars` 文件请勿纳入版本控制。对于团队协作和 CI，请参阅[密钥管理](/environments/secrets/)，了解如何用 [fnox](/environments/secrets/fnox.html) 从密钥管理器获取凭据和 `TF_VAR_*` 值，或用 [SOPS](/environments/secrets/sops.html) 解密已提交的文件。
