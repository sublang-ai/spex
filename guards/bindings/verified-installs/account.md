<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Environment inputs
Each root has independently present or absent requests and resolution, each with raw bytes and a version equal to their SHA-256 or null for absence. Requests include format, registry, language and packages by organization and name with version requirement, Git revision and optional subfolder, or live relative folder, plus optional aliases. The caller also holds the root for live folders or null, confinement choice, home, cache, source clients and optional host callbacks.

### H2 Selection
A format 2 lock has a requests digest and one selection per qualified package name. Each has an ordered nonempty distinct list of public paths, sorted distinct direct parents and a list of paths with lowercase 64-digit hexadecimal SHA-256 and an owner-execute yes/no flag. A registry selection has canonical origin, version and archive checksum. A Git selection has repository, 40- or 64-digit lowercase hexadecimal commit and optional subfolder. A live selection has path, version, dependencies and no file entries. The parsed selection, its serialized form and the caller's expected disk version are separate values.

### H3 Source material
A registry index describes versions, formats, eligibility, dependencies and checksums. A version answer adds identity, file inventory including sizes, distribution details and optional withdrawal reason. The home caches answers by serving origin, package and version, archives by package, version and checksum across origins, Git mirrors by repository digest and exports by commit. Built-in records hold format 1, name, version, manifest, inventory, archive checksum and size. A host may supply a shipped release too.

### H4 Stored content
Each home has one current location per digest across packages, paths, modes and environments, a separate former executable location for the same digest, and temporary writes distinguished by random identifiers and modification times. Presence, readability and actual byte digest are separate observations. Collection takes a set of selected digests.

### H5 Working installation
One target per root has a directory identity or absence, writable copies by package and path and a format 3 record of non-live sources, ordered public paths and path-sorted file entries. Requests and parents are omitted. Each rebuild holds the initial target identity, packages left out, missing live sources, staged bytes, parsed manifests and host preparation results. A random identifier distinguishes staging and discarded trees. A cross-device move can create additional neighboring trees. Placements are separate copies and records.

### H6 Writers
Each input and the installation target have separate writer records with host, process ID and creation time. Decisions also use modification time, current process ownership, local process status, clocks and timeouts.

## Operations

### O1 Install from the command line
Install or its short form finds the root, requires requests, reads them again and reads the lock. Invalid inputs refuse. A missing lock or stale selection with requests starts O6. A current selection goes straight to O9 with its disk version. The command follows success with O27 and reports new, existing, live, missing and omitted packages. A stale result stops before placement.

### O2 Update
An explicit update takes no package argument. It runs O5 first and reads requests and lock. Missing requests refuse. It retains the bytes and version of a malformed or legacy lock for replacement, refusing an incompatible unknown format. It runs O6 even for a current selection, then O9 and O27. Earlier conversion persists on later failure.

### O3 Add
Add reads requests and validates any lock. It validates a local folder inside the project outside managed storage and its package identity, or reads the registry index for a supplied requirement or a caret request based on the newest compatible release. Invalid arguments, folder, index or unavailable choice can stop here. It preserves an existing alias, builds the proposed requests in memory and rereads the lock for O6, O9 and O27. A bare addition with a missing dependency can try alternative resolutions for advice without saving them.

### O4 Remove
Remove or its short form reads requests and lock, refuses a version or an absent direct request and can trace parents to explain a dependency. It drops the request in memory and rereads the lock for O6, O9 and O27. The replacement can contain zero packages. Dropping a request does not itself delete stored bytes.

### O5 Convert empty inputs
Update or a library caller reads both inputs, skipping links, nonempty packages, unsupported inputs and cases without an earlier format to convert. It validates the revised requests, computes the empty selection, checks the old lock version, saves changed requests, checks their resulting version and saves a changed lock. A failed lock write attempts to restore changed requests at their written version. Both failures can be reported together. A failed intervening version check stops separately.

### O6 Resolve and save
A host can request a resolution alone. The resolver captures fixed folders and Git releases, solves dependency requirements from indexes, then reads selected registry versions and manifest bytes. It compares index facts, manifest size and digest, identity, version, paths and dependencies. It builds reverse dependencies, keeps a previous registry for the same version and checksum, takes file digests and flags from captured Git files or registry inventories and checks public naming conflicts. Failure or conflict gives no new selection. The requests digest uses supplied text or a JSON rendering of the requests.

