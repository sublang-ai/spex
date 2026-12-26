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
| `map-as-framework` | classes the map as a framework file | an edit lost, the wrong history, an unrelated language counts |
| `trailing-lines` | reads blank lines at a file's end as no change when hashing | an edit lost, through an older map with a blank line added |
| `stale-replace` | replaces a pristine seed without checking the read version | a late edit lost |
| `stale-create` | creates a missing seed without requiring it still absent | a new file lost |

The [bundle resolver](../../../src/bundled-scaffold.ts) supplies the installed templates. Node supplies SHA-256, exclusive creation and synchronous file operations. Git supplies the repository root and the clean `specs/` status. Staging writes a temporary file and publishes by rename. Framework and agent file replacements publish at the file's own path, so a hard link from either to the seed stays intact. The tests include both links in one run.

The tests assume regular seeds, distinct digests, successful local I/O and one update with at most one intervening save. The save precedes the final version check or exclusive creation. A separate process could still change the file between the last check and the rename. A change inside one filesystem operation that restores the bytes, identity and modification time is invisible. Symbolic links are not driven: a framework or agent file that is a symbolic link to a seed is written through to the seed, as the link asks. Undeclared languages and failed I/O are not driven.

### [Account](account.md)

This revision changes nothing the guard checks. It still follows one seed through one update with at most one personal save. Work remains outstanding.

#### Outstanding

- Every modeled save prevents publication. The guard leaves preservation unchecked after a successful final comparison, including while the writer checks lock ownership and just before rename.
- A change of line endings alone can invalidate the exact version while keeping a history match. After a conflict, another bundled version, deletion, recreation or a further edit can change the next decision. The guard misses which bytes qualify for protection on reconsideration, on either retry and at final refusal.
- The guard cannot tell which name, file or writer a touch belongs to. It misses preservation through shared or redirected paths, including linked parents, a framework write before seed inspection, another seed's refresh and instruction changes afterward.
- Two updates, initial copying and licensing, package placement or removal and unlocked edits can overlap. The guard leaves unchecked whether this update preserves another writer's unrecognized bytes as they arrive, even when the calls chose different languages or locks.
- Missing, inferred or unrecognized language declarations, an explicit request with unknown origin, a missing overlay and separate reads of changing templates or histories can change which bytes count as this seed's. The guard leaves that boundary unchecked.
- Early stops, lock contention, reclamation or loss, interrupted copies, cleanup errors and failures after rename leave preservation unchecked up to the stop, including temporary changes and writes already made.

#### Evidence gaps

- The probe saves one short edit in place on the first read. It misses later saves, a save by rename, a same-length edit with timestamps preserved and the difference between a writer taking the lock and one ignoring it.
- Only the map gets the full matrix. The other seeds get one edit on an English to Chinese switch. The guard misses their late saves, a pinned licensing file, earlier writes in a mixed tree, a second run and explicit same-language `--lang`. The binary edit misses both histories even as normalized text, so it cannot show the NUL exception. No fixture isolates lone CR.
- The probe sees successful returns from six synchronous methods and the final state. It can miss effects inside throwing calls, unwatched descriptor operations and changes restored between observations. Its link snapshot lacks target bytes. The tests require success.
- Only `updates.test.mjs` supplies records. It calls the build in process with exit replaced. Child-process and separate symbolic-link tests supply none. The guard does not establish interrupted-copy, lock recovery or link behavior across hosts and volumes, including Windows.
- The combined hard-link test observes the map alone. Neither writer has a specific approved case or kept fault for writing through the link. No case singles out retries with further changes, overlapping writers, language recovery, shared symbolic targets or failures. Ordinary Chinese updates and reverse switches run without their own named cases.

#### Questions for the person (as read, no run has shown it)

