<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Publication selection
Each command has a working directory, project root, optional package argument, optional registry override and dry-run flag. A package key is exactly two parts separated by a slash. Each part has 1–64 lowercase ASCII letters or digits with optional single internal hyphens between groups. The selected key, resolved folder and registry stay with that invocation. A library caller can instead give a folder alone, a folder and an org/license pair, or an independent key, version and archive.

### H2 Project requests
One project has absent or present request text, its byte digest, format 2, optional language and registry and a mapping keyed by full package name. Only a local path request supplies a publication folder. Registry and source-control requests leave the conventional folder selection in place. The separate resolution lock contributes neither name nor version to publication.

### H3 Working release
A folder holds entries by relative path. A reading records directories, issues and each included file's bytes, byte count, SHA-256 and owner execute bit. The root manifest holds numeric format 3, org, short name, full version, public entry paths, dependency requirements and optional description, license, repository, language and extensions. The original spec and translations use the short name. Skills, playbooks and applets have their own entry names. The manifest identity and the folder's selected identity are separate values.

### H4 Prepared release
Each preparation has its own source manifest, captured bytes, optional supplied org and license, copied files, compressed tar bytes, unpacked manifest and unpacked inventory. Paths inside the archive start with the short package name. The archive checksum covers the compressed bytes. A command also retains the unedited capture for warnings. A library result exposes byte arrays to its caller.

### H5 Registry and account
An origin identifies a command's registry client and sign-in. Display name or host labels it. A sign-in can be absent or hold an access and refresh pair with expiration. A request can carry a bearer and a refusal action for that pair. Account org entries hold name, path, role and optional provider. Index entries supply versions, format and withdrawal or suppression status for advice.

### H6 Upload and reply
Each send has a registry, full key, version, byte array, length and request body. A success receipt has org, short name, version and checksum. Other replies can carry status, code, message and issue details. The client keeps no local published-release record.

### H7 Test registry
Each test server keeps grants by reader, scripted replies and failures, request history and releases by full key then version. A release holds manifest, inventory, content, archive, digest, creation and publication times, withdrawal and suppression flags and optional withdrawal reason. Uploaded archives also have a disk location by org, short name and version.

## Operations

### O1 Start a command
Parse zero or one positional argument and the registry and dry-run options. Reject misuse or an invalid override. Find the root, read home settings, then read and parse H2 once. Missing requests give an empty selection context. Unreadable, legacy or invalid input stops here. Use the override, otherwise the project registry, otherwise https://spex.sublang.ai. Continue through O2, O3 or O4. No project write.

### O2 Publish by name
Take the valid argument verbatim. Look up its path in H2, otherwise use the development area under the org and short name. Resolve against the root. Refuse the root itself, lexical escape, managed installation area by spelling or resolved location, or absent/non-directory target. Keep that path for O5 and any later O9. No search for another folder on failure.

### O3 Publish without an argument
List sorted non-hidden directories two levels deep in the development area. Directory listing failures give empty lists. Keep valid keys with a regular root manifest by entry inspection. Other inspection errors can stop the command. Refuse several with their names. For zero, list available path requests or give export guidance. Pass the sole key through O2, including its path lookup.

### O4 Interpret a versioned name or folder argument
For a recognizable version suffix look up the unversioned key's selected folder. Otherwise resolve the argument from the working directory. Only read a regular manifest for a non-root, contained, unmanaged project folder, testing containment also by resolved location. Ignore read or parse failure for the hint. Compare selected and supplied locations when a key is available. Report a name, version or path hint or generic syntax refusal. Always stop without publication.

### O5 Read a publication folder
For each command's first reading, O9, or O15, inspect the root as a directory. List each directory in byte order, inspect each entry, record links and special entries as issues, skip version-control and dependency directories, desktop metadata and designated generated playbook outputs. Read regular files separately, omitting marked machine records after reading. Record H3 and sort the inventory. An I/O error stops the read.

