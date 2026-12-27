<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Guard and items

A project has named guards. Each links a verification item to one behavior item and their other direct citations. An item has an ID, location, section, text from the heading, statement and citations. The verification item gives ordered permitted and forbidden cases with unique labels and words. A second description supplies the steps by label, each with an event, parameters and the effect fields stated. The guard names a binding and a limit of 1 to 2,147,483 whole seconds per invocation.

### H2 Binding and code

A named binding can serve several guards. It describes sets of values, optional orders, event parameter and effect types, paths to copy, the code counted within them, probes, text to search for outside the code, paths set apart, setup commands and an optional test command. A driver module can be present independently of tests. The loaded binding retains a listing and content digests including probes outside its folder. Values include booleans, bounded integers, named strings, sets and optional values with null for missing.

### H3 Translations, proofs and faults

Each guard has translations ordered by name, proofs paired by translation name, and a separate ordered collection of named patches. The loaded descriptions include text or parsed changes and digests. The first translation supplies the model for trying the code. A patch can change several places in several copied sources.

### H4 Approval

One optional format 1 approval per guard holds a map of labels to lowercase 64-digit hexadecimal SHA-256 digests. Item labels begin with “item ”. Legacy labels beginning with “file ” are validated then discarded. Item text loses trailing blank lines and carriage returns at line ends and is joined with line feeds. Comparison holds recorded and approved flags, sorted changed, added and gone labels, and a possible read error.

### H5 Previous checks

One optional format 2 record per guard can contain any subset of model, code and faults. Each part has a SHA-256 digest. Model also has nonempty Spex, TLC and proof system version strings. There is no stored pass flag or list of individual successes. A failed first path inspection gives no parts and no reason. A failure inspecting the type next can escape. A link, non-file, read error or invalid record gives no parts with a reason.

The model combines H4 item digests with raw content digests of the guard description, binding declaration, translations and proofs. Code combines paths and content digests of copied code, excluding the separate binding and probes. Faults combine both digests with path-labelled digests of the loaded binding, probes and patches. Each combination hashes compact UTF-8 JSON of a map built in sorted key order.

### H6 Run and plan

A run holds selected names in order, full or ordinary mode, optional output destination, a shared tool lookup, progress and passing count. Each turn has its own opening record, preliminary comparisons, loaded digests, approval, code-change flag, decision to list steps only, candidate fault digest and decision whether to pursue proofs after a code finding. Tool details include versions, source and pin status, solvers or an absence reason.

### H7 Checks without the code

A translation supplies a start state, legality, predicted effect, following state, applicability and required effect condition. Cases hold failures per translation or a stop. Comparison can be absent, agreement, a distinguishing sequence with answers, or stopped. The model holds reachable states and paths, rows with source, call, effect, destination and applicability, application count and collision estimate, or a breach trace or stop. Proofs can be accepted, rejected with cause, deferred or reused. An inability to check carries causes, optional notes and steps.

### H8 Copy and observations

Each project or patch trial has its own temporary working area, digest of copied contents, state including modes, and command outcomes. The project trial also captures code digest and revision. A sequence is a driver case, driver model step, or test sequence. It holds a name, total record count, ordered usable record numbers and any break in continuity. Test lines give a sequence ID, position and start, observation or end, with a test name at start. A copy shares one collection of distinct calls with observed effects and the named sets of additional values.

### H9 Judgments and credit

Each translation's answer per sequence is absent or holds matched length, application count, outcome and any predicted effect at the first mismatch. The assessment holds counts, missed steps, failed fields, repeat differences, disputes, stops and first findings. The project retains its record index, every settled violation prefix and the first sequence showing each forbidden case. Each listed fault has tried status, a catch with a witness or a reason, any judgment counts and reproduced labels with witnesses. Reuse has a separate flag.

### H10 Verdict and output

A guard report is either the name and inability to check, or a checked result with approval, findings, causes, assumptions, tool and copy details, reuse flags, reasons against passing, forbidden cases with project and fault witnesses, and the check-record action. Model evidence established this turn is a separate flag. The run can also retain generated material and a format 1 report per name outside the project, plus a list of report write failures.

## Operations

### O1 Select a run

A person or program requests verification. Help prints usage. Parse full mode, output destination (last supplied wins) and names. Reject missing output value, unknown options, missing runtime hook support, root or listing errors and unknown names with status 1. Resolve output through links, reject a location inside the project, a non-directory ancestor, any selected destination containing the project or any existing selected destination without the mark. No names selected after discovery gives status 0. Refuse a resolved temporary root inside the project. Otherwise install signal handling and prepare every selected output in order before starting any check. A refusal stops the run and leaves earlier preparations in place.

### O2 Prepare retained output

For each selected name at O1 and again when its working area is prepared, examine the destination. If present, require a directory and a regular marker, neither a link, with exactly the expected first line. Refuse otherwise. Remove a marked tree recursively, create the directory and write the mark and instructions. Absent destinations start at creation. Failures can leave an absent or partially prepared destination. Other names are untouched.

