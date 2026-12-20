<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=9cff7d36a8b8f9724a818c7aaf00bde7c37bc20588bd9d6ec1e0b0195af54c0a own=568d008c2af5ea45ae463078114c98089eede88e577e4823cdbb7ea7eebe41e6 -->
> 本文件是 `prerequisites.md` 的简体中文译本，供人阅读。代理使用的是原文件。

# 前提条件

在步骤 1 之前检查一次这些工具，检查时不做任何改动。

| 工具 | 检查 | 谁需要它 |
| --- | --- | --- |
| Node 22.15 或更新版本 | `node --version` | `spex` 命令 |
| `spex`，未安装 `spex` 时用 `npx @sublang/spex` | `spex --version`，以及 `spex verify --help` 列出 `--full`、`--revise` 和 `--keep` | 每一步 |
| Java 11 或更高版本 | 设置了 `JAVA_HOME` 时运行 `"$JAVA_HOME/bin/java" -version`，否则运行 `java -version`；不给出版本的 `java` 视为缺少 | `spex verify` |
| 证明系统 | 设置了 `SPEX_TLAPM`，且 `"$SPEX_TLAPM" --version` 有应答 | 实际检查证明 |

TLC 无需检查：`spex verify` 会下载它锁定的那一个 TLC；在连不上下载地址的机器上，可用 `SPEX_TLC_JAR`。

## 报告并询问

用一条消息告诉用户你找到了什么（附上各自的版本），以及缺少什么。
对每个缺少的工具，说明你要安装什么、从哪里获取、装到哪里，然后询问用户。
只安装用户在本次对话中同意安装的东西。
要求守护某项行为或起草守卫并不等于这种同意；明确要求你安装前提条件的请求才是。
没有人应答时，例如 `spex verify --revise` 通过 `SPEX_AGENT` 调用你时，什么也不要安装，并在输出中说明缺少什么。

## 安装

- **Java**：通过机器上已有的包管理器，或按用户指定的方式，安装 11 或更高版本的 JRE 或 JDK。安装需要管理员权限或密码时，把命令交给用户，不要自己运行。
- **证明系统**：其维护者发布的滚动构建 [1.6.0-pre](https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre)，x86-64 上的 Linux 用 `tlapm-1.6.0-pre-x86_64-linux-gnu.tar.gz`，Apple 芯片上的 macOS 用 `tlapm-1.6.0-pre-arm64-darwin.tar.gz`，解压到项目之外的文件夹，然后运行它的 `tlapm --version`：

  ```sh
  mkdir -p ~/.local
  curl -fsSL https://github.com/tlaplus/tlapm/releases/download/1.6.0-pre/<file> | tar -xz -C ~/.local
  ~/.local/tlapm/bin/tlapm --version
  ```

  主机没有这样的构建时，如实说明：由用户提供一个构建，或者按步骤 5 所述，在证明未经检查的情况下继续起草。
- **Node**：缺少 Node 或版本低于 22.15 时，提议使用机器上已有的版本管理器；没有的话交给用户处理。未安装 `spex` 时，使用 `npx @sublang/spex`。绝不切换 `spex` 构建：缺少某个选项时，报告它并停止。

## 安装之后

在一条 shell 命令中设置的变量，既到不了你之后的命令，也到不了你的子代理。
你运行的每一次 `spex verify` 都要带上 `SPEX_TLAPM`，所装的 Java 不在路径上时还要带上 `JAVA_HOME`；并在 Prover 提示词的 `<tlapm>` 字段中给出同一个 `tlapm` 路径。
告诉用户让以后的运行也能找到它的那一行，例如在 shell 配置文件中加入 `export SPEX_TLAPM="$HOME/.local/tlapm/bin/tlapm"`；只有在用户要求时才由你添加。
再检查一次，报告找到的版本。

用户拒绝安装时：

- Java：`spex verify` 无法检查守卫。如实说明并停止。
- 证明系统：继续进行，并按步骤 5 所述，报告证明尚未检查。
