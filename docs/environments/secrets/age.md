---
description: "使用 age 加密 mise.toml 中的环境变量，并在 mise 加载环境时解密。"
---

# age 密钥值 <Badge type="warning" text="实验性" />

Store individual secrets in `mise.toml` as [age](https://age-encryption.org)
encrypted values. mise encrypts and decrypts them itself, so you need only an
age identity or an SSH key. Commit the encrypted values and share identities
outside the repository.

::: warning Experimental
age values are experimental. Enable them with `experimental = true` under
`[settings]`, or run `mise settings experimental=true`.
:::

Decrypted values behave like other `[env]` values: your activated shell, tasks
and `mise env` see the plaintext. mise redacts them in task output by default.

## Quick start {#quick-start}

### 1. Get an identity

也可以使用已有的 SSH 密钥 `~/.ssh/id_ed25519` 或 `~/.ssh/id_rsa`，公钥 `.pub` 文件需放在旁边。密钥不能设置口令。mise 不会询问口令，所以有口令的密钥只能加密，不能解密。要使用专用的 age 身份，请创建一个。如果 `age.txt` 已有想保留的身份，请跳过 `age-keygen`：

```sh
mise use -g age
mkdir -p ~/.config/mise
mise exec -- age-keygen -o ~/.config/mise/age.txt
# Public key: age1...
```

The public key is a recipient: share it with people who encrypt values for you.
`age.txt` holds the private identity that decrypts them; keep it outside the
repository.

### 2. Encrypt a value

```sh
mise set --age-encrypt --prompt DB_PASSWORD
# 输入 DB_PASSWORD 的值： [隐藏输入]
```

`--prompt` reads the value without echoing it, so the plaintext stays out of
your shell history. mise writes the ciphertext to `mise.toml`:

```toml [mise.toml]
[env]
DB_PASSWORD = { age = "<base64>" }
```

### 3. Use it

mise decrypts the value before it starts a command or task:

```sh
mise exec -- sh -c 'test -n "$DB_PASSWORD" && echo "DB_PASSWORD is available"'
```

`mise env` and `mise set DB_PASSWORD` print the decrypted value; `mise set`
with no arguments shows `[redacted]`.

## Who can decrypt {#defaults-for-recipients-encryption}

Without recipient flags, `mise set --age-encrypt` encrypts to:

- the public keys of the identities in `~/.config/mise/age.txt`, or in the file
  named by
  [`age.key_file`](/configuration/settings.html#age.key_file) when that setting
  is set
- `~/.ssh/id_ed25519` and `~/.ssh/id_rsa`, when their `.pub` files exist

age 无法同时为后量子密钥（`age1pq1...`，由 age 1.4 起的 `age-keygen` 生成）及传统密钥（X25519 或 SSH）加密同一个值。密钥文件含后量子身份时，mise 仅使用其中的后量子密钥加密，跳过 SSH 密钥。

If none of these exist, the command fails and asks for recipients.

### Share with a team {#share-with-a-team}

Pass `--age-recipient` once for each teammate's age public key, or
`--age-ssh-recipient` with an SSH public key or the path to one.
`--age-key-file` adds the public keys of the identities in another key file as
recipients. When you pass any of these flags, mise encrypts only to the
recipients you name:

```sh
mise set --age-encrypt --prompt \
  --age-recipient age1... \
  --age-ssh-recipient ~/.ssh/teammate.pub \
  DB_PASSWORD
```

To change a value or add a recipient, run `mise set --age-encrypt` again with
the full recipient list. See [`mise set`](/cli/set.html) for every flag.

## Decryption identities {#decryption-identities}

mise tries identities from these sources, in order:

1. The `MISE_AGE_KEY` environment variable, which can hold one or more raw
   `AGE-SECRET-KEY-...` lines or the contents of an age identity file
2. The files in [`age.identity_files`](/configuration/settings.html#age.identity_files)
3. The file in [`age.key_file`](/configuration/settings.html#age.key_file)
4. `~/.config/mise/age.txt`, if it exists
5. The SSH keys in
   [`age.ssh_identity_files`](/configuration/settings.html#age.ssh_identity_files),
   then `~/.ssh/id_ed25519` and `~/.ssh/id_rsa`

前四种来源中的插件身份（`AGE-PLUGIN-...` 行）排列在以上各项之后，因此，如果某个软件身份可解密该值，就会优先使用它，无须调用硬件。见[硬件保护的密钥](#hardware-backed-keys)。

Paths in `age.key_file`, `age.identity_files` and `age.ssh_identity_files`
resolve against the config root of the file that sets them. They support
templates, including <span v-pre>`{{ config_root }}`</span> and values from
`env`. Absolute paths and paths that start with `~` keep their meaning.

Decryption is strict by default: when no identity is found, no identity can
decrypt a value, or the payload is invalid, mise fails instead of continuing
with a partial environment. To skip values it cannot decrypt and resolve the
rest, set [`age.strict`](/configuration/settings.html#age.strict) to `false`:

```sh
mise settings age.strict=false
```

Decrypted values are redacted by default. Set `redact = false` on the variable
to opt out:

```toml [mise.toml]
[env]
DB_PASSWORD = { age = "<base64>", redact = false }
```

## 硬件保护的密钥 {#hardware-backed-keys}

身份可以保存在不会导出私钥的硬件中，例如 Mac 的 Secure Enclave、Linux 上的 TPM 或 YubiKey。age 通过插件访问这些硬件，插件是名为 `age-plugin-<name>` 的程序，持有密钥并为 mise 解封加密的值。mise 支持任何 age 插件，包括：

| 硬件 | 插件 | 安装 |
| ---------------------- | ----------------------------------------------------------------- | -------------------------------- |
| Secure Enclave（macOS） | [age-plugin-se](https://github.com/remko/age-plugin-se) | `mise use -g age-plugin-se` |
| TPM 2.0（Linux） | [age-plugin-tpm](https://github.com/Foxboron/age-plugin-tpm) | `mise use -g age-plugin-tpm` |
| YubiKey（PIV） | [age-plugin-yubikey](https://github.com/str4d/age-plugin-yubikey) | `mise use -g age-plugin-yubikey` |

mise 先在 `PATH` 中查找插件，再查找已安装的工具，因此通过 `mise use -g` 安装的插件无需激活 mise 也能使用。mise 不会通过 mise shim 运行插件。

插件身份文件包含一行 `AGE-PLUGIN-<NAME>-1...`。该行仅是硬件中密钥的句柄，私钥仍留在硬件上。请在 [`age.identity_files`](/configuration/settings.html#age.identity_files) 或 [`age.key_file`](/configuration/settings.html#age.key_file) 中指定该文件，或将 `MISE_AGE_KEY` 设为文件内容。

### 通过 Touch ID 使用 Secure Enclave {#secure-enclave}

在 Secure Enclave 中创建每次解密都需要 Touch ID 的密钥。要在 Touch ID 不可用时允许输入登录密码，可以改用 `--access-control=any-biometry-or-passcode`：

```sh
mise use -g age-plugin-se
mise exec -- age-plugin-se keygen --access-control=any-biometry -o ~/.config/mise/se.txt
# Public key: age1se1...
```

向 mise 指定身份所在的位置：

```toml [~/.config/mise/config.toml]
[settings.age]
identity_files = ["~/.config/mise/se.txt"]
```

为公钥加密时，也请同时为存放在安全位置的备用软件身份加密：Secure Enclave 密钥无法从 Mac 导出，所以仅能用它解密的值会随 Mac 丢失而无法恢复。

```sh
mise set --age-encrypt --prompt \
  --age-recipient age1se1... \
  --age-recipient age1... \
  DB_PASSWORD
```

```toml [mise.toml]
[env]
DB_PASSWORD = { age = "<base64>" }
```

运行需要 `DB_PASSWORD` 的命令时，macOS 会要求使用 Touch ID。

### 插件何时运行 {#when-plugins-run}

- mise 仅在没有软件身份能解密某个值时才会启动插件。若该值已为本机拥有的 SSH 密钥或 `age.txt` 身份加密，就不会启动插件。
- 如果环境中有多个由硬件加密的值，mise 会在同一个插件会话中解封它们，并在命令余下的执行期间保留解封后的密钥。是否可对所有值仅提示一次 Touch ID 或 PIN 取决于插件，例如 age-plugin-yubikey 会在每次会话中询问一次 PIN。
- 为插件接收方（`age1se1...`、`age1yubikey1...`）加密也会运行插件，但无需硬件。
- 插件消息写入标准错误流。插件请求 PIN 或口令时，mise 会在终端提示；没有终端时，解密会失败，并在错误中说明插件请求的内容。Touch ID 等确认操作通过插件自己的对话框进行。

如果身份文件指定了尚未安装的插件，mise 会在解密失败时说明缺少哪个插件以及如何安装。

### Secretive 及其他 SSH 代理 {#ssh-agents}

硬件中存放的 SSH 密钥，例如 [Secretive](https://github.com/maxgoedjen/secretive) 保存在 Secure Enclave 中的密钥，不能作为 age 的 SSH 身份或接收方。age 只支持 `ssh-ed25519` 和 `ssh-rsa` 密钥，而 Secretive 的密钥是 ECDSA P-256；age 也无法通过 SSH 代理解密。在 macOS 上，可通过 age-plugin-se 使用 Secure Enclave 中的密钥。

## Storage format {#storage-format}

The stored payload is base64-encoded age ciphertext, not encoded plaintext.
mise writes small values as `KEY = { age = "<base64>" }`. When the ciphertext is
larger than 1 KiB, mise compresses it with zstd and writes
`KEY = { age = { value = "<base64>", format = "zstd" } }`. When reading, mise
also accepts the table form without `format` or with `format = "raw"`, which
both mean uncompressed.

## 设置

<script setup>
import Settings from '/components/settings.vue';
</script>
<Settings child="age" :level="3" />