- Does the late-edit promise include an unlocked save after the last version read, when the ownership check and rename could still replace the edit? The case says “before the replacement” (`specs/packages/scaffold.md:370–371`). The lock coordinates cooperating writers (`src/lib/files.ts:420–425`, `specs/decisions/111-the-core-coordinates-as-git-does.md:43`).
- If a framework decision links to a committed customized map, may Git recovery allow the decision to replace the map before seed inspection (`src/copy-templates.ts:356–364,386–406,423–438`)?
- If selected `AGENTS.md` links to that map and it lacks a managed section, may reconciliation append instructions after seed inspection (`src/append-agent-specs.ts:244–268`, `src/copy-templates.ts:64–71`)?
- If two seeds share bytes recognized as an older version of only one, may refreshing that one change the other (`src/copy-templates.ts:446–452,464–482`)? In these shared destinations, should the update stop, skip the writer or follow the link (`specs/packages/scaffold.md:76–78,243,292,351`)?
- If a link changes after resolution, does protection follow the original destination, the current seed name or both?

#### Where the entries belong

“In the model” includes the distinctions still to add under Outstanding. The middle column says what the three translations hold today. No entry is open and no decision to leave a gap has been made.

| In the model | Held today | Outstanding |
| --- | --- | --- |
| H1, I1, T6 | One seed, absent or present, and its final standing | Root-relative name, entry type, resolved destination, underlying file, related names and order of writes |
| H2, I2 | Current template for the target language | Overlay choice, English fallback and when the chosen source is read or copied |
| H3, O13, R4 | `inspect.contents` separates edits, another seed's text and earlier and current versions by language | Exact bytes alongside canonical matches, separate catalog reads by path and language, missing or overlapping histories |
| H4, O2, I4, R5 | A clean tree and the chosen languages | Git root, status and later committed and filtered or raw object comparisons, eligibility and order. A clean status reserves nothing |
| H5, O12, I7 | First content class and whether a save followed | Type check, bytes and exact version from one read, absence, destination, attempt and pending replacement. Equal bytes can belong to a new file |
| H6, O5, I5 | Only the resulting touch | Retained target groups, managed section and earlier licensing existence check deciding later writes |
| H7, I6 | None | Package path, reservations, claims, marker and observed and recorded digests deciding whether a copy can change |
| O1 | One update ending at `finish`, including a refusal | Entry checks, early stop and termination after partial work |
| O3, I3 | `fromChinese` and `toChinese` determine recognized histories | Declaration, inference, absence, request and the point the choice becomes fixed. Missing meta alone defaults to English. Explicit English with unknown origin also admits Chinese |
| O6, O7 | Only the resulting touch | Framework preflight, fresh judgment, Git recovery, creation or replacement and one retry |
| O8, O10 | Keep a miss or current match, otherwise replace a recognized seed unless saved | Each attempt's classification, template comparison, exact version and subsequent destination choice |
| O9, T3 | Create on absence unless a file arrives | Direct exclusive creation without the replacement lock, other readers during creation and what remains on failure |
| O11 | Keep a personal edit on conflict | Separate lookup, fresh read, retries and last refusal |
| O14, O15, O16 | Only the resulting touch | Selected append or replacement, suppression of shared cleanup, unselected rewrite or unlink and one retry |
| O17, T2 | A save prevents replacement | Stage before locking, wait, reread, compare, verify ownership, rename, release and directory sync with their failure points |
| O18, T1, R2 | None | Actual lock name, holders, wait, recovery, refusal and verification. A lock request alone gives no wider exclusion |
| O19, O20, O21 | None | Initial scaffold's earlier observations, nonexclusive copy and later direct licensing write |
| O22, O23, T7 | None | Installed-tree lock and recheck, placement reads, refusal, versioned write and separately checked removal without the destination lock |
| T4, T5 | One outside `save` | Distinct calls, retained choices and reads, further edits, deletion, recreation and redirection |
| R1 | Successful local operations and refusal on the modeled save | Actual outcomes of resolution, creation, replacement, removal and interruption. No joint comparison and rename is assumed |
| R3 | None | Time, host and process facts affecting recovery and the outcome of exclusive temporary creation |