The commands check both input versions even after a failed resolution. On success they check both again before saving a changed edit, update the expected requests version, then check both before saving a textually different lock via O7. They pass the in-memory solution onward. For departed or changed-source Git packages they look up the old verified manifest via O29 for reporting. A later error can leave these saves in place.

### O7 Read or publish a selection
A library read returns absence or parses the complete YAML mapping. Invalid format, fields, names, source, digest, parent order or membership, public paths, file shape, layout or missing immutable manifest refuse the read. File list order survives parsing. Serialization sorts names, parents and paths by UTF-8 bytes, validates the result and emits YAML. A caller can also digest that serialization. Saving writes an exclusive neighboring temporary, sets mode, syncs and closes it. With an expected version it takes the input writer, compares the current version, verifies ownership and renames. Without one it renames directly. It attempts temporary removal on failure and syncs the parent after replacement outside Windows. A failure after rename leaves the replacement.

### O8 Restore an edit
On a recognized write problem including busy storage during save, install or placement, add and remove try requests first and lock second. For each changed version they restore prior bytes or, for a new input, compare version and verify ownership before unlinking. They report intervening changes or restoration failures separately and continue to the other input. Other errors, including ordinary digest disagreements, take the refusal route without this restoration. Neither route reverses a completed tree swap or store writes.

### O9 Start a library install
Given H1–H5, the installer invokes full lock parsing at entry only for a format other than 2. It finds absent live manifests, takes supplied request text or reads it, parses it and checks ordinary request folders. Missing or changed requests, or unreadable or changed present live declarations of identity, version, dependencies or public paths return stale with no new installation. Absent live sources are reported and skipped. It sorts non-live package names, rejects nonportable paths, handles host exclusions and confinement via O24, rejects a linked or non-directory managed parent, reads the target inode or absence and builds the desired record. It tries O10 first. Otherwise it runs O11 for each package in order before staging any of them. A failure stops the run with earlier cache and store changes intact. If the built-in is omitted it rebuilds the record without it and tries O12. Otherwise or on a miss it starts O21.

### O10 Reuse the whole installation
Compare the exact record text to the desired JSON, then test each selected directory and regular file by entry type without following links along those package paths. Extra entries and file modes do not enter this test. Read, hash against the lock and parse each installed manifest. An absent, unreadable or different manifest or failed tree test sends the run to O11. Other installed bytes are not hashed here. O22 can refuse. On success O24 prepares in place and the result says unchanged with no newly installed names. This route reads no store for replacement.

### O11 Find missing bytes
For each locked path in list order try O13. Retain a list of missing entries, including separate paths with equal absent digests. If empty, an ordinary registry package compares any readable matching cached version for its recorded origin with the entire locked inventory, skipping suppressed records. Disagreement stops. Git and built-in selections with no missing entries proceed directly. With missing entries use O14 for the built-in first, O15 for registry material or O18 for Git.

### O12 Reuse after omission
After acquisition for all packages, compare the reduced record and remaining files and manifests as in O10. A miss starts O21 for the remaining packages. A hit runs O22 against the original lock and prepares only the remaining installed packages. Return unchanged with the omission named. Acquired bytes remain stored in either case.

### O13 Adopt a former copy
An existing current path counts as present without reading. Otherwise read the former path and submit the bytes to O19. Success counts as present and leaves the former copy. Absence, a wrong digest or any other error counts as missing during installation. Collection uses the same sequence but distinguishes errors other than absence or digest disagreement in O34.

### O14 Fill from the device seed
For the built-in registry package with a seed, ask for the locked version. Require an unsuppressed format 3 answer with matching identity, version, count, unique paths, digests and flags. Archive checksum and sizes do not enter this comparison. Revisit every path, skip current entries and read each absent one from the seed into O19. Mismatch of the inventory or a registry error reading the version or a file sends the run to O15 with previous writes retained. A fetched digest disagreement stops naming package and path. Other unexpected errors propagate.

