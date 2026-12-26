<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the request-files binding observes

The [binding declaration](binding.yaml) names four events. The [driver](binding.mjs) runs each sequence with a fresh home and project under the OS temp folder. The library's [stand-in registry](../../../src/testing/standin-registry.ts) on `127.0.0.1` answers in place of the public registry, which a new `spex.yaml` names. It has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `edit(lock, to)` | Someone else, in any editor. The driver, not the code, chooses the moment. | It writes the file in place with one plain `writeFileSync`, or removes it, taking no lock. |
| `begin(add, fresh, early)` | The person runs [`spex add acme/added`](../../../src/commands/add.ts) or [`spex update`](../../../src/commands/update.ts), called as the command line's own command in the copy. | Before the call the driver removes both files where `fresh`, and the registry gets a release of every package, newer than any text's. The driver keeps what both files hold. It holds the add's first answer, makes the early edit, a plain write of `second`, and lets the answer through. Then it waits for the command to ask for the index its solution needs. A command that ends first fails the binding. |
| `resolve(atWrite)` | The registry, and someone else where `atWrite` names a file. | The driver lets the index, the version records and each chosen release's `meta.yaml` through, then waits for the command to ask for an archive or end. It makes the edit at the write, a plain write of `second`, inside the command's first call that would make that file or a temporary file beside it. |
| `finish(denied, late)` | The registry, the file system where `denied`, and someone else where `late` names a file. | The driver lets the archives through and awaits the command. It makes the late edit, a plain write of `second`, inside the command's first call that would make something in `specs/packages/`. |

Every request passes through the global `fetch`, where the driver holds the answers. No sleep decides an order. A command that neither waits nor ends within 60 seconds fails the binding, as do a request to any other origin and an error that is no refusal.

`spex add` asks for the index twice. The first answer gives it the newest version, to word its request. It then reads `spex.lock` for the last time and resolves. The driver holds that answer too, for the early edit: an edit of `spex.yaml` there comes after the add's reading and has to stand, and one of `spex.lock` comes before the add's last reading, so the add may replace it.

**The bytes.** `first` requests or locks `acme/kit` 1.0.0, `second` `acme/tool` 1.0.0. The library's own resolution writes the two texts of `spex.lock`. An add writes a request no text holds, and a lock written here records a release newer than any text does, so what a command writes is never one of the texts and its archive is never in the store.

- `kept`: the file holds what the last `edit`, `early`, `atWrite` or `late` gave it, or else what stood as the command began, by its bytes or its absence.
- `written`: the file holds the bytes this command wrote there. The driver reads both files before a command goes on, around an edit made while it runs and after. Nobody else writes in between, so other bytes are the command's own. Those it found there when it began, or in `spex.lock` those of an early edit, are its undo and do not count as written. What the command prints is never used.

**The denial.** The placed packages each provide one spec and no skill, so the first placed file goes to `specs/packages/`. For the time of a denied `finish` a broken link stands in that folder's place, one of the obstacles cli-2 lists, and the folder itself stands aside. No one can make a folder there, root included. A command that writes there all the same, or succeeds, fails the binding.

**The edit at the write.** The versioned write makes a temporary file beside the target, compares the target with the version given and renames. The edit comes as that temporary file is made, after `settle()` compared both files and before the write's own comparison, which alone can find it. A temporary file made elsewhere would leave the edit to the rename, after that comparison, and report sound code as a breach: the driver then needs another moment. An add whose files nobody touched must come to its write of either file, and an update to its write of `spex.lock`. One that does not fails the binding.

**The late edit.** The driver replaces the synchronous calls of `node:fs` that make an entry: `mkdirSync`, `openSync` for writing, `writeFileSync`, `copyFileSync`, `cpSync`, `renameSync` and `symlinkSync`. The first one that names `specs/packages/` or a path in it, today the `mkdirSync` in `placeSpecs()`, makes the edit once and then goes on as Node's own, to succeed or to meet the broken link. It comes after the install's comparison and those `settle()` and the export make before placing, and the command waits for no request in between, so no other event could reach that moment. A command whose files nobody touched while it waited must come to that call. One that does not fails the binding, whether or not `late` names a file.

## cli-32

### Reading the [account](account.md)

This revision changes nothing the guard checks. For each write, restoration or removal, cli-31 asks whether that file still holds the bytes or absence the command last read or wrote there.

