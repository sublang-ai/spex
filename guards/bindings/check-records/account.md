<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Check record

Each project and guard name has one location for a JSON object with numeric format 2. Any subset of three parts can be present, including none. Model holds a SHA-256 digest and three nonempty version strings for Spex, TLC and the prover. Code and faults each hold just a SHA-256 digest. Each digest is 64 lowercase hexadecimal digits. Extra keys, wrong types or an invalid part invalidate the whole reading. The run distinguishes absence from an unreadable entry with a reason. It keeps separate opening and closing readings.

### H2 Model inputs

A guard has a name, a binding name, limits, labeled sequences of events with arguments and expected effects, and spec items with IDs, headings, bodies, sections and citations. The input set comprises the verification item, its rule and the distinct other items either cites directly. Item text includes the heading, drops trailing blank lines and uses LF line breaks. The run keeps parsed values and hashes of the bytes of the guard definition and binding declaration, and named translations and proofs with their text and byte hashes. A model digest covers a map keyed by “item ” plus ID, the two fixed declaration labels, and each translation and proof's path within the guard. Values are the individual SHA-256 digests. Maps are inserted in text order into an object without a prototype and hashed as compact UTF-8 JSON.

### H3 Approval

A separate record per project and guard maps item labels to text digests. The comparison holds whether approval was recorded, whether it matches, changed, added and gone labels, and any reading problem. It covers the items in H2.

### H4 Code and trial inputs

A binding holds copy paths, optional narrower code paths, probes, commands, module and test availability, declared types, values and events. The run keeps binding and probe hashes by project path, and each named fault's parsed patch and byte hash. Code hashes map relative paths to byte hashes. A separate copy identity includes copied content and modes. The faults digest combines the model and code digests directly with binding, probe and patch hashes labeled by “file ” plus project path.

### H5 Decisions for one turn

The run keeps full or ordinary mode, candidate and confirmed reuse, code change, whether to prove despite a code finding, and opening, loaded, copied and closing digests where available. It holds tool versions, form faults, case failures or stop, comparison outcome, model steps, applications and outcome, code findings and completeness, fault trials and reproductions, proof outcome, result, reasons against passing, whether fresh model checks succeeded and the save outcome. These values belong to one turn. Tool discovery is shared across turns in the command.

## Operations

### O1 Start verification

The operator or a calling program gives guard names, optional full mode and optional output destination. Parse options, require runtime support for module hooks, locate the project, list guards, reject unknown names and validate output locations and ownership marks. Bad arguments, discovery or destination errors exit 1 before any record change. An empty selection reports no guards and exits 0. Validate temporary storage, install signal handlers and prepare all requested output areas, replacing previously marked output. Failure here leaves check records alone. Run O2–O23 for each selected name in turn. A guard that cannot be checked gets no further save steps and the loop continues. An unexpected exception during its turn is reported for that guard. Completed changes stand.

### O2 Read the opening record

At the guard's turn inspect its record location. Any error on the first inspection counts as absent. Inspect again for kind. A link or nonregular entry counts as unreadable, and an exception on this second inspection escapes. Otherwise read UTF-8, parse JSON and validate H1. Read or parse failure leaves no parts and a diagnostic. Keep this reading even in full mode.

### O3 Compare before loading

Only an ordinary run with a readable record tries the preliminary load. Read the guard definition, its binding and probes, the item index and matched cases. A load exception leaves no reuse candidates. With a model part, take O4 and compare its digest. With a code part, take O5 and compare. Missing code counts as matching. Mark code changed only for matching model and differing code. A matching model makes reuse provisional regardless of versions. If both match and faults exist in the record, repeat O4 and O5 with the same preliminary items and binding, then read current patch bytes and combine with the preliminary binding and probe hashes. Keep a faults candidate only on equality. An unavailable digest cannot match a recorded digest.

### O4 Measure the model on disk

For a preliminary, closing or status comparison, start with the supplied item hashes. Read the guard definition again, then the declaration of the binding already selected. Inspect the translation directory, list it if present, read its entries in sorted order, then do the same for proofs. Skip the copy exclusions. Hash H2. A filesystem error with system call and code gives no digest. Other exceptions propagate to the caller. This measurement does not parse the newly read text.

### O5 Measure code on disk