Parse the captured root manifest as UTF-8 YAML with unique keys and core tags. Reject missing or malformed mappings, unresolved tags, alias conversion failures and cycles. Resolvable noncyclic aliases can be accepted. Validate format, both name parts, version including the 256-byte publication limit, fields, dependencies and public entries. Check portable paths, spec names, citations and translation identities, skill names, playbook and applet entries and presence of public entries. A failed field parse gives issues. With a parsed manifest, layout errors carry its full key. Return the reading on success. No expected key is passed into this read by the publication paths.

### O6 Compare the first identity
After O2 and O5 compare the joined manifest org and short name exactly with H1. A different key, including one carried by a layout error, goes to O7. Other errors stop with their cause. Require both description and license to be nonempty after trimming, reporting missing fields together. Obtain the registry label and probe the sign-in through O17. A null result stops a real publication. A thrown probe is converted to an empty string and counts as signed in. For a signed-in run ask for orgs through O18 before proceeding. No archive has been sent.

### O7 Explain a different identity
For either command reading, find the held key's requested or conventional folder. If it is a different sibling, inspect that directory and read its regular manifest for format 2 and the same held key. Read failures count as no match. A match produces migration guidance. Otherwise compare the differing fields, inspect spec presence and consult request occupancy or destination availability for the hint. Refuse with both identities. Nothing is moved, edited or sent.

### O8 Preview at the command line
After O6 announce the first identity, version and registry. Report skill warnings from that reading. Run O19 if signed in, otherwise report unchecked rights. Print paths, sizes, count and total. End without O9, archive checksum or upload. Earlier account actions remain effective.

### O9 Capture for packaging
Start a fresh O5 at the retained path, including when O6 already read it. After the walk, reopen each recorded path in sorted order and compare the new SHA-256 with its recorded digest. A read error or difference stops at that path. This pass neither relists directories nor compares modes. Copy the first bytes of this walk for each path. If supplied, read the license, require a nonempty trimmed line without CR or LF and apply O10 to the copy. Run O11 then O12. Reject any issue, absent manifest or missing description or license. Compare file count and every copied path's digest and execute flag with the unpacked inventory. Refuse a difference. Return H4. No source or project changes on any exit.

### O10 Apply publication fields
A caller or O9 supplies bytes and values. Verify UTF-8 round trip and parse a unique-key YAML mapping. Visit org then license. Leave equal values as written. Replace a different plain or quoted single-line scalar without anchor or tag using a JSON string. Insert missing fields before the first block key at its indentation, preserving an initial byte-order mark and using the first line ending or LF. Refuse unsupported ranges, values or insertion positions. Apply edits from the end, parse again and require deep equality with the original mapping with those two values assigned. Return new bytes or fail without editing the input. A standalone edit does not run O5 or O9's license test. O9 already requires a valid source org.

### O11 Pack supplied bytes
Given a short root name and path, mode and byte entries, sort by path bytes, prefix the root, use modes 0755 or 0644, encode long paths with extended headers, then gzip the tar. Return bytes or propagate a packing error. No manifest lookup or send.

### O12 Inspect an archive
Given bytes and a short root name, decompress and read tar entries. Return an archive issue on decoding failure. Skip directories under the root, report outside paths, links, special entries and duplicate file paths. Retain the first file at each path. Compute sizes, hashes and execute flags, sort and check paths. Require the root manifest and validate the retained contents with ordinary release parsing, without an expected full key or publication mode. Return manifest or null, issues, files and bytes. No send.

### O13 Prepare for a library caller
Given a folder and optionally an org and license, run O9. Return source and unpacked manifests, unpacked inventory and archive or propagate failure. There is no requested full key argument, registry call or automatic upload of this result.

### O14 Pack from a folder list
Given a folder, manifest and list, synchronously read each listed path afresh and use the listed execute flags and given manifest's short name in O11. Return the archive or stop on error. No comparison with the listed digests, reparse or send.

### O15 Inspect a publishable folder
A library caller supplies a directory. Run O5 once and require description and license to be nonempty after trimming. Return manifest and inventory or fail. No second pass or send.

