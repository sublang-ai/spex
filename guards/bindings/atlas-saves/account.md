<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Stored pipelines and version

Each state folder has one current document slot and one earlier-format slot. The current slot may be absent, unreadable, invalid or valid. A read holds the path, existence and validity flags, error or document, comparison version and public tag. The version is the quoted hexadecimal SHA-256 of all bytes including whitespace, quoted "none" for absence or null for a read failure. Only valid reads expose the version as a tag. Restoring identical bytes restores that tag.

Format 1 has an active pipeline ID or null and an ordered list of pipelines with nonempty string IDs, string names and ordered phases. Each phase has a nonempty string ID, string name, optional string note and list of strings for skills. Additional fields survive validation. The checked copy supplies empty missing notes. Storage uses UTF-8 JSON with two-space indentation and a trailing newline, at most 1,048,576 bytes. The empty document has no pipelines and null selection.

### H2 Save request and page

Each attempt has a folder, text, optional match string and replacement flag. The save holds its initial read, expected version, checked copy, prepared bytes and own token. Each page keeps its own document, tag, latest undo snapshot and grouping key, edit and saved counters initially zero, pending timer, request and deferred keepalive flags, status and possible invalid, unavailable or conflict block.

### H3 Two lock slots

Each folder has a save lock and a separate lock for removing ended save locks. Each can be absent, present without readable details or hold a process number, host name, ISO creation time and token made of the process number and eight random bytes in hex. Each waiter keeps its own wall-clock deadline and sleeping space. Modification time, local host name, system and process running times and process existence inform takeover.

### H4 Prepared and retained copies

A prepared copy sits beside the destination under a temporary name containing the process number and six random bytes in hex. Retained invalid documents have positive sequential candidate numbers within that folder. There is no retained list in memory across saves.

## Operations

### O1 Read current state

Read all current bytes. On missing entry run O2. Other read errors give invalid, marked present, with null version. Otherwise compute the version, decode UTF-8, parse JSON, validate H1 including I2 and measure the checked copy as stored. Parse, shape or size refusal returns invalid with that version. Success returns the original parsed document and tag. No write occurs. Exceptions outside the read and parse handlers propagate to the caller.

### O2 Read the former format

After absence, read and parse the older slot. Accept an object with a workflows list and no pipelines key. Transfer the list, keeping other fields, validate and measure as in O1. Return the checked copy or, on read, parse, shape or size refusal, a fresh empty document. Both are valid absent reads with the same absence tag. Neither changes either slot.

### O3 Serve a read

Starting the server scans skills and listens on loopback. A rescan refreshes the scan alone. Requests require the loopback address or localhost with the listening port, else 403. A pipelines GET runs O1 and returns 200 with document and tag or 409 with invalid details and path. Responses request no caching. Other methods at that address apart from PUT get 405 after header checks. Unhandled request errors reach a 500 response attempt.

### O4 Print pipelines

The command without put rejects a match argument alone. Otherwise O1 supplies the document and tag to print together. Invalid state ends with a diagnostic and failure. No lock or write.

### O5 Load the page

A served page requests O3 alongside atlas and settings. Atlas failure stops loading. Store the tag, block and normalized document. A successful response with unreadable JSON supplies null content, a 404 supplies null content and tag without blocking, invalid state blocks as invalid and other errors block as unavailable. Missing content normalizes to empty. An embedded page instead reads its own payload and disables saving.

### O6 Reload after a block

Request O3 again, update the block and clear undo. If unblocked, replace the local tag and document, mark the current edit counter saved and drop a missing phase selection. Otherwise retain the local document and tag. Set status idle.

### O7 Edit on the page

On an unblocked live page snapshot the document, apply the change, mark dirty and retain the snapshot for undo. Each dirty mark increments the counter and resets a 400 ms timer for O13. Blocked or static edits stop. The following actions use this path unless stated otherwise.

### O8 Change pipelines

Creating appends and activates a fresh ID with one blank phase or preset phases. Optional keyword placement with matches is a second O7 edit filling those phases. Renaming takes a changed nonempty answer. Duplicating inserts a renamed copy after the original with a new ID and activates it. Confirmed deletion removes the pipeline including placements and selects the first remaining ID or null. Missing selections and cancelled prompts stop. Switching to another pipeline changes the active ID and ends the note run without a snapshot, marking dirty only in live mode.

