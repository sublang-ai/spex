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

### What the [account](account.md) adds

This revision changes nothing the guard checks. For each named publication in the three fixed folders, both translations compare every uploaded manifest with the name given to the command, even where the registry refuses the upload.

#### Outstanding

The guard leaves these parts of environments-74 unchecked. None of the eight cases covers these histories.

- **Which folder the name selects.** A path request and the default folder can disagree either way. Two names can share a location, or the target can change. The guard cannot check the upload against the original name through those lookups, including a request replaced or restored after selection.
- **When the folder changes.** Outside the one rename at the org lookup, the guard misses a repair before the first read, changes between reads, a file lost, replaced or restored during capture, and edits after comparison. It cannot tell whether a refusal, the checked release or a later package follows, including during export or migration.
- **Which name each call was given.** Overlapping publications can retain different selections and captures across one edit. The guard cannot attribute each upload to its own request.
- **An explicit org.** No case follows an equal or changed org and supplied license through preparation to upload. Sending the old org or changing the requested short name, including through a YAML alias, goes unchecked.
- **Refusals.** The guard cannot check for a wrong release sent despite a failed selection, release check, sign-in, rights lookup or later grant request.
- **Independent names and bytes, if covered.** The guard misses a mismatched archive at handoff, a change to supplied fields during preparation and a caller changing the bytes before transport or between stream reads. It cannot compare what went out with the name supplied.

**Questions for the person (as read, no run has shown it)**

- Does the sole name inferred by `spex publish` count as given? If so, the guard misses the comparison with that name when discovery and the subsequent path lookup see different folders.
- Where a host prepares a release and uploads separately, which call fixes the requested short name, and from when must the package manager retain it?
- Does environments-74 cover the exported `RegistryClient.publish`? If so, would giving it `acme/kit` and an archive naming `zeta/kit` cause the very upload the rule forbids? The client builds the PUT from the arguments and checks the receipt afterwards. The stand-in checks the manifest after reading the body.

#### Gaps in the evidence

- The driver reads array bodies on the global `fetch` package PUT path. Above 64 KiB the client streams. The driver fails on a stream or undeclared identity, and an injected transport can bypass it. It shows neither the bytes consumed in order nor whether a stream finished before refusal.
- The driver rewrites before forwarding the org request. It does not wait for the server to receive it. Without that request it rewrites after the command ends. The model allows a short-name change during the wait and a repair at refusal, but neither has its own approved case.
- Either comparison stops a stable mismatch. Both stable faults change both comparisons. The late rename tests the second separately. The effect does not report whether the first stopped the org request.
- The driver uses the project registry alone. Ordinary tests cover other origins, requested paths, later renames and large uploads, but supply no records to this guard.

#### Where the entries belong

“In the model” gives what the guard keeps today. “In the model, outstanding” gives the distinctions still to add, subject to the questions above. The account gives the source locations for each entry.

| Entries | Place | What matters to the rule |
| --- | --- | --- |
| H1, I1, O1, O2 | In the model | `publish(name, rename)` takes the full key. The project, origin and choice of that key's own folder are fixed. Resolving another path or refusing selection is outstanding. |
| H2, T4 | In the model, outstanding | Keep the request mapping read at the start and the path retained by each call through replacement and restoration. The resolution lock supplies no publication name. |
| O3 | In the model, outstanding if covered | Zero or several candidates stop discovery. One fixes the key by folder name and regular manifest presence before O2, even if the folder changes. |
| H3, I2, O5 | In the model | `write` leaves each folder matching or differing from its own key. Shared locations, missing or invalid contents and the actual key at each read are outstanding. |
| O6, O16, T2 | In the model | A first mismatch stops publication. Otherwise the fresh capture after the org lookup must match too. The rewrite persists on either outcome. Separate reads during capture are outstanding. |
| H4, I3, O9, O11, O12, R3 | In the model, outstanding | Keep the first bytes of the capture apart from each digest reread, the archive root, unpacked identity and comparison results. Only the resulting name comparison is represented today. |
| O10, O13, R2 | In the model, outstanding | Keep the source identity, supplied values when read, refusal of an unsafe edit and identity after editing and unpacking. Publication uses core YAML settings. Editing and unpacking use different settings from publication. |
| O14 | In the model, outstanding if covered | Packing from a list reopens each path. The resulting archive can differ from the earlier inspection and be paired with an independent key. |
| H5, I4, O17, O18, T5, R6 | In the model, outstanding | The fixture assumes rights. Keep each grant outcome and the org answer or timeout that decides whether the call continues. Refresh protection does not span the calls. |
| H6, I5, O21, O24, O25 | In the model | `uploaded` holds every distinct manifest name sent. Independent route arguments, a stop before transport and the bytes actually taken from a shared array are outstanding. |
| T6, R4 | In the model, outstanding | Keep the caller's access to supplied fields and prepared bytes, the publisher and transport chosen, the grant wait and each stream pull. A later checksum cannot freeze earlier bytes. |
| R5 | In the model | The stand-in grants both orgs. A reply cannot retract a send. Different rights answers are outstanding. |
| T1, T7, R1 | In the model, outstanding | Keep separate calls, lookups, reads and sends. Neither a common filesystem snapshot nor a lock across publications keeps a second call or writer out. |
| O26–O28, T3 | In the model, outstanding | Keep whole placements, empty or missing locations, successive swaps and partial changes visible to discovery or capture. |
| O29–O35, R7 | In the model, outstanding | Keep each visible request replacement, deletion and possible restoration. The writer's version check and lock leave O1 free to read between them. |
| O36 | In the model, outstanding | Conversion can make legacy requests readable as an empty mapping and restoration can undo that. It adds no key. |
| O4, O7 | Left out | The reads choose guidance only. Invalid arguments and identity mismatches already end in refusal. |
| O8 | Left out | Preview returns before packaging or sending. Later grant outcomes account for sign-in changes. |
| O15, O42–O44 | Left out | Standalone inspection takes no publication lock and fixes no later selection. A caller supplies any later key or archive separately. |
| O19 | Left out | Advice chooses warnings from a retained manifest. It leaves the archive alone. The wait and any change to a later grant still matter. |
| O20 | Left out as a separate trigger | `publishRelease` takes a folder alone and derives the key from the unpacked manifest. Its downstream call is accounted for below. |
| O22, O23 | Left out | The built-in source alone and the unavailable registry reject locally without forwarding. |
| H7, O37–O41 | Left out | Insertion, reload, seeding, withdrawal, suppression and competing claims on a version cannot change an identity already sent. O18 accounts for the rights answer. |
| H4, T6, R4 | Open for external callers | The repository does not show how a host retains the intended short name or an arbitrary publisher or transport handles shared bytes. Agreement from that request to the actual send is unchecked. |
| R2, R5 | Open for external readers | The stand-in cannot show whether a production registry reads every accepted YAML identity the same way. Agreement under another reading is unchecked. |

