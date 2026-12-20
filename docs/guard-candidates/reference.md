<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# The rules most worth a guard

The reference list: the rules of this repository whose guard has been shown, on the repository's own history, to stop at least one defect the code really had.
Each guard was checked as it stands against the code of past commits by the [`guard-history`](../../skills/guard-history/SKILL.md) skill, at the revision the [defect ledger](defects.md) names for it: the last commit to change the guard's folder, its binding or its probes.
The replays of `environments-94` were made at an earlier revision of that guard, on `backup/guard-history-with-atlas` before this branch was restacked onto `main`'s format 3, and await a rerun at its current revision; its rows give the outcomes found then.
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
| | | A folder the reader put while an install staged a skill was moved aside and deleted. | `15d0fb86` | `fee28556` | Stopped before its fix |
| `environments-73` | No file whose bytes differ from the digest the lock records is installed. | An install put a stored file into the tree without checking it again, so bytes altered in the store were installed. | `f96a6010`, the first `spex install`, with library code from `a7ff3e08` | `fc2f4442` | Stopped at its commit, with the fix as control, and before its fix; also carried out on `0a58d44d` |
| `storage-67` | A credential write or removal takes effect only while the stored pair still equals the pair the writer read. | A registry's refusal of an earlier request removed a newer pair that kept the same access secret. | `f96a6010`, the first command to take that route, with library code from `17f90eb9` | `2b1137db` | Stopped before its fix |
| `guards-82` | A change by the agent's command to what a person approved keeps the guard from passing. | An approved item changed only in the agent's commit was read as approved. | `165f5628` | `189cbb76` | Stopped before its fix |
| | | A change written after the command returned was not counted, and the guard passed. The tests make that change from a module Spex loads, which stands in for a process the command left running. | `165f5628` | `4afcc1b5` | Stopped before its fix, on `5479fce2`, against a later control, `189cbb76`, the next commit: the fix still held the defect above |
| `environments-94` | A publication uploads only the bytes it captured and checked, changed in nothing but an org and license the publication supplies. | A publication given an org and license wrote the whole manifest anew, so line endings, and in one YAML form the package's name, went up changed. | `153026d0` | `35f6370f` | Stopped before its fix, before the restack: `3f29c2eb~1` against `3f29c2eb`, this fix as it stood on `backup/guard-history-with-atlas` |
| | | The folder was checked in one reading and packed in a second, so a rewrite between them was uploaded unchecked. | `b0882584`, with the behavior, with library code from `a7ff3e08` | `153026d0` | Seen at its commit and before its fix, before the restack, against a later control, `3f29c2eb` on `backup/guard-history-with-atlas`: the guard's steps could not be driven on the fix itself or the trees up to `f3b13fc4` there, which read each file a second time in a call the binding cannot hold |
| `guards-89` | `spex verify --keep` replaces only a folder whose `spex-verify.txt` opens with Spex's mark as its whole first line. | A first line that only started with the mark was taken for it, and the person's folder was replaced. | `e188d5db` | `a913696c` | Stopped before its fix; seen at its commit, whose parent replaced the folder under the wider rule of its day. Every run moved the CLI package's paths, setting the workspace's own `package.json` aside for the CLI's |
| `environments-71` | An exact install asks only the registry its lock records, or an explicitly trusted mapping of it. | A library install handed no list of registries asked its default registry for a package the lock records at another. | `0a58d44d`, which required an install in a project naming its registry to ask only the lock's, with library code from `9bab3b51`, written when the specs had an install ask the environment's own registry first | `0e24062e` | Stopped before its fix, on `6fdffe7c`, which only split the rule out of `environments-38`. Seen at its commit, with no control: the parent refuses the `registry` field of `spex.yaml` that the guard's module drives. That run moved the CLI package's paths and needed an adapter that packs the release through the tree's own calls, skips an account the tree's stand-in registry cannot keep, and reads the registries under the scope `spex.yaml` gives, as that tree's `spex install` does. The guard's item was widened to this host and three cases added to reach it. |

The introducing commits of `environments-77`, `storage-67` and `guards-82` could not be driven by today's bindings: those of `environments-77` keep the code in an earlier package with dependencies no longer installed; `spex verify` refuses that of `storage-67`, `f96a6010`, since a copied test file holds the guard's sink `credentials.yaml`; and that of `guards-82` predates the check record its probes set up and does not build under their tests.

