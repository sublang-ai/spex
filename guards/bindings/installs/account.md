<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Project and selection
A root has a working folder or none, a base for live packages or none, requests and a resolved selection. Requests include a registry, language preference and direct packages with requirements or sources and optional aliases. The format 2 selection has a digest of the requests and one entry per full organization/package name, direct or indirect. It gives parents, public entries, source and inventory. Registry sources carry origin, version and checksum, Git sources repository, commit and optional subfolder, live sources relative folder, version and dependencies. Inventory entries give relative path, SHA-256 and executable flag. Live inventories in the selection are empty. Absence and the digest of current bytes serve as versions for writes.

### H2 Available releases
The installed tree has a format 3 record by full name of source, sorted inventory and public entries for non-live packages. Matching that record, having the listed files and having a usable release are separate observations. A release has a folder, manifest including organization, package, version, public entries, dependencies and optional original language, and known paths. A public spec contributes the short package name, chosen text source, version, original or translation tag and optional fallback information. Missing releases have sets of possible destinations, including empty sets.

### H3 Project copies
Each short name gives one Markdown destination in the project's package collection, shared across organizations. A location can be absent, a regular file with a byte digest, or another kind of entry. Other regular files anywhere in the spec tree are grouped by exact basename. The optional first line reads “<!-- Placed by Spex from <org>/<pkg> <version>; an edit makes this file yours. -->”. Parsing ignores a leading byte order mark and trailing carriage return, requires the literal wording and validates both name and semantic version. Each name part has at most 64 characters, counting lowercase letters, digits and single internal hyphen separators.

### H4 Placement record
One optional format 1 JSON document per root maps full names to destination relative to root, version string, SHA-256 string and a map of waiting link counts. Different names can record the same destination. Parsing requires the exact destination for each name and nonnegative integer counts. Neither string is validated for its contents. Invalid JSON, format, shape or any invalid entry gives no usable entries. The original text is separately retained for comparison.

### H5 Plan and result
One run keeps cached digests and markers by path, departing paths, reservations and claims by path, blockers and standing link targets by full name, queued replacements with expected digest or absence, and a replacement record. Results carry full name, destination, placed, edited, blocked, pending or no spec tree status, optional language choice, waiting version or blocker, and waiting counts. Blockers carry a path and optionally a provider or outside flag. The export separately tracks missing releases, chosen languages, paths actually written and a changed flag shared with other exports.

### H6 Writer state
An environment writer and individual versioned writers use separate neighboring locks with host, process number and creation time. Replacement work uses uniquely named temporary files or trees. The installer also remembers the prior installed directory's inode or absence.

## Operations

### O1 Install
An operator runs install or i without arguments. Missing requests cause refusal. Read requests again and read the selection. With neither, return. Reuse a current selection or run O5 for a missing or stale one. Run O6 even for a reused selection. A stale result stops here. Recheck the selection's byte version, then installed membership for each non-live package except those explicitly left out. A mismatch stops before O7. Otherwise run O7, collect withdrawal notices, then O16. Failures leave completed changes in place subject to O5's edit recovery.

### O2 Add or change a direct request
Add accepts a full name and optional requirement or folder, refusing invalid combinations. Read prior requests and selection. Validate a live folder inside the project outside managed storage and its package identity, or read the registry index and check compatibility, using a caret requirement on the newest compatible stable release that is neither suppressed nor yanked for a bare name. Preserve aliases. Invalid input or unavailable selection stops before saving. Pass the candidate through O5, O6 and O1's rechecks and export. Print changes with matching results, plus newly written placements at unchanged versions and applicable fallback notices. Unchanged blocked entries do not enter that supplement.

### O3 Remove a direct request
Remove or rm takes one unversioned name. Read requests and selection. Reject absent requests or a name without a direct request, tracing parents to direct requests for a current dependency. Delete the request in the candidate and follow O2's resolution and installation sequence. A dependency can remain selected. Print matching placement results for selection changes and any continued requirement. This command omits O2's unchanged-version supplement.

### O4 Update all
Update rejects a package argument. Run O23 first and print conversions. Require requests, read the selection for update and always run O5, then O6 and O1's rechecks and export. Print version and commit changes, placement details for version changes, then unchanged-version placed writes or fallback notices, missing sources and warnings. Earlier conversion survives later refusal.