### O9 Change phases

Append an empty phase with a fresh ID, rename a found phase with a changed trimmed nonempty name, reorder a found phase to a different bounded index or remove a found phase including placements, confirming when populated. Missing targets or cancellation stop. Typing a note updates it directly and marks dirty each time, retaining the first snapshot in a run keyed by pipeline and phase.

### O10 Change placements

A menu or drag adds the skill if absent, removes all matching strings from a source or moves by removal then addition in one edit. Same-source moves stop. Missing phases skip their part. The edit wrapper marks dirty even for an unchanged list.

### O11 Undo

With an editable page and latest edit, consume its snapshot, restore the normalized document, keeping a subsequently selected pipeline if still present, and mark dirty. Otherwise do nothing.

### O12 Hide or retry

Page hide or hidden visibility requests O13 with keepalive when counters differ. Retry after an error increments the counter and calls O13 immediately. Before leaving, outstanding changes or error status request a browser warning.

### O13 Send the page edit

Cancel the timer. Stop if static, blocked or already saved without error. If already sending, remember a keepalive request and return. Otherwise mark sending, capture the counter and issue O15 with compact JSON and the held tag if truthy. Request keepalive only when requested and under 60,000 encoded bytes.

A 412 blocks as conflict and an invalid-state 409 blocks as invalid. Both clear undo and release the sending flag. Other unsuccessful responses or transport errors clear sending and deferred keepalive, show error and leave the edit for retry. Success adopts a returned tag, then attempts to read the body, marks the captured counter saved and adopts a returned normalized document only if no newer edit exists. Clear sending and deferred keepalive, passing the latter to an immediate follow-up if the counter advanced. Otherwise show saved. A missing response does not undo a server write.

### O14 Start fresh

The page sends empty H1 directly via O15 with replacement requested and any held tag. Success adopts the returned tag if present and returned document or empty fallback, clears block and undo, and marks the current counter saved. Failure shows a notice. This path does not take the page sending flag.

### O15 Receive a save

After O3's host check a PUT needs the Atlas header equal to 1 and JSON media type, else 403 or 415. Accumulate chunks, refusing over 1 MiB with 413 and connection close, or on stream error attempt 500. Decode UTF-8. Pass the received If-Match unchanged and replacement true only for the replace-invalid header equal to 1 to O17. Return its status, body and any truthy tag. Busy gives 503 with one-second retry advice. Other thrown save errors give 500.

### O16 Put from the command

Require a match argument, adding surrounding double quotes unless already quoted. Read the entire named input or standard input as UTF-8 before locking. Input failure ends here. Invoke O17 without replacement. Status 200 prints the new tag even when the document has an error field. Refusals, busy and thrown errors produce diagnostics and failure exit status.

### O17 Decide a save

Reject text over 1 MiB encoded as UTF-8 with 413 before locking. Run O18, then O1. While holding the acquired token:

1. For replacement reject valid state with 409 and current tag. Ignore any supplied match on this branch. For ordinary saves refuse invalid state with 409, missing match with 428, then unequal match with 412 and current tag.
2. Parse the proposed JSON and validate H1 and I2, refusing either failure with 400. Measure the checked form and refuse over 1 MiB with 413. None of these refusals writes the document.
3. Remember O1's version. For replacement of present invalid state run O23, then change the expectation to absence. Run O24.
4. On a detected version difference run O1 again for the tag of a 412 response. Lost ownership throws busy. Other errors in the move or publication path return 500. Earlier unexpected exceptions propagate. All exits from this protected work run O22 before returning to the caller.

### O18 Wait for the save lock

Create missing directories recursively requesting owner-only access. Set a deadline one second ahead. Try O19 on the main slot. Success starts protected work. On occupancy run O21. If it reports gone retry immediately, otherwise check the deadline, throwing busy at or past it, else wait synchronously for 20 ms and retry acquisition first. Errors propagate. The deadline is tested only after unsuccessful removal or a kept lock.

