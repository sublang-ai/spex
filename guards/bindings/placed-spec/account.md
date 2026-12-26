<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Project and locations
A run has an environment root, a working folder or none, a base for local packages or none, and optionally a user home and agent list. Each directory entry has a name, parent, kind, location after following links and access permissions. A project has a spec tree or none. Its package collection has one intended Markdown destination per short package name, independent of organization. Other collections can have the same basename. A checkout has its own local installation area and line-ending settings.

### H2 Project copy
At each path there can be nothing, a regular file with arbitrary bytes, a directory, a link or another entry. The planner keeps absence, non-file and a hexadecimal SHA-256 of the exact bytes distinct. Separately it holds either no marker or the full package name and version from the first line. The accepted line is exactly “<!-- Placed by Spex from ORG/PKG VERSION; an edit makes this file yours. -->” after dropping an initial byte order mark and final carriage return. Each name part is up to 64 lowercase letters or digits in groups separated by single hyphens. The version must parse as a semantic version including optional prerelease and build parts. The rest of the text does not enter marker recognition.

### H3 Placement record
One optional text per environment. Format 1 JSON maps full package names to their exact project-relative destination, version string, SHA-256 string and an object of waiting counts. Counts are nonnegative integers. The reader checks neither the spelling of count keys nor the contents of the two strings. Extra fields fall away. One invalid entry invalidates the whole parsed record. Several organizations can record the same path. The planner retains the original text separately from the entries.

### H4 Requests and selected packages
The environment holds optional request text, a registry, language preference, direct requests and aliases, and an optional format 2 selection with a digest of the request text. By full package name it holds the source, parents, public entries and inventory. Local sources carry a path, version and dependencies and an empty inventory. Git sources carry repository, commit and optional subpath. Registry sources carry origin, version and checksum. Inventory entries have path, digest and executable flag. The public spec entry selects the destination even if the release is unavailable. A skill alias does not change that destination.

### H5 Available releases
A local source lives at its working location. Other releases live together in a replaceable installation with a format 3 installation record of canonical source, sorted inventory and public entries per full name. Presence in that record, presence of all regular files and acceptance of the manifest are separate facts. A usable release has a directory, manifest including organization, short name, version, dependencies, public entries and optional language, and a set of paths including any translations.

### H6 Run state
Per run there are available spec sources, unavailable names and reserved paths, a basename index, separate digest and marker readings, removed paths, holders, claims, blockers, link destinations, derived text and digest, queued writes with expected versions, and a new record. Reports distinguish missing packages, no spec tree, blocked, edited, pending and placed copies. They can carry a blocker, language and fallback, waiting version, counts by cited name, actual writes and a changed flag.

### H7 Writer state
There is a lock for an environment's installed tree and a separate lock per versioned destination. Each carries host, process number and creation time. Modification time, current time, uptime, process liveness and lock ownership enter recovery. Writers also hold expected digests or absence, temporary paths, and for a tree swap the earlier directory identity.

## Operations

### O1 Install from the command line
Install or its short form takes no operands. Find I1, require requests, reread requests and read the lock. Invalid inputs stop here. If both disappear there is no work. Use the selection as read if current, otherwise run O5 for a missing or stale selection. Run O6 even for an empty selection, then O7 even after reuse. Report package and placement results and notices. Errors stop the remaining steps with completed changes as described below.

### O2 Update all packages
Update refuses a package argument. Run O29 first and report any conversion. Read requests and the selection, retaining the old byte version even for a recoverable malformed or legacy selection. Unknown incompatible formats or absent requests stop the command. Always run O5, O6 and O7 in order, then report changes. A later refusal leaves any completed conversion.

### O3 Add or change a direct request
Add requires one full package name. It accepts a version requirement on that name or a local folder with `--path`, never both. Read requests and lock. Reject invalid or combined options, a folder outside the project, the project itself, managed storage or an unreadable or mismatched release. For a registry request read the index, using a caret range from the newest suitable release for a bare name. Preserve aliases and validate the proposed request. Run O5 on the proposed text, O6 and O7, then report. Early refusal leaves inputs alone. O8 describes later failures.

### O4 Remove a direct request
Remove takes a full unversioned name. Read requests and lock. Refuse invalid names, missing requests and indirect or absent names, following parents for an explanation with a current selection. Delete the direct request in memory and run O5, O6 and O7 on the resulting set. A dependency can still select the same name. Report the edit or stop as in O8.

### O5 Resolve and save inputs
For O1–O4, or a library resolution, take requests, source access and optionally a previous selection. Resolve fixed sources and registry candidates with their dependencies, trying assignments until a solution, conflict, source failure or supplied trial bound. Read chosen releases and form H4, rejecting public name conflicts. Library resolution returns the result without publishing inputs. The commands recheck both input versions even on resolution failure. On success recheck both before saving changed request text for an edit, then recheck both before saving a changed serialized selection. Each save uses O19 separately. Identical text stays. Refusal before publication leaves both as found. A failed second step can leave the first published, subject to O8.

