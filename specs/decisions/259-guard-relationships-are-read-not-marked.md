<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-259: Guard Relationships Are Read, Not Marked

## Status

Accepted (2026-12-10); revised (2026-12-11).

## Context

A reader of the specs, and first the spec view of the IDE, needs to know which items are guarded, by which guard, and what that guard is made of.
The relationship already stands in two places a tool reads without judging any wording: a guard is a folder `guards/<id>/` [[guards-1](../packages/guards.md#guards-1)], and its guard item cites one behavior item of its file, the rule [[guards-2](../packages/guards.md#guards-2)].
Only `spex verify` reads it so far, and prints it as text.

## Decision

### No mark and no wording

- Which items are guarded is read from the `guards/` folders and the guard items' citations alone.
- No item carries a mark for it, and no sentence form, subject or phrase of an item decides it.
- A Verification item with a case list and no folder of its ID is a test item like any other.
- A rule may have several guards, and a guard has one rule.

### One reader in the library

- `@sublang/spex` exports one function for it, `readGuards`, in the module `@sublang/spex/guards` [[guards-73](../packages/guards.md#guards-73)].
- It uses the code `spex verify` loads a guard with, so the two never read a guard differently.
- It only reads files: it runs nothing, writes nothing and keeps nothing, so a host calls it at each use.
- Its result is plain JSON, so a host can pass it over a connection unchanged.

### What the reader gives

The spec view is the reader's first user, and its needs set the result:

| Need of the view | Given |
| --- | --- |
| mark a guarded item and lead to its guard | the guard item and the rule by ID, path and line |
| show what the guard depends on | the cited items |
| show the cases a person approved | each case's kind, label, plain words and steps |
| open the model, the proofs, the binding and the kept faults | their names and paths, not their text |
| say whether the guard stands as approved | the approval state with the inputs that changed |
| say whether the model and the code stand as last checked | each part of the check record compared with the guard, with the versions that checked the model |
| show a guard that is broken, not hide it | what could be read, with each error |

- The reader gives the relationships and their state, and a host reads a file's text by its path.
- The reader runs no check: of a check it gives what the committed check record holds ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)), each part compared with the guard as it stands.

## Consequences

- Guarding a rule adds no upkeep to its item: the folder and the citation that `spex verify` needs are all there is.
- What a view shows of a check is as true as the committed record, which whoever can commit can write.
- The export is part of the package's public contract, and its fields change as a release does.