For each requested measurement, resolve the project and guard area, walk each declared copy path following links, reject escapes and directory cycles, gather regular paths outside the resolved guard area, then read selected paths in sorted order and hash H4. Omit the separate binding copy and probes. Use the narrower selection if nonempty. Selection tries resolved paths then path names, counting a path on a classification exception. A failed walk or read gives no digest.

### O6 Load for checking

Read the guard afresh with strict directory membership. Read and parse the definition, loading its named binding during parsing. List and read the binding contents, parse the declaration from those bytes, validate paths and read outside probes. Read the spec index, resolve items, hash their texts and pair cases with steps. Start the model map with those hashes and the definition and declaration hashes from the reads just made. List translations, then read each in name order, hashing and decoding the same bytes. Repeat for proofs. Read, hash, parse and validate each patch separately. A missing translation can leave a generated declaration in requested output. Loading errors or a failed search for declared sinks end this guard without saving. Otherwise hash the loaded map and take O5. Cancel provisional model reuse if the loaded digest differs from the opening model. Only confirmed model reuse carries the faults candidate forward. The earlier code-change flag stays as set.

### O7 Compare approval and find tools

Read H3 and compare against loaded items. Missing or invalid approval leaves the guard unapproved and checks continue. Unexpected read errors escape. Set the proof override for full mode or an opening model digest equal to the loaded one. Obtain the command's shared tool discovery result, create temporary work space and prepare requested output. Java, TLC or workspace setup failure ends the turn without saving. An absent prover is a tool result. Each TLC job writes generated material and the selected loaded translation texts in its own working area. The first non-null TLC version read from a returning job is retained.

### O8 Check forms

Without confirmed reuse, start a form check per translation. Normalize line endings for inspection, check characters and the single named module, look for refused constructs and count the parameters of each required operator. For a text without form faults run TLC on that translation and the generated declaration, read parsing and completion results and compare loaded modules with the allowed set. Wait for all jobs. Any form fault, timeout, parser fault, extra module or unexpected failure ends the turn without saving. Otherwise start O9–O11 together.

### O9 Evaluate cases

Run TLC with the loaded translations and cases. Read the expected number of answers, match each to a translation and case or applicability question, and collect failures for steps or effects contrary to their markings and for no application in permitted cases. Timeout gives a stopped check. Evaluation faults, undeclared effects or unexpected answers can end the guard without a save. Otherwise retain the completed failure list, possibly empty.

### O10 Compare translations

For more than one translation run TLC on their joint comparison. Completion gives agreement. A disagreement trace supplies the sequence and differing legality, applicability, effect or forbidden answers. Timeout gives no comparison. Undeclared effects, evaluation errors or unexpected output end the guard without saving. One translation leaves comparison absent.

### O11 Search the model

Run TLC on the first translation with declaration and rule checks. On completion read its state dump, build paths and steps and count steps marked applicable. A rule counterexample gives a broken model and trace. Timeout gives an unchecked model. An undeclared effect, evaluation error or unreadable or unexpected result ends the guard without saving. After all three jobs settle, a stopped or failed case check, disagreement or incomplete comparison, broken or unchecked model or zero applicable steps blocks fresh proofs. With completed cases and agreement or one translation, a broken model goes to O13, and failed cases with a completed applicable model still allow O14. Other shortfalls skip code and trials. A clean outcome goes to O14.

### O12 List steps on reuse

With confirmed reuse bypass O8–O11 and fresh proofs. Supply completed cases with no failures and no comparison, and take applicability, agreement and proof success from the opening record. Run the first translation to list steps with the declaration check alone. Completion supplies steps for O14 even with zero applications. Timeout leaves code unvalidated and faults untried. An unreadable result or translation error ends the turn without saving.

### O13 List steps after a counterexample

After the broken-model branch of O11 run the first translation again to list steps without the rule check. Keep the original broken result. Completion permits O14, timeout skips code and trials, and a translation or unexpected error ends the turn without saving.

### O14 Validate the project's code

