<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Guard and approval

A project root and a guard name locate one guard. It has a binding name, limits, translations in name order, proofs paired by translation name, and zero or more kept faults in name order. Each fault has a name, relative path and parsed changes. Each case has a label, permitted or forbidden kind, words and ordered steps with event, parameters and stated effect fields. The binding supplies the vocabulary, events, copied paths, optional narrower code paths, probes, exclusions from the sink search, sink strings, preparation commands, optional module and test command. The separate approval for this guard holds item labels and text digests.

### H2 Input digests

Each digest is SHA-256 in lowercase hex. For a collection Spex inserts labels in text order into an object without a prototype and hashes its compact UTF-8 JSON. Each label holds one value.

- Model labels identify the guard item, rule and their other direct citations by item ID, plus the guard description, binding declaration and individual translations and proofs by role and relative name. Item text converts CRLF to LF. Other entries use raw bytes.
- Code labels are slash-separated project paths to selected files, each with its byte digest. Selection walks the declared copy paths, follows links, omits files resolving into the guard area and the separate binding tree, and excludes probes by name or destination. It uses resolved coverage by the code paths, defaulting to the copied paths, then also tries coverage by spelling. A classification exception counts the path as code. A failed overall walk or read gives no code digest.
- Fault inputs combine the model and code digests directly with one byte digest per binding file, external probe and patch, each labelled with “file ” and its project path. Tool versions, approval, permissions and the rest of the copied content have no separate entries here.

### H3 Check record

One per guard, in JSON format 2. Model, code and faults are independently optional, including all absent. Each present part has a 64-character lowercase hexadecimal digest. Model also has nonempty Spex, TLC and proof system version strings. There are no individual trial results in it. A read holds the parsed parts or no record, with an optional cause. A save returns written, removed, unchanged or not written with a cause.

### H4 One guard's turn

A turn keeps its opening record, full-run choice, model reuse decision, code-change flag, candidate fault digest or none, loaded item and byte digests, approval comparison, tools and limits. It separately holds the loaded, copied and closing measurements, a decision to take faults from the record, and a later read of the standing record. Missing measurements have no digest.

### H5 Copies and observations

Each copy has a fresh working area, scratch space and place for probe output. Its whole-copy digest covers sorted paths, lengths, owner execute markers and bytes. A second digest adds file and directory permission bits and paths. Only the project copy also measures selected code during copying. Each copy numbers distinct event, parameter and effect combinations locally. Sequences hold ordered numbers, origin, name, completeness and judgments including matched length, application count and verdict. The project retains a set of forbidden prefixes and the first witness per forbidden case.

### H6 Findings

Each trial holds its fault name, tried flag, first new violation or none, explanation or none, any dispute, reproduced labels and witnesses, and judgments when assessed. Each forbidden label has a project witness or none and a list of fault witnesses. A turn ends with an inability to check or a result, reasons preventing a pass, proof and model findings, reuse flags and record action. Optional output holds observations and a separate report.

## Operations

### O1 Start verification

A caller supplies names, optional full mode and optional output location. Spex parses options, checks runtime support, resolves the repository root or falls back to the working directory, lists guards and rejects unknown names. It validates output outside the project, checks each destination for overlap or unrelated content, returns success for no guards, then rejects a known temporary location inside the project. Usage, discovery and destination failures return 1 before checking. It installs signal handlers and prepares all requested output areas first. Failure here can leave earlier areas prepared. It awaits each distinct requested name in first occurrence order, or all in name order, starting O2 for each. O20 handles completion.

### O2 Read a check record

At the start of a turn, at closing and during inspection, Spex tests for an entry. Any error on that first test counts as absent. It separately inspects the entry again. A link or nonregular entry yields no record and a cause. An error on this second inspection propagates. It then reads UTF-8, parses JSON and checks the allowed keys, format and H3 fields. Read or validation failure yields no record and a cause. This operation writes nothing.

### O3 Compare before loading

Full mode and an absent or unreadable opening record start with no reuse. Otherwise Spex tries O4, ignoring failure for this comparison. With a core it compares a present model digest against a fresh read of the descriptions, translations and proofs with the core's item digests. It separately compares any recorded code with a project walk. Absent code counts as matching. A matching model selects step listing and marks code changed only if code did not match. With both matching and a faults part present, it reads model and code again, then the current patches, combining them with the core's binding and probe digests. Only equality retains the opening fault digest as a candidate. Unavailable measurements give no match. Versions are not compared.