### O6 Install release contents
A host or O1–O4 supplies the selection, root, expected lock version, source base, store and cache. Read missing folders, requests and local manifests. Staleness returns reasons without installing. Check inventory paths, optional engine links and confinement, then the local storage directory. Remember the installed directory identity. Compare the whole installation record, file presence, nonlocal packages' installed manifests and requirements. Live manifests enter the earlier staleness check. On either reuse path prepare any engine in place and return without taking the tree swap lock. Otherwise obtain missing content, allowing an unavailable built-in to be left out, and try reuse again for that subset.

Copy the selected nonlocal files from the store by digest to staging, validate releases and requirements, prepare the engine, save the installation record and invoke any pre-replacement callback. Under T1 recheck root, lock version, request and local source freshness and directory identity. Move the old tree aside, rename the staged tree into place, copying through a nearby directory across devices. On promotion failure try to restore the old tree. On failure attempt staging cleanup and propagate the error. On success old-tree cleanup errors are logged. A failed restoration leaves the earlier move in effect. This operation alone does no project spec placement.

### O7 Start placement
After O6 the commands in `settle` reject a stale result, recheck the selection's byte version, then require each nonlocal package except those explicitly left out to stand installed. They call the library with the project as both working folder and source base. A host can call placement directly with its own selection and folders, skipping those command checks. Both paths enter `withInstalledTree` with O9 as the current-package check. Reject a linked or non-directory local storage area. If absent, run O9 before creating it. Acquire T1, run O9 again, ensure local storage and its ignore setting, then reject a package in the installation record lacking a usable release. A missing release alone does not trigger this conflict. Run O10 and, only in project file mode, O11–O21. Return the accumulated report on success. Failure releases protection without undoing prior exports. The commands then collect notices on success.

### O8 Handle a failed command edit
For input publication, installation or export failures, classify busy writers, path obstructions and recognized write or permission errors. For a recognized write problem on O3 or O4, visit requests then selection. Skip versions unchanged from the prior input. Restore prior bytes under the published version with O19 or, for a new input, lock it, compare the published digest, verify ownership and unlink. Continue after a failed restoration and report it. Other errors pass to refusal handling without this restoration. A returned stale result stops separately. No branch restores installed contents, project copies or placement records.

### O9 Read current releases
Read requests and on-disk selection. An existing different parsed selection conflicts with a supplied one. Check request folders, compare request digest and capture available local releases within the source base. A missing local `meta.yaml` supplies no release and the staleness check skips that null manifest. Exceptions during capture or validation and changes in identity, version, dependencies or public entries contribute stale reasons. Read the installation record and examine each locked nonlocal path and parents. For installed packages parse the manifest and use locked inventory paths. For live sources use captured paths and compare dependencies. Filter by full identity, applicable version and public entries. Placement refuses staleness. Inspection can retain it as data. No project copy changes.

### O10 Choose output and prepare skills
Compare resolved roots. A null or different working folder gives generated skills with the chosen spec bytes. For equal roots a directory test on the spec tree selects file mode. A false result or caught error gives no-tree mode and reports available public specs waiting for scaffolding. Neither alternative runs the project planner or cleans its record.

Walk selected full names in order. Note missing releases and reserve only locked public spec paths. For each available public spec choose I4, record language and collect the source in file mode. Generate skills in staging, discard identical output or remove the old generated tree and rename the new one. Run O32. In both project modes read line-ending settings unless the path leads out, and append missing LF rules for requests, selection and placed specs. Earlier changes remain if a later step fails. Generation errors attempt staging cleanup.

### O11 Read placement inputs
Read the placement text after testing its kind. A link to a regular file is read through. Wrong kinds or read failures outside the absence cases stop placement. Missing text or invalid H3 gives no prior entries. Sort available sources by organization then short name and read each chosen release as UTF-8. With at least one source, walk the spec tree in sorted depth-first order unless it leads outside, indexing regular entries without descending through child links.

Visit each proposed destination and matching basename elsewhere, each previous path, then each unavailable public path. Cache the digest and marker separately, each once per path. For the digest examine the entry without following its last link, check enclosing locations and hash regular bytes. Separately check enclosing locations again, examine the entry and read regular text for H2. The entry can change between reads. A final symbolic link, even a broken or looping one, gives a non-file digest and no marker. Missing entries and errors reported as `ELOOP` count as absent in these reads. A non-directory ancestor gives a non-file digest. Other failures stop with the path or containing folder before any planned removal, write or record change. O10 changes remain.

