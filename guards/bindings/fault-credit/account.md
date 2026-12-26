<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Guard and cases

A guard has a project and item ID, a rule and cited text, a format of 1, a binding name, a whole-second limit from 1 through 2147483 and cases in item order. Each case has a distinct label, permitted or forbidden kind, words and one or more ordered steps. A step names an event, all its parameters and zero or more stated effect fields. An omitted field differs from an explicit missing value.

### H2 Binding, model and faults

The binding selects project inputs, code, preparation commands, a module, test probes or both, and a test command where present. Events declare parameter and effect names and types. Values include booleans, bounded integers, strings belonging to named sets, sets of members and optional values including null. Sets of strings can specify an order. Each named translation supplies a model and rule. Model steps hold starting state, call, effect, applicability and next state. Proofs pair by translation name. Each named kept fault holds a patch with target paths and ordered changes.

### H3 Run and copy

A guard run holds its loaded inputs, approval, tool versions, reuse decisions and model paths. Each copy has its own working area, scratch space, test output, content digest and state including permissions. The project copy also supplies a code digest. A copy can hold command status, module effects by request sequence number, early stops, test status, rejected lines and unreadable output.

### H4 Observations

Each copy numbers distinct combinations of event, parameters and full observed effect from zero and tracks newly seen strings by set. A sequence has a source, display name, record count, ordered list of record numbers sent for judgment and any reason it is incomplete. Module sequences belong to a case or a model step. Test sequences have a producing stream, sequence ID, optional test name and numbered positions for start, records and end.

### H5 Judgments and violations

Each translation and sequence has no answer or a matched count, application count, answer (matched, forbidden, differs or not legal) and model effect for forbidden or differing observations. A copy tracks uncertain positions by sequence index, disagreements, stops, counts, case differences and first findings. The project retains its observation index, all settled forbidden prefixes and a label-to-sequence mapping. A fault tracks which sequences repeat project violations.

### H6 Findings and saved results

Each fault result holds name, tried status, first catch or reason, optional dispute and run counts, and ordered pairs of case label and sequence name. Each forbidden case in the report holds a label, project sequence or null, and zero or more fault and sequence pairs. The report also holds the code result, causes, reuse flags and reasons preventing a pass, or just the guard name and inability to check it.

One format-2 check record per guard has optional model, code and fault SHA-256 digests. The model part includes Spex, TLC and proof versions. The fault digest combines model and code digests with binding inputs and patches. It stores no individual sequences or credits. Approval separately records item digests.

## Operations

### O1 Select affected guards

Pull request and manually started CI compare each current guard's contents, loaded binding inputs and code digest with a base snapshot. Removed guards get warnings. Changed or unreadable inputs select the guard for ordinary verification. An empty selection ends there. The launcher propagates a launch error or exit status, using 1 for an absent status.

### O2 Run full checks

Manual CI and release workflows call the full checks, which invoke verification with full mode and no names. This selects every guard and bypasses reuse in O5.

### O3 Start verification

The command parses names, full mode and optional output destination. It refuses bad options, missing output arguments, unavailable Node loading hooks, project discovery errors, unknown names or unsuitable output or temporary locations with status 1. It takes distinct requested names in first occurrence order or all discovered guards in name order. No guards gives status 0. It installs signal handlers, prepares selected outputs, shares tool discovery and awaits each guard and its reporting before the next. A thrown guard error becomes a cannot-check report. A command-level exception stops the loop with 1.

### O4 Prepare retained output

With output requested, the command checks all selected destinations before clearing any. It removes an existing marked output directory recursively, creates the directory and writes a marker for each guard. It repeats preparation when setting up the individual check. An unrecognized existing destination is refused. Earlier removals and creations stand if preparation stops. A missing translation can still leave a generated declaration.

### O5 Choose reuse

Read the current check record. Absence or unreadable data supplies no parts. Outside full mode, try loading the guard's core if there is a record. A matching model digest selects listing steps only. A missing or matching code part also allows comparison of the combined fault digest. Retain a matching fault digest provisionally. A failed preliminary load leaves ordinary checking selected.