### O15 Try registry sources
Use the supplied ordered providers or the default only for a matching canonical origin. The command uses the recorded origin with the device source composed into its client. Before each attempt filter the original missing list again by current existence. An empty remainder succeeds. Read a matching cached answer or ask for the version and save the answer before comparing it. Suppression stops. A returned answer with a different format or archive checksum advances to the next provider. The registry client rejects an unknown format before returning an answer, and that error stops the run. Different identity, version or inventory stops. For more than half the total paths missing try O16, otherwise O17.

Unreadable answers, format errors, expired tokens, suppression and non-registry errors propagate. Other registry failures retain earlier writes and advance. Exhaustion leaves the built-in out or refuses an ordinary package with accumulated causes. No source is contacted when the provider list is empty.

### O16 Acquire an archive
Read any cached archive, hash it and discard a checksum mismatch. On a miss fetch the archive. A different download checksum sends all outstanding paths to O17. Save a matching download before unpacking. Decompress, read entries under the package root, reject links, special entries, duplicate files and layout errors, compute file digests and flags and compare the whole inventory with the version answer. Missing manifest, reported issues or inventory difference cause cache removal and failure with available path details. A read, write or removal error can itself stop the attempt. Feed matching entries for missing paths to O19 in missing-list order and pass any remainder to O17.

### O17 Acquire individual registry files
Read each remaining path at the selected version in sequence and immediately submit the response bytes to O19. A digest disagreement reports the release, path and expected and received hashes and stops. Unreadable answers, format errors, expired tokens and suppression stop the run. Other registry refusals return to O15 for the next provider. Neither undoes previous entries.

### O18 Acquire a Git selection
Obtain optional credentials, fetch the commit and compare its returned identity. The supplied client clones a missing mirror or refreshes a revision absent locally. It archives with automatic line-ending conversion off and LF selected, compares the existing export to the archive and stages another export on differences. It rechecks before discarding its stage or removing and replacing the export. The installer checks the real subfolder stays inside the export, captures files including explicitly pinned normally omitted paths, and compares the entire inventory including flags before O19 for each originally missing path. Source errors, capture issues, first difference or failed insertion stop the run. Earlier mirror, export and store changes remain.

### O19 Insert bytes
A fetch, adoption, seeding or direct library call supplies bytes, digest and optional description. Validate the digest spelling, hash the supplied bytes and reject a mismatch before checking the target. On equality an existing target is returned unread. Otherwise create the store folder, exclusively open a random temporary at mode 0600, write in a loop, sync, close, then set 0444. Check the target again. Remove the temporary if occupied, otherwise rename it into place. Return the target. Errors propagate to the calling operation and can leave a temporary. Registry and non-registry callers phrase digest failures differently.

### O20 Copy one stored entry
Given a digest, flag, destination and description, read the current path into memory and hash that buffer. On disagreement remove the current path through O35, then raise a stored-content error. If removal throws, its error escapes first. A failed read stops without this removal. On equality exclusively create the destination with those buffered bytes and set mode 0755 or 0644 according to the flag. A write or mode error can leave a created destination. The direct library operation performs no stage cleanup.

### O21 Stage a replacement
Create a random staging folder recursively in the cache. For each retained package in sorted order and each path in lock order, create parents and run O20. A stored digest error stops at that path and names the package, path and removal. After each package reread the listed staged paths into a map, reject repeated paths, validate release contents and identity, registry version and ordered public paths. This validation does not compare each reread digest to the lock. After all packages run O22, then O24, write the desired record and await the optional pre-replacement callback. The command callback notes previously recorded packages with standing files and verified manifests for reporting. Proceed to O25 without another content hash. On failure attempt O35 on staging, log cleanup failure separately and propagate the primary failure. Completed store changes remain.

### O22 Check requirements
Reuse and staging compare requests with selected source kinds, Git repository and subpath or live path, and registry requirements. Read dependencies from available manifests or locked live declarations. Check dependency presence, known version ranges and parent membership, then reverse references where dependencies are known. Missing manifest evidence contributes no outgoing requirements. Installation throws the first recorded problem before preparation. Inspection instead marks affected dependents transitively. With an engine, successful installation checks lead to linking live folders.

