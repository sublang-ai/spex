<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# kept-folders

The module drives the built CLI of the copy, `dist/cli.js`, as a person runs it: `spex verify --output <folder> <guard>` in a project of its own, with `<folder>` and that project side by side in a fresh folder under the OS temp folder.
The project holds one guard, `x-2`, with no translation yet, so each run prepares `<folder>/x-2`, leaves the guard's report file there and stops, or is refused before it checks any guard; no Java runs.

## Events

- `stand` is the person's own act, done by the module with the file system alone: it removes whatever stands at `<folder>/x-2` and puts a folder there holding `mine.txt` and, as the params say, a `spex-verify.txt` file, a `spex-verify.txt` link to `mark.txt` in a folder `elsewhere` beside `<folder>`, or none.
  With `folderlink` the folder itself stands in `elsewhere` and `<folder>/x-2` is a link to it.
  The first line written is the person's notes (`text` 1), the mark followed by the person's notes on the same line (2) or the mark alone (3); a second line follows. With `text` 0 no file is written, so a `spex-verify.txt` link then leads nowhere.
- `run` is one process of the built CLI, started with the copy's Node, its working folder the project and `GIT_CEILING_DIRECTORIES` at the sequence's folder, so that the project is the folder it starts in.
  It ends with status 1 every time: the guard has no translation, or `--output` is refused. Another status, a signal or a process that cannot start throws, a failing binding.
  So does a CLI that does not know `--output`, as one from before `--keep` was renamed: it refuses every run, which would read as nothing gone. To replay the guard on such a commit, give the module as it was then.

No party outside the CLI is called; the file system is the only thing the code reads and changes.

## The observation

`run` reads, before and after the process, everything at `<folder>/x-2` and in `elsewhere`, links not followed: each entry's kind, bytes or link text, its inode number, birth time and change time.
`gone` is true where something stood at `<folder>/x-2` before the run and any of that differs afterwards.
The numbers and times tell a folder removed and made again with the same bytes, as the second of two runs makes it, from the one that stood, and no reading changes them, so a refused run reads the same before and after.
This observes the rule's effect where it takes effect, on the file system, after the call returns: a run that removed, emptied, wrote into or relinked the person's things, or anything a link there led to, gives `gone=true`.
A run that changes what stands there and puts it back with new inodes is seen too; one that restores the same inodes and times within the run is not.

## The model

- `When` is a run, `While` that something stands at `<folder>/<guard>` and it is not a folder and no link holding a `spex-verify.txt` file, no link, whose first line is the mark alone, as guards-88 reads; `Shall` that nothing is gone.
- `Effect` of a run, `gone`, is whether what stood was marked: `src/guards/checks.ts`, `keptBySpex`, answers that, and both deciders call it.
  `src/guards/commands.ts`, `verify`, finds `taken` before any guard is checked and refuses the run, leaving the folder; `src/guards/checks.ts`, `prepareKeep`, called there for every guard before the first is checked and from `src/guards/verify.ts` for each guard, removes a marked folder with `rmSync` and makes it again with its own `spex-verify.txt`, or throws for an unmarked one.
  `leaveReport` of `src/guards/checks.ts`, called from `commands.ts` once the guard's block is printed, writes only into a folder that still bears the mark.
- `After` of a run: Spex's own marked folder where it replaced one or nothing stood, else what stood.
- The model keeps only whether something stands and whether it bears the mark: those decide the effect, and the three params of `stand` stay distinct so that each forbidden case can be put up by itself.

Plausible wrong decisions each forbidden case exposes, each restored by a kept fault of guards-89: a missing mark read as a mark (`unread-mark`), any `spex-verify.txt` taken as the mark (`mark-exists`, the test before e188d5db), a first line that only starts with the mark and a mark read through a link (`mark-prefix`, the test between e188d5db and a913696c).

## Paths and limits

- The calls of `prepareKeep`, in `commands.ts` for every guard and in `verify.ts` for a guard with no translation and for one that reaches TLC, pass the folder and the guard's name alike and take its answer; the last is not driven. The check in `commands.ts` runs before any of them for every guard named.
- `--output=<folder>`, several guards in one run, a `<folder>` reached through a link and a guard that reaches TLC are not exercised.
- A change made between the check in `commands.ts` and `prepareKeep`, by another process, is no event of the model; `prepareKeep` and `leaveReport` each test the mark again themselves.
- A hard link named `spex-verify.txt` is a file to the code and to the rule; it is not exercised.
- `sinks` names `prepareKeep(`, the call that removes what stands, and `leaveReport(`, the one that writes into the folder afterwards; `src/guards/checks.test.ts` is apart, a unit test that calls it on folders of its own and is no code the rule depends on.
- The CLI runs in a process of its own: what it loads is not seen by `spex verify`'s check of files loaded from outside the copy. It is started from the copy's `dist`, which the binding's command built, and loads the project's installed dependencies through the copy's link to `node_modules`.

