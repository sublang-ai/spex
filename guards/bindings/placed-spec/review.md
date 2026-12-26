<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the placed-spec binding observes

The [binding declaration](binding.yaml) names three events. The [driver](binding.mjs) runs each sequence in a fresh project.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `install(holds, providing)` | The driver prepares the selected local release and its lock, then calls the production [`exportEnvironment()`](../../../src/lib/environment/exports.ts). | After the call returns, `observe()` reads the bytes of `specs/packages/kit.md`. It distinguishes a known release copy, either user-written text, a file with other bytes, and a missing file. |
| `write(to)` | The driver acts as a project user and writes one of two known byte sequences to that path. | This sets up the next install with an edited placed copy or a file wholly the user's own. The event reports no effect. |
| `forget()` | The driver removes `.spex/placed.json`, as when a clone has the project files without the local placement record. | This sets up an install without the record and leaves the file at the path alone. The event reports no effect. |

Each release is a format 3 live folder: `spec/kit.md` stays present while `main` provides either `spec` or `skills/acme-notes`. The driver writes format 2 requests before resolving them, so placement reads the same request bytes bound by the resulting lock. No artifact selection or translated path is involved.

## environments-58

When [environments-57](../../../specs/packages/environments.md#environments-57) requires the file to survive, the driver knows the exact bytes it wrote. A missing file or any byte difference after return exposes a breach. The release copies come from separate clean installs of each version. The known user-written bytes supply an independent reference for preservation.

If the exporter overwrites or removes the file and restores its bytes before returning, the read sees only the restored file. The driver also bypasses the CLI's [`settle()`](../../../src/commands/settle.ts), which installs packages and chooses the lock passed to the exporter. The [package resolver](../../../src/lib/environment/resolve.ts) supplies the driver's lock for the direct library call.

### What the [account](account.md) adds

This revision changes nothing the guard checks. It still checks the bytes after each completed export against the file the model expects for one available local package or an empty selection.

#### Outstanding

- Another output can reach the file or its parent before placement reads it. Preservation from the start of the install is unchecked even with no package selected and no record.
- A clone or library caller can supply a record, valid or malformed, with matching or differing hashes and several names for one path. The guard misses which saved hash permits replacement or removal.
- A checkout can restore the recorded bytes, the current derivation or another release's bytes. The guard misses when protection ends or resumes after adoption, update or retirement.
- One version can give different bytes as the live source, language or standing peers change. The guard misses which derivation the file must differ from.
- A selected release can be unavailable. Competing names, markers, reservations, links, non-files and other files of the same basename can change who places a copy or keeps its record. Preservation when a source returns, a blocker goes or ownership changes is unchecked.
- Commands and hosts can change inputs, reuse or swap trees, refuse placement or restore inputs alone. A failed install can leave earlier removals or replacements under the old record. The guard misses what survives failure and what the next install may change.
- Calls can overlap, lose a lock or recover it. A save, checkout, record change or redirected path between reads and effects can change both comparisons. The guard misses which bytes survive removal, replacement and later installs.

#### Gaps in the evidence

The driver goes straight from local resolution to export. It skips command publication, installation and final checks, installed Git and registry releases, competing writers, recovery, interrupted writes and differences between Windows and other filesystems.
It reads the destination only after success and would follow a final link. It sees neither entry identity, intermediate changes nor the saved record itself. Clean installs give comparison bytes without independently checking their derivation.
Neither fixture isolates a one-byte edit at unchanged size and time, a line-ending change or removal of just the marker. The binding runs no probes or ordinary tests.
No approved case singles out the outstanding differences. Even within the model, none singles out a recorded unmarked edit, a recorded same-version reinstall after editing or a package returning after retirement of an edited copy.
The clone reinstall, older clone and wholly owned file have permitted cases without separate forbidden counterparts.

#### Questions for the person (as read, no run has shown it)

- With an empty selection and no record, what should happen when `.gitattributes` is a hard link or internal symbolic link to the edited file? Appending missing LF rules under [environments-44](../../../specs/packages/environments.md#environments-44) appears to change those bytes before placement (`exports.ts:798–814, 1373–1378`).
- If `specs/packages` points to `.spex/skills`, may replacing a different generated tree remove the edit? If an agent folder resolves to `specs/` and its format 1 manifest lists `packages`, may retiring that folder remove it? Both removals appear possible before planning even with an empty selection (`exports.ts:311–335, 457–481, 1367–1378, 1409–1420`).
- Does protection start at entry, at the planner's read or whenever the bytes qualify? Does temporary loss followed by restoration count? Does a link substituted for a file with identical bytes leave it in place?
- Is a new edit protected if saved after the second digest read but before removal without the file lock, or after the version comparison but before rename by a writer holding the file lock? The removal appears able to delete it and the rename to overwrite it. The last check before rename verifies lock ownership (`exports.ts:819–822, 1121–1128`, `src/lib/files.ts:420–426`).
- Does a matching hash supplied from elsewhere count as last saved, even for the reader's own bytes? Which entry counts when several organizations name the same path? A valid entry appears able to authorize replacement or retirement (`placed-record.ts:57–85`, `exports.ts:1032–1053, 1097–1108`).

#### Where the entries belong

“In the model” below includes what remains outstanding. Today `install` keeps selection, version and provision, `write` distinguishes two reader texts and `forget` loses the record. The translations keep the saved derivation or whether the file matches it. None splits an install into calls that can overlap.
File names without a directory here refer to `src/lib/environment/`. The account's [source list](account.md#where-read) gives the readings for each entry.

| In the model | What matters for preservation |
| --- | --- |
| H1, I1, I3 | Project mode, chosen root, physical route, access, kind and other matching basenames. Two roots can reach one file. |
| H2, R4 | Actual bytes or absence, a non-file, the separately read marker and the digest comparison. Exclusive creation can fail. The temporary name itself makes no decision once its location and creation result are known. |
| H3, I2 | Original record text, validity, full names, exact paths and hash matches. One bad entry invalidates all. A matching entry can retire a file before another name is visited. |
| H4, H5, I4, R6 | Requests, supplied or published selection, public entries, installed inventory, live capture, availability and language choice. Keep the source and bytes seen at each read. The planner sees those results alone from outside providers. |
| H6, I5 | Cached observations, owner, reservations, claims, paths already removed, blockers, standing peers, queued writes and resulting record. Later placement reads no report wording or display counts. |
| H7, I7 | Tree and file lock targets, holder, expected version, staging and earlier tree identity. Different names for one file need not share a lock. |
| O10, O32, O33 | Keep generated tree replacement, agent mirroring and LF append in order before O11. Independent cleanup shares the managed-folder test and recursive removal with mirroring but can run separately. Keep the resolved locations, manifest format, marks and folder promotions wherever they reach H2. |
| O11 | Keep record, source, basename, digest and marker reads and refusals separately. A save can fall between the two cached readings. |
| O12 | Compute the owner from eligible markers then prior entries, reserve unavailable copies and give standing owners first claim before name order. |
| O13, O14 | Package removal and loss of provision share retirement once neither supplies a claim or reservation. Keep each previous name, cached comparison, second digest read, removal and resulting absence before testing blockers. |
| O15, O16 | Keep parent, destination and other basename checks. A blocked claimant's own standing copy keeps its entry and can still supply a link. |
| O17, O18, R5 | Derive from the text already read and peers still standing, including edits. Keep citation rewriting and LF conversion, independently changed checkout bytes, adoption, creation, replacement and preservation against the claimant's record. |
| O19 | Keep expected absence or digest, temporary creation, locked comparison, ownership check, rename and errors on either side of publication. |
| O20, O21, O22, T5 | After the writes, compare with the earlier record text, skip, remove or save. Planned and direct saves share ordinary replacement without a version check. A direct save can supply even an empty record and race either action. |
| T1, T6 | Separate tree swap from placement. Reuse skips the swap. Another call can prepare meanwhile and a retry plans afresh from surviving effects. |
| T2, T9, R1, R2 | Keep file and tree acquisition, refusal, recovery and loss. The tree policy can accept an old lock even for a live writer in another process. File recovery uses different host, time and liveness tests. Only the file writer explicitly verifies ownership before replacement. |
| T3, T4, T7 | Keep each call's early reads and intervening writes by editors, checkout tools, hosts or scaffold. Removal takes no file lock. Equal and edited decisions get no publication check. |
| T8 | Request changes, restored inputs, peer changes and shared folders can alter the next derivation or the bytes already there. |
| R3 | Keep link resolution, separate reads and effects, platform differences in promotion and directory sync, and failures after a rename. |

#### Paths sharing a step in the model

These entries also belong in the model. The present driver enters at O7. Sharing the later step supplies no evidence for the work before it.

| Entries | What reaches the shared step |
| --- | --- |
| O1–O4 | Install can reuse a selection, update converts first and resolves again, add proposes a request and removal may leave a dependency selected. All reach O6 then O7 through `src/commands/settle.ts:524–573`. Keep the actual selection, earlier writes and refusals. Command spelling and notices do not enter placement. |
| O5, O8 | Resolution supplies its chosen inputs or refusal. Library resolution alone publishes nothing. Commands publish requests and selection separately through O19. Failed edits can restore or remove each independently under its published version while copies and records stand. |
| O6, O43 | Host preparation shares in-place engine work and live links with installation. Keep changes to shared folders. Only installation here can reuse a tree, omit an unavailable built-in or stage and swap a tree after rechecking identity. |
| O7, O9 | Direct and command export share current-package checks before first storage creation and under the tree lock. Keep the command's earlier installation check, supplied lock, stale refusal and distinction between missing and recorded but unusable releases. |
| O28, O42 | Keep source publication between capture and rereading. First export promotes a whole folder, refresh swaps pieces individually and migration rechecks absence on Windows or claims a directory elsewhere. Partial results can reach the later read. |
| O29–O31, O38–O41 | Share O19 for versioned inputs. Conversion can restore requests, document edits can change language and named edits change only requests. Project setup expects absence, built-in setup can add a request then separately attempt a lock. Direct selection without a version shares O22's unlocked replacement. Keep each intervening install possible. |
| O34, O35, O36 | Like `write`, scaffold can change a file without changing its record. Keep the gap between testing and copying, the separate header read and rewrite, exclusive seed creation and refresh through O19 at the resolved target after checking template history, including conflicts and retries. |

| Left out | What shows it |
| --- | --- |
| O23–O25 | Inspection simulates retirement and discards the plan. Listing and direct record reads return information. None locks in a view for a later install or publishes changes (`exports.ts:1204–1216, 1242–1292`, `placed-record.ts:90–100`). |
| O26, O27, I6 | Fold source lookup into O28. Automatic search skips recorded or marked copies and compares candidates. Explicit selection can take one directly. Keep refusal or the earlier chosen paths and rewritten bytes through publication. Placement reads the resulting source and never consults the candidate index (`src/commands/export.ts:294–339`, `exports.ts:974`). |
| O37, O44–O46 | Lint, item extraction and playbook and applet discovery return findings or locations without reserving a path, changing a file or fixing a later install's inputs (`src/lint.ts:1363–1380, 1586–1610`, `exports.ts:1456–1495`). |

**Open.** No whole entry is open. Whether particular volumes identify additional names as one file or retain changes after a failed sync remains open. Preservation through those aliases and after such failures is unchecked. No promise from hosts, editors or checkout tools rules out intervening writes.
The installed `@openclaw/fs-safe` 0.26.13 checks reclaim and removal callbacks and attempts to release the handle after the protected call. This gives no exclusion against an editor (`node_modules/@openclaw/fs-safe/dist/file-lock-sync-stale-admission.js:98–154` and `file-lock-sync-root-held.js:374–391` in that directory).

#### Earlier evidence

The [candidate study](../../../docs/guard-candidates/evaluation.md) missed a clone bringing a record in both readings. The command test at `src/package-commands.integration.test.ts:1411–1421` supplies an outside path. A valid path with an independently supplied hash remains outstanding.
The [reference](../../../docs/guard-candidates/reference.md) names an overwritten edit. The guard checks marked edits with and without the record, distinguishes package removal from dropping the spec and checks untouched copies as controls. The five kept faults cover overwrite with and without a record, deletion on update, changing the marker and removal on either retirement path. The [earlier run](../../../docs/skills.md) reports catching all five. It gives no result for the questions above.
In the [defect ledger](../../../docs/guard-candidates/defects.md), `e8e0cce0`, `1aee6e48` and `0b05442b` left untouched copies stale. None demonstrates loss of an edit. Keep the blocker, link and failed read for what a retry sees. The absent provider and rival marker in `d45bab42` affect ownership and links. Treating unreadable input as absent in `412e72e8` concerns [environments-67](../../../specs/packages/environments.md#environments-67). Both histories remain outstanding here.
The ordinary tests in `exports.test.ts`, `placement.integration.test.ts` and `placed-record.test.ts` exercise such differences as marker removal with an added note, competing owners, retirement, a newer committed copy under an old record, language, missing releases, links and record parsing outside this binding. The installed fixture in `exports.test.ts:64–106` supplies its own inventory and installation record.

For the sinks below, `placed-record.ts:49–51` defines `placedSpecPath` and `exports.ts:70` re-exports it. Neither sink identifies an append or a folder removal through another name.

## The code the rule depends on

The declaration's `code` names three files of `src/lib/environment/` and `src/lib/files.ts`; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`exports.ts`](../../../src/lib/environment/exports.ts) | `exportEnvironment()` decides whether to write, replace or remove the file at the path, by its bytes and the placement record. Every kept fault patches it. |
| [`marker.ts`](../../../src/lib/environment/marker.ts) | The first line of a placed copy names its package and version. The install reads it to tell a placed copy from the reader's file, as with `edited-copy`, which opens with that line. |
| [`placed-record.ts`](../../../src/lib/environment/placed-record.ts) | The placement record holds the hash last saved for the path, which the rule names. `forget()` removes it. |
| [`files.ts`](../../../src/lib/files.ts) | `sha256()` gives the hash last saved for the path, which the rule names, and `readVersioned()` and `writeVersionedBytes()` read and write the file the rule protects. |

The [package resolver](../../../src/lib/environment/resolve.ts), the request parser and the registry client only make the lock the driver passes in, which the model takes as given, as the section above says.
The same holds of how a manifest says what a release provides and the rewriting of citations inside a copy.
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that alters what an install does is still found.

## Sinks

`sinks` names `placedSpecPath`, the function in [`exports.ts`](../../../src/lib/environment/exports.ts) that gives the path of a package's placed spec, from which every placement and replacement at that path starts, and `removeUnchanged(`, the function in the same file by which a copy leaves.
A removal does not always start with `placedSpecPath`: a copy no longer placed for its package leaves from the path its previous record names, passed to `removeUnchanged(` directly.
No file of `src` outside the code above holds either, so nothing is held apart.