#### Paths that share a step

- O3 joins O2 only after discovery. A path request can then select a different folder. Requested and conventional folders share O5 only once the path is chosen. The same applies to a registry override once its own grant and rights outcomes are kept (`src/commands/publish.ts:67–77,149–167,191–203`).
- O6 and O9 share O5's reader, never its result. The command calls `readReleaseFolderData` and then `capturePublication` directly (`src/commands/publish.ts:182–199,227–236`). Both layout errors naming another package and successful reads with the wrong name lead to O7. The two wrong names can share one mismatch in today's model because only that folder's own key can select it and neither field is overridden.
- O13 shares O9 with O16. Of these two, only O13 takes supplied fields and exposes the result to a caller. O10 alone edits bytes without the license check O9 makes before the edit. O14 shares O11's packer but reads paths afresh. O9 checks the unpacked result through O12. Its reread refuses a read failure or digest difference, so a change undone before comparison can pass. Once copied, later folder edits during advice or upload affect a future read alone (`src/lib/environment/archive.ts:33–40,170–210`).
- O26 and O28 can share whole-folder placement where staging is unseen. Keep the Windows removal of an empty export target, the Windows migration recheck and the POSIX migration's empty claim. O27 moves pieces aside before replacing them. O9 can see a missing manifest in the gap (`src/commands/export.ts:502–545,737–764`, `src/lib/environment/migrate.ts:90–131`).
- O29, O31 and O32 go through O30. O33 and O34 go through O35, where resolution can stop the edit before the write. They share the visible request write with O36, but the later lock write and possible restoration are separate. O1 can retain a temporary mapping even after restoration, or a replacement can remain after a sync error (`src/commands/settle.ts:414–433,496–507`, `src/lib/files.ts:421–435`).
- O18, O19 and O25 share O24, each with its own opportunity for O17 to return a different grant. O16 goes through O21, which forwards even a built-in name. O20 hands its derived key and archive to the supplied publisher. Where either reaches O25 it shares the direct client's send, but a direct caller can change O13's bytes while the grant or a stream pull is pending. Duplicate sends of one identity add nothing to environments-74. One PUT is required separately by environments-83.
- DR-165 includes library exports in the public surface. Environments-83 describes uploading an already validated snapshot. The question about independent arguments concerns the public export in `src/lib/environment/index.ts:28`. Compare `src/lib/environment/registry.ts:252–264,305–319,392–409` with `src/testing/standin-registry.ts:224–245,440–444`. The test in `src/lib/environment/registry.integration.test.ts:278–280` expects a server-side 422 for a mismatched org or name. The declaration names the two forwarding calls as sinks. It leaves the HTTP send and consumption of the body outside those sinks.

#### Earlier failures

The [defect ledger](../../../docs/guard-candidates/defects.md) records historical replays with their own fixtures and controls. They give no current result.

- The rename during the registry wait (`3d1b7eed`, fixed in `13cc1c78`) survives in the late-rename pair. `checked-before-the-wait` drops the second check and sends under the changed name. The ledger records detection at introduction and just before repair with format 1 requests and changes for the old layouts.
- As the [candidate study](../../../docs/guard-candidates/evaluation.md) points out, a validated release sent to the right destination can still name another package. `org-ignored` and `unchecked-name` test the stable mismatches against the original request.
- The ledger credits environments-102 with catching a fresh read at packing (`repacked-by-path`) and a manifest parsed before a different one was listed and uploaded. Its file edits do not check a change of identity here. A skill changed and restored between reads alone says nothing about the name sent.
- The supplied org that also changed an aliased name belongs to environments-101. The [preparation test](../../../src/lib/environment/environment-contract.integration.test.ts) checks refusal. No case here follows that edit to a named send.
- A wrong printed version, missing rights, unreadable requests or a redirect alone does not show an upload naming another package.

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