### O23 Prepare an existing environment on demand
A host supplies root, lock, live root and engine. O28 selects current releases or refuses. Prepare installed folders in place via O24, then check confinement if requested, write live exclusions and link live folders. Errors in the latter block are logged. Return reasons for modules left as supplied.

### O24 Run host work
Before reuse or acquisition, an engine-enabled install enumerates live playbook directories, writes exclusions for engine links and compiler history, then checks confined sources. Link exclusion failure stops a confined install and is logged otherwise. History failure is logged. Confinement also runs without an engine. After O22, individual live link failures are logged. For each retained package enumerate native playbook directories in sorted order including support entries and await host preparation for each. Record non-null reasons. A callback error during staging aborts it. During in-place preparation that error is logged and the next folder tried. Directory enumeration can throw separately. The command supplies no engine. Changes made by the host are not reversed by the callbacks here.

### O25 Authorize replacement
Check the managed parent. If absent, check current inputs before creating it and its ignore entry. Take the target writer, repeat the input check, ensure the parent and ignore entry, then compare target inode or absence to the initial observation. The input check tests root existence, disk lock version and staleness using freshly read requests and live manifests. A changed input or target gives a conflict, a writer timeout or stale-lock error gives busy, and other errors propagate. Parent creation can persist. Success proceeds synchronously to O26.

### O26 Replace and retire
Look up the old target including dangling links. If present rename it to cache trash, using a random neighbor on a cross-device error. Rename staging to target. On a cross-device error recursively copy staging beside the target preserving link spelling, remove staging, then rename the neighbor. A failure there attempts neighbor cleanup. If publication fails after moving the old target, rename the old one back. A failed restoration itself escapes and can leave the old tree aside. Successful publication leaves the new tree installed. Attempt old-tree removal and log failure without undoing publication. Return the retained names, missing live sources, omissions and preparation results.

### O27 Place public entries
After installation the command compares the disk version, then checks recorded standing packages except live and omitted ones. Conflict stops placement. A host may also request placement directly. Take the target writer separately as in O25 with O28 as the current-state read. Refuse recorded packages without a usable release. Enumerate public paths, copy skills, apply aliases, generate playbook launchers and select spec language and destination. Missing releases are reported. Placement reads installed or live material without O20. A placement error leaves the published tree standing. Commands then gather notices and report results.

### O28 Read current releases
Inspection, placement, host preparation and discovery read requests and any disk lock, compare a present lock structurally to the supplied one, check request folders and capture available live releases inside the live root. Determine staleness and read the installation record. Match each non-live record separately by serialized entry, then test directory and file types. Parse the installed manifest and use locked paths. Include releases matching identity, known version and ordered public paths, and matching live dependencies for folders. Inspection accepts stale data. The other callers refuse it. Direct record queries can return just matching names or those also standing, without manifest checks.

### O29 Inspect local bytes
For a locked manifest try an installed copy when supplied, accepting only its digest. If unavailable and given a store, read the current digest path if present, otherwise the former path. Return bytes only on equality, treating read errors and differences as unavailable. Parse the manifest when found. The direct stored-byte inquiry works for any digest. Neither inquiry adopts or removes content.

### O30 List and inspect
List and library inspection use O28 and, on current selections, O29 and O22. They report installed, missing or uninstalled packages and inspect placements. List can refresh ordinary registry notices concurrently. For a current uninstalled registry package it tests current presence or verified former bytes, compares matching cached metadata or, when bytes are missing, fresh metadata, then checks the stored manifest. Report disagreement or known unavailability. A notice refresh alone does not install anything.

### O31 Refresh withdrawal information
Listing and command completion can read a matching cached answer. With no matching fresh answer return any cached unsuppressed withdrawal. Ignore fresh suppression. For matching identity, version and checksum update changed withdrawal fields of an unsuppressed cached answer, or save a missing withdrawn record only on inventory agreement. Ignore cache write failures. Subsequent O11 and O15 can read that answer.

### O32 Seed a shipped release
A host can pick the highest staged version with a manifest. Seeding validates the folder and version and packs reread files to derive archive facts. If a readable same-checksum record and all current digest paths exist, return. Otherwise skip existing paths, reread absent entries from the folder and use O19, then save the version record. A failure can leave earlier insertions without the new record.