### O5 Resolve and publish inputs
Given prior input versions and optional edit, build candidate requests and resolve direct and transitive packages from registry, Git and live releases. Carry each chosen release's public entries into the selection. Reject unsolved requirements, invalid aliases and colliding exported skill names. Project spec entries skip that collision test. Global spec skills participate. Resolution failure publishes no candidate. Before saving changed requests, compare both input versions. Save requests under the previous version and remember the new digest. Before saving a different serialized selection, compare both versions again. Save under its previous version and remember its digest. Equal text skips that save.
For a recognized write problem during publication, installation or export with a request edit, attempt to restore changed requests, then selection, each under the published version, deleting newly created inputs. Report failed restores separately. Other errors propagate without that recovery. Restoration excludes the installed tree, copies and placement record.

### O6 Install or repair releases
A host can invoke installation independently. Read missing paths, requests and live declarations. Return stale without installing for missing or changed requests or changed or invalid live declarations. A missing live declaration alone is skipped. Check inventory portability, optional engine and confinement settings, managed directory and old inode. Compare installed record and listed files, validate local manifests and requirements. A reusable tree gets engine preparation and returns unchanged. Otherwise gather verified content from storage, seed, registry or Git. An unavailable built-in can be left out. Retry reuse for that reduced selection.
Stage each non-live package from stored bytes, validate, check requirements, prepare engines, write the install record and call the optional pre-replacement callback. Under T1 recheck root, selection version, request and live freshness, then inode. Move the old tree aside, then move the staged tree in. Across devices use a neighboring backup and copy staging nearby before renaming. On replacement failure attempt to move the old tree back. On failure attempt staging cleanup and propagate the error. On success discard the backup, retaining the new tree even on cleanup failure. This call alone ends without placing specs.

### O7 Export the environment
A host or O1–O4 supplies root, selection, working folder and optional live base. Under T1 read requests and on-disk selection. Parse a present on-disk selection and refuse a difference from the supplied selection. Only call parseLockValue on the supplied selection if its format differs from 2. Refuse invalid disk inputs or a stale selection. Capture available live folders inside their base and validate releases. Read installation membership, manifests and inventory as in I2. Refuse a matching recorded installation lacking a usable release. Choose project mode only for the same real working location. A failed directory test counts as no spec tree.
Visit full names in sorted order. Note missing releases and reserve possible paths for public specs only. For available public entries generate skills and playbooks and select each public spec by I3. Global or different working locations get generated skills with copied spec bytes. A project without a spec tree gets a no-tree result per available spec. Neither mode runs O8–O15. Replace changed generated skills, mirror exports, then for project modes append missing LF checkout rules unless the attributes location leads outside. In a project with a spec tree run O8–O15 even with zero sources. A generation error attempts staging cleanup. Later errors stop with earlier exports and appends retained. Success returns H5.

### O8 Read placement inputs
Read and retain the placement text, interpreting it by H4. A missing record gives none. A wrong entry or other read failure stops. Sort available sources by organization then short name. Read every chosen release text. If any sources exist, walk the spec tree in sorted depth-first order unless its root leads outside. Descend into directories, skipping links encountered as children. Index regular files. For each destination and matching basename, then every prior destination and unavailable package's possible path, read and cache the digest, then separately read and cache the first-line marker. Final links and directories are non-files. Missing entries and link loops count as absent in the digest read, a non-directory ancestor as non-file. The walk skips those absence errors. Other read errors and any failed release read stop before copy or record changes.

### O9 Reserve unavailable packages' paths
For missing names without an available source, in whole-name order, retain an earlier entry at a possible destination if I4 finds no owner or that same owner. Set the reservation even without a regular file. Later assignments replace earlier ones. For remaining missing names reserve an unheld possible path owned by that name without creating a record. No placement result is generated by this step.

### O10 Assign competing providers
Sort available sources with I4 owners first, breaking ties by organization then short name. For each destination take an earlier claim, otherwise a reservation, as provider if present. Mark the incoming name blocked by that provider at the destination. Otherwise give it the claim. File blockers are evaluated later without rerunning this choice.

