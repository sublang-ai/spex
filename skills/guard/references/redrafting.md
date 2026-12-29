<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Having the translations drafted again

What [Step 3](../SKILL.md#step-3-have-the-translations-drafted) in the skill asks of every redraft, whether a finding, a change or the person calls for it.

## Whether you may redraft

Before any redraft, compare the `Facts:` digest `spex guard bundle` prints now with the one it printed for the bundle the Drafters last received for this guard.
Equal digests mean unchanged inputs. Spex counts the declared code itself, the declaration's sets, events, fields and comments and the items with the words of the cases.
The steps in `guard.yaml` and the declared values are outside the digest.
Where a digest was not noted, work it out from the commit that added the drafts made from it, which `git log -- guards/<guard>/translations` shows: export that commit to a new folder outside the project and, there, run `spex guard bundle <guard> <folder>` into another new folder.
Where that gives none, count the inputs as unchanged.

On unchanged inputs Step 3 allows one redraft. A different result, question or citation gives no further attempt.
A form correction by the original Drafter, proof work or a rerun neither uses nor renews that one redraft.
Adding declared values alone or working on proofs alone needs no redraft.

If another redraft would be needed, keep the drafts.
Report the finding, any sequence and unresolved question, and your reading of the code or item to the person and stop drafting.

## Before you start the Drafters

Before a full redraft, move all existing translations and proof files of this guard to a fresh folder outside the project.
Keep that folder separate from the bundle and out of the Drafters' inputs.
This applies even with one translation left, after a change to approved inputs or when the declaration's sets or events change.

Use fresh Drafters for every redraft, and start them as Step 3 says.
When misreadings behind case failures leave fewer than two translations, use at least three fresh Drafters on the next permitted full redraft to allow for another failed case. This grants no extra redraft.