### O33 Serve local releases
For built-in index, search, version, file and archive requests enumerate cached records, require current paths, read contents and compare sizes, hashes, release validity, manifest and version. Skip damaged releases caught during validation. Add the optional shipped release, cached as a pending result by folder, replacing the same version. Sort by version. A file request rereads current bytes preferentially, otherwise the matching shipped path, or refuses. An archive request packs those reads. A composite source prefers an available local built-in version, otherwise asks the remote. Search merges local and remote results and can return local hits on remote failure. These reads do not repair stored entries.

### O34 Collect stored bytes
A library caller can union every selected digest from supplied locks or supply its own set. Collection returns empty for an absent store. Enumerate former entries first. Try O13 for selected names, retaining and reporting unexpected adoption failures. Remove the others including mismatches and already represented entries, then the former folder if none retained. Next list current digest-shaped names and remove unselected ones, recording removals. Finally scan temporary names and remove those modified more than an hour ago, ignoring individual temporary errors. Each phase is attempted even if a previous phase threw. An uncaught error within a loop ends that phase. Return removed current keys or throw one or aggregated errors after the phases.

### O35 Remove a path
On non-Windows hosts use forced recursive removal. On Windows inspect the entry itself, recurse into directories then remove them, unlink other entries including links, and ignore disappearance. Other failures propagate to the calling operation with earlier removals intact.

### O36 Initialize built-in inputs
A host validates the shipped manifest and version, reads existing lock and requests at a standing root and proposes a missing caret request. Where a lock exists, other requests exist, the version does not qualify or dependencies exist, only the pending request is saved. Otherwise capture and validate the folder, pack it, derive file and archive hashes and reject name conflicts before saving the request and attempting a new lock under expected absence. Lock save failure is logged. A host can also request just the selection or just the request edit.

### O37 Initialize a project
A host skips a missing root, validates an existing lock and existing requests, or writes empty public-registry requests under expected absence. A busy or changed destination returns false. Other failures propagate. No tree is built.

### O38 Edit requests independently
A library caller can replace requests, edit the document, set a request or remove one. Read the version and document, validate a standing lock, apply the edit, parse the result, check folders and save under the observed version. editRequests and setRequest return text, requests and digest. writeRequests returns only the text. Failure can stop before publication. The previous selection and installation are not regenerated here.

### O39 Discover playbooks
After O28, enumerate public playbooks with aliases and choose the first candidate module in the release path set. Return its location and version or a missing entry by exported name without running it.

### O40 Discover applets
After O28, return public applet folders and entry locations by package and full public path where the release paths contain the entry. Missing entries are omitted.

### O41 Attribute an exported skill
Package export reads a lock for attribution only when requests exist. Ignore an unreadable lock or different requests digest. Find providers by aliased public name and use a sole match for the placement warning. This read changes no selection or installed bytes.

## Identification

### I1 Root and inputs
The command searches from the current folder upward for the nearest allowed requests entry, then uses the work-tree top or starting folder. An invalid root refuses. Library calls use supplied locations. Each input lookup yields one current value or absence, or a read error. Version comparisons use content, not modification date.

### I2 Package and path
Qualified name selects zero or one mapping entry. Many packages can request one dependency. Manifest lookup takes the first exact manifest path. Parsed immutable inventories reject portable-name collisions. Inventory comparison indexes actual paths, refuses duplicates, consumes matches in expected order and reports the first mismatch or leftover. Several paths can select one digest.

### I3 Store
One digest addresses at most one current and one former entry per home. Current takes priority even when unreadable or different. Presence tests do not inspect the bytes. A directory listing returns all matching names regardless of type. Temporary removal uses prefix and age.

### I4 Release provider
Several providers can be supplied. The command's ordering helper canonicalizes and deduplicates recorded then explicitly trusted origins, with no additional trusted origins passed by the command. A malformed address becomes a refusing provider. One cached answer per serving origin, name and version qualifies only at the selected checksum. One archive location can serve multiple origins. A missing or unparseable answer is a miss.

