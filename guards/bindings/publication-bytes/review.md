<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the publication-bytes binding observes

The [binding declaration](binding.yaml) names one event. The [driver](binding.mjs) runs each sequence with a fresh home and project under the OS temp folder and the library's [stand-in registry](../../../src/testing/standin-registry.ts) on `127.0.0.1`. It has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `publish(rewrite)` | The person runs [`spex publish acme/kit`](../../../src/commands/publish.ts) in the project. The driver calls the command line's own `publish` command, built in the copy, from the project folder, as a shell there does. A `rewrite` is the person's edit of `spex-packages/acme/kit/README.md` while the command runs, which the code does not choose. | With a `rewrite`, the driver replaces the bytes of that `README.md` with other text just after the command's first reading of the file once the registry has answered `GET /api/v1/account/orgs`, the question the command asks before it captures the release. It sees every reading of a file's bytes through Node's `readFileSync` of `node:fs` and `readFile` of `node:fs/promises`, which it wraps before any code is loaded and makes the live bindings of the code's imports with `syncBuiltinESMExports()`; the rewrite is made after Node's reading returns and before the caller gets the bytes, so the bytes that reading returned are the file's text before the rewrite. Where the command never reads the file again after that answer, the event fails as a failing binding: the rewrite could not be staged where declared. It keeps the body of every upload the command sends, a `PUT` under `/api/v1/packages/`, as sent, whatever the registry answers. After the command, `sent` is whether one such body was sent, and `rewritten` whether the `README.md` at the root of that gzipped tarball, unpacked by the driver with `node:zlib` and a reading of the tar headers of its own, holds exactly the text of this publication's rewrite. A refusal is the command failing as it says; any other error, a request to another origin, a body the driver cannot read, two uploads in one publication or an upload holding no single root `README.md` each fail the binding. |

Each sequence starts with a home holding the account's sign-in for publishing at the stand-in, stored through `credentialsOf()` as `spex login` stores it, with an access secret that expires far beyond any run; a stand-in of its own that lets that sign-in publish to `acme`; and a project with an empty `.git` folder, a `spex.yaml` naming the stand-in as its registry and requesting no package, and the folder `spex-packages/acme/kit/`.
The folder is built once for the driver's process by the copy's own `spex export acme/kit --skill .claude/skills/greet --license Apache-2.0`, in a project and home of its own, from one skill, and copied into every sequence's project; it holds `meta.yaml`, `README.md`, `LICENSE` where the export writes one, and the skill.
Each rewrite changes the file: where it holds the text `spex export` wrote, the person writes another text; where it holds that other text, from a rewrite earlier in the sequence, the person writes back what `spex export` wrote.

## environments-94

The rule is about the bytes a publication sends against the bytes it captured and validated, so the driver reads them where they leave the device: the bodies the command hands the global `fetch`, never what the command prints or what the registry kept.
The registry client sends every request through the global `fetch`, which the driver replaces before any client is made: a request to an origin other than the sequence's stand-in is refused as a network failure and fails the event, so no run reaches a real service, and no upload can leave by another way unseen.

The rewrite is staged at the first reading of `README.md` after the registry's answer, which in this code is the capture's own first reading: `preparePublication()` in [`archive.ts`](../../../src/lib/environment/archive.ts) runs `readRelease()`, whose `listReleaseFiles()` in [`format.ts`](../../../src/lib/environment/format.ts) reads each file with `readFile` to take its digest, then reads each file again with `readFileSync` and refuses one whose digest differs.
`README.md` sorts before `meta.yaml` and `skills/`, so after that first reading the capture still reads the rest of the release: the rewrite is made while the release is captured, as the item's case says.
The command's own reading of the folder before the registry's question, `readRelease()` in [`publish.ts`](../../../src/commands/publish.ts), is passed over, since it comes before the answer.

The model takes from the stand-in that it lets the account publish to `acme`, and that `sent` counts a release once sent, whether the registry stores it or refuses a version it already holds; and from the person that each rewrite changes only the bytes of `README.md`.
The model keeps nothing between publications: each reads the folder afresh, and `rewritten` speaks only of this publication's rewrite.

What each answer exposes:

- `sent` with a rewrite exposes a capture that does not refuse a changed source, as a capture that reads each file once and keeps those bytes (the kept fault `kept-first-reading`), or one that checks the folder and then reads each file again for the archive without comparing (the kept fault `repacked-by-path`, which restores the defect 153026d0 repaired);
- `rewritten` with a rewrite exposes a release whose bytes were read after the checks, so that the bytes checked are not the bytes sent (`repacked-by-path`);
- `sent` without a rewrite exposes a capture that refuses an unchanged folder, which the rule allows but the model does not give.

Not driven, and so not observed:

- a rewrite at any other moment: before the registry's answer, which the capture then reads as the release, or after the capture as the upload leaves, which no code under `code` reads again; neither is a change while the release is captured;
- a rewrite of `meta.yaml` or of the skill, which the capture checks by the same digest comparison as `README.md`, and a file added to or removed from the folder during the capture;
- `spex publish` with no name, `--dry-run` or `--registry`, a folder that a path request in `spex.yaml` names, an explicitly supplied org and license, and a publication refused for another reason, each of which reaches the same `preparePublication()` or uploads nothing;
- a host's publication through the library's `publishRelease()` or the app's `EnvironmentManager.publish()`, which call `preparePublication()` and upload its archive.

The project's tests were considered: [`package-commands.integration.test.ts`](../../../src/package-commands.integration.test.ts) and [`release-files.integration.test.ts`](../../../src/lib/environment/release-files.integration.test.ts) publish to a stand-in, and none changes a file while a publication captures it, so the driver alone stages that history.

## The code the rule depends on

The declaration's `code` names four files; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`commands/publish.ts`](../../../src/commands/publish.ts) | `publish` reads and checks the folder, asks the registry for the account's orgs, captures the release with `preparePublication()` and uploads the captured archive with `registry.publish(`, a refusal of the capture sending nothing. |
| [`lib/environment/archive.ts`](../../../src/lib/environment/archive.ts) | `preparePublication()` reads the folder, reads each file again to refuse one changed meanwhile, packs the archive from those bytes and checks the archive it packed. The kept faults `repacked-by-path` and `kept-first-reading` patch it. |
| [`lib/environment/format.ts`](../../../src/lib/environment/format.ts) | `readRelease()` and `listReleaseFiles()` read the folder and take each file's digest, which the capture compares; the kept fault `kept-first-reading` patches it. |
| [`lib/environment/builtins.ts`](../../../src/lib/environment/builtins.ts) | The registry `publish.ts` uploads through, `env.registryAt()`, is `compositeRegistry()`, whose `publish` forwards the archive it is handed to the remote registry with `remote.publish(`; a change there could send other bytes. |

Everything else the publication reaches is input the model takes as given: the registry client in [`registry.ts`](../../../src/lib/environment/registry.ts), which sends the archive it is handed; the archive's packing in [`tar.ts`](../../../src/lib/environment/tar.ts); and the sign-in and the registry's name in [`environment.ts`](../../../src/commands/environment.ts) and [`home.ts`](../../../src/commands/home.ts).

## Sinks

`sinks` names `registry.publish(`, the call by which [`publish.ts`](../../../src/commands/publish.ts) and [`archive.ts`](../../../src/lib/environment/archive.ts) upload a release, and `remote.publish(`, the call by which [`builtins.ts`](../../../src/lib/environment/builtins.ts) forwards that upload to the remote registry.
No file of `src` outside the code above holds either, so nothing is held apart.
