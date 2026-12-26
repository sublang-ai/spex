<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the installs binding observes

The [binding declaration](binding.yaml) names one event. The [driver](binding.mjs) runs each sequence in a fresh project and has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `install(selected, providing)` | The driver writes each selected package's whole format 3 release under `.spex/packages/` with its format 2 lock entry, a release listing `spec` or only a skill in `main`, then calls the production [`exportEnvironment()`](../../../src/lib/environment/exports.ts). | After the call returns, `standing()` reads `specs/packages/kit.md`: the package its first line names, refused unless the body under that line is the same package's spec. `blocked` is the names of the specs the call's own report gives the state `blocked`. |

## environments-56

The rule speaks of whose copy stands at the path and of the packages an install reports blocked there. Both are read after the install from what it left: the file's bytes and the report it returned, never from what the driver asked for. A copy taken over by another package, or removed, shows in `standing`. A package reported blocked that should not be, the standing one or one not selected, shows in `blocked`.

The driver reads the path only once the call has returned. An install that wrote another package's copy and put the standing one back before returning would not be seen. The driver also bypasses the CLI's [`settle()`](../../../src/commands/settle.ts): it writes current format 2 requests and their matching lock, the installed releases and a format 3 install record from production `installRecord()` itself, as resolution and installation would, so what the model takes from the resolver is that a lock holds exactly the selected packages, each with the release files it lists.

### What the [account](account.md) adds

This revision changes nothing the guard checks. All three translations keep one owner or none at `kit.md`. Each install selects packages and says which provide the spec. The guard checks who stands afterwards and which names are reported blocked.

#### Outstanding

- A marker and a record can each be absent, invalid or the only evidence of ownership. They can disagree. The guard cannot tell whose copy must stay in those histories, including an edited copy with only a record.
- A selected provider can lack files. A missing provider's record can reserve the path even without a file, a marker alone can hold it, and a missing non-provider has no claim. The guard misses whose copy stays and which rivals count.
- Departures, edits, a change of language or links to another spec can change which bytes survive. The guard assumes an unclaimed copy leaves and misses who stands or blocks the next install.
- Parent and destination kinds, links and other files of the same basename can change whether the rule applies. The guard misses a blocker appearing or leaving and the owner's marker elsewhere that would let placement proceed.
- Earlier exports, scaffold writes and managed removals can reach the same file. The guard misses loss of the standing copy before placement reads it.
- Only one basename competes. Neither the model nor the driver distinguishes a rival reported at the wrong path or a report belonging to another spec. Both the destination and the blocking path go unread.
- Changes to requests, selection, installed or live files, refusal and recovery can change which install reaches placement and which providers must be reported.
- Overlapping calls, lock takeover, outside edits and separate reads, removals, writes and record publication can change the owner or rivals mid-call. A failure can leave a different file and record for a retry. Neither preservation nor exact reporting is checked across those changes.

**Questions for the person** (as read, no run has shown it)

- If `zeta/kit` stands and the lock still lists `spec` for a missing live `acme/kit`, the export appears to report it missing only. Must it also report it blocked, or does placing it nowhere excuse that report?
- If `specs/packages` leads to `.spex/skills`, could refreshing the empty skills tree for two spec-only providers remove the standing `zeta/kit` before placement and give `acme/kit` the path? Does the rule protect the copy across that refresh?
- When several eligible records name one file and no marker decides, whose copy must stay and who must be reported blocked?
- When are ownership, selection, provision and absence of a blocker judged if they change during the call? Does displacement followed by restoration count?
- Beyond the unreadable inputs covered by `environments-67`, what must remain and what must be reported if an install fails partway through?

#### Gaps in the evidence

The driver writes direct registry packages with a dummy checksum, their lock and their inventory together. It misses CLI entry paths, real resolution, installation and repair, live and Git sources, dependencies and aliases. Its three names sort alike by organization and by whole name. It uses one local layout, with no separate Windows or link checks.
It reads only after return, requires a marker and a matching body sentence, and never reads back the record. Ordinary tests supply no guard records. The six cases omit even modeled histories with two rivals, a skill-only rival, a standing owner first by organization, repeated competition, empty selection or no provider.

#### Where the entries belong

“In the model” below names what the translations already keep. “Outstanding” names what still belongs in the model. Only the two unconfirmed guarantees below are open. The [rule and its cases](../../../specs/packages/environments.md) are `environments-55` and `environments-56`. The account's “Where read” gives the sources for each row. For H1 and O6, the staleness check in [lock.ts](../../../src/lib/environment/lock.ts) runs from line 198 through 229.

