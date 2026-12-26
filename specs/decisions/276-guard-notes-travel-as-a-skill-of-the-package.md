<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-276: Guard Notes Travel as a Skill of the Package

## Status

Accepted (2026-12-25).

## Context

A guard's rule, its guard item and the cases are spec text, so a spec package already carries them to every project that installs it.
What its author learned about the boundary of a model for that rule stays in the author's project: which differences between histories matter, why, and when an implementation may forget them ([DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md)).
A second project that guards the same rule on its own code starts from the items alone.

The rest of a guard speaks of one implementation.
The declaration, the translations and the proofs model the author's code, whose steps, commits and guarantees another implementation need not share.
The driver, the probes and the kept faults are written against that code, and another project's approval gives no authority over this one ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
A project that reproduces every event of an author's model also reproduces what that model left out.

A release's layout is closed, and the package manager and the registry both refuse a `guards/` folder [[environments-1](../packages/environments.md#environments-1)].
[DR-274](274-package-kinds-belong-to-no-single-tool.md) adds a kind only for a new way an entry is used, and has what an agent loads travel as a skill, with its companion files.
No experiment has yet given a second implementer an author's notes, so what transfers is not known.

## Decision

- A package may publish **guard notes** for the rules of its spec.
  A note says what an implementer of the rule should look into before drawing a model's boundary: the differences between histories that can change the rule's outcome, the reason each matters, what an implementation would have to guarantee for a difference not to matter, what observation shows it, and what the author's own guard leaves open.
- The author chooses what is worth passing on, a difference their own guard never held included.
  A note is not a restatement of the author's model, and it holds no declaration, translation, proof, driver, kept fault or record.
  It is written in product terms and names a mechanism of the author's implementation only as an example.
- Guard notes travel in one supporting skill of the package, named `guard-notes`: a short `SKILL.md` and, as its companions, one note for each guard item the author chooses to write about, named by that item's ID ([DR-274](274-package-kinds-belong-to-no-single-tool.md)).
  The skill is normally left out of `main`, so it is installed with the package and placed in no agent's skill folder [[environments-6](../packages/environments.md#environments-6)].
  The release format, the package manager and the registry are unchanged and give the notes no meaning.
- The method stays the `guard` skill's.
  It writes a guard's note with the person on request, and a package's notes add knowledge of the rule's subject to it, never another way of modeling.
- A project that guards the rule describes the behavior around it from its own code first ([DR-275](275-the-model-accounts-for-the-behavior-around-its-rule.md)).
  Only then does the `guard` skill read the note, and each difference it names enters the lead's own placing as one more history to place.
  A note requires no event, excuses no omission and settles no case.
- The `guard` skill finds a note by itself, also for the first guard a project drafts: from the package and version the placed spec names in its first line [[environments-41](../packages/environments.md#environments-41)], kept before the skill edits that file, to the same guard item's note in that package's folder, its installed release or, for a path source, the source.
  Where that folder is missing or holds another version, it installs before it changes the spec file and reads the first line again, since an install can place the spec anew.
  Where the versions still differ, it says so, concludes nothing about who changed the spec and attributes nothing to the rule.
  A spec that names no package gets no note looked up.
- A note is an author's experience and no evidence about any code, the author's included.

## Consequences

- A spec's author can pass on what a guard taught them today, in a release any current package manager installs.
- Nothing in Spex ties a note to its guard item, checks that a note is current or unchanged, or tells a project that an installed package holds notes.
  Only the `guard` skill looks for them.
- `spex export --skill` adds a newly exported skill to `main`, so an author who wants the notes kept out of agents' skill folders takes it out of `main` by hand [[cli-23](../packages/cli.md#cli-23)].
- A project can still lean on the author's reading.
  Describing its own code first is what stands against that.
- On the code a note came from, it carried what an agent did not derive: a history that the planned evidence of none of 13 drafts without it would show is in the model of 3 of 3 drafts handed a note in product terms, and the judge thought the planned evidence of 2 would probably show it [[1]].
  Installed with a package, the note was found by 3 of 3 drafts told nothing of it, one of which read it before its own account was placed.
  The judge thought all 3 would probably run into the defect, against none of 3 with the same package without the note, and 1 of the 3 holds the exact history, the other 2 its mechanism through another operation.
- Whether notes help a second implementer is untested, and so is how much of a note survives a different design.
  A trial with a second implementer informs the next revision.

## References

[1]: https://github.com/sublang-ai/fineract/blob/develop/docs/guard-selection/boundary.md "Which behavior must go into the model: an experiment on five repaired defects"