Load the complete guard in O6, scan the binding's selected files for declared sink text outside the code, probes, guards/ and paths held apart, then compute loaded model and code digests. Drop model and fault reuse if the loaded model differs. Read and compare approval, recording unreadability as unapproved. Discover tools and make a temporary work area. Invalid inputs or unavailable required tools end this guard without credit. O18 makes the final fault reuse decision.

### O6 Assemble cases and inputs

Read guard settings and the binding, decode declared events, require complete parameters and decode stated effects partially. Absent or null parameter and effect mappings become empty mappings. Read the item's English or Chinese case entries, join continuation lines and pair labels with step lists in item order. Reject malformed entries, duplicate, extra or missing labels, absent kinds, empty steps, unknown keys or events and invalid values.

Read translations, matching proofs and patch contents in name order within each group. Reject missing translations, unmatched proofs, invalid patches and excluded targets, including probes and, when project inputs are listed, paths outside the selected code. A load error ends verification of this guard before making copies.

### O7 Evaluate cases without running code

On a fresh model check, check translation form first. Form errors end the guard. Run case evaluation alongside model checking and, for multiple translations, comparison. For each case and translation begin at its start, check declaration, possible stated effect and legality. For ordinary steps require a declared model effect agreeing with the stated fields and allowed where applicable, then advance. At the final forbidden step require applicability and no allowed effect agreeing with the stated fields. Retain failures or a timeout. Evaluation errors that prevent checking end the guard.

### O8 Select paths and decide whether to run copies

Use the first translation. With model reuse just list steps. Otherwise collect O7 and the model and comparison results. An unreadable check ends the guard. A stopped case check, differing or unfinished comparison, unchecked model, no application on a freshly checked model or a stopped listing leaves faults untried with empty case lists. When cases finished and comparison agreed or was unnecessary, a broken model gets a separate step listing. Completed case failures also allow copies with a checked model having applications. A failed extra listing stops validation.

From the first state, visit next states breadth first, retaining the first path to each. Missing states, unreadable steps or unreachable origins stop checking. Build calls for every case in order, then each model step preceded by its path, shortest paths first with original step order breaking ties.

### O9 Make the project copy

Start with empty project findings. Require a module or tests and selected inputs. Copy those inputs and the binding into fresh space, link installed dependencies, compute content, permission and code digests, then compare copied binding inputs and probes with loaded values. Failure or change leaves no usable copy digest. Otherwise retain the unpatched state and run O12. A preparation failure after copying leaves the digest and empty project findings. A completed collection goes through O13–O17 and O19 before O18.

### O10 Make a fault copy

For each fault selected by O18, copy the current project inputs and binding afresh. Compare loaded binding inputs and probes, then the unpatched state with O9. A missing binding, copy error or difference leaves this fault untried with no case pairs. Otherwise pass the new copy to O11. No preceding fault's observations are loaded.

### O11 Apply one patch

Read each target within the copy, require a regular file resolving inside it and round-tripping as UTF-8, then locate each change and stage replacement text. Missing targets, invalid text or unmatched changes end the trial as not caught before writing replacements. Write changed targets in order, temporarily adding owner write permission where needed and restoring the mode afterward. No change gives not caught. Both refusals leave an empty case list. An exceptional write can leave earlier replacements in the temporary copy until cleanup and abort the guard. A changed copy proceeds to O12.

### O12 Prepare and collect

Run preparation commands in order in the copy, each with a separate limit. A launch error, timeout, signal or nonzero status stops collection before observations. On a fault this gives tried, not caught and no pairs. Otherwise run O13 if configured, initialize a fresh observation index and run O14 if configured and the module has no early stop. Return collected data even when the module or tests ended early. Remove the working copy on exit from this stage. Assessment uses the returned observations.

### O13 Exercise the module

In a child process load and validate the module once. For each planned sequence request a fresh start, await events in order with cloned parameters, decode each complete effect and attempt optional cleanup even after an event error. Undefined counts as empty for an event without effect fields. Report the sequence's effects only after successful cleanup and the outside-load check. Import, start, event, decoding or cleanup failure, a detected outside load or process termination stops further work. The parent reads parseable messages, retains observations by index and records early stops or a missing finish including timeout. Earlier reported sequences remain.

