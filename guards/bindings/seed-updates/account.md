<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Project entries

A project root and a relative path identify each slot. In update order the framework holds the spec rules and the structure decision. The seeds are the map, the header intent, the Git package and the licensing package, in that order. A slot can be missing, hold arbitrary bytes, be a link or have another entry type. Parent directories can also be links. Two names can lead to one destination or be hard links to the same underlying content. The update lists are fixed independently of what the bundle contains.

### H2 Bundled content

Each relative path has an English source and may have a Chinese translation. The installed package supplies the bytes, instruction section, license example and three prompts separately. The destination language selects the source for a write. A source choice is a path until the bytes are read or copied.

### H3 Recognized versions

The current catalog maps slash-separated bundle paths to arrays of SHA-256 values prefixed with `sha256-`. English uses the project spelling and Chinese adds its language prefix. A separate catalog covers retired paths. Membership uses any listed value, with no release date, last-position test or project-specific baseline. For content containing a zero byte the input is the original bytes. Otherwise it is UTF-8 decoded text with CRLF and lone CR converted to LF, encoded for hashing. There is no trimming or removal of comments.

### H4 Run choices

A run holds mode, optional destination, requested language, detected language or reason unknown, target language, switch origin, additional recognized languages, legacy flag and selected instruction targets. Git supplies a root, status text and, for some framework reads, a committed object ID and comparison IDs. These are observations at separate times.

### H5 Read and replacement state

A read yields bytes and their unprefixed exact SHA-256, or two nulls for absence. This version contains no location, identity, time or mode. Each seed has an attempt number starting at zero and a pending or final indicator. A replacement has a destination, expected version, new bytes, permission bits, unique temporary name and a destination lock with host, process ID and creation time. The waiting process holds a deadline and a handle.

### H6 Other inputs to project writes

Three instruction targets serve Claude, Codex/Kimi/OpenCode together, and Gemini. Selection, existing Markdown headings and surrounding text decide the edit. For initial licensing, the run retains an earlier existence result and later obtains a local year, Git name and optional email, and a comparison with the Apache license example.

### H7 Package copies

A project can have a package placement at either package seed's path. Inputs include selected releases, language preference, available translations, first-line ownership marker and a format 1 record keyed by organization and package. Each entry gives path, version, exact digest and outstanding citation counts. A plan holds observed digests, markers, competing names, reserved and removed paths, proposed writes and the next record.

## Operations

### O1 Enter scaffold

The CLI dispatches command arguments from a person or program. Help before an option terminator prints help and returns. Repeated update flags set the same mode. Language and agent options accept separate or attached values once each. Missing, unsupported or duplicate options, unknown flags, a path on update or more than one creation path stop before project writes. Agent names are trimmed, lowercased and deduplicated, with empty tokens dropped and all accepted alone. An empty selection fails. A thrown scaffold error prints a diagnostic and exits 1. Completed changes stay in place, later steps are skipped and there is no run-wide undo.

### O2 Start an update

Ask Git for the working tree root from the current directory. Failure stops. From that root ask for porcelain status restricted to the specs tree. Failure or nonblank output stops. Run O3, O4 and O5 in sequence before writing. Run O6 for both framework entries before O7 for each. Then run O8 through O11 in H1 order, finishing one seed before starting the next. Reconcile instructions through O14–O16. Warn about replaced customized framework entries, print completion and read and print the migration or merge prompt. On a switch also announce it and read and print the translation prompt. Prompt read failures can follow completion output. No prompt is executed.

### O3 Choose update language

Test for the spec rules, then read them if present. Take the first matching authoring declaration. An unsupported captured code stops even with an explicit request. Without a match, compare the canonical digest with the English rules history. A hit means English. A miss means unknown and stops without a request. Absence without a request warns and uses English. Otherwise choose requested, then detected, then English. No request or the same known language adds no history. A different request adds the known source language. A request with unknown source adds both supported languages and counts as a switch. Keep these choices through all retries.

### O4 Select the update prompt

