<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Output kept for a guard

## Held

### H1 Run and selection

One invocation holds its working directory, project root, available guard names, ordered selection, full-run flag, optional output spelling and resolved output path, and system temporary location. A guard's turn has its own load result, approval, recorded and current model, code and fault digests, tool availability, temporary workspace, check results and report. The run shares tool discovery, counts passes and collects report write errors in order.

### H2 Guard location

Each selected name gives one child path under the resolved output path. At each lookup there can be nothing, a directory with arbitrary contents, a symbolic link including a dangling one, a regular file, another kind of entry, or a lookup error. The link and its destination are separate entries. Ancestors can themselves be links. The run retains path strings across steps and no open directory handle or identifier for the original occupant.

### H3 Mark

One fixed child name per guard location. It can have any of the states in H2. The test uses directory type, regular file type and the first line of the whole contents decoded as UTF-8. The accepted text is exactly “Kept by spex verify.” through the period. LF, CRLF or end of text ends that line. A lone carriage return, leading signature character, spaces or other extra characters there count as text. Later lines, writer, hard link count, guard description and siblings do not enter the comparison.

### H4 Generated contents

Within H2, relative names distinguish the declaration, runs of tools, statements, test records, sequence lists, final report and temporary report. Depending on the kind, names distinguish translation, project or named fault, stage and batch. The temporary report adds a random UUID to the final name. Entries may be absent, incomplete or complete. The report describes one guard, including a guard that could not be checked.

## Operations

### O1 Select work

A person or program invokes verification. Help before the first double dash returns help. Otherwise parse left to right. The full flag sets full mode. Output consumes the next word even if option-shaped, or the value after an equals sign. Last value wins. Missing or empty values and other options except a lone dash stop with status 1. Require runtime module hooks, ask Git for the top level, fall back to the working directory on command failure, then list guards. Missing hooks, discovery errors or the first unknown requested name stop with 1. Use I1. Without output skip all kept reads and writes. Pre-push and full checks pass no output option. The affected-guard runner forwards selected names. This step changes no output.

### O2 Resolve and screen the output parent

With output, resolve relative to the working directory and normalize. Walk up absent components, treating a non-directory parent error as absence here. Resolve the existing prefix through links and reattach the suffix. On failure at a link, read its target, resolve relative to its parent and repeat, allowing up to 40 such retries. Resolve the project root. Refuse equality or descent of output under it. Walk up the output path again and require the first standing ancestor to resolve to a directory. A fault or lookup error here returns 1 without writing. Save the resolved spelling.

### O3 Screen the selection

Resolve the project root again outside the local error handler. A throw there escapes verification. In order, resolve each proposed child as in O2 until one equals or contains the project. Then start again, even after a match, looking for the first child present by its own type for which O4 fails. A lookup exception escaping either search returns 1. Otherwise refuse the containing child first, then the failed mark, with status 1. Nothing has been prepared. With no guards print that result and return 0. Otherwise refuse with 1 if the resolved temporary location is in the resolved project. An error resolving either for this last comparison lets work continue.

### O4 Read the mark

On each request from O3, O5 or O23, inspect the child itself without following a final link. Stop false unless a directory. Separately inspect the fixed mark entry itself without following its final link. Stop false unless a regular file. Open the mark by path anew, read it all and compare as in H3. Return the comparison, or false on any exception. No change.

### O5 Prepare one location

O6, O8 and O9 each invoke these steps with parent and guard name.

1. Inspect the child itself, including dangling links. If missing go to step 4. Other lookup errors propagate.
2. Run O4 anew. False stops with a refusal and no removal.
3. Recursively remove the child by path, ignoring absence. This includes the mark and all other contents. There is no separate examination of their authors or text.
4. Recursively create the directory and missing ancestors. An existing directory can be used.
5. By path create or truncate the mark and write the line from H3, the guard description and usage instructions with LF endings. Return the child path.

