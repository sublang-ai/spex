<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=4c19ecebe77459db59cc95869b6fa03d77d411135c0252304b9c406833dce5df own=d41c20c82bca0def360d374101f248899c1a1fbb41807481fed69f7923adc013 -->
> 本文件是 `prerequisites.md` 的简体中文译本，供人阅读。代理使用的是原文件。

# 前提条件

在步骤 1 之前，在项目根目录下检查一次这些工具。检查时不做任何改动，也不获取任何东西，只使用机器上已有的东西。

| 工具 | 检查 | 谁需要它 |
| --- | --- | --- |
| Node 22.15 或更新版本 | `node --version` | `spex` 命令 |
| `spex` | 路径上的 `spex`，否则用项目的 `node_modules/.bin/spex`：它的 `--version`，`verify --help` 列出 `--full` 和 `--output`，以及 `guard --help` 列出带 `--provers` 的 `bundle`、`read` 和 `tools` | 每一步 |
| Java 11 或更高版本 | `spex guard tools` 的 `Java:` 行 | `spex verify` |
| 证明系统 | `spex guard tools` 的 `Proof system:` 行 | 实际检查证明 |

`spex guard tools` 按 `spex verify` 的方式查找 Java、TLC 和证明系统，不获取任何东西。
每一行给出找到的版本和找到它的位置，或者给出 `none` 以及 `spex verify` 会给出的原因。
还没有可运行的 `spex` 时，Java 和证明系统暂不检查：如实说明，等用户同意获取 Spex 之后再运行这条命令。
`Proof system:` 行显示 `none` 时，代理的 shell 可能没有加载用户的配置文件，`SPEX_TLAPM` 也可能指向一个已经不在的文件：分别对 `~/.local/tlapm/bin/tlapm`、本技能先前解压的每个 `~/.local/tlapm.*/tlapm/bin/tlapm`、`command -v tlapm` 的绝对路径以及你知道的其他副本运行 `SPEX_TLAPM=<file> spex guard tools`，若有哪个文件的那一行给出了版本，提议使用它。
没有人应答时，就使用它并说明这一点：这不算安装。
TLC 无需检查：`spex verify` 会下载它锁定的那一个 TLC，还没下载时 `TLC:` 行会说明这一点；在连不上下载地址的机器上，可用 `SPEX_TLC_JAR`。
这次查看之后工具仍可能变化，由 `spex verify` 作最终判断：即使这条命令找到了 Java 或证明系统，若 `spex verify` 的报告后来指出它们的问题，按 results.md 中的那一行处理：Java 见[无法被检查的守卫](results.zh-CN.md#无法被检查的守卫)，证明系统见[证明为什么不被接受](results.zh-CN.md#证明为什么不被接受)。

## 报告并询问

用一条消息告诉用户你找到了什么（附上各自的版本），以及缺少什么。
对每个缺少的工具，说明你要安装什么、从哪里获取、装到哪里，然后询问用户。
只安装用户在本次对话中同意安装的东西。
要求守护某项行为或起草守卫并不等于这种同意；明确要求你安装前提条件的请求才是。
没有人应答时，什么也不要安装，并在输出中说明缺少什么。

## 安装

- **Spex**：两处都没有 `spex` 时，`npx @sublang/spex` 会从 npm 获取这个包，这和其他安装一样。用户同意后，先运行 `npx @sublang/spex --version`，读取它第一次运行报告的版本，之后的每条命令都以 `npx @sublang/spex@<version>` 使用这一确切版本，因为不带版本的 `npx @sublang/spex` 以后可能解析到更新的构建。绝不切换 `spex` 构建：缺少某个选项时，报告它并停止。
- **Node**：缺少 Node 或版本低于 22.15 时，提议使用机器上已有的版本管理器；没有的话交给用户处理。
- **Java**：通过机器上已有的包管理器，或按用户指定的方式，安装 11 或更高版本的 JRE 或 JDK。安装需要管理员权限或密码时，把命令交给用户，不要自己运行。然后以新安装的文件夹运行 `JAVA_HOME=<folder> spex guard tools`，查看它的 `Java:` 行。
- **证明系统**：其维护者发布的滚动构建 [1.6.0-pre](https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre)，x86-64 上的 Linux 用 `tlapm-1.6.0-pre-x86_64-linux-gnu.tar.gz`，Apple 芯片上的 macOS 用 `tlapm-1.6.0-pre-arm64-darwin.tar.gz`。把它解压到项目之外的一个新文件夹，绝不覆盖已有的安装，并记下打印出的文件夹：

  ```sh
  mkdir -p ~/.local && dir=$(mktemp -d ~/.local/tlapm.XXXXXX) && echo "$dir"
  curl -fsSL https://github.com/tlaplus/tlapm/releases/download/1.6.0-pre/<file> | tar -xz -C "$dir"
  ```

  只有 `SPEX_TLAPM=<folder>/tlapm/bin/tlapm spex guard tools` 给出它的版本后，才采用 `<folder>/tlapm/bin/tlapm`。
  主机没有这样的构建时，如实说明：由用户提供一个构建，或者如下文所述，在没有它的情况下继续起草。

## 安装之后

在一条 shell 命令中设置的变量，既到不了你之后的命令，也到不了你的子代理。
你运行的每一次 `spex verify` 都要带上以绝对路径指名所采用的 `tlapm` 的 `SPEX_TLAPM`，并在给每个 Prover 的消息中把 `<tlapm>` 填为同一个路径。
若你安装了 Java，每一次 `spex verify` 也要带上指名其文件夹的 `JAVA_HOME`，因为已设为另一个 Java 的 `JAVA_HOME` 会先于路径被使用。
告诉用户让以后的运行也能找到它们的那几行，例如在 shell 配置文件中加入 `export SPEX_TLAPM="<folder>/tlapm/bin/tlapm"`；只有在用户要求时才由你添加。
带上这些变量再运行一次 `spex guard tools`，报告找到的版本。

用户拒绝安装时：

- Spex 或 Java：`spex verify` 无法检查守卫，起草无法继续。如实说明并停止。
- 证明系统：继续进行。Spex 从检查记录中取用已被接受的证明时，如实报告这一点。需要实际检查证明时，按步骤 6 所述，报告证明尚未检查。
