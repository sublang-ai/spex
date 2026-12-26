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

### The account

This revision adds the [account](account.md) and compares it with the guard. It changes nothing the guard checks. The seventeen approved cases and five kept faults stand.

### Outstanding

These differences have no approved case here. They remain work for the guard of [environments-93](../../../specs/packages/environments.md#environments-93).

- **Which folder and which call.** An inferred name can lead to a path request. A later request edit must be distinguished from a change in that folder. The guard cannot check whose bytes were checked and sent there, or either the capture or the refusal to upload on a direct library call without the command's first check and wait.
- **Which files.** A name can appear before or after listing. Its kind, mode, target or contents can change before opening. Exclusions, aliases and the gaps in an export or migration can change what is retained. The three fixed files cannot show whether the upload holds exactly that release.
- **A file gone.** No step removes a retained file or makes its comparison read fail. The guard misses the ban on sending even the checked copy when the file is gone. It cannot distinguish another read error from absence.
- **Which reading.** One stop per call misses an edit after the readme alone, edits on both sides of a first reading, a restoration, and edits between or after comparisons. The guard cannot check refusal against each file at its own reread or the use of its first bytes when the folder ends differently.
- **Which checks passed.** Beyond license loss, a changed identity, version or description, invalid layout, skill header or authoring error, or a failed archive check can change what passes. The guard cannot tell whether only the newly checked release goes up or a failed one goes up.
- **Supplied org and license.** The guard cannot tell an allowed replacement or insertion from an unrelated change, check that equal values stay as written, or detect a send when the edit is impossible.
- **Whether and what leaves.** Other origins, permission and grant outcomes, advice after packing and publisher choice can change whether a send is attempted. A holder of the archive can change it during a grant wait or between stream pulls. The guard misses sends on those paths and cannot compare a partial or altered transfer with the checked bytes.

### Gaps in the evidence

- The [driver](binding.mjs) records a set of names, losing read counts, order and returned bytes. The middle stop need not have seen the readme. The last need only have seen every name. The driver tries to restore access and modification times without checking all timestamps. Removing the license shortens the file.
- For `whole`, the driver compares with the final folder. Repeated tar names overwrite one another and nonregular entries go uncounted. The fixture does not vary the execute bit independently.
- The driver sees a small PUT even on rejection. Above 65,536 compressed bytes the client streams and the driver fails on the body. File handles, file streams, another upload route and calls outside global `fetch` escape the corresponding hooks.
- Only the named command at the project's registry runs here. No probe brings in the other callers or ordinary tests below. The stand-in shows no deployed authorization, cancellation or persistence behavior. The note has no record of which filesystems ran.
- No approved case singles out a license lost before a later call (`begin` can return `waits: false`), a repeat rewrite, a changed execute bit, or a send the registry rejects.

### Questions for the person

- **as read, no run has shown it** — The comparison reopens a path without the first open's final-link precaution. Is the file gone if a replacement, a link or a changed parent yields identical bytes? Does it matter that two names reach one object?
- **as read, no run has shown it** — The walk reads a playbook engine record to exclude it and never compares it. Does “a file its capture had read” include that discarded reading or only retained files?
- **as read, no run has shown it** — Where an outside caller holds the prepared array or supplies the publisher or transport, which handoff counts as the package manager's upload, returning the array, calling the publisher, handing over the body or transmitting it?

### Where the entries go

“In the model” includes what remains to be added under Outstanding. The event names say what the [present declaration](binding.yaml) already holds. The account's **Where read** gives the sources by entry.

| In the model | What matters to the rule |
| --- | --- |
| H1, O1, O2, I1 | The request, candidates, chosen name, folder and origin, fixed here to one choice. |
| H2, I2, T1, R1 | Each listing, inspection, opening and reopening, with the actual kind, mode, aliases, bytes or failure. The three rewrites keep only permanent byte changes. |
| H3, H5, O3, O10 | Keep the initial walk, retained paths and first readings, each comparison and the unpacked release apart. `begin(at)` and `finish` distinguish changes before and after a first reading at one stop. |
| H4, O4, I3, I4, R3 | Exact keys, folded collisions, parsing, required entries and validation at each check. Only `dropLicense` changes validity here, including for the next call. |
| H4, O11, O14 | Supplied values, the scalar ranges or insertion point and the resulting text or refusal. Preparation alone sends nothing. |
| H5, O12, O13, R2 | Keep encoding, decoding and digest results, repeated paths, bytes and execute bits through the packed comparison. Today the effects give three byte classes per file and `whole`. |
| O5, O7, T2 | `publish` or `begin` and `finish` keep the preliminary refusal, the wait for the answer and the new capture. |
| H6, O8, O19, I5, T6, R5 | Keep waits and grant, error and permission outcomes separately for each request. The fixture fixes a favorable org answer. Only `begin(0)` holds it back. |
| O9, I5 | Advice can take time and affect the next grant between packing and dispatch. |
| O15 | The caller supplies a directory and publisher and skips the command's preliminary decisions. |
| O21–O23, T3 | Keep visible staging, claims, removal, replacement and restoration in order wherever the walk can see them. |
| H7, O17, O18, I6, R4 | The publisher, destination, package and version, refusal or dispatch, body, stream pulls and cancellation. `sent` counts the attempt. |
| T5, R4 | Keep who can write the array and when another party reads it. The command keeps it private until dispatch. |

| Left out | What shows it |
| --- | --- |
| H1, O1, O5, I1, O7 diagnostics | Argument hints, the format 2 sibling check and suggested moves end in refusal. None selects a release for a later send. |
| O6 | Preview returns before preparation. A later publish walks afresh. Any change to grants enters through O19. |
| H6, O19, I5, T6 internals | Given the waits and grant outcomes, token text, refresh ownership, storage and error wording supply no release bytes or further choice. |
| O9, I5 warning details | Index failures continue and the version behind a warning never changes the archive. |
| O16, O20, O24–O26 | These readers and the path-based packer neither send nor give either publication its inventory or archive. |
| O21–O23 private work | Once visible tree changes and their order are kept, unpublished proposals and diagnostics give the walk nothing to read. |
| O27–O30 | Installation, seeding, lock construction and serving built-ins supply neither publication with its checked files. |
| T4 independent calls | Each walk and archive is private. Neither publication writes the other's folder. Shared edits and grant changes remain under T1 and T6. |
| H7, I6 results | A receipt, error or returned checksum cannot undo a send. Neither path retries or captures again. |
| H8, O31–O36, I6 storage, T4 duplicates, R5 persistence | Acceptance, duplicate refusal, storage, reload, seeding, withdrawal, suppression and reads cannot change submitted bytes. Answers affecting a pending call stay under O8, O9 and O19. |

**Open.** R1 gives no cross-platform account of which bytes or failures a write during one read can produce. R4 gives no guarantee of how far a cancelled transfer gets. The exact orderings possible on each host remain open, limiting the check of first and comparison bytes and of bytes transmitted. Neither atomic reads nor complete delivery can be assumed.

### Paths sharing a step

- An explicit name and the sole discovered name meet at O1's request lookup. A local request can divert even the discovered name. Once O5 starts, O7 uses the same path despite a request edit. Default, project and overridden registries share the client calls only with the selected origin and its grant outcomes kept.
- O5 and O10 share O3 and O4, never their results. O8 can separate two different trees. O13 checks the unpacked bytes without the walk's directory list or publication options. An earlier valid manifest cannot stand for either later check.
- O21 and O23 can expose an empty or absent destination before the new tree, with different Windows and POSIX steps. O22 checks before swapping pieces. It can move a skill aside after O3 reads it, leaving O10 to see a gap, a replacement or a restoration. Earlier swaps can stand. None of these checks locks out publication.
- O7 and O15 meet at O10, the latter through O14 without supplied fields, selection, O5, O8 or O9. O14 with fields branches at O11 before the same O12 and O13. A caller of O14 can retain the returned array. O15 passes it straight to its publisher.
- O8, O9 and O18 each ask O19 anew. A refresh can be shared, but an org answer reserves no grant for the PUT. Another call can affect that grant without sharing the archive.
- O17's combined registry forwards the same tuple and array to the remote. The built-in alone and the unavailable registry refuse. A supplied publisher need not use O18. Direct HTTP calls share O18 without establishing a folder capture. Array and stream share a request, but the stream takes successive views after the grant wait.

### Earlier faults

The [defect study](../../../docs/guard-candidates/defects.md) records two catches at introduction and just before repair, packing from a fresh reading (`repacked-by-path`, also caught when restored) and reading the manifest again for the inventory (“a manifest rewritten once read goes up”). The latter differs from `manifest-read-before-the-answer`, which substitutes the command's earlier reading.
The other kept faults skip the final field check (`fields-not-checked-again`), accept a difference (`kept-first-reading`) or compare before the walk ends (`compared-as-read`).

In another defect a skill changed between digesting and checking, then changed back before packing. The guard cannot stage that history. The [library test](../../../src/lib/environment/environment-contract.integration.test.ts) changes, removes and restores a skill in separate calls. On restoration neither reading sees the edit. It counts sends by name and version without unpacking the sent body itself. The supplied-field tests there check unrelated text, line endings, additions and aliases that could rename the package.
The study treats another package's identity (environments-74 and environments-75), missing authority (environments-47) and a wrong destination (environments-38) separately. The printed version belongs to cli-9. The [command tests](../../../src/package-publish.integration.test.ts) compare output and the PUT path after a version change during authorization and exercise inferred and requested paths. They give this guard no observation of the uploaded manifest.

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