Errors stop at the failing step. There is no restoration of removed entries, created directories or partially written text. No further mark read separates steps 3–5.

### O6 Prepare the batch

After O3 install the signal handlers and run O5 once for each selected name in order before checking any. On failure report the cause and return 1. Earlier preparations stand, the failing path remains as O5 left it and later preparations have not started. On success begin progress and the printed report. No output option means an empty preparation loop.

### O7 Start a guard's turn

In selection order read the check record. Unless full, compare available recorded inputs with current ones for reuse. Load the guard. Zero translations at the translation loading step takes O8. Other load failures produce a cannot-check result. Look for operations named by the binding outside its declared code, stop on a finding or search error, compute loaded digests, compare approval and plan checks. A readable matching model can supply earlier results unless full. A changed loaded model cancels that reuse. Discover tools once on demand and create a temporary workspace. Failure before O9 leaves the initial preparation in place subject to other writers. O22 handles the result.

### O8 Leave a declaration without translations

With output repeat O5 for this guard, generate the declaration from the binding and write it directly by path. No tool discovery intervenes. Success still reports the missing translation. A preparation refusal supplies its own cause. Other errors reach O22. No undo of O5 or of a partial declaration. Without output only the load failure is returned.

### O9 Prepare a loaded guard again

After workspace creation repeat O5 with output, then use its returned path for O10–O21. Without output use no destination. A refusal becomes a cannot-check result, other thrown errors reach O22. After completed checks attempt the separate project check record update. On return or error clean up the temporary workspace, retaining output as written.

### O10 Save a TLC run

O11–O15 and O17 use this operation per run. Make a temporary subdirectory, write declaration, generated inputs and translations, then await TLC. On return try to record the TLC version if still unknown. With output remove the temporary Java scratch and state directories, recreate empty Java scratch, write command instructions and recursively copy the run directory into the corresponding output child. Only then check for startup failure and, unless timed out, a missing version and false assumptions. Remove the temporary run directory on exit from the protected work. A throw before copying leaves no copy from this call. A copy error leaves work already done. A reported tool failure can have a saved run.

### O11 Check translation form

Unless reusing the model, check each translation's text first. Return any text faults for that translation without starting O10 for it. Otherwise start O10 under its form name. Wait for all. Errors or form faults stop subsequent checks for this guard with the copies already made.

### O12 Check the model

After form checks start O10 with the first translation and state dump enabled. With reuse run only the listing of steps in the model location. Otherwise include the rule. A failure to check ends this guard where the result is unreadable. A stopped listing leaves the model output and skips validation.

### O13 Compare translations

Alongside the full O12, when more than one translation exists, run O10 with all translations in the comparison location. Disagreement or an unfinished comparison prevents code validation. An unreadable result ends the check after the group settles.

### O14 Run cases

Alongside the full O12 run O10 with the cases and translations in the cases location. An unreadable result ends the check after the group settles. A stopped run prevents validation. Completed cases with failures can proceed when the translations agree or comparison was unnecessary and the rule applied or was broken.

### O15 List steps after a finding

When the model broke the rule, cases completed and comparison agreed or was unnecessary, run O10 again without the rule in a separate steps location. Failure to obtain steps ends or skips validation. The first model run stays.

### O16 Copy test records

When validation proceeds, run the project copy first. For each fault actually tried repeat on its changed copy. After a started test command returns, read its records. A system read error discards the read and skips this save. Otherwise with output create the project or fault record directory recursively, list source names in text order, inspect each matching JSON Lines entry without following the final link and copy each regular file by name. A failed start skips the save. Earlier copies remain on error. Remove the working copy on exit.

### O17 Save judgments

For a completed project copy, then separately for each completed fault copy, take module sequences followed by test sequences. Run O10 per batch in order with the first translation. When values outside the declared sets were recorded and other translations are in use, repeat for the judged prefix with each other translation. A stopped batch can leave a prefix. A cannot-check result ends the guard before its corresponding list is written.