| Left out | What shows it |
| --- | --- |
| O4 | Successful legacy detection selects only the printed prompt (`src/scaffold.ts:346–357,367–380`). A read failure still stops the run under O1 and other writers can act during the search. |
| O24, O25, O26, O27, I8 | Inspection simulates removal, export selects in memory, lint and extraction read and report. None reserves a destination, changes a seed or settles a later update decision (`src/lib/environment/exports.ts:1204–1216`, `src/commands/export.ts:294–338`, `src/lint.ts:1430–1477,1586–1618`). |
| O28 | Catalog tests run separately. They check released order and extra entries when checkout history permits, and inventory and current hashes. They neither write nor stabilize the catalog (`src/file-history.test.ts:98–203,206–244`). |

#### Paths sharing a step

- O1 folds equivalent option spellings together after parsing (`src/scaffold.ts:67–135`). O3 and O8 share `inspect`. The language chosen before framework work survives a competing rewrite of `meta.md` and all retries (`src/scaffold.ts:291–357`). A later read cannot supply it.
- O6 preflight does not authorize O7. Framework work resolves before reading, O8/O10 and O14/O15 resolve after reading. All share O17 inside `finish`, but each judges different content. Framework comes first, seeds in list order, then instructions. A redirect can separate the file judged from the one replaced (`src/copy-templates.ts:322–337,386–387,464–481`).
- O14 and O15 share a retry. O15 checks for a selected destination before retrying. O16 unlinks the instruction name itself when no text survives, whereas rewriting follows the link (`src/append-agent-specs.ts:271–323,345–351`, `src/lib/files.ts:353–364`).
- Missing O7 and O14 use exclusive writes at settled targets. O9 copies exclusively at the seed name. O20 checks then copies without exclusion. Even if it skips a new arrival, O21 can still rewrite it on O19's earlier absence result (`src/scaffold.ts:435–443`, `src/copy-templates.ts:173–181`, `src/pin-header-format.ts:67–81`).
- O11 looks up the original name again. A change between that lookup and O8 means the next attempt needs its own version (`src/copy-templates.ts:284–295,446–452,483–491`). A kept result alone cannot distinguish this path from a first-read miss.
- Package commands and library placement converge at O22. Like O10 it publishes under O17, here against the planned digest or absence. O23 can remove after a separate digest check. Scaffold takes no installed-tree lock and an editor need take neither lock (`src/lib/environment/exports.ts:819–823,1121–1128,1295–1300`).
- O16 and O17 share O18. The installed provider resolves the parent when possible and keeps the basename, so linked parents can lead to one lock. Hard-linked names can take different locks. Ownership verification compares a lock snapshot (`node_modules/@openclaw/fs-safe/dist/file-lock-sync.js:40–46,87–112,131–132`). This qualifies R2's search limit.
- Prompt and diagnostic wording, indicators and package reports supply no later write decision. The calendar year and instruction prose matter through the resulting bytes. Keep those bytes, the decisions and their order.

#### Earlier defects

The project records earlier replays with adaptations for the old trees (`docs/guard-candidates/defects.md:21–23`, `docs/guard-candidates/reference.md:22–24`). They report all three fixed in `0f8df5e0`.

- The edit lost after a read and the file lost after absence were caught at introduction (`9a633abd` and `42751067` respectively) and before repair. The late-edit and arrival pairs retain those outcomes. `stale-replace` drops the original version and `stale-create` drops exclusivity.
- The framework write through a hard link occurred on both early trees and was caught before repair and when restored on `ce335616`. Its introduction is unknown. The combined test retains the history. `map-as-framework` changes classification, a different fault.
- Both readers staged loss of an edit (`docs/guard-candidates/evaluation.md:96`). The edit cases cover that outcome. The record gives no further timing or mechanism.

## Sinks

`sinks` names `refreshPristineSeeds`, the seed refresh, and `writeInPlace`, the write at a spec or agent file's own path, both in [`copy-templates.ts`](../../../src/copy-templates.ts).
No file of `src` or `scaffold` outside the code above holds either, so nothing is held apart.