### O11 Retire previous copies
Visit prior names in whole-name order. Skip retained entries and the current claimant at its path. Drop entries without a standing regular file or with another I4 owner. Otherwise compare cached digest to recorded digest. If equal, read the current digest again. If still equal, force-remove the path and treat it as absent in both caches. Otherwise leave it and report edited with no waits only when that name has no available source. None of these retired entries is carried forward. A read or removal error stops after prior removals, before the new record.

### O12 Decide file blockers
For each claim take its cached digest, marker and matching prior entry. Read the parent following links and check the path prefixes for escape. An outside prefix blocks first, except when only the final parent is flagged and its followed status is absent. In that case continue the blocker checks before any attempt to create directories. Next block on a non-directory parent, non-file destination or existing file with neither matching record nor matching marker. Otherwise take I5's first other blocker. A parent read error can stop after O11. A blocked claimant keeps its old entry only if its own copy stands. Every blocked available source gets a blocked result with empty waits and no queued write.

### O13 Derive and classify copies
Build link targets from unblocked sources, blocked claimants owning their file, and reservations with standing files. For each unblocked source in organization and package order, strip a leading byte order mark and parse Markdown links. Rewrite package addresses with a target to relative destinations and anchors, using only the anchor for self. Leave other schemes alone. For absent targets remove enclosed citations with adjacent spacing or keep the label of an ordinary link. Count each valid unresolved address by full name. Malformed package addresses undergo the same removal without a count. Prepend H3's marker and a blank line, convert CRLF to LF and hash the resulting text.
An existing digest different from both derived and matching recorded digests produces edited, no writes, empty waits and only the prior entry if present. Use the matching marker's version first, else the record's, to report a different selected version waiting. Equal derived bytes need no write. Absence or different bytes matching the old digest queue a write. Both placed cases record the new digest, version, path and counts and report choice and sorted waits. Sort all results by whole name. A failure here leaves O11's completed removals.

### O14 Write one copy
For each queued write create parent directories recursively. Prepare a neighboring exclusive temporary copy with mode 0644, write, set mode, sync and close. Take T2, reread the destination version, refuse a difference, verify the lock, then rename. Release the lock and sync the parent except on Windows. Append the path to written results and mark changed. A failure stops remaining writes and O15. Temporary cleanup is attempted on write or replacement failure. A failure after rename leaves the replacement in place.

### O15 Publish the complete placement record
After all writes, if no entries remain, force-remove the record if text was read. Otherwise sort package and waiting keys and compare compact JSON to the earlier text. Leave equal text alone or replace through O21. Mark changed on removal or replacement. There is no final reread. Failure leaves previous copy operations in place and yields no completed placement report. Removal of a copy in O11 does not itself set the changed flag.

### O16 Print installation results
After export, reread package states and versions. Visit selected full names in sorted order. Print live source or missing-folder information, or installed status. For a built-in left to the app print that fact and continue. For each other name print every matching placement and skill line. A provider block names the claimant and path and uses its parents for the explanation. Other blocks identify the outside prefix, parent or obstructing path. Placed results distinguish written paths, choice, fallback and counts with explanations from the selection and other results. Edited results can name a waiting version and an earlier organization. No-tree results name scaffolding. Unselected retired names are outside this loop. Print the accumulated lines and warnings together. Reporting does not change copies.

### O17 Preview placements
A host supplies a root, selection and optional live base. Read current packages as in O7, allowing staleness and missing recorded releases. For selected public specs, note unavailable paths, skipping further output for unavailable live or built-in packages. Without a spec tree return no-tree results for the rest. With one, mark missing non-live, non-built-in releases pending if their parent leads outside or destination is absent. Run O8–O13 treating a digest-matched removal as successful without a second read or disk change. Turn planned creations into pending results and omit language choice for planned replacements. Return sorted results or propagate read errors. No saves occur.

### O18 Inspect an environment
A host reads both inputs. Without a selection return empty package and placement information. Otherwise compute current packages, staleness, missing paths and installation states. For current inputs check requirements against available manifests and mark affected packages uninstalled. Use O17's preview on the already gathered inventory when a working folder is supplied or defaulted, skip it for an explicit global inspection, then collect managed skills. Errors stop inspection without writes.