### O18 Write sequence lists

After successful assessment of the project copy write its list directly, giving run positions, completeness, counts, refusals and test outcome where present. Compare copied inputs with the planned fault digest. Reused faults or a binding failure without a project digest skip fault runs. Otherwise take faults in order, repeating O16–O18 for each completed copy with its own names. A failed or ineffective patch, binding failure or binding command timeout has no completed assessment for that copy. A module timeout can leave completed sequences and a shortfall. A timed-out test can still leave readable records. In either case assessment and list writing can follow. Direct writes can leave partial text on error.

### O19 Replace proof statements

After validation, skip proofs on model reuse or a shortfall in model checks. A code finding also defers proofs unless full or the recorded model digest matches the loaded one. When proofs start with output, generate all statement inputs, recursively remove the statements child ignoring absence, recreate it recursively and write entries one by one. Then inspect proof system availability and each translation's proof presence and text in order. Stop on the first failure. Statements already written stay even when no proof system is available.

### O20 Save proof parser work

For each proof reaching parsing, prepare temporary inputs and collect parser commands. On leaving the parser work, including a negative answer, empty and recreate Java scratch in the temporary area, write commands, make the output parent recursively and recursively copy into the translation's parser location when keeping output. Then remove temporary work. A negative answer stops the proof loop. A thrown save error leaves completed changes, skips that removal and propagates. O9 still attempts workspace cleanup.

### O21 Save proof system work

After successful parsing, prepare a separate temporary directory, run the proof system and interpret its answer. On leaving this work with output, empty and recreate cache and scratch, write command instructions, create the destination parent recursively and recursively copy to this translation's proof location. Then remove temporary work. A negative answer stops further proofs. A save error can leave a partial copy and skips that removal. O9 still attempts workspace cleanup. A successful answer advances to the next translation.

### O22 Finish one guard

Turn an escaping check exception into a cannot-check report. Count a pass if applicable, print the guard result and, with output, serialize that result with version and name and perform O23. Accumulate returned errors and continue to the next guard. After the count print accumulated errors and return 1 for any such error or any guard not passing, otherwise 0. A run-level exception here stops the loop with 1 and no rollback. End progress, unregister handlers and clean remaining temporary copies.

### O23 Publish one report

Rebuild the child path from parent and report name. Run O4 again. False returns a failure without a write. Generate a temporary name, then request exclusive creation and write the report there. Rename that path onto the final report path. Success leaves the renamed report. On create, write or rename failure attempt forced nonrecursive removal at the temporary name even if creation failed. Ignore cleanup errors and return the original cause. UUID generation is outside that catch. No second mark read precedes rename or cleanup.

### O24 Stop a run

While handlers are installed, interrupt, quit, termination and hangup end progress, request child process shutdown, clean tracked temporary work and exit with 130, 131, 143 and 129 respectively. The exit hook also cleans tracked work. Output is outside that tracking by role. There is no recovery pass for a partly prepared location or unpublished report on startup. A later invocation starts at O1.

### O25 Run a replay

The replay command prepares a separate area, chooses its verification subdirectory, clears its preparation undo list and invokes O1 for one guard, optionally full. A launch error stops it. Otherwise it saves printed text separately, reads the guard report if present, then reads kept sequence lists and associated run data for its summary. Missing report means no result. Invalid JSON or unsupported format causes refusal. A command failure can start a separate diagnostic rerun. The replay leaves the verification output in place.

### O26 Read a finished replay

Read the saved summary, require the expected fields and guard name, reload a previously present report and require the lists for copies named by saved forbidden-case sequences or saved matches for requested sequences. Missing required data or unreadable format stops the read. Reconstruct the requested sequences from the kept runs and print the summary without starting verification or changing output. A missing result gives status 1, a result 0 and a handled refusal 2.

