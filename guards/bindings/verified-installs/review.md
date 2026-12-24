<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the verified-installs binding observes

The [binding declaration](binding.yaml) names two events over two followed files, the release's playbook file `playbooks/ship/ship.md` and skill file `skills/greet/SKILL.md`. The [driver](binding.mjs) runs each sequence with a fresh home under the OS temp folder and the library's [stand-in registry](../../../src/testing/standin-registry.ts) on `127.0.0.1`, holding the release publicly. Each install runs in a clone of its own under that folder. It has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `install(altered)` | The reader clones the project, which holds `spex.yaml` and `spex.lock`, and runs [`spex install`](../../../src/commands/install.ts) there. The driver calls the command line's own `install` command, built in the copy, from the clone, as a shell there does. Whether a download arrives altered is the network's doing, a proxy or a mirror between the device and the registry, not the code's. | Before the command, it makes a fresh clone folder holding `spex.yaml`, naming the stand-in as `registry` and requesting `team/kit` 1.0.0, and `spex.lock`, with the lock entry the library's own resolution writes for the release, its `requests` the digest of that `spex.yaml`, so the lock is current; and it empties the home's `cache/`. While the command runs, every response to a download that carries a file of `altered`, the release archive, which carries both, and that file's own raw download, arrives with a line appended to the bytes the stand-in sent; the version resource, the manifest's raw download and the other file's raw download arrive as sent. After the command, it reads `failed` from whether the command refused, `named` from which followed file's path the refusal's message holds, `installed` and `other` from the bytes at each file's installed path in the clone, and `kept` from the bytes at `store/<sha256>` in the home for each file's digest, each digest computed by the driver with `node:crypto`. A refusal is the command failing as it says; any other error, or a message holding both paths, fails the binding. |
| `alter(at)` | Any process on the device that can write the home's store: the reader, another tool or malware. The store marks its files read-only against an edit by mistake, which stops none of them. | It writes the file's text with a line appended at `store/<sha256>` for that file's digest, lifting the read-only mark first where a file stands there and setting it again after. It reports no effect. |

The requests and lock use format 2. The release is made once for the driver's process: a whole format 3 release folder listing `skills/greet` and `playbooks/ship` in `main`, packed by `preparePublication()`, and the lock entry the library's `resolve()` writes for it at a stand-in of its own, closed before any sequence starts. The driver checks that the lock lists `meta.yaml`, the playbook's file and the skill's file in that order, each followed file at the digest of the bytes the release holds.

## environments-73

The rule is about the bytes an install leaves installed and stored, so the driver reads them where they are once the command has ended: each followed file at its installed path in the clone, and at its digest in the store, never from what the command says it did.
Every install runs in a fresh clone, so the clone's installed tree is what that install alone left, and every installed file is copied out of the store; the install's shortcut that leaves a current tree as it stands, without copying, is never taken.
The home's `cache/` is emptied before each install, as the package manager allows at any time, so the install asks the registry for whatever the store lacks and a cached archive serves no install.

The driver replaces the global `fetch`, through which the registry client sends every request, before any client is made: a request to an origin other than the sequence's stand-in is refused as a network failure and fails the event, so no run reaches a real service.
An altered archive misses the checksum the lock records and is set aside; the install then takes each file the store lacks by its raw download, in the lock's order, so an altered file reaches the store's check of fetched bytes, `ContentStore.put()`, by way of `putVerified()`, and the files before it in that order are stored.
`alter` reaches the check on the copy out of the store, `ContentStore.copy()`, at the next install, whatever the store held before; the copy goes in the lock's order and stops at the first stored file that no longer matches, so a second such file is neither copied nor removed by that install.

The model takes from the stand-in that it serves the release as it holds it; from the network that it delivers each download carrying a followed file altered or not, as `altered` says, and every other answer as sent; and from the device that `alter` leaves other bytes at the stored file.
The model's `installed` holds every value of the file set after a successful install: the declared values are the release's two followed files, and the driver follows those alone.

Not driven, and so not observed:

- a release archive at the checksum the lock records whose member differs from the file's digest: the lock pins the archive's bytes, so an archive changed on the way fails its checksum and never reaches the store, and such an archive needs a lock resolved from a release whose archive and file list disagree, which this one project's lock is not; the store's check of an archive's members is the same `putVerified()`, and the library's environment contract test drives that path;
- bytes changed in the store while an install runs, between storing a file and copying it out: the copy's check is the same, and an alteration between installs reaches it;
- the manifest's bytes altered: the manifest arrives as sent, so every failure is a followed file's;
- a cached archive in `cache/` altered: the cache is emptied before every install, and a cached archive's checksum is checked as it is read;
- a former copy under `store/x/`, the built-in package served from the device's seed, Git and path sources, each verified by the same `putVerified()` or `ContentStore.put()`;
- a host's engine preparation of the staged tree: the command line has no engine, and the rule leaves that preparation to the host;
- the placement of the installed skill and playbook in the clone's agent folders, which copies the installed files.

## The code the rule depends on

The declaration's `code` names four files; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`commands/install.ts`](../../../src/commands/install.ts) | `spex install` settles the environment and prints what it installed, or refuses. |
| [`settle.ts`](../../../src/commands/settle.ts) | `settle()` hands the library's `install()` the home's store and cache, and `refusalOf()` phrases an install's failure, keeping the message that names the file. |
| [`lib/environment/install.ts`](../../../src/lib/environment/install.ts) | `install()` fetches only the files the store lacks, stores each through `putVerified()`, copies each locked file out of the store into the staged tree, validates the staged release and its locked public paths, and swaps it in only where every copy succeeded; a copy that fails its check fails the install naming the file. The kept fault `quiet-refetch` patches it. |
| [`store.ts`](../../../src/lib/environment/store.ts) | `ContentStore.put()` verifies bytes against their digest before it writes them, and `ContentStore.copy()` verifies the stored bytes as it reads them, removing a stored file that no longer matches. The kept faults `unverified-store`, `unchecked-copy`, `altered-kept` and `crlf-stored` patch it. |

Everything else the install reaches is input the model takes as given: `sha256Hex()` in [`format.ts`](../../../src/lib/environment/format.ts), a SHA-256 from `node:crypto`; `removeTree()` in [`files.ts`](../../../src/lib/files.ts), which removes the stored file; the registry client in [`registry.ts`](../../../src/lib/environment/registry.ts), which hands on the bytes each answer carries; and the archive's reading in [`tar.ts`](../../../src/lib/environment/tar.ts).
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that lets other bytes be installed or stored is still found.

## Sinks

`sinks` names `store.copy(`, the one call by which [`install.ts`](../../../src/lib/environment/install.ts) copies a stored file into the installed tree.
No file of `src` outside the code above holds it, so nothing is held apart.
[`builtins.ts`](../../../src/lib/environment/builtins.ts) calls `store.put(` outside the code above to seed the built-in package; `ContentStore.put()` checks those bytes against their digest in `store.ts`, so `store.put(` is no sink here.