With steps available, order case sequences before paths to each model step. Make a copy and hash selected code as copied, before commands. Compare copied binding membership, bytes and outside probes with the load. Missing prerequisites, copy failure or changed inputs give a binding failure without a usable copy. Otherwise retain copy identity, run commands in order, drive the module where present and run configured tests and read probe sequences where present. Failures and time limits can leave only partial observations. Judge returned sequences with the first translation and, without reuse, the others where called for. Match against steps and cases, retaining violations, differences, failed cases, repetitions, coverage, unjudged records and forbidden sequences. A translation error reported as uncheckable ends the turn without saving.

### O15 Reuse fault trials

After O14, if copied code has a digest, combine it with the loaded model, binding, probes and patches. A non-null candidate equal to this digest takes the earlier fault result and skips all trials, including the demand for fresh reproductions. Otherwise proceed to O16. A skipped O14 gives no reuse of trials.

### O16 Try faults

Without a usable project copy after binding failure, mark faults untried. Otherwise for each fault in order make another copy, compare loaded inputs and the original copy identity, then apply its loaded patch. Copy failure leaves it untried. An inapplicable or ineffective patch, binding failure or timeout can leave it uncaught. Run and judge the changed copy as in O14, distinguishing violations already seen on the project and retaining forbidden cases reproduced. An uncheckable judgment stops the turn without saving. Trial findings otherwise feed the pass decision.

### O17 Decide and check proofs

Reuse gives a distinct skipped outcome. Otherwise the O11 shortfall takes precedence. In its absence a code violation, difference or failed case defers proofs unless O7 set the override. Binding failure, timeout or missed faults alone do not defer proofs. For a fresh check with output requested, first save statements generated from the loaded declaration and translations. With no prover return nonacceptance. In translation order find the matching proof, inspect its loaded text, run the parser and inspect loaded modules and exported structure, required statements and theorems. Run the prover on the proof and generated statements. Stop on the first missing proof, rejected text or structure, timeout or negative verdict. Parser launch failure or failure to start Java's parser ends the guard without saving. Acceptance follows successful verdicts for every translation.

### O18 Determine the result and reread the record

Choose the first applicable result in order of code violation, code difference, broken model, failed code case, inconclusive checks or incomplete coverage, then success. Collect reasons against passing from approval, cases, translation count below two, comparison, unsuccessful result, no faults, missed or untried faults and outstanding forbidden cases. Independently mark fresh establishment only without reuse, after completed failure-free cases, agreement or no comparison, completed model with positive application count and accepted proofs. Read the Spex version and assemble the report. Repeat O2's record inspection now, keeping this reading separately for O21. Start an empty proposed record.

### O19 Choose the model part

On reuse put the opening model, versions included, into the proposal. Otherwise only fresh establishment with both TLC and prover version information enters the following branch. Reload the non-strict definition, binding, items and cases, then take O4. Remember this load and measurement, including failure, for O20. A recognized guard or filesystem failure loading gives no current model. If the closing digest exists and equals the loaded one, propose it with this run's three versions. On inequality or unavailable digest in this branch use the opening model if present. Outside these branches leave model absent. An unexpected closing error escapes before the save.

### O20 Choose code and faults

Only with no reasons against passing take O5 again using the binding loaded for checking. Use fresh code only if this digest exists and equals both the loaded and copied code digests. Otherwise carry the opening code if present. Carry the opening faults part on trial reuse. Otherwise only with fresh code and a loaded trial digest obtain the closing load and model measurement from O19, doing them now if still unrequested. Read closing patches and combine with closing binding and probes, model and code. Include faults only on equality with the trial digest. Filesystem failure reading patches gives no digest. Unexpected errors before saving leave the record untouched by this turn.

### O21 Remove an empty proposal's record

With no proposed parts, consult the second reading from O18. If it held no readable part, leave the location alone. Otherwise inspect existence again. On absence or inspection error do nothing. On presence remove the current entry by path. Success leaves it absent at removal. Failure returns the system cause with no retry or restoration.

### O22 Save a nonempty proposal

Serialize code, faults, format and model in that order where present, with ordered model fields, two-space indentation and a final newline. Inspect existence, inspect kind separately and for a regular entry compare current UTF-8 text. Equality leaves it alone. On difference, nonregular entry, absence or comparison error, inspect existence and then link status again. Remove a detected link first. Write the whole text directly at the path. Success means the write returned. No lock or later read establishes that the proposed record still stands against another writer. A removal or write exception returns the cause. No previous bytes are restored, including after link removal or a partial write. The code does not determine how many bytes remain after an I/O failure.

