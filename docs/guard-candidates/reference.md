<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# The rules most worth a guard

The reference list: the rules of this repository whose guard has been shown, on the repository's own history, to stop at least one defect the code really had.
Each guard was checked as it stands against the code of past commits by the [`guard-history`](../../skills/guard-history/SKILL.md) skill, at the revision the [defect ledger](defects.md) names for it.
A rule stays on this list only while its guard stops a past defect.
Every past defect found and what each check showed are kept in the [defect ledger](defects.md).

A guard **stops** a defect where, on a commit that had it, the guard's run finds the defect's own sequence of events ending in an effect the rule forbids, and on a **control** commit without it the guard validates the code and the same sequence ends as the model says.

| Outcome | With the defect | Control |
| --- | --- | --- |
| Stopped at its commit | the commit that introduced the defect | its parent, or the fix where the defect came with the behavior |
| Stopped before its fix | the fix's parent | the fix |

## The rules and the defects their guards stop

| Guard | The rule | Past defect | Introduced | Fixed | Outcome |
| --- | --- | --- | --- | --- | --- |
| `scaffold-41` | `spex scaffold --update` leaves a seed file that matches no bundled version exactly as it is. | An edit saved between the update's read of a seed and its write was replaced by the template. | `9a633abd` | `0f8df5e0` | Stopped before its fix with no fitting for this defect: the only change to that run and its control makes the person's save also just after the old code finds the seed missing. Stopped at its commit with the fix as control, under an adapter that runs `--update` alone, makes the save also just after the code finds the seed missing, reads a missing Chinese history as empty, skips the Chinese and language-switch tests, takes the other seed's template from its earlier path, supplies the earlier English `specs/map.md`, commits `specs/decisions/000-spec-structure-format.md` in the test project as that update requires, leaves test files out of the build, with empty `src/bundled-scaffold.ts` and `src/lib/files.ts` given by `--absent` where the binding names them |
| | | A file the person created where a seed was missing, after the update found it missing, was overwritten. | `42751067` | `0f8df5e0` | Stopped at its commit and before its fix, with the fix as control, each run making the person's save also just after the old code finds the seed missing. At its commit the adapter also runs `--update` alone, reads a missing Chinese history as empty, skips the Chinese and language-switch tests, takes the other seed's template from its earlier path, supplies the earlier English `specs/map.md` and leaves test files out of the build, with an empty `src/lib/files.ts` given by `--absent` where the binding names it |
| | | A framework file written through a hard link into an edited seed changed the seed. | unknown, already on `9a633abd` | `0f8df5e0` | Stopped before its fix, with no fitting for this defect; also carried out on `9a633abd` and `42751067`, and caught when restored. No forbidden case names this effect yet: it breaks the rule's clause that a customized seed is left exactly as it is |
| `environments-75` | A publication naming `<org>/<pkg>` uploads no release whose manifest names another package. | A manifest changed to name another package while the command waited for the registry was uploaded as that other package. | `3d1b7eed` | `13cc1c78` | Stopped at its commit and before its fix, with the fix as control: the defect came with the wait |
| `guards-80` | A check record names as checked only the model files a run loaded and found to pass. | A model file edited just after loading was recorded as checked and proved. | `415f3a75` | `629e1de2` | Stopped at its commit and before its fix, on `5479fce2`, against a later control, `c75822d4`: the fix still differs from the model on when a run may skip, and on `b5be31f2` after it every record matches but the guard's tests fail |
| `environments-77` | A placement never changes or removes a skill folder the reader put there. | A second install wrote a skill over the reader's folder put where that skill had been placed. | `4554d488` | `fee28556` | Stopped before its fix |
| | | An install that no longer selected a skill removed the reader's folder under its name. | `4554d488` | `fee28556` | Stopped before its fix |
| | | Removing the placed skills deleted the reader's folder under a recorded name. | `1b2372bb` | `fee28556` | Stopped before its fix |
| | | A folder the reader put while an install staged a skill was moved aside and deleted. | `15d0fb86` | `fee28556` | Stopped at its commit and before its fix, with the fix as control. At its commit the replay installs that tree's own dependencies, moves the core package's paths and keeps the environment's root apart from the working folder, as that day's caller did |
| `environments-73` | No file whose bytes differ from the digest the lock records is installed. | An install put a stored file into the tree without checking it again, so bytes altered in the store were installed. | `f96a6010`, the first `spex install`, with library code from `a7ff3e08` | `fc2f4442` | Stopped at its commit and before its fix, with the fix as control, a weaker one: it also replaced every link into the store with a copy. Also carried out on `0a58d44d` |
| `storage-67` | A credential write or removal takes effect only while the stored pair still equals the pair the writer read. | A registry's refusal of an earlier request removed a newer pair that kept the same access secret. | `f96a6010`, the first command to take that route, with library code from `17f90eb9` | `2b1137db` | Stopped at its commit and before its fix, against a later control, `363df294`: the fix still held the last defect below |
| | | A write took effect without comparing the stored pair at all. | `fdfdc736` | `95937d75` | Stopped at its commit and before its fix, against the same later control; caught when restored |
| | | A writer compared the stored pair, another process stored one, and the first wrote over it. | `c6fee762`, whose DR-111 first asked for serialized updates | `2b1137db` | Stopped before its fix, against the same later control; seen at its commit, whose parent takes no lock either |
| | | A writer held up for more than ten seconds lost its lock to another process and then wrote over that process's pair. | `2b1137db`, with the lock | `363df294` | Stopped at its commit and before its fix, with no fitting. This guard's review found the defect, and the event that shows it was added with the fix |
| `guards-89` | `spex verify --output` replaces only a folder whose `spex-verify.txt` opens with Spex's mark as its whole first line. | A first line that only started with the mark was taken for it, and the person's folder was replaced. | `e188d5db` | `a913696c` | Stopped before its fix; seen at its commit, whose parent replaced the folder under the wider rule of its day. Every run moved the CLI package's paths, setting the workspace's own `package.json` aside for the CLI's |
| | | A linked mark file, or a guard folder linked to a marked one, was taken for a kept folder and replaced. | `e188d5db` | `a913696c` | As above |
| `environments-71` | An exact install asks only the registry its lock records, or an explicitly trusted mapping of it. | A library install handed no list of registries asked its default registry for a package the lock records at another. | `0a58d44d`, which required an install in a project naming its registry to ask only the lock's, with library code from `9bab3b51`, written when the specs had an install ask the environment's own registry first | `0e24062e` | Stopped before its fix, on `6fdffe7c`, which only split the rule out of `environments-38`. Seen at its commit, with no control: the parent refuses the `registry` field of `spex.yaml` that the guard's module drives. That run moved the CLI package's paths and needed an adapter that packs the release through the tree's own calls, skips an account the tree's stand-in registry cannot keep, and reads the registries under the scope `spex.yaml` gives, as that tree's `spex install` does. The guard's item was widened to this host and three cases added to reach it. |
| `environments-102` | A publication uploads only the release it checked, each file with the bytes its capture read. | A file rewritten after the check was read again for packing and went up unchecked. | `b0882584` | `153026d0` | Stopped at its commit and before its fix, against a later control, `7e747fdc`: the fix still held the defect below; caught when restored |
| | | The manifest checked was not the manifest uploaded, where it was rewritten between two readings. | `b0882584` | `7e747fdc` | Stopped at its commit and before its fix, with the fix as control |
| `guards-92` | A guard passes only on the approved items, translations and results the run itself reached. | A second guard of one run was found approved against items read before an edit made while the first was checked, and passed. | `2181cf8f` | `c75822d4` | Stopped at its commit and before its fix, against a later control, `2b34ac9f` |
| `guards-91` | A check record counts the kept faults as tried only for the inputs one run loaded and copied and found every fault caught on. | A change to a root code file named `__proto__` was left out of the digest of inputs. | `5147f171` | `195da6bb` | Stopped at its commit and before its fix, with the fix as control and no fitting |
| | | A change to a file that a chain of links reaches through `guards/` was left out of that digest. | `5147f171` | `195da6bb` | Stopped at its commit and before its fix, with the fix as control and no fitting |
| `cli-33` | A Space sign-in that could not be recorded is undone only while the pair it stored still stands, and the pair before it is put back. | The rollback signed out the pair it had stored and lost the one before it. | `6cb5d403` | `d929010c` | Stopped at its commit and before its fix, against a later control, `c78457de`: the fix still held the defects below. The judged effect is the pair signed out while still stored; the loss follows it |
| | | The rollback put the former pair over a later sign-in or refresh of another process. | `d929010c`, with the step that puts it back | `c78457de` | Stopped at its commit and before its fix, with the fix as control |
| | | The rollback asked the Space to revoke the later sign-in. | `6cb5d403` | `c78457de` | Stopped at its commit and before its fix, with the fix as control |