### O27 Exercise the installed command

With a configured proof system the smoke run approves a fixture, invokes full verification, reads its report and compares its statements with separately generated ones. It changes the fixture and invokes verification again using the same destination, then reads the new report. At successful suite completion it recursively removes the entire scratch area including output without consulting the mark. On failure it retains the area.

## Identification

### I1 Project and guard names

Take the single trimmed root returned by Git or the current directory. A missing guard collection gives no names. List direct entries except the desktop metadata entry, sort by string comparison and keep directories including links resolving to directories, excluding the reserved bindings name. Each argument matches zero or one exact listed spelling. Reject any miss. With arguments retain first occurrences in argument order, otherwise take all. Different spellings can denote the same physical destination.

### I2 Parent and child

O2–O5, O8–O10 and O16–O23 use a single path per lookup, yielding one entry, absence or error. Containment means string equality or prefix ending at the platform separator. O3 takes the first match of each of two independent ordered searches, possibly none or different names. The resolved child for containment is not substituted for the child path used for removal.

### I3 Mark and contents

O4 selects only the fixed child of the then named directory, zero or one. No search by contents, owner or prior run. O5 removes all descendants through recursive removal, without choosing among them. O16 lists zero to many immediate entries and takes every regular entry whose name matches `/^.+\.jsonl$/` (the dot does not match line terminators).

### I4 Run and report destinations

O10–O21 use one relative destination per stage and applicable translation or fault. The first batch uses the base name, later batches append a tilde and number, extra judges add an at-sign and translation before numbering. Each lookup can miss or encounter one occupant. O23 tries one generated path and one fixed final path, without scanning or retrying names. O25–O27 use the chosen or saved guard name and fixed report location. Replay collects the project list and available fault lists and can return multiple sequence matches across copies or none.

## Together

### T1 One invocation

O1–O9 and O22–O23 run in command order. O6 finishes the entire selection before O7. Each guard awaits its checks and report attempt before the next starts. O8 and O9 are alternate branches. Repeating a selected spelling gives no second turn. Synchronous filesystem calls order work on this JavaScript thread. No output lock, reservation or transaction spans them.

### T2 Concurrent checks

O11 starts translations together. O12–O14 can run together after that group. Each group waits for all settlements before propagating a rejection. O10 saves each returned run synchronously under its stage name. O15 follows the group. O16–O18 process the project then individual faults in sequence. O19–O21 process proofs in order. O24 can cut off remaining work when the handler runs.

### T3 Reads before changes

O3 reserves nothing. O5 looks again on each call from O6, O8 and O9. Its initial absence branch goes directly to creation. Its present branch separates O4 from removal. Even O4's type reads and text read are distinct. O23 separates O4, creation, rename and any cleanup. Each path operation uses the occupant at that operation.

### T4 Writes without a mark read

O8's declaration write, O10's copies, O16's record copies, O18's lists and O19–O21's removal, creation and copies use the saved path without another O4. Other processes can act between preparation and each write, including while tools or project commands run. O19 removes its own named subtree directly.

### T5 Another invocation

Two O1 runs, including O25 or O27 as caller, can overlap on the same destination at any stage. Neither waits for the other's completion. Each applies O3, O5 and O23 to what it finds then. A subsequent run can prepare a directory marked during the preceding run. O26 can read during a write. O27's enclosing cleanup does not coordinate with verification in a different process.

### T6 Through another guard or program

A command running for one guard can independently address another selected location between O6 and that guard's turn. A fixture command removes a marked sibling directory, recreates it and writes unrelated text. The later preparation sees the replacement and the report attempt reads the mark again. A person or other program has no registration step with verification.

## Relied on

### R1 Runtime and paths