| Entries | Place and reason |
| --- | --- |
| H1, I1 | In the model as full names in `selected` and `providing` in one project. The short name fixes the shared path. Outstanding where the mode, inputs or basename differ. |
| H2, I2, R3 | In the model as public provision even when the file is installed only as support. Outstanding where a host supplies the selection, capture and later reading differ, or a release is missing or unusable. A recorded but unusable installation can stop export. |
| H3, H4, I4 | In the model as `standing` alone. Outstanding are file kind, marker, all eligible record entries, digest comparisons and the choice among owners. |
| H5, O9, O10 | In the model an eligible owner wins, otherwise the first claimant by organization wins. The rest form `blocked`. Outstanding are reservations, cached claims and actual reports by path. |
| O1, O2, O3, O4, O7 | In the model as one project `install` with the resulting sets. Admission and earlier writes remain outstanding. |
| O5, O6, T3, T4 | Outstanding. Publication, recovery, reuse, staging, swap and placement have separate checks. Another run can change what survives between them. |
| O8, T6 | Outstanding. Record, release, walk, digest and marker are read separately. Later decisions reuse those observations even if files change. |
| O11, O12, I5 | In the model the copy leaves when its owner drops out of selection or stops providing the spec. Nothing else blocks placement. Outstanding are the second digest check, edited survivors, parent and file checks and the first remaining same-name blocker after departures. |
| O13, I3, R4 | Outstanding. Language and rewritten targets determine the new digest. Equality with that or the recorded digest decides whether to write and which record survives. |
| O14, O15, O21, T5 | Outstanding. A versioned copy write, unlocked removal, whole record save or direct edit can leave different evidence for the next call. |
| H6, T1, T2, R1 | Outstanding. Admission, refusal and loss of protection decide which writer can change a copy or its inputs. |
| O22, O23, O24, O25, O26, O27, O34, O35 | Outstanding. Requests and selection can change separately before or during placement. |
| O30 | Outstanding. A live release can change between capture and the read of its chosen text. |
| O32, O33, O36, R2 | Outstanding. Scaffold and export operations can reach the destination. Actual filesystem answers, including Windows link and parent handling, determine what stands. |
| O16, I5 (printed lines) | Left out. Printing consumes the returned placements. Its filtering, including update's limit on unchanged versions, never changes the report or a placement decision. |
| O17, O18, O19, O20, O31, T6 (preview) | Left out. Listing and inspection use a preview whose simulated removals affect only its plan. Reading the record or linting a marker reserves nothing and writes nothing for the next install. |
| O28, O29, I6 | Left out once O30's output, availability and timing are kept. Choosing an original and resolving citations feed release construction and take no protection into placement. |
| H1, H2, H4, H5, O5, O6, O13, I3, R3, R4 (remaining detail) | Left out once admission, record validity and changes, byte comparisons and report membership are kept. Transport, descriptions, version labels, Markdown spelling, counts and waiting messages then decide nothing further for this rule. |
| R1, R2 (stronger guarantees) | Open. The sources establish neither exclusion through every takeover nor persistence and atomicity across filesystems and crashes. Preservation and reporting where writers overlap after takeover or a restart sees only some writes remain unchecked. |

#### Paths sharing an operation

- O1 can reuse a current lock. O2 edits a request, O3 uses the same edit with a deletion that may leave a dependency selected, and O4 converts empty inputs first and resolves afresh. All reach O7 through [settle.ts](../../../src/commands/settle.ts) lines 390–409 and 555–572. Only the resulting sets reach `install`. O5 saves requests and lock separately and can restore inputs without restoring copies. O6 alone places nothing. Reuse skips the swap lock, staging checks the old inode under it, and a later export takes it anew. A rival can enter in between.
- A host can enter O7 directly. A present disk lock is parsed and compared, a supplied format 2 lock need not have a disk counterpart. Direct and transitive packages share the full-name lookup. Registry and Git use installed membership, live sources use capture. Once admitted with the same bytes and public entries, all reach the same claim by short name, regardless of export alias. O28 searches past recorded and marked copies, O29 can explicitly take one. Both feed O30, whose whole release or successive swaps can change what O8 reads after capture.
- O25 replaces requests and O26 changes one through O24's versioned edit. O27 creates only on absence. O35 shares O34's request preparation but can then create a lock. O23 can restore requests after a failed lock write. These share O5's individual saves, without a lock across both inputs. O22 can also save a lock without checking its version. The final selection alone loses these intervals and refusals.
- In O7, global skill generation and the no-tree report skip project placement. In project mode even an empty source list reaches O8. With the internal link above, an extra `kit.md` makes `sameTree()` differ. The skills swap precedes the ownership read, which needs a regular file even with a record ([exports.ts](../../../src/lib/environment/exports.ts) lines 351–360, 989–995 and 1367–1378). O36 can also reach `specs/packages` through an agent folder leading to `specs` with a managed entry named `packages` (lines 330–337 and 659–674). O32's direct seed copies and licensing rewrite and O33's exclusive creation or versioned refresh can reach `git.md` or `licensing.md` without reading the placement record.
- O8 feeds both real placement and O17's preview through `planSpecs()`. O18 and O19 inherit only the preview. Its removal callback returns true without deleting anything (line 1204). Real placement checks again before unlinking (lines 819–822). An intervening edit can change which file O12 sees as a blocker. Another provider's arrival or retirement can change O13's links even at the same version.
- O9 and O10 share `ownerOf()`. An eligible marker wins. Otherwise the code tries missing names in whole-name order before available names by organization and package. A missing provider's record can reserve an empty path, but cannot defeat another eligible marker. A missing live folder alone does not make the lock stale ([lock.ts](../../../src/lib/environment/lock.ts) lines 204–222). The export remembers its possible paths yet builds blocked results from available sources alone ([exports.ts](../../../src/lib/environment/exports.ts) lines 986–1028, 1086–1095 and 1321–1328).
- O14 shares the version and lock checks of other individual replacements. O11's reread and removal can be separated by an outside write. O15 can remove the record or use O21's whole replacement without an individual version check. Direct O21 also lacks the enclosing environment lock. Another writer can change the record after planning, or a copy can land before record publication fails. Even a successful local process probe can lead to the ten-minute age test for another holder ([install-record.ts](../../../src/lib/environment/install-record.ts) lines 17–20 and 33–45).