`cli-33` and its rule are no longer in the repository: Spex signs in to no Space ([DR-273](../../specs/decisions/273-accounts-are-registry-accounts.md)). Its rows record what it stopped while it stood.

Not every introducing commit can be driven by today's bindings.
Those of the first three defects of `environments-77`, `4554d488` and `1b2372bb`, name no `.agents/skills` in their table of agent folders, so an earlier effect of the same sequence already differs from the model and the loss after it is never judged.

Shown only by reversing the fix on today's code, where the guard catches the defect as a kept fault:

- `cli-32`, that a command changes `spex.yaml` or `spex.lock` only while the file still holds what the command last read or wrote: a save of `spex.yaml`, a write of `spex.lock` and an undo, each made without comparing first, all fixed by `0dca0584`. They were repaired in the app's core before `spex add` first carried this code (`f96a6010`), so no past tree has the command to drive.
  Two later repairs of the same rule, `22e05139` and `363df294`, lie out of its reach: no edit is staged between the undo's check and its removal, and no second Spex process runs.

Most replays needed a fitting on some past tree, each leaving what every step measures unchanged: for `scaffold-41`, `guards-89` and `environments-71`, those named in their rows or the ledger's; for `environments-73` and `environments-77`, fixtures in the formats the trees before format 3 read, a format 2 release with a format 1 `spex.yaml` and lock, with the CLI package's paths moved where the tree kept them elsewhere; for `guards-80` and `guards-82`, the options their past runs took; for `storage-67`, `environments-102`, `guards-92` and `cli-33`, those the ledger's rows give; for `environments-75`, a format 1 `spex.yaml` and, at its commit, the CLI package's paths moved.

