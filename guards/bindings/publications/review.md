<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the publications binding observes

The [binding declaration](binding.yaml) names two events. The [driver](binding.mjs) runs each sequence with a fresh home and project under the OS temp folder and the library's [stand-in registry](../../../src/testing/standin-registry.ts) on `127.0.0.1`. It has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `write(folder, names)` | The person, in any editor, between publications. | It rewrites the top-level `org:` and `name:` lines of `spex-packages/<folder>/meta.yaml` to name `names`, and checks, reading the file before and after with the `yaml` package, that nothing else of it changed. It reports no effect. |
| `publish(name, rename)` | The person runs [`spex publish <name>`](../../../src/commands/publish.ts) in the project. The driver calls the command line's own `publish` command, built in the copy, from the project folder, as a shell there does. A `rename` is the person's edit of the folder's `meta.yaml` while the command runs, which the code does not choose. | While the command runs with a `rename`, the driver rewrites the `meta.yaml` of `name`'s folder, as `write` does, at the moment the command sends the registry its question for the account's orgs, `GET /api/v1/account/orgs`, before the request leaves; where the command sends no such question, it rewrites the file just after the command ends. It keeps the body of every upload the command sends, a `PUT` under `/api/v1/packages/`, as sent, whatever the registry answers. After the command, it reads `uploaded` from those bodies: each a gzipped tarball, unpacked by the driver with `node:zlib` and a reading of the tar headers of its own, whose `meta.yaml` at the archive's root names a package by its `org` and `name`, read with the `yaml` package. A refusal is the command failing as it says; any other error, an upload that names no declared package or holds no single root `meta.yaml`, and a body the driver cannot read each fail the binding. |

Each sequence starts with a home holding the account's sign-in for publishing at the stand-in, stored through `credentialsOf()` as `spex login` stores it, with an access secret that expires far beyond any run; a stand-in of its own that lets that sign-in publish to `acme` and `zeta`; and a project with an empty `.git` folder, a format 2 `spex.yaml` naming the stand-in as its registry and requesting no package, and the three folders `spex-packages/acme/kit/`, `spex-packages/acme/tool/` and `spex-packages/zeta/kit/`.
The folders are built once for the driver's process by the copy's own `spex export <org>/<pkg> --skill .claude/skills/greet --license Apache-2.0`, in a project and home of their own, each from one skill, and copied into every sequence's project; the driver checks that each `meta.yaml` names its own package.

## environments-75

The rule is about the releases a publication sends, so the driver reads them where they leave the device: the bodies the command hands the global `fetch`, never what the command prints or what the registry kept.
The registry client sends every request through the global `fetch`, which the driver replaces before any client is made: a request to an origin other than the sequence's stand-in is refused as a network failure and fails the event, so no run reaches a real service, and no upload can leave by another way unseen.
The rename during a publication is made while the command waits for the registry's answer about the account's orgs, after its first reading of the folder and before it captures the release it uploads, which is the window in which a check made on the first reading alone lets another package go up.

The model takes from the stand-in that it lets the account publish to every org of the declared packages, and that `uploaded` counts a release once sent, whether the registry stores it, refuses a version it already holds or refuses an archive whose name differs from the address it was sent to; and from the person that each rewrite changes only the `org` and `name` of the file.

Not driven, and so not observed:

- `spex publish` with no name, `--dry-run` or `--registry`: the first picks the one folder under `spex-packages/` and checks it as a named one, and the others upload nothing or change only where the release goes;
- a folder that a path request in `spex.yaml` names, which the command takes in place of `spex-packages/<org>/<pkg>/` and checks alike;
- a publication refused for another reason, signed out, an org the account may not publish to, a missing license or description, or an unavailable registry: each refuses before anything is sent;
- a rewrite of the folder while the release is captured, between the capture's first reading of the files and its reading of each file again, which the capture refuses as a source changed while preparing;
- an explicitly supplied org, which `spex publish` never supplies, and which `preparePublication()` sets in the captured `meta.yaml` alone, refusing a manifest where another field, as a `name` aliased to the org, would change with it;
- a host's publication through the library's `publishRelease()`, which is given no package name and uploads the captured release under the name its own `meta.yaml` gives, so environments-74 does not speak of it.

## The code the rule depends on

The declaration's `code` names six files; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`commands/publish.ts`](../../../src/commands/publish.ts) | `publish` finds the folder of the named package, refuses a folder whose `meta.yaml` names another package, asks the registry for the account's orgs, captures the release with `preparePublication()`, refuses a capture naming another package, and uploads the captured archive under the named package. The kept faults `unchecked-name`, `org-ignored` and `checked-before-the-wait` patch it. |
| [`lib/environment/archive.ts`](../../../src/lib/environment/archive.ts) | `preparePublication()` reads the folder, reads each file again to refuse one changed meanwhile, and packs the archive from those bytes, returning the manifest parsed from the captured `meta.yaml`. |
| [`lib/environment/builtins.ts`](../../../src/lib/environment/builtins.ts) | The registry `publish.ts` uploads through, `env.registryAt()`, is `compositeRegistry()`, whose `publish` forwards the name, version and archive it is handed to the remote registry with `remote.publish(`; a change there could send another name or archive, so the rule depends on it. At `fetch`, the driver reads the package name in each forwarded archive's `meta.yaml`. |
| [`lib/environment/format.ts`](../../../src/lib/environment/format.ts) | `parseReleaseManifest()` reads a format 3 manifest into the `org` and `name` both checks compare. |
| [`lib/environment/release.ts`](../../../src/lib/environment/release.ts) | `readReleaseFolder()`, through `readReleaseFolderData()`, validates the captured folder through `validateRelease()` and returns the manifest the command compares, parsed from the one reading whose digest the capture compares later readings with; `preparePublication()` validates the archive's captured bytes through the same boundary. |
| [`lib/environment/capture.ts`](../../../src/lib/environment/capture.ts) | `captureFolder()` reads the folder's files and digests, including `meta.yaml`, for the first reading and publication capture. |

Everything else the publication reaches is input the model takes as given: the registry client in [`registry.ts`](../../../src/lib/environment/registry.ts), which sends the archive it is handed to the address of the name it is handed; the archive's packing in [`tar.ts`](../../../src/lib/environment/tar.ts); and the sign-in and the registry's name in [`environment.ts`](../../../src/commands/environment.ts) and [`home.ts`](../../../src/commands/home.ts).
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that lets another package's release go up is still found.

## Sinks

`sinks` names `registry.publish(`, the call by which [`publish.ts`](../../../src/commands/publish.ts) and [`archive.ts`](../../../src/lib/environment/archive.ts) upload a release, and `remote.publish(`, the call by which [`builtins.ts`](../../../src/lib/environment/builtins.ts) forwards that upload to the remote registry.
No file of `src` outside the code above holds either, so nothing is held apart.