Stop searching at the first existing legacy generation directory, else test the rules against target-language and English histories and on a hit reread for an uppercase legacy item heading. Otherwise, if the retired catalog exists, parse its keys and test each existing project path against its own retired history until a hit. Any positive result selects migration. No hit selects merge. A read or parse error propagates. This selection writes nothing and supplies no retired digest to seed refresh.

### O5 Choose instruction targets

Explicit names select their groups directly. Otherwise search the three targets for managed sections, falling back to existing targets if none are managed. Without terminal input and terminal error output together, use that set or all if empty. Interactively confirm a nonempty set or request a new choice. Blank selection or all chooses all groups, otherwise accept group numbers 1–3. End of input or invalid answers stop before writes. Retain the selection for later reconciliation.

### O6 Judge a framework entry

For each preflight and each actual attempt, resolve the destination first, following even a dangling final link recursively to its intended destination. Read as in O12. Absence qualifies for creation. Otherwise compare canonical content first to the selected template, then to O13. Equal current content needs no write. A history hit qualifies for refresh. For any other bytes ask Git in the destination directory for the committed entry, compare with the filtered object ID for those bytes and then, if different, with the unfiltered ID. A missing committed entry or neither comparison matching stops. A match qualifies for replacement with a warning. Preflight retains no authorization for the later read.

### O7 Refresh a framework entry

Repeat O6. Report current content unchanged. Otherwise read the chosen template anew. For absence create parents then open exclusively and write directly. For existing content use O17 at the settled destination. An already-existing creation destination or existing-file version conflict repeats O6 and O7 once, then stops on another conflict. Other errors propagate. Report creation or ordinary replacement as updated and record customized replacements for O2. A successful earlier write remains if a later one fails.

### O8 Classify an existing seed

For each attempt read the project spelling through O12, then choose the source under I2. Absence goes to O9. Otherwise compute H3 from the same bytes that gave H5. Load O13 for this seed. A miss ends with “kept — user-modified” without reading template bytes or staging a replacement. On a hit read the selected template and compare canonical digests. Equality ends with “unchanged” and leaves the original bytes, including line endings. A difference goes to O10. Print one indicator after a final result. Initial read and source selection errors escape before conflict handling.

### O9 Create a missing seed

Create parent directories recursively. Request an exclusive copy of the selected source directly to the project spelling. Success gives “created”. An already-exists error in this branch goes to O11, including one during directory creation. Other errors stop. There is no history lookup on the successful creation path, no licensing substitution and no temporary rename here. Created parents remain. The code does not determine how much of a failed copy remains.

### O10 Replace a recognized seed

After O8 reads the template, resolve the project's current real path. On a missing-path error use the original spelling. Other resolution errors stop. Pass that destination, template bytes and the original exact version to O17. Success gives “updated”. A version conflict enters O11. Other errors, including a busy lock, propagate. There is no later read of the original spelling on success.

### O11 Reconsider a seed conflict

Test existence again at the original project spelling. If present read again, hash canonically and repeat O13. A miss gives “kept — user-modified” even on the last attempt. Absence or a history hit on attempts zero and one starts a fresh O8, including a new version and source selection. On attempt two rethrow the conflict for either result. A failed reconsideration read propagates. No bytes from this check are used as the next attempt's version. A dangling link can read as absent on each attempt while exclusive creation reports an existing entry.

### O12 Read bytes and version

For O6, O8, O14, O15 and the final checks in O16–O17, inspect the followed entry type. Reject a present type other than a regular file or directory. Separately read the path, including when the inspection found nothing or a directory. Only a missing-path error at this read gives nulls. Other read errors stop. Hash the returned buffer exactly once for its version. The inspection and read take no lock of their own.

### O13 Assemble recognized content

For each lookup locate the installed bundle, require the current catalog, read and parse it and take the path's array or an empty list for a null or absent value. Start a set with English. For the target then each extra language skip English and separately reload the catalog for each translated key, adding every value. Compare by membership. Missing catalog, invalid JSON or unusable values can stop the caller. The reader does no schema or chronological validation. The retired lookup instead returns an empty list for an absent catalog.

### O14 Add or refresh selected instructions