### O3 Choose preliminary reuse

At each turn read H5, even in full mode. Treat any failure of the first path inspection as absence. A failure of the second inspection can escape before the read. Reject links, non-files, malformed JSON, wrong format, unexpected keys, bad digests and invalid version fields as unreadable. In ordinary mode with a readable record try loading the core description, binding, items and cases. A failed preliminary load leaves the full checks selected. Otherwise compare model first, then code. An absent code part counts as unchanged without computing the current code digest for that comparison. Set the change flag only for matching model and differing code. Matching model selects listing only. With both matching and a faults part, take model and code digests again and read patches to compare the combined digest. Keep only a matching candidate. An unavailable digest cannot match a stored digest. The combined comparison needs both current digests even without a stored code part. Versions do not enter these comparisons.

### O4 Load the guard for checking

Read the guard and binding afresh, list and digest binding contents, resolve declared paths and probes, read outside probes, decode steps, read items and match cases. Read translations, proofs and patches in that order. Reject malformed descriptions, unexpected entries, unresolved or out-of-scope paths, bad item or case relationships, missing translations, orphan proofs and invalid patches including changes to probes. Check membership in copied files and code only when the declaration names files. Otherwise the bans on paths under guards and paths containing node_modules or .git still apply, and O13 refuses the copy. With no translation and output requested, prepare output and leave the generated declaration. Load errors give an inability to check.

When search strings are declared, walk copied paths, skipping paths leading outside the project or back to an ancestor. Exclude files under guards by destination and files set apart by either spelling or destination. In sorted order skip code and probes, report the first resolution or read failure or matching byte string elsewhere as an inability to check. Then digest the loaded model and current code. Cancel listing-only reuse if the loaded model digest differs from the opening model. Keep the preliminary change flag. Permit proofs after a code finding in full mode or when the loaded model matches the opening model. Drop the fault candidate unless listing only remains selected.

### O5 Compare approval

After loading, inspect H4 and read it if present. Compare every current label with the retained item labels, then find old labels absent now. Approve only a present record with all three lists empty. Absence puts every current label under added. A link or format error gives recorded, unapproved, empty lists and an error. Other thrown read errors can end the turn as uncheckable. An unapproved comparison travels through the remaining checks.

### O6 Locate tools and open the work area

On first demand find Java, locate or obtain TLC, then look for the proof system. Share that pending or completed lookup, including failure, across turns. Java or TLC setup failure ends the turn as uncheckable. An unavailable proof system is retained as a reason for O22. Create temporary space and repeat O2 if requested. Generated inputs and run details can remain in requested output when later work stops. Clean temporary space on return or exception.

### O7 Check translation form

Unless reusing the model, start a check per translation. Inspect its text, then where clean run TLC on the generated interface and inspect parsing, completion and loaded modules. Collect form errors, including timeouts, in translation order. Any make the guard uncheckable. Otherwise start O8, O9 where applicable and O10 together.

### O8 Evaluate cases

One TLC run walks each case from each translation's own start. Check event and existence of a compatible declared effect, then legality. For ordinary steps require a declared prediction agreeing with all stated fields and allowed where applicable, then advance. At a forbidden last step require applicability and no allowed declared effect matching the stated fields, without consulting the prediction there. Keep the first failure per walk and a failure per translation without an application in a successful permitted case. A timeout leaves cases stopped. Evaluation errors, undeclared predictions or unusable replies can end the guard without a result.

### O9 Compare translations

With two or more fresh translations start each at its own state. For each event compare legality, skip unanimous illegality, check declared predictions, then compare prediction, applicability and prohibition across effects. Advance together on agreement. Completion gives agreement. A split retains the path and answers, preferring a disputed predicted effect and then declared order among disputed effects. Timeout gives no comparison. Undeclared predictions or evaluation errors give inability to check. One translation leaves comparison absent.

### O10 Check the model

Explore legal steps of the first translation from its start. A forbidden prediction retains a broken model and trace. A timeout leaves it unchecked. An undeclared effect, evaluation failure or unusable state output ends checking. On completion decode steps, build shortest paths, count applications and retain collision information. Reject a row with unreachable source. Zero applications adds a cause.

### O11 List steps without a fresh rule check

On model reuse omit O7–O9 and O10, use empty case failures and absent comparison and list the first translation's steps with the rule invariant disabled. Also do this after a freshly broken model when O12 allows continuation. Read the same step data as O10. A timeout prevents validation and trials, an unreadable listing ends checking. The original broken finding stands whether the second listing succeeds or times out. Reuse takes applicability and proof evidence from H5.

### O12 Decide whether to run code