### O4 Load the guard and binding descriptions

For each requested core Spex reads the guard description, follows its binding name, lists the binding tree, reads and hashes each entry, and parses the declaration from those bytes. It resolves copied paths, code and exclusions, checks project boundaries and probe locations, then reads external probes. The listing and test command determine module, probes, both or neither. It reads the item index, resolves the guard, rule and direct citations, hashes their text and pairs cases with steps. Missing, ambiguous, unreadable or invalid inputs stop this load. Callers handle the failure separately.

### O5 Load for checking

Even after O3, Spex loads O4 anew with strict guard contents. It lists and reads translations, then proofs, then patches. It hashes the bytes it decodes, parses each patch and checks its targets against the copied paths, probes and code. Guard, dependency and repository metadata targets are excluded. With no declared files it defers the coverage checks. It searches for declared sink strings outside code, probes and set-aside paths when supplied. Invalid contents, a failed search or a sink found there end this turn as uncheckable. With no translation and output requested it also tries to leave the declaration. No check record is saved.

It hashes the loaded model and measures project code separately. A loaded model different from the opening one cancels model and fault reuse. It reads approval and compares all item labels and digests. Missing, changed or rejected approval leaves a reason against passing and work continues. A system error escaping the approval reader stops the turn. It requests the run's shared tools, creates temporary space and prepares any output. A tool or setup failure stops the turn without saving.

### O6 Check the model afresh

Without model reuse Spex checks translation forms together. Form errors end the check without saving. It then concurrently checks the first model, compares translations if several and checks the cases. Unreadable results end the check without saving. Stopped cases, disagreement, incomplete comparison, an unchecked model or zero applications prevent validation. With cases completed and translations agreeing or one alone, a broken model gets a separate step listing. Failed case expectations with a checked, applicable model also allow validation. These findings remain in the result. A failed listing can end as uncheckable or stopped. Without usable steps each fault gets an untried finding and work goes to O15.

### O7 Use a recorded model

With model reuse Spex accepts the earlier model work and proofs, and asks only the first translation for steps. An uncheckable listing ends the turn without saving. A stopped listing leaves validation undone and all faults untried. A completed listing supplies steps for O8. Other translations do not judge this turn's sequences.

### O8 Make the project copy

Spex builds calls for cases in item order followed by paths through model steps. A binding with neither execution method or no copied paths gives no copy. Otherwise it walks the copied paths and binding tree into fresh space, following links, rejecting escapes and directory loops, skipping dependencies, repository metadata and desktop metadata. It measures selected code from the same buffers it writes and restores each file’s permissions as it copies it. It links installed dependencies, measures whole content, restores directory permissions, then measures state. It compares the union of loaded and copied binding paths and the outside probes against loaded digests. Failure or change discards the copy and gives no usable digest. All faults are then untried. Otherwise it retains the measurements before commands, obtains revision information and runs O9–O11. A preparation failure retains the measurements with an empty project finding set. O12 follows unless the turn became uncheckable.

### O9 Prepare and drive a copy

After any patch, preparation commands run in order in the copy. Failure to start, timeout, signal or nonzero status stops that copy before observations. With a module, a child loads it, starts fresh state for each sequence, calls events in order, attempts shutdown after calls and emits completed effects. A detected outside load, module error or early end stops further work, retaining readable completed observations. Spex skips malformed result lines. Without a module it proceeds directly to O10. Temporary copy removal runs on exit from this execution stage, including early returns.

### O10 Run instrumented tests

If tests are declared and the module stage recorded no interruption, Spex starts the command with the copy's records location. Failure to start leaves no test sequences. After a start it reads output even after timeout, signal or nonzero exit. It records status and remaining processes. It reads regular line-oriented JSON entries in name order, flags stray entries, malformed and cut-short lines, and groups positioned lines by sequence. From one readable start at zero it retains the consecutive readable prefix up to a gap, duplicate, refusal, second start or misplaced end. A missing end marks the sequence incomplete. A system read failure discards the test read and resets the observation index. Optional output preserves readable raw lines. Other thrown errors end the turn.

### O11 Judge the project observations