After seeds, require a nonempty selection and read the bundled instruction text once. Visit H6 groups in order. For a selected group read O12. If absent settle the destination as in O6 and exclusively write the section. Otherwise decode UTF-8 and locate I5. Skip a match equal after trimming trailing whitespace. Replace a differing section or append with a blank separator if missing. Settle the destination after reading and use O17 with the read version. Report created, updated or skipped. An existing-entry error or version conflict repeats the reconciliation once, then fails. Other errors stop.

### O15 Remove unselected instructions

Skip an unselected target whose resolved path equals any selected target's resolved path. Otherwise read O12. Absence or no managed section ends silently. Trim the adjoining edges of the survivors. If both are empty use O16. Otherwise join surviving sides with a blank line or terminate a lone leading side, using line endings inferred from surviving text then adjoining whitespace, defaulting to LF. Write through the settled destination by O17. Report removal. Retry errors as in O14, without repeating the shared-path test.

### O16 Delete an instruction entry

Lock the instruction spelling through O18, reread its version, reject a mismatch, verify ownership and unlink that spelling. A final symbolic link itself leaves, with its destination still present. Missing-path errors become conflicts. Release on exit. Other errors propagate to O15.

### O17 Publish a versioned replacement

1. Use the requested mode or inspect the destination without following its last link and take a regular entry's low nine permission bits, otherwise 0644. Create an exclusive UUID-named sibling. A missing parent at open gives a conflict.
2. Write the new bytes there, set the mode, sync and close. The destination has received no write from these steps.
3. Acquire O18. Reread the destination through O12. Compare the exact version including null for expected absence. A mismatch throws a conflict. Separately verify lock ownership. Then rename the sibling over the destination. Release in a finally step.
4. On a caught staging, locking or replacement failure attempt forced removal of the sibling. Missing-path errors in this block become conflicts after cleanup. Other errors propagate, with a folder-specific diagnostic where applicable. Cleanup can itself fail. After successful release, on non-Windows open, sync and close the parent directory. A failure after rename leaves the replacement published. No restoration follows. An abrupt process stop has no additional cleanup in this path.

### O18 Acquire or reclaim a destination lock

Request a lock with H5 facts and a one-second monotonic deadline, randomized 5–50 ms retry settings and factor 1.2. For recovery use a parseable creation time or the lock modification time. No time means no reclaim. A foreign host or invalid process ID qualifies after more than ten minutes. A local positive safe integer ID qualifies before machine boot, the current ID before process start, or a different ID when the process probe reports no such process. Other probe errors retain the holder. Request removal only if unchanged. Retry a stale-lock race within the deadline. Timeout, exhausted stale race or failed ownership verification gives busy. A wrong lock entry or other error propagates. Release an acquired handle even on a thrown step.

### O19 Start initial scaffolding

Without update, resolve one existing directory or ask Git for its root, falling back to the current directory on failure. If the rules are absent choose the request or English. Otherwise detect as in O3, using English for an indeterminate result and refusing a differing request. Refuse legacy directories. Run O5, sample whether the licensing seed exists, then visit the root of the specs tree and its decision, intent and package directories in order. Skip directories, refuse other existing entries and create missing directories. Run O20 in all cases. Run O21 only if the licensing seed was absent at the earlier check. Then run O14–O16. Failures leave completed steps in place.

### O20 Copy initial templates

Require the English source tree. Recursively list its entries and any selected Chinese tree, following directory links and skipping Finder metadata. Sort the union of relative paths. For each, test destination existence. Report and skip an existing entry. Otherwise create parents, select the source again and copy directly without an exclusive flag. Report each copy. No recognition, version comparison or lock surrounds it. An error stops the remaining copies.

### O21 Fill licensing placeholders

After O20 compare a regular, non-link root license canonically with the bundled example. Test licensing seed existence again. If absent return. Otherwise get the local year, Git name and, if named, email. Blank or failed config lookups count as missing. Read the then-current seed as UTF-8. Replace all year placeholders, then license placeholders for an Apache match, then holder placeholders for a name with optional email. Write the resulting text directly even if identical. Warn for unresolved license and holder. There is no comparison to the bytes copied in O20. A write error propagates without restoration.

### O22 Place package specs