### O12 Reserve unavailable copies and award claims
Using I5, process unavailable names in whole-name order. Retain an eligible old entry and reserve its path when unowned or owned by that name, even without a regular copy. Then reserve otherwise unheld paths owned by unavailable names without creating entries. Sort available sources with standing owners first, then by organization and short name. The first unreserved claimant takes each path. Mark later claimants blocked by the claimant or holder. Only run state changes.

### O13 Retire an unclaimed record
Visit previous names in sorted order, including packages removed from selection and releases dropping their public spec. Skip already retained entries and the claimant's own entry. Omit the old entry without a report if no regular copy stands or I5 assigns it to somebody else. Otherwise compare the cached digest to this entry's saved string. On equality invoke O14. On mismatch or a false return leave the path out of the removed set and report edited with no waiting links only if the name is absent from available sources. The old entry is omitted. With no previous entry there is no retirement visit.

### O14 Remove a matching copy
During O13 repeat the actual kind, location and digest read. A different result returns false. On equality issue a separate forced, nonrecursive removal by path. On return mark the path gone for all subsequent digest and marker queries. Removal itself adds no written path or changed flag. A read or removal exception stops the run with earlier removals in effect and the old record still on disk.

### O15 Decide blockers
For each claim collect the cached digest, same-name prior entry for this path and marker, treating gone paths as empty. Examine the parent again, following links, and test the route by I3. Block on an outside route unless I3 returns exactly `specs/packages` and the parent status is absent. Next block on a non-directory parent, non-file destination or present bytes with neither a same-name record nor a matching marker. Otherwise take the first other same-basename path still indexed and not gone whose marker does not name this claimant. A dangling final parent link with no parent status is left to directory creation. Unexpected status errors stop after O13. No claim is reassigned.

### O16 Keep a blocked copy
Build the link destinations from unblocked sources, blocked claimants owning a standing copy and unavailable holders with regular files. For each losing or blocked source report blocked with the reason and empty waiting list. Carry its previous entry only for a claimant with a standing copy of its own. Queue no write for it.

### O17 Derive an unblocked copy
For each remaining source in organization and short-name order, take the previously read release text, remove one leading byte order mark and parse Markdown. For inline package addresses with a valid full name and nonempty anchor, replace the destination by an anchor for self or a relative link to a standing peer. Count missing peers by full name. For missing or invalid addresses remove an enclosed citation and its brackets, trimming a preceding space unless another bracket follows, otherwise a following space at line start. Keep only the label of an unenclosed one. Other links stay. Prefix H2's marker and a blank line, convert CRLF to LF and hash the resulting UTF-8 text. A failure here leaves prior removals and no queued writes published.

### O18 Compare and queue
Only for an unblocked claimant compare the cached destination digest with O17 and the digest in that claimant's own valid entry for this path, if any. A present digest differing from both gives edited. Keep that prior entry unchanged if present, create none otherwise, report no waiting links and report the new version waiting if the matching marker's version, else the recorded version, is known and different. An equal derivation needs no write even without a record. Absence queues creation. A different derivation with matching recorded bytes queues replacement. Both queued cases carry the observed digest or absence. For all three placed cases record the new path, version, digest and waiting counts and report language and sorted counts. Sort reports by full name.

### O19 Publish a versioned write
For each queued spec in order create its parent directories, then use the same publication steps as for versioned inputs. Open a unique sibling exclusively, write bytes, set mode (0644 for placed specs, otherwise the specified or prior regular mode or 0644), sync and close. Take T2. Read the current version, following links for this read, with missing treated as null. Refuse a different version, verify lock ownership separately, then rename the sibling onto the destination. Release the lock and on non-Windows sync the parent directory. After a successful return append the spec path and set changed.

A busy or lost lock, conflict, missing parent or I/O error stops further writes. Failure through replacement attempts temporary cleanup. A failure after rename leaves the published bytes. Earlier directories, removals and writes stand. The planner has yet to save H3.

### O20 Save the planned record
After all writes, if there are entries, serialize compact format 1 JSON sorted by full name and by waiting key. If equal to O11's text do nothing. Otherwise invoke O22 and set changed on return. Failure leaves prior copy changes and any already completed rename. Return the sorted reports only after record handling succeeds.

### O21 Clear the planned record
If there are no entries and O11 read text, even invalid text, force-remove the placement record by path and set changed. No text means no removal. No reread occurs. Failure stops with completed copy changes still present.

### O22 Save a supplied record
The public library also accepts a root and a complete record directly. Serialize as in O20 without consulting standing copies or parsing the old record. With the parent already present, use O19's ordinary temporary write, mode selection, rename and platform sync, omitting the version comparison and lock. Errors before rename leave the destination, errors after it leave the replacement. A direct call can write an empty collection.