Wait for the started checks. Combine inability causes in model, comparison, case order, keeping the first per reported source. These end the turn before saving checks. Otherwise collect stops, case failures, comparison problems and lack of application. Choose the first obstacle in listing, cases, comparison, broken model, unchecked model, zero applications order. Continue despite failed cases or a broken model when cases completed, comparison is absent or agrees, and the model broke or completed with positive application and failed cases. A broken model then needs O11. Without a usable listing leave code absent and mark every fault untried. Otherwise schedule every case in item order followed by every model row with its shortest prefix, shorter first and then TLC order.

### O13 Make the project copy

Refuse a binding with neither driver nor tests or no copy paths. Copy declared paths and binding afresh, taking the code digest from copied inputs. Follow in-project links, omit dependency and repository metadata trees and desktop metadata, link installed dependencies, record contents and modes. Compare the union of loaded and copied binding paths and outside probes against loaded digests. A copy failure or changed input leaves no usable copy and a binding cause. Otherwise capture revision and pre-command state, then run O14–O18. Remove temporary copies on completion or error. Retain pre-command digests even on a setup failure after copying.

### O14 Run setup commands

On the project copy or after O20 applies a change, run commands in declaration order in that copy with its temporary area and no inherited probe destination. Use the current runtime for a command naming Node. A start failure, signal, nonzero exit or timeout stops the copy before observations. Success leaves command changes for the driver and tests.

### O15 Drive cases and model steps

When a module exists, start one child with the ordered calls. Watch resolved project modules outside the copy except installed dependencies. Load the driver, start a fresh state per sequence, cause calls in order and validate effects, then attempt optional cleanup even after a call failure. Report completed sequences by position, then completion before process exit. Retain observed positions and any reported driver error or outside load. Without any of those problems or a completion line, report a timeout if the process reached its limit and an early end otherwise. On the project copy a timeout during exit adds a cause even after completion or a reported problem. On a fault copy only a timeout that prevented completion can explain an uncaught fault. Without a module go directly to O16.

### O16 Run tests and collect probes

Run the test command if declared and either no module ran or it completed every sequence, even if stopped at the limit during exit. Supply the copy's separate records destination. Keep start failure, time, status, timeout and remaining-process information. If started, read output even after an unsuccessful ending. Read regular line streams in name order, skip empty lines, record stray entries, reject cut-off or malformed lines, validate typed values and retain additional values only from accepted records. Group placed lines and keep the contiguous readable prefix after a single valid start at zero. Missing or duplicate positions, bad entries, extra starts, material after an end or absent end leave a broken sequence. A directory read error handled as an operating-system failure resets the probe collection and retains the cause. Optionally retain raw lines. No tests leaves only driver observations.

### O17 Judge observations

Build sequences from completed driver cases, completed row trials and then test sequences. Compare repeated driver call prefixes with their first effects and keep the first inconsistency. Combine declared and additional values. Include the usable prefixes of broken test sequences. Without splitting a sequence, group the sequences into runs up to 100,000 handed records or 20,000 distinct records, allowing a single larger sequence. Judge each from the start under the first translation. Test declaration, legality, prohibition, then difference from prediction. Advance only on a match and stop at the first other answer. Count applications at legal judged records. Timeout or exhausted memory preserves completed batches and leaves this and later batches unjudged. Evaluation errors, undeclared observations or unusable answers end the guard as uncheckable.

Only when additional values were recorded and model evidence is fresh, repeat the first translation's judged sequence prefix under each remaining translation. A missing answer or different matched length or outcome makes the sequence uncertain. Different application counts attribute counts to the first translation. Different predictions alone attribute the displayed prediction to it. Keep stops and disagreements separately.

### O18 Assess the project

Compare driver case fields through all permitted steps and up to the penultimate forbidden step. Without a driver require test openings for permitted cases and compare every such opening. Count a permitted case as stated only with no compared failure. Record all differing fields at the first failed step per comparison. Collect forbidden test openings for O21 without recording project test failures for them.

Count tested rows, matched records, applications, unreached final steps and unjudged steps and records. A missing answer leaves the whole sequence unjudged. After a mismatch count the remaining records unjudged. Track model rows reached by matched prefixes and records beyond them. Retain all settled forbidden prefixes and the first violation. Retain the first settled illegal event or differing effect, suppressing an effect difference at a recorded case failure step. Keep test failures, processes left, bad or absent observations, incomplete sequences, unseen permitted cases, judgment stops and disputes as causes. With no first-judge halt, zero applications adds a cause when at least one record was judged. Keep the repeat problem and driver causes as well. Save project witnesses from O21 before deciding fault credit.

### O19 Decide fault reuse

After the project attempt, combine loaded model, binding, probes and patches with the copied code digest if available. An exact match to the retained candidate takes fault evidence from H5, with no trial entries. Otherwise a binding failure without a copy digest marks all faults untried. With a copy digest proceed in name order even after a failed project command. A skipped validation at O12 never reaches this reuse decision.

### O20 Try one kept fault