Package add, remove, install and package update converge after installation on a check of the lock version and installed packages. A library caller can also start placement. Under T7 recheck current packages, prepare and mirror skills and handle line-ending preferences. Only a matching working root with a specs directory uses project spec placement. Select translated release content by preference or use the original. Read the prior placement record, sources, sorted tree names, digests and markers for claims, previous entries, unavailable releases and matching names. A failure here stops before spec removal. Resolve I6 and run O23 before planning writes.

Block occupied nonfiles, outside parents, conflicting names and existing unrecorded content without a matching marker. Derive marked text with rewritten citations and CRLF converted to LF for the standing packages. Keep a differing existing digest as edited unless it equals the recorded digest. Record equal derived content without writing it. For each other eligible path make parents then O17 with mode 0644 and observed digest or null. Finally remove an empty prior record or replace changed record text. Errors propagate with earlier removals and writes still effective. No seed history participates.

### O23 Withdraw a package copy

In previous package name order skip retained reservations, continuing claims by that package, nonfiles and entries now owned by another. For an observed digest equal to the recorded one, separately reread the regular entry's digest and parent location. On equality force removal at that spelling and treat the path as gone for the rest of planning. Otherwise leave it standing, reporting edited for a departed package. A removal error stops planning.

### O24 Inspect placement

Listing or a library query reads current packages and the tree. Report missing specs roots or pending unavailable copies where applicable. Run the placement plan with simulated removals. Turn planned creations into pending results and omit translation choice for pending rewrites. Return sorted observations or propagate a read failure. No project copy changes.

### O25 Export an original

Package export reads placement information and looks for an explicit spec or matching regular entries in sorted directory order. Skip recorded or marked copies on discovery, warn for explicit copies and refuse a wrong explicit type or name. Rewrite citations for each candidate in memory. Return none, take the first equivalent result or refuse differing choices. Reading or rewriting can fail. This selection leaves seed bytes in place.

### O26 Lint project text

The lint command resolves a base as in O19. A missing specs directory gives an error finding. Otherwise list Markdown recursively in sorted order, following directory links, read each as UTF-8 and parse it. Inspect structure, names, packages, items, citations, records, map links and anchors. Marked package copies are exempt from the map listing warning. Print sorted findings and counts or success. Errors or thrown failures exit 1. No seed is written.

### O27 Read items

A program can supply text and a relative path for item extraction or a root for enumeration. The latter reads package Markdown and existing rules, parses items and resolves body citations, retaining item-shaped missing targets. Return the items or propagate read errors. Neither form writes.

### O28 Read bundle maintenance evidence

The current-content test reads the catalog and compares sorted keys with the bundle inventory. A separate test reads it again, checks empty and duplicate lists and compares each last value with the canonical digest of the corresponding bundled bytes. Assertions can fail. Neither test updates the catalog. I found no automatic catalog writer in the searched sources.

## Identification

### I1 Project entry

O2 and O19 choose one base. O6–O12 and O19–O21 join it to one relative spelling at a time. There may be no entry or one at that spelling and several spellings for one object. O6 resolves before reading, O10 after reading. O9 uses the spelling directly. No seed search by content, inode or basename selects another slot.

### I2 Template and digest lists

O3–O4, O6–O10, O13, O20 and O28 use the package location derived from the running module. For a non-English target test the matching translated path first. Otherwise use English, whose read can fail. Each catalog lookup uses one exact key and takes zero to many digests. Any match in the combined set counts. Equal bytes listed only for another seed contribute nothing. A translated history can participate even if the source falls back to English.

### I3 Language and legacy evidence

O3 and O19 take the first line-start declaration with the literal English label, whitespace and a nonempty letters, digits or hyphens token followed by whitespace or line end as matched by the multiline expression. Only en and zh parse. No match leads to H3 lookup. O4 takes the first positive among seven directory names, the rules test and zero or more retired entries. O19 uses directories alone for legacy refusal.

### I4 Git observations

O2 takes the trimmed root response and treats any nonblank status, one or many entries, alike. O6 asks for one committed basename relative to the settled parent. No usable result refuses replacement. Either comparison ID suffices. O21 takes a trimmed value per identity key or none.