Spex assembles completed module cases, module step walks and test sequences in that order. TLC judges batches under the first translation. Timeout or memory exhaustion preserves completed batches. Evaluation failure can end the turn as uncheckable. With fresh model work and values outside the declared sets, each other translation judges the first one's completed prefix. An absent answer or disagreement on matched length or verdict leaves that sequence uncertain.

Spex compares stated fields on permitted steps and before the last forbidden step. With probes alone it uses test openings for permitted cases. It counts reached, differing, incomplete and unjudged work, recording execution and comparison causes. It keeps each certain forbidden prefix through the violation and the first violation overall. O14 collects project witnesses. With output requested it preserves sequence details.

### O12 Decide whether to try faults

When copied code is available Spex combines it with the loaded model, binding, probes and patches. It compares that digest with O3's surviving candidate after project execution, including when preparation failed after copying. Equality sets reuse, leaves the trial list empty and clears the new fault digest in the returned report. It still counts loaded faults and keeps project witnesses. Otherwise it retains the computed digest if available and proceeds to O13 for each fault unless the project copy failed before yielding a digest.

### O13 Try one kept fault

In name order Spex makes a fresh copy from the project for each loaded patch. It repeats O8's binding and probe comparisons and compares the whole unpatched state with the project copy's earlier state. A failed copy or mismatch leaves this fault untried. It then uses the parsed changes from O5. It reads each target inside the copy as round-trippable UTF-8 and prepares all changes before writing any. Missing, outside, nontext or unmatched targets and no net change give tried but uncaught findings. It writes changed text with temporary owner write permission where necessary. A thrown write error can leave earlier edits in the temporary copy until cleanup and ends the turn without a save.

It runs O9 and O10. Preparation failure or timeout gives tried but uncaught. Otherwise it judges this copy separately as in O11, excluding uncertain violations and prefixes already forbidden on the project. The first remaining violation catches the fault even with incomplete execution. O14 gathers witnesses independently. With none caught, the explanation takes inherited violations first, then unsettled judgments, module interruption, test start or timeout, binding errors, halted judgment, then step or record counts with any test status and remaining processes. Ordinary findings leave later trials to run. An uncheckable judgment ends the turn before saving, including after earlier trials.

### O14 Attribute a forbidden case

For each forbidden case on either copy, Spex takes its own module case sequence followed by every test sequence opening with its events and parameters. It takes the first certain forbidden answer with exactly the preceding steps matched, enough records and all stated fields including the last effect equal. It excludes inherited violations. A project witness suppresses all fault credit for that label. Otherwise each qualifying fault contributes its first witness. A model walk alone can catch a fault without being a case witness. With reuse only project witnesses are reported.

### O15 Finish proofs and decide the outcome

Recorded model work skips proofs. Otherwise an earlier shortfall in the model, comparison or cases defers them. A project violation, difference or failed case also defers them unless full mode or the opening model digest equals the loaded one. When run, proofs are read from the load in translation order. Missing tools, absent or invalid proof, parse or proof failure stops at the first rejection. Acceptance requires completing all.

Result precedence is project violation, code difference, broken model, failed project case, inconclusive, then proved and validated. Causes, missing validation, incomplete module steps or permitted cases, unreached or unjudged counts make the remaining result inconclusive. Spex collects reasons from approval, case checks, fewer than two translations, disagreement or incomplete comparison, a nonpassing result, zero faults, every uncaught or untried fault and, unless reused, every forbidden case with neither project nor fault witness. An empty reasons list means pass. A separate fresh model finding needs completed successful cases, agreement or one translation, a checked model with applications and accepted proofs.

### O16 Assemble the closing record

1. Read the standing record via O2. Keep the opening parts separately. Start with no proposed parts.
2. Carry a reused model from the opening read. Otherwise, with a fresh model finding and both tool versions, reload O4 and measure the current model. Equality with the loaded model gives a new model part and current versions. Missing or unequal measurement keeps the opening model if present. Without either route omit model. Cache the closing core and model, including ordinary load or read failure.
3. Only with no reasons measure current code using the binding from O5. A present digest equal to both the loaded and copied digests gives new code. Otherwise carry opening code if present.
4. Carry reused faults from the opening read, independently of step 3. Otherwise only with new code and a loaded fault digest obtain the closing core and model, using step 2's values if already requested. Read current patches and combine them with closing binding and probe digests, closing model and step 3's code. Equality gives a new faults part. Every other branch omits faults.
5. Send the proposed parts and standing read to O17 or O18. Unexpected errors before this handoff stop the turn without a save.