Make a fresh copy as in O13, comparing its pre-patch contents and modes with the project copy and checking loaded binding and probes again. Failure here leaves this fault untried. Read each target as an existing UTF-8 source inside the copy, locate changes and stage replacements. A missing target, outside destination, invalid text, unmatched change or unchanged patch counts as tried without a catch. Write changed targets in order, temporarily granting owner write access where needed and restoring it. A thrown write error can interrupt the trial and ends the guard through error handling. Discard the copy afterward.

Run O14–O17 on the changed copy. Setup failure or timeout gives no catch. Assess as in O18, also comparing forbidden test prefixes before their final step on a probes-only fault trial. Exclude settled violations already present on the project. The first remaining settled violation catches the fault even with other incomplete work. Otherwise prefer an inherited violation, unsettled judgment, driver problem, test start failure or timeout, binding problem, halted first judge, then counts with any test status and remaining processes as the explanation. Retain O21 witnesses separately. Continue to the next fault unless the guard became uncheckable.

### O21 Attribute forbidden cases

For each forbidden label, skip fault credit if the project already has a witness. Search its own driver case first, then matching test openings. Take the first non-inherited, settled forbidden answer matching exactly the number of steps before the last, with enough usable records and all stated fields matching through the last step. Keep its sequence name for that copy. A model-row trial can supply a catch without being searched here. Aggregate all credited faults per label in trial order. Reused faults supply no new witnesses.

### O22 Check proofs

Reuse gives a separate skipped status. Otherwise defer at the first obstacle from O12, or, unless O4 permits proceeding, at a project violation, difference or failed case in that order. When proceeding, generate statements for all translations for retained output. Require a proof system, then take each translation in order, find its proof, inspect text, parse and inspect the proof and dependencies, then invoke strict proof checking on it and the generated conclusions in fresh space. Require the rule for each and agreement with the first for each later translation. Stop at the first missing, malformed, timed-out or unaccepted proof and add a cause. All accepted gives fresh proof evidence. A tool failure thrown out of the check ends the turn as uncheckable.

### O23 Select a result

Take the first applicable result in this order.

1. A settled project violation gives “Violated on the code”.
2. A retained project difference gives “Code differs from the model”.
3. A broken model gives “Rule broken on the model”.
4. Any failed project case field gives “Case failed”.
5. Any accumulated cause, absent assessment, unreached or unjudged step, or unjudged record gives “Inconclusive”. With a driver also require tested rows equal all rows and permitted cases as stated equal all permitted cases. Probes alone use the causes and counts without requiring full row coverage.
6. Otherwise return “Rule proved, code validated”.

Keep lower-priority causes with the result. Fault trial causes stay with their faults.

### O24 Decide passage

Append reasons in order for missing approval, failed or stopped cases without code, fewer than two loaded translations, disagreement or stopped comparison, a result other than “Rule proved, code validated”, and zero loaded faults. Then append every tried but uncaught fault, then every untried fault. Unless fault evidence was reused, append each forbidden label with neither project witness nor credited fault. Reused model evidence contributes no fresh case or comparison failure. Both counts come from the loaded guard. Only a checked report with an empty reason list counts as passing. Separately flag fresh model evidence when cases completed cleanly, comparison was absent or agreed, model completed with positive application and proofs were accepted.

### O25 Assemble the next check record

For a checked report reread the standing record. Use the opening parts for carryover. Keep a reused model directly. For fresh established evidence with TLC and proof versions, reload the core and take a closing model digest. If equal to the loaded digest record that digest and current versions, otherwise retain the opening model if any. Other fresh outcomes omit the model.

Only with empty reasons take a closing code digest against the loaded binding. Write a new code part when non-null and equal to both loaded and copied digests, otherwise retain any opening code. Carry reused faults directly. For newly tried faults require new code evidence and a loaded fault digest, then use the closing core and model, loading once if needed, and reread patches. Include faults only on a combined match. Other old fault evidence is omitted. No approval reread occurs.

### O26 Replace a check record

With no assembled part, leave the path alone unless the earlier standing read found a part and a later existence check succeeds. Then attempt removal without rereading what may now be a replacement. With parts, compare current regular contents to the serialized record and skip identical text. Remove a detected link before writing directly. Save written, removed, unchanged or write failure with cause in the report. A handled persistence failure leaves the reason list intact. An escaping exception can instead end the turn without a checked report. Removal and writing are separate actions.

### O27 Count and publish

Convert an exception escaping one check to an inability report for that name. Count passes, print each block, then if requested serialize H10 including the pass flag. Inability gives a null result and a `cannot` array. Reuse gives null for the omitted model checks or fault details and fault credits, retaining project witnesses. Recheck the destination mark, exclusively create a uniquely named temporary output and rename it into place. On failure attempt temporary cleanup and collect the error. Continue through names, print the count, then print output errors. Return 0 only for all passing with no output error, otherwise 1. A run-level failure stops with 1. Completed check-record changes remain.

### O28 Interrupt verification

On interrupt, quit, termination or hangup stop progress, stop tracked children, remove tracked copies and exit with 130, 131, 143 or 129 respectively. Normal finalization also ends progress, unregisters handlers and removes copies. Earlier published records and retained work remain. No continuation from an interrupted turn is scheduled here.

