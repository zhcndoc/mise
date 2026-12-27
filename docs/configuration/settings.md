---
description: "调整 mise 安装工具、加载配置和运行任务的方式，并了解同一设置在多个位置定义时哪个值优先。"
outline: [2, 3]
---

# 设置 {#settings}

<script setup>
import SettingsFinder from "/components/settings-finder.vue";
import Settings from '/components/settings.vue';
</script>

Settings change how mise itself behaves, such as how many jobs run at once, how
downloads are verified and how tasks print output. Set them with
`mise settings` or under `[settings]` in a config file. Variables for your
own programs belong in [`[env]`](/environments/) instead.

<SettingsFinder />

## 更改设置 {#change-a-setting}

[`mise settings set`](/cli/settings/set.html) writes to the global config,
`~/.config/mise/config.toml`. Add `--local` to write to the project config
instead, normally `mise.toml` (see
[which file mise writes to](/configuration.html#target-file-for-write-operations)):

```sh
mise settings jobs=4          # global config
mise settings --local jobs=2  # project config
mise settings unset --local jobs  # remove the project value
mise settings add disable_hints python_multi  # append to a list setting
```

The same settings in TOML:

```toml
[settings]
jobs = 4

[settings.node]
compile = true # the node.compile setting
```

A dotted name such as `node.compile` is a table under `[settings]`. Each entry
in the [reference](#reference) lists the setting's environment variable,
usually `MISE_` followed by the name in upper case with dots replaced by
underscores, such as `MISE_NODE_COMPILE`.

To see what mise uses:

```sh
mise settings get jobs           # the value in effect here
mise settings ls                 # values set in config files, with each file
mise settings ls --all           # every setting, including defaults
```

## Which value wins

When a setting is set in more than one place, mise uses the first of these that
sets it:

1. A command-line flag, such as `--jobs` or `--yes` (see
   [global flags](/cli/#global-flags))
2. The setting's environment variable, such as `MISE_JOBS`
3. [全局覆盖文件](/configuration.html#override-file) `~/.config/mise/config.override.toml` 中的 `[settings]`
4. 项目配置中的 `[settings]`，优先使用最靠近当前目录的文件。同一目录内，`mise.local.toml` 优先于 `mise.toml`
5. 全局配置 `~/.config/mise/config.toml` 中的 `[settings]`
6. 系统配置 `/etc/mise/config.toml` 中的 `[settings]`
7. 默认值

少数设置会跨配置文件合并。对这些设置而言，环境变量仍会替换合并后的值：

- [`idiomatic_version_file_enable_tools`](/configuration/settings.html#idiomatic_version_file_enable_tools) 合并所有文件中的列表。空列表会清除所有较低优先级文件中的工具。
- [`minimum_release_age_excludes`](/configuration/settings.html#minimum_release_age_excludes) 合并所有文件中的列表。
- [`aqua.registries`](/dev-tools/backends/aqua.html#aqua.registries) 合并列表，并优先搜索较高优先级文件中的注册表。
- [`url_replacements`](/configuration/settings.html#url_replacements) 合并规则。较高优先级文件的规则先应用，遇到相同的键时以该文件为准。

在[安全模式](/security.html#safe-mode)下，mise 会忽略项目配置中的 `[settings]`。

## Settings with restricted locations

Most settings work in every place listed above. Three kinds do not, and the
reference marks each of them with a badge.

### Global-only settings

Settings with the <Badge type="info" text="global only" /> badge take effect
only in the global or system config, or in their environment variable where
they have one, so a repository you clone cannot set them. Most of them control
what mise runs, trusts, downloads or writes on your machine, or whether it asks
before acting, such as [`yes`](/configuration/settings.html#yes),
[`trusted_config_paths`](/configuration/settings.html#trusted_config_paths), [`paranoid`](/configuration/settings.html#paranoid),
[`github.credential_command`](/configuration/settings.html#github.credential_command),
[`self_update.auto`](/configuration/settings.html#self_update.auto) and [`shims_dir`](/configuration/settings.html#shims_dir). In
project config, mise ignores them and prints a warning:

```text
mise WARN  yes in non-global config /home/me/app/mise.toml is ignored for security reasons
```

[`write_targets`](/configuration/settings.html#write_targets) 设置仅适用于写入全局配置的命令，因此只有在此类命令即将使用被忽略的值时才会发出警告，并显示实际写入的文件。

`mise settings --local` and `mise settings add --local` refuse these
settings. Drop `--local` to write them to the global config, or use the
environment variable.

### Settings read before config files {#early-initialization}

标有 <Badge type="info" text="miserc" /> 的设置决定 mise 加载哪些配置文件，因此 mise 会先于任何 `mise.toml` 读取它们。包括 [`env`](/configuration/settings.html#env)、[`auto_env`](/configuration/settings.html#auto_env)、[`env_conf_d`](/configuration/settings.html#env_conf_d)、[`env_sets`](/configuration/settings.html#env_sets)、[`ceiling_paths`](/configuration/settings.html#ceiling_paths)、[`ignored_config_paths`](/configuration/settings.html#ignored_config_paths)、[`override_config_filenames`](/configuration/settings.html#override_config_filenames) 和 [`override_tool_versions_filenames`](/configuration/settings.html#override_tool_versions_filenames)。请直接在 [`.miserc.toml` 文件](/configuration.html#miserc)中设置，无需 `[settings]` 表，也可以使用相应环境变量。`env` 还支持 `-E` 或 `--env`。

```toml [.miserc.toml]
env = ["development"]
```

Under `[settings]` in `mise.toml` or the global config they have no effect.
`mise settings` refuses them and names the `miserc.toml` file or variable to
use, so edit `.miserc.toml` yourself.

### Environment-only settings

Settings with the <Badge type="info" text="env only" /> badge name the config
files themselves, so they work only as environment variables:
[`default_config_filename`](/configuration/settings.html#default_config_filename),
[`default_tool_versions_filename`](/configuration/settings.html#default_tool_versions_filename),
[`global_config_file`](/configuration/settings.html#global_config_file),
[`global_config_root`](/configuration/settings.html#global_config_root) and
[`system_config_file`](/configuration/settings.html#system_config_file). `mise settings` refuses them,
and mise ignores them, with a warning, in every config file, including the
global one. A `.miserc.toml` ignores them without a warning.

Environment variables that are not settings, such as `MISE_DATA_DIR`, are
listed in [`MISE_*` variables](/configuration/environment-variables.html).

## Reference

<Settings :level="3" index />
