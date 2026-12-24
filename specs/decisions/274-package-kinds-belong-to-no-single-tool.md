<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-274: Package Kinds Belong to No Single Tool

## Status

Accepted (2026-12-24).

## Context

A release provides entries of four kinds [[environments-1](../packages/environments.md#environments-1)].
Each kind is a way a person or a host uses an entry:

| Kind | Use |
| --- | --- |
| `spec` | a project reads, cites and lints it, and in the global environment an agent loads it |
| `skills/<id>` | an agent loads it |
| `playbooks/<id>` | a host runs it |
| `applets/<id>` | a host serves it as a page |

A tool can have parts of its own, as a compiler has phases.
An author who wants to extend such a tool asks to publish one part as a package, so that an environment can combine parts from several packages.

The case that raised the question was a compiler whose pipeline is a folder of phase definitions, each declaring the format it reads and the format it writes.
The proposal was a fifth kind for a phase, with the formats chaining the packages.

A kind for one tool's part has three faults.

- It names no use.
  The package manager knows a playbook's module names because running a playbook is a use of its own [[environments-84](../packages/environments.md#environments-84)].
  A phase is run only inside its compiler, so the package manager would learn that compiler's file names and tables to check the entry, or check nothing and add a name without behavior.
- Every tool with parts can ask for the same.
  A reader refuses a `main` path outside the four forms, so each kind added raises `format` ([DR-104](104-spec-package-format-and-client-environments.md)).
- A part that runs already has a place.
  A part other projects run is a playbook or a skill.

On 2026-12-24 the owner decided that the package manager has no kind specific to one tool.
The rules below follow from it.

## Decision

- A kind names a way a person or a host uses an entry: read it, load it, run it or serve it.
  No kind names a part of one tool.
- A tool's part that other projects run or load is published as an entry of an existing kind.
  A workflow others call is a playbook.
- Files a tool reads for itself travel as companion files in the folder of a skill, a playbook or an applet of the package, whether or not `main` lists that entry [[environments-1](../packages/environments.md#environments-1)].
  The package manager keeps a companion's path, bytes and executable mark and gives its content no meaning.
  The `spec/` folder takes no companion.
- A release of such files alone is not supported, since a release provides at least one entry.
- The manifest gains no field for a tool: its `x-` fields are the format's own compatible additions ([DR-104](104-spec-package-format-and-client-environments.md)).
- A tool composes its parts by its own rules, from the entries and files an environment installs.
  The package manager resolves versions and places entries, and orders nothing by what an entry reads or writes.
- A new kind is added only for a new way a person or a host uses an entry that no existing kind covers.

## Consequences

- The format and the package manager are unchanged.
- A proposal for a new kind must name the use, not the tool.
- A tool is free in how it lays out and describes its companion files.
  A compiler's whole pipeline directory can travel as companions of one entry, found by its user under the installed folder.
- A part published as a playbook is placed, launched and aliased as any playbook is.
  One left out of `main` is installed with no placement, launcher or public lookup, and prepared where the host supplies an engine [[environments-6](../packages/environments.md#environments-6)], [[environments-84](../packages/environments.md#environments-84)].
- Below a playbook's folder, folder capture omits the compiler's build history, build record and generated tests by name [[environments-1](../packages/environments.md#environments-1)], so a companion with such a name there does not ship.
- The package manager cannot tell a reader that two packages' parts fit together.
  The tool that combines them reports a mismatch.