### O14 Run tests and collect probe lines

Give the test command the copy's recording destination. Save launch, time, status, signal and leftover-process information. If it started, read output even after failure or timeout. Read regular JSON line streams in name order. Flag other entries. Ignore empty lines, reject an unterminated tail and separate unplaceable lines from errors with a known kind, ID and position. Validate complete event fields. Stage new string memberships per line and commit them and the record only once both parameters and effects decode. Refuse conflicting memberships, repeated set members and invalid types.

Group placed lines by stream and ID. Count placed records. Require one readable start at zero, then take consecutive records from one until a gap, duplicate, refusal, second start or end. Mark missing or premature ends and retain the usable prefix. A system read error discards the test collection and starts the index over. With retained output, copy readable streams. No sequences, refused lines, stray entries and incomplete sequences contribute diagnostics.

### O15 Assemble sequences and judge the first translation

Pair reported module effects with planned calls, first cases then model steps, skipping absent observations. Record the first different effect for a repeated module call prefix. Append test sequences after module sequences. Reuse identical observation numbers within this copy. Extend the declared values with all accepted new strings, including those outside usable prefixes. Sort by declared order where present, otherwise append new strings in text order.

Group consecutive whole sequence units up to 100,000 handed records or 20,000 distinct records, allowing a single larger sequence. Begin with all answers absent. Run TLC on each group in turn. Start each sequence at the model start. Check declaration, legality, applicable prohibition and difference from the model in that order. Only a match advances state and matched count. Count applications on legal judged records. Stop at the first nonmatch or the end.

On timeout or memory exhaustion keep earlier groups and leave this and later groups unanswered. Otherwise require success, completion message 2193, one ordered answer per sequence and readable counts, verdict and model value. Check matched length against the handed length for a match and require a smaller count otherwise. Undeclared observations, evaluation errors, unexpected output or other tool failures end the guard without a checked report.

### O16 Judge additional translations

When the model was checked afresh, more translations exist and the copy recorded new strings, take the sequences preceding the first absent answer in O15, or all if none is absent. For each remaining translation in name order rerun O15's judgment on that selection with the same copy vocabulary. No selection means no further runs. Mark each missing answer or disagreement in matched count or verdict uncertain. Retain stops and the first dispute with the count of others. Differences in application count or model effect alone affect attribution of counts or effects. A fatal judgment error ends the guard.

### O17 Locate openings and violations

Compare module case observations to stated effects through the last permitted step or the penultimate forbidden step. With tests, collect all forbidden openings by calls alone. For permitted cases use test openings when there is no module. For forbidden openings on a fault without a module also collect earlier effect failures. Record differing fields at the first failing step of each comparison. Missing permitted openings become causes.

Scan all sequences in assembled order. Count first-translation results, including unanswered records and tails. An uncertain forbidden answer stays out of the violation findings. On the project, save every other forbidden prefix through the offending record. On a fault, translate its prefix into project record numbers and mark it inherited if already present. Retain the first remaining violation of any source, including a model step. Retain the first settled difference or illegal event, excluding an effect difference already recorded as a case failure there. Collect coverage, test and judgment diagnostics. These scans continue after a first finding.

### O18 Select fault trials

After project assessment, combine loaded model, copied code, binding and fault digests when copied code is available. If this matches O5's provisional fault digest, mark faults reused and produce no individual trials. Otherwise a project binding failure without a copy digest leaves all faults untried. With a digest, even after a preparation failure, process each fault in order through O10–O17, O20 and O21. An inability to check any copy ends the guard with a cannot-check report in place of accumulated trial results.

### O19 Record cases on the project

After O17 start an empty list. For each forbidden case take its own module sequence if present, then its test openings in order. Seek the first sequence with an answer of forbidden, matched count exactly one less than the case length, no uncertainty and at least as many handed records as steps. Compare every stated effect field on every step, including the last, with that sequence's corresponding record. A missing field or different value rejects this candidate. Continue until one succeeds or candidates end. Save the label and winning name only on success. Retain the resulting map alongside the project observation index and violation prefixes.