### O16 Publish from the command line
After O6 obtain the combined registry and run O9 without supplied fields. Route a different layout-error key to O7. Compare the unpacked manifest's joined key to H1 again and stop through O7 on inequality. Other capture errors stop here. Announce the unpacked version, report warnings from the second capture and run O19 with its manifest. Pass H1's key, the unpacked version and the prepared archive through O21. Report refusal on failure or print the registry page using the first matched key on success. There is no comparison of the two versions or reread after advice. Local release, requests and resolution lock stay as found by this command.

### O17 Obtain a grant
For a command probe or each authenticated client request, look up the origin's stored sign-in. Return null if absent. Read the current pair again. Near expiry join a pending refresh or take the refresh lock, reread and use a sufficiently fresh replacement or exchange and conditionally replace the pair. Reauthentication can clear that sign-in and yield null. Other failures propagate. Return the access value with a refusal action bound to the pair used. On invalid or revoked token or required reauthentication, conditionally sign out that pair under protection. A changed pair remains and the action reports a change. No package key changes.

### O18 Read publishing rights
Split the first matched key. Request the account's orgs with a 30-second timeout via O24. Require a readable list of well-shaped entries. Preserve authentication refusals, report other unavailable answers or timeout, and refuse if no name equals the org. A match allows the command to continue. No reservation is created.

### O19 Read publication advice
Take dependency keys and prepend the release key if the version has build metadata. With no keys return. Otherwise use a shared three-second signal, requesting each index through O24 in sequence. Warn about equal precedence under a different version, unavailable or missing dependencies or lack of a compatible unsuppressed format 3 version, allowing withdrawn versions for exact requirements. Lookup errors become warnings. Return without changing the key or archive.

### O20 Publish a library folder
Given a registry and directory, run O13 without overrides. Derive both key parts and version from the unpacked manifest and await the supplied registry's publication with that archive. Return key, version and the archive digest calculated after that call. Propagate preparation or registry failure. No project selection, org-list lookup or independent requested key.

### O21 Publish through a combined registry
Forward the given key, version and archive to the remote publisher, including for a key also served locally. Return its completion or failure.

### O22 Publish through the built-in source alone
Reject the given name as forbidden. No remote call or local change.

### O23 Publish through an unavailable registry placeholder
Reject the given key as unavailable for the recorded address. No request or release change.

### O24 Make a registry request
Build headers, obtain the configured grant if any and attach a bearer when present. A provider error stops before transport. Invoke the configured transport with manual redirects. A transport error reports unavailable. Accept 200 for reads and 201 for PUT. Parse other answers against known status/code combinations, message and optional issue details. Report malformed answers as protocol errors. Invoke the applicable refusal action before returning a sign-in error. There is no automatic repeat of the PUT. A failed response does not establish remote storage state.

### O25 Upload through the HTTP client
A caller, O20 or O21 supplies a key, version and bytes separately. Validate and split the key. Construct the package route from its parts and encoded version. Set gzip type, byte length and identity response encoding. Use the array directly through 64 KiB, otherwise stream views of at most 64 KiB, pausing 100 ms after the first nonfinal chunk and yielding between later chunks. Send one PUT via O24. This entry does not open the archive or look up its manifest. Parse the 201 JSON and compare org, short name, version and SHA-256 of the supplied array at reply time. Return on equality. Report invalid receipt, permission, duplicate version, size, artifact or other request error otherwise. No remote undo follows.

### O26 Create a development package
Export takes a key and spec or skill inputs. Inspect the conventional destination and its parents. For an absent or empty target, build a format 3 manifest with the given key, version 0.1.0, description, license, public entries and optional language. Validate the proposed contents against the key and require a description. Stage the pieces, recheck destination identity and emptiness, and rename the whole folder into place. Windows removes an existing empty target first and attempts to recreate it if placement fails. On handled failure clean up staging and attempt to remove newly made empty parents. No upload.

### O27 Refresh a development package
For a populated export target read its regular manifest and compare its key to the command. Refuse missing, invalid or different identity. Capture the folder and compare manifest text. Merge proposed pieces, retaining identity and version and editing the public list and possibly language for added entries. Validate the merged release, stage pieces and recapture to compare directories, issues, hashes and execute flags. Refuse changes before swapping. Move each old piece aside then move its replacement in. On a failed move attempt to restore that piece. Earlier replacements remain. Remove staging on completion or handled failure.

