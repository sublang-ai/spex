<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Project and requests
A command uses its starting folder to choose the project root. It keeps the root, home settings and two paths under that root. A folder add resolves its argument from the working directory when it runs (C/environment.ts 305–327, C/add.ts 80–81). The requests at the first path may be absent. Format 2 holds an optional language and registry, and zero or more direct requests by organization/package. Each gives a version requirement, a project folder, or a Git address and revision with optional subfolder. Each can map public paths to aliases. An older space setting is ignored. Format 1 and old selections get separate handling.

### H2 Resolved packages
The second path may be absent. Its format 2 lock records a SHA-256 digest of the request text and one selection per package name, including indirect dependencies. Each selection has sorted distinct parents, ordered public paths and a source. Registry selections record origin, version and archive checksum. Git selections record address, commit and optional path. Both list paths, digests and executable flags. Live folders record path, version and dependencies with an empty inventory.

### H3 What one run remembers
For each input separately a run can retain original bytes, UTF-8 text, parsed contents and a version, the lowercase hexadecimal SHA-256 of raw bytes or a distinct absent value. Empty bytes have a digest. Proposed text can differ from saved text while the expected version still belongs to the original. The run keeps the original for undo and advances its expected version on completed saves. The lock's embedded digest uses request text, independently of the raw versions. Later installation and display reads do not replace the undo values.

### H4 Publication and ownership
Each replacement has a sibling temporary entry with a random identifier, bytes and mode. Each destination has its own neighboring writer lock with host, process number and creation time. Modification time can supply age. A writer keeps a handle and wait deadline. The installed packages share a separate writer lock and have a directory identity, installation record and individual contents.

### H5 Choice and outcome
A run keeps the action, optional package edit and whether its version was inferred, prior selections, registry indexes and release answers, Git and folder metadata, reasons to resolve again, proposed lock, completed lock write flag, installation and placement results, and any failure and restoration errors. These belong to that invocation. Different runs can get different answers.

## Operations

### O1 Select the project
Package commands validate arguments, choose the root by I1, read home settings and derive both paths. Invalid arguments, an unusable root or failed setup stop before edits. O2–O5 read requests then strictly read the lock, allowing absence except where stated. O2–O4 reject malformed names, including a leading at sign, and a version combined with a folder, before those reads. They preserve an existing alias map, validate the new request and pass the original request snapshot to O11. Any preliminary refusal leaves both inputs alone.

### O2 Add by name
With no version or folder, use the configured or default registry, wait for its index and filter compatible releases. Choose the newest eligible release and form a caret requirement. An index error, only incompatible releases or no eligible release ends the add before O11. The last case can gather further explanation.

### O3 Add with a version
Validate the supplied requirement, then fetch the index and filter by that requirement. Refuse a failed lookup or only incompatible matches. Otherwise use the supplied expression, including when neither set has a match, and continue to O11.

### O4 Add from a folder
Resolve the supplied folder from the starting folder, compare its spelled and actual locations to the root, and store a slash-separated relative path. Reject the root, outside or managed locations, missing or unreadable releases, invalid releases and another package's identity. A matching release goes to O11.

### O5 Remove a direct request
Remove and its short form accept one unversioned name. Refuse missing requests before reading the lock. For a name without a direct request, use current locked parents if available, walk ancestors once each and report direct roots or absence without writing. Otherwise pass a deletion to O11, including for the last request. This leaves a request document with an empty mapping when saved.

### O6 Install
Install and its short form take no arguments. Read requests and refuse absence. Read requests again, then strictly read the lock. Both absent now ends silently. A present lock with requests now absent goes to O15 with absent text. With both present compare the request digest and live declarations by I4. Reuse a current lock directly in O15. For a missing or stale lock run O12–O16 without a request edit. Report installation and placement. No edit undo runs.

### O7 Update
Reject arguments. Run O8 and report any conversion immediately. Read requests afresh and refuse absence. Read the lock afresh. Retain bytes, text and version even for a legacy or malformed lock accepted for replacement, using no prior selections then. A read error or explicit incompatible format other than legacy stops the update. Always run O12–O16 without a request edit and report changes. Completed conversion and ordinary saves remain after subsequent failures.