Sources are package.json lines 17–20 and 83–85, src/guards/commands.ts lines 43–105 and 135–145, and src/resolve-base.ts lines 30–39. Node 22.15 or later is declared and the hook is tested directly. O1 relies on Git's printed root when available. O2–O4 use host path normalization, native real paths and platform separators on Windows and POSIX. The temporary location comes from the runtime. No bundled Git or Node manual was found establishing behavior for all host aliases, mounts, junctions or case rules. The explicit missing-suffix and link retries belong to O2, not later writes.

### R2 Filesystem observations and replacement

Sources are src/guards/checks.ts lines 115–121 and 202–224, src/guards/verify.ts lines 502–509 and src/guards/proofs.ts lines 314–331. Across supported hosts the code requests final-entry metadata without following a symbolic link for O4 and O5, then ordinary path reads, forced recursive removal, recursive creation and ordinary writes. O16 uses that metadata on sources only. The code relies on the host to distinguish types, resolve ancestors, remove directory contents and enforce access permissions. It specifies no common filesystem configuration or guarantee of stable identity between calls. No local runtime contract was found for recursive removal or copying under concurrent changes, or for special link types. O8 and O10–O21 do not apply the mark's type test to each destination.

### R3 Report publication

Source is src/guards/checks.ts lines 240–255. O23 requests a random UUID, exclusive creation with wx and same-directory rename on all hosts. The exclusivity request concerns the temporary creation only. Rename targets a fixed name, and cleanup addresses the temporary path without an ownership test. No bundled source establishes collision freedom, rename visibility, persistence after power loss or identical replacement behavior on Windows, POSIX and network storage. Other output writes do not use this sequence.

### R4 Callers and process lifetime

Sources are src/guards/commands.ts lines 206–277, src/guards/processes.ts lines 137–167 and 193–250, and src/guards/copy.ts lines 91–148. O24 relies on delivered signals and the runtime's exit processing. Child shutdown uses a Windows process-tree command or process signals on other hosts. Cleanup tracks temporary homes. No source promises delivery on abrupt death, exclusive use of output by O1–O27, or that invoked programs and other users leave path components unchanged. The process controls do not serialize external writers.

## Where read

Paths below are relative to the supplied project root. The rule is in specs/packages/guards.md lines 1884–1889. It cites a decision, not another item. The decision's output discussion is in specs/decisions/252-a-guard-is-kept-beside-the-code.md lines 50–52.

