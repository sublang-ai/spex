<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-269: A Release Holds Nothing of the Compiling Machine

## Status

Accepted (2026-12-23).
Amends [DR-104](104-spec-package-format-and-client-environments.md).

## Context

A release is read on machines other than its author's ([DR-104](104-spec-package-format-and-client-environments.md)).
Folder capture already leaves out what a playbook's compiler derives: its build history, verifier support, introspection bundle and generated tests [[environments-1](../packages/environments.md#environments-1)].

A playbook compiler now also writes two records of the machine it ran on into the artifact folder `<id>.playbook/`:

| File | Holds |
| --- | --- |
| `package.json` | the playbook engine's environment manifest: the absolute paths of the engine and state-machine library it linked, under the engine's mark, a `sublangArtifactEnvironment` member |
| `build-manifest.json` | the compiler's build record: those paths and the absolute path of every input |

In a compile observed with `slc` 0.25.0 and `@sublang/playbook` 21.0.0, these two were the only files capture kept that named a path of the machine.
Each is written under a temporary name, `<name>.<suffix>.tmp`, and renamed, so an interrupted compile can leave that file behind.
Published, they would show every reader of the release the author's folder names, usually a home folder named for an account.
They are of use only where the same engine stands at the same path.
An engine that checks the build record refuses one whose engine it does not find there, and a compile writes both files again.

A `package.json` in `<id>.playbook/` can also be the author's own, giving the module type of a `<id>.playbook/<id>.registry.js`, a location hosts look a module up at [[environments-84](../packages/environments.md#environments-84)].

The same compile leaves its history in the working folder: hundreds of kilobytes for each run, absolute paths included, which Git reports as new files to commit.

## Decision

Folder capture omits both records, in every layout it reads and for a Git revision as for a folder.

- Omit each file whole.
  A release keeps the bytes of every file it holds, so capture never rewrites one to remove a path.
- Tell the engine's manifest by its mark and the build record by its name.
  A `package.json` without the mark stays the author's file and is captured.
  The mark counts whatever its value: no author writes that member, and a later form of the manifest must not bring the paths back.
- Omit the temporary file of either record by its name.
- Read a file name and one JSON key.
  The library still depends on no compiler or engine package [[cli-14](../packages/cli.md#cli-14)].
- Leave immutable inventories as they are: an archive, and a lock that already lists either file, keep it.

Where a host's engine links a path source's playbooks, list the compiler's history in that work tree's local Git excludes [[environments-104](../packages/environments.md#environments-104)].

- List only `.slc/` and `.slc-verify/`: they grow with every compile and no other machine reads them.
  The two records are small and rewritten in place, so whether Git holds them stays the project's choice.
- Anchor the entries to each linked path source's `playbooks/`, the only place capture omits those folders.
  A broader pattern would ignore a file some release holds, which the global records repository then refuses to sync.
  Only a path source lying under another's playbook root can still hold a file the other's entries ignore.
- Write the local exclude file, as for the engine links, never an ignore file the project would commit.
- Keep the entries in a block of their own, so a host that writes the engine links' block itself does not remove them.
- A failure to write them stops nothing: unlike a link, history a sync carries breaks no other machine.

## Consequences

A release captured from now on holds neither record, finished or not.
What an author wrote is published as written.

A Git revision that holds either record locks fewer files at its next resolution than a lock made earlier lists; the earlier lock still installs.
A version of Spex from before this decision refuses the new lock of such a revision, since it reads the record in the revision and finds it absent from the lock.
Every reader of that lock needs a version with this decision, or the revision drops the two files.

The engine's manifest also gave every module in `<id>.playbook/`, the compiler's generated ones among them, its module type.
A compile writes the manifest again; a host that only links its engine into the folder does not.
A registry module bundled into one `.mjs` file needs none.
Read otherwise, those modules take their type from the nearest `package.json` above them, the reader's project's where the release holds none.
A release meant to be read so states the type in a `package.json` at the playbook root, or names its own modules `.mjs`.

The compiler's entry `<id>.mjs` names the build record, and an engine that checks the record refuses the entry without one.
It refused the record already wherever the same engine did not stand at the recorded path; elsewhere, as where the compile ran, an installed copy no longer passes until it is compiled again.
The registry modules hosts look up [[environments-84](../packages/environments.md#environments-84)] name no build record.

The entries reach a work tree at the first install that links its playbooks.
A host that compiles earlier can write the same block before the compile, from the entries the library derives for a path source, every linked source's together since a write replaces the block.
The entries of a source no longer linked stay until an install next links playbooks, and ignore nothing but compiler history.
History Git already tracks stays tracked.

A compiler that ignored its own history would cover projects that compile without such a host; that is outside Spex.
