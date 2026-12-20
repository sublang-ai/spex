<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Prerequisites

Check the tools once, before Step 1, and change nothing while you check.

| Tool | Check | Needed by |
| --- | --- | --- |
| Node 22.15 or newer | `node --version` | the `spex` command |
| `spex`, or `npx @sublang/spex` where `spex` is absent | `spex --version`, and `spex verify --help` listing `--full`, `--revise` and `--keep` | every step |
| Java 11 or later | `"$JAVA_HOME/bin/java" -version` where `JAVA_HOME` is set, else `java -version`; a `java` that names no version is missing | `spex verify` |
| The proof system | `SPEX_TLAPM` set, and `"$SPEX_TLAPM" --version` answering | a fresh proof check |

TLC needs no check: `spex verify` downloads the one it pins, and `SPEX_TLC_JAR` serves a machine that cannot reach it.

## Report and ask

In one message, tell the person what you found, with each version, and what is missing.
For each missing tool, say what you would install, from where and to where, and ask.
Install only what the person agrees to in this conversation.
A request to guard a behavior or draft a guard is no such agreement; a request that asks you to install the prerequisites is.
Where no person answers, as when `spex verify --revise` calls you through `SPEX_AGENT`, install nothing and say in your output what is missing.

## Install

- **Java**: a JRE or JDK 11 or later through the package manager the machine already has, or the way the person names. Where the install needs administrator rights or a password, give the person the command instead of running it.
- **The proof system**: the rolling build its maintainers publish, [1.6.0-pre](https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre), `tlapm-1.6.0-pre-x86_64-linux-gnu.tar.gz` for Linux on x86-64 or `tlapm-1.6.0-pre-arm64-darwin.tar.gz` for macOS on Apple silicon, unpacked to a folder outside the project, then run its `tlapm --version`:

  ```sh
  mkdir -p ~/.local
  curl -fsSL https://github.com/tlaplus/tlapm/releases/download/1.6.0-pre/<file> | tar -xz -C ~/.local
  ~/.local/tlapm/bin/tlapm --version
  ```

  For a host with no such build, say so: the person supplies a build, or drafting goes on with the proofs unchecked, as Step 5 says.
- **Node**: where it is absent or older than 22.15, offer the version manager the machine already has; else leave it to the person. Where `spex` is absent, use `npx @sublang/spex`. Never switch the `spex` build: where an option is missing, report it and stop.

## After installing

A variable set in one shell command reaches neither your later commands nor your subagents.
Pass `SPEX_TLAPM`, and `JAVA_HOME` where the Java you installed is not on the path, on every `spex verify` you run, and give the same `tlapm` path in the Prover prompt's `<tlapm>` field.
Tell the person the line that lets later runs find it, such as `export SPEX_TLAPM="$HOME/.local/tlapm/bin/tlapm"` in their shell profile; add it yourself only if they ask.
Check again and report the versions found.

Where the person declines:

- Java: `spex verify` cannot check the guard. Say so and stop.
- The proof system: go on, and report the proofs as unchecked, as Step 5 says.
