<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-174: What a Package Provides Is Placed

## Status

Accepted (2026-11-01); revised (2026-12-22).
Amends [DR-012](012-spec-package-files.md), [DR-104](104-spec-package-format-and-client-environments.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).
Amended by [DR-200](200-publishing-names-need-registry-authority.md), [DR-266](266-spec-package-format-3.md).

## Context

A release can carry both an entry for the reader and the material used to build it.
Only the author knows whether a spec should become a project requirement or stay a playbook's source.
A project needs its adopted specs where editors, agents and the linter read them, and its own edits must survive the next install.
The author's relative links cannot be assumed to resolve in another project.

## Decision

### An install places public entries

The author declares public entries through the release's `main` under [DR-266](266-spec-package-format-3.md).
Files supporting them install without a placement.

| Public entry | Where an install places it |
| --- | --- |
| spec | in a project, `specs/packages/<pkg>.md` under a root holding `specs/`, or a generated skill in user-level agent folders for the global environment |
| skill | the agent folders for the environment |
| playbook | a generated skill under the playbook's id or alias, naming its exact package and version and running it in the session's working folder ([DR-124](124-skills-reach-every-agent.md)) |
| applet | the installed applet folder or the path source's folder in place ([DR-161](161-an-applet-is-a-page-the-ide-serves.md)) |

If the reader's own folder occupies the name of a public or generated skill, Spex skips that skill only in the affected agent folder.

A clone can carry a link leading anywhere, so a project's install changes nothing beyond one that leads out of the project.
It names the link and places the rest, because the other agents' skills do not depend on it.
A link between folders of the project is followed, and so is one in the user's own home.

### A placed spec is Spex's copy, derived once per install

- The copy is written from the release's spec file in its chosen language, opening with `<!-- Placed by Spex from <org>/<pkg> <version>; an edit makes this file yours. -->`.
  Its citations are rewritten as described below, and its path, package, version and hash are recorded in the placement record.
  The reader commits it with the code like `spex.yaml` and `spex.lock`, so a fresh clone installs to no diff and a version move shows the adopted change in review.
- A file whose bytes equal the derivation is the package's copy, record or no record.
  One equal to the hash last recorded is rewritten when the derivation moves.
  Any other is edited, left standing and reported with the version that waits for a person or an agent to merge.
- Spex writes LF, and an install pins `spex.yaml`, `spex.lock` and `specs/packages/*.md` to LF in the project's `.gitattributes`, so every checkout holds the bytes the lock and record digest.
- The copy leaves when the package is removed or no longer provides its spec, unless edited.
  An edited copy stays as the project's own and is reported as edited.
- A file of that basename already in `specs/` that is not this package's copy blocks the placement and is reported.
  Of two packages of one `<pkg>`, the one whose copy already stands is placed, else the first by `<org>`, and the other is not.
  No alias renames a placed spec, whose basename is its identity.
- Where the marker line names one selected package providing the spec and the record another, the marker wins because the file travels with the code and the record is local to one checkout.
- Only a file is a copy.
  A folder or a link at the path blocks the placement and stands for no link.
- An install that cannot read what the placement rests on fails naming it before it writes or removes a placed spec or the record.
  This includes the record, a file it must judge or a folder it must search under `specs/`.
  A failed read shows neither an absence nor an edit.
- A project's root without `specs/` places no spec and reports it, naming `spex scaffold`.

`spex lint` checks a placed spec as a one-file package even when `map.md` omits it.
The first-line placement marker identifies the file even in a fresh clone, so it exempts the file only from the missing map entry warning [[lint-9](../packages/lint.md#lint-9)].

### In the global environment a spec is a generated skill

- For every public spec in the global environment, Spex writes a skill holding the chosen spec file copied byte for byte as `<pkg>.md` beside a `SKILL.md` that names the package's org, name, version and description.
- The generated skill's default name is `<org>-<pkg>` to reduce clashes with the package's native skills and playbook launchers.
  Fall back to `<pkg>` if the longer name exceeds the Agent Skills limit [[1]].
  A request may alias the generated skill under [DR-266](266-spec-package-format-3.md).
- It goes where the other exports go, is bound like them to the environment whose lock exported it, counts among the skill names whose clash is refused, and leaves when the lock no longer selects it.
- An agent reads a copy.
  An edit to it changes nothing installed, and the next export writes it again.

### A citation crosses a release's boundary by rewrite, in both directions

- An address `spex:<org>/<pkg>#<id>` cites another release's spec item and exists only inside a release, whether under `spex-packages/`, at the registry or under `.spex/`.
  `specs/` holds plain relative links, always.
- On export, a relative citation whose target is the spec of a published or exported package becomes its address.
  One whose target is a local spec of no package is removed, the phrase kept, with a warning naming the item and the target.
  One whose target a `<pkg>.md` two packages under development claim is removed the same way, the warning naming both.
  One whose target is `meta.md` at the specs root, which the scaffold puts in every tree, is kept as the link from `specs/packages/`, where the placed spec stands.
  A decision record's link keeps its text and loses its link, warned the same way.
  A citation never carries its meaning [[meta-15](../meta.md#meta-15)], so the lost claim of a binding may be restated in the item's own words.
- On placement, an address whose package's spec stands in this `specs/` becomes a relative link.
  One whose package does not is removed, the phrase kept, with a warning naming the package and `spex add <org>/<pkg>` to link them.
  A relative link to `meta.md` is kept as it is.
  Placed specs are derived again whenever the set of placed specs changes, so adding the cited package later makes its links appear.
- A publish uploads the folder as it is.
  The registry reads no prose.

### Export from the project

- `spex export <org>/<pkg>` copies the project's own files into `spex-packages/<org>/<pkg>/` so editors and lint still see the originals and their relative links.
  Export makes no request for the files already in the project.
- Name entries with `--spec` and `--skill` on first export and when adding them.
  The first manifest records explicit `main` entries under [DR-266](266-spec-package-format-3.md), description, license and version `0.1.0`.
- Later exports preserve the author's manifest and refresh entries by identity without changing their public or supporting role.
  Look for `<pkg>.md` under `specs/` [[meta-10](../meta.md#meta-10)] and for the skill by name in the project's agent folders, skipping links and placed copies.
  Equivalent copies count as one source.
  If sources differ, refuse before writing and let the author choose with `--spec` or `--skill` [[cli-23](../packages/cli.md#cli-23)].
  A playbook already in the release folder stays there.
- An explicit source takes precedence.
  Warn the author if it is a placed copy.
  Export leaves placement markers out of the copied spec and skill.
  The original files and the rules for capturing a release for publication stay unchanged.

## Consequences

A project can check adopted specs alongside its own without adding a map entry for every placement.
Authors can keep identical skills in several agent folders without letting directory order decide which edits to publish.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