### I5 Instructions

O5 maps one or more names to distinct groups. O14–O15 take the first top-level depth-two Markdown heading titled “Specs (Source of Truth)” through the next depth-one or depth-two heading or the end, excluding the line ending before the next heading. No match permits append or a silent removal skip. Any equal resolved selected path suppresses unselected cleanup.

### I6 Package claims and originals

O22–O24 accept a placement record only if every entry has the expected shape and package-derived path. Missing or malformed data yields no previous entries. Multiple organizations can claim one basename. Prefer a selected owner named by the marker, then a matching recorded owner, including eligible unavailable packages. Reserve held paths, then favor a standing owner and otherwise sort by organization then package. The first claimant wins. Any other surviving regular file of that basename with a different or absent marker can block it. O25 takes one explicit path or zero to many basename matches, comparing both text and rewritten results.

### I7 Locks and versions

O16–O18 use a lock named by the absolute destination path with .lock appended. The provider resolves the parent to its real path when possible and keeps the basename. O17 uses one temporary sibling per publication attempt. A lock may be absent, held or reclaimable. A version matches by digest or joint absence alone, including after a change back to equal bytes. O22 uses an additional lock by installed tree.

### I8 Markdown readers

O26 indexes all enumerated paths, looking up one map and testing membership in its normalized relative link targets. O27 takes zero or more items per eligible path and looks up citations by target path and heading slug, retaining unresolved item references.

## Together

### T1 Shared destination writes

O7, O10, O14, O15 and O22 through O17, and O16 directly, use O18 for the same lock name. A later cooperating writer waits, reclaims or fails busy. After acquisition it compares the then-current version before ownership verification and rename or unlink. O7 and O14–O16 repeat once on their stated conflicts, O10 uses O11 and O22 propagates failure. Different spellings through linked parents can share a lock. Hard links with different basenames have separate locks.

### T2 Before locking

O6–O8, O10, O12, O14–O15 and O22 read before taking the destination lock. O17 also samples mode and stages content before it. O2–O5 do not reserve any project entry. O8's kept and unchanged outcomes have no locked reread. O11 reopens the spelling after a conflict outside the lock.

### T3 Direct creation

O9, missing-entry O7 and missing-entry O14 do not take O18. Each asks the filesystem for exclusion at creation. Another creation can intervene after absence was observed. The losing branch uses its own conflict handling. Other readers can run during a direct write.

### T4 Unlocked edits and reads

O19–O21 take no destination lock for directory creation, initial copying or header substitution. O23 takes no destination lock between digest and removal. Editors and other programs can edit, delete, recreate or redirect a path during any step, including between O17's comparison, ownership check and rename. O3–O5, O13 and O24–O28 can observe different moments across reads. No catalog lock spans English and translated lookups.

### T5 Another scaffold run

O1–O2 and O19 have no project-wide exclusion. Two updates can both pass status or one can see changes and stop. Each keeps its own language and selection, runs its own preflight and reads each seed afresh. A later run may encounter an earlier creation, replacement or partial run. An initial scaffold can overlap either run, including between O19's licensing sample and O21.

### T6 Related names

O7 can reach seed content before O8 through a linked framework destination. O14–O16 can reach it afterward through instruction names. Two seeds can also resolve to one destination. Each operation uses its own classification and order. O15 compares only against selected instructions. Rename changes one directory entry, leaving other hard-linked names on the previous object. Direct writes such as O21 follow the opened object. Retargeting after O10 chooses a destination does not cause O17 to resolve the original name again.

### T7 Package activity

O22 and O23 run within an installed-tree lock shared by cooperating placements and installation swaps. A later holder rechecks current packages under it or receives a busy error. For a missing environment directory an initial check also precedes acquisition. O2 and O19 do not acquire this lock. O24–O27 can read during placement. O22 shares only individual O17 publication steps with scaffold.

## Relied on

### R1 Runtime and storage