- H1 — src/guards/commands.ts 116–158, 221–268 and src/guards/verify.ts 1364–1468.
- H2 — src/guards/commands.ts 43–72, 158–195 and src/guards/checks.ts 202–224.
- H3 — src/guards/checks.ts 102–122, 212–223.
- H4 — src/guards/checks.ts 143–168, 227–255, src/guards/verify.ts 502–509, 1222–1245, src/guards/proofs.ts 314–332 and src/guards/report-json.ts 236–246.
- O1 — src/cli.ts 33–37, 74–77, 112–134, src/resolve-base.ts 30–39, src/guards/commands.ts 116–158, scripts/prepush.sh 32, scripts/affected-guards.mjs 66–69, .github/workflows/ci.yml 50 and .github/workflows/full-checks.yml 148.
- O2 — src/guards/commands.ts 43–72, 99–106, 159–171 and src/guards/copy.ts 87–89.
- O3 — src/guards/commands.ts 80–90, 172–204.
- O4 — src/guards/checks.ts 102–122.
- O5 — src/guards/checks.ts 202–225.
- O6 — src/guards/commands.ts 206–235, 249–252.
- O7 — src/guards/verify.ts 1364–1459 and src/guards/files.ts 940–959.
- O8 — src/guards/verify.ts 1401–1417.
- O9 — src/guards/verify.ts 1459–1492.
- O10 — src/guards/checks.ts 135–187.
- O11 — src/guards/checks.ts 356–360 and src/guards/verify.ts 1641–1648.
- O12 — src/guards/checks.ts 728–747 and src/guards/verify.ts 1650–1689.
- O13 — src/guards/checks.ts 586–590 and src/guards/verify.ts 1652–1682.
- O14 — src/guards/checks.ts 424–428 and src/guards/verify.ts 1652–1717.
- O15 — src/guards/verify.ts 1708–1724 and src/guards/checks.ts 732–747.
- O16 — src/guards/verify.ts 502–509, 648–678, 1747–1768, 1796–1813.
- O17 — src/guards/verify.ts 850–893, 1767–1770, 1810–1813 and src/guards/checks.ts 815–817, 844–864.
- O18 — src/guards/verify.ts 1222–1245, 1767–1824.
- O19 — src/guards/verify.ts 1443–1448, 1827–1846 and src/guards/proofs.ts 314–319, 546–565.
- O20 — src/guards/proofs.ts 323–332, 390–409, 465–476, 566–568.
- O21 — src/guards/proofs.ts 323–332, 489–535, 569–572.
- O22 — src/guards/commands.ts 236–277 and src/guards/report-json.ts 236–246.
- O23 — src/guards/checks.ts 227–255.
- O24 — src/guards/commands.ts 206–220, 273–277, src/guards/copy.ts 91–148 and src/guards/processes.ts 137–167.
- O25 — skills/guard-history/scripts/replay.mjs 2168–2208, 2730–2732, 2967–2995, 3040–3059.
- O26 — skills/guard-history/scripts/replay.mjs 2058–2077, 2226–2259, 2645–2655, 3044–3059.
- O27 — scripts/cli-smoke.mjs 202–241, 657–661.
- I1 — src/resolve-base.ts 30–39, src/guards/files.ts 382–390, 776–780, src/guards/types.ts 45–47 and src/guards/commands.ts 150–157.
- I2 — src/guards/commands.ts 43–72, 176–194, src/guards/copy.ts 87–89 and src/guards/checks.ts 202–214.
- I3 — src/guards/checks.ts 115–121, 205–211 and src/guards/verify.ts 502–509.
- I4 — src/guards/checks.ts 240–255, 815–817, 856–864, src/guards/verify.ts 884–891, 1244, 1810–1813 and skills/guard-history/scripts/replay.mjs 2065–2077, 2196–2208.
- T1 — src/guards/commands.ts 228–268 and src/guards/verify.ts 1404–1417, 1459–1469.
- T2 — src/guards/verify.ts 1574–1578, 1644–1658, 1713–1719, 1761–1813, 1841–1846 and src/guards/proofs.ts 553–572.
- T3 — src/guards/commands.ts 176–194, 228–235 and src/guards/checks.ts 115–121, 202–224, 240–255.
- T4 — src/guards/verify.ts 502–509, 1244, 1407–1413, src/guards/checks.ts 151–168 and src/guards/proofs.ts 314–332, 550.
- T5 — src/guards/commands.ts 158–195, 221–277, scripts/cli-smoke.mjs 207–237, 657 and skills/guard-history/scripts/replay.mjs 2226–2259, 2967–2981.
- T6 — src/guards/report-json.integration.test.ts 415–434 and src/guards/commands.ts 228–266.
- R1 — package.json 17–20, 83–85, src/guards/commands.ts 43–105, 135–145 and src/resolve-base.ts 30–39.
- R2 — src/guards/checks.ts 115–121, 153–168, 202–224, src/guards/verify.ts 502–509 and src/guards/proofs.ts 314–331.
- R3 — src/guards/checks.ts 18–20, 240–255.
- R4 — src/guards/commands.ts 206–277, src/guards/processes.ts 137–167, 193–250 and src/guards/copy.ts 91–148.

I did not search project history, the project's top-level guard tree, installed dependencies or outside documentation. I did not run the CLI or tests. I could not follow host filesystem implementations, signal delivery, arbitrary project commands, external tools or independent writers beyond their calls and the fixture shown. I traced named output paths and their callers, not every unrelated project operation given an arbitrary path that might denote the same storage.