### O8 Plan empty conversion
Update or a host supplying a root examines both entries for symbolic links, stopping the plan at the first link. Read requests, then only if eligible read the lock. Require strict UTF-8 preserving the initial mark, a mapping with an empty packages mapping and format 1 or 2 for each present input. Requests must exist and at least one format must be 1. Change only the ranged format scalar of legacy request text to 2, validate the result and serialize a format 2 empty lock with its digest. Unsuitable contents, unavailable range or invalid resulting requests yield no plan. Read errors propagate. A plan lists changed texts and goes to O9. A host returns the changed names or an empty list.

### O9 Apply empty conversion
Compare the current lock version to O8's, then if request text differs use O20 with its original version. Stop if lock text already matches. Otherwise compare the current request version to the proposed text digest. Failure through this point stops without undo. Now use O20 for the lock against its original version, including absence. Only an exception from this last save starts O10 if request text changed. Success leaves the converted texts.

### O10 Undo conversion
Write the saved raw request bytes by O20 expecting the converted digest. A normal return leaves the original bytes and propagates the lock error. A second failure reports both in order. No lock undo runs.

### O11 Prepare a package edit
From the initial requests, or a new format 2 document with public registry, insert, synchronize or delete the named request. Render and parse the proposed document, retaining the original version or absence. Strictly reread the lock and use this later snapshot for resolution, saving and undo. Invalid input ends without publication. Continue to O12 even for identical proposed text.

### O12 Resolve and compare
Choose the registry, collect source locations and evaluate staleness. Resolve the proposed requests using prior valid selections where available, live folders, Git and registry answers. Retain indexes and selected releases for notices. Conflicts, missing dependencies and skipped candidates can prompt further lookups, including alternatives for an inferred add. On success or exception first reread the request version, then if equal reread the lock version. A mismatch or read error stops here, taking precedence over a pending answer. A resolution failure also ends without either ordinary save. Success yields selections bound to the proposed text and proceeds to O13 then O14.

### O13 Save edited requests
Only for a package edit with changed text, compare requests then lock again as in O12. Use O20 for requests with the retained request version. After return set the expected request version to the digest of the proposed text. Skipping leaves the expectation unchanged. Errors go to O17.

### O14 Save resolved selections
Serialize and validate the result in fixed field order, sorting packages, parents, dependency keys and inventory paths while retaining public path order. Skip equal prior text. Otherwise compare requests then lock again, serialize and save by O25 with the expected lock version. After the awaited return record the returned text's digest and mark the write complete. Errors go to O17. Use the resolved selections even on a skipped save.

### O15 Install selected packages
After gathering old Git versions, use the selected lock, expected lock version and supplied request text. A host omitting text reads it from the root. Parse requests, examine folders and test I4. Staleness returns reasons and stops the command without undo. Validate paths and requirements. A matching installed tree with usable manifests can be prepared and returned directly. Otherwise remember the old directory identity before staging, gather and verify package contents from local storage, seed, registry or Git, record omissions and prepare a replacement. Before swapping, under T4, require the root, compare the lock version, read current request text and test I4 again, then compare directory identity and swap. Staging failures attempt cleanup. Exceptions caught by the command go to O17. A successful swap remains through later input restoration.

### O16 Place and report
Compare the lock version, then confirm the installed set covers non-folder selections except recorded omissions. Under T4 run O32 and place skills and specs from the resulting inventory, also maintaining project exclusion and line-ending settings. Errors in these steps go to O17. Afterward report creation, gather notices and report package changes. Install and edit reports can read requests again for aliases per package. Reporting errors do not start undo.

### O17 Classify a failure
For exceptions caught in O13–O16 recognize busy tree or writer, a linked managed directory, wrong entry, placement read failure, denied access or read-only storage, and certain missing, occupied, circular or non-directory destinations with an identified blocker. For installation errors examine the underlying cause for path and access failures. Other errors, including a version conflict alone, go to ordinary refusal without undo. For recognized failures only an add or removal attempts O18 then O19. Collect each conflict or other failed restoration separately and report the original failure with them. Completed work outside the two inputs is left in place.

### O18 Restore or withdraw requests
Skip if the remembered request version equals the original version. Otherwise use O20 with the original bytes and remembered published version if previously present, or O21 with that version if newly created. Record any error and continue to O19 even on failure.

### O19 Restore or withdraw selections
Independently skip equal remembered and original lock versions. Restore original raw bytes by O20 if previously present, or withdraw a newly created lock by O21. Expect the remembered published lock version. Record any error. Neither restoration retries the other.