### O19 List
List or ls runs O18. Input errors or stale legacy folders cause refusal. With no inputs print an empty result. Otherwise read registry details and availability, print requests, then, if selected, package rows and matching preview details. For pending copies also inspect the parent for a blocker. Print missing, dependency or freshness information. No placement changes occur.

### O20 Read the placement record alone
A library caller or O28–O29 reads the root's record when its followed destination is a regular file. Missing, unreadable, wrong-kind or invalid data returns no record. Success returns H4 without comparing copies.

### O21 Save a placement record directly
A caller supplies the entire record and root. Serialize as in O15, prepare and sync a temporary neighbor using existing ordinary permissions or 0644, then rename and sync the directory except on Windows. No prior record validation, merge, version comparison or individual lock is requested. Even an empty supplied record is written. Errors before rename leave the destination unchanged by this save. A directory sync failure follows replacement.

### O22 Save a selection directly
Given a destination and selection, serialize and replace as in O21 when no expected version is given. With a digest or expected absence use O14's versioned replacement, preserving ordinary permissions by default. Return the text or propagate failure. This does not install or place anything.

### O23 Convert empty inputs
A host or O4 checks for links and reads empty requests and optional empty selection. Skip linked, ineligible or already current pairs. Prepare format 2 requests and an empty selection bound to them. Recheck the selection version, save changed requests under version, then for a changed selection verify the request digest and save the selection under version. A failed request recheck stops there. A failed selection save attempts versioned restoration of changed requests and reports both failures if needed.

### O24 Edit requests
A host supplies an edit. Read requests with version, parse any existing selection, apply the edit, validate resulting requests and folders, save under the read version and return requests, text and digest. Validation or conflict stops the save. No placement is started.

### O25 Replace requests
Validate a supplied request set, then use O24 to synchronize the whole document while retaining an existing ignored space value. Return the saved text.

### O26 Set one request
Validate a non-null request and use O24 to change that full name. Null deletes it. Return O24's result.

### O27 Initialize a project
A host preparing a project skips an absent root, validates any selection, then validates and keeps existing requests. Otherwise create empty public-registry requests under expected absence. A competing write or busy result returns false. Other errors propagate.

### O28 Find an original for package export
With no explicit spec, use O20 and index recorded paths. Walk actual directories in sorted order for regular files of the requested basename. Skip recorded paths before reading and marked copies after reading. No candidate gives no spec. Compare candidate text and release rewrites to select an original. Ambiguous different originals require an explicit choice. O30 handles the release.

### O29 Export an explicit original
Read the same index, resolve the supplied location and require a file with the requested basename. Read it even when recorded. Warn for ownership by marker first, then record. Pass the candidate to O30. Invalid input stops before export.

### O30 Build a release from a project copy
Index developed packages with matching manifests and original specs. Strip the leading byte order mark and successive recognized markers and separators. Resolve citation ownership by I6 and cache readable item sets per target. Rewrite for release and collect warnings. Export stages output, installs a first release as a whole or rechecks an existing destination and swaps individual pieces, attempting to restore a displaced piece on failure and cleaning staging. Earlier swaps remain. The project record and original are not rewritten by the conversion. The resulting folder can supply a later live release.

### O31 Lint the map
When checking unlisted entries, skip a package document whose first line parses as a marker. Otherwise warn on an unlisted package or decision. This reads no placement record and makes no placement changes.

### O32 Create a scaffold
Resolve location and language, reject a legacy layout, remember whether the licensing seed exists and create the spec folders. For each bundled destination skip existing entries or create parents and copy. This includes package seeds for Git and licensing. If licensing was initially absent, reread it, substitute year and available license and holder values and write directly. Reconcile agent instructions. Errors stop with earlier changes retained.

### O33 Refresh a scaffold
After update preparation and framework replacement, visit seed paths. Read each with its version. Create missing seeds exclusively, retain unrecognized content, skip equivalent templates, or replace recognized older content under version at the resolved target. On creation or version conflict keep a newly customized seed, otherwise retry up to twice. Later failures leave earlier updates. Neither scaffold operation consults H4.

### O34 Add the built-in request
A host supplies a version. Skip an absent root, parse an existing selection and requests, keep an existing built-in request or add a caret request under the read version, supplying default registry for new requests. A failed parse or conflicting save stops the operation.