### O29 Approve inputs

Accept one known guard and optional full review. Refuse argument, discovery, strict load or translation text errors before writing. Compare old approval as in O5. Separately prepare sorted current text and decide whether an identical regular record already stands. Print full review for full mode, absent or malformed approval, otherwise changes using any earlier wording found by old item digest. Full review lists other cited items by label alone. A review of changes takes one line when nothing changed. After review, when writing was selected, inspect again for a link, remove it if present, write prepared text directly and announce approval. No further input or TLC run occurs. Return 0 for success or unchanged text, even if the final announcement fails. Other errors give 1 and leave changes already made. H5 is untouched.

### O30 Read guard status through the library

List names at the supplied root and read the item index once. For each name collect resolvable items, cases, available steps, binding, translations, proofs and faults, recording problems. Read approval even with problems. For a complete entry read H5, compare parts to current digests and compare H4. Return approval as absent, approved or changed and each check part as absent, same or changed, with versions and unreadability where available. Problems leave states unknown with partial details. No names gives an empty list. No checks or writes occur.

### O31 Print guard status

The read command rejects arguments, otherwise resolves the project, calls O30 and prints its entries as JSON with status 0 even for entries with problems. A thrown error gives status 1.

### O32 Export drafting material

For a named guard and acceptable external destination load the strict core, reread and compare the binding declaration, extract its value and event sections, generate the declaration and read code. Export items, sections, generated declaration and code with a facts digest reported from item digests, generated declaration, section comments and code. Refuse invalid inputs, changed declaration or failed export. H4–H5 remain unchanged.

### O33 Export proof statements

With the proof option use the full guard load, select the first translation and export items and generated statements for all translations. Missing translations or other load and export errors give refusal. Neither export judges the guard.

### O34 Run before a push

After conflict checks, build and lint, the documentation branch runs script tests. The other branch resolves a proof system if unset and starts O1 for all guards in ordinary mode. A failing command stops the script. Successful branches continue to browser type checking.

### O35 Select affected guards

The change workflow invokes a comparison with an exported merge base. Read each current guard's folder contents, loaded binding and probes and code digest and compare with the base. Select changed or unreadable current guards, warn about removed names, remove temporary comparison space and invoke O1 with selected names only, propagating status or failure. An empty selection prints a message without invoking verification.

### O36 Run full checks

Manual workflow dispatch and release preparation call the shared full workflow. Its verification step starts O1 in full mode for all discovered guards. The command status goes to the workflow.

### O37 Replay an exported project

The replay utility prepares a separate exported tree with requested substitutions. After overlays it distinguishes a regular check record from absent, linked and other entries and prunes non-regular entries still present there. It invokes the chosen verifier for one name with retained output and optional full mode. Launch failure refuses replay. Otherwise it keeps printed output, reads the structured report and retained observations, can rerun failed commands for diagnostics, and records the verifier status and findings in a separate summary. Verification changes in this tree belong to the replay.

## Identification

### I1 Project and guard

The CLI tries the repository root and falls back to the current directory. O30 uses the supplied root. Discovery takes every sorted subdirectory of the guard area except the shared bindings area and desktop metadata. There may be none. Explicit names match exactly, with repetitions taken once at first occurrence. Each name determines one approval, one check record and one destination per output root, independently of which binding it names.

### I2 Items and cases

Index all items by ID. Zero or several matches give an error. The guard's ID must select one verification item and its citations must select one behavior item in the same source. Collect the union of both items' direct citations excluding themselves, once each in ID order. Missing or ambiguous references stop strict loading. Trim each English or Chinese item case label and match it exactly against the untrimmed nonblank YAML label. Reject duplicate, missing and extra labels and absence of either kind. Take steps in item order. O30 can retain partial matches.

### I3 Binding, translations and changes

The guard names one binding relative to the project's shared area. Resolve copy, code, exclusion and probe paths against the project, including real destinations. Empty code selection counts all eligible copied non-probes. Digest classification also uses path spelling and includes paths on classification errors. Take every accepted translation and patch by sorted base name. A proof matches one translation by base name or is refused. Missing proof is decided at O22. Patch changes search from the shifted stated line outward, earlier position first on ties, never before the previous replacement ends. No match stops application.

### I4 Saved evidence

Look up one path per guard and record kind. Missing approval differs from a present empty map. Compare by exact item label then digest. Match each optional check part by kind and digest, without searching older records or other guards. O25 takes old parts from the opening read and uses the standing read for removal. O29 can look for earlier wording by item ID and old digest for display alone.

### I5 States and observations

Start with the first dumped state. Group outgoing rows by source state and take the first breadth-first path to each destination. Coverage indexes by state and call, last row for a repeated key, stopping at a missing row or different effect. A driver response uses its scheduled position, last observed message for that position. Test sequence IDs group within one stream only, in first appearance order. Group all entries by numeric position and use the first readable start at zero for the displayed test name. A repeated position breaks continuity.