Shown only by reversing the fix on today's code, where the guard catches the defect as a kept fault:

- `storage-67`: credential writes made without comparing the stored pair, fixed by `95937d75`.

Out of the guard's reach, and a reason to strengthen it:

- `guards-82`: a guard named twice on the command line was checked twice (fixed by `6778e31d`). A test written for this review on the code before that fix showed the second block passing after an agent changed the code; the fix's own regression test covers another effect. The guard's tests never name a guard twice.
- `environments-94`, as its binding stood before the restack: a manifest parsed from a reading apart from the one its digest came from (removed on this branch by `main`'s `7e747fdc`, and before the restack by `aac73d98`), since the binding holds a publication only after every first reading; and a supplied field added after the manifest's last entry, a defect of this branch alone (fixed by `b89e9ad9`), since the binding supplies only a field the manifest already holds. Tests cover both.

On this branch, which adopted format 3, `environments-94`'s defect of skills and specs checked from readings of their own, so that a change made and undone during the capture went up unseen, was removed by `main`'s `7e747fdc`, which checks a release from its capture's one reading; `fc80d094` here only packs bytes already compared. Before the restack its kept fault was caught when restored on `e940e272`, a tree before format 3 on `backup/guard-history-with-atlas`, and it has not been tried on this branch's code.

Most replays needed a fitting on some past tree, each leaving what every step measures unchanged: for `scaffold-41`, `guards-89` and `environments-71`, those named in their rows or the ledger's; for `environments-73` and `environments-77`, fixtures in the formats the trees before format 3 read, a format 2 release or lock entry with format 1 `spex.yaml` and lock, with the CLI package's paths moved where the tree kept them elsewhere; for `guards-80` and `guards-82`, the options their past runs took; for `environments-75`, a format 1 `spex.yaml` and, at its commit, the CLI package's paths moved; for `environments-94` before the restack, the CLI package's paths moved and shims for what the older trees lacked in the binding and its module loading.

## Open limits of the approved guards

- `storage-67`: an independent review found a breach of its rule that stands on today's code and that its tests do not reach. The credential file's lock is taken from a live writer after ten seconds, so a writer paused between comparing the stored pair and writing can overwrite a newer pair. The guard stays approved as it is on `main`; the repair, which keeps credentials as exclusively linked versions with no lock, is on the branch `guards/login-rollback-sound`.

## Drafts not offered

A selection by `guard-candidates`, with the defect history counted, named six more rules; a guard was drafted for each and checked against its past defects, and an independent audit by GPT-6.3 Astra confirmed the outcomes from the kept records.
Two of them stop a past defect and are approved above, their replays run again on an approved revision; the opening of this list names those still awaiting a rerun at their current revision.
One, `cli-30`, stops two past defects of the Space sign-in's rollback (`6cb5d403` and `d929010c`) but is held back: the review that judged it confirmed breaches of its rule standing on today's code, the lock above and a home file two sign-ins can write over each other, and no guard is approved while its rule is known to be broken. Its guard returns with their repair on `guards/login-rollback-sound`, which still names it `cli-25`.
One, `skill-atlas-42`, stopped the defect of two servers both accepting a save of one version (`a42a71b3`, fixed by `b8669ad7`), but review found the save still unsound under a stalled writer, and its guard was given up with the repair unfinished; the work is kept on the branch `guards/atlas-save-sound-2`.
Two drafts stop no past defect and are not offered:

- `guards/record-reuse`: of the three repairs counted for its rule, one changed the intent of its day (`b5be31f2`) and two need events its model lacks, a record another version wrote (`6fda1ffc`) and two guards in one run (`c75822d4`).
- `guards/fault-copy`: its guard catches two past defects only when their fixes are reversed on today's code (`97f3fb9e`, `56e7ca70`). On past trees one needed a change to a value the probe measures, which no fitting may make, and the other had no way to stage its trigger before its fix.

## Guards kept without a past defect

Four guards stop no past defect.
A search of the history by Claude Opus 5.5, checked independently by GPT-6.3 Astra, found no repaired defect that their rules forbid and their bindings observe.
That says little about how much they matter: the history is short, and most of the defects above were found by drafting the guard itself.
The guards stay in the repository, approved, for the loss each prevents: `spex verify` checks them on every pull request but one with reduced checks, which changes only the paths `release-63` names, such as documentation, decision records and the Markdown of skills, and in full on each one whose check record a pull request changes and for releases.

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