### O35 Prepare the built-in environment
Validate the supplied package version and prepare O34. With an existing selection, additional requests, unmet version or dependencies, only apply the request step. Otherwise apply it and attempt to create a selection for the one built-in under expected absence. A failed selection write is logged and the request outcome returned.

### O36 Remove managed exports
A host visits distinct project agent folders, skips outside locations and folders without a manifest, removes listed entries still managed or absent, removes the manifest and clears the export exclusion block. Return sorted removed names. A failure can leave earlier removals. This path does not consult the placement record or look up project copies. It leaves copies alone where the paths are distinct, but an internal agent-folder link can lead removal to their directory.

## Identification

### I1 Selection
A root gives one requests location and one selection location, each possibly absent. A full name has zero or one entry in each parsed mapping. All selected names participate, including dependencies. Only the public spec entry gives a destination, from the short name regardless of alias. Many organizations may match.

### I2 Release
For a live path use the captured validated folder at that relative path with matching dependencies. For other sources require an exact serialized install entry for the full name and regular listed files below actual directories, then parse its manifest. In either case require matching full name, known version if specified, and public entries. Zero or one release per selected name remains. Export reads the chosen text again separately.

### I3 Language
Take the first known path matching the entire translated destination case-insensitively, retaining tag spelling. With no match or preference take the original. For a preference differing from the original tag report fallback with sorted available tags.

### I4 Standing owner
No regular file means no owner. For a regular destination take the valid marker's full name if among available providers there or missing names selecting that path. Otherwise take the first matching previous entry among eligible missing names sorted as whole names, then available providers sorted by organization and short name. There may be many matches or none. Neither version nor digest equality breaks this tie.

### I5 Other files and reports
Among zero or more exact basename matches take the first in O8 walk order outside the destination, excluding departing paths and markers naming this claimant. Results match by full name, taking all for printed lines and the first for a waiting target's explanation. Written status uses exact relative path.

### I6 Release export
For duplicate recorded paths the last enumerated package wins the normalized path index. Outside relative targets have no owner. Inside, take the recorded name first, else all developed claims by basename. Zero gives none, one gives its name and several give competing claims. For item lookup use the recorded project location or the developed original. Unreadable text gives unknown item membership.

## Together

### T1 Environment writers
O1–O4 reach O6 and O7. The replacement portion of O6 and synchronous O7 including O8–O15 and nested O21 use the same installed-directory lock per root. Each entrant validates current inputs after acquisition. Acquisition timeout or stale-lock error becomes busy. Other roots take independent locks.

### T2 Individual replacements
O5, O14, versioned O22, O23–O27 and existing-seed replacements in O33, O34 and O35 use a lock per destination for the version comparison, ownership check and rename. O5's versioned deletions similarly check before unlinking. A later entrant compares against the then-current bytes or absence, refusing mismatch or lost ownership. Temporary preparation precedes acquisition. Different paths have independent locks.

### T3 Reads before protection
O5 resolves before individual saves. O6 reads, tests reuse, fetches and stages before T1. Reuse returns without taking T1. The first creator of managed storage checks before creation and again inside T1. O1's membership check is between acquisitions. O8 reads before T2. O16 runs after T1. Input edits can occur throughout O7.

### T4 Another run
A second O6 that staged against a replaced inode refuses the swap even with the same selection. A later O7 reads the then-current tree and placement text and plans anew. It does not resume an earlier queue. O6 releases T1 before O7 acquires it. Competing runs can enter between those steps.

### T5 Unlocked access
O11's second digest read and removal are separate under T1 alone. O15's comparison and removal or replacement likewise take no individual lock. Direct O21 and unversioned O22 take neither protection. O17–O20, O28–O31 and external edits can overlap reads, removals and replacements. O32 uses existence checks and direct writes. O33's missing-seed creation uses exclusive copying. O36 uses its own export manifests without T1.

### T6 Indirect changes
O9–O13 share one run's cached observations. A provider added or retired by O2–O5 changes link targets for other copies in O13 even at unchanged versions. O17 uses separate observations and simulated removals. O18–O19 carry those results forward without reserving them. O25–O26 work through O24 and O35 through O34's preparation, with no enclosing multi-input lock. O30's release changes can overlap later live reads.

## Relied on