### O23 Report and finish

After O21 or O22 retain the opening read diagnostic and save outcome. Flag rejected proofs if the opening digest matched the load. Release temporary work, count passes, print results and optionally save a separate report. A successful change with that flag gets a previous-model notice. A save failure is reported without changing the pass count. Identical or untouched records get no action line. Report output failure gives exit 1, as does any nonpassing guard. Otherwise exit 0. Run-level exceptions stop later turns and leave earlier writes in place.

### O24 Interrupt verification

On a handled hangup, interrupt, quit or termination signal, stop progress, try to stop children and remove copies, and exit with 129, 130, 131 or 143 respectively. There is no rollback or resumed turn.

### O25 Read guard status for a program

Given a project root, list guards and build one item index for all of them. Return an empty list if none. For each name read items, cases, guard files and approval separately, collecting problems and retaining available details. With no problems and complete inputs, take O2, then O4 if model or faults are present. Keep any unreadable reason and recorded versions. If still readable as a guard, compare model, take O5, compare code, combine with loaded binding, probes and patches for faults and compare approval. Each check part is absent, same or changed, with unknown for an incomplete reading. Return plain entries. Exceptions outside the individual attempts can end the call. No save occurs.

### O26 Print guard status

The read command rejects arguments. Otherwise resolve the project, call O25 and print indented JSON with a newline. A thrown error gives refusal, while entries with reported problems can be printed successfully. No record changes.

### O27 Approve items

Given one known guard, load as in O6 through patch validation, inspect translation text without TLC, then read and compare approval. Prepare the new approval text and compare the current regular entry. Show a whole review on full request or absent or malformed approval, otherwise show changes using earlier wording where available. After review, if a write was prepared, inspect again, remove a link and write the prepared approval. Equal text requires no write. Misuse, loading, form, review or storage failure gives refusal with completed actions retained. H1 is separate and receives no save.

### O28 Bundle for drafters

Given one guard and destination, validate both and load the strict definition, binding and items. Reread the declaration and compare with its loaded hash. On equality extract sections, generate the declaration, collect selected code and item texts and compute the facts digest. Write the bundle and print the summary. Misuse, changed declaration, reading or output failure gives refusal. This operation leaves H1 alone.

### O29 Bundle for provers

With the prover option, validate the name and destination, load the full guard, select the first translation and generate statements for every translation. Write these and item texts and print the summary. Bad arguments, input or output give refusal. Neither bundle mode runs verification or updates the check record.

### O30 Select affected guards

Pull request and manually started CI call the selector, also available as a package command. Extract the comparison base into temporary storage, list current and earlier guards and identify removals. For each current guard load its files, measure code and hash regular contents of the guard directory recursively, including the check and approval records, together with separate binding and probe hashes. Compare with the base when the current reading succeeded. Select unreadable or different inputs. Remove temporary storage, warn about removed names, and invoke O1 in ordinary mode for selected names only. No selection means no verification. Setup or launch errors stop the script, otherwise it forwards the child status.

### O31 Run before push

After conflict screening, build and lint, the local script selects scope. Documentation scope runs script tests instead of verification. Otherwise use the configured prover or obtain one and run O1 in ordinary mode for all guards. A failing command stops the script. Later browser type checking leaves completed saves in place.

### O32 Run full automation

Release and manual workflows call the full checks job. After package and proof system setup and script tests it invokes O1 with full mode for all guards in the job workspace. A failed step stops normal progression. The following installation exercise runs separately on fixture data.

### O33 Exercise an installed CLI

With a configured prover the installation exercise creates a temporary fixture project, approves its guard, runs full verification with output, reads the resulting report and record presence, bundles statements and reads status. It then applies a fault to the fixture code and runs ordinary verification with output. Assertions or command errors can stop the sequence. These record operations concern the fixture.

## Identification

### I1 Project and guard

Commands use the repository top level when available, otherwise the working directory. O25 accepts a supplied root. Discovery sorts directory names, excluding the shared bindings area and desktop metadata. No match for a requested name ends selection. O1 takes repeated names once at first mention or all names in sorted order. Distinct spellings are selected by name even when directories resolve to the same place.

### I2 Records and parts