### I5 Built-in
Multiple records can yield the same declared version. The last accepted record per version wins, followed by the shipped override. Exact version selects one or none. Exact path selects the first file or fails. Search uses the latest description or package name.

### I6 Git
One mirror per repository spelling digest, one tree per commit in the cache. Resolve revision to a commit, then use the optional real subfolder. A missing or differing export is rebuilt. The comparison covers the entry count, types, targets, lengths and file bytes, plus owner execute outside Windows.

### I7 Tree and outputs
One target and record per root. Whole-tree reuse compares exact text. Per-package queries can accept any subset of matching entries. Each staged destination uses run identifier, qualified name and path. Playbook lookup takes the first present candidate and later assignments to one exported name replace earlier ones. Applet lookup keeps separate package maps. Skill attribution accepts exactly one provider.

## Together

### T1 Target writers
O25–O27 share one synchronous target writer per root. A later entrant waits up to one second, then reports busy on timeout or stale-lock error. On entry it repeats its own current-state read. Swap and placement release between operations. Different roots use different writers.

### T2 Input writers
O2–O8 and O36–O38 use independent per-input versioned writes or removals except for an O7 save without an expected version, which bypasses the writer. Writes prepare a temporary first. Removals use none. Each input writer waits up to one second and rechecks version and ownership before changing a path. Conflict or busy stops that change. No single writer covers both inputs, the installed tree and the store.

### T3 Shared content
O11, O13–O21, O29 and O32–O35 share digest paths without a store writer. Presence check, former read, hashing, temporary creation, second existence check, rename, copy read and removal are separate. Another process can change the named entry between them. O20 writes the buffer already read and removes by path on disagreement. O34 uses its supplied selection throughout.

### T4 Reads before protection
O9–O12 and O21–O24 read or prepare before O25. O25 can also check and create the parent before acquiring the writer. O27 first reads version and standing names outside the writer. Input writers remain independent during the protected reads.

### T5 Repeated install
Two O9 runs can see the same prior inode and stage separately. After one swaps, the later O25 compares against its own prior inode even for the same selection. A changed identity refuses replacement and triggers stage cleanup. A run starting with the new tree can instead finish via O10. Neither reuse route takes the writer.

### T6 Unprotected readers and host work
O23, O24 and O28–O30, O39–O41 can see the same installed paths during another swap or preparation. When the managed parent is absent, O27 reads current packages before taking the writer and again under it. With the parent present that read runs only under the writer. The two renames in O26 are separate. The direct O7 save without an expected version bypasses the input writer.

### T7 Indirect access
O3 and O6 can reach O33 during resolution, O14 and O15 through the same device source and O30 through O29. O13, O14, O16–O18 and O32 all reach O19. O34 reaches O13 and O35 independently of installation. O1–O4 can reach O31 after placement. These routes add no shared exclusion for content, version answers, archives or Git exports.

### T8 Repeated writes and collection
Two O19 calls can both observe absence and build separate temporaries. A later presence check can discard one, or both can reach rename. Two O34 calls can enumerate the same names. An O34 run takes no ownership test on a temporary beyond its age. Another O15, O16, O18 or O31 can read or change the same cache entry during acquisition.

## Relied on

### R1 Hashing and buffers
The Node runtime requirement and digest definition are in package.json and capture.ts. O6–O7, O16 and O18–O20, O29 and O32–O33 use SHA-256 over the supplied bytes, with lowercase hexadecimal output. This is the same selection on all hosts. No runtime implementation or independent promise about mutable caller buffers was found. O19 hashes before writing the supplied array. O20 uses a locally read buffer. Presence tests and reuse of non-manifest files bypass hashing.

### R2 Storage and identifiers
Node filesystem and random UUID calls in store.ts, install.ts, git-source.ts and files.ts supply exclusive creation, reads, synchronization, path replacement, copying and distinct temporary names. No underlying filesystem or UUID guarantee was found here. O19 and O20 request exclusive file creation. O21 creates directories recursively. O26 uses separate renames on one device and a recursive copy then rename across devices. O7 syncs the parent outside Windows. O19 syncs file data before changing mode. O20 and O26 request no such sync. Windows removal uses entry-by-entry unlinking and Git export comparison omits execute mode there. Actual permissions, persistence after interruption and other writers' access to staged paths are outside these calls.

