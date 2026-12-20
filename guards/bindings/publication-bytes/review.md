<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the publication-bytes binding observes

The [binding declaration](binding.yaml) names three events. The [driver](binding.mjs) runs each sequence with a fresh home and project under the OS temp folder and the library's [stand-in registry](../../../src/testing/standin-registry.ts) on `127.0.0.1`. It has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `publish` | The person runs [`spex publish acme/kit`](../../../src/commands/publish.ts) in the project. The driver calls the command line's own `publish` command, built in the copy, from the project folder, as a shell there does. | Before the call the driver reads every file of the package folder, path, bytes and executable bit, as the folder stands when the publication begins. It sees every reading of a file's bytes through Node's `readFile` of `node:fs/promises`, which it wraps before any code is loaded and makes the live binding of the code's imports with `syncBuiltinESMExports()`. Once the registry has answered `GET /api/v1/account/orgs`, the question the command asks before it captures the release, the first such reading of `README.md` returns Node's bytes to its caller only when `finish` lets it, so the publication waits there with those bytes read. The event returns when the publication waits there (`held`) or ends, whichever comes first, with what it sent so far. |
| `rewrite` | The person rewrites `file`: for `readme`, replaces the bytes of `spex-packages/acme/kit/README.md` with a text the file has not held before in the sequence; for `manifest`, replaces the text of the `description` line of `spex-packages/acme/kit/meta.yaml` with one it has not held, every other line kept; every other file left as it was. The code does not choose either. | The driver writes the file with Node's own `writeFileSync`, which it does not wrap, the description through the one line `spex export` writes for it, failing the event where there is none. While a publication waits, this is a change between the capture's first reading of the file and its last; while none waits, it is a change the next publication begins with. |
| `finish` | The publication that waits goes on. | The driver lets the held reading return and awaits the command. |

`publish` and `finish` keep the body of every upload the command sends, a `PUT` under `/api/v1/packages/`, as sent, whatever the registry answers. `sent` is whether one such body was sent. `release` compares the files of that gzipped tarball, unpacked by the driver with `node:zlib` and a reading of the tar headers of its own, path, bytes and executable bit, with the folder's files: `begun` where they are every file as the folder stood when the publication began and no other, `edited` where they are every file as it stands after the person's rewrites and that differs, and `other` for anything else, a file missing, added, outside the root `kit/` or with other bytes or bit. A refusal is the command failing as it says; any other error, a request to another origin, a body the driver cannot read or two uploads in one publication each fail the binding. `stop` lets a waiting publication go on and awaits it before it removes the sequence's folders.

Each sequence starts with a home holding the account's sign-in for publishing at the stand-in, stored through `credentialsOf()` as `spex login` stores it, with an access secret that expires far beyond any run; a stand-in of its own that lets that sign-in publish to `acme`; and a project with an empty `.git` folder, a `spex.yaml` naming the stand-in as its registry and requesting no package, and the folder `spex-packages/acme/kit/`.
The folder is built once for the driver's process by the copy's own `spex export acme/kit --skill .claude/skills/greet --license Apache-2.0`, in a project and home of its own, from one skill, and copied into every sequence's project; it holds `meta.yaml`, `README.md`, `LICENSE` where the export writes one, and the skill.

## environments-94

The rule is about the bytes a publication sends against the bytes its capture read, so the driver reads them where they leave the device: the bodies the command hands the global `fetch`, never what the command prints or what the registry kept.
The registry client sends every request through the global `fetch`, which the driver replaces before any client is made: a request to an origin other than the sequence's stand-in is refused as a network failure and fails the event, so no run reaches a real service, and no upload can leave by another way unseen.
Every file of the release is compared, so a release with any file's bytes other than those the folder held, `README.md` missing or a file added, is `other`, which the rule forbids at every step it applies to.

The capture and the person's edit are separate events, so the model keeps where the publication stands: no publication waits; one waits with the folder unchanged since its capture first read `README.md`; or one waits after the person rewrote `README.md` or the description in `meta.yaml`.
The hold is at the capture's own first reading of `README.md`: `preparePublication()` in [`archive.ts`](../../../src/lib/environment/archive.ts) runs `readRelease()` in [`format.ts`](../../../src/lib/environment/format.ts), which reads `meta.yaml` with `readFileSync` and parses the manifest it checks, then, in `listReleaseFiles()`, reads each file with `readFile` to take its digest and refuses a `meta.yaml` whose digest is not that of the bytes it parsed; `preparePublication()` then reads each file again with `readFileSync` and refuses one whose digest differs.
`README.md` sorts before `meta.yaml` and `skills/`, so at the hold the capture has read `meta.yaml` once, for its manifest, and `README.md` once, and has still to read the rest of the release and every file again: a rewrite of either file there falls between two of the capture's readings of it.
The model treats a rewrite of either file alike, since the code compares every later reading of each with its first.
The command's own reading of the folder before the registry's question, `readRelease()` in [`publish.ts`](../../../src/commands/publish.ts), is passed over, since it comes before the answer.