Each guard name supplies one fixed location for H1 and another for H3. Each lookup sees no entry or one current entry, with kind and readability handled separately. JSON decoding supplies one value per key. The three check parts are looked up independently after whole-record validation. Neither versions nor a revision select among records.

### I3 Items and citations

Index package and meta items by ID. Body links resolve by relative destination and heading fragment, retaining unresolved item-shaped references to item documents. Zero or several matches for a required ID are errors. The guard name selects one verification item. Exactly one cited behavior in its own document, internal or external, supplies the rule. Take the union of both items' other direct citations once in ID order. O25 retains readable portions on errors.

### I4 Binding and cases

One binding name in the definition selects one shared directory and declaration. Missing or invalid names fail loading. Match each case by exact label in item order. Repeated definition labels, extra or missing entries, empty steps and unknown event names fail. Each event selects declared parameters and effect fields. O25 can retain individual label matches after a whole-list mismatch.

### I5 Translations, proofs and faults

Take all matching regular entries ordered by base name within each kind, rejecting unexpected names at strict load. At least one translation is needed. The first judges the model. Each proof must name a translation. O17 takes the first exact name match and rejects absence. Patch names identify individual trials. Forbidden reproductions match by case label and can have several witnesses.

### I6 Digest entries

Each measurement uses one value per label or relative path. Repeated insertion replaces a value. Different paths to one target can contribute separately. Real destinations decide project containment, guard-area exclusion and probe identity during code collection. Binding and patch contributions to trial identity use project-relative labels. Equal digests are compared as strings.

## Together

### T1 Turns of a command

O1 orders O2–O23 for one guard before the next. O24 can end that command. The command shares tool discovery, including its failure, and takes a new opening reading on each turn. A repeated name in one invocation gets no second turn. O30–O33 wait for the commands they start.

### T2 Parallel checks

O8 jobs can overlap on the same loaded declaration. O9, O10 and O11 can overlap on the same loaded texts after O8. Each group waits for all jobs and propagates the first rejection in input order. Each job has separate working storage. O12 replaces the fresh group and O13 follows it. O14–O17 run in order with separate copies for trials. No job in these groups saves H1.

### T3 Reads before saving

O2–O7 and O18–O22 take separate observations without acquiring a project or guard lock. Changes can occur between listing and reading, between individual reads, between closing measurements and the save, and between inspecting, removing and writing an entry. O19 and O20 share their first closing core and model readings, including unavailable results. O22 compares current text to the proposal and does not merge parts with O18's reading.

### T4 Another verification

Two O1 invocations can run the same guard together in either mode. Each uses its own opening parts and loaded inputs. Neither waits for the other's save. O21 acts on presence after its own second reading. O22 skips equal text or proceeds with its own proposal. Neither restarts the checks on seeing another write.

### T5 Other readers and writers

O25–O30 can overlap verification and one another. O26 reaches the same entries through O25. O27 writes approval separately and O7 uses the approval it read. O28 and O29 share loaders. O30 reads record content through directory traversal before invoking verification. Shared items, binding paths and links can reach the same inputs through different guards. External editors and child programs take no verifier lock.

### T6 Automation

O30 and O32 can run in distinct jobs on a manual start. Pull request CI groups runs by workflow and request and requests cancellation of an earlier run. This grouping does not serialize O31, independent O1 invocations or status reads. O33 uses a separate project.

## Relied on

### R1 Runtime and storage

Sources are package.json lines 83–85, src/guards/commands.ts lines 135–140 and src/guards/record.ts lines 133–166 and 331–364. Node 22.15 or later is declared and O1 tests for module hooks. O2, O4–O7 and O18–O30 use synchronous path operations for individual inspections, reads, writes and removals on the host. The same calls are used for ordinary and full mode. Final links are inspected separately from opening a path. No local promise of a multi-read snapshot, exclusive writer, atomic replacement or durability after interruption was found. Directory traversal in O30 uses target status.

### R2 Content identity and provenance

Sources are src/guards/record.ts lines 56–130, src/guards/approval.ts lines 25–35 and src/guards/verify.ts lines 1373–1448 and 1943–1949. O2–O6, O12, O15, O19–O22 and O25 use Node SHA-256, UTF-8 and JSON behavior. Item line endings are normalized and other model inputs use raw bytes. No independent source for uniqueness of digests or provenance of an existing record was found. Ordinary reuse assumes the earlier results represented by a matching digest. Full mode bypasses reuse but still reads earlier parts for saving.