#### Outstanding

- A second command or host can start from the same bytes. The guard cannot tell who acquired, waited for, lost or recovered the lock, or whether a rival saved after comparison or just before rename or unlink. Replacement and withdrawal over that save go unchecked. A later command starting from the files, tree and cache left by the first is also missing, so its fresh comparisons go unchecked.
- The two files can start independently absent, unreadable or invalid. The guard misses which saves can proceed, including update over a replaceable bad lock, and which undo must restore bytes or remove a creation. It cannot tell raw bytes apart where decoding gives the same text.
- The guard misses saves and undo for folder add and for remove, including removal of the last request. Install's second request read and choice to reuse or resolve a lock leave the version used for a new lock unchecked.
- Update's empty conversion leaves both saves, the check between them, conditional restoration and the versions read afresh afterwards unchecked.
- A refusal, failed resolution or unchanged proposal can skip either save. The guard misses a write on those paths and which files an undo then touches.
- Between paired reads or saves, an edit of the other file can stop the next save or escape that check. The guard misses which version stands at each change. At the early, write and placement hooks it also misses deletion, changes to both files and choices beyond `second`, including putting published bytes back before undo.
- If the lock write is busy or denied, the command can undo just the request write. Release or directory sync can fail after a change but before the caller records it. The guard misses which published version each later restoration or removal uses.
- Live folders, Git, cached content, tree reuse, a missing or busy managed directory and later placement checks can change whether undo runs. Edits after download, between separate restorations or after either fails go unchecked at the next change.
- **Question for the person (as read, no run has shown it).** Does “only while” cover an editor or unversioned writer ignoring the lock? After the byte comparison even a successful ownership check appears to let the command overwrite or unlink a new edit. DR-111 limits mutual protection to participants (`src/lib/files.ts:355–358,420–425`).
- **Question for the person (as read, no run has shown it).** Does the rule follow the name or the linked file, and does an indirect write count? Reads follow links, rename and unlink act on names, and separate names can have separate locks. The statement below that placement writes neither input assumes distinct destinations. Placement appears able to append through an in-project `.gitattributes` link to either input without comparing its version (`src/lib/environment/exports.ts:443–454,798–811,1373–1378`).

#### Gaps in the evidence

- Both translations judge `resolve` and `finish`. A change reversed between readings can disappear. After a late edit, `other` alone cannot distinguish removal, prior bytes and unrelated bytes (`binding.mjs:254–264,287–294`).
- The driver changes names of different lengths in place. It does not isolate equal-length edits with timestamps preserved, comments or formatting alone, or replacement by another entry holding equal bytes. The put-back case uses two writes, though `edit` also allows removal and recreation.
- Only bare add and update run here. No explicit version, separate edit between resolution replies or real registry behavior is shown. The stand-in controls the waits. Denial uses a broken link. The filesystems exercised are unspecified. Windows skips directory sync. Exclusion and the bytes visible across machines remain open.
- No case in `guard.yaml` expressly covers adopting and later restoring an early lock edit, an archive edit stopping placement without undo, or the forbidden removal of a newly made lock over an edit.
- No probe brings in the ordinary tests below. The sink list also misses the generic restoration write and conversion's lock write.

#### Where the entries go

The account gives the code locations under “Where read”. The table separates what the model holds today from work still **outstanding**.