### R1 Lock service and time
Sources are package.json lines 83–99, package-lock.json lines 32–46, install-record.ts lines 17–77 and files.ts lines 246–306. The project requests synchronous exclusion and removal only of unchanged abandoned locks from @openclaw/fs-safe 0.26.13. In this checkout node_modules/@openclaw/fs-safe/package.json line 3 identifies that version. Its dist/file-lock-sync.js lines 330–355 and dist/file-lock-sync-stale-admission.js lines 98–155 show synchronous acquisition and checks for taking over a stale lock. Both T1 and T2 request a one-second wait. T1 excludes an active same-process holder from reclamation, accepts an otherwise matching local process number or a missing local process, and otherwise uses modification age over ten minutes for identified holders or thirty seconds for incomplete ones. T2 uses creation time or modification time, ten minutes for unknown or foreign holders, and local boot, process start or missing-process evidence for local holders. It retries stale acquisition within its deadline and verifies ownership before replacement. These decisions use runtime host identity, process probes, uptime and clocks. T1 supplies no per-rename verification. T5's bypasses do not participate.

### R2 Storage and runtime
Sources are package.json lines 83–99, files.ts lines 164, 311–325 and 404–435, install.ts lines 734–775 and exports.ts lines 443–455, 719–748 and 817–830. Node 22.15 or newer supplies byte hashing, UTF-8 conversion, directory and link observations, exclusive creation, random identifiers, rename, removal and sync. O6 and O14–O15 use neighboring renames for whole replacements, O6 also handles cross-device moves. Windows skips directory sync and checks both path interpretations for escape. Elsewhere one interpretation is used and replacement syncs the parent. No local filesystem contract was found for crash persistence, atomicity across multiple paths, or stability between separate reads and mutations. O11 and O32 use direct operations.

### R3 Package sources and callers
Sources are current.ts lines 37–94, install.ts lines 610–730, resolve.ts lines 584–641 and exports.ts lines 1295–1379. Registry, Git, seed and stored releases supply the selected inventory to O5–O6. Live folders supply current content instead. O7 uses recorded membership and manifest comparisons for installed releases and validated captures for live ones. It reads chosen text later without rehashing it against the selection. A library host can supply a selection before one exists on disk. No caller agreement covering outside editors, aliases of paths or stability of live folders across these steps was found.

### R4 Markdown interpretation
Sources are markdown.ts lines 6–20, citations.ts lines 195–221 and 245–274 and package.json lines 88–99. O13 and O30 rely on remark-parse with remark-gfm for link nodes, URLs and offsets in text stripped of a leading byte order mark. The same parser serves original and translated text. O13 also examines root headings to identify the current item. Only links supply rewrite sites. Marker and basename decisions use separate string tests. No separate parser documentation was found in the snapshot.

## Where read

All paths below are relative to the project root. E denotes src/lib/environment, C denotes src/commands and F denotes src/lib/files.ts. The rule and directly cited item are in specs/packages/environments.md lines 334–336 and 318–328.

