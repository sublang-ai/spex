<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# kept-folders

The module drives the built CLI of the copy, `dist/cli.js`, as a person runs it: `spex verify --output <folder> <guard>` in a project of its own, with `<folder>` and that project side by side in a fresh folder under the OS temp folder.
The project holds one guard, `x-2`, with no translation yet, so each run prepares `<folder>/x-2`, leaves the guard's report file there and stops, or is refused before it checks any guard; no Java runs.

## Events

- `stand` is the person's own act, done by the module with the file system alone: it removes whatever stands at `<folder>/x-2` and puts a folder there holding `mine.txt` and, as the params say, a `spex-verify.txt` file, a `spex-verify.txt` link to `mark.txt` in a folder `elsewhere` beside `<folder>`, or none.
  With `folderlink` the folder itself stands in `elsewhere` and `<folder>/x-2` is a link to it.
  The first line written is the person's notes (`text` 1), the mark followed by the person's notes on the same line (2) or the mark alone (3); a second line follows. With `text` 0 no file is written, so a `spex-verify.txt` link then leads nowhere.
- `run` is one process of the built CLI, started with the copy's Node, its working folder the project and `GIT_CEILING_DIRECTORIES` at the sequence's folder, so that the project is the folder it starts in.
  It ends with status 1 every time: the guard has no translation, or `--output` is refused. Another status, a signal or a process that cannot start throws, a failing binding.
  So does a CLI that does not know `--output`, as one from before `--keep` was renamed: it refuses every run, which would read as nothing gone. To replay the guard on such a commit, give the module as it was then.

No party outside the CLI is called; the file system is the only thing the code reads and changes.

## The observation

`run` reads, before and after the process, everything at `<folder>/x-2` and in `elsewhere`, links not followed: each entry's kind, bytes or link text, its inode number, birth time and change time.
`gone` is true where something stood at `<folder>/x-2` before the run and any of that differs afterwards.
The numbers and times tell a folder removed and made again with the same bytes, as the second of two runs makes it, from the one that stood, and no reading changes them, so a refused run reads the same before and after.
This observes the rule's effect where it takes effect, on the file system, after the call returns: a run that removed, emptied, wrote into or relinked the person's things, or anything a link there led to, gives `gone=true`.
A run that changes what stands there and puts it back with new inodes is seen too; one that restores the same inodes and times within the run is not.

## The model

- `When` is a run, `While` that something stands at `<folder>/<guard>` and it is not a folder and no link holding a `spex-verify.txt` file, no link, whose first line is the mark alone, as guards-88 reads; `Shall` that nothing is gone.
- `Effect` of a run, `gone`, is whether what stood was marked: `src/guards/checks.ts`, `keptBySpex`, answers that, and both deciders call it.
  `src/guards/commands.ts`, `verify`, finds `taken` before any guard is checked and refuses the run, leaving the folder; `src/guards/checks.ts`, `prepareKeep`, called there for every guard before the first is checked and from `src/guards/verify.ts` for each guard, removes a marked folder with `rmSync` and makes it again with its own `spex-verify.txt`, or throws for an unmarked one.
  `leaveReport` of `src/guards/checks.ts`, called from `commands.ts` once the guard's block is printed, writes only into a folder that still bears the mark.
- `After` of a run: Spex's own marked folder where it replaced one or nothing stood, else what stood.
- The model keeps only whether something stands and whether it bears the mark: those decide the effect, and the three params of `stand` stay distinct so that each forbidden case can be put up by itself.

Plausible wrong decisions each forbidden case exposes, each restored by a kept fault of guards-89: a missing mark read as a mark (`unread-mark`), any `spex-verify.txt` taken as the mark (`mark-exists`, the test before e188d5db), a first line that only starts with the mark and a mark read through a link (`mark-prefix`, the test between e188d5db and a913696c).

## Paths and limits

- The calls of `prepareKeep`, in `commands.ts` for every guard and in `verify.ts` for a guard with no translation and for one that reaches TLC, pass the folder and the guard's name alike and take its answer; the last is not driven. The check in `commands.ts` runs before any of them for every guard named.
- `--output=<folder>`, several guards in one run, a `<folder>` reached through a link and a guard that reaches TLC are not exercised.
- A change made between the check in `commands.ts` and `prepareKeep`, by another process, is no event of the model; `prepareKeep` and `leaveReport` each test the mark again themselves.
- A hard link named `spex-verify.txt` is a file to the code and to the rule; it is not exercised.
- `sinks` names `prepareKeep(`, the call that removes what stands, and `leaveReport(`, the one that writes into the folder afterwards; `src/guards/checks.test.ts` is apart, a unit test that calls it on folders of its own and is no code the rule depends on.
- The CLI runs in a process of its own: what it loads is not seen by `spex verify`'s check of files loaded from outside the copy. It is started from the copy's `dist`, which the binding's command built, and loads the project's installed dependencies through the copy's link to `node_modules`.

## Tests considered

`src/guards/checks.test.ts` and `src/guards/guards-commands.integration.test.ts` hold the suite's checks of the mark and of `--output`'s refusals.
They assert a few outcomes each on fixed folders; the module drives every combination of the three params from every state, so no probe is added.