### O23 Inspect one selection
A library caller supplies root, selection and optional source base. Run O9 then inspect only public spec paths. Note unavailable packages, omitting a separate initial status for missing local sources and the built-in. Otherwise report no tree when absent, or pending for an unavailable package with an outside route or absent destination. With a tree run O11–O18 on the prior record independently of any initial pending status for an unavailable nonlocal package. The retirement callback always returns true without O14's second read or removal. Report a queued creation as pending with empty waiting and no language, suppress language for other queued paths, and sort by name. Errors return no completed result. No queued change is applied.

### O24 List the environment
List, its alias or a host reads both inputs. Without a lock return an empty inventory with the inputs. Otherwise run O9, collect missing paths, package states and dependency issues, run O23's inspection with that inventory for any non-null working folder and read agent placements. A null working folder skips spec inspection. The command reports the results or refuses input errors and legacy folder issues. No placement changes.

### O25 Read a placement record directly
A host or release export tests for a regular target, reads text and parses H3. Absence, wrong kind, failed read or invalid content returns no record. This reader changes nothing.

### O26 Find an original for release refresh
When refreshing a public spec without an explicit source, use O25, then walk real directories in sorted order for the matching basename. Skip recorded paths before reading and marked copies after reading. No candidate keeps the existing release spec. Rewrite candidates by O28. Take the first only if text and rewrite results agree across all, otherwise refuse. Read errors stop the export.

### O27 Export an explicitly chosen spec
Given a source argument, read O25 and require a file with the requested basename. Read its text and warn for a recognized marker or, secondarily, recorded owner. Accept that candidate for O28. Wrong names, wrong kinds and read errors stop before release publication.

### O28 Build the release copy
For O26 or O27 strip the initial byte order mark, then all recognized leading markers and their individual blank separators. Rewrite self and meta citations, use I6 for peers, warn for a known missing item, remove unresolved enclosed citations and reduce decision links to labels. Validate the resulting release. Stage selected pieces. For a new release recheck absence or the original empty destination and promote whole. For an existing one compare its contents again, then swap pieces individually, attempting restoration of the current piece on failure. Earlier swaps remain. Clean up staging. This writes release material that can later supply O9, without saving the project source or H3.

### O29 Convert empty inputs
An explicit update or host skips linked inputs, nonempty or unsuitable data and already current formats. For an eligible empty older environment build format 2 requests and selection. Check the old selection version, publish changed requests by O19, then if needed check the resulting request version and publish selection by O19. A failed selection write attempts versioned restoration of changed requests and reports both errors if restoration fails. The intervening request check can stop before that attempt.

### O30 Edit requests through the library
Read current bytes and version, parse any neighboring selection, apply the caller's document edit, validate requests and folders, then use O19 and return text, parsed requests and digest. Invalid edits or conflicts stop publication. No resolution or placement follows automatically.

### O31 Set or delete a request
A host supplies a name and request or null. Validate a non-null request, then use O30 to create or update the named entry or delete it for null. Return O30's result or failure.

### O32 Mirror generated skills
O10 groups agent directories by resolved location, skips outside project routes and chooses eligible names by agent. For each location read its managed names. Format 1 uses membership alone, later formats also require a directory carrying a regular mark. Recursively remove obsolete managed entries. Skip user entries and reuse equal marked trees. Stage changed folders, recheck user ownership, move an existing destination aside and promote the staged folder, attempting restoration on failure. Reread the management record. Remove a recognized empty-result record only after comparing its prior text, refusing a change. Otherwise replace differing nonempty output with sorted managed names in format 2. Update project exclusions. These steps operate on whole folders at their resolved locations before O11. Completed changes survive later failures.

### O33 Remove agent exports
A host can traverse the project agent locations separately, skipping outside paths and absent management records. Remove each listed managed entry recursively, skip standing user entries, remove the management record and clear export exclusions. Return sorted removed names or stop on error with earlier removals retained. This does not select copies through H3.

### O34 Create the spec tree
Scaffolding resolves its base and language, refuses legacy layouts, remembers whether the licensing seed exists, creates directories and visits bundled paths including the Git and licensing package specs. Test existence, skip present paths, otherwise make parents and copy without an exclusive flag. If licensing was initially absent run O35. Errors stop with earlier work retained. No placement record is consulted or saved.

### O35 Fill the licensing header
When called after creation, skip a missing licensing seed. Determine year, holder and license, read current text, substitute the year and known values, write the text directly and report unresolved placeholders. There is no digest comparison. An error stops scaffolding at that step.

### O36 Refresh scaffold seeds
Scaffold update refreshes framework material first. For each seed read bytes and version. Create a missing seed by exclusive copy. Compare existing content against recognized template digests, normalizing CRLF and lone CR for text without null bytes. Keep customized or already current content. For an older recognized template use O19 at the resolved target. After a creation collision or version conflict keep a newly customized copy, otherwise retry up to twice. Other failures stop with earlier changes retained. H3 stays as it was.