- H1 — E/lock.ts 16–27, 198–232, E/resolve.ts 584–641, E/current.ts 37–70.
- H2 — E/install-record.ts 100–189, E/current.ts 21–94, E/exports.ts 778–785, 867–882.
- H3 — E/placed-record.ts 48–51, E/marker.ts 12–34, E/format.ts 90–109, E/semver.ts 46–72, E/exports.ts 719–748.
- H4 — E/placed-record.ts 21–110, E/exports.ts 835–845.
- H5 — E/exports.ts 884–893, 935–1113, 1180–1216, 1295–1358.
- H6 — E/install-record.ts 17–77, E/install.ts 639–642, 693–721, F 257–305, 404–435.
- O1 — src/cli.ts 26–31, C/install.ts 20–55, C/settle.ts 390–410, 511–579.
- O2 — C/add.ts 30–119, C/settle.ts 896–956.
- O3 — C/remove.ts 17–43, C/add.ts 30–35, C/settle.ts 912–956.
- O4 — C/update.ts 21–72.
- O5 — C/settle.ts 390–511, 524–573, E/requests.ts 485–492, E/resolve.ts 584–641, F 353–365.
- O6 — E/install.ts 194–209, 610–775, E/install-record.ts 100–189, E/lock.ts 198–232.
- O7 — E/exports.ts 270–276, 686–688, 773–815, 1295–1380, E/current.ts 37–94.
- O8 — E/exports.ts 704–748, 827–851, 935–981, F 223–244.
- O9 — E/exports.ts 986–1016.
- O10 — E/exports.ts 754–759, 1018–1029.
- O11 — E/exports.ts 819–823, 1031–1042.
- O12 — E/exports.ts 443–455, 1044–1076, 1086–1096.
- O13 — E/exports.ts 858–865, 1078–1113, E/citations.ts 195–221, 245–274, 313–337, src/markdown.ts 12–20.
- O14 — E/exports.ts 1121–1130, F 278–325, 340–342, 404–435.
- O15 — E/exports.ts 1131–1142, E/placed-record.ts 102–119.
- O16 — C/install.ts 26–55, C/settle.ts 727–803.
- O17 — E/exports.ts 1176–1217, E/current.ts 55–94.
- O18 — E/exports.ts 1242–1292.
- O19 — C/list.ts 55–105, 119–156.
- O20 — E/placed-record.ts 70–100.
- O21 — E/placed-record.ts 104–119, F 377–385, 404–435.
- O22 — E/lock.ts 173–178, F 340–342, 377–379.
- O23 — E/reformat.ts 33–69, 84–87, C/update.ts 21–36.
- O24 — E/requests.ts 461–474.
- O25 — E/requests.ts 447–455.
- O26 — E/requests.ts 477–483.
- O27 — E/builtins.ts 355–374.
- O28 — C/export.ts 294–309, 321–339.
- O29 — C/export.ts 294–320, 332–339.
- O30 — C/export.ts 344–403, 502–508, 740–768, E/citations.ts 130–151.
- O31 — src/lint.ts 1361–1387.
- O32 — src/scaffold.ts 419–449, src/copy-templates.ts 30–46, 162–184, src/pin-header-format.ts 63–85.
- O33 — src/scaffold.ts 349–359, src/copy-templates.ts 441–491.
- O34 — E/builtins.ts 319–347.
- O35 — E/builtins.ts 282–305, 325–347.
- O36 — E/exports.ts 659–676.
- I1 — E/resolve.ts 584–641, E/exports.ts 270–276, 873–882.
- I2 — E/current.ts 55–94, E/install-record.ts 126–189.
- I3 — E/exports.ts 1146–1165.
- I4 — E/exports.ts 986–995.
- I5 — E/exports.ts 733–748, 1074–1075, C/settle.ts 775–803.
- I6 — C/export.ts 294–304, 369–403.
- T1 — E/install-record.ts 50–77, E/install.ts 718–722, E/exports.ts 1295–1300.
- T2 — F 278–305, 340–365, 404–435, src/copy-templates.ts 465–490.
- T3 — E/install.ts 639–722, C/settle.ts 492–575, E/install-record.ts 50–71, E/exports.ts 974–981, 1121–1130.
- T4 — E/install.ts 718–722, E/exports.ts 935–981, 1295–1300, C/settle.ts 528–572.
- T5 — E/exports.ts 659–676, 819–823, 1131–1141, 1176–1217, E/placed-record.ts 90–119, F 404–435, src/copy-templates.ts 162–184, 465–490.
- T6 — E/exports.ts 986–1113, 1204–1216, 1283–1291, E/requests.ts 447–483, E/builtins.ts 282–305, C/export.ts 740–765.
- R1 — package.json 83–99, package-lock.json 32–46, E/install-record.ts 17–77, F 246–306.
- R2 — package.json 83–99, F 164, 311–325, 404–435, E/install.ts 734–775, E/exports.ts 443–455, 719–748, 817–830.
- R3 — E/current.ts 37–94, E/install.ts 610–730, E/resolve.ts 584–641, E/exports.ts 1295–1379.
- R4 — src/markdown.ts 6–20, E/citations.ts 195–221, 245–274, package.json 88–99.

I could not follow external hosts, registry and Git services, runtime and filesystem internals, or the external locking and Markdown libraries beyond their local configuration and use. I did not search project history, guard directories, other accounts, the network or locations outside the supplied project and Reader prompt. I did not trace individual dependency solver trials, transport and cache internals, unrelated skill contents, arbitrary caller-chosen destinations of generic storage APIs or test-only writers. I did not run the project.