### I6 Findings and witnesses

Intern calls and observed effects by canonical text with sorted field names and recursively ordered set members. Reuse one number per identical record per copy. A repeated driver input uses the serialized call prefix. For inherited violations translate each fault record through the project index from start through the forbidden observation and match the entire ordered number prefix. Any missing record or prefix means no match. Source, test name and suffix are outside this lookup. Case openings take all test sequences with a long enough usable prefix and equal calls, then compare stated fields. Zero or several sequences can qualify. O21 takes one per label per copy and O24 counts all credited copies.

## Together

### T1 One verification invocation

O1–O28 share one run. O1 prepares all destinations in sequence. O3–O27 finish one selected name before starting the next, even for shared bindings. O6 shares tool discovery. O13–O21 finish the project assessment before trying faults one at a time. Within each copy O14 precedes O15, then O16, then O17. Batches and additional translations are awaited in order. O22 follows trials. O23–O26 precede O27. O28 can stop work before later steps start.

### T2 Concurrent tool runs

O7 starts independent translation reads together. O8–O10 then share the loaded inputs and run concurrently in separate work areas. Each group waits for all started tasks and surfaces the first rejection in input order. O11 runs separately. O15 awaits one call at a time. O16 can receive interleaved output from test processes, which it reads after child settlement.

### T3 Reads before replacement

O3, O4, O5, O13, O19, O20 and O25 read at different times without a project lock. Later comparisons use the particular loaded, copied or closing values described above. O26 has separate existence, type, equality, removal and write steps. O29 separates loading, comparison, preparation, review, link inspection and writing. Neither writer waits for the other or reserves the record across those steps.

### T4 A second run

Independent O1 runs, including O34–O37, can overlap on the same project or tool cache. Each makes its own plan. O25 can read a standing record different from its opening one. O26 can skip equal contents, remove a standing record or replace it without merging another run's new parts. Two O29 runs each use their own prepared text. Temporary copies are separate, installed dependencies are shared. Replay uses its exported project.

### T5 Retained output

O2 and O27 can overlap another run using the same destination. The mark is checked before removal and again before publication. Exclusive creation protects one temporary name. Rename publishes one report. These actions acquire no reservation over the destination tree or earlier generated material. O28 leaves completed output in place.

### T6 Other readers and indirect access

O30–O33 and O35 take no lock against O25–O29 or edits to shared items, bindings or code. O31 reaches the same records through O30. O34–O37 reach them through O1. O37 reads published evidence after its child returns. O14–O16 run supplied programs with their own access to shared resources. The driver resolution hook observes module loads in that child only.

## Relied on

### R1 Meaning and approval

Source: src/guards/verify.ts 1298–1323 and src/guards/commands.ts 288–355. O4–O10 and O22–O24 use the authors' declaration, translations and cases as descriptions of intended and actual behavior. O29 prepares the record before review and writes it if needed after successful review. Neither review mode promises to print every recorded text. Only a comparison that finds approval establishes equality of the item labels and digests. No source here establishes the caller's identity, interpretation or review of executable material.

### R2 Stored evidence and hashing

Source: src/guards/approval.ts 20–40, src/guards/record.ts 57–133, 183–325 and src/guards/verify.ts 1364–1448, 1943–1949. O3–O5, O19 and O25–O30 use Node's SHA-256 and serialization as stable content identifiers. No independent implementation guarantee was found locally. Ordinary verification treats matching evidence as true across producer versions. Full verification bypasses reuse but reads old parts for closing decisions. The digests cover H4–H5 inputs, excluding tool behavior, permissions, installed dependencies and unselected code. No producer authentication is performed here.

### R3 Storage and naming

Source: src/guards/checks.ts 115–123, 202–255, src/guards/approval.ts 124–155, src/guards/record.ts 331–364 and src/guards/copy.ts 303–371. O2, O6, O13, O20 and O25–O29 depend on host path resolution, temporary directory creation, type inspection, direct writes and removal. O27 uses a runtime UUID, exclusive creation and same-directory rename for whole-report publication. O26 and O29 use direct writes. Windows uses junctions for dependencies, other hosts use directory links. No local guarantee was found for crash durability, unchanged path identity between calls, absence of other writers or a consistent multi-read snapshot.

### R4 Java and TLC

Source: src/guards/tlc.ts 30–94, 127–216, 253–337, 557–586 and src/guards/checks.ts 349–378, 733–782, 844–927. O6 uses Java 11 or newer from JAVA_HOME when present there or the command search path. A supplied SPEX_TLC_JAR can be unpinned. Otherwise the home copy or download uses the TLC 2.19 digest, with a process-specific partial download and rename. O7–O11 and O17 use tool status, messages, values and state dumps. Model and comparison completion require success, completion statistics and zero states left. Record runs read completion and answer counts separately. Case evaluation uses printed answers. No independent guarantee of exhaustive exploration, collision absence or semantic correctness was found. Reuse still needs step listing and observation judgments.