### O37 Lint project specs
Read project Markdown and inspect package items. For map coverage skip a package spec whose first line parses as H2. Otherwise report an unlisted path when applicable. The marker decision uses no placement record or digest and writes no project copies.

### O38 Save a selection directly
A library caller supplies a destination and selection. Serialize it and use O19 if given an expected version including absence. Without one use ordinary replacement as in O22. Return the serialized text or propagate the publication failure. No project placement follows automatically.

### O39 Prepare a project
At host request skip a missing root, parse any existing selection, then parse and keep existing requests. Otherwise create empty format 2 requests with the public registry through O19 expecting absence. A busy or overtaken writer returns false, other errors propagate.

### O40 Request the built-in
For a host with a root and version, skip an absent root, parse any selection, read requests and keep an existing built-in request. Otherwise insert a caret requirement, setting the public registry for new requests. Validate and use O19 under the read version. Return whether written or propagate refusal.

### O41 Prepare the built-in environment
Validate the shipped identity and version and prepare O40 in memory. With an existing selection, or without a sole compatible registry request and dependency-free seed, perform only the request step. Otherwise build the seed selection, perform the request step, then publish the selection expecting absence. Log a failed selection write and return the request outcome.

### O42 Migrate a release
A command or host gives source and destination. Require a real older release directory and an absent destination outside it. Capture and validate, convert paths and public entries, validate the new release and stage it alongside the destination. Windows rechecks absence before rename. Other platforms claim a directory before rename and on failure try to remove that same empty claim. Return the new release information or stop with staging cleanup. A later local request can select this copy.

### O43 Prepare an installed environment
A host reads O9, separates live playbooks from installed packages, prepares installed engines in place and attempts confinement, exclusions and links for live playbooks. A current-input failure stops the call. Live link errors are logged. Return engine results without running the placement planner.

### O44 Read spec items
A library caller gives the project base. Enumerate package Markdown and include the meta spec when present. Load each, collect items, then associate body links with target paths and anchors, retaining item-shaped references even when unresolved. Return items without placement changes.

### O45 Locate playbooks
A host runs O9 requiring current inputs. For each locked public playbook choose the first available module candidate or report absence under the exported name, with package and version information. A refusal stops discovery. No placement changes.

### O46 Locate applets
A host runs O9 requiring current inputs. For each available package take public applets with an indexed entry page and return their locations by full name and public path. A refusal stops discovery. No placement changes.

## Identification

### I1 Environment
Commands walk from the current folder upward to the first eligible requests location. A wrong entry there refuses lookup. Otherwise fall back to the work tree top then current folder. Home and managed-home exclusions apply. Hosts pass a root directly. Each root gives one location each for requests, selection, installation and H3, any of which may be absent.

### I2 Package and record
A full organization and short name identifies zero or one entry in each parsed map. JSON duplicate keys take the parser's resulting value. A path can correspond to several full names. Placement uses the entry under the particular full name and exact path. Retirement visits every prior name independently. Installation compares serialized per-name entries and requires all inventoried regular files with real enclosing directories. Whole-tree reuse compares the entire record text first.

### I3 Project destination and surroundings
Each short name supplies one path under the package collection. The walk can find zero to many exact basename matches and uses the first qualifying other path in traversal order. For containment, resolve the root and each successive prefix, using native real locations where available, expanding unresolved links up to 64 times and keeping unresolved components. The first prefix equal to the root or outside it is returned. Windows also tries resolving link text before traversal. A leaf link is a non-file for planning. Internal directory links can participate in direct lookup even though the recursive walk skips child links.

### I4 Release text
Look up a live source by its relative path or an installed package by full name. With a language preference take the first path matching the complete translated name case-insensitively, retaining tag spelling. Otherwise use the original, reporting sorted available languages on a preference mismatch. No preference takes the original. O11 reads the chosen path again.

### I5 Owner and holder
Without regular bytes there is no owner. Of eligible public providers at that path take the marked one first. Otherwise take the first prior path match among unavailable names sorted as whole strings, then available names sorted by organization and short name. There may be none. For an ownerless path multiple eligible unavailable records can be carried and the last such reservation sets the holder. A marker alone can reserve a standing unavailable copy. A competing claimant never displaces a reservation.

### I6 Release source and cited item
O26 and O27 index normalized recorded paths, last iterated name winning. An explicit source selects one path. Automatic search uses O26's equivalence test. For peer links reject paths outside the tree, prefer the recorded name, otherwise take a single matching developed package with its own spec. Zero or several give no unique owner. Cache item IDs once per chosen copy. Unreadable target text gives unknown membership.

### I7 Writer
Lock lookup uses the installed directory or individual destination path. Each acquisition seeks one holder. Recovery tests H7. O6 separately compares the installed directory's observed inode or absence. No common identity is computed for different hard-linked names.

## Together