### O20 Record cases on one fault

Start a new empty list for this copy. Skip permitted labels and labels present in O19. For each remaining case scan its own module sequence first and then every test opening. Exclude inherited sequences. For each candidate read its own answer and require forbidden at exactly the case length, with all preceding records matched, no uncertainty and enough handed records. Compare all stated effect fields from step one through the last against that candidate alone. Ignore unstated fields. On any failed condition continue to the next candidate. Append the label and first successful name once or leave the label absent. Neither a later tail nor the sequence's whole status enters this selection.

### O21 Finish one trial

Attach O20's list and the first translation's run information. A first new violation from O17 gives caught even when collection stopped early. Otherwise use the first available reason in order of inherited violation, dispute or missing judgment of a forbidden observation, module stop, test launch failure, test timeout, binding error and first-translation halt. Failing those, summarize model steps for a module alone or judged records with test status and remaining processes for probes. Append the result and proceed to the next fault.

### O22 Decide the report

Reuse proofs with a reused model. Otherwise earlier model or case obstacles can skip proofs. A project violation, difference or case failure also skips proofs unless full mode or the saved model matches the loaded model. Retain proof rejection as a cause. Choose the first applicable result in order of project violation, project difference, broken model, case failure, inconclusive for causes or incomplete validation, and proved with code validated.

Collect reasons from approval, cases, translation count and comparison, result, absence of faults, uncaught trials and untried faults. In item order look up each forbidden label on the project and gather every matching fault pair in trial order. Outside fault reuse add a reason for each label with neither a project sequence nor any pair. A checked report passes exactly when reasons are empty.

### O23 Update the check record

For a checked report reread the standing record. Carry over a reused model. For a newly established model with tool versions, reload current inputs and store the digest and versions on agreement with the loaded model, otherwise retain the opening model part if present. Other unestablished models supply no part. On a pass reread code and accept a new code part only on agreement with loaded and copied code. Otherwise retain any opening code part. Carry over reused faults or, with newly accepted code, compare the closing combined digest with the loaded one and store it only on equality.

With no parts, remove a still-present previously readable populated record, otherwise leave it. With parts, skip identical regular content, remove a symbolic link if present and write directly. Record write or removal errors as diagnostics. No individual case list is saved here.

### O24 Present the result

Print the full report by default off a terminal, or when explicitly selected. Show project findings first for their labels, omit other reused labels, otherwise name every credited fault with its sequence or report none. Short output, selected explicitly or by terminal default, retains project findings and shows other case headlines when trials occurred and some case lacks coverage. Count passes and finish with 0 only if all passed and requested reports were written.

### O25 Save a detailed report

When output is selected, retain tool runs, probe lines and sequence summaries as those stages complete. After printing, serialize the report including separate fault outcomes and case findings. Reuse gives null for trials and each case's fault list. A cannot-check report carries the failure instead. Verify the output marker, write to an exclusive temporary destination and rename it into place. On error attempt temporary cleanup and collect the error for status 1. Earlier retained output remains.

### O26 Interrupt and clean up

On interrupt, quit, termination or hangup stop progress and child processes, remove tracked copies and exit with 130, 131, 143 or 129 respectively. Normal completion and exceptions also run cleanup for temporary work. Already written reports and check records are separate from copy cleanup.

### O27 Inspect guards

The read command or library loads cases, bindings, translations, faults and approval. With sufficient inputs it compares the three saved digests with current inputs, reporting same, changed, absent or unknown and any read problems. It returns descriptions and steps without running trials. The command refuses arguments or discovery failures.

### O28 Approve cases

Approval accepts one known guard, loads its inputs and checks translation form. Invalid input ends the command. Compare prior approval and present a full review or changes. After review write prepared item digests if needed and announce approval. A failure returns 1 with any completed write still in place. This changes the approval read by O5.

### O29 Prepare drafting materials

A drafting request loads the strict core, rereads and compares the declaration, collects items, declaration and code and computes a summary digest. Input or destination errors stop the request. Writing the bundle supplies no judgments.

### O30 Prepare proving materials