### O28 Migrate a release
A command or library caller names source and new destination. Reject an existing or nested target or invalid source. Capture format 2, convert paths and public entries and write a new in-memory format 3 manifest retaining org and name. Validate against the old key. Stage the copy, writing the manifest last. On Windows test absence again before rename. On POSIX claim an empty directory then rename over it. On failure attempt cleanup of staging and the owned empty claim. Return the conversion report on success. Source and requests remain in place.

### O29 Replace project requests
A library caller supplies the whole mapping. Validate it, then use O30 to synchronize the document while retaining the ignored legacy space setting. Return the saved text or propagate refusal.

### O30 Edit project requests
Read current bytes and version, make an editable document and parse any existing resolution lock. Apply the supplied edit, parse the candidate, check folders and save under the version read. Return parsed requests, text and digest. Parse, validation, busy or version errors before replacement leave the target untouched by this save. A directory sync failure after replacement leaves the replacement in place.

### O31 Set one request
Validate the new request for the given key and pass the change to O30. A saved path becomes available to later O2 calls. Other request kinds select the conventional location. Failure follows O30 or stops at validation.

### O32 Delete one request
A library caller supplies a key and null. Apply the deletion through O30. On success the key has no path selection. The development folder remains.

### O33 Add by command
Read project inputs, form a request from the name and version or local path, inspect a selected local release, then propose the change to O35. Invalid inputs or folder refusal end before saving. Print the settlement outcome when present and return no value.

### O34 Remove by command
Read the named direct request and resolution lock. Refuse a version argument, absent project or absent direct request, consulting dependency parents for guidance. Otherwise pass deletion to O35. No development folder deletion is requested.

### O35 Save a resolved change
Build candidate text from prior requests and the edit. Read the lock and resolve before writing. Stop on failed resolution or changed inputs. Recheck inputs, save changed requests under their prior version, then recheck and save changed resolution data separately. Continue to installation. For recognized write failures attempt restoration only for inputs whose recorded written version differs from the prior version, using the recorded version and deleting newly created inputs. A directory sync can fail after replacement but before the written version is recorded. Restoration may itself fail or report a later change. Already installed contents can remain.

### O36 Convert an empty environment
Read unlinked requests and optional lock. Skip absent requests or already current inputs. Require format 1 or 2 and an empty packages mapping for requests and any existing lock, without fully validating the old lock. Prepare format 2 request text, parse it and skip conversion if invalid. Prepare empty resolution data. Compare the lock version, save changed requests, compare the resulting request version and write the changed lock. A failed lock write triggers attempted restoration of changed requests. A failed restoration reports both errors. No package key is added.

### O37 Receive a test upload
Record the request. Scripted failures or replies can end it before normal handling. Look up grants, validate route identity, org existence and access, then await the body. Reject oversized bodies or occupied versions. Run O12, compare both parts and version against the route and require publication fields. Reject issues before insertion. Insert H7 in memory, retaining the package's first creation time. Create the destination, write the archive and send a 201 receipt. A later storage error can return 500 with the in-memory insertion retained.

### O38 Reload test releases
At test server startup enumerate org, package and version directories. Read each present archive and run O12 and identity comparison without publication field requirements. For a non-3 integer format with string identity and version, allow opaque metadata while retaining structural issues. Insert accepted releases with fresh times and flags. Returned issues skip insertion. Uncaught disk errors interrupt startup.

### O39 Seed a test release
A test supplies a name, version and archive. Take the first two slash-separated parts, require both and a valid version, then use O38's storage rules. Report issues or set the in-memory version, replacing an existing entry. No disk write.

### O40 Withdraw a test release
Look up the exact key and version. Throw if missing, otherwise set the withdrawal flag and reason in memory. The version stays occupied.

### O41 Suppress a test release
Look up the exact key and version. Throw if missing, otherwise set suppression in memory. The version stays occupied.