#### Earlier histories and other tests

The [earlier run](../../../docs/skills.md) at line 168 reports 256 model steps, 48 applications of the rule and three caught faults. There was no new run for this account.

The [defect study](../../../docs/guard-candidates/defects.md) records `6000e8ca` as a change of intent. It reports failure before that change and validation on it. The first permitted and forbidden cases compare the standing owner with the earlier organization. `first-by-org.patch` restores the earlier choice. The other two faults report the winner or an unselected package blocked.

For `d45bab42`, a missing package's record competed with another selected package's marker. The standing package was reported blocked and links to the missing one led to its file. The driver always supplies selected releases and cannot separate marker from record. [exports.test.ts](../../../src/lib/environment/exports.test.ts) lines 321–331 cover the marked provider present and absent, the missing rival omitted, the resolved link and the wait. Link correctness belongs to `environments-41`. Its effect on later ownership remains outstanding here. The neighboring stale-copy histories concern `environments-58`.

The same tests check both reported paths (lines 110–114 and 573) and distinguish `a/kit` from `a-b/kit` (lines 587–605). [Placement tests](../../../src/lib/environment/placement.integration.test.ts) exercise language choice with live sources and internal links. [Environment tests](../../../src/lib/environment/environment-contract.integration.test.ts) exercise overlapping writers. None is a probe for this guard.

## The code the rule depends on

The declaration's `code` names three files of `src/lib/environment/` and `src/lib/files.ts`; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`exports.ts`](../../../src/lib/environment/exports.ts) | `exportEnvironment()` decides which package's copy stands at a path and which packages are reported blocked there, and writes the file. Every kept fault patches it. |
| [`marker.ts`](../../../src/lib/environment/marker.ts) | The first line of a placed copy names its package. The install reads it to tell whose copy stands, and `standing()` reads the same line. |
| [`placed-record.ts`](../../../src/lib/environment/placed-record.ts) | The placement record says which package placed the file at a path. The install reads it to decide whether a copy is a package's own. |
| [`files.ts`](../../../src/lib/files.ts) | `sha256()` gives the hash the placement record saves for a path, and `readVersioned()` and `writeVersionedBytes()` read and write the placed file itself. |

The shared current-package reader in [`current.ts`](../../../src/lib/environment/current.ts) admits these releases by their installed files and the record from [`install-record.ts`](../../../src/lib/environment/install-record.ts). Release 2.0.0 retains `spec/kit.md` as installed support, with only its skill listed in `main`, so dropping public provision exercises the same leaving behavior as before.

Everything else the call reaches is input the model takes as given, as the sections above say: the release files and lock the driver writes, how a manifest says what a release provides and the rewriting of citations inside a copy.
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that alters what an install does is still found.

## Sinks

`sinks` names `placedSpecPath`, the function in [`exports.ts`](../../../src/lib/environment/exports.ts) that gives the path of a package's placed spec, from which every placement and replacement at that path starts, and `removeUnchanged(`, the function in the same file by which a copy leaves.
A removal does not always start with `placedSpecPath`: a copy no longer placed for its package leaves from the path its previous record names, passed to `removeUnchanged(` directly.
No file of `src` outside the code above holds either, so nothing is held apart.