### R5 Proof system

Source: src/guards/tlapm.ts 127–174, 200–225, src/guards/proofs.ts 386–573 and src/guards/verify.ts 1298–1323. O6 discovers only the program named by SPEX_TLAPM. O22 relies on parser output, matching interpretations of printable text, the prover and its solvers. Strict invocation needs zero status, no recognized failure, omission or incomplete message and a positive all-obligations-proved summary for each requested module. A missing system leaves a fresh attempt unaccepted. Deferred or reused proofs bypass invocation. No solver soundness guarantee was found locally.

### R6 Drivers, probes and tests

Source: src/guards/runner.ts 85–154, 175–212, src/guards/records.ts 208–254, 376–488 and src/guards/verify.ts 1298–1323. O13–O21 rely on supplied programs to start fresh, report events and effects truthfully in order and exercise relevant behavior. The driver tries each scheduled path. Probes supply only what tests record. Both use the same copy when combined. Additional values use the declared ordering where present, otherwise declared values followed by sorted additions. Continuity, typing, repeated calls and patch trials give observations about those runs. They do not establish completeness of reporting, isolation of dependencies or coverage of other executions.

### R7 Runtime and stopping

Source: src/guards/commands.ts 133–146, 204–222 and src/guards/processes.ts 81–165, 193–249. O1 requires Node module hook support. O6–O17, O20, O22 and O28 depend on runtime timers, child exit reporting and host process controls. POSIX uses separate groups. Linux also looks for marked processes where available. Windows uses tree termination for a live child and reports no leftovers through the group query. The timer requests termination and settlement follows child events. No exact scheduling deadline or universal descendant cleanup promise was found. Driver hooks do not observe setup and test command loads.

### R8 Callers

Source: scripts/prepush.sh 6–35, scripts/affected-guards.mjs 18–72, .github/workflows/ci.yml 32–54, .github/workflows/full-checks.yml 148, .github/workflows/release.yml 84 and skills/guard-history/scripts/replay.mjs 2818–2825, 2904–2913, 2967–2986. O34–O37 rely on the selected project, exported revision, installed tools and workflow environment. The affected comparison uses guard, binding, probe and code content. It does not compare the whole item index. Full workflow verification bypasses selection. Replay reads the chosen verifier's output. These callers do not establish that other invocations use the same inputs.

## Where read

Source locations below are relative to the project root. Unprefixed TypeScript names are under src/guards/. Numbers are source lines.

