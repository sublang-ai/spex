<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Command selection

Each invocation holds a working directory, project root, home, optional parsed requests (the command takes only the requests from the reader's result), optional name, registry override and preview flag. Requests associate a full org/package name with a source. Only a local path selects a different development folder. The selected folder, full name and registry origin stay with this invocation.

### H2 Development tree

A folder has names under each parent. Each lookup can give a directory, regular file with bytes and mode, symbolic link, other entry or no entry. The reader uses slash-separated relative paths. A directory listing, the kind and mode seen for a name, and the bytes returned by opening it are separate observations. Two names can lead to one object.

### H3 Reading of a release

Each walk has its own set of directories, list of issues, ordered file records and, when retained, a path-to-bytes mapping. A file record holds relative path, byte count, hexadecimal SHA-256 and owner-execute bit. The comparison reading is transient. The command's initial reading, upload reading and unpacked reading are separate.

### H4 Manifest and supplied values

The root manifest has original bytes, parsed YAML values and a release description derived from them. Format is numeric 3. Org and package are lowercase kebab names up to 64 characters each. There is a semantic version, a nonempty list of unique public entry paths, optional language, description, license and repository, and dependency requirements by full package name. Extension keys starting with x- remain in the text. The optional publication input pairs an org with a license. Editing holds the original mapping, source positions, replacements, additions and a proposed text.

### H5 Prepared release

One preparation holds the original release description, copies of the retained file bytes with paths and execute flags, a gzip-compressed tar archive, the description and file records read back from it and, internally, the original byte mapping. Archive bytes are a mutable byte array. The archive digest is separate from individual file digests.

### H6 Registry session

Per canonical origin the command can hold a remote client, a combined local and remote source and an account client. A stored sign-in has an access and refresh pair and expiry information. A request can have no grant, a bearer string or a bearer with a refusal action bound to the pair used. Registry answers include a display name, authorized orgs with name, path, role and optional provider, and package indexes with versions, formats, dependencies and withdrawal flags.

### H7 Transfer and result

A transfer holds destination origin, org, package, version, compressed length, body and, for a stream, a byte offset. A receipt has org, package name, version and archive checksum. Failures can carry status, code, message, details and size limit. The client has no persistent queue of publications.

### H8 Test registry

Each running test registry has its own grants, scripted answers, request log and releases by full name then version. Each release holds compressed bytes, checksum, unpacked content and inventory, manifest, creation and publication times and withdrawal and suppression flags. The backing directory can also hold an archive for that identity.

## Operations

### O1 Select the command target

1. Parse zero or one argument, optional registry and dry-run flag. Normalize an override. Locate the nearest eligible ancestor with project requests, otherwise the work tree root or starting directory. Read home settings and the current requests if present. Invalid arguments, origin, root or unreadable or malformed inputs stop the command.
2. Choose override, project registry or public registry in that order. Use a valid supplied full name or O2. For a versioned argument or path, optionally read a regular manifest inside the project outside managed storage for a diagnostic, then refuse.
3. Resolve the local request path or the development location under org then package. Refuse the root itself, paths lexically outside it, managed storage by spelling or resolved location, and missing or non-directory targets. Keep the selected path for both reads. No release lock is loaded.

### O2 Discover an unnamed package

List non-hidden directories two levels deep under the development area, sorting each level. A listing failure gives an empty list there. Keep valid full names with a regular manifest at that location. Return the sole candidate. Refuse several with the list or none with guidance based on local requests. A failing manifest lookup other than absence can abort discovery. A discovered name still goes through O1's path selection.

### O3 Walk the folder for publication

1. Inspect the root without following its last component. Record a problem unless it is a directory. List each visited directory once, sort names by UTF-8 bytes and descend depth first. Inspect each listed child separately. Record links and special entries as issues before applying exclusions.
2. Skip version-control metadata, dependency directories and desktop metadata according to kind. Below a playbook skip compiler work directories, its direct generated bundle and, in its matching artifact directory, the build record, temporary build and engine records and four generated checks. Remember included directories before descending.
3. For each remaining regular file open its path read-only, requesting no final link following where available. Read bytes. For the engine environment record in the matching artifact directory, discard that reading if it parses as a JSON object with its own sublangArtifactEnvironment key, regardless of value. Otherwise retain bytes and append H3 using the earlier mode. No locked paths are supplied here.
4. Sort the completed file list by full relative path bytes. A listing, inspection or read error aborts with only local work so far. Recorded issues pass to O4. Nothing is written.

### O4 Validate a reading

Read the retained manifest as UTF-8 YAML with unique keys, reject parse or conversion errors, cycles and non-mappings. Publication walks use the core schema, reject unresolved tags and limit a parsed version to 256 bytes. Validate H4, including nonblank description and license when present, repository URL, language, dependency names and requirements, no self-dependency and allowed fields. Missing org fails here even with supplied fields.

Check portable relative paths, component lengths and characters, device names and folded collisions. Check root entries, original and translated specs, language distinctions, item sets and citations, skill identity, playbook source or module, applet entry, shared IDs and presence of public entries. Support entries participate too. Publication applies authoring checks to translations and local citations and core parsing to skill headers. Archive reading uses ordinary release checks without the walk's directory list or publication options. Return the parsed release or throw collected issues, retaining a parsed identity on layout failure.

### O5 Check the command's first reading

After O1 run O3 and O4. Compare the parsed full name with the selected name. For a different identity, including one reported with layout issues, look for a sibling original with matching format 2 identity to choose the diagnostic, otherwise use the request and destination information. Refuse either mismatch. O4 rejects blank description or license values. Report absent description and license together after successful layout validation. Keep the initial description, records and bytes for O6 or O7. No archive has been made.

### O6 Preview from the command

After O5 run O8. On success announce the initial identity and version, derive skill warnings from its bytes, run O9 if signed in or report unchecked rights, then print paths, individual sizes, count and uncompressed total. End without a second walk, comparison, archive checksum or upload. A refusal ends before the listing. Account changes from registry calls can remain.

### O7 Publish from the command

After O5 and O8 obtain the combined registry source. Run O10 anew on the selected folder without overrides. Compare the unpacked full name to the selected name again, refusing a mismatch as in O5. No version, file set or digest comparison to O5 occurs. Announce the new version, derive warnings from this walk, await O9 on the unpacked description, then pass selected name, new version and prepared archive to O17. Report the package page on success or a format, selection or registry failure. No command step writes back the release, requests or lock. After dispatch the remote outcome depends on O18.

### O8 Establish command publishing rights

Read the registry display name with host fallback. Ask O19 for a grant. A null result permits only anonymous preview. An exception at this initial probe counts as signed in for deciding to ask again. For signed-in runs request authorized orgs with a fresh grant lookup and a 30-second deadline. If this lookup returns null, send the request without a bearer. A lookup error stops the request. Require a successful, readable list and an exact org name match. Missing authority, timeout or a rejected or unreadable answer stops the command. Keep the decision for this run.

### O9 Obtain publication advice

For a version with build metadata prepend the package itself to the dependency names. With no names return. Otherwise request each index in turn with a shared three-second signal and O19. Warn on equal precedence under a different version, missing or private dependencies, unavailable answers or lack of a compatible unsuppressed version, permitting yanked versions for exact requirements. Index request failures continue to the next name. These reads can change sign-in state and do not rebuild the release.

### O10 Capture for upload

1. Run O3 and O4 in publication mode. Only after that complete reading succeeds, take each retained file in sorted order. Reopen the joined path with ordinary read defaults, await the bytes and compare their SHA-256 to the first record. Any read failure or differing digest stops at that path with a changed-file error and no upload.
2. Do not relist, inspect modes again or revisit excluded readings. A matching digest advances to the next path. Copy each first reading into a new buffer with its first execute flag. Keep the original parsed description.
3. If fields were supplied, refuse an empty license, surrounding whitespace or any carriage return or newline. Run O11 on the copied manifest alone. Otherwise keep all copies as read.
4. Run O12 under the original short package name, then O13. Combine unpacking issues with missing descriptive fields where a manifest was obtained. Refuse any issue or absent manifest. Compare the number of copied files to the number of distinct unpacked paths, then each copied path, digest and owner-execute flag to its unpacked record. Refuse a difference. Return H5. All failures before return leave the source alone and dispatch nothing.

### O11 Edit supplied publication fields

A library caller can also invoke this edit on bytes alone. Require a lossless UTF-8 round trip and a single YAML mapping parsed with unique keys. Convert to ordinary values. For org then license, leave a strictly equal value untouched. For a different existing scalar key require a ranged, plain or single- or double-quoted scalar value without anchor, tag, carriage return or newline in its source range. Queue replacement of just that range with the JSON string. Queue missing keys as new lines.

For additions require a ranged block mapping and a ranged scalar first key preceded on its line only by spaces and an optional byte-order mark at the beginning of the text. Insert before the indentation, after any mark, using that indent and the first CRLF or LF, default LF. Apply edits from highest offset down. Parse again and compare deeply with the original converted mapping overlaid with both supplied values. Errors or differences stop the edit. Return newly encoded bytes only. This independent edit does not run O10's license test or release validation.

### O12 Pack given bytes

A caller or O10 supplies a short name and entries. Sort a copy by relative path bytes. Prefix each with the short name, encode regular entries with mode 0755 or 0644, use extended path records when needed, pad and terminate the tar and compress at level 9. Return bytes or propagate encoding or compression failure. This step alone performs no folder reads, validation or send.

### O13 Unpack given bytes

Decompress and read tar headers, checksums, lengths, extended names and bodies. A decoding failure returns an archive issue with no manifest. Ignore directories under the root and the root directory itself. Record outside paths, links, special entries and duplicate paths as issues. Retain the first regular occurrence, derive records and sort them. Check portable paths and require the root manifest. Run O4 on copies of the unpacked bytes. Return records, data, issues and a manifest or null. O10 decides whether to proceed.

### O14 Prepare through the library

Given a directory and optional fields, run O10 and return only the source and checked descriptions, checked inventory and archive. Errors propagate without a result. No account or registry is consulted. The caller controls subsequent use of the returned bytes.

### O15 Publish a directory through the library

Given a registry source and directory, call O14 without fields. Derive the full name and version from the checked description. Await one call to the supplied publisher with those values and the archive. On success compute the archive digest at that point and return it with name and version. Propagate preparation or publisher failure. There is no command selection, initial reading, org-list lookup or advice here.

### O16 Read a publishable directory

A library reader runs O3 and O4 in publication mode followed by the descriptive-field test. Return manifest and records or throw. The separately exposed descriptive-field test returns an issue for each missing or blank description and license. Neither action compares a second reading or sends bytes.

### O17 Route a publication

The combined source forwards the same name, version and bytes to its remote even for a built-in name. The built-in source used alone refuses publication. The source for an unrecognized locked registry address rejects the call as unavailable. A caller-supplied publisher determines its own result.

### O18 Send an archive over HTTP

1. A direct caller or O17 supplies full name, version and bytes. Reject an invalid full name. Form a single PUT to the package version at the configured base with encoded version, gzip media type, compressed length and an identity response encoding request. No unpacking or folder comparison occurs here.
2. Up to and including 65,536 bytes use the array directly. Above that create a demand-driven stream of successive views of up to 65,536 bytes. Obtain the grant via O19 before invoking transport. Send with manual redirect handling. On the streaming path pause 100 ms after the first nonfinal chunk and yield between later nonfinal chunks. Close after the last.
3. A grant error stops before transport. A transport error reports unavailable. A reply can arrive during transmission. Reject unexpected success statuses, malformed errors or unrecognized status/code combinations. For recognized errors run the applicable refusal action and report absence, authentication, permission, duplicate version, size, invalid artifact or service failure.
4. Require 201 and a JSON object matching org, short name, version and SHA-256 computed from the supplied array when checking the receipt. Otherwise report a protocol error. Return success on a match. No retry, remote deletion or read-back follows. After a failed exchange the client alone does not establish what the server retained.

### O19 Obtain or retire a request grant

For a command request read the selected origin's stored credential, ask its account client for a current pair and refresh near expiry. Missing or reauthentication results give null. Other retrieval errors propagate. A request with no token sends no bearer. A library client can also use a supplied token provider or none. A grant with its own refusal action supersedes the client's generic action. For an invalid or revoked token or required reauthentication, await that action on a recognized error. The command removes only a still-matching pair and reports a changed credential otherwise. Token expiry alone does not invoke that action. No release bytes change.

### O20 Pack a folder from an existing list

A library caller gives a directory, description and records. Read each listed path synchronously in caller order, pair the new bytes with the listed execute flag, then O12. A read failure stops before packing. No digest comparison, validation or send follows automatically.

### O21 Create a development release by export

The export command selects the default development location by org and package. Inspect parent kinds and the absent or empty destination. Read supplied skills or spec, construct public entries, initial version 0.1.0, description, license and supporting text. Validate the proposed inventory and require a description. Stage beside the destination. Recheck destination identity and emptiness, preserve an existing directory's mode, remove that empty directory first on Windows and rename the staged tree into place. Refuse changed inputs at the destination check. On rename failure attempt to recreate a removed Windows directory if absent. Parent and staging directory creation precede the failure handler. On failure inside the guarded block remove staging and try to remove newly made empty parents. Success leaves a new folder, with no upload.

### O22 Refresh a development release by export

For a populated destination read the regular manifest, validate its name, synchronously capture the tree and compare the captured manifest text to the earlier reading. Refuse errors or changes. Merge selected skills, spec and additions to public entries and language into a proposed inventory, dropping replaced subtrees from the proposal. Validate before staging. If there are pieces, stage them, recapture and compare directory names, file hashes and execute flags and issue kinds. Refuse a difference. For each skill tree, then spec and manifest where supplied, move any old piece aside and rename the new one into place. On failure attempt to restore that piece. Earlier replacements remain. Clean staging including displaced pieces. Unselected entries remain. No publication is started.

### O23 Convert an older release

Migration takes a format 2 source and new destination outside it. Inspect destination and source, read the old manifest first, walk with the old layout, validate and reject unsupported entries. Convert paths and public entries, carry bytes and executable flags forward, regenerate the manifest and validate the result. Stage the files beside the target. On Windows recheck absence before rename. Else claim an empty directory and rename over it, attempting to remove only the same empty claim on failure. Clean staging on completion or handled exit. The source stays in place. The new folder can later be selected independently.

### O24 List a directory

The library inventory reader walks in format 3 without retaining a byte mapping. Return sorted records and issues or propagate read errors. No publication validation or send follows.

### O25 Read an ordinary release

Library and resolution callers walk with retained bytes and run ordinary O4, optionally comparing an expected name. Return description and records or report a read or format error. Resolution can translate the latter into a package-source error. No second pass or upload occurs.

### O26 Inspect a live release

Startup and current-environment readers use a synchronous walk with ordinary synchronous reads after kind checks. Validate retained bytes and return a description or use it and the path set for comparison to environment inputs and lock. A missing or changed input can give an absent or stale release or a refusal. No publication state carries over.

### O27 Inspect installation sources

For confinement, installation checks existing local requests by folder and captured paths without retaining bytes. For a fetched revision it checks commit and location, walks retaining even otherwise excluded locked paths and their ancestors, compares inventory to the lock and puts missing verified bytes in the store. Errors stop that work, leaving earlier store writes. Neither route starts a publication.

### O28 Seed a built-in release

Read the supplied directory through O25 with the built-in identity, require its version and reread listed paths to pack and calculate archive size and digest. Reuse a matching complete seed or read missing files again for storage by digest, then save the release record. Failure can leave earlier stored content. There is no remote send.

### O29 Construct a built-in lock

Synchronously capture and validate the supplied built-in folder and version. Pack retained bytes and use the archive digest and file records in a lock. Failure stops construction. This does not send the archive.

### O30 Serve a built-in archive

On an archive request look up a built-in release, obtain bytes for each of its records and run O12. Return the archive or a lookup or read failure. This is a read of the seed.

### O31 Accept an upload at the test registry

Log the request. Scripted outages, bearer refusals, reader failures or path answers can finish it before ordinary processing. Otherwise look up grants, validate identity, require a known and authorized org, await the body, enforce the configured limit (default 20 MiB), then reject an existing version. Run O13, compare all identity fields and require descriptive fields. A refusal leaves the release unchanged. On acceptance put H8 in memory, create the destination directories, write compressed bytes, then send a 201 receipt with their digest. A storage failure after insertion has no in-memory rollback here.

### O32 Reload test releases

At test registry startup enumerate org, package and version directories and read each existing archive. Use O13 and identity comparison without the publication-field test. For older or other integer formats with string identity, retain structural archive and path issues and read opaque metadata. Store accepted records in memory with fresh times and cleared flags. Returned validation issues skip insertion. Filesystem errors can stop startup.

### O33 Seed a test release directly

The test controller supplies identity and archive. Check that the first two slash-separated parts are nonempty and the version is valid, then use O32's storage logic. This initial check ignores extra parts and does not test for kebab names. Throw on issues or set the in-memory version, replacing any existing one. This does not write the backing archive or use the upload size or duplicate tests.

### O34 Withdraw a test version

The controller finds a release and marks it yanked with a reason or throws on absence. Bytes remain, and the index used in O9 carries the flag.

### O35 Suppress a test version

The controller finds a release and sets suppression or throws on absence. The index retains the flag, version details omit distribution and inventory, and archive and individual content requests receive a suppression response. Stored bytes remain.

### O36 Read test releases

After request logging and scripted responses, ordinary permitted reads select an index, version details, compressed archive or individual path. Return the corresponding values or absence, access or suppression responses. These reads leave the stored release unchanged.

## Identification

### I1 Project and folder

O1 takes the first eligible ancestor with a requests entry, stopping on an invalid entry there. One exact full-name key can yield one local path or none. O2 counts all qualifying two-level names, with neither a preference among several nor automatic selection from requests alone. O5 and O7 compare both name components. Only the format 2 sibling check requires a different same-parent location selected for the held identity. The fallback diagnostic can inspect the selected folder's spec directory and a proposed destination even outside that parent.

### I2 Disk entries

O3, O10 and O20–O29 join the base and relative names afresh. Each lookup yields one current entry or fails, even when several spellings reach the same object. No object identifier joins the two publication readings. O21 compares device and inode for an existing empty target. O22 compares exact path keys across both inventories. O23 uses device and inode for cleanup of its own claim.

### I3 Inventory and archive

O4 and O10 use exact path keys, including a single root manifest. O4 separately detects collisions by Unicode NFC, upper then lower case and NFC again, including directory prefixes. O13 strips only the requested short-name root and retains the first regular entry per path while recording repetitions. Missing entries, extra distinct entries and mismatching records feed O10's refusal. O12 and O20 accept lists without deduplication.

### I4 Manifest values

O4 and O11 use unique-key YAML parsing. O11 compares converted values first, then selects the first scalar key equal to the field name, or plans an addition if none. Only the first mapping pair supplies the insertion position. O4 takes the spec for the short package name, compares translation tags case-insensitively and accepts any recognized module candidate or source for a playbook.

### I5 Authority and advice

O8 and O19 select clients and credentials by canonical origin. A request uses one current grant or none. Any matching org name in zero or more entries suffices regardless of role or path. O9 selects each index by full name, the first different same-precedence version for a warning, or any qualifying dependency version.

### I6 Registry identity

O15 and O17–O18 use one destination and full name plus exact version, including build metadata. A response is compared to that one tuple and digest. O31–O36 use separate full-name and version keys per registry, then exact relative path for content. O31 takes the first defined grant list among caller identities. A name can have many versions but only one current record per exact version, including withdrawn versions.

## Together

### T1 Folder readers and writers

O1–O7, O10, O14–O16 and O20–O30 share no folder lock. Listings, kind checks, opens, reads, directory descent and later reopens are separate. An editor, compiler, another process or a writer using a linked location can add, remove, replace, rewrite or change modes between them. O3 sees names when it lists their parent. O10 revisits only retained paths, once each. A change restored before comparison can yield matching reads. Changes after a path's comparison do not change its retained copy.

### T2 Earlier command reading

O5 completes before O8. O6 ends with that reading. O7 starts another walk after O8, even if the folder or requests changed meanwhile. Only the selected path and name carry into that walk from selection. The origin stays fixed. O9 can run while the folder changes after packing.

### T3 Writers' separate protections

O21 and O22 read before their final comparisons. Neither holds protection across comparison and rename. O22 exposes separate moves per piece. O23's directory claim on non-Windows systems excludes a competing creation at that name while present. Windows uses a separate presence test. These steps do not exclude O3 or O10.

### T4 Independent runs

Two O7 or O15 runs on the same folder can progress concurrently with separate inventories and archives. Neither waits for another publication of the same version. In one running test registry O31 awaits the body before its synchronous duplicate lookup and insertion. A later lookup sees an inserted version and refuses. O33 can independently replace it. O32 does not coordinate separate running registries.

### T5 Shared bytes

O10 copies first readings before O11–O13. These in-memory steps run synchronously within that continuation. O14 exposes the resulting array. O15 and O17 pass their array to another party. O18 uses the supplied array across grant lookup, stream pulls and receipt comparison without a private snapshot of its own. Other holders of the array can write it between those steps. O20 obtains its own fresh readings.

### T6 Credential coordination

O8, O9 and O18 invoke O19 independently. A client joins an ongoing refresh and uses a store's refresh lock where supplied. A later caller rereads stored credentials. Refusal removal compares the used pair under that protection. The initial reads, org decision, folder work and transfer share no such lock. A timeout of the org-list wait does not itself undo credential work.

## Relied on

### R1 Filesystem and runtime

The runtime requirement in package.json is Node >=22.15. The calls in capture.ts, archive.ts, export.ts and migrate.ts rely on the host for directory contents, path resolution, kind and mode, returned read bytes, creation and rename semantics. O3 requests O_NOFOLLOW on the final component where defined and uses zero for that flag otherwise. O10's comparison, O20 and synchronous readers use ordinary reads. Parent resolution and a consistent multi-file instant are outside that flag. O21 and O23 distinguish Windows and POSIX replacement behavior. No independent platform or filesystem contract was found in the snapshot.

### R2 Byte processing

capture.ts defines the SHA-256 and UTF-8 ordering operations. archive.ts and tar.ts use Node buffers, byte arrays and synchronous gzip and gunzip. O3, O10, O12, O13, O15, O18 and O28–O33 rely on those implementations returning the encoded, copied, compressed or hashed bytes requested. The same calls apply across hosts. Digest comparisons use digest equality, without comparing file identities, write times or raw arrays directly. O11 separately compares the UTF-8 round trip. No bundled runtime implementation or cross-version compressed-output promise was found.

### R3 Parsing and source locations

package.json requests yaml ^2.8.0 and package-lock.json selects 2.9.1. yaml.ts, release.ts and archive.ts supply different options for publication reads and ordinary parsing. O4 and O11 rely on resolved values, unique-key diagnostics, scalar kinds and ranges in JavaScript string offsets. O11 additionally relies on JSON string encoding and Node deep strict comparison. The editor uses default schema options even when the first publication read used core options. O12 and direct O18 do no release or archive parsing. O18 parses the response, including the receipt JSON. No dependency implementation or separate range contract was present.

### R4 Callers and transport

The contracts in registry.ts and exports in index.ts accept a publisher, optional grant callbacks and optional replacement transport. O14–O18 rely on whichever party holds the array for its contents at each use. The publisher interface promises asynchronous completion without a receipt value. Only the HTTP implementation here performs O18's receipt comparison. Default fetch or its substitute controls actual transmission, stream demand, cancellation and delivery. Runtime timers drive O8, O9 and O18. No caller immutability, delivery or remote persistence guarantee was found.

### R5 Registry and account service

requests.ts selects the public default or configured registry. The command can override either. registry.ts and git-host.ts define the client expectations for O8, O9, O18 and O19. The service supplies grants, current org membership, indexes and receipts. A credential store can provide a refresh lock or run the step directly. No transaction binds the org answer to the subsequent PUT. standin-registry.ts defines O31–O36 only for the local test service, including scripted responses and configurable limits. Its in-memory duplicate handling and disk writes do not describe the implementation of an outside registry.

## Where read

Paths below use /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot as root. E denotes src/lib/environment, C denotes src/commands and S denotes src/testing/standin-registry.ts. The rule and direct citations are in specs/packages/environments.md lines 385–393 and 403–412.

- H1 — C/environment.ts 81–107, 153–157, 305–340 and C/publish.ts 143–167.
- H2 — E/capture.ts 75–135 and E/source-path.ts 8–35.
- H3 — E/capture.ts 12–18, 82–135 and E/archive.ts 176–190.
- H4 — E/format.ts 200–317 and E/archive.ts 88–160.
- H5 — E/archive.ts 23–31, 42–85, 170–210.
- H6 — C/environment.ts 495–557, E/registry.ts 227–247, 429–463 and src/lib/git-host.ts 964–976.
- H7 — E/registry.ts 249–264, 297–356, 392–419.
- H8 — S 194–265, 315–362, 370–392.
- O1 — src/cli.ts 15–26, C/publish.ts 56–90, 143–167, C/environment.ts 81–122, 153–157, 318–340, 568–569, C/auth-target.ts 19–25, E/source-path.ts 11–35 and E/requests.ts 294–302.
- O2 — C/publish.ts 38–53, 67–76.
- O3 — E/capture.ts 12–135 and E/release.ts 254–259.
- O4 — E/release.ts 23–121, 124–225, E/format.ts 80, 139–193, 200–317, E/yaml.ts 8–74 and src/lint.ts 1419–1427.
- O5 — C/publish.ts 95–106, 169–189 and E/archive.ts 222–226.
- O6 — C/publish.ts 191–220.
- O7 — C/publish.ts 169–181, 221–243 and C/environment.ts 426–440.
- O8 — C/publish.ts 191–204, C/environment.ts 391–395, 495–510 and E/registry.ts 429–463.
- O9 — C/publish.ts 108–141, 209, 234 and E/registry.ts 368–371.
- O10 — E/archive.ts 176–211 and E/capture.ts 82–135.
- O11 — E/archive.ts 90–161, 192–197.
- O12 — E/archive.ts 22–31 and E/tar.ts 106–123, 228–234.
- O13 — E/archive.ts 49–86 and E/tar.ts 181–234.
- O14 — E/archive.ts 170–172 and E/index.ts 46–49.
- O15 — E/archive.ts 213–220 and E/index.ts 46–49.
- O16 — E/archive.ts 222–234 and E/index.ts 19, 46–49.
- O17 — E/builtins.ts 217–219, 406, E/registries.ts 35–50 and C/environment.ts 536–557.
- O18 — E/registry.ts 128–131, 249–278, 297–357, 392–419.
- O19 — C/environment.ts 495–523, E/registry.ts 227–247, 303–319, 342–349 and src/lib/git-host.ts 867–889, 964–1009, 1050–1066.
- O20 — E/archive.ts 33–40.
- O21 — C/export.ts 449–461, 529–585, 674–686, 699–764.
- O22 — C/export.ts 500–527, 580–607, 674–764 and E/capture.ts 138–165.
- O23 — E/migrate.ts 55–133, 175–239.
- O24 — E/format.ts 627–628, E/capture.ts 75–135 and E/index.ts 9–14.
- O25 — E/release.ts 246–259, E/resolve.ts 144–155 and E/index.ts 15–18.
- O26 — E/release.ts 228–232, E/current.ts 55–80 and E/capture.ts 138–165.
- O27 — E/install.ts 370–386, 595–607 and E/capture.ts 75–90, 111–135.
- O28 — E/builtins.ts 64–89.
- O29 — E/builtins.ts 258–266.
- O30 — E/builtins.ts 159, 208–216.
- O31 — S 224–254, 370–392, 434–449.
- O32 — S 224–265.
- O33 — S 224–254, 509–514.
- O34 — S 315–339, 495–498, 517.
- O35 — S 343–362, 453–475, 495–498, 518.
- O36 — S 315–362, 370–392, 451–475.
- I1 — C/environment.ts 81–107, 153–157 and C/publish.ts 40–105, 154–188.
- I2 — E/capture.ts 86–135, E/archive.ts 34–39, 178–189, C/export.ts 514–545 and E/migrate.ts 91–130.
- I3 — E/format.ts 139–193 and E/archive.ts 23–40, 60–85, 204–210.
- I4 — E/archive.ts 113–158 and E/release.ts 124–225.
- I5 — C/environment.ts 495–557, C/publish.ts 110–141 and E/registry.ts 429–463.
- I6 — E/registry.ts 392–409 and S 240–253, 434–475.
- T1 — E/capture.ts 75–165, E/archive.ts 176–210 and E/environment-contract.integration.test.ts 344–403.
- T2 — C/publish.ts 182–236.
- T3 — C/export.ts 502–545, 734–764 and E/migrate.ts 91–130.
- T4 — E/archive.ts 170–220, C/publish.ts 221–242 and S 434–449, 509–514.
- T5 — E/archive.ts 34–39, 170–220 and E/registry.ts 252–264, 392–409.
- T6 — src/lib/git-host.ts 964–1009, 1050–1066, E/registry.ts 297–319, 429–463 and C/environment.ts 495–523.
- R1 — package.json 84–86, E/capture.ts 6–9, 86–165, E/archive.ts 34–39, 178–185, C/export.ts 537–544 and E/migrate.ts 86–130.
- R2 — E/capture.ts 6–18, E/archive.ts 107–113, 176–220, E/tar.ts 106–123, 181–234 and E/registry.ts 405–409.
- R3 — package.json 92–99, package-lock.json 1868–1870, E/yaml.ts 8–74, E/release.ts 23–40 and E/archive.ts 107–161.
- R4 — E/index.ts 26–30, 46–50, E/registry.ts 117, 234–278, 297–325, 392–419 and C/publish.ts 110–121.
- R5 — E/requests.ts 294–302, C/publish.ts 143–154, E/registry.ts 392–463, src/lib/git-host.ts 964–976 and S 224–265, 370–392, 434–449.

I could not follow external hosts using the library, the deployed registry or account service, third-party parser internals, runtime and operating-system implementations, or writers outside this snapshot. I followed credential changes to the account client's store calls, without tracing the storage backend or every login flow. I did not enumerate arbitrary overlaps between user-selected directories and unrelated project writes, every consumer of installed content, individual lint rules or every test fixture. I did not search project history, guard material beyond the supplied Reader prompt, or external sources.