### T1 Installation and placement
O1–O4 can take the same installed tree lock twice in separate intervals, skipping the first on reuse. When local storage is absent the preliminary check and creation precede acquisition. O6 protects only final revalidation and swap. O7 protects O9–O21 including O32 and the nested O22 call during export. A later cooperating writer waits up to one second, then obtains the lock and checks again or reports busy. The lock is released between swap and placement. There is no transaction spanning commands, copies and record. Separate roots use separate targets.

### T2 Individual publications
O5, O8, O19, O29–O31, O36, versioned O38 and O39–O41 use the individual destination lock for comparison, verification and replacement or removal. A later cooperating writer compares again after acquisition or can be refused as busy. Acquisition and release can also fail with other errors. Unversioned O38 uses neither this lock nor a comparison. The temporary write precedes acquisition. Different destinations proceed independently. O19 during placement nests this lock within T1.

### T3 Early reads
O1–O6 read inputs, resolve, reuse or stage before the swap lock. O7 checks installation before acquisition and can run O9 and create local storage before acquiring it. O11 reads each digest separately from its marker and before T2. O19 rechecks only the destination byte version under T2. Equal and edited cases in O18 have no publication reread.

### T4 Removal
O13–O14 under T1 take no T2 lock. The second digest read and the removal are separate operations. Other writers outside T1 can act between them. O23's simulation uses only the earlier digest and never participates in either lock.

### T5 Record publication
O20–O21 rely on T1 alone. The comparison is against O11's text. O22 invoked directly and O25 take neither lock. A second direct save makes its own replacement without consulting the first. A direct save can overlap any part of planning, deletion or publication.

### T6 Repeated installs
Two O1 runs or two host calls can prepare concurrently. A second swap compares the earlier directory identity even with the same selection. A second placement that acquires T1 rebuilds the plan from then-readable copies and record. Earlier changes from a stopped run are read in the same way. There is no stored continuation.

### T7 Independent readers and writers
O23–O28, O33–O35, O37, unversioned O38 and O42–O46 take neither placement lock for the spec tree. O36 uses T2 only for replacement. O28 and O42 stage their own output. O9 can capture a local release before O11 reads its selected text. An editor, checkout, direct library caller or another process changing paths can act between separate reads, comparison, rename and removal. No editor protocol is defined here.

### T8 Changes through other records
O3–O5 can change dependencies or public entries and O30's document edit can change language. O31 changes only a named request. The next O7 recomputes all claims and O17 uses the whole standing set, including edited and some blocked copies. O13 runs before the blocker search and O19 after all derivations. O8 restores inputs independently. O10 and O32 operate on resolved folders before planning, while O33 traverses them independently. A shared physical location reached through another path is governed by the operation using that path.

### T9 Lock recovery
Both acquisitions request removal of an unchanged stale lock. The tree policy declines a lock reported held by this process. Otherwise it accepts a matching local process number of its own or a local process reported gone, then falls back to modification age over ten minutes for identified holders including live or foreign ones, over thirty seconds for incomplete identities. The individual policy uses creation time or modification time, accepts foreign or unidentified owners after ten minutes, local pre-boot locks, its own number predating process start or another local process reported gone. It retries stale contention within its deadline and verifies ownership before publication. The tree callback performs no corresponding explicit ownership verification before each change.

## Relied on

### R1 Lock provider
Sources are package.json lines 83–98, src/lib/environment/install-record.ts lines 9–78 and src/lib/files.ts lines 246–306. Both platforms use @openclaw/fs-safe 0.26.13. T1 requests synchronous exclusion around a callback. T2 requests a handle with ownership verification and release, randomized retries from 5 to 50 ms and a one-second deadline. Both request conditional stale removal under T9. The dependency implementation and its independent guarantees were not present in the snapshot. These calls provide no protocol for T3–T8 steps outside the corresponding lock.

### R2 Process identity and time
Sources are src/lib/environment/install-record.ts lines 17–67 and src/lib/files.ts lines 246–305. T9 uses the runtime host name, process numbers, signal-zero result, timestamps and uptime on all platforms. Only a missing-process result establishes disappearance in the probe. Permission errors do not. The tree age fallback and individual pre-start comparisons differ as in T9. No independent clock, host uniqueness or process identity guarantee was found. Unlocked writes do not use these tests.

### R3 Filesystem and runtime
Sources are package.json lines 83–98, src/lib/files.ts lines 221–244, 311–435 and src/lib/environment/exports.ts lines 396–455, 708–748, 819–845. Node 22.15 or later supplies separate status, real path, read, exclusive create, rename, sync and removal operations. O19 and O22 use same-directory replacement and sync the temporary contents on both platforms. Only non-Windows runs sync the parent afterward. O6 handles cross-device moves separately. Windows uses the additional link reading in I3 and O42's distinct promotion sequence. O14 and O21 use direct removal. O34–O35 use ordinary copy or write. No source here promises a single indivisible read-and-remove, stable directory ancestry, identical case handling on all volumes or group durability.