## Drafts not offered

A selection by `guard-candidates`, with the defect history counted, named six more rules; a guard was drafted for each and checked against its past defects, and an independent audit by GPT-6.3 Astra confirmed the outcomes from the kept records.
One of them, `guards-89`, stops a past defect and is approved above, its replay run again on its approved revision.
One, the guard of the Space sign-in's rollback, was held back while two breaches of its rule stood, a lock taken from a live writer and a home file two sign-ins could write over each other. Both are repaired (`363df294`), and it stood as `cli-33` until its rule was retired.
One, the guard of the bytes a publication uploads, was held back when three rounds of drafts reached no accepted proofs. Its rule was then split (environments-93 and environments-101) and drafted anew, and it stands above as `environments-102`.
One, the guard of the atlas's saves (`skill-atlas-42`), stopped the defect of two servers both accepting a save of one version (`a42a71b3`, fixed by `b8669ad7`), but review found the save still unsound under a stalled writer, and its guard was given up with that repair unfinished on the branch `guards/atlas-save-sound-2`. The lock is now kept while its holder runs (`b77273f2`), and no guard of the rule is offered.
Two drafts stop no past defect and are not offered:

- `guards/record-reuse`: of the three repairs counted for its rule, one changed the intent of its day (`b5be31f2`) and two need events its model lacks, a record another version wrote (`6fda1ffc`) and two guards in one run (`c75822d4`).
- `guards/fault-copy`: its guard catches two past defects only when their fixes are reversed on today's code (`97f3fb9e`, `56e7ca70`). On past trees one needed a change to a value the probe measures, which no fitting may make, and the other had no way to stage its trigger before its fix.