### O42 Read a release synchronously
Given a folder and optional expected key, walk synchronously retaining file bytes, then validate ordinary release contents including that key when supplied. Return the manifest or throw. No publication fields or upload requested.

### O43 Read a release asynchronously
Given a folder and optional expected key, walk as in O5 with ordinary validation and the optional identity comparison. Return manifest and inventory or throw. No packaging.

### O44 List release files
Walk a supplied folder without retaining content after hashing. Return inventory and walk issues or propagate I/O failure. No manifest comparison or send.

## Identification

### I1 Project and selection
O1 takes the nearest eligible ancestor with project requests, otherwise the work tree root or working directory. An ineligible selected root is refused. There is at most one request document at that location. Publication path lookups and individual request changes use an exact full key in the mapping. O29 replaces the mapping, O30 edits the document and O36 converts empty documents. Missing keys have no path. O3 can find zero, one or many candidates and selects only a singleton.

### I2 Folder identity
O2, O4–O7, O9, O14–O16, O26–O28 and O42–O44 use the specified location and relative names. Each lookup yields one current entry or absence/error. Different paths can resolve to one location. O7 considers only the held key's selected sibling. O5 and O12 take the root manifest alone. Missing or duplicate YAML keys required for identity prevent a valid reading.

### I3 Snapshot identity
O9–O13 and O20 use one inventory entry per exact relative path. O10 seeks the first matching scalar key for each field after unique-key parsing. O12 reports repeated paths and retains the first. O9 compares every copied entry to one unpacked entry. O16 uses the entire joined key, O20 derives it, and O25 uses only the caller's key for routing.

### I4 Account and advice
O6 and O17–O19 use one client per canonical origin within a command. A grant may be absent. Any of zero or more org entries with the exact name suffices, irrespective of role or path. O19 requires the returned index key to match, rejects repeated versions, takes the first different equal-precedence version for a warning and accepts any qualifying dependency version.

### I5 Destination and receipt
O21–O25 use the selected source or client URL. O25 addresses one org, short name and encoded version and compares one reply to all three and the checksum. O37 takes the first defined grant list among reader identities. O37–O41 use one exact version per package key per test server. Absence permits insertion, existing entries block upload even when withdrawn or suppressed. O39 can replace one.

## Together

### T1 Shared development folder
O2–O9, O13–O16, O20, O26–O28, O33 and O42–O44 take no shared publication lock. Directory listings, entry inspection, byte reads and later comparisons are separate. A writer can act between any of them. A second command starts its own selection and readings.

### T2 Reading before upload
O6 precedes O18 and O16. O8 uses only the earlier reading. O16 starts over at the same path after rights lookup. O9 compares each file separately to its own first read. Once copied, later folder writes during O19 or O25 do not change those bytes. O14 reads anew from a supplied list.

### T3 Writers and indirect changes
O26 and O28 place staged directories. O27 compares before the first swap and exposes successive replacements. None excludes another exporter, migration, editor or reader. O3 can discover a newly placed folder. O7 can read a sibling while its own contents change.

### T4 Project edits
O29–O36 read before taking per-target write protection. Cooperating versioned replacements wait for the writer or report busy, then compare the current digest or absence to the expected value under the lock. Requests and resolution data are separate replacements. O1 reads without that lock. O2 and O16 keep the selection from that read through later edits or restoration.

### T5 Account changes
O6, O18, O19 and O25 reach O17 separately through the command client. Refresh can be shared within a client and protected during exchange. Reads before refresh and the later HTTP requests are outside that protection. A refusal acts on the pair presented. No single account lock spans rights lookup and upload.

### T6 Shared bytes
O9–O13 and O16 work on per-call data. O13 exposes the result. O20 and O21 hand the array to another party. Direct O25 callers can retain the same array across grant lookup, stream pulls and receipt comparison. O25 takes no byte-array lock or separate full archive copy. O10 reads supplied values during preparation after the folder reads.

### T7 Repeated sends
O16, O20, O21 and O25 may overlap for the same destination. O22 and O23 stop locally. O37 awaits the body before testing occupancy. Within one test server there is no await between that test and insertion. The later handler sees an occupied version. O38 precedes listening. O39–O41 directly change in-memory entries and can run while a body is pending. Separate servers share no in-memory protection.