### R4 Content versions and generated names
Sources are src/lib/files.ts lines 164–170, 311–325, 404–435 and src/lib/environment/exports.ts lines 719–726, 858–865, 1097–1109. All platforms use Node SHA-256 hexadecimal output on bytes or UTF-8 text as the equality test in O11–O19. There is no second byte comparison or change counter. O19 and O22 use runtime UUIDs plus exclusive creation. No external uniqueness guarantee was found. H3 input strings are accepted by shape. O21, O22 and direct scaffold writes use no expected digest.

### R5 Parser and checkout behavior
Sources are package.json lines 83–98, src/markdown.ts lines 4–21, src/lib/environment/citations.ts lines 195–274 and src/lib/environment/exports.ts lines 787–815. O17 uses the configured Markdown and GFM parser's inline link nodes and offsets after initial mark removal on every platform. No separate parser guarantee was found. Project O10 appends checkout rules requesting LF, skipping an outside route. Global mode omits them. No checkout implementation or promise about other writers' line endings is present. O11 hashes the bytes it actually reads.

### R6 Hosts, releases and other writers
Sources are src/lib/environment/index.ts lines 25–64, current.ts lines 37–95, install-record.ts lines 126–191 and exports.ts lines 1295–1379 in that directory. O6 receives storage and source providers. O7 can receive a host selection without one on disk. O9 checks installed inventory presence and manifest fields, independent of O6's staged digest checks. Local sources use live capture and a later read. The code supplies no guarantee about outside registry responses, caller ordering, who supplied H3, stability of local source bytes or participation by editors and checkout tools. The direct library paths in T5 and T7 operate independently.

## Where read

All paths below are relative to /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot. E denotes src/lib/environment, C denotes src/commands and F denotes src/lib/files.ts. Line numbers refer to this snapshot.

Scope — specs/packages/environments.md 318–328, 338–340. Citation syntax — specs/meta.md 205–213.