### O17 Save a nonempty record

Spex serializes the parts in fixed key order with two-space indentation and a final newline. It tests existence, inspects type and compares current regular content as UTF-8. Equality leaves it alone. A comparison error falls through. It tests existence again, inspects for a link, removes a detected link, then writes directly at the path. Success reports written. Removal or write error reports not written with the system cause. There is no restoration step after removal or a partial write. The error alone does not change the verdict or exit code.

### O18 Remove a record

With no proposed parts, Spex uses O16's standing read. If it contained no readable part it leaves the entry alone. Otherwise it tests existence again and, if present, removes the current entry without another content comparison. Absence leaves it alone. Success reports removed and failure reports not written, with no change to the verdict.

### O19 Stop a run

On interrupt, quit, termination or hangup the handler ends progress, stops tracked children, removes tracked copies and exits with 130, 131, 143 or 129 respectively. It performs no closing save for unfinished work and no rollback of completed changes. A later invocation starts at O1.

### O20 Report and continue

After closing and temporary cleanup, Spex counts passes, prints the guard and writes any requested report. An escaped check error becomes an uncheckable guard. Later guards still run. The display includes opening read problems and save actions, with a special message for successful changes after rejected proofs of the opening model. Reuse replaces trial lines with one notice and adds assumptions. Structured output gives null for reused trials and fault attribution. A failed report write is collected and forces exit 1. Otherwise all passing gives 0 and any failure gives 1. A run-level exception stops the loop with 1. Final cleanup removes handlers and copies.

### O21 Approve a guard

Approval accepts one known guard and optional full review. It loads the guard including patches, checks translation form, reads previous approval and prepares replacement from loaded item digests. It prints a full review or changes, then writes only if needed, removing an approval link before writing. Errors return 1, success 0. The review does not reload items before writing. This changes the approval O5 reads and leaves the check record alone.

### O22 Inspect guards through the library

A caller supplies a root. Spex lists guards, reads one shared item index and gathers each guard's items, cases, binding, translations, proofs, patches and approval. Problems leave comparison states unknown. For a complete entry it reads O2, takes versions from the record, measures current model if model or faults are present, walks code, and combines both with loaded binding, probes and patches. Each part independently reads none, same or changed. Unavailable measurements do not match. It returns plain entries and problems without trials or saves.

### O23 Print guard inspection

The read command refuses arguments, resolves the root, calls O22 and prints formatted JSON. Entry problems still allow status 0. Invocation or reading exceptions give 1. It leaves project state alone.

### O24 Select changed guards

The affected-check script prepares a temporary merge-base tree. For each current guard it loads the guard's own inputs, measures code and hashes the guard folder including the check record, excluding desktop metadata, and the binding and probes. It selects unreadable or differing entries against the earlier tree. It removes the temporary tree, warns for removed guards and invokes O1 without full mode only for selected names. It propagates the child's status or failure. Setup failure can stop selection before verification.

### O25 Run pre-push checks

After conflict checks, build, lint and scope selection, documentation scope runs script tests. Other scopes configure the proof system if needed and run O1 for all guards in ordinary mode. A failing command stops the script. Successful verification is followed by browser type checking. Record changes remain in that working tree.

### O26 Run automation

The selected CI job runs O24 after setup and tests. The full workflow invokes O1 for every guard in full mode on its build. These calls act on the job's working tree. Neither verification command transfers its writes to another working tree.

### O27 Prepare a drafting bundle

Given a known guard and destination, Spex validates the destination, loads a strict O4, rereads the declaration and compares its digest, gathers declaration sections, code and items and hashes the drafting facts. It writes the bundle or reports a read or write failure. It makes no trial decision or record update.

### O28 Prepare a proof bundle

With the provers option the same command instead loads the complete guard including patches, selects the first translation and gathers items and proof statements. It writes the bundle or reports failure without trying faults or saving a check record.

## Identification

### I1 Project and guard

O1, O21–O28 use a supplied or resolved root. Discovery takes all immediate guard directories except the shared bindings directory, omitting desktop metadata. There may be none. An explicit name selects one exact listed spelling or is refused. Each guard has one designated check location and one approval location, either possibly absent. O2, O17 and O18 address that path anew each time.