### O20 Replace one destination
Take supplied mode or current regular entry permissions or 0644. Exclusively create a temporary sibling, write, set mode, sync and close. Acquire O22 for a versioned save. Read the target version, refuse inequality, verify ownership, then rename over the destination. Release in a final step. Sync the containing folder afterward except on Windows. Opening the temporary file creates no parent. If the parent disappears after preparation, O22 can recreate it while normalizing the target (R2). A missing path on versioned creation or replacement is treated as a conflict. After opening, failures through release attempt temporary cleanup. Before rename the destination has not been replaced by this step. After rename a release or directory error can be reported with the replacement already present and the caller's completion update still pending.

### O21 Withdraw one destination
Acquire O22, read its version, require the expected digest, verify ownership, then unlink the entry and release in a final step. Absence is a conflict. Failure before unlink leaves the entry untouched by this step. Release follows even after refusal. There is no directory sync here.

### O22 Obtain or recover writer ownership
Request synchronous ownership with H4's identity, a one-second budget and randomized retry settings of 5–50 milliseconds with factor 1.2. Use I5 for reclamation and request removal only if unchanged. Retry a stale result within the budget. Timeout or exhausted stale retries report busy. A non-file ownership entry gets path handling and other errors propagate. A failed ownership verification reports busy. Release runs after the protected work, including exceptions.

### O23 Edit requests for a host
Given a path and edit, read raw bytes and version, form a document, then if the neighboring lock exists read and parse it. Apply the edit, render, validate requests and folders and use O20 with the initial version even for unchanged text. Return parsed requests, text and digest. Preparation errors leave both alone. Save errors follow O20. The lock is only read.

### O24 Replace all requests
A host supplies the whole request set. Validate before O23, then synchronize the document to that set while retaining any ignored space setting. Return the saved text or propagate the failure.

### O25 Write a host or command lock
Serialize the supplied selections. A supplied version, including absence, invokes O20. An omitted version uses the same temporary replacement without acquiring ownership, comparing contents or verifying ownership. Return serialized text or propagate serialization or publication failure.

### O26 Set one request
A host supplies a name and request. Validate it before O23, then synchronize an existing entry or insert one. Return O23's result or error.

### O27 Drop one request
A host supplies a name and a null request. Invoke O23 to delete the key, creating a packages mapping if needed. Even a missing key goes through rendering and saving. Return O23's result or error.

### O28 Ensure the built-in request
For a host root and version, return false for a missing root. Read and validate any lock, then read requests. An existing built-in request yields no change. Otherwise add a caret request, setting the public registry for a new document. Validate, save by O20 against the read version and return true. Errors propagate.

### O29 Initialize the global environment
Validate the seed identity and version before preparing O28's edit. Missing root returns false. Test lock existence again. If present, finish only the pending request step. Otherwise parse proposed text. Only a sole compatible registry request and dependency-free seed lead to building a lock from checked inventory, archive digest and public names. Finish the request step, even if it was a no-op, then in that eligible case attempt O20 for the lock expecting absence. Log a lock save error and return whether requests were written. Earlier errors propagate.

### O30 Initialize a paired project
Return false for missing root. Read and validate any lock, then read requests. Validate existing requests and return false. For absence build and validate empty public-registry requests and use O20 expecting absence. Return true on completion, false on busy or conflict. Other errors propagate.

### O31 Inspect or list
List, its alias or a host reads requests then the lock. If only requests exist validate folders. With no lock return the inputs and empty inventory. Otherwise use those reads for O32, retaining stale reasons for display, then report package and placement state. Errors stop inspection. O31–O44 leave both inputs unchanged, including on failure.

### O32 Read current packages
For placement or host discovery read requests then lock as in O31 unless already supplied. Compare a present parsed lock by deep equality with the supplied selections. A missing disk lock permits using supplied selections. Check folders when enabled, capture live contents, evaluate I4, read installation records and match release identity, versions and public paths. Return inventory or reject differing selections, invalid inputs or staleness outside inspection.

### O33 Prepare host modules
A host supplies root, selections, path root and engine. Run O32 before preparing installed modules and live links. A failed current-package check propagates. Log an engine preparation failure and continue with the next module. Log failures in confinement or linking and return the retained modules (E/install.ts 531–545,801–822).

### O34 Discover playbooks
A host runs O32 and maps aliased public names to the first available module candidate or an absent entry. Input failure stops discovery.

### O35 Discover applets
A host runs O32 and returns entries by package and full public path for present applets with an index. Input failure stops discovery.