## Tests considered

`src/guards/checks.test.ts` and `src/guards/guards-commands.integration.test.ts` hold the suite's checks of the mark and of `--output`'s refusals.
They assert a few outcomes each on fixed folders; the module drives every combination of the three params from every state, so no probe is added.

## guards-89

This revision adds the [account](account.md) and changes nothing the guard checks. The eight cases of guards-89 still concern what stands before a run.

### Outstanding

- A file, special entry or dangling link in place of the folder, a non-file mark and failed lookups or reads are missing. Whether each unmarked entry and its target stay as they were is unchecked.
- Selection order, shared destinations and changes to ancestors or links are missing. The guard cannot tell which occupant is protected when one name stops the whole batch or preparation fails partway through it.
- The model has no step for a change during `run`. Whether a replacement or a folder whose mark alone changed survives a later preparation and report attempt is unchecked, even when an earlier guard made the change (specs/packages/guards.md:3031).
- The guard cannot follow a replacement through a loaded guard's commands, tool waits and subsequent writes. Whether the replacement and its contents survive each writer is unchecked.
- Separate type and text reads, removal, creation, marking, report creation, rename and cleanup are missing. The guard cannot tell whether each change reaches the entry examined or affects another entry or link target.
- Failure, interruption and overlapping runs are missing. Whether another writer or the next run leaves an unmarked or partly written folder alone is unchecked.

### Gaps in the evidence

- The module runs one untranslated guard on the host file system. It misses the loaded path, other hosts' behavior, `--output=`, a linked parent, hard links, CRLF, end of file after the mark and other suffixes. Both translations say one agent drafted them.
- `stand` can make a dangling mark link. The cases omit that link, the two links together and several combinations of links and text. No case stages the changes above.
- Screening stops unmarked fixtures before the later checks. All three faults change the shared test. None challenges a caller skipping it. Tests outside the guard cover direct refusals, the files actually left and a sibling's replacement (below).
- `gone` is false by definition when nothing stood there. A second run gives indirect evidence only. Any observed change counts, even a partial one. Snapshots miss changes restored indistinguishably and status 1 alone cannot identify a refusal.
- `binding.yaml` names neither the writers in `proofs.ts` under `code` nor their calls under `sinks`. Guard selection and path checks also use `files.ts`, `copy.ts` and `src/resolve-base.ts` outside that list.

### Questions for the person (as read, no run has shown it)

- If the current guard's command puts an unmarked folder in its own place, could the TLC judgment and sequence list change it before the report is refused? Could a declaration, test records, other TLC runs or parser and prover copies likewise reach a replacement through the saved path (O8–O18, O20–O21)?
- Could proof checking remove the person's `statements/` in a replacement even before it asks whether a proof system is available (`proofs.ts:314–318,550–552`)?
- When must the mark hold, even within a file system operation? Could preparation remove a replacement after reading the mark, or write the mark into a folder that appeared after absence or removal (`checks.ts:205–223`)? Does a temporary change undone before return count?
- Could a replacement after the report check receive the temporary file, rename or cleanup? If exclusive creation fails, could cleanup remove someone else's entry at that name (`checks.ts:240–255`)?
- Which targets does guards-88 protect for links inside marked folders, hard links and names sharing a destination? Which host-specific link types and other line endings count?
- What protection applies when two processes use the same folder? Guards-41 describes one run at a time and what happens with two (specs/packages/guards.md:1878). The command takes no lock across runs.

### Where the entries belong

The list under “In the model” gives the distinctions to keep. Each entry says what the model holds today where it holds any part of that distinction. The remaining work in that list is outstanding. Bare source names are under `src/guards/`. For O1 read the last range in `src/cli.ts` through line 133, the end of the file. For R1 the Node requirement is in `package.json` lines 83–85. Lines 17–20 cover keywords and the start of `bin`.

**In the model**