- H1 — items.ts 65–140, 160–214, 239–308, files.ts 685–776, 828–842
- H2 — files.ts 235–377, 432–498, records.ts 208–254
- H3 — files.ts 792–808, 895–915, 940–1010
- H4 — items.ts 94–106, approval.ts 20–138
- H5 — record.ts 25–133, 156–170, 183–325
- H6 — commands.ts 116–275, verify.ts 1326–1349, 1364–1468
- H7 — harness.ts 128–213, 228–361, checks.ts 686–782, verify.ts 234–243, 1631–1731
- H8 — copy.ts 289–371, records.ts 68–163, 376–465, verify.ts 530–679
- H9 — records.ts 502–535, verify.ts 142–185, 243–327, 1042–1129, 1195–1216
- H10 — verify.ts 331–416, 1910–1978, report-json.ts 205–247, commands.ts 228–272
- O1 — src/cli.ts 33–45, 96–123, src/resolve-base.ts 15–39, commands.ts 35–205
- O2 — commands.ts 217–232, checks.ts 115–123, 202–227, verify.ts 1407–1415, 1459–1468
- O3 — verify.ts 1364–1399, record.ts 90–169, 183–325
- O4 — files.ts 432–498, 575–647, 702–770, 828–915, 940–1010, items.ts 160–214, 239–308, verify.ts 1403–1448
- O5 — approval.ts 56–138, verify.ts 1434–1442
- O6 — commands.ts 217–224, tlc.ts 72–94, 127–216, tlapm.ts 145–166, verify.ts 1451–1492
- O7 — translation.ts 183–213, checks.ts 349–378, verify.ts 1574–1581, 1641–1658
- O8 — harness.ts 128–213, checks.ts 419–520, verify.ts 1676–1681
- O9 — harness.ts 228–298, checks.ts 582–666, verify.ts 1652–1683
- O10 — harness.ts 315–361, checks.ts 686–782, verify.ts 1683–1689
- O11 — checks.ts 733–782, verify.ts 1641–1658, 1683–1724
- O12 — verify.ts 1574–1581, 1650–1761
- O13 — verify.ts 494–501, 530–572, 675–679, copy.ts 240–371, files.ts 499–518
- O14 — verify.ts 428–442, 573–589, 1981–1986
- O15 — runner.ts 85–154, 164–212, verify.ts 593–643, 1784–1790
- O16 — verify.ts 645–682, records.ts 208–346, 376–465
- O17 — verify.ts 810–920, records.ts 38–42, 474–535, harness.ts 385–418, checks.ts 844–927
- O18 — verify.ts 952–1190, 1761–1779, records.ts 568–647
- O19 — verify.ts 1740–1751, 1781–1796, record.ts 267–282
- O20 — verify.ts 530–589, 776–785, 990–1004, 1113–1128, 1582–1629, 1796–1825, patch.ts 171–210, 224–268
- O21 — verify.ts 1195–1216, 1772–1776, 1895–1908, records.ts 568–608
- O22 — verify.ts 1827–1850, proofs.ts 61–122, 386–573, tlapm.ts 172–174, 200–225
- O23 — verify.ts 1852–1868
- O24 — verify.ts 415–417, 1870–1978
- O25 — verify.ts 1472–1485, 1508–1565, record.ts 305–325
- O26 — record.ts 331–364, verify.ts 1472–1491
- O27 — commands.ts 232–278, report.ts 588–605, 629–661, report-json.ts 205–247, checks.ts 240–255
- O28 — commands.ts 204–218, 269–278, processes.ts 137–168, copy.ts 95–147
- O29 — commands.ts 288–355, approval.ts 124–155, translation.ts 183–213
- O30 — src/lib/guards.ts 183–285, 303–316
- O31 — read.ts 27–41, src/cli.ts 40–45, 103–110
- O32 — bundle.ts 176–206, 231–270, 279–372
- O33 — bundle.ts 231–270, 279–329, 362–372
- O34 — scripts/prepush.sh 6–35
- O35 — scripts/affected-guards.mjs 18–72, .github/workflows/ci.yml 32–50
- O36 — .github/workflows/ci.yml 52–54, .github/workflows/release.yml 84, .github/workflows/full-checks.yml 148
- O37 — skills/guard-history/scripts/replay.mjs 2665–2702, 2813–2828, 2904–2918, 2962–3055
- I1 — src/resolve-base.ts 15–39, files.ts 382–396, 776–779, commands.ts 143–190
- I2 — items.ts 65–140, 160–214, 239–308, files.ts 702–770, src/lib/guards.ts 195–229
- I3 — files.ts 432–498, 523–557, 792–808, 940–1010, patch.ts 171–210
- I4 — approval.ts 56–159, record.ts 48–52, 108–170, verify.ts 1373–1399, 1517–1565, commands.ts 330–355
- I5 — checks.ts 686–724, records.ts 376–465, 621–647, verify.ts 611–624, 687–691
- I6 — records.ts 74–121, 540–608, verify.ts 776–785, 810–828, 1195–1216, 1895–1908
- T1 — commands.ts 204–278, verify.ts 530–679, 1364–1492, 1752–1910
- T2 — verify.ts 857–920, 1574–1581, 1644–1658, runner.ts 175–212, records.ts 414–465
- T3 — verify.ts 1364–1448, 1517–1565, 1761–1805, approval.ts 124–155, commands.ts 330–355, record.ts 331–364
- T4 — copy.ts 318–371, tlc.ts 134–161, verify.ts 1517–1565, record.ts 331–364, approval.ts 141–155
- T5 — commands.ts 204–248, checks.ts 115–123, 202–255
- T6 — src/lib/guards.ts 183–285, 303–316, read.ts 27–41, bundle.ts 304–372, runner.ts 85–111, verify.ts 578–675, scripts/affected-guards.mjs 18–72, scripts/prepush.sh 17–33, .github/workflows/full-checks.yml 148, skills/guard-history/scripts/replay.mjs 2967–2986
- R1 — verify.ts 1298–1323, commands.ts 288–355
- R2 — approval.ts 20–40, record.ts 57–133, 183–325, verify.ts 1364–1448, 1943–1949
- R3 — checks.ts 115–123, 202–255, approval.ts 124–155, record.ts 331–364, copy.ts 303–371
- R4 — tlc.ts 30–94, 127–216, 253–337, 557–586, checks.ts 349–378, 733–782, 844–927
- R5 — tlapm.ts 127–174, 200–225, proofs.ts 386–573, verify.ts 1298–1323
- R6 — runner.ts 85–154, 175–212, records.ts 208–254, 376–488, verify.ts 1298–1323
- R7 — commands.ts 133–146, 204–222, processes.ts 81–165, 193–249
- R8 — scripts/prepush.sh 6–35, scripts/affected-guards.mjs 18–72, .github/workflows/ci.yml 32–54, .github/workflows/full-checks.yml 148, .github/workflows/release.yml 84, skills/guard-history/scripts/replay.mjs 2818–2825, 2904–2913, 2967–2986

I did not inspect project guard contents, other accounts, project history, external documentation or installed dependencies. I could not follow individual bindings, tests, translations, proofs, patches or actual saved evidence, the internal behavior of external tools and operating systems, or independent writers. I did not run verification, replay or workflows, trace test fixtures as separate callers, or follow every diagnostic, parser and historical export branch.