### O36 Search
Read registry settings from the selected project's requests, use the default on absence and query that registry. Return matches, no matches or a refusal.

### O37 Sign in
Use the explicit registry if given. Otherwise find the nearest eligible requests, read registry settings if found and use the configured or default origin. Invalid settings stop account selection. Continue sign-in at that origin.

### O38 Sign out
Select the origin as in O37 before acting on the sign-in there. Selection errors stop the command.

### O39 Show identity
Select the origin as in O37 and report account status or the failure to read it.

### O40 Export a package
Read requests for registry and path context. To attribute a placed skill, when requests exist read the lock, ignoring a failed read, absence or mismatched request digest. Name an owner only for one matching aliased public entry provider. Continue with release output or refuse invalid inputs.

### O41 Publish a package
Even with a registry override or dry run, read requests. Choose override or configured/default registry, select the named or inferred package and use its direct local path or conventional release folder. Invalid requests or unusable destinations stop publication.

### O42 Read requests alone
A host can read and parse UTF-8 by path, propagating absence or invalid contents. The synchronous variant tests existence first, returning no record if absent and otherwise parsed requests, text and digest.

### O43 Read selections alone
A host tests existence and returns no record if absent, otherwise reads UTF-8 and parses the lock or propagates an error.

### O44 Explain a legacy input
On legacy input errors with a known root, run O8 only to decide the refusal wording. Discard the plan. A failed probe leaves the original refusal in effect.

## Identification

### I1 Root
Walk from the resolved starting folder upward. Skip the user's home, locations in the application home and roots containing that home in their managed area. Of multiple eligible ancestors take the first with regular requests or a link to regular requests. A different standing entry or lookup error there refuses. With none, package commands take the reported Git top level if available, otherwise the starting folder, and reject a disallowed root. Account discovery uses no such fallback.

### I2 Destination and version
Each root and role selects one path, or a host supplies a path directly. A versioned read examines the followed entry, rejects special targets before reading and attempts a byte read even for a directory or missing entry. A missing-path read gives absence, other errors propagate. Reads follow links. Rename and unlink act on the named entry. Equal digests count alike across changes of identity, mode, time or intervening changes back to the same bytes.

### I3 Request and selection
Unique mapping keys give zero or one entry per exact organization/package in each document. Duplicate keys fail parsing. One selection can have many parents, each referring to one selection. Removal walks the distinct ancestor set. A source can have several eligible releases, from which resolution selects one per name or reports conflicts. Public aliases can yield zero, one or many candidate owners in O40.

### I4 Currency
One lock refers to one request text digest. Missing text or a different digest is stale. For each live selection look up the declared folder under the given path root. An unavailable manifest returned as absent is skipped. A thrown read error or a different identity, version, dependency mapping or ordered public path list adds a reason. Any reason makes the lock stale.

### I5 Owner
A target names one ownership entry. Use parsed creation time or modification time, declining reclamation if neither exists. A different host or invalid positive process identifier uses age over ten minutes. For local identifiers accept pre-boot creation, or for this identifier creation before process start. For another local process accept only a probe reporting no such process. Tree ownership uses T4 instead.

## Together

### T1 Writers of one input
O9–O10, O13–O14, O18–O19, O23–O30 with an expectation use O20 or O21 and O22. For cooperating writers sharing the ownership entry, the final read, ownership verification and rename or unlink are separated from the next protected operation only while ownership holds. I5 can allow recovery. Verification checks the ownership entry before the rename or unlink and cannot establish continued ownership through that call. The later writer waits, refuses busy or obtains ownership and compares its own expectation afresh. Requests and selections have different ownership entries. No acquisition spans both saves or both undo steps.

### T2 Work before ownership
O1–O19 can overlap on one project across invocations. Initial reads, conversion planning, registry and archive waits, paired comparisons, failure classification and undo decisions hold neither input lock. O20 reads mode and prepares bytes before acquisition and syncs the directory after release. The other input can change between comparisons or during a protected replacement.

### T3 Another run
A second add, removal, install or update starts with its own root search and snapshots even during an earlier run's undo. O11 adopts the later lock read, O6 the later request read and O7 fresh reads after conversion. A later protected save compares by I2 even if the same command already ran. No command-wide reservation or automatic restart is shown.