| Entries | In the model |
| --- | --- |
| H1, H2, H3, I2 | `begin` gives both files their starting contents. `edit` changes either. Each file has its own last reading or write. Independent starts, raw versus decoded and proposed text, read errors, linked destinations and a return to published bytes are outstanding. |
| H4, O20, O21, O22, I5, R1, R2, R3 | `atWrite` precedes the writer's comparison. `finish` gives the result of restoring or withdrawing. Separate preparation, acquisition, time and process answers for recovery, comparison, ownership check, rename or unlink, release and failures after publication are outstanding. |
| H5, I3, R4 | The command, valid texts, successful solution and placement denial fix the choices here. Parsing, membership, source and reply choices that change the proposed bytes, refusal or later work, and a host's supplied expectation are outstanding. |
| O1, I1 | One project fixes the two destinations at setup. Refusal and whether calls choose the same destinations are outstanding. |
| O2, O3, O4, O5, O11 | `begin` keeps a bare add's first request reading and later lock reading. The other entries into the edit, validation, refusal and unchanged or empty results are outstanding. |
| O6, O7, O12 | `begin` and `resolve` keep ordinary update's lock-only write and add's resolution. Install's reread and bypass, update's fresh inputs after conversion, accepted bad locks and unsuccessful resolutions are outstanding. |
| O8, O9, O10 | Outstanding throughout, from strict decoding and eligibility through the two conditional saves and request restoration. |
| O13, O14 | `resolve` keeps save order and a lock conflict after requests were saved. Skips, intervening comparisons and the difference between publication and successful return are outstanding. |
| O15, O16, O32, I4, T4 | `finish` separates an archive conflict from placement denial. Live currency, reuse, tree identity and protection, repeated checks, later disk readings and other failures are outstanding. |
| O17, O18, O19 | `finish` undoes a denied add per file, preserving a late edit. Other failure choices, partial undo and independent attempts with a gap or a failure are outstanding. |
| O23, O24, O25, O26, O27, O28, O29, O30 | Outstanding as rival writers. A plain `edit` gives only the result, without the host's reads, decisions, ownership or competing saves. O25 also carries the command's lock save in `resolve`. |
| T1, T2, T3, T5, T6 | `early`, `edit`, `atWrite` and `late` place outside changes around one command. Separate calls, overlapping work, distinct locks, unprotected writers in the final interval and the state left for another call are outstanding. |

**Left out**

- O31, O34, O35 and O32 for discovery alone use their own snapshots to list or locate packages. No later command takes its version from them.
- O33 prepares modules and links elsewhere. A write reaching an input through another name belongs with T5.
- O36–O39 choose a registry for search or account work. O40 and O41 use the inputs for export or publication. None hands its reading to a guarded save.
- O42, O43 alone return readings to the caller. O44 discards O8's plan after choosing refusal wording. Keep a reading wherever a writer uses it.
- H1–H5, I3, R4 in part. Once eligibility, currency, proposed bytes and the next operation agree, the writers use no display wording, notice order, diagnostic ancestry, export attribution or further package metadata (`src/commands/settle.ts:420–428,495–505`).

**Open** — R1–R3 on shared filesystems and across machines. The calls and clock readings establish no general visibility or clock agreement. Whether exclusion holds and which bytes a comparison sees there remain unchecked.

#### Where paths meet

- O1, I1 reduce to setup once refusal or the actual pair of paths is known. A completed command can supply the next one's starting files, tree and cache once protection ends. An overlapping command keeps its own earlier readings (T1–T3).
- O2–O5 meet at O11. A supplied version replaces inference after the same index wait. Folder validation takes its place. Remove has no such wait and can empty the mapping. All successful paths keep the initial requests across that work, validate the lock first and take its version again in O11. Only the bare add is driven.
- O6 and O7 share O12 only after install checks availability, rereads requests and strictly reads the lock, or update finishes conversion and reads anew. Install can stop with both absent or take a current lock straight to O15. Update can keep a rejected lock's raw version for replacement. Successful resolution replies share one wait only where the retained versions and resulting saves agree. The resolver never assigns the caller's versions (`src/commands/settle.ts:390–409,442–505`).
- O9, O10, O13, O14 via O25, and the replacements in O18 and O19 share O20. Conversion checks the lock before saving requests. A request mismatch before the lock save stops there. An exception from the lock save itself, even a conflict, starts O10 if requests changed. O10 expects the converted digest (`src/lib/environment/reformat.ts:55–70`).
- Ordinary saves compare requests then lock before each changed file. O17 leaves a first save standing on a plain conflict but can undo it on denial. Only an edit gets this undo. O18 then O19 skip unchanged versions, restore original bytes by O20 or withdraw creations by O21 under the remembered written version. Failure of O18 still permits O19 (`src/commands/settle.ts:414–435,495–508`).
- O15 reaches O16 through reuse or a swap. Reuse skips the swap check. A missing managed directory adds a check before creation. Swap and placement take T4 separately. After O16's raw lock check, O32 can accept a missing disk lock or a differently spelled equal lock. An edit can thus stop one path before another reaches undo (`src/lib/environment/current.ts:37–61`).
- O20 and O21 share O22 for versioned changes. I5 distinguishes a running local holder, a dead one and a foreign one old enough for recovery. A lost lock can stop the change at verification. A rival just after comparison tests whether the comparison itself was protected. A rival at the rename or unlink tests ownership then. Neither stands for a writer ignoring the lock (T5).
- O24, O26 and O27 share O23's request read, neighboring lock validation and O20 save even for unchanged text. O25 takes a supplied digest or absence to O20. Omitting it bypasses comparison and ownership. O29 uses O28's prepared request or no-op, then can separately create a lock expecting absence. O30 creates only missing requests. None carries protection across saves (T6).