A proving request loads the complete guard, selects the first translation and generates statements for the translations with the items. Input or destination errors stop the request. Writing this bundle supplies no trial results.

## Identification

### I1 Guard and inputs

Discovery takes all guard directories except the binding collection and .DS_Store. An exact requested name selects one or is refused. The guard names one binding. Item and rule IDs must resolve uniquely. Labels must pair one-to-one across item and settings. Translation and patch names come from matching entries sorted by name. There can be many, with at least one translation. Each proof must name a translation. Approval and check records each have one location per guard and can be absent or unreadable.

### I2 Patch and model paths

For each target use its resolved location in the copy. Zero matching changes stops application. With several matches take the nearest to the shifted stated line, earlier first on a tie, never before the previous replacement's end. A model state can have many incoming paths. Keep the first found by breadth-first traversal. An origin without a path stops generation.

### I3 Sequence and observation

Module messages use zero-based plan position, with a later observation replacing an earlier one at that position. Missing positions are skipped. Test IDs are strings of 1–200 characters local to a stream. First placed appearance orders groups within it. Each nonnegative integer position can have zero, one or multiple lines. O14 stops at the first unusable position. Identical serialized calls and effects after field and set ordering share one observation number, including across sources in a copy.

### I4 Candidate and field

A module case uses the same case object, yielding zero or one sequence. Model-step sequences are excluded. Every test sequence with enough handed records and identical events and full named parameters at positions one through the case length qualifies as an opening. One sequence can open several cases. Names of fields and recursively encoded set members are sorted for call comparison. Each stated effect field must be present by its own name and equal by encoded value, sorting set members recursively. O19 and O20 take the first complete success per label per copy.

### I5 Judgment and inheritance

Within each run expect one answer per sequence in one-based order. Add the run's starting offset to its zero-based answer position. Compare translations by that sequence index. For each fault prefix look up every observed record's text in the project index. Any absent record ends the lookup as new. Otherwise test the ordered comma-separated numbers through the violation for set membership. Repeated identical prefixes collapse. Source, name and subsequent observations are outside the key.

### I6 Report and reuse

Lookup by exact label returns zero or one project name and zero or more trial pairs, all retained. The saved fault part is one combined digest for the guard. Matching it selects the entire group. There is no lookup of an individual earlier winner.

## Together

### T1 One verification

O1 and O2 enter O3. O3–O6, O8–O25 run in guard order within one invocation. O9 finishes assessment and O19 before O18 starts any trial. O10–O17, O20 and O21 finish for one fault before the next starts. They share loaded cases, plans and project findings. Each assessment allocates fresh sequence, uncertainty, inheritance and reproduction collections. O22 reads completed results, then O23 precedes O24 and final publication in O25.

### T2 Concurrent model work

O7 and O8 share loaded inputs. Form checks run together, then model, comparison and case runs can overlap in separate working areas. The caller waits for all launched work to settle before propagating rejection or continuing. O15 and O16 await each judgment run in turn.

### T3 Producers and interruption

O13 awaits each event and cleanup. O14 follows it in mixed mode. Test processes can write concurrently. The parent waits for command settlement and attempts process cleanup before reading streams. There is no writer lock in the reader. O26 can interrupt pending work and also reaches child processes and copies held by O12–O16.

### T4 Reads before later comparisons

O5 reads prior results before loading all inputs. O9 and O10 copy again and compare after copying. O23 rereads the standing record before computing closing digests and writing. These are separate reads without a project-wide lock. O23 takes carried parts from the opening read and uses the later read in deciding removal.

### T5 Independent runs

A second O3 can run concurrently on the same project with separate temporary spaces and in-memory findings. O4 and O25 can target the same retained output, and O23 the same check record. Marker checks, exclusive temporary report creation and rename apply to individual output steps. No run-wide exclusion or merge is shown. A later launch reads whichever check record it finds. Pull request CI groups runs by request and requests cancellation of earlier work in that group.

### T6 Other readers and writers

O1 and O27–O30 read shared project inputs without taking verification locks. O28 can change approval between O5 and O22. O22 uses the approval already read. O27 reaches saved trial status through digest comparison. O29 and O30 reach cases through the shared loaders. None adds to an in-progress trial list.

