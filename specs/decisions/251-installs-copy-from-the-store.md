<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-251: Installs Copy from the Store

## Status

Accepted (2026-11-25) on the owner's direction.
Amends [DR-104](104-spec-package-format-and-client-environments.md), [DR-113](113-a-projects-environment-lives-in-its-working-folder.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).

## Context

- [DR-104](104-spec-package-format-and-client-environments.md) took the store from pnpm: each distinct file once, named by its SHA-256, hard-linked into every environment installing it, "so installs share bytes" [[1]].
  That sentence is the only reason any record gives, and the record's declined alternatives never weigh plain copies.
- The saving is small.
  On the owner's device the store holds 3.2 MB for five environments, so links save about 6.4 MB over copies.
- The cost is not.
  A hard link shares its file's bytes and mode with every other link:
  - a stored file must be read-only, since an edit through any link changes every environment's file and the store's;
  - an executable file needs a second stored copy, under `store/x/<sha256>`, because links share one mode;
  - Windows keeps one read-only mark for all links of a file and refuses to remove a read-only file, so removing any installed tree there makes the stored files writable, and the store marked them read-only again before each link, after each removal and at each collection.
- That last rule took a pull request of its own on 2026-11-06 [[2]], 445 lines added over 11 files, with a suite of 294 lines that CI runs on Windows on the Node the app ships.
- npm keeps the same kind of store, a cache of verified content under the user's home, and copies out of it into each project, checking the content's integrity as it reads [[3]].
- What the store does beside sharing bytes is worth keeping: bytes are verified against the lock's digest before they are kept, the built-in spec package installs offline from its seed, an update fetches only the files the store lacks, and a tree is built again from stored bytes without the network.
- Environments installed until now are hard links, read-only, in every folder the app or the command line installed into, and the home records only the folders the app knows.

## Decision

The core collects the content store after installing its environments, retaining the objects referenced by their locks. It observes installations and migrations through the public library.

## Consequences

- These specs change: `environments` for the store, the copy, the former tree, the collection and their verification; `playbook-library` for the test that prepares a module linked from the store; `storage` for the home's table.
- The library's store loses `link`, `removeLinked` and the executable half of every key, so the next release of `@sublang/spex` is a major.
- The Windows coverage on the Node the app ships narrows to what Windows still does differently: read-only files from an earlier release or from Git, and junctions.
- Acceptance checks: an installed tree reading whole after its stored files are removed; two environments holding one file as independent copies, an edit or a removal in one leaving the other and the store as they were; a wrong digest installing nothing; a stored file changed behind the store installing nothing and fetched at the next install; `cache/` deleted mid-way rebuilt; the built-in spec package installing offline; an update fetching only the files the store lacks; a former linked tree replaced by copies with nothing fetched; a file a stale lock selects, stored under `store/x/` alone, still stored after the collection.
- What the reader sees: `.spex/packages/` a few megabytes larger per environment, its files writable, and one reinstall of each environment at the first start.

## References

[1]: https://pnpm.io/motivation "pnpm: Motivation"
[2]: https://github.com/sublang-ai/spex/pull/366 "Spex pull request 366 — Remove read-only store files on Windows"
[3]: https://docs.npmjs.com/cli/v11/commands/npm-cache "npm cache: data verified for integrity on insertion and extraction"