### R3 Writer service
package.json pins @openclaw/fs-safe 0.26.13. install-record.ts and files.ts request synchronous exclusion and removal of unchanged stale records. No dependency implementation was found here. For T1 the callback preserves a writer marked held by this process, permits immediate takeover of an unheld self record or missing local process, otherwise uses modification age over ten minutes for identified writers and thirty seconds for incomplete ones. For T2 it uses creation time or modification time, ten minutes for unknown or foreign holders, boot and process start estimates and missing local processes. It requests ownership verification before replacement or deletion. These settings use the host clock, hostname, process IDs and process probes on all platforms. They do not coordinate T3 or outside writers.

### R4 Source services
registry.ts, registries.ts, git-source.ts and builtins.ts define the client interfaces and choices for O6 and O11–O18. The remote client returns parsed metadata and response byte arrays. Git supplies a commit and archive, the local built-in can serve from stored or shipped bytes, and callers can supply other clients and credentials. The code compares the returned values at the steps above. No external service, repository, credential provider or availability guarantee was found in the snapshot. A fully present selection skips source acquisition.

### R5 Host and caller
index.ts and install.ts expose direct operations and accept the selection, expected version, roots, store, cache, optional callbacks and clients separately. The command constructs those inputs from its reads and supplies a reporting callback. Library callers can supply an engine, a null live root, confinement or another provider order. No implementation of the consuming host's preparation, agreement between independently supplied inputs, isolation of caller-owned objects or exclusion of outside filesystem writers was established here. O24 delegates module changes. O21 and O26 do not recompute file digests after host work.

## Where read

Paths below use E for src/lib/environment, C for src/commands and F for src/lib/files.ts, relative to the supplied project root. Rule text read in specs/packages/environments.md lines 104–116 and 233–239.