#### Other evidence

The [candidate study](../../../docs/guard-candidates/defects.md) records at lines 84–92 what was tried on later code. The three defects repaired by `0dca0584` predate the CLI command. The study reports catching the restored request save, the unchecked lock save and each half of it, and unchecked restoration and removal at `a222b2b0`. The faults below also distinguish when the request version was taken and whether undo checks the lock independently.
The removal race (`22e05139`) and competing renames (`363df294`) remain outstanding. Leaving both files standing after blocked placement (`44d9cf82`) concerns cli-2. Stale installation and placement concern environments-7 and a stale derived lock environments-5. They can affect which changes follow. `cli-31` governs a change when made.

The ordinary tests, as read, add these histories outside the guard.

- `src/file-locks.integration.test.ts:87–112,131–145,214–253` tries a child writer at rename, changed or busy removal, recovery, lost ownership and an unversioned write. It does not pause just after comparison or put a save inside a command's undo before unlink.
- `src/lib/environment/reformat.integration.test.ts:133–164,176–200` tries edits, a failed second save and successful and failed restoration in the helper, without update's fresh reads.
- `src/package-publish.integration.test.ts:1055–1196` tries placement blockers, a busy lock or tree, partial undo and competing installs. The denial fixture injects an error into a packed CLI. The installs contend over the tree.

### What the driver stages

The rule speaks of what a file holds when a command writes it, so the driver stages the edits that part it from what the command last read or wrote, and reads the files afterwards.

[`settle()`](../../../src/commands/settle.ts) compares both files with the versions read once the index has arrived, whether resolution succeeded or not, and again before each write. Each write is also refused by [`publish()`](../../../src/lib/files.ts) under the version given.
After both writes, [`install()`](../../../src/lib/environment/install.ts) fetches the archive. `assertCurrent()` then ends the command as a conflict if either file changed, before anything is placed. Only a failed write, such as a denied placement, leads an add to its undo in `failedWrite()`. An update has no such undo.

The model therefore needs an edit at the write, which only the write's own comparison finds, and two moments for an edit after both writes:

- while the archive is awaited: the command ends at the install and never comes to the placement, so no `late` edit is made. The edit stands, and the other file keeps what the command wrote;
- at the first placed write, `late`: every comparison before the placement has passed, and only the undo's own can still find the edit. An add whose write is denied puts back the file nobody edited and leaves the other. An undo that restores or removes without comparing loses the edit here and nowhere else.

Untested paths:

- an edit between a write's own comparison and its rename, between its two writes, between the archive's arrival and the first placed write, or between two steps of the undo, as between its comparison and its write;
- a second command after the first, which reads both files anew;
- an update of a project with no `spex.yaml`, which ends at once;
- an update that first brings a project with no package from format 1 to format 2, which writes `spex.yaml` too and puts it back where the lock cannot be written. Every text here holds a package, so the driver never meets it. The [conversion tests](../../../src/lib/environment/reformat.integration.test.ts) try edits between its writes;
- one of the two files absent and the other present as the command begins;
- an early edit, one at a write or a late one that removes a file or gives it another text than `second`;
- an edit between two answers of one resolution;
- another Spex process at the same moment, whose lock beside the file storage-70's tests cover;
- `spex remove`, which reaches the same writes and undo as an add, and `spex install`, which writes the lock the same way. Of these the [publication tests](../../../src/package-publish.integration.test.ts) try a remove whose installed tree is busy, which puts both files back, and concurrent installs;
- another failure an undo follows, as a denied write of the lock, a busy installed tree or a denied placement of a skill;
- a resolution that fails or finds no solution;
- a request for a folder or a Git repository.