The model takes from the stand-in that it lets the account publish to `acme`, and that `sent` counts a release once sent, whether the registry stores it or refuses a version it already holds; and from the person that each rewrite changes only the bytes of `README.md` or the description in `meta.yaml`, to a text the file has not held, so a rewrite never restores bytes the capture first read.
Translation `a` keeps whether a publication waits and whether a file changed while it waited; `b` keeps whether one waits and the set of files rewritten while it waited.
Each model gives, at `publish`, a held publication that has sent nothing; at `finish`, nothing sent after a rewrite while it waited, and otherwise the release as the folder stood when the publication began, which is what the capture read, since this binding supplies no org or license; a rewrite while no publication waits is part of what the next one begins with.
The rule applies at `publish` and `finish`: nothing may go up after a rewrite while the publication waited, and any release that goes up must be `begun`.

What each answer exposes:

- `sent` at `finish` after a rewrite while the publication waited exposes a capture that does not refuse a changed file: one that still reads each file again and compares but lets a difference pass, uploading each file's first reading (the kept fault `kept-first-reading`, which sends `begun` after a rewrite of either file); one that checks the folder and then reads each file again for the archive without comparing (the kept fault `repacked-by-path`, which restores the defect 153026d0 repaired and sends `edited` after a rewrite of `README.md`); or one that checks the manifest from one reading of `meta.yaml` and takes the digest it compares from another (the kept fault `manifest-read-apart`, which sends `edited` after a rewrite of the description);
- `release` other than `begun` without such a rewrite exposes a release whose bytes are not those the capture read, as a packing that drops, adds or alters a file;
- `sent` false at `finish` without such a rewrite, or `held` false, exposes a publication that refuses an unchanged folder or never reaches its capture, which the rule allows but the model does not give.

Not driven, and so not observed:

- a rewrite at any other moment of the capture: between a file's last reading and the end of the capture, which goes up as read and is no change between the capture's readings of that file, or as the upload leaves, which no code under `code` reads again;
- a rewrite that restores bytes the capture first read, which the capture's digest comparison cannot see and the rule does not forbid;
- a rewrite of `meta.yaml` other than of its description, as of its name, version or artifacts, which the capture checks by the same comparisons, and which may also be refused as another package or a broken release; a rewrite of the skill, which the capture checks by the same digest comparison as `README.md`; and a file added to or removed from the folder during the capture;
- `spex publish` with no name, `--dry-run` or `--registry`, a folder that a path request in `spex.yaml` names, an explicitly supplied org and license, which change the captured `meta.yaml` only, and a publication refused for another reason, each of which reaches the same `preparePublication()` or uploads nothing;
- a host's publication through the library's `publishRelease()` or the app's `EnvironmentManager.publish()`, which call `preparePublication()` and upload its archive.

The project's tests were considered: [`package-commands.integration.test.ts`](../../../src/package-commands.integration.test.ts) and [`release-files.integration.test.ts`](../../../src/lib/environment/release-files.integration.test.ts) publish to a stand-in, and none changes a file while a publication captures it, so the driver alone stages that history.

## The code the rule depends on

The declaration's `code` names four files; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`commands/publish.ts`](../../../src/commands/publish.ts) | `publish` reads and checks the folder, asks the registry for the account's orgs, captures the release with `preparePublication()` and uploads the captured archive with `registry.publish(`, a refusal of the capture sending nothing. |
| [`lib/environment/archive.ts`](../../../src/lib/environment/archive.ts) | `preparePublication()` reads the folder, reads each file again to refuse one changed meanwhile, packs the archive from those bytes and checks the archive it packed. The kept faults `repacked-by-path` and `kept-first-reading` patch it. |
| [`lib/environment/format.ts`](../../../src/lib/environment/format.ts) | `readRelease()` reads the manifest it checks and, through `listReleaseFiles()`, each file's digest, which the capture compares, refusing a `meta.yaml` changed between the two; the kept faults `kept-first-reading` and `manifest-read-apart` patch it. |
| [`lib/environment/builtins.ts`](../../../src/lib/environment/builtins.ts) | The registry `publish.ts` uploads through, `env.registryAt()`, is `compositeRegistry()`, whose `publish` forwards the archive it is handed to the remote registry with `remote.publish(`; a change there could send other bytes. |

Everything else the publication reaches is input the model takes as given: the registry client in [`registry.ts`](../../../src/lib/environment/registry.ts), which sends the archive it is handed; the archive's packing in [`tar.ts`](../../../src/lib/environment/tar.ts); and the sign-in and the registry's name in [`environment.ts`](../../../src/commands/environment.ts) and [`home.ts`](../../../src/commands/home.ts).

## Sinks

`sinks` names `registry.publish(`, the call by which [`publish.ts`](../../../src/commands/publish.ts) and [`archive.ts`](../../../src/lib/environment/archive.ts) upload a release, and `remote.publish(`, the call by which [`builtins.ts`](../../../src/lib/environment/builtins.ts) forwards that upload to the remote registry.
No file of `src` outside the code above holds either, so nothing is held apart.