- H1 — C/environment.ts 82–109,318–338,364–385, E/install.ts 100–141, F 311–325.
- H2 — E/lock.ts 45–177,198–230.
- H3 — E/registry.ts 145–217, E/install.ts 210–303, E/git-source.ts 151–201, E/builtins.ts 38–48.
- H4 — E/store.ts 28–90,147–195.
- H5 — E/install-record.ts 92–163, E/install.ts 143–159,639–776, E/layout.ts 18–35.
- H6 — E/install-record.ts 17–77, F 247–306.
- O1 — src/cli.ts 11–26, C/install.ts 20–54, C/settle.ts 390–410,511–581.
- O2 — C/update.ts 20–56, C/environment.ts 364–385, C/settle.ts 390–410.
- O3 — C/add.ts 30–35,40–119, C/settle.ts 390–405,480–490, C/versions.ts 121, E/requests.ts 486–505.
- O4 — src/cli.ts 26, C/remove.ts 17–43, C/add.ts 30–35, E/requests.ts 486–505.
- O5 — E/reformat.ts 20–88, C/update.ts 20–49.
- O6 — E/resolve.ts 159–253,282–363,452–614, C/settle.ts 438–523.
- O7 — E/lock.ts 62–177,230, E/format.ts 144–176, E/release.ts 135–163, F 311–342,404–435.
- O8 — C/settle.ts 347–384,414–437,495–509,552–573, F 353–364.
- O9 — E/install.ts 597–693, E/lock.ts 198–229, E/layout.ts 50–55.
- O10 — E/install.ts 643–669, E/install-record.ts 116–163, E/requirements.ts 16–28.
- O11 — E/install.ts 326–386,439–447.
- O12 — E/install.ts 186–188,680–691.
- O13 — E/store.ts 98–113,179–195.
- O14 — E/install.ts 342–345,393–407, E/builtins.ts 240–255.
- O15 — E/install.ts 234–247,274–284,348–369,411–447,478–515, C/environment.ts 529–564, E/registries.ts 21–49.
- O16 — E/install.ts 289–303,490–513, E/archive.ts 50–89.
- O17 — E/install.ts 308–321,514–516, E/registry.ts 373–387.
- O18 — E/install.ts 370–385, E/git-source.ts 93–117,151–201, E/capture.ts 75–123.
- O19 — E/store.ts 21–26,52–59,72–91, E/install.ts 308–321.
- O20 — E/store.ts 126–137, E/install.ts 702–710.
- O21 — E/install.ts 449–473,693–730, E/release.ts 90–122,135–163, C/settle.ts 528–538.
- O22 — E/requirements.ts 33–101, E/install.ts 643–661,714–715.
- O23 — E/install.ts 779–823.
- O24 — E/install.ts 92–98,518–607,628–648,663–668,714–717, C/settle.ts 528–551.
- O25 — E/install.ts 194–208,718–729, E/install-record.ts 33–78, E/layout.ts 50–76.
- O26 — E/install.ts 730–777.
- O27 — C/settle.ts 555–581, E/exports.ts 1295–1355, E/install-record.ts 50–78.
- O28 — E/current.ts 37–95, E/install-record.ts 126–191.
- O29 — E/requirements.ts 16–28, E/store.ts 63–69, E/install.ts 460–463.
- O30 — C/list.ts 55–136, E/exports.ts 1246–1292.
- O31 — E/install.ts 249–270, C/list.ts 88–136, C/settle.ts 575–581.
- O32 — E/builtins.ts 52–99.
- O33 — E/builtins.ts 115–230,379–420, C/search.ts 20.
- O34 — E/store.ts 29–37,115–119,147–196.
- O35 — F 445–453,514–530.
- O36 — E/builtins.ts 258–346.
- O37 — E/builtins.ts 355–374.
- O38 — E/requests.ts 447–505.
- O39 — E/exports.ts 1456–1472.
- O40 — E/exports.ts 1482–1496.
- O41 — C/export.ts 268–284.
- I1 — C/environment.ts 82–109,318–338, F 311–325.
- I2 — E/lock.ts 125–165, E/format.ts 144–176, E/install.ts 421–436, E/requirements.ts 16–28.
- I3 — E/store.ts 45–69,105–119,147–195.
- I4 — E/registries.ts 21–49, E/install.ts 217–247,411–417, C/environment.ts 559–564.
- I5 — E/builtins.ts 126–171,220–228.
- I6 — E/git-source.ts 93–117,151–201, E/install.ts 370–384.
- I7 — E/install-record.ts 102–191, E/install.ts 693–721, E/exports.ts 1456–1496, C/export.ts 274–284.
- T1 — E/install-record.ts 17–78, E/install.ts 718–722, E/exports.ts 1295–1305.
- T2 — F 247–306,353–364,404–435, C/settle.ts 420–434,495–508.
- T3 — E/store.ts 57–195, E/install.ts 326–386,693–712.
- T4 — E/install.ts 610–722, E/install-record.ts 50–71, C/settle.ts 562–571.
- T5 — E/install.ts 639–669,683–729.
- T6 — E/install.ts 531–548,734–777,801–823, E/current.ts 55–95, E/lock.ts 173–177, F 420–426.
- T7 — E/builtins.ts 126–170,379–420, E/install.ts 308–407,478–515, E/store.ts 105–112,179–195, C/settle.ts 575.
- T8 — E/store.ts 72–91,147–172, E/install.ts 274–303, E/git-source.ts 151–197.
- R1 — package.json 84–98, E/capture.ts 12–15, E/store.ts 63–90,126–137.
- R2 — E/store.ts 72–90,126–137, E/install.ts 693–721,734–776, E/git-source.ts 93–117, F 404–435,450–453,514–530.
- R3 — package.json 97–98, E/install-record.ts 9–77, F 247–306.
- R4 — E/registry.ts 145–217,373–387, E/registries.ts 21–49, E/git-source.ts 151–201, E/builtins.ts 379–420.
- R5 — package.json 24–26, E/index.ts 25–64, E/install.ts 92–141,610–622,714–722, C/settle.ts 528–551.

I could not follow external library internals, runtime and filesystem guarantees, remote services, the consuming application's startup, engine callbacks, scheduling of collection or selection of locks by that application. I found no command invoking collection or direct shipped-release seeding. I did not trace downstream use of placed copies, every placement destination, the full dependency search, credential handling or external edits. I did not search project history, guards, other accounts or outside documentation, or run the program.
