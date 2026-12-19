<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Seed files during a scaffold update

Each [test](updates.test.mjs) follows one seed through one run of the command line's own `spex scaffold --update`, with `--lang` on a switch, in a fresh Git repository. The [probe](probe.mjs) imports the copy's TypeScript build by relative paths and reads its [bundle](../../../scaffold/) and the released map fixtures. Only the probe writes records.

| Event | Actor and observation |
| --- | --- |
| `inspect` | The probe writes the seed and the bundled meta file of the source language, commits them, and reads the seed before the CLI runs. It computes the canonical SHA-256 independently and compares it with both histories for that path in the [manifest](../../../scaffold/.file-history.json). It distinguishes other seeds' text, personal edits (an added line, a blank line at the end of the current or an older map), absence and earlier or current versions in each language. It records the source language the meta file gives and the target language the run is given. |
| `save` | An outside writer saves different personal bytes just after the update's first [versioned read](../../../src/lib/files.ts) of the seed returns bytes or finds the path absent. The probe preserves that read result for the caller, reads back the save and takes it as the new baseline. |
| `finish` | The [scaffold command](../../../src/scaffold.ts) refreshes framework files, then [seed refresh](../../../src/copy-templates.ts) skips the seed, creates it exclusively, or stages the template and checks the read version before renaming it, then the [agent files](../../../src/append-agent-specs.ts) are reconciled. This event includes refusal. The probe reports any touch during the run and what stands at the path at return. |

## scaffold-41

[The rule](../../../specs/packages/scaffold.md#scaffold-40) protects the file while it holds the person's work. An indicator or a final read alone could hide a write, so the probe looks at the file from outside the code. Before the run, and again after a save, it sets the seed's modification time to 2001-02-03 UTC. It reads the file's identity, modification time and raw bytes after each call to a watched `fs` method and again at return: copy, rename, write, removal and truncation, including calls on other paths. A changed time, identity or set of bytes at any of these reads is a touch, whatever primitive or process made it. What stands is the original file where its identity and bytes are the baseline's, as after bytes restored in place.

The map matrix covers both directions of a switch and ordinary updates, each with and without a save. Edits to the three other seeds run during a switch. Git commits the inputs and supplies the root and clean status. The bundled meta file supplies the source language. The CLI selects the target and any additional history. [CLI tests](../../../src/cli.integration.test.ts) separately exercise saves during replacement and creation in a child process, symbolic links, a changed older map beside a refreshed older Git package and a second update. Node loads project code only from the copy. Git runs in the scratch repository.

The kept faults:

| Fault | Defect | Forbidden cases it reproduces |
| --- | --- | --- |
| `overwrite-edits` | copies the template over a customized seed | an edit lost, the wrong history, an unrelated language counts |
| `temporary-overwrite` | overwrites a customized seed and writes its bytes back before return | an edit briefly lost |
| `any-history` | accepts any seed's history in any language | the wrong history, an unrelated language counts |
| `map-as-framework` | classes the map as a framework file | an edit lost, the wrong history, a late edit lost, an unrelated language counts |
| `trailing-lines` | reads blank lines at a file's end as no change when hashing | an edit lost, through an older map with a blank line added |
| `stale-replace` | replaces a pristine seed without checking the read version | a late edit lost |
| `stale-create` | creates a missing seed without requiring it still absent | a new file lost |

The [bundle resolver](../../../src/bundled-scaffold.ts) supplies the installed templates. Node supplies SHA-256, exclusive creation and synchronous file operations. Git supplies the repository root and the clean `specs/` status. Staging writes a temporary file and publishes by rename. Framework and agent file replacements publish at the file's own path, so a hard link from either to the seed stays intact. The tests include both links in one run.

The tests assume regular seeds, distinct digests, successful local I/O and one update with at most one intervening save. The save precedes the final version check or exclusive creation. A separate process could still change the file between the last check and the rename. A change inside one filesystem operation that restores the bytes, identity and modification time is invisible. Symbolic links are not driven: a framework or agent file that is a symbolic link to a seed is written through to the seed, as the link asks. Undeclared languages and failed I/O are not driven.

## Sinks

`sinks` names `refreshPristineSeeds`, the seed refresh, and `writeInPlace`, the write at a spec or agent file's own path, both in [`copy-templates.ts`](../../../src/copy-templates.ts).
No file of `src` or `scaffold` outside the code above holds either, so nothing is held apart.
