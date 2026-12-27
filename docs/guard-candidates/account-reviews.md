<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Reviewing the accounts of Spex’s guards

Under [DR-275](../../specs/decisions/275-the-model-accounts-for-the-behavior-around-its-rule.md), a reader traced the code around each of **16 guards** and wrote an account of that behavior.
A lead compared each account with the guard and added the findings to the binding’s `review.md`. The lead recorded what the guard still misses, gaps in the evidence and questions for a person. These reviews changed nothing the guards check.

For each sequence of events where a review suggested the code might break the rule, one worker tried it with real code in a scratch folder. A separate worker tried to disprove the result. Of **59 claims run and challenged**, **19 stand**, **31 stand under a reading**, **8 are weaker than claimed** and **1 does not stand**. The second worker’s verdicts are final here. Several claims describe different effects of one run.

## What each review left open

Each guard links to its binding’s `review.md`. The count covers the numbered entries in `guards/bindings/<binding>/account.md`.

| Guard | Rule checked | Entries | Main gap | Stand | Under a reading | Weaker | Do not stand |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| [cli-32](../../guards/bindings/request-files/review.md) | [cli-31](../../specs/packages/cli.md#cli-31) · Keep other writers’ changes to requests and locks | 64 | Edits between comparison and replacement or undo | 0 | 7 | 0 | 0 |
| [environments-56](../../guards/bindings/installs/review.md) | [environments-55](../../specs/packages/environments.md#environments-55) · Keep the current spec owner and report blocked providers | 58 | Conflicting ownership records and missing providers | 1 | 1 | 0 | 0 |
| [environments-58](../../guards/bindings/placed-spec/review.md) | [environments-57](../../specs/packages/environments.md#environments-57) · Preserve a spec that matches neither the proposed nor the recorded copy | 75 | Other writes reaching the same file | 1 | 2 | 3 | 0 |
| [environments-69](../../guards/bindings/registry-calls/review.md) | [environments-68](../../specs/packages/environments.md#environments-68) · Send only the receiving registry’s own registry grant, if any | 58 | Who supplied each overlapping call’s grant | 0 | 4 | 2 | 0 |
| [environments-71](../../guards/bindings/locked-installs/review.md) | [environments-70](../../specs/packages/environments.md#environments-70) · Ask only each locked package’s registry or its trusted replacement | 73 | Packages exchanging registry destinations | No claim run | — | — | — |
| [environments-73](../../guards/bindings/verified-installs/review.md) | [environments-72](../../specs/packages/environments.md#environments-72) · Store and install only matching bytes and remove damaged copies | 67 | Bad bytes stored briefly before removal | 1 | 2 | 0 | 1 |
| [environments-75](../../guards/bindings/publications/review.md) | [environments-74](../../specs/packages/environments.md#environments-74) · Match the uploaded manifest to the requested name | 70 | Which folder each request selects | 0 | 4 | 0 | 0 |
| [environments-77](../../guards/bindings/skill-placements/review.md) | [environments-76](../../specs/packages/environments.md#environments-76) · Leave the reader’s skill folders alone | 53 | Folders arriving during placement or removal | 6 | 1 | 0 | 0 |
| [environments-102](../../guards/bindings/publication-bytes/review.md) | [environments-93](../../specs/packages/environments.md#environments-93) · Upload only the checked files and refuse changed or missing files | 61 | Files gone at the second read | No claim run | — | — | — |
| [guards-78](../../guards/bindings/fault-credit/review.md) | [guards-72](../../specs/packages/guards.md#guards-72) · Credit a fault only if it produces the forbidden effect | 52 | Cases with shared steps and different fields | No claim run | — | — | — |
| [guards-80](../../guards/bindings/check-records/review.md) | [guards-79](../../specs/packages/guards.md#guards-79) · Record only models checked successfully | 56 | What survives a stopped check | 0 | 1 | 0 | 0 |
| [guards-89](../../guards/bindings/kept-folders/review.md) | [guards-88](../../specs/packages/guards.md#guards-88) · Preserve anything except a marked output folder | 45 | A different folder arriving after inspection | 7 | 2 | 1 | 0 |
| [guards-91](../../guards/bindings/fault-trials/review.md) | [guards-90](../../specs/packages/guards.md#guards-90) · Reuse fault results only for inputs one run tried successfully | 51 | Inputs changing between reads and copying | 0 | 1 | 2 | 0 |
| [guards-92](../../guards/bindings/verdicts/review.md) | [guards-25](../../specs/packages/guards.md#guards-25) · Pass only when every required check is satisfied | 67 | Timeouts after the last record | 1 | 0 | 0 | 0 |
| [scaffold-41](../../guards/bindings/seed-updates/review.md) | [scaffold-40](../../specs/packages/scaffold.md#scaffold-40) · Preserve customized seed files byte for byte | 55 | Saves after comparison and shared paths | 0 | 4 | 0 | 0 |
| [storage-67](../../guards/bindings/credential-writes/review.md) | [storage-66](../../specs/packages/storage.md#storage-66) · Leave credentials untouched if the slot changed | 79 | Losing the lock before writing or deleting | 2 | 2 | 0 | 0 |

## Results that stand

In each case the program did what the rule forbids. The order is an estimate of how likely someone is to encounter the conditions. The runs did not measure frequency.

Run `npm run build` first. Each command below starts at the repository root. The [launcher](account-reviews/run.sh) finds `dist/` relative to itself, or uses an absolute `SPEX_DIST`. It creates a fresh project and home and removes them afterward. Run as an ordinary user. The guard checks need Java, TLC and the proof system. Set `SPEX_TLC_JAR` and `SPEX_TLAPM` to absolute paths. The declaration example also needs `cc`. The report example writes a mark of about 400 MB. Timing can vary. Compare the named change with the linked output, even when the command exits successfully.

### Unusual setup, no need to catch a particular moment

1. **A damaged file stays in the store (environments-73).** The store directory is readable but no longer writable. The unmodified CLI finds a damaged file, fails to remove it and exits 1. Nothing is installed. The same wrong bytes remain. Environments-72 says the file “is removed from the store.” [Output](account-reviews/environments-73/removal.out)

   `sh docs/guard-candidates/account-reviews/run.sh environments-73 removal`

2. **A guard passes after a timeout (guards-92).** A binding or dependency blocks as the process exits. Here it waits 60 seconds after writing `finished`. Unmodified Spex kills the process at 10 seconds and still reports a pass. Guards-23 puts “a timeout of a command or of the copy's process” under `Inconclusive`. Guards-25 requires “the result is `Rule proved, code validated`.” [Output](account-reviews/guards-92/timeout.out)

   `sh docs/guard-candidates/account-reviews/run.sh guards-92 timeout`

   A fix is proposed in pull request 589, with this history added to the evidence of guards-92. Once it is merged, the command shows `Inconclusive` in place of a pass.

3. **A personal skill disappears (environments-77).** Link `.claude/skills` to `.spex/skills` and put a personal skill there. The unmodified library rebuilds the generated collection and deletes `mine` before copying skills to the agent folder. Environments-76 says “change and remove no skill folder the reader put there.” [Output](account-reviews/environments-77/generated.out)

   `sh docs/guard-candidates/account-reviews/run.sh environments-77 generated`

4. **A later package takes the spec path (environments-56).** Link `specs/packages` to the project’s `.spex/skills`. Install Zeta’s `kit`, then add Acme’s `kit`. The unmodified CLI rebuilds the skills folder before deciding ownership. It places Acme’s copy and reports Zeta blocked. Environments-55 says “leave that copy in place as that package's.” [Output](account-reviews/environments-56/alias.out)

   `sh docs/guard-candidates/account-reviews/run.sh environments-56 alias`

### Two things at nearly the same moment

The next five results use a copy of the library with a pause inserted in memory. At that point the script puts a real folder in place. Spex still makes the ownership decision and changes the files. Environments-76 says “change and remove no skill folder the reader put there.”

5. **Placement replaces a new folder (environments-77).** Move a personal `kit` into a free spot after the second ownership check. Spex replaces it with the package copy. The rule includes a folder put there “while a placement was under way.” [Output](account-reviews/environments-77/late.out)

   `sh docs/guard-candidates/account-reviews/run.sh environments-77 late`

6. **Cleanup deletes a replacement (environments-77).** Replace an obsolete skill after Spex checks its mark but before deletion. Spex removes the personal folder. The rule covers “even one the reader put in place of a placed skill.” [Output, `placed`](account-reviews/environments-77/prune.out)

   `sh docs/guard-candidates/account-reviews/run.sh environments-77 prune`

7. **Cleanup deletes a new arrival at an empty path (environments-77).** Remove a previously placed skill. Fill its old spot just after Spex finds it empty. Spex deletes the new folder despite the rule’s “whatever its name.” [Output, `absent`](account-reviews/environments-77/prune.out)

   `sh docs/guard-candidates/account-reviews/run.sh environments-77 prune`

8. **A library call deletes a replacement (environments-77).** A host calls `removeExports`. Someone replaces a marked skill just before deletion. The replacement disappears. The rule covers “the removal of those it placed.” No production caller was found for this or the next case. [Output, `placed`](account-reviews/environments-77/unpair.out)

   `sh docs/guard-candidates/account-reviews/run.sh environments-77 unpair`

9. **The same call deletes a newcomer (environments-77).** A skill is gone but still listed. Someone fills the empty spot just before `removeExports` deletes it. The new folder has no mark. The rule protects it “whatever its name.” [Output, `absent`](account-reviews/environments-77/unpair.out)

   `sh docs/guard-candidates/account-reviews/run.sh environments-77 unpair`

The next two need an unusual setup as well. Two machines share a Spex home. One pauses for over ten minutes just after checking its lock. The other signs in again. Both runs insert a pause in a copy loaded in memory. A second process simulates another hostname and eleven elapsed minutes. The real library decides whether to take the lock.

10. **A resumed write replaces the newer credentials (storage-67).** The second writer saves pair B. The first resumes and successfully stores C over B. Storage-66 says “leave the credential file untouched” “whether the slot changed before the writer compared it or after.” [Output](account-reviews/storage-67/store.out)

    `sh docs/guard-candidates/account-reviews/run.sh storage-67 foreign store`

11. **A resumed sign-out removes the newer credentials (storage-67).** With only one slot, the first writer deletes the whole file after B is saved. Storage-66 again says “leave the credential file untouched.” [Output](account-reviews/storage-67/remove.out)

    `sh docs/guard-candidates/account-reviews/run.sh storage-67 foreign remove`

For the next two, a separate process moves an unmarked folder into the output path during `spex verify --output`. Both use unmodified Spex. Guards-88 requires “leaving anything else that stands there, and whatever a link there leads to, as it was.”

12. **Proof files appear beside a letter (guards-89, H3d).** Swap folders after Spex saves the statements and before it copies proof output. The letter survives. Spex adds `parse`, `prove` and `proofs-b/`. The outside process waits 50 ms after the statements folder appears. An earlier swap left the personal folder untouched. [Output](account-reviews/guards-89/h3-proofs.out)

    `sh docs/guard-candidates/account-reviews/run.sh guards-89 h3-proofs`

13. **A declaration is overwritten (guards-89, H3a).** Check a guard without translations. Swap folders just as Spex finishes preparing the output folder again. Spex replaces the person’s `Declaration.tla` even though it cannot check the guard. [Output](account-reviews/guards-89/h3-declaration.out)

    `sh docs/guard-candidates/account-reviews/run.sh guards-89 h3-declaration`

### Deliberate construction

14. **An edited spec gains three lines (environments-58).** Make `.gitattributes` a hard link to the edited spec. The unmodified CLI appends three line-ending rules to the shared file during installation. Environments-57 says “leave the file in place and unchanged.” [Output](account-reviews/environments-58/hard.out)

    `sh docs/guard-candidates/account-reviews/run.sh environments-58 hard`

For results 15–18 a binding command deliberately substitutes a personal folder for the marked output folder. All four use unmodified Spex. Guards-88 requires “leaving anything else that stands there, and whatever a link there leads to, as it was.” Results 15 and 16 describe the same run.

15. **Verification writes into the replacement (guards-89, H1).** Spex adds records, sequences and proofs. Only when it tries to save the report does it refuse the unmarked folder. [Output](account-reviews/guards-89/h1.out)

    `sh docs/guard-candidates/account-reviews/run.sh guards-89 h1`

16. **Personal sequences are overwritten (guards-89, H3c).** Put a `sequences.txt` in the replacement. Spex replaces its contents with the generated sequence list. [Output](account-reviews/guards-89/h1.out)

    `sh docs/guard-candidates/account-reviews/run.sh guards-89 h1`

17. **A letter is deleted (guards-89, H2).** Put a letter in the replacement’s `statements/` folder. Spex clears the folder before it checks for a prover. [Output](account-reviews/guards-89/h2.out)

    `sh docs/guard-candidates/account-reviews/run.sh guards-89 h2`

18. **A record appears beside a poem (guards-89, H3b).** Use a guard that records observations through probes. Spex adds a JSONL file beside the poem in `lines/`. [Output](account-reviews/guards-89/h3-lines.out)

    `sh docs/guard-candidates/account-reviews/run.sh guards-89 h3-lines`

19. **A personal report is overwritten (guards-89, C3).** Extend the mark file to about 400 MB. Swap folders while the unmodified CLI reads it for the report check. Spex overwrites `report.json` in the unmarked folder and exits 0. Guards-41 allows the write “only where the folder still bears the mark.” [Output](account-reviews/guards-89/c3.out)

    `sh docs/guard-candidates/account-reviews/run.sh guards-89 c3`

## Results that depend on a reading of the rule

The behavior occurred in each run. The question is whether the rule forbids it. For writes, [DR-111](../../specs/decisions/111-the-core-coordinates-as-git-does.md) limits mutual protection to processes that take the lock.

- **cli-32** — `add` overwrites an editor’s last-moment save to `spex.yaml`. Does cli-31 cover an editor that takes no lock?
- **cli-32** — After a broken placement link causes failure, undo restores the old requests over a fresh edit. Must undo protect unlocked edits after comparison?
- **cli-32** — Undo of a first add deletes the newly edited request file. Does protection extend to an unlocked save just before deletion?
- **cli-32** — The CLI replaces a library caller’s completed lock-file save. Does cli-31 cover a writer that supplies no version and takes no lock?
- **cli-32** — After placement fails, undo restores the old lock file over an unversioned save. Must restoration preserve that save?
- **cli-32** — Undo of a first add deletes a rival’s unversioned lock-file save. Must deletion respect that writer too?
- **cli-32** — The CLI replaces a linked `spex.lock` while a versioned save survives at the target. Does protection follow the named path across different locks?
- **environments-56** — Spex reports Acme’s missing folder but omits Acme from the blocked providers. Does a selected release still provide the spec when its source is unavailable?
- **environments-58** — Spex appends line-ending rules through a symbolic link from `.gitattributes` to an edited spec. Does preservation override following the link and appending missing rules?
- **environments-58** — With `.agents/skills` linked to `specs`, cleanup deletes `packages` listed in a legacy manifest. Does preservation override removal of a folder that format 1 treats as placed?
- **environments-69** — A direct search forwards a Space token supplied by the caller. Must the public client check the token’s purpose itself?
- **environments-69** — A direct search forwards registry B’s token to A. Must the client check the issuer independently of the caller?
- **environments-69** — CLI search sends a Space token someone put in the registry slot. Must it detect a wrong purpose even in a store with incorrect entries?
- **environments-69** — CLI search sends B’s token from A’s slot to A. Must it verify the stored token’s issuer independently?
- **environments-73** — An outside writer changes a staged skill just before replacement. Spex installs it. Does the byte guarantee extend past the copy check through that change?
- **environments-73** — An outside writer changes a temporary file as Spex adopts an old copy. Wrong bytes briefly enter the store before removal. Does “never stores” cover that interval?
- **environments-75** — A direct library call submits `zeta/kit` under `acme/kit`. Must the client check the organization even for a caller supplying its own archive?
- **environments-75** — A caller submits a `kit/` archive naming `acme/tool` under `acme/kit`. Does the name rule apply to this direct upload of a supposedly validated archive?
- **environments-75** — The caller overwrites the archive buffer during token lookup. The client sends the replacement. Must it preserve the original package name across that wait?
- **environments-75** — Two archives share their first 65,536 bytes. A timed buffer change makes the stream deliver the other package. Must a direct upload protect the name through the last byte?
- **environments-77** — With `.claude/skills` linked to `.spex/packages`, replacing installed packages removes a personal skill. Does placement protection include installation cleanup?
- **guards-80** — A full check proves B while someone restores A. Spex retains a supplied false entry for A and later reuses it. Must it reject outside evidence even when guards-76 requires retaining the old entry?
- **guards-89, C1** — During a long mark read, someone swaps folders. Spex removes the unmarked replacement. Must the mark still authorize removal at the instant it happens?
- **guards-89, C2** — A folder arrives during recreation. Spex marks it and later deletes it. Is the initial marking itself forbidden, given that any valid mark permits later removal?
- **guards-91** — With all faults removed, a supplied false record with a matching digest lets Spex reuse trials that never ran. Must it verify that history despite DR-265’s trust in committed records?
- **scaffold-41** — An editor saves after the final check and loses the edit on rename. Does protection until replacement include writers outside the lock?
- **scaffold-41** — A framework decision linked to a customized map replaces the map with decision text. Does preservation override scaffold-14’s instruction to replace the link target?
- **scaffold-41** — With Codex selected, rewriting a linked `AGENTS.md` changes the customized map. Does preservation override scaffold-10’s instruction to rewrite the target?
- **scaffold-41** — A linked `specs/packages/git.md` shares an older pristine map. Refreshing the map changes both. Does protection for one seed override the required refresh of the other?
- **storage-67** — An unlocked editor saves a replacement after the final check. Spex overwrites it. Does storage-66 protect an editor outside DR-111’s lock?
- **storage-67** — An unlocked editor saves just before the last slot is removed. Spex deletes the file. Does the same protection cover that deletion?

## Weaker than claimed or not standing

### Weaker than claimed

- **environments-58** — Regenerating skills deletes a spec linked into `.spex/skills`. Environments-26 reserves that tree for generated files.
- **environments-58** — Removal loses an edit inserted after the digest check. The editor bypasses the lock that DR-111 requires for mutual protection.
- **environments-58** — Update overwrites an edit inserted just before rename. That save also bypasses the writer’s lock.
- **environments-69** — Account lookup forwards a planted Space token. The run shows neither a package-manager call nor selection of an old Space credential.
- **environments-69** — Account lookup sends B’s token to A. The caller explicitly connected A’s client to B’s store. The application pairs them by origin.
- **guards-89, C4** — Cleanup deletes a colliding file. The inserted callback revealed the random filename and created the collision itself.
- **guards-91** — An older invocation restores a record after a failed retry. One run did succeed, and guards-76 requires retaining the reused fault evidence.
- **guards-91** — A failed write leaves an earlier success reusable. The recorded inputs still match, and guards-76 allows a write failure without changing the result.

### Does not stand

- **environments-73** — The caller changed the parsed lock while keeping its old version, contrary to the library contract. The CLI reads both together and installed the bytes its lock named.

## Limits

The workers running the histories received the claims in advance. Each verdict is one worker’s judgment. The lead session ran again both `environments-56` results, the `environments-58` results on a hard link and on two linked skill folders, `environments-73` `removal`, `environments-77` `generated` and the three linked seeds of `scaffold-41`. The others were not repeated.
Claude Opus made the first runs for `guards-89`. GPT-6.3 Astra at Medium effort did all other reading, comparing, writing, running and challenging.

The runs were on macOS only. Several results need a link or a process arriving at one particular moment. A pause shows that an order of events is possible. It gives no estimate of how often it happens.
No one compared these reviews with reviews done without an account. We cannot tell how many of the same results a plain review would have found.
