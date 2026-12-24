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