## Relied on

### R1 Filesystem and runtime
Sources are package.json lines 83–98, capture.ts lines 75–135, archive.ts lines 176–190, export.ts lines 501–545 and migrate.ts lines 65–135. Node 22.15 or later supplies path resolution, directory listing, entry metadata, reads and rename. O5 requests no-follow on opening the final component where supported and uses zero for that flag otherwise. O9's comparison reads, O14 and O42 use ordinary opens. O26 and O28 distinguish Windows and POSIX placement as described above. No runtime documentation in the snapshot establishes a common point in time for multiple reads, stable parent directories or exclusion of outside writers.

### R2 Parsing and text conversion
Sources are package.json lines 83–98, yaml.ts lines 8–74, release.ts lines 23–40 and archive.ts lines 107–160. The configured YAML dependency is ^2.8.0. O5 requests core schema without known-tag expansion and rejects unresolved tags. O10 and O12 use ordinary parser defaults with unique keys. O10 relies on scalar ranges, conversion to runtime values, JSON quoting and deep comparison. No independent parser documentation was found here establishing identical interpretation by another registry.

### R3 Archive and digest
Sources are capture.ts lines 12–18, tar.ts lines 106–123 and 228–234 and archive.ts lines 22–85 and 176–219. O9, O11, O12, O20, O25 and O37 use Node byte buffers, synchronous gzip at level 9 and decompression where applicable, and SHA-256 in hexadecimal for content comparisons. Digest comparisons cover bytes at the time hashed. Modes are compared separately in O9's archive check. The second folder pass covers previously recorded paths only. No other digest configuration or runtime guarantee about mutable caller arrays was found.

### R4 Library callers and transport
Sources are index.ts lines 9–29 and 46–64, registry.ts lines 110–117, 234–278 and 297–325 and archive.ts lines 170–219. The registry interface takes key, version and bytes as independent arguments and returns asynchronous completion. O13 leaves any later pairing to the caller. O20 and O21 rely on the supplied publisher. O25 uses the runtime transport or an injected one with manual redirect handling. No interface promise binds an arbitrary publisher or transport to inspect the manifest, preserve the array or persist a release.

### R5 Registry service
Sources are instance.ts lines 84–110, requests.ts lines 294–301, registry.ts lines 325–355 and 392–463 and standin-registry.ts lines 431–449. Commands use HTTPS or loopback HTTP with a canonical origin. A directly constructed client strips trailing slashes. O18 relies on the account list at read time. O25 uses the receipt as the service's statement of identity and digest. O37 defines the test service's comparison after receipt of the body. Scripted answers bypass that handling. No production storage, duplicate arbitration or rollback implementation was found.

### R6 Sign-in and time
Sources are environment.ts lines 495–557, git-host.ts lines 867–889 and 964–1034, publish.ts lines 110–141 and registry.ts lines 429–463. The command relies on the per-origin credential provider, expiry clock, refresh coordination and service answers for O17. O18 races its list read against a timer. O19 shares an abort signal across lookups. These timers do not cover O25. Library clients can supply a different grant provider, a string, a pair-specific refusal action or no grant. No promise was found that successive calls present one account.

### R7 Cooperating project writers
Sources are files.ts lines 278–300, 311–325 and 404–435 and requests.ts lines 447–483. O29–O36 rely on per-target lock acquisition, stale-lock recovery, version comparison and rename. The writer syncs the temporary file and also the parent directory outside Windows. An external editor, O1 and the development folder operations do not participate. No independent lock implementation documentation was available in the snapshot.

## Where read

All paths below start at /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/ . Line ranges are inclusive.