- H1, O1, I1 — which invocation, names in first-occurrence order, destination and checks still to come. Today `run` fixes one name and path. The CLI does call Git for the root, falling back to the working folder (`src/resolve-base.ts:30–39`).
- H2, I2, R1 — the resolved parent, child used for containment and joined name used later, with the actual occupant, aliases, targets, absence and errors at each lookup. Today `stand` gives a folder or a link to one at a fixed location, initially empty.
- H3, O4, I3, R2 — which directory, mark type and first line each read finds, including failure, and which entries subsequent operations affect. Keep the source filter for O16 where it decides a copy. Today `a` keeps all three params and presence, `b` keeps presence and the mark decision. With no intervening change these give the same answer.
- H4, I4 — stage, translation, fault, batch, temporary and final names, what already stands there and what was partly written. Today only the combined change to the folder and fixture targets is reported.
- O2, O3 — parent screening and the two ordered searches for a child holding the project and one without the mark. Today the model keeps only the effect of refusal on an unmarked fixture.
- O5, O6, T3 — batch position, presence, fresh reads, intervening changes, removal, creation and mark write, including where each stops. Today the model assumes a marked folder after every run starting with an absent or marked folder.
- O7–O9 — loading, reuse and waits decide whether there is another preparation and which writes follow it. Today `run` takes the untranslated path if screening succeeds.
- O10–O15, O17, T2 — which TLC saves follow text checks, parallel groups, later listings and successive judgments, when each finishes and where a copy fails.
- O16, O18 — command outcome, available records, directory creation, individual copies and sequence lists for project and faults.
- O19 — removal and recreation of the statements folder and each write before checking proof availability.
- O20, O21 — separate waits, destinations, saves and failures for parsing and proving.
- O22, O23, R3 — report attempt after success or failure, fresh mark check, occupancy at exclusive creation and rename, and cleanup by name even on failed creation. A UUID alone says nothing about ownership.
- O24, R4 — where interruption takes effect and what remains for the next call. Stopping children and removing tracked temporary homes does not reserve output.
- O25, O27, T5 — repeated calls, other calls still pending and independent scratch cleanup. Today only successive complete runs share a destination.
- T1, T4, T6 — batch before individual turns, earlier guards' commands and other writers between preparation and each use of the saved path. Today `stand` acts only outside a call.

**Left out**

- O26 and the reading and matching in I4 and T5 — even a concurrent replay read neither reserves a name nor feeds a verification decision (`skills/guard-history/scripts/replay.mjs:2226–2255,2651–2655`).
- Help, early exits before output and calls without output reach no kept writer. Writer identity and later lines play no part in the mark comparison (`checks.ts:115–121`). Once the next writer and destination are fixed, progress text, counts, exit numbers, proof details, other report fields and replay formatting decide neither of them (`commands.ts:239–268`, `report-json.ts:236–246`).

**Open**

- R1–R4 together give no common account of special links, mount aliases, recursive operations during concurrent change or abrupt death within one operation. Whether a change reaches a different protected object or leaves it altered there is unchecked.

### Paths sharing an operation

- Both option spellings, direct calls, replay and smoke use O1. Given the same selection, resolved parent, prior contents and pending writers, the caller supplies no further choice (`commands.ts:123–129,155–181`). Keep replay's full option, smoke's changed fixture and reused path, and its later separate cleanup (`scripts/cli-smoke.mjs:207–237,657`).
- O3, O5 and O23 share O4. Screening reserves nothing. Preparation checks again where something stands and publication checks again after the turn. A changed mark can separate any two answers.
- O6 reaches O5 after screening, O8 after batch preparation and loading, O9 after loading and awaiting tools. Either later call can follow another guard's command. Keep each arrival and the occupant then (`commands.ts:228–235,252–265`, `verify.ts:1404–1416,1454–1468`).
- O11–O15 and O17 share O10. Forms can stop before TLC. Model, comparison and cases can finish in different orders. Reuse can leave just a listing in the model folder. A separate steps run follows a finding. Judgments follow copy commands and can repeat by batch and translation. Each copy meets the destination then standing (`checks.ts:151–167`).
- Project and fault copies share O16–O18. Keep the project first, whether each fault runs, and each command's results and distinct record and list names (`verify.ts:1761–1813`).
- O20 and O21 share `keepFolder`. Only successful parsing leads to proving, with another wait and a different destination. O19 removes a subtree separately (`proofs.ts:472–475,534–537,550–570`).
- Successful and failed turns share O22–O23. Even a refusal at the second preparation leads to a fresh report check against what now stands (`commands.ts:240–265`).

### Evidence outside the guard

`checks.test.ts:113–179,202–208` calls preparation and publication directly. Its link tests at lines 143 and 214 skip Windows.
`guards-commands.integration.test.ts:350–367` checks the files left. In `report-json.integration.test.ts:415–434` the first guard's command replaces the second's folder. The test requires only the person's unchanged notes to remain.

The study (`docs/guard-candidates/defects.md:57–59`, `docs/guard-candidates/reference.md:36–37`) records historical replays with CLI paths moved. The longer line, linked mark and linked folder each have a forbidden case and share `mark-prefix`. The other-text case and `mark-exists` cover the earlier wider rule, a change of intent. The missing mark has its own case and `unread-mark`, with no separate defect in those rows.