### R3 Java and TLC

Sources are src/guards/tlc.ts lines 30–39, 69–92, 179–216, 347–355 and 573–575 and src/guards/checks.ts lines 135–153. O7 looks in JAVA_HOME then on the command path for Java 11 or later. A named SPEX_TLC_JAR can differ from the pin. Otherwise the cache or download supplies pinned TLC 2.19 by digest. O8–O14 and O16 interpret tool messages, status and dumps. The completion predicate uses zero exit, no timeout, completion statistics and zero remaining states. O9 separately uses exit and printed answers. No independent evaluation of the translations or guarantee for a different jar's output was found.

### R4 Parser, prover and solvers

Sources are src/guards/tlapm.ts lines 40–56, 127–173 and 200–224, src/guards/proofs.ts lines 386–572 and src/guards/verify.ts lines 1298–1323. O7 uses SPEX_TLAPM alone, asking for version and standard module location. No pinned fallback is configured. O17 relies on parser output, XML and the prover's strict run. It reads failure, omitted and missing proof messages and requires exit zero and a positive all-obligations-proved message for each requested module. No local guarantee of solver soundness or identical parser and prover interpretation was found. O12 bypasses fresh proof work, including when discovery finds no prover.

### R5 Project programs and people

Sources are src/guards/verify.ts lines 530–681 and 1298–1323 and src/guards/commands.ts lines 288–353. O14–O16 rely on module observations, probe output from tests or both, depending on the binding. Copy comparisons precede commands. They do not cover later external edits. The report distinguishes observation order and test reach from measured coverage. O27 records selected item texts after presenting review. No guarantee of human review, full event coverage or isolation of outside writers was found.

### R6 Scheduling and interruption

Sources are .github/workflows/ci.yml lines 7–17 and 37–54, .github/workflows/full-checks.yml lines 132–150 and src/guards/commands.ts lines 206–277. O30 and O32 rely on workflow dispatch and job workspaces. Only pull request runs request cancellation within the configured group. O24 relies on delivery of handled signals and runtime cleanup. No promise of cleanup after abrupt process loss or coordination with local runs was found.

## Where read

Paths below are relative to the supplied project. G denotes src/guards/.

