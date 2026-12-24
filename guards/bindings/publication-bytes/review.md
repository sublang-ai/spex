<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the publication-bytes binding observes

The [binding declaration](binding.yaml) names seven events. The [driver](binding.mjs) runs each sequence with a fresh home and project under the OS temp folder and the library's [stand-in registry](../../../src/testing/standin-registry.ts) on `127.0.0.1`. It has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `publish` | The person runs [`spex publish acme/kit`](../../../src/commands/publish.ts) in the project, called as the command line's own `publish` command in the copy. | The driver reads every file of the package folder before the call. After it, it reads what was sent. |
| `begin(at)` | The same command, which the driver holds at one of three points. | At 0 the driver holds back the registry's answer to `GET /api/v1/account/orgs`. For 1 and 2 it replaces Node's `readFile` of `node:fs/promises` and `readFileSync` of `node:fs` with ones that return what Node returned and, once that answer has come, notes each file of the folder read. The `readFile` that brings the publication to the point named returns to its caller only at `finish`. |
| `rewriteManifest`, `rewriteSkill`, `rewriteReadme` | The person, in any editor. The driver, not the code, chooses the moment. | It replaces the last four letters of the `description` line of `meta.yaml`, of `SKILL.md` or of `README.md` with a number the file has not held in the sequence. The file keeps its length and times, so a publication comparing less than the bytes takes it for unchanged. |
| `dropLicense` | The person, as above. | It takes the `license` line out of `meta.yaml`. |
| `finish` | The publication that waits goes on and ends. | The driver lets the held answer or reading return, awaits the command and reads what was sent. |

What was sent is the body the code hands the global `fetch` in a `PUT` under `/api/v1/packages/`, whatever the registry answers: a gzipped tarball the driver unpacks with `node:zlib` and a reading of the tar headers of its own.
It compares each file's bytes with the folder as it stood before the command and as it stands after it, and the names and executable bits of all.
A refusal is the command failing as it says. Any other error, a request to another origin, a body the driver cannot read, or two uploads in one publication fail the binding.

Each sequence starts with a home signed in for publishing, with an access secret that expires far beyond any run, a stand-in that lets the account publish to `acme`, and a project holding `spex-packages/acme/kit/` as the copy's own `spex export` builds it: `README.md`, `meta.yaml` and one skill's `SKILL.md`.

## environments-102

The rule compares what leaves the device with what the capture read, so the driver reads the upload where it leaves and stages the outside action that can part the two: an edit after the command first read the folder.

`capturePublication()` in [`archive.ts`](../../../src/lib/environment/archive.ts) reads every file once, in name order, through `captureFolder()`: `README.md`, `meta.yaml`, then `SKILL.md`. It checks the release from those bytes, reads every file again and refuses a difference, then packs the first readings.
The command also reads and checks the folder before it asks the registry, and holds those bytes while it waits for the answer.
The model therefore keeps where the publication waits and which files changed before the capture read them and which after.
The three waiting points separate the plausible wrong decisions:

- waiting for the registry, a rewrite of `meta.yaml` comes after the command's own reading and before the capture's, so a publication that uploads the manifest it already held sends the bytes from before the rewrite, and one that relies on its earlier check sends a release with no license;
- waiting partway, a rewrite of `meta.yaml` comes after its first reading and one of `SKILL.md` before, so a capture that never compares uploads two files that never stood together. A rewrite of `meta.yaml` alone shows a manifest checked in one reading and uploaded from another, as the code of b0882584 did;
- waiting once every file is read, a rewrite comes before every second reading, so a capture that compares each file as it goes, or packs from an unchecked second reading, uploads.

The file the capture reads first is a fact of the code. A capture that reads `SKILL.md` first never comes to the partway point, so `begin` reports that it does not wait, which differs from the model. An upload sent before the publication waits is reported at `finish`, with every other.

The model takes from the registry only its answer to which orgs the account may publish to, and from the person that a rewrite leaves the release valid under its name and version, and that taking the license out does not.

Untested paths:

- an edit at another moment, as after a file's second reading, or one undone before the second reading, which no reading of the capture returns. The test named `environments-93` in [`environment-contract.integration.test.ts`](../../../src/lib/environment/environment-contract.integration.test.ts) counts the readings, so a capture that reads a file a third time, to pack it unchecked, fails there;
- a file removed during the capture, the rule's "or is gone", which the same test stages; a file added during it;
- an edit of a manifest's name, which `environments-75` checks, or of its version;
- a check of the captured release other than its license, which ordinary tests of the release folder cover;
- a folder that a path request in `spex.yaml` names, and `--registry`, which reach the same capture;
- a publication that supplies an org and license, as another host of the library may: environments-101's tests cover it;
- `publishRelease()`, the library's own publication, which uploads the same capture.

Paths the observation cannot see: a file read as a stream or through a file handle, and a request that bypasses the global `fetch`. No code under `code` uses either.

## The code the rule depends on

| File | Why the rule depends on it |
| --- | --- |
| [`commands/publish.ts`](../../../src/commands/publish.ts) | `publish` captures the release after the registry's answer and uploads the captured archive. |
| [`lib/environment/archive.ts`](../../../src/lib/environment/archive.ts) | `capturePublication()` compares the second readings and packs the first. |
| [`lib/environment/release.ts`](../../../src/lib/environment/release.ts) | `readReleaseFolderData()` checks the release from the bytes of the first readings. |
| [`lib/environment/capture.ts`](../../../src/lib/environment/capture.ts) | `captureFolder()` reads each file once and keeps its bytes. |
| [`lib/environment/builtins.ts`](../../../src/lib/environment/builtins.ts) | `compositeRegistry()` forwards the archive it is handed to the remote registry. |

The model takes as given the manifest's parsing in [`format.ts`](../../../src/lib/environment/format.ts), the packing in [`tar.ts`](../../../src/lib/environment/tar.ts) and the registry client in [`registry.ts`](../../../src/lib/environment/registry.ts). A change there does not count as a change to the guard's code, but every run still tests the code.

## Sinks

`sinks` names `registry.publish(`, the call by which a release is uploaded, and `remote.publish(`, the call by which `builtins.ts` forwards it.
No other file of `src` holds either, so nothing is held apart.