### I2 Items and cases

O4, O5, O21–O23 and O27–O28 use item ID. Zero or multiple definitions fail lookup. The verification item must identify one behavior. Direct citations from both are deduplicated excluding the pair. A case takes the first matching step entry by label. Missing or unmatched entries fail loading. Inspection can retain partial information.

### I3 Binding and input paths

O3–O8, O13, O16 and O21–O28 use one named binding, possibly shared by several guards. Paths can cover zero, one or many entries. Walks retain distinct relative spellings, coalesce the same copied path and follow destinations for classification. Translation, proof and patch collections use validated names in sorted order. Each proof takes its matching translation and O15 looks up each translation's proof by name. No translation stops loading. No proofs or no patches can load.

### I4 Patch location

O13 takes the copied target by relative path. Each hunk searches at its shifted stated position then outward, earlier first on ties, never before the preceding replacement's end. It takes the first matching old lines, adjusts subsequent offsets and fails if none match.

### I5 Observations and violations

O9–O14 use module sequence position or probe source plus sequence identifier and numbered place. Several lines in a place interrupt the usable prefix. Equal records share a local number by normalized event, sorted parameter and effect fields and recursively ordered set members. For a fault prefix Spex looks up each record's text in the project index. A missing number gives no match. Otherwise membership of the complete ordered number prefix through the forbidden record decides inheritance regardless of source or suffix. Many sequences may match one case. O14 takes one witness per copy, O15 gathers all credited faults by label.

## Together

### T1 One command

O1–O18 and O20 run one guard turn after another. Repeated names in one command are dropped. Each later guard starts its own reads after reporting the previous one. The tools request is shared. O6 overlaps independent model work. O8–O14 await project assessment before fault copies and finish each trial before starting the next. O15 precedes O16, which chooses one of O17 and O18. O19 can end the command between stages.

### T2 Reads before later changes

O2–O5, O8, O12–O13 and O16–O18 hold no project lock. The comparison, load, project walk, each copy, closing measurements, content comparison, removal and write are distinct accesses. Changes by another process can intervene even between directory listing and individual reads. A turn continues with its retained values and the later observations described above.

### T3 A second verification

Two O1 runs including O24–O26 callers can overlap on the same guard. Copies are separate. Neither run waits for the other's record work. O16 takes carried parts from its own opening read even if its standing read differs. O17 compares then writes independently. O18 acts on the path after the standing read. No generation number or conditional replacement ties a change to an earlier read.

### T4 Other readers and writers

O21 can overlap O5 and another approval, including during review. O22–O24 and O27–O28 can read while verification or edits proceed. They take no shared lock. O22 shares an earlier item index across later entries. Separate guards can read the same binding, probes, code or items. O9–O10 run external programs with separate working areas and shared installed dependencies.

### T5 Indirect access

O23 reaches O2 through O22. O25 and O26 reach the same saves through O1, including O26 through O24. Resolved links can give distinct input paths a common destination. A record's final link inspection is separate from opening the path. No exclusion for other users of a common destination is taken.

## Relied on

### R1 Runtime and storage

Sources are package.json, src/guards/commands.ts, copy.ts and record.ts. The package specifies Node 22.15 or later and O1 tests for module hooks. O2–O5, O8, O13 and O16–O18 rely on the host's directory listings, link resolution, file types, reads, permissions, writes and removals. Copies use fresh temporary directories and dependency links, using junctions on Windows. The path operations are synchronous within the calling thread. I found no supplied storage contract for a stable view across calls, exclusion of other writers, atomic whole-record replacement or recovery after interruption. O22–O24 also read without that protection.

### R2 Equality of inputs

Sources are src/guards/approval.ts, files.ts, record.ts and copy.ts. In both modes O3–O5, O8, O12–O13, O16 and O22–O24 use Node's SHA-256, text encoding and JSON serialization for H2 and H5. Equal digests stand for equal labelled content. I found no independent guarantee of unique digests. Only the within-turn copy comparison includes whole-copy permissions. Installed dependencies, execution environment and tool versions are outside the fault comparison. O17 compares serialized text directly.

### R3 People and previous results

