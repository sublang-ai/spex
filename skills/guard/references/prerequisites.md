<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Prerequisites

Check the tools once, before Step 1, from the project's root. Change and fetch nothing while you check, and use only what is already on the machine.

| Tool | Check, as Spex checks it | Needed by |
| --- | --- | --- |
| Node 22.15 or newer | `node --version` | the `spex` command |
| `spex` | `spex` on the path, else the project's `node_modules/.bin/spex`: its `--version`, `verify --help` listing `--full`, `--revise` and `--output`, and `guard --help` listing `bundle` with `--provers` and `read` | every step |
| Java 11 or later | `"$JAVA_HOME/bin/java"` where `JAVA_HOME` is set and that file exists, else `java` on the path, run as `<java> -XX:-UsePerfData -version`: it must end with status 0 and print `version "…"` of 11 or later, `1.8…` counting as 8 | `spex verify` |
| The proof system | The **proof-system check** of a file: `SPEX_TLAPM`'s value, trimmed and taken as a path from the project's root, never looked up on the path, names a file; that file run with `--version` and with `--where` ends with status 0 and prints a nonempty line on standard output; and the first line `--where` prints names an existing folder | a fresh proof check |

Where `SPEX_TLAPM` is unset or fails, the agent's shell may lack the person's profile: give the proof-system check to `~/.local/tlapm/bin/tlapm`, to each `~/.local/tlapm.*/tlapm/bin/tlapm` this skill unpacked earlier and to the absolute path of `command -v tlapm`, and offer to use one that passes.
TLC needs no check: `spex verify` downloads the one it pins, and `SPEX_TLC_JAR` serves a machine that cannot reach it.
These checks are your early look, and `spex verify` decides: where its report later names Java or the proof system although the check passed, follow that line in [results.md](results.md).

## Report and ask

In one message, tell the person what you found, with each version, and what is missing.
For each missing tool, say what you would install, from where and to where, and ask.
Install only what the person agrees to in this conversation.
A request to guard a behavior or draft a guard is no such agreement; a request that asks you to install the prerequisites is.
Where no person answers, as when `spex verify --revise` calls you through `SPEX_AGENT`, install nothing and say in your output what is missing.

## Install

- **Spex**: where neither `spex` exists, `npx @sublang/spex` fetches the package from npm, which is an install like the others. Once the person agrees, run `npx @sublang/spex --version` first, read the version its first run reports and use that exact version, as `npx @sublang/spex@<version>`, for every later command, since an unversioned `npx @sublang/spex` may later resolve a newer build. Never switch the `spex` build: where an option is missing, report it and stop.
- **Node**: where it is absent or older than 22.15, offer the version manager the machine already has; else leave it to the person.
- **Java**: a JRE or JDK 11 or later through the package manager the machine already has, or the way the person names. Where the install needs administrator rights or a password, give the person the command instead of running it. Then give the Java check to the new installation's folder as `JAVA_HOME`.
- **The proof system**: the rolling build its maintainers publish, [1.6.0-pre](https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre), `tlapm-1.6.0-pre-x86_64-linux-gnu.tar.gz` for Linux on x86-64 or `tlapm-1.6.0-pre-arm64-darwin.tar.gz` for macOS on Apple silicon. Unpack it into a new folder outside the project, never over an existing installation, and note the folder printed:

  ```sh
  mkdir -p ~/.local && dir=$(mktemp -d ~/.local/tlapm.XXXXXX) && echo "$dir"
  curl -fsSL https://github.com/tlaplus/tlapm/releases/download/1.6.0-pre/<file> | tar -xz -C "$dir"
  ```

  Adopt `<folder>/tlapm/bin/tlapm` only once it passes the proof-system check.
  For a host with no such build, say so: the person supplies a build, or drafting goes on without it, as below.

## After installing

A variable set in one shell command reaches neither your later commands nor your subagents.
Pass `SPEX_TLAPM` naming the adopted `tlapm` by its absolute path on every `spex verify` you run, and give the same path in the Prover prompt's `<tlapm>` field.
Where you installed Java, pass `JAVA_HOME` naming its folder on every `spex verify` too, since a `JAVA_HOME` already set to another Java is used before the path.
Tell the person the lines that let later runs find them, such as `export SPEX_TLAPM="<folder>/tlapm/bin/tlapm"` in their shell profile; add them yourself only if they ask.
Check again, with the same checks, and report the versions found.

Where the person declines:

- Spex or Java: drafting cannot go on, since `spex verify` cannot check the guard. Say so and stop.
- The proof system: go on. Where Spex takes the accepted proofs from the check record, report that. Where a fresh proof check was needed, report the proofs as unchecked, as Step 6 says.
