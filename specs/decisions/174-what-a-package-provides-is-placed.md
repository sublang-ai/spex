<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-174: What a Package Provides Is Placed

## Status

Accepted (2026-11-01); revised (2026-12-14).
Amends [DR-012](012-spec-package-files.md), [DR-104](104-spec-package-format-and-client-environments.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).
Amended by [DR-200](200-publishing-names-need-registry-authority.md).

## Context

A release can carry both an artifact for the reader and the material used to build it.
Only the author knows whether a spec should become a project requirement or stay a playbook’s source.
A project needs its adopted specs where editors, agents and the linter read them, and its own edits must survive the next install.
The author’s relative links cannot be assumed to resolve in another project.

## Decision

### The author declares what the package provides

- `meta.yaml` may declare `provides`, a list of artifact kinds the project is offered: `[spec]` for a spec package, `[skill]` for a skill, `[playbook, skill]` for a playbook also callable through a skill of its own.
  Absent, every kind the package holds; an empty list is refused.
- An artifact a sibling names in `from`, or one a sibling of another kind names in `requires`, is that sibling's support and is never offered, whatever `provides` says: a playbook's source spec stays its source, a skill a playbook requires stays the playbook's; a playbook a playbook requires is a peer, offered on its own.
- Kinds, not ids: `provides` reads as the package's nature; `requires` already gives per-artifact precision where it is needed.

### An install places what is provided

| Kind, when provided | Where an install places it |
| --- | --- |
| spec | in a project, `specs/packages/<pkg>.md` under a root holding `specs/`; in the global environment, whose root holds none, a generated skill (below) in the user-level agent folders |
| skill | the agent folders for the environment |
| playbook | a generated skill under the playbook’s id or alias, naming its exact package and version and running it in the session’s working folder ([DR-124](124-skills-reach-every-agent.md)) |
| applet | the installed applet folder or the path source’s folder in place ([DR-161](161-an-applet-is-a-page-the-ide-serves.md)) |

A request can narrow the selection with `select`.
Every selected artifact the package does not provide, including support for another artifact, installs without a placement.
If the reader’s own folder occupies the name of a provided or generated skill, Spex skips that skill only in the affected agent folder.

### A placed spec is Spex's copy, derived once per install

- It is written from the release's spec file in its chosen language, opening with one comment line — `<!-- Placed by Spex from <org>/<pkg> <version>; an edit makes this file yours. -->` — so a reader, an agent, the linter and a fresh clone know the file without `.spex/`, its citations rewritten (below), its path, package, version and hash recorded in the placement record, and committed with the code by the reader like `spex.yaml` and `spex.lock`, so a fresh clone installs to no diff and a version move shows the adopted spec's change in review.
- A file whose bytes equal the derivation is the package's copy, record or no record; one equal to the hash last recorded is rewritten when the derivation moves; any other is edited: the install leaves it standing, places nothing over it and reports it, naming the version that waits — the moment a person or an agent merges.
- Spex writes LF, and an install pins `spex.yaml`, `spex.lock` and `specs/packages/*.md` to LF in the project's `.gitattributes`, so a checkout on any device holds the bytes the lock and the record digest.
- The copy leaves when the package is removed or no longer provides its spec, unless edited: then it stays as the project’s own and is reported as edited.
- A file of that basename already in `specs/` that is not this package's copy blocks the placement, reported; of two packages of one `<pkg>`, the one whose copy already stands is placed, else the first by `<org>`, and the other is not.
  No alias renames a placed spec: its basename is its identity.
- Where the marker line names one selected package providing the spec and the record another, the marker wins because the file travels with the code and the record is local to one checkout.
- Only a file is a copy: a folder or a link at the path blocks the placement and stands for no link.
- An install that cannot read what the placement rests on, as the record, a file it must judge or a folder it must search under `specs/`, fails naming it before it writes or removes a placed spec or the record: a read that fails shows neither an absence nor an edit.
- A project's root without `specs/` places no spec and reports it, naming `spex scaffold`.

`spex lint` checks a placed spec as a one-file package even when `map.md` omits it.
The first-line placement marker identifies the file even in a fresh clone, so it exempts the file only from the missing map entry warning [[lint-9](../packages/lint.md#lint-9)].

### In the global environment a spec is a generated skill

- For every spec the global environment provides, Spex writes a skill, as it does for a playbook: the spec file in its chosen language, copied byte for byte as `<pkg>.md`, beside a `SKILL.md` saying what the spec package is — its org, name, version and description.
- Name the generated skill `<org>-<pkg>` to reduce the risk of a clash with the package’s own skills and playbook launchers, which default to their artifact ids.
  Fall back to `<pkg>` if the longer name exceeds the Agent Skills limit [[1]].
  A request may alias the generated skill.
- It goes where the other exports go, is bound like them to the environment whose lock exported it, counts among the skill names whose clash is refused, and leaves when the lock no longer selects it.
- An agent reads a copy: an edit to it changes nothing installed, and the next export writes it again.

### A citation crosses a release's boundary by rewrite, in both directions

- An address `spex:<org>/<pkg>#<id>` cites another release's spec item and exists only inside a release: `spex-packages/`, the registry, `.spex/`.
  `specs/` holds plain relative links, always.
- `export`, tree to release: a relative citation whose target is the spec of a published or exported package becomes its address; one whose target is a local spec of no package is removed, the phrase kept, with a warning naming the item and the target; one whose target a `<pkg>.md` two packages under development claim is removed the same way, the warning naming both; one whose target is `meta.md` at the specs root, which the scaffold puts in every tree, is kept, written as the link from `specs/packages/` where the placed spec stands; a decision record's link keeps its text and loses its link, warned the same way.
  A citation never carries its meaning [[meta-15](../meta.md#meta-15)], so what is lost is the claim of a binding, which the author may restate in the item's own words.
- Place, release to tree: an address whose package's spec stands in this `specs/` becomes a relative link; one whose package does not is removed, the phrase kept, with a warning naming the package and `spex add <org>/<pkg>` to link them; a relative link to `meta.md` is kept as it is.
  Placed specs are derived again whenever the set of placed specs changes, so adding the cited package later makes its links appear.
- A publish uploads the folder as it is; the registry reads no prose.

### Export from the project

- `spex export <org>/<pkg>` copies the project’s own files into `spex-packages/<org>/<pkg>/` so editors and lint still see the originals and their relative links.
  Export makes no request for the files already in the project.
- Name artifacts with `--spec` and `--skill` on first export and when adding them.
  The first manifest records the kinds provided, description, license and version `0.1.0`.
- Later exports preserve the author’s manifest and refresh artifacts by identity.
  Find the unique `<pkg>.md` under `specs/` [[meta-10](../meta.md#meta-10)] and the author’s skill by name in an agent folder, excluding installed copies.
  A playbook already in the release folder stays there.

## Consequences

A project can check adopted specs alongside its own without adding a map entry for every placement.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