Sources are src/guards/verify.ts and commands.ts. O5 uses the item approval prepared by O21. O7 and O12 rely on the opening record representing earlier results, as the report's assumptions state. Matching ordinary runs use those parts without identifying their author or reading earlier trial evidence. Full mode bypasses both reuse decisions. O16 can carry opening code in either mode. O22 reports content comparisons alone. I found no supplied promise about who else writes these values or whether inputs stay fixed during review or execution.

### R4 Binding and project programs

Sources are src/guards/runner.ts, records.ts and verify.ts. O8–O14 rely on declared paths, events and values describing the project and on truthful, ordered effects. Module mode requests a fresh start for each call sequence. Probe mode takes the tests' own starts, places and endings. Combined mode runs tests after the module succeeds. Spex checks shapes and sequence continuity and observes module loads. Its listed assumptions leave test reach and reporting partly or wholly to the project. I found no guarantee of repeatable execution, isolation of external state or unchanged linked dependencies. Reused faults run none of these programs on patched copies.

### R5 Judges and provers

Sources are src/guards/tlc.ts, checks.ts, tlapm.ts, proofs.ts and verify.ts. O5–O7, O11, O13 and O15 use Java 11 or newer from the configured Java home or command search path, and an explicitly supplied TLC archive or the cached or downloaded pinned TLC 2.19. A supplied archive can be unpinned. The proof system comes from SPEX_TLAPM alone. Its absence leaves requested proofs unaccepted. Spex consumes completed judgments and strict proof results. Its assumptions include agreement on the meaning of inputs, solver soundness and the translations describing the intended behavior. I found no independent establishment of these properties. O7 skips new proofs and O12 can skip all patched judgments.

### R6 Child lifetime and time limits

Sources are src/guards/processes.ts and commands.ts. O6–O11, O13, O15 and O19 rely on runtime timers, exit events and operating-system process controls. POSIX runs use separate groups. Linux can also identify marked descendants and repeat termination searches. Other group checks use a signal probe. Windows uses tree termination for a running child and reports no remaining processes after exit. The remaining-process check is skipped after timeout or start failure. I found no supplied guarantee of exact timer delivery or cleanup after an unhandled process termination.

### R7 Automation and working trees

Sources are scripts/affected-guards.mjs, scripts/prepush.sh and the CI, full-checks and release workflows. O24 depends on an available merge base and archive extraction. O25 uses the local build and scope decision. O26 uses the workflow build and configured tools. The selector compares guard folder, binding and code digests, with no separate item-text comparison. Direct O1 and full workflow runs bypass selection. I found no promise of coordination with other invocations on the same tree.

## Where read

Source locations below are relative to the supplied project root. Unqualified TypeScript names in this list are under src/guards/.

