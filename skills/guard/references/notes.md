<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guard notes of a spec package

A **guard note** passes on what guarding a rule taught the author of a spec package to a project that guards the same rule on its own code.
It is advice about where to look. It is no evidence about any code, requires no event, excuses no omission and settles no case.

## Where notes are

A package's notes are one skill of the package named `guard-notes`: its `SKILL.md` and, beside it, one file for each guard item the author chose to write about, named `<guard item ID>.md`.
The author normally leaves the skill out of `main`, so Spex installs it with the package and places it in no agent's skill folder.

## Read a note

1. Before Step 1 changes the spec file, read its first line. A spec placed from a package starts `<!-- Placed by Spex from <org>/<pkg> <version>; … -->`. A spec without that line is the project's own: look up no note for it, though the person may hand you one.
2. Still before Step 1, look at the package's folder without opening a note: `.spex/packages/<org>/<pkg>/`, or the folder `spex.lock` names under `source.path` for a package taken from a path. Where it is missing, or `version` in its `meta.yaml` differs from the first line's, run `spex install`, which can place the spec anew, and read the first line again. Keep the package and the version it then names.
3. Read no note until you have placed the entries of [the account](account.md#place-every-entry) from this project's code.
4. Where the folder's version still differs from the one you kept, tell the person both versions and attribute nothing in the notes to this rule. That alone does not show that anyone edited the spec. Otherwise read `skills/guard-notes/<guard item ID>.md` in that folder, for each guard item of the rule that the placed spec holds.
5. Take each difference the note names as one more history to [place](account.md#place-every-entry): in the model, left out with what shows it in this code, or open. Leave one out only as you would any other history, on what this project's account shows: the guarantee the note says would make it not matter, or another the author did not think of.
6. In the review note, name the note by package, version and item, and say what became of each difference.

Show a note to no Reader and no Drafter.

## Write a note

Write one when the person asks, for a guard that is finished, and settle its wording with them.
Choose what another implementer would not see from the items and the cases alone:

- each difference between histories that can change the rule's outcome, a difference this guard leaves open included;
- why it matters, as the sequence of what happens;
- what an implementation would have to guarantee for it not to matter;
- what observation shows it;
- what this guard leaves open.

Write in product terms and name a mechanism of this project only as an example.
Put in no declaration, translation, proof, driver, kept fault or record, and do not restate the model.

Keep the notes in a folder named `guard-notes`, with a `SKILL.md` whose `name` is `guard-notes` and whose description says that the files are notes for guarding the package's rules, read by the `guard` skill.
`spex export <org>/<pkg> --spec <the spec file> --skill <that folder>` exports the spec with the notes and adds the skill to `main`. Pass `--description` on a first export. Then, in the release's `meta.yaml`:

- remove `skills/guard-notes` from `main`, which later exports keep;
- check `description`, and the same text in `README.md`, since a first export without `--description` takes it from this skill.

`spex publish <org>/<pkg> --dry-run` checks the release.