- H1 — C/environment.ts 65–106, E/layout.ts 18–33, 50–76, E/exports.ts 766–815, 1295–1308.
- H2 — E/marker.ts 14–34, E/format.ts 90–108, E/semver.ts 28–35, 54–72, E/exports.ts 719–726, 827–831.
- H3 — E/placed-record.ts 21–85, 104–110.
- H4 — E/resolve.ts 576–613, E/requests.ts 337–350, E/exports.ts 270–275, 873–881.
- H5 — E/current.ts 21–32, 55–95, E/install-record.ts 92–191.
- H6 — E/exports.ts 124–150, 780–785, 887–893, 935–1113, 1295–1300.
- H7 — E/install-record.ts 17–78, F 246–306, E/install.ts 639–642, 718–722.
- O1 — C/install.ts 20–45, C/settle.ts 390–414, 524–581.
- O2 — C/update.ts 21–55, C/environment.ts 365–384, C/settle.ts 390–410.
- O3 — C/add.ts 30–120, E/requests.ts 485–503.
- O4 — C/remove.ts 17–43, C/add.ts 30–35, E/requests.ts 485–503.
- O5 — C/settle.ts 390–413, 438–511, E/resolve.ts 341–358, 452–475, 548–613.
- O6 — E/install.ts 194–208, 610–777, E/install-record.ts 116–191.
- O7 — C/settle.ts 555–581, E/exports.ts 1295–1310, E/install-record.ts 50–78, E/layout.ts 50–76.
- O8 — C/settle.ts 347–385, 414–437, 506–509, 552–573, F 353–364.
- O9 — E/current.ts 37–95, E/lock.ts 198–229, E/install-record.ts 126–191.
- O10 — E/exports.ts 270–275, 686–688, 773–815, 1146–1165, 1302–1380.
- O11 — E/exports.ts 708–749, 827–851, 935–981, E/placed-record.ts 57–85, F 221–244.
- O12 — E/exports.ts 754–759, 986–1029.
- O13 — E/exports.ts 1031–1042.
- O14 — E/exports.ts 719–726, 819–823, 954–963, 1040–1042, 1121–1123.
- O15 — E/exports.ts 1044–1076.
- O16 — E/exports.ts 1078–1096.
- O17 — E/exports.ts 858–865, 1097–1098, E/citations.ts 97–105, 195–221, 245–274, 323–337, src/markdown.ts 10–21.
- O18 — E/exports.ts 761–764, 1086–1113, C/settle.ts 747–765.
- O19 — E/exports.ts 1121–1130, F 278–342, 382–385, 404–436.
- O20 — E/exports.ts 1131–1143, E/placed-record.ts 104–119.
- O21 — E/exports.ts 1131–1143.
- O22 — E/index.ts 41–43, E/placed-record.ts 104–119, F 377–385, 404–436.
- O23 — E/exports.ts 1176–1217, E/current.ts 55–95.
- O24 — C/list.ts 55–74, E/exports.ts 1242–1292.
- O25 — E/placed-record.ts 70–100, E/index.ts 41.
- O26 — C/export.ts 238–248, 294–339, 627–635.
- O27 — C/export.ts 294–321, 334–339, 627.
- O28 — C/export.ts 369–406, 502–545, 714–764, E/citations.ts 130–182.
- O29 — E/reformat.ts 33–88, C/update.ts 21–49.
- O30 — E/requests.ts 460–474.
- O31 — E/requests.ts 476–483, 494–503.
- O32 — E/exports.ts 311–338, 457–550, 1382–1437.
- O33 — E/exports.ts 659–676.
- O34 — src/scaffold.ts 419–449, src/copy-templates.ts 39–44, 162–183.
- O35 — src/scaffold.ts 433–443, src/pin-header-format.ts 63–87.
- O36 — src/scaffold.ts 351–356, src/copy-templates.ts 39–57, 272–304, 441–493.
- O37 — src/lint.ts 1363–1380.
- O38 — E/lock.ts 167–178, F 340–342, 377–379, 404–436.
- O39 — E/builtins.ts 355–374.
- O40 — E/builtins.ts 319–346.
- O41 — E/builtins.ts 282–305, 325–346.
- O42 — C/migrate.ts 12–22, E/migrate.ts 45–133, 168–206, 218–249.
- O43 — E/install.ts 801–823.
- O44 — src/lint.ts 1586–1610.
- O45 — E/exports.ts 1456–1473.
- O46 — E/exports.ts 1482–1495.
- I1 — C/environment.ts 65–106, E/layout.ts 18–33, E/placed-record.ts 40–51.
- I2 — E/placed-record.ts 57–85, E/install-record.ts 126–191, E/exports.ts 1032–1053.
- I3 — E/exports.ts 396–455, 719–749, 1055–1076.
- I4 — E/current.ts 55–95, E/exports.ts 849–851, 1146–1165.
- I5 — E/exports.ts 986–1029.
- I6 — C/export.ts 238–248, 294–339, 369–406.
- I7 — E/install-record.ts 33–78, E/install.ts 639–642, 718–722, F 257–306.
- T1 — E/install-record.ts 50–78, E/install.ts 717–722, E/exports.ts 1295–1300, 1373–1379, C/settle.ts 524–573.
- T2 — F 278–306, 353–364, 404–436, E/exports.ts 1121–1130, E/reformat.ts 55–70, E/builtins.ts 295–303, 339–344, 367–372.
- T3 — C/settle.ts 390–413, 492–505, 555–570, E/install.ts 639–722, E/install-record.ts 50–71, E/exports.ts 954–981, 1097–1109.
- T4 — E/exports.ts 819–823, 1032–1042, 1204–1205.
- T5 — E/exports.ts 1131–1143, E/placed-record.ts 90–119, F 377–379, 404–436.
- T6 — E/install.ts 639–642, 718–722, E/exports.ts 935–981, 1295–1300.
- T7 — E/exports.ts 659–676, 1176–1217, 1242–1292, 1456–1495, C/export.ts 294–339, 734–764, src/copy-templates.ts 162–183, 457–493, src/pin-header-format.ts 63–87, E/migrate.ts 65–133, F 420–426.
- T8 — E/exports.ts 986–1113, 1344–1379, 1409–1437, C/settle.ts 414–437, E/requests.ts 460–483.
- T9 — E/install-record.ts 17–78, F 246–306.
- R1 — package.json 83–98, E/install-record.ts 9–78, F 246–306.
- R2 — E/install-record.ts 17–67, F 246–305.
- R3 — package.json 83–98, F 221–244, 311–435, E/exports.ts 396–455, 708–748, 819–845, E/install.ts 734–777, E/migrate.ts 90–132.
- R4 — F 164–170, 311–325, 404–435, E/exports.ts 719–726, 858–865, 1097–1109, E/placed-record.ts 57–65.
- R5 — package.json 83–98, src/markdown.ts 4–21, E/citations.ts 195–274, E/exports.ts 787–815.
- R6 — E/index.ts 25–64, E/current.ts 37–95, E/install-record.ts 126–191, E/install.ts 693–722, E/exports.ts 1295–1379.

I could not follow the external host, editor or checkout actions, registry and Git servers, actual machine and filesystem behavior, or the installed implementations of the runtime, lock and Markdown dependencies. I did not search guard directories, project history, external documentation or other checkouts. I did not trace test fixtures, historical replay tools, every possible user-created path alias, or transport and cache internals beyond their handoff to package selection and installation. This was a source reading without running the application.