### O19 Claim either slot

Generate a fresh token. Exclusively open for creation requesting mode 0600. An existing entry returns occupied. Other open errors propagate. Write H3 through the descriptor, then close. On record construction or write failure attempt forced removal by name without comparing tokens, propagate failure and still attempt close. A close failure propagates before the caller receives a token.

### O20 Classify either lock

Read and parse the lock, substituting an empty object for missing, unreadable, malformed or non-object content. Parse the time, falling back to a separate modification-time lookup. Failed fallback means keep. For another host or a process number other than a positive safe integer, classify ended only at age strictly greater than ten minutes. For local positive IDs classify ended if made before wall time minus system uptime. For this same process number otherwise compare with wall time minus process uptime and classify ended only if older. For another local number probe with signal zero and classify ended only on ESRCH.

### O21 Remove an ended lock

Classify the main slot by O20. If kept, separately test existence and report gone only on a negative test. If ended, try O19 for the second slot. If occupied, classify that slot, forcibly remove it by name if ended and report no success this round. If acquired, classify the main slot again. If kept, report the result of a fresh absence test. Otherwise read the second token, stop unsuccessfully on mismatch, then forcibly remove the main name and report gone. Always O22 the acquired second slot on exit. Removal exceptions propagate.

### O22 Release either slot

Read the lock anew as in O20 and compare just its token to the acquired token. If equal, separately remove the name with missing entry tolerated. Ignore cleanup errors. No action on mismatch.

### O23 Retain invalid content

Probe backup numbers from one until an existence test returns false. Run O25. Then rename the current entry to that number. Failure stops replacement. Success leaves the current name absent and the retained entry in place even if O24 later fails.

### O24 Publish the checked copy

Ensure the folder exists again, choose H4's temporary name and encode H1. Create or truncate the temporary entry requesting mode 0600. Write the bytes. Run O25. Then rename the temporary entry over the current name. On write, check or rename exception attempt forced temporary removal, ignore cleanup errors and pass the exception to O17. After success compute the tag from prepared bytes and return 200 with checked document and tag, without reading the destination again. No rollback follows a later error.

### O25 Final comparison

Read current bytes afresh and compute their tag, using absence on missing and null on other read failures. Compare to O17's expectation including null equal to null. On difference stop as changed. Otherwise separately read and parse the main lock and compare just its token, throwing busy on mismatch. Return to the caller for its rename.

### O26 Export

After scanning, run O1 without locking. Embed valid content or warn and use empty pipelines. Read configuration and viewer, fill the embed marker, make parent folders and write HTML directly to the requested output. Missing output, scan, settings, viewer or embedding failure precedes writing. Output failure can leave partial content. The output path is caller-selected, including a state entry if so named.

### O27 Write a scan

Scan and print JSON or summary, or create parent folders and write directly to the named output. With a state entry as output this creates or truncates that entry without taking either lock. Earlier scan failure makes no write and write failure can leave partial output.

### O28 Read by other names

The digest command reads any named inputs and prints hashes for successes, failing after reporting unreadable inputs. The skill text endpoint can read a state entry inside a scanned skill via its relative path, subject to real-folder containment, regular text and 512 KiB checks. Neither takes a lock or changes the entry.

### O29 Pin a translation

Given translation targets, identify shared sources and file aliases, read candidate text and source bytes and prepare digest edits. Check mode and preflight refusals make no writes. Otherwise write each changed translation directly, stopping on failure with earlier writes retained. This reaches state content only through overlapping paths or links accepted as translations. There is no pipelines lock here.

### O30 Stop or intervene externally

The server handles a first interrupt or termination signal by unregistering handlers and closing the listener and connections. Abrupt process loss does no further cleanup. Completed changes remain, including any acquired lock, prepared bytes or retained copy reached so far. Subsequent saves use O18 and do not restore backups or resume temporary writes. An outside editor can independently create, alter, replace or remove entries. Its own sequence and stopping behavior are outside this code.

## Identification

### I1 State location