Paths the observation cannot see: a write undone within one event, an edit that puts back the very bytes the command last read, which the rule allows it to replace, and a first placed write made through another call than those named, which fails the binding.

## The code the rule depends on

| File | Why the rule depends on it |
| --- | --- |
| [`commands/settle.ts`](../../../src/commands/settle.ts) | `settle()` keeps the versions read, checks them and writes both files. `failedWrite()` undoes an add. |
| [`commands/add.ts`](../../../src/commands/add.ts) | `add` reads `spex.yaml` and hands `settle()` that reading, its bytes and version. |
| [`commands/update.ts`](../../../src/commands/update.ts) | `update` settles with no request to change, after `reformatEmpty()` has brought a project with no package to format 2. |
| [`commands/environment.ts`](../../../src/commands/environment.ts) | `readRequests()` and `readLockForUpdate()` give each file's bytes with the version of those same bytes. |
| [`lib/files.ts`](../../../src/lib/files.ts) | `readVersioned()`, `writeVersionedBytes()` and `removeVersioned()` compare the file with the version given and replace or remove it under its lock. |
| [`lib/environment/lock.ts`](../../../src/lib/environment/lock.ts) | `writeLock()` passes that version on, and writes under none where none is given. |
| [`lib/environment/reformat.ts`](../../../src/lib/environment/reformat.ts) | `emptyReformat()` writes both files, each under the version read, where neither holds a package, and restores `spex.yaml` under the version it wrote. |
| [`lib/environment/install.ts`](../../../src/lib/environment/install.ts) | `assertCurrent()` ends the command where a file was edited while the archive was awaited, before anything is placed. |

The model takes as given the texts written, from [`requests.ts`](../../../src/lib/environment/requests.ts) and [`resolve.ts`](../../../src/lib/environment/resolve.ts), and the placement in [`exports.ts`](../../../src/lib/environment/exports.ts). None of them writes either file for these commands. A change there does not count as a change to the guard's code, but every run still tests the code.

## Sinks

`sinks` names the calls that write `spex.yaml` and `spex.lock` in a command, `writeVersionedBytes(requestsFile` and `writeLock(lockFile`, and the one that removes either, `removeVersioned(file, written`. Its other caller, in `append-agent-specs.ts`, removes an agent's instruction file.
The undo's own write, `writeVersionedBytes(file`, is spelled as many other writes are and is no sink. Nor is a writer that names its file otherwise, as `editRequests()` in `requests.ts` does for a host of the library.
`emptyReformat()` in `reformat.ts` holds the first sink where it writes and restores `spex.yaml`, so the file stands under `code`. Its write of the lock, `writeVersionedBytes(lockFile`, is spelled otherwise and is no sink.
Three tests are held apart: `file-locks.integration.test.ts` tests the removal itself, and `placement.integration.test.ts` and `resolve.integration.test.ts` each write a lock of their own to install from.

## Kept faults

| Fault | What it changes | The forbidden cases it reproduces |
| --- | --- | --- |
| `requests-version-read-late` | The version `spex.yaml` is written under is read after resolving. | an edit while resolving is lost |
| `requests-version-read-at-settle` | The version `spex.yaml` is written under is read as settling starts, not with the add's own reading. | an edit while the add words its request is lost |
| `lock-version-read-late` | The version `spex.lock` is written under is read once more after resolving. | a lock changed while resolving is lost |
| `lock-under-no-version` | `spex.lock` is written under no version. | a lock edited at its write is lost |
| `version-compared-early` | A versioned write compares before it makes its temporary file. | an edit at the write is lost; a lock edited at its write is lost |
| `undo-restores-unchecked` | The undo restores a file without comparing. | the undo writes over an edit; the undo writes over a lock |
| `undo-removes-unchecked` | The undo removes a new file without comparing. | the undo removes an edit |
| `undo-trusts-the-lock` | The undo compares `spex.yaml` alone. | the undo writes over a lock |

Each is one change made by hand on today's code.
Past defects of the rule are found when they are restored on it: before 0dca0584 the core wrote `spex.lock` under no version and made no check after resolving, which the edits while resolving show. With today's check kept, only the edit at the write shows it.
Two defects lie outside what the driver stages. 22e05139 and 363df294 repaired writes and removals that another Spex process could come between the comparison and the change of, and the [lock tests](../../../src/file-locks.integration.test.ts) hold them.