## Relied on

### R1 Binding and tests

Sources are verify.ts 1298–1322, runner.ts 85–208 and docs/guard-quickstart.md 77–78. O13 relies on the module to supply a fresh state and faithfully report each call. O14 relies on probes to identify runs, order events and supply actual effects. Mixed mode uses both. The module's loading hook observes resolved project modules outside the copy except installed dependencies. It does not supervise test commands or arbitrary reads. Type checks and sequence assembly cover reported data. No independent promise of test reach, isolation of external state or truth of observations was found.

### R2 Translation and tool behavior

Sources are harness.ts 128–153 and 387–423, tlc.ts 184–215 and 557–582, and verify.ts 1298–1322. O7, O8 and O15–O16 rely on Java and TLC evaluating the generated expressions and returning ordered printed values and completion messages. The default checker is selected by pinned digest, with download on absence. An explicitly named checker can differ and its pin status is recorded. O22 relies on the selected proof system and solvers where used. No independent guarantee of solver soundness, identical interpretation by both tools or correspondence of translations to the intended rule was found. Single translations, reused models and declared-only observations omit O16. For expanded ordered domains Spex supplies the ordering.

### R3 Runtime and process lifetime

Sources are commands.ts 137–140, processes.ts 137–165 and 193–246 and verify.ts 428–438. O3 requires Node loading hooks. O12–O16 rely on child start and exit notifications, timers and the operating system's termination facilities. Each timed launch gets a separate timer. On Windows termination requests target a live process tree. Elsewhere the code targets a process group and for marked processes also attempts Linux member discovery. No promise was found of exact timer delivery, termination of every detached writer or serialized probe writes.

### R4 Storage and reuse

Sources are copy.ts 303–370, record.ts 156–200, 226–280 and 331–364, checks.ts 202–255, verify.ts 1943–1950 and docs/guard-quickstart.md 129–135, 179–180. O9–O11 depend on fresh temporary directories and readable copied bytes and modes. Installed dependencies are linked. O5, O18 and O23 use digest equality for the selected inputs and trust the saved claims. Full mode bypasses that trust for selection. Versions are recorded without a version equality gate. No guarantee was found covering changes outside the digested inputs, other writers or a consistent snapshot across reads. O25 relies on unique random names, exclusive creation and rename for publishing retained reports. O23 uses direct writes and removals.

## Where read

Paths below are relative to src/guards/ unless prefixed by the project directory marker /.