## Removed with the behavior it guarded

`guards-82` stopped three past defects of `spex verify` calling an agent to bring a guard in step.
`spex verify` calls no agent now, so the rule and its guard are gone ([DR-272](../../specs/decisions/272-the-guard-skill-brings-a-guard-in-step.md)).
Its outcomes stay here as history.

| Guard | The rule | Past defect | Introduced | Fixed | Outcome |
| --- | --- | --- | --- | --- | --- |
| `guards-82` | A change by the agent's command to what a person approved kept the guard from passing. | An approved item changed only in the agent's commit was read as approved. | `165f5628` | `189cbb76` | Stopped at its commit and before its fix, against a later control, `14649931`: the fix still held the third defect below. The tests name the guard twice, so runs naming it once told the first two defects from the third |
| | | A change written after the command returned was not counted, and the guard passed. The tests make that change from a module Spex loads, which stands in for a process the command left running. | `165f5628` | `4afcc1b5` | Stopped at its commit and before its fix, on `5479fce2`, against the same later control |
| | | A guard named twice on the command line was checked twice, and the second block passed after an agent changed the code in the first. The guard's tests name a guard twice since a review found this out of their reach. | `165f5628` | `6778e31d` | Stopped at its commit and before its fix, against the same later control |

## Guards kept without a past defect

Four guards stop no past defect.
A search of the history by Claude Opus 5.5, checked independently by GPT-6.3 Astra, found no repaired defect that their rules forbid and their bindings observe.
That says little about how much they matter: the history is short, and most of the defects above were found by drafting the guard itself.
The guards stay in the repository, approved, for the loss each prevents: `spex verify` checks each on every pull request that changes the guard's own files or the code its rule depends on, and all of them in full for every release.

| Guard | The rule | The loss it prevents | Nearest repairs, and why they do not count |
| --- | --- | --- | --- |
| `environments-56` | A standing copy of a placed spec keeps its path, and only the other packages are reported blocked. | A person's placed spec moved or replaced without their choice. | `6000e8ca` changed which copy is placed. The guard fails on the code before it and validates the code after, but the specs of that day required the old effect: a change of intent, not a defect. |
| `environments-69` | A call to a registry carries only that registry origin's own registry-purpose credential, or none. | A credential sent to a service it was not issued for. | `503278ed` stopped sending a Space grant to a registry at the Space's origin, which the specs of that day required. |
| `environments-58` | An install leaves an edited placed spec where it is and unchanged. | A person's edit to a placed spec overwritten. | `e8e0cce0`, `1aee6e48` and `0b05442b` repaired untouched copies left stale, the opposite direction. |
| `guards-78` | A forbidden case counts as reproduced by a kept fault only on a full match on that fault's copy. | A guard reported as proven against a case its fault never reproduced. | `48384910` repaired credit for a violation the project's own code also gave, which another rule forbids. |

## What decided the list

- **A past defect, replayed**: the guard fails on real code that had the defect, at the defect's own sequence, and validates real code without it.
- **Loss**: irreversible and silent losses first, such as a person's files destroyed, an unintended publication, altered files installed as the locked release or a false statement that a rule is protected.
- **Guard fit**: a small model of events with one forbidden effect, and real code that a module or the existing fixtures can drive.
- **Not a guard's work**: a stateless predicate, text parsing, filesystem identity, or an effect that happens in an outside service, however much it protects.

For six of the first seven rules the fix was committed on the day the guard was added; only `environments-73` had its defect repaired weeks earlier.
Those approved later differ: each of their defects was repaired before any guard existed for its rule, and the ledger found them.
For the first seven, a search of the history made before those guards were drafted would therefore have found little, which is why [`guard-candidates`](../../skills/guard-candidates/SKILL.md) lets a serious harm keep its strongest rule even with no past defect, marked as such.