- H1 — `src/commands/publish.ts:143–166`, `src/lib/environment/format.ts:90–105`, `src/lib/environment/archive.ts:90,170–219`
- H2 — `src/lib/environment/requests.ts:234–276,294–301`, `src/commands/environment.ts:154–157,332–340`
- H3 — `src/lib/environment/capture.ts:75–135`, `src/lib/environment/format.ts:210–316`, `src/lib/environment/release.ts:135–224`
- H4 — `src/lib/environment/archive.ts:42–86,176–210`
- H5 — `src/commands/environment.ts:387–395,495–557`, `src/lib/environment/registry.ts:52–69,98–106,234–244`
- H6 — `src/lib/environment/registry.ts:252–264,392–419`
- H7 — `src/testing/standin-registry.ts:197–211,224–253,431–449`

- O1 — `src/cli.ts:15–26`, `src/commands/publish.ts:143–154`, `src/commands/auth-target.ts:19–25`, `src/commands/environment.ts:85–106,318–340`, `src/lib/environment/requests.ts:234–276,294–301`
- O2 — `src/commands/publish.ts:77,156–167`, `src/commands/environment.ts:154–157,568–569`, `src/lib/environment/source-path.ts:11–35`
- O3 — `src/commands/publish.ts:38–54,67–76`
- O4 — `src/commands/publish.ts:56–65,78–90`
- O5 — `src/lib/environment/capture.ts:12–135`, `src/lib/environment/release.ts:23–121,135–224,254–259`, `src/lib/environment/yaml.ts:8–74`, `src/lib/environment/format.ts:210–316`
- O6 — `src/commands/publish.ts:178–203`, `src/lib/environment/archive.ts:222–226`
- O7 — `src/commands/publish.ts:95–106,169–180`, `src/commands/environment.ts:345–360`
- O8 — `src/commands/publish.ts:205–220`
- O9 — `src/lib/environment/archive.ts:176–210`
- O10 — `src/lib/environment/archive.ts:107–161`
- O11 — `src/lib/environment/archive.ts:22–31`, `src/lib/environment/tar.ts:106–123,228–230`
- O12 — `src/lib/environment/archive.ts:49–86`, `src/lib/environment/release.ts:90–121`, `src/lib/environment/tar.ts:232–234`
- O13 — `src/lib/environment/archive.ts:170–172`, `src/lib/environment/index.ts:46–49`
- O14 — `src/lib/environment/archive.ts:33–40`
- O15 — `src/lib/environment/archive.ts:228–234`
- O16 — `src/commands/publish.ts:221–243`, `src/commands/environment.ts:414–425`
- O17 — `src/commands/environment.ts:495–523`, `src/lib/git-host.ts:867–889,964–969,1003–1034`, `src/lib/environment/registry.ts:230,342–349`
- O18 — `src/lib/environment/registry.ts:429–463`
- O19 — `src/commands/publish.ts:110–141`, `src/lib/environment/registry.ts:145–171,368–371`
- O20 — `src/lib/environment/archive.ts:213–220`
- O21 — `src/lib/environment/builtins.ts:379–406`
- O22 — `src/lib/environment/builtins.ts:217–219`
- O23 — `src/lib/environment/registries.ts:38–49`
- O24 — `src/lib/environment/registry.ts:297–357`
- O25 — `src/lib/environment/registry.ts:128–131,252–278,392–419`
- O26 — `src/commands/export.ts:531–546,569–593,677–686,711–720,737–764`
- O27 — `src/commands/export.ts:501–527,576–592,687–719,737–764`
- O28 — `src/commands/migrate.ts:12–46`, `src/lib/environment/migrate.ts:45–135,168–249`
- O29 — `src/lib/environment/requests.ts:447–454`
- O30 — `src/lib/environment/requests.ts:460–474`, `src/lib/files.ts:404–435`
- O31 — `src/lib/environment/requests.ts:476–483`
- O32 — `src/lib/environment/requests.ts:476–483`
- O33 — `src/commands/add.ts:30–119`
- O34 — `src/commands/remove.ts:17–43`
- O35 — `src/commands/settle.ts:390–433,483–529`, `src/lib/environment/requests.ts:485–491`
- O36 — `src/lib/environment/reformat.ts:20–70,84–86`
- O37 — `src/testing/standin-registry.ts:224–253,372–392,431–449,484–489`
- O38 — `src/testing/standin-registry.ts:224–265,484–492`
- O39 — `src/testing/standin-registry.ts:224–253,509–514`
- O40 — `src/testing/standin-registry.ts:494–498,517`
- O41 — `src/testing/standin-registry.ts:494–498,518`
- O42 — `src/lib/environment/release.ts:229–232`, `src/lib/environment/capture.ts:139–165`
- O43 — `src/lib/environment/release.ts:246–259`
- O44 — `src/lib/environment/format.ts:627–630`, `src/lib/environment/capture.ts:75–135`