- H1 — items.ts 160–206, files.ts 685–765, 828–884.
- H2 — files.ts 940–1009, records.ts 208–277, checks.ts 686–722, harness.ts 128–153.
- H3 — copy.ts 303–370, verify.ts 530–678, 1428–1468.
- H4 — records.ts 84–165, 295–337, 376–457.
- H5 — records.ts 528–533, verify.ts 857–920, 1042–1128, 1771–1776.
- H6 — verify.ts 1744–1749, 1814–1823, 1895–1919, record.ts 25, 108–130, 267–280, files.ts 828–837.
- O1 — /.github/workflows/ci.yml 7–17, 50, /scripts/affected-guards.mjs 23–72.
- O2 — /.github/workflows/ci.yml 53–54, /.github/workflows/release.yml 84, /.github/workflows/full-checks.yml 7–13, 148.
- O3 — /src/cli.ts 36, commands.ts 116–278, files.ts 776–780.
- O4 — commands.ts 159–195, 228–235, checks.ts 202–225, verify.ts 1404–1416, 1459–1468.
- O5 — record.ts 108–130, 156–200, verify.ts 1364–1468.
- O6 — items.ts 160–206, 239–267, files.ts 685–765, 828–884, 895–909, 940–1009.
- O7 — verify.ts 1641–1682, harness.ts 128–153, checks.ts 419–443.
- O8 — verify.ts 687–691, 1686–1759, checks.ts 686–722.
- O9 — verify.ts 494–497, 530–568, 1745–1787, copy.ts 318–370.
- O10 — verify.ts 530–568, 1796–1805, copy.ts 303–370.
- O11 — patch.ts 171–207, 224–267, verify.ts 572–577, 676–678, 1805–1808.
- O12 — verify.ts 428–438, 578–594, 640–678, 1761–1768, 1803–1811.
- O13 — runner.ts 85–214, verify.ts 594–636.
- O14 — verify.ts 640–675, 1135–1169, records.ts 208–277, 295–337, 376–457.
- O15 — verify.ts 804–859, records.ts 38–42, 84–119, 474–517, harness.ts 387–423, checks.ts 135–180, 821–825, 844–927, tlc.ts 557–582.
- O16 — verify.ts 868–920, 1178–1190, 1730, checks.ts 844–927.
- O17 — verify.ts 952–1185, records.ts 568–605.
- O18 — verify.ts 1761–1825.
- O19 — verify.ts 1195–1216, 1768–1778, records.ts 568–605.
- O20 — verify.ts 1195–1216, 1810–1822, records.ts 540–605.
- O21 — verify.ts 1582–1629, 1814–1823.
- O22 — verify.ts 415–417, 1447–1448, 1833–1908.
- O23 — verify.ts 1472–1485, 1508–1566, 1970–1977, record.ts 331–364.
- O24 — report.ts 501–517, 534–575, 632–648, commands.ts 245–268.
- O25 — checks.ts 153–168, 240–255, verify.ts 672, 1222–1245, commands.ts 239–268, report-json.ts 193–235.
- O26 — commands.ts 210–220, 269–277, verify.ts 676–678, 1486–1491, copy.ts 318–324.
- O27 — read.ts 27–41, /src/lib/guards.ts 215–289, 303–314.
- O28 — commands.ts 288–358.
- O29 — bundle.ts 304–311, 327–374.
- O30 — bundle.ts 304–326, 363–374.
- I1 — files.ts 755–780, 792–804, 843–884, 952–1009, items.ts 140–149, 239–267, record.ts 156–167, commands.ts 328–337.
- I2 — patch.ts 171–207, 224–245, checks.ts 686–722.
- I3 — verify.ts 613–624, 833–854, records.ts 84–165, 295–321, 376–457.
- I4 — records.ts 540–605, verify.ts 980–1004, 1195–1215.
- I5 — checks.ts 884–925, verify.ts 776–784, 884–919, 1113–1120.
- I6 — verify.ts 1393–1398, 1784–1797, 1895–1908.
- T1 — commands.ts 249–268, verify.ts 1468–1485, 1745–1825, 1895–1908.
- T2 — verify.ts 857–919, 1574–1578, 1645–1658, checks.ts 144–151, 855–861.
- T3 — runner.ts 175–208, verify.ts 606–675, processes.ts 223–245, commands.ts 210–219.
- T4 — verify.ts 1373–1448, 543–565, 1517–1565.
- T5 — /.github/workflows/ci.yml 15–17, copy.ts 318–331, checks.ts 202–255, record.ts 331–364.
- T6 — /scripts/affected-guards.mjs 32–40, /src/lib/guards.ts 215–264, commands.ts 311–358, bundle.ts 314–344, verify.ts 1434–1439, 1876–1878.
- R1 — verify.ts 1298–1322, runner.ts 85–208, /docs/guard-quickstart.md 77–78.
- R2 — harness.ts 128–153, 387–423, tlc.ts 184–215, 557–582, verify.ts 884–920, 1298–1322, 1730.
- R3 — commands.ts 137–140, processes.ts 137–165, 193–246, verify.ts 428–438.
- R4 — copy.ts 303–370, record.ts 156–200, 226–280, 331–364, checks.ts 202–255, verify.ts 1943–1950, /docs/guard-quickstart.md 129–135, 179–180.

I did not search the project's guard data, other accounts, project history or external sources. I could not follow individual bindings, tests, translations, patches or stored results in that data. I did not run verification or inspect external runtime, filesystem, CI service or solver implementations. I followed the inputs and outcomes of proof checking, tool discovery and model comparison without tracing their internal algorithms. I did not trace test fixtures or independent callers outside this snapshot.