Sources are package.json lines 57–65 and 84, src/copy-templates.ts lines 51–71, 173–181 and 464–491, and src/lib/files.ts lines 311–325 and 404–435. Node >=22.15 is declared. The code requests synchronous reads, real path resolution, exclusive creation, same-directory rename and unlink. O7, O9 and O14 rely on refusal of an occupied exclusive destination. O10 and O17 rely on replacement of the named entry and O16 on removal of the named entry. O20 and O21 bypass exclusivity. O17 syncs staged data on all platforms and the directory only off Windows. No bundled runtime or filesystem documentation was found establishing atomic copy, persistence after interruption, link behavior on every volume or a combined compare-and-rename operation.

### R2 Lock provider

Sources are package.json line 98, src/lib/files.ts lines 246–306 and src/lib/environment/install-record.ts lines 17–77. Both paths delegate to @openclaw/fs-safe 0.26.13. O18 requests one holder, verification, release and unchanged-only stale removal. T7 requests a one-second wait and separate recovery policy. It retains a handle identified as held by this process, accepts an otherwise same local PID or a missing local process for recovery, and uses modification ages over ten minutes for identified holders or thirty seconds for incomplete ones. No platform-specific alternative here. Provider internals and guarantees were unavailable. These requests do not include T3–T4 writers or coordinate different lock names.

### R3 Time, identity and unique names

Sources are src/lib/files.ts lines 257–305 and 404–417, src/lib/environment/install-record.ts lines 33–46 and src/pin-header-format.ts lines 68–81. O18 uses monotonic elapsed time for waiting and wall time, host, uptime and PID probes for ownership age. T7 uses wall time and modification time. O21 uses the local calendar. O17 requests a random UUID and exclusive open, with no collision retry of its own. No independent clock, host identity, PID lifetime or uniqueness guarantee was found for any host.

### R4 Content and distribution

Sources are src/copy-templates.ts lines 215–304, src/lib/files.ts lines 164–170 and 311–325, src/bundled-scaffold.ts lines 14–31 and src/file-history.test.ts lines 206–248. O3–O13, O17, O21–O24 and O28 depend on runtime UTF-8 conversion and SHA-256 equality for their respective comparisons. Exact versions omit metadata. Canonical values omit specified line-ending differences except for zero-containing input. Both languages rely on separately shipped catalog entries and templates. O28 tests current membership structure outside the run. No runtime assurance of provenance, completeness of past entries or a stable bundle across reads was found.

### R5 Git and callers

Sources are src/scaffold.ts lines 137–157 and 287–357, src/copy-templates.ts lines 423–439, src/resolve-base.ts lines 15–39 and src/pin-header-format.ts lines 32–55. O2 relies on Git's reported root and status under the caller's settings. O6 uses path filters then raw bytes. O19 has a working-directory fallback and O21 tolerates absent identity. No local Git implementation or promise of a stable checkout during the run was found. O8–O11 do not ask Git about individual seeds. No exclusion of other programs or agreement by editors to use O18 was found.

## Where read

All locations below use the absolute base `/Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/`. The rule and direct citations are in specs/packages/scaffold.md lines 74–78, 92–108, 155–163, 249–274.

Source key for the line ranges below

- A = src/scaffold.ts
- B = src/copy-templates.ts
- C = src/lib/files.ts
- D = src/append-agent-specs.ts
- E = src/lib/environment/exports.ts
- F = src/lint.ts
- G = src/lib/environment/install-record.ts
- J = src/commands/export.ts
- K = src/pin-header-format.ts
- L = src/bundled-scaffold.ts
- M = src/lib/environment/placed-record.ts