The command and server resolve the state option against the working directory or use the Atlas folder in the user's home. Each fixed role in H1 and H3 selects zero or one directory entry per lookup. Different paths may lead to the same folder. Reads follow links. Rename addresses the directory entries.

### I2 Document members

Validation requires distinct pipeline IDs in one document and distinct phase IDs within each pipeline. Active must be null or match exactly one pipeline. The page shows the match or the first available pipeline, then finds a phase by ID there. Skill strings need no matching installed skill and may recur. Commands and PUT replace the whole ordered document without merging IDs.

### I3 Versions and ownership

An ordinary match is exact string equality with one current tag. No prior reads are indexed. Many histories can give that tag. Each token comparison selects the one named slot and tests its parsed token, with absent details yielding no match. Host and process select the local process probe only under O20. No process start identifier is queried for another process.

### I4 Other names

Many backups may exist. O23 takes the first negatively tested number. O24 uses one generated name without looking for alternatives. O26–O29 use the caller's selected paths or matching translation candidates. The skill endpoint takes the first matching skill ID.

## Together

### T1 Shared writers

O13–O17 share O18–O25 for the same folder. Successful exclusive creation precedes writing the record. While a main lock is kept, another attempt waits, retries or returns busy. After acquisition it reads current state anew. O21 uses a second exclusive claim for competing removers. A main claim does not consult that second slot. Neither classification and removal nor token comparison and removal is one operation.

### T2 Repeated runs

Two commands, two servers or a combination may proceed concurrently, as may separate pages. Within one server request bodies can overlap but synchronous O17 work blocks further callbacks there. An ordinary page send defers another O13 until its answer. O6 and O14 have no such flag and repeated calls can overlap. O7–O12 can advance local edits while a request is outstanding.

### T3 Before protection

O15 receives the body and O16 reads input before O18. O3–O6 and O26 obtain O1 independently of writers. O2 is a separate later read. A reader can see absence between O23 and O24. The earlier-format content never participates in O25.

### T4 Outside protection

O26–O30 and independent filesystem users do not take the save lock. Each O25 version read, token read and subsequent rename is separate. A writer can run between them. A paused holder resumes at its next step even if O21 ran meanwhile. O22 also reads and removes separately.

### T5 Indirect changes

O7–O12 reach storage only through O13, O15 and O17. O14 uses O15 directly. O23 and O24 share one original claim but each runs O25 against a different expectation. O19 and O22 also operate on the second slot during O21.

## Relied on

### R1 Name claims