- H1 — files.ts 80–157, 432–490, 755–765, 895–915, 940–1009. approval.ts 25–38, 59–82.
- H2 — record.ts 56–74, 183–321. files.ts 401–416, 523–558, 672–677, 895–901. approval.ts 25–35.
- H3 — record.ts 25–49, 78–166.
- H4 — verify.ts 1339–1448, 1517–1565, 1740–1747.
- H5 — copy.ts 250–380. records.ts 84–112, 376–460. verify.ts 776–785, 1743–1779.
- H6 — verify.ts 305–390, 1886–1977. report-json.ts 193–246.
- O1 — src/cli.ts 35–45. src/resolve-base.ts 29–39. commands.ts 80–259. files.ts 776–779.
- O2 — record.ts 90–166. verify.ts 1373, 1517. src/lib/guards.ts 235–245.
- O3 — verify.ts 1373–1399. record.ts 183–201, 247–258, 287–321.
- O4 — files.ts 382–490, 755–765, 828–885. items.ts 140–149, 214–218, 239–308. approval.ts 25–35.
- O5 — files.ts 575–647, 792–805, 895–915, 940–1009. verify.ts 1401–1472. approval.ts 59–80, 124–138.
- O6 — verify.ts 1630–1749.
- O7 — verify.ts 1428–1448, 1630–1659, 1682–1733, 1842–1849.
- O8 — verify.ts 494–498, 535–569, 1751–1795. copy.ts 74–82, 250–380. files.ts 499–510.
- O9 — verify.ts 573–639, 674–679. runner.ts 175–215.
- O10 — verify.ts 640–677. records.ts 376–460.
- O11 — verify.ts 840–917, 976–1012, 1108–1219, 1764–1779. checks.ts 844–893.
- O12 — verify.ts 1781–1798, 1886–1908, 1960–1964.
- O13 — verify.ts 535–594, 776–785, 1112–1121, 1582–1629, 1796–1825. patch.ts 171–268.
- O14 — verify.ts 976–1004, 1192–1218, 1893–1908. records.ts 568–609.
- O15 — verify.ts 415–417, 1830–1908, 1967–1977. proofs.ts 546–575.
- O16 — verify.ts 1470–1488, 1508–1566. record.ts 183–201, 247–258, 315–322.
- O17 — record.ts 78–88, 331–364. verify.ts 415–417.
- O18 — record.ts 331–348.
- O19 — commands.ts 201–220. processes.ts 137–166. copy.ts 95–127.
- O20 — commands.ts 232–279. verify.ts 1468–1492, 1943–1950. report.ts 151–165, 485–511, 549–573. report-json.ts 205–246.
- O21 — commands.ts 288–359. approval.ts 124–156.
- O22 — src/lib/guards.ts 208–315. package.json 48–51.
- O23 — read.ts 27–41. src/cli.ts 42–45.
- O24 — scripts/affected-guards.mjs 20–72. package.json 75.
- O25 — scripts/prepush.sh 7–35.
- O26 — .github/workflows/ci.yml 40–54, .github/workflows/full-checks.yml 7–14, 147–148, .github/workflows/release.yml 84.
- O27 — bundle.ts 297–314, 327–373.
- O28 — bundle.ts 297–326, 366–373.
- I1 — src/resolve-base.ts 29–39. files.ts 382–395, 776–779. commands.ts 141–160. record.ts 47–54. approval.ts 82–83.
- I2 — items.ts 140–149, 239–308. files.ts 755–765. src/lib/guards.ts 208–223.
- I3 — files.ts 432–490, 523–558, 792–805, 950–1009. copy.ts 250–284. proofs.ts 546–561.
- I4 — patch.ts 171–210, 224–253.
- I5 — records.ts 84–112, 376–460, 568–609. verify.ts 776–785, 1112–1121, 1192–1218, 1895–1904.
- T1 — commands.ts 150–160, 215–275. verify.ts 1644–1659, 1760–1849, 1470–1489.
- T2 — verify.ts 1373–1448, 543–568, 1517–1565. record.ts 156–166, 338–364.
- T3 — commands.ts 249–268. copy.ts 318–335. verify.ts 1517–1565. record.ts 338–364.
- T4 — commands.ts 327–357. src/lib/guards.ts 300–315. copy.ts 345–370. bundle.ts 314–350.
- T5 — read.ts 33–40. scripts/affected-guards.mjs 65–72. scripts/prepush.sh 29–33. record.ts 210–221, 349–361.
- R1 — package.json 83–85. commands.ts 135–146. copy.ts 318–380. record.ts 133–166, 331–364.
- R2 — approval.ts 25–35. files.ts 432–447. record.ts 56–74, 226–280. copy.ts 289–310.
- R3 — verify.ts 1373–1399, 1431–1448, 1544–1565, 1943–1949. commands.ts 327–357.
- R4 — runner.ts 175–215. records.ts 376–460. verify.ts 596–677, 1298–1324.
- R5 — tlc.ts 30–40, 72–93, 179–213. checks.ts 844–893. tlapm.ts 37, 126–174. proofs.ts 546–575. verify.ts 1298–1324, 1725–1733.
- R6 — processes.ts 81–83, 122–166, 193–247. commands.ts 201–220.
- R7 — scripts/affected-guards.mjs 20–72, scripts/prepush.sh 7–35, .github/workflows/ci.yml 40–54, .github/workflows/full-checks.yml 147–148, .github/workflows/release.yml 84.

I did not read project history, the project's top-level guards tree, other accounts or external sources. I could not follow actual binding commands, probes, patches, translations, approvals or saved records for a particular guard. I did not run verification, tests or workflows, inspect installed dependencies or external tools, or trace arbitrary edits by other programs. I followed the verifier's use of tool answers, not the internal algorithms of TLC, the proof system or its solvers. I did not trace each test fixture, generic project editing command or the internals of the earlier-wording lookup for approval.