| Entry | Sources and lines |
| --- | --- |
| H1 | B 30–57, 322–345, 441–466 |
| H2 | B 99–154, L 14–31, A 374–397, D 338–342 |
| H3 | B 215–304, scaffold/.file-history.json 1–86, scaffold/.legacy-file-history.json 1–44 |
| H4 | A 36–58, 137–195, 287–357, B 423–439 |
| H5 | B 441–492, C 164–189, 257–325, 404–435 |
| H6 | D 17–42, 84–107, A 433–443, K 32–86 |
| H7 | M 49–85, E 935–981, 1097–1113, 1146–1165 |
| O1 | src/cli.ts 30–31, 72–85, 93–101, 112–130, A 60–135, 419–448, D 118–145 |
| O2 | A 137–157, 217–235, 287–399, L 21–31 |
| O3 | A 45, 60–65, 181–196, 291–344 |
| O4 | A 47–58, 237–282, B 231–251, 284–295 |
| O5 | D 17–75, 106–211 |
| O6 | B 322–330, 376–439 |
| O7 | B 331–374 |
| O8 | B 441–480 |
| O9 | B 464–474, 483–492 |
| O10 | B 51–58, 479–492 |
| O11 | B 284–304, 446–453, 483–492 |
| O12 | C 206–212, 311–325 |
| O13 | L 14–19, B 99–101, 215–266, 297–304 |
| O14 | D 218–269, 331–369, B 64–72, 411–417 |
| O15 | D 218–234, 271–323, 345–369 |
| O16 | C 353–364, D 281–285 |
| O17 | C 325–342, 381–435 |
| O18 | C 246–306 |
| O19 | A 159–162, 198–215, 404–448, src/resolve-base.ts 15–39, src/create-specs-structure.ts 10–36 |
| O20 | B 107–183 |
| O21 | A 435–442, B 185–190, K 16–99 |
| O22 | src/commands/add.ts 31,119, src/commands/remove.ts 42, src/commands/install.ts 24, src/commands/update.ts 49, src/commands/settle.ts 556–580, E 719–748, 773–776, 858–867, 935–1141, 1146–1165, 1295–1320, 1358–1378 |
| O23 | E 719–726, 819–823, 1031–1042 |
| O24 | src/commands/list.ts 59, E 1176–1217 |
| O25 | J 236–248, 294–338, 378–400 |
| O26 | F 178–211, 1350–1387, 1430–1478, 1505–1543 |
| O27 | F 1574–1618 |
| O28 | src/file-history.test.ts 206–248 |
| I1 | A 137–157, B 34–57, 386–388, 411–417, 464–481, src/resolve-base.ts 15–39 |
| I2 | L 14–19, B 99–104, 144–154, 215–266 |
| I3 | A 45–65, 181–195, 237–282, 404–413 |
| I4 | A 137–157, B 423–439, K 32–55 |
| I5 | D 17–42, 84–145, 313–323 |
| I6 | M 49–85, E 733–748, 983–1076, J 236–248, 294–338 |
| I7 | C 257–325, 404–429, G 50–77 |
| I8 | F 178–211, 1350–1387, 1586–1618 |
| T1 | C 278–306, 353–364, 404–435, B 350–374, 479–492, D 218–234, E 1121–1130 |
| T2 | A 291–357, B 376–417, 464–492, D 244–268, 271–308, C 404–425, E 974–981 |
| T3 | B 64–72, 358–372, 470–491, D 244–248 |
| T4 | B 173–182, 216–266, K 67–86, C 420–425, E 819–823, 1204–1217, F 1430–1478, 1586–1618, J 294–338, src/file-history.test.ts 206–248 |
| T5 | A 287–357, 419–448, B 441–492 |
| T6 | B 51–72, 386–417, 464–481, D 271–351, C 353–364, 420–425, K 74–81 |
| T7 | G 17–77, E 1121–1141, 1204–1217, 1295–1308, A 287–357, 419–448 |
| R1 | package.json 57–65,84, B 51–71, 173–181, 464–491, C 311–325, 404–435 |
| R2 | package.json 98, C 246–306, G 17–77 |
| R3 | C 257–305, 404–417, G 33–46, K 68–81 |
| R4 | B 215–304, C 164–170, 311–325, L 14–31, src/file-history.test.ts 206–248 |
| R5 | A 137–157, 287–357, B 423–439, src/resolve-base.ts 15–39, K 32–55 |

I did not search project history, guard directories, external sources or installed dependencies. I could not follow release-by-release catalog preparation, external callers or editors, Git settings and filters in a running checkout, or the runtime, lock provider and storage implementations. I did not execute commands against a project, simulate concurrent changes or inspect crash recovery outside the shown paths. I followed package operations to their project spec reads, writes and removals, without tracing registry transport, every possible user-directed output or arbitrary aliases of unrelated project data. I did not enumerate individual test fixture mutations.