[Node 18.20.8 file system flags](https://nodejs.org/docs/latest-v18.x/api/fs.html#file-system-flags) and posix-file-publication-1 cover O19's exclusive write-open on a conforming POSIX.1-2024 filesystem in a stable directory with no unrelated failure. [POSIX open](https://man7.org/linux/man-pages/man3/open.3p.html) also describes atomic claim. A present name including a dangling link prevents creation. Subsequent record writing, closing, inspection and removal are separate. Node cautions about network filesystems. O24 and direct outputs use ordinary write mode. No corresponding project promise found for Windows.

### R2 Publication and reads

Posix-file-publication-2 through -4 and [POSIX rename](https://man7.org/linux/man-pages/man3/rename.3p.html) describe successful same-directory replacement of a distinct prepared regular file in a stable conforming directory. O24 publishes in one name change, replacing a destination link itself. Existing open readers retain old contents and new lookups see either old or new across replacement. Failure other than EIO preserves the existing destination. O23 uses the same operation but does not establish a regular source. No earlier comparison is part of rename. The contract excludes crash persistence and does not cover in-place output, concurrent changes to prepared content, or the pair of renames as one operation. No equivalent project contract found for non-POSIX storage.

### R3 Runtime, digest and randomness

The skill declares Node 18 or later. [Node 18 crypto](https://nodejs.org/docs/latest-v18.x/api/crypto.html) supplies byte hashing when the algorithm is available and strong pseudorandom bytes for O1, O19, O24 and O25. No promise found of unique tokens, unique temporary paths or a distinct tag for every save. [Node filesystem operations](https://nodejs.org/docs/latest-v18.x/api/fs.html) run synchronously here, blocking that event loop alone. No separate project contract found for runtime versions or other processes.

### R4 Host and time

[Node OS](https://nodejs.org/api/os.html) and [process](https://nodejs.org/api/process.html) provide host name, elapsed system and process seconds and a signal-zero existence probe for O19–O21. O18 uses a wall-clock deadline and timed wait. No project promise found of synchronized or monotonic wall time, exact scheduling, shared process visibility, unique host names, process number continuity or equal clock precision across Node 18+ hosts. O20 uses observed values and treats probe errors other than ESRCH as kept.

### R5 Callers and editors

No outside contract found binding an O15 or O16 caller to a particular earlier read, guaranteeing browser delivery or response order across requests, or requiring unrelated writers to observe either lock. O13 and O14 use the tag held at send time. O17 uses only received conditions and its own reads. O26–O30 have no such comparison.

## Where read

Paths below are relative to `skills/skill-atlas/` except where prefixed with the repository root marker `/`. S means `scripts/lib/state.mjs`, A means `scripts/atlas.mjs`, B means `scripts/lib/server.mjs`, V means `assets/viewer.html`.

- H1 S 23–25, 159–249, 284–289
- H2 V 858, 1463–1534, 1602–1640, S 431–468
- H3 S 291–409
- H4 S 265–278, 478–487
- O1 S 159–181, 206–249
- O2 S 184–206
- O3 A 277–295, B 27–75, 96–119, 205–214
- O4 A 190–200, 227–237, 307–312
- O5 V 1102–1128, 1221–1274
- O6 V 1543–1557
- O7 V 1463–1473, 1602–1625
- O8 V 1696–1745, 3311–3321
- O9 V 1660–1695, 3456–3471
- O10 V 1644–1659, 3159–3161
- O11 V 1626–1641, 3483
- O12 V 1588–1600
- O13 V 1474–1542
- O14 V 1558–1577
- O15 B 14–18, 30–46, 75–87, 182–214
- O16 A 201–225, 234–237, 307–312
- O17 S 431–475
- O18 S 291–328
- O19 S 330–349
- O20 S 351–359, 372–384
- O21 S 392–409
- O22 S 351–366
- O23 S 463–466, 478–487
- O24 S 265–289, 467–473
- O25 S 251–258, 324, 351–361, 457–461
- O26 A 264–275, `scripts/lib/export.mjs` 17–42
- O27 A 152–159, 256–262
- O28 A 174–188, B 125–180
- O29 A 249–254, `scripts/lib/pin.mjs` 146–217
- O30 A 296–305, S 265–279, 312–349, 431–487
- I1 A 134–149, 192–193, S 159–165, 184–195, 291–315
- I2 S 214–249, V 1124–1133, 1644–1654
- I3 S 351–384, 438–461
- I4 S 265–273, 478–487, A 152–159, 175–188, 249–273, B 125–149
- T1 S 312–409, 431–475
- T2 B 30–46, 75–87, V 1486–1577
- T3 S 159–203, 463–467, A 201–212, 268, B 70–81
- T4 S 265–278, 364–409, 457–467, A 152–159, `scripts/lib/export.mjs` 31–42, `scripts/lib/pin.mjs` 208–217
- T5 V 1467–1497, 1559–1564, S 392–409, 457–468
- R1 S 265–273, 331–348, `/spex-packages/sublang/posix-file-publication/spec/posix-file-publication.md` 10–23, 69–74
- R2 S 251–279, 478–487, same contract 10–40, 69–74
- R3 `SKILL.md` 5, S 207, 268–278, 331–341
- R4 S 312–322, 341, 372–384
- R5 A 201–212, B 75–86, V 1477–1534, 1559–1577, S 437–445

Searched `/specs/packages/` recursively and followed `/specs/map.md` outside that tree. `/spex.lock` lines 1–3 lists no packages. Read `/specs/packages/skill-atlas.md` and the publication contract in full. The Open Group 2024 pages for open and rename were inaccessible. Compared the contract with the linked POSIX programmer's manual and Node documentation. Did not inspect every Node release, browser, filesystem implementation, user-selected viewer, arbitrary alias in other applications or external editor. No project history or other guard material searched.