### T4 Installation and placement
O15's swap and O16's placement each acquire the same separate tree protection for a synchronous check and update. If the managed area is missing, run the check once before creating it and again inside. Staging, reuse and the interval between swap and placement are outside. A later holder checks current inputs again. Timeout or stale acquisition reports busy. A holder marked active in this process is retained. Otherwise a local matching process number or a missing local process permits recovery. Remaining identified holders use modification age over ten minutes, incomplete ones over thirty seconds. This protection does not exclude T1.

### T5 Unprotected access
O25 without an expectation replaces directly. O31–O44 read without input ownership, including O32 when reached under T4. Editors, Git and other writers using no shared ownership can act between a version read, ownership verification and the destination change. Different names for the same underlying bytes can have separate ownership entries.

### T6 Indirect access
O24, O26 and O27 enter O23, which reads the neighboring lock outside ownership and protects only its final request save. O29 reaches O28's prepared change and separately attempts lock creation. O17 enters O18 and O19 independently. O44 can repeat O8's reads during refusal. None inherits protection from a previous save.

## Relied on

### R1 Runtime and storage
Sources are package.json lines 82–98 and src/lib/files.ts lines 10–16, 311–435. Node 22.15 or later supplies synchronous metadata, byte reads, exclusive creation, mode setting, sync, rename and unlink. O20 relies on same-directory rename publishing one replacement and O21 on unlink removing the named entry. Windows skips directory sync. Other platforms attempt it after replacement. Neither operation combines a byte comparison with the system call. No local filesystem-specific atomicity, crash durability or shared-volume contract was found.

### R2 Writer coordination
Sources are package-lock.json lines 32–52, src/lib/files.ts lines 246–306 and src/lib/environment/install-record.ts lines 18–78. The project requests synchronous exclusion, ownership verification for input changes, unchanged-entry stale removal and release from @openclaw/fs-safe 0.26.13. O22 and T4 use different recovery criteria on all configured platforms. Under node_modules/@openclaw/fs-safe, package.json line 3 gives version 0.26.13. The synchronous implementation normalizes the target, creating a missing parent, compares the ownership snapshot on verification and requests removal of an unchanged sidecar on release or recovery (dist/file-lock-sync.js 40–69,87–132 and dist/file-lock-sync-stale-admission.js 98–156,173–198). These checks alone do not establish exclusion for every competing owner or filesystem. O25 without an expectation and T5 readers and outside writers do not participate.

### R3 Identity and time
Source is src/lib/files.ts lines 10–16, 164–170, 257–290 and 404–423. O20 uses runtime random identifiers and exclusive creation. I2 uses deterministic SHA-256 comparisons for bytes or UTF-8 strings. I5 and T4 rely on host names, process numbers, process probes, wall time, uptimes and modification times. O22 budgets retries with elapsed time. These inputs do not record intervening edits, assign a permanent identity to a process number or establish agreement between machines. No separate clock or identifier contract was found.

### R4 Documents and callers
Sources are package.json lines 18–32 and 92–99, src/lib/environment/yaml.ts lines 4–57, requests.ts lines 331–349 and 412–503, lock.ts lines 62–88 and 167–178, and resolve.ts lines 282–295 and 599–614. The YAML dependency supplies unique-key parsing, positions and rendering for O8, O11 and O23–O27. O8 uses strict decoding, ordinary command reads use runtime UTF-8 conversion. Host callers supply paths, optional expected versions and selections. Resolution checks supplied text against parsed requests and otherwise digests a JSON rendering. It does not establish the provenance of a caller's version. No external host scheduling or editor coordination promise was found.

## Where read

Paths below are relative to the supplied project. C means src/commands, E means src/lib/environment and F means src/lib/files.ts. The rule is in specs/packages/cli.md lines 95–97 and its decision in specs/decisions/111-the-core-coordinates-as-git-does.md lines 10–37.