- H1 — G/record.ts 25–49, 76–166, G/types.ts 519–531.
- H2 — G/items.ts 94–137, 239–308, G/files.ts 702–747, 828–837, 895–970, G/record.ts 56–74, 183–201.
- H3 — G/approval.ts 25–39, 59–136, G/verify.ts 1433–1442.
- H4 — G/files.ts 432–488, 972–990, G/copy.ts 289–308, G/record.ts 226–280.
- H5 — G/verify.ts 1364–1485, 1631–1706, 1910–1978.
- O1 — src/cli.ts 31–46, G/commands.ts 116–278.
- O2 — G/verify.ts 1364–1376, G/record.ts 90–166.
- O3 — G/verify.ts 1374–1399, G/record.ts 287–322.
- O4 — G/record.ts 171–201, G/copy.ts 70–82.
- O5 — G/record.ts 203–258, G/files.ts 523–555.
- O6 — G/files.ts 382–487, 702–766, 792–916, 940–990, G/verify.ts 1401–1431.
- O7 — G/verify.ts 1433–1468, G/approval.ts 124–136, G/commands.ts 222–224, G/checks.ts 135–153.
- O8 — G/translation.ts 169–216, G/checks.ts 349–378, G/verify.ts 1641–1648.
- O9 — G/checks.ts 419–516, G/verify.ts 1650–1680.
- O10 — G/checks.ts 582–625, G/verify.ts 1652–1682.
- O11 — G/checks.ts 733–784, G/verify.ts 1650–1724.
- O12 — G/verify.ts 1636–1658, 1683–1706, 1725–1730, 1841–1846, 1943–1949, G/checks.ts 733–784.
- O13 — G/verify.ts 1708–1724, G/checks.ts 733–784.
- O14 — G/verify.ts 530–681, 794–890, 1747–1779, G/copy.ts 240–289, 318–366.
- O15 — G/verify.ts 1781–1796, 1904–1908, G/record.ts 267–280.
- O16 — G/verify.ts 550–589, 1789–1825.
- O17 — G/verify.ts 1827–1850, G/proofs.ts 357–368, 386–572, G/tlapm.ts 200–224.
- O18 — G/verify.ts 1252–1261, 1470–1484, 1517–1520, 1852–1978.
- O19 — G/verify.ts 1474–1482, 1521–1550, G/record.ts 183–201.
- O20 — G/verify.ts 1551–1565, G/record.ts 287–321.
- O21 — G/record.ts 331–348, G/verify.ts 1517–1519, 1565.
- O22 — G/record.ts 76–88, 349–364.
- O23 — G/verify.ts 1470–1491, G/commands.ts 236–277, G/report.ts 150–167, 535–555, 593–601, G/report-json.ts 205–232.
- O24 — G/commands.ts 206–220.
- O25 — src/lib/guards.ts 172–289, 303–314, package.json 48–50.
- O26 — G/read.ts 27–41, src/cli.ts 40–46.
- O27 — G/commands.ts 288–358, G/approval.ts 124–155.
- O28 — G/bundle.ts 279–314, 327–374.
- O29 — G/bundle.ts 279–326, 363–374.
- O30 — scripts/affected-guards.mjs 15–72, package.json 75, .github/workflows/ci.yml 7–17, 37–54.
- O31 — scripts/prepush.sh 7–35.
- O32 — .github/workflows/ci.yml 52–54, .github/workflows/release.yml 84, .github/workflows/full-checks.yml 132–150.
- O33 — scripts/cli-smoke.mjs 200–242.
- I1 — src/resolve-base.ts 15–39, G/files.ts 382–390, 776–780, G/commands.ts 141–157.
- I2 — G/record.ts 47–54, 108–166, G/approval.ts 124–155.
- I3 — src/lint.ts 1586–1618, G/items.ts 65, 129–146, 239–308.
- I4 — G/files.ts 432–487, 702–766, src/lib/guards.ts 217–225.
- I5 — G/files.ts 792–805, 952–979, G/proofs.ts 546–572, G/verify.ts 1895–1908.
- I6 — G/record.ts 64–74, 183–280, G/files.ts 523–555.
- T1 — G/commands.ts 155–157, 206–277, scripts/affected-guards.mjs 65–72, scripts/prepush.sh 16–35, scripts/cli-smoke.mjs 200–242, .github/workflows/full-checks.yml 142–150.
- T2 — G/verify.ts 1574–1578, 1641–1658, 1713–1719, 1761–1846, G/checks.ts 143–153.
- T3 — G/verify.ts 1373–1448, 1517–1565, G/record.ts 156–166, 331–364.
- T4 — G/commands.ts 222–266, G/verify.ts 1470–1484, 1517–1565, G/record.ts 331–364.
- T5 — src/lib/guards.ts 183–263, G/approval.ts 141–155, G/bundle.ts 315–343, scripts/affected-guards.mjs 20–69, G/verify.ts 530–589.
- T6 — .github/workflows/ci.yml 7–17, 37–54, scripts/cli-smoke.mjs 200–212.
- R1 — package.json 83–85, G/commands.ts 135–140, G/record.ts 133–166, 331–364.
- R2 — G/record.ts 56–130, G/approval.ts 25–35, G/verify.ts 1373–1448, 1943–1949.
- R3 — G/tlc.ts 30–39, 69–92, 179–216, 347–355, 573–575, G/checks.ts 135–153.
- R4 — G/tlapm.ts 40–56, 127–173, 200–224, G/proofs.ts 386–572, G/verify.ts 1298–1323.
- R5 — G/verify.ts 530–681, 1298–1323, G/commands.ts 288–353.
- R6 — .github/workflows/ci.yml 7–17, 37–54, .github/workflows/full-checks.yml 132–150, G/commands.ts 206–277.

I did not search the project's top-level guards directory, other accounts, project history or outside sources. I did not run commands of the application or follow individual test fixtures, user-supplied programs, external callers, storage internals, CI infrastructure, Java, TLC, parser, prover or solver implementations. I could follow their calls and interpreted results in the project. I found no local description of independent writers or of the exact state after an interrupted storage operation.