- I1 — `src/commands/environment.ts:85–106,154–157`, `src/commands/publish.ts:40–89`, `src/lib/environment/requests.ts:256–276`
- I2 — `src/commands/publish.ts:58–65,97–106,158–187`, `src/lib/environment/capture.ts:86–135`, `src/lib/environment/release.ts:23–41`, `src/lib/environment/yaml.ts:8–74`
- I3 — `src/lib/environment/archive.ts:50–85,119–134,176–219`, `src/commands/publish.ts:227–236`, `src/lib/environment/registry.ts:392–407`
- I4 — `src/commands/environment.ts:514–557`, `src/commands/publish.ts:110–141`, `src/lib/environment/registry.ts:145–171,429–463`
- I5 — `src/lib/environment/registry.ts:392–419`, `src/testing/standin-registry.ts:224–253,431–449,494–518`

- T1 — `src/lib/environment/capture.ts:75–165`, `src/commands/publish.ts:143–243`
- T2 — `src/commands/publish.ts:182–239`, `src/lib/environment/archive.ts:34–40,176–210`, `src/package-publish.integration.test.ts:327–352`
- T3 — `src/commands/export.ts:501–546,737–764`, `src/lib/environment/migrate.ts:65–135`, `src/commands/publish.ts:40–54,97–106`
- T4 — `src/lib/files.ts:278–300,311–325,340–343,404–435`, `src/commands/settle.ts:414–433,492–508`, `src/commands/publish.ts:150–160`
- T5 — `src/lib/git-host.ts:867–889,964–969,1003–1034`, `src/lib/environment/registry.ts:297–325`, `src/commands/environment.ts:495–523`
- T6 — `src/lib/environment/archive.ts:107–160,176–219`, `src/lib/environment/registry.ts:252–264,392–409`
- T7 — `src/lib/environment/registry.ts:392–419`, `src/testing/standin-registry.ts:256–265,431–449,484–518`

- R1 — `package.json:83–98`, `src/lib/environment/capture.ts:75–135`, `src/lib/environment/archive.ts:176–190`, `src/commands/export.ts:501–545`, `src/lib/environment/migrate.ts:65–135`
- R2 — `package.json:83–98`, `src/lib/environment/yaml.ts:8–74`, `src/lib/environment/release.ts:23–40`, `src/lib/environment/archive.ts:107–160`
- R3 — `src/lib/environment/capture.ts:12–18`, `src/lib/environment/tar.ts:106–123,228–234`, `src/lib/environment/archive.ts:22–85,176–219`
- R4 — `src/lib/environment/index.ts:9–29,46–64`, `src/lib/environment/registry.ts:110–117,234–278,297–325`, `src/lib/environment/archive.ts:170–219`
- R5 — `src/lib/instance.ts:84–110`, `src/lib/environment/requests.ts:294–301`, `src/lib/environment/registry.ts:325–355,392–463`, `src/testing/standin-registry.ts:431–449`
- R6 — `src/commands/environment.ts:495–557`, `src/lib/git-host.ts:867–889,964–1034`, `src/commands/publish.ts:110–141`, `src/lib/environment/registry.ts:429–463`
- R7 — `src/lib/files.ts:278–300,311–325,404–435`, `src/lib/environment/requests.ts:447–483`

### Limits of the reading

I could not follow external application callers, production registry processing or storage, injected providers, transports or publishers, outside folder writers, or the implementations of the runtime and installed dependencies. I traced account and project changes at the publication boundary. I did not exhaustively trace unrelated credential maintenance, all installation and cache consumers, individual fixture setups or arbitrary filesystem edits. I did not search project history, other guard material or external documentation, or execute tests.