- H1 — C/environment.ts 62–106,318–339 and E/requests.ts 26–42,234–268
- H2 — E/lock.ts 50–88,124–170
- H3 — F 164–174,311–325, C/environment.ts 133–136,332–339,364–384 and C/settle.ts 390–435,495–505
- H4 — F 246–306,382–435 and E/install-record.ts 18–78
- H5 — C/settle.ts 390–490,515–580
- O1 — src/cli.ts 9–26, C/environment.ts 62–131,318–339,364–384 and C/add.ts 56–74,115–120
- O2 — C/add.ts 90–120
- O3 — C/add.ts 90–106,115–120
- O4 — C/add.ts 40–54,75–90,115–120
- O5 — C/remove.ts 17–43 and C/add.ts 30–35
- O6 — C/install.ts 20–50 and C/settle.ts 390–409,438–439
- O7 — C/update.ts 21–72 and C/environment.ts 372–385
- O8 — E/reformat.ts 16–55,84–88 and C/update.ts 21–36
- O9 — E/reformat.ts 55–72
- O10 — E/reformat.ts 60–70 and C/update.ts 27–35
- O11 — E/requests.ts 412–444,487–503 and C/settle.ts 390–409
- O12 — C/settle.ts 118–121,398–410,438–491 and E/resolve.ts 282–315,599–614
- O13 — C/settle.ts 442–445,495–508
- O14 — C/settle.ts 501–510 and E/lock.ts 50–88,173–178
- O15 — C/settle.ts 513–556 and E/install.ts 194–207,610–671,715–737
- O16 — C/settle.ts 557–580,659–663,721–723,944–948, C/install.ts 35–50 and E/exports.ts 788–808,1295–1305
- O17 — C/settle.ts 347–386,414–437,506–508,552–573 and C/environment.ts 146–151
- O18 — C/settle.ts 420–434 and F 340–342,353–364
- O19 — C/settle.ts 421–434 and F 340–342,353–364
- O20 — F 206–220,340–342,377–435
- O21 — F 353–364
- O22 — F 246–306
- O23 — E/requests.ts 412–444,460–474
- O24 — E/requests.ts 446–454
- O25 — E/lock.ts 62–88,173–178 and F 377–379,404–435
- O26 — E/requests.ts 476–483,494–503
- O27 — E/requests.ts 476–483,494–503
- O28 — E/builtins.ts 319–346
- O29 — E/builtins.ts 258–305,325–346
- O30 — E/builtins.ts 307–309,355–374
- O31 — C/list.ts 59,138 and E/exports.ts 1242–1275
- O32 — E/current.ts 37–95
- O33 — E/install.ts 797–808
- O34 — E/exports.ts 1453–1473
- O35 — E/exports.ts 1482–1490
- O36 — C/search.ts 13–26 and C/environment.ts 250–257
- O37 — C/login.ts 41–47 and C/auth-target.ts 12–23
- O38 — C/logout.ts 18 and C/auth-target.ts 12–23
- O39 — C/whoami.ts 15–40 and C/auth-target.ts 12–23
- O40 — C/export.ts 274–284,552–567,621
- O41 — C/publish.ts 145–166 and C/environment.ts 153–156
- O42 — E/requests.ts 341–350
- O43 — E/lock.ts 167–172
- O44 — C/environment.ts 259–302 and E/reformat.ts 33–55
- I1 — C/environment.ts 62–131 and C/auth-target.ts 12–16
- I2 — F 311–325,353–364,382–385,420–425
- I3 — E/yaml.ts 8–14,48–57, E/lock.ts 130–165, C/remove.ts 27–41 and C/export.ts 274–284
- I4 — E/lock.ts 198–229 and E/current.ts 55–72
- I5 — F 257–270
- T1 — F 278–306,353–364,420–435 and C/settle.ts 420–434,495–508
- T2 — C/settle.ts 390–410,438–508 and F 404–435
- T3 — C/add.ts 71–119, C/install.ts 20–25, C/update.ts 45–50 and C/settle.ts 390–409
- T4 — E/install-record.ts 18–78, E/install.ts 638–671,715–729 and E/exports.ts 1295–1299
- T5 — E/lock.ts 172–178, E/current.ts 37–61 and F 353–364,377–379,420–426
- T6 — E/requests.ts 447–483, E/builtins.ts 282–304, C/settle.ts 414–437 and C/environment.ts 259–271
- R1 — package.json 82–98 and F 10–16,311–435
- R2 — package-lock.json 32–52, F 246–306 and E/install-record.ts 18–78
- R3 — F 10–16,164–170,257–290,404–423 and E/install-record.ts 32–46
- R4 — package.json 18–32,92–99, E/index.ts 25–45,52–64, E/yaml.ts 4–57, E/requests.ts 331–349,412–503, E/lock.ts 62–88,167–178 and E/resolve.ts 282–295,599–614

I could not follow dependency internals, operating system behavior, external hosts, editors, Git or registry services beyond the calls and configuration present here. I did not search project history, guard material, tests as application entry points, external documentation or arbitrary paths supplied to unrelated storage operations. I did not run the commands.
