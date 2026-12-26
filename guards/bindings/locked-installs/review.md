<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the locked-installs binding observes

The [binding declaration](binding.yaml) names four events. The [driver](binding.mjs) runs each sequence with a fresh home and project under the OS temp folder and, for each origin, the library's [stand-in registry](../../../src/testing/standin-registry.ts) on `127.0.0.1`. It has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `signin_registry(at)` | The person, with `spex login --registry`. The driver stores the pair a sign-in is issued through [`credentialsOf()`](../../../src/commands/home.ts), the store [`spex login`](../../../src/commands/login.ts) keeps it in once the registry confirms the device. The device authorization itself is not driven. | It prepares the slot `registry:<origin>` of the home's credentials file, its access secret current until 2999, so that no command refreshes it. The stand-in at that origin takes that access secret, from the start of the sequence, as the one reader of the private org `team`. It reports no effect. |
| `signin_space(at)` | An earlier version of Spex, sharing this home; this version signs in to no Space. The driver writes the pair under the bare origin in the credentials file and lists the Space as signed in with its account in `home.yaml`, as that version left them. | It prepares the slot named by the origin alone and the Space's entry in `home.yaml`. It reports no effect. |
| `install(locked, project, trusted)` | The reader leaves `spex.yaml` and `spex.lock` in the project, as a clone or a pull does. With `trusted` missing, the reader runs [`spex install`](../../../src/commands/install.ts) there: the driver calls the command line's own `install` command, built in the copy, from the project folder, as a shell there does. With `trusted` an origin, a host of the library that trusts it in the lock's registry's place installs the project: the driver plays that host (see below). | Before the install, it writes `spex.yaml` naming the stand-in of `project` as both `registry` and `space` and requesting `team/kit` 1.0.0, and `spex.lock` with the lock entry the library's own resolution writes for the release, its registry set to the stand-in of `locked` and its `requests` the digest of that `spex.yaml`, so the lock is current. Each stand-in records every request it receives, whatever its path and credential. `asked` is the origins whose stand-in received a request while the install ran; `installed` is whether [`installedPackages()`](../../../src/lib/environment/install.ts) finds `team/kit` installed as that lock records it once the install has ended, refused or not. A refusal is the command's `Refusal` or, from the host, the library's `InstallError` or `RegistryError`; any other error fails the binding. |
| `default_install(locked, project)` | A host of the library that hands its install no registries installs the project: the driver plays that host (see below). | It writes `spex.yaml` and `spex.lock` and reads `asked` and `installed` as at `install`. |

The requests and lock use format 2. The release both stand-ins hold is made once for the driver's process: a format 3 release folder listing `skills/greet` in `main`, packed by `preparePublication()`, and the lock entry the library's `resolve()` writes for it at a stand-in of its own, closed before any sequence starts. Both stand-ins of a sequence serve the same archive bytes, so the lock's checksum and file digests hold at either.

## The host that trusts an origin

No host shipped from this repository trusts an origin in another's place: the command line hands the install the registries of [`Environment.installRegistries()`](../../../src/commands/environment.ts), which trusts none, and another host of the library, such as the IDE, composes its own.
To try the rule's clause about a trusted origin, the driver's `hostInstall()` stands in for such a host, built only from what the library and the command line already provide.
It reads the project through the command line's `Environment`, so the home's store and registry-purpose credentials are those `spex install` uses, and calls the library's `install()` as [`settle()`](../../../src/commands/settle.ts) does, with one difference: its `registries` are what [`installRegistryOrder()`](../../../src/lib/environment/registries.ts) gives for the lock's registry with `trusted` passed as a trusted origin, each mapped to that origin's registry through `Environment.registryAt()`.
Its default `registry` is the project's own, as `settle()` hands it.
What the host composes is outside the code the rule depends on: the order of the registries, the install that asks them and the client that sends each request are the product's own.
The forbidden case "the project's registry is asked beside the trusted one" is reproduced through this host by the kept fault `project-fallback`, which plants a fallback in the library's `install()`, not in the host.

## The host that hands no registries

The library's `install()` takes `registries` as optional, and a host may leave them out, handing only its default `registry`.
Which registries such an install asks is then the library's own choice, from that default and the lock, so the rule depends on it as much as on the order a host hands.
The driver's `defaultInstall()` stands in for such a host: it reads the project and builds every option as `hostInstall()` and `settle()` do, the project's registry with its registry-purpose credential as the default and the device's seed, and hands no `registries`.
Before `0e24062e` that install asked its default about every registry package, whatever registry the lock records; `spex install` and the trusting host always hand `registries`, so no other event reaches that path.
The kept fault `host-default` restores that behavior and reproduces the forbidden case "a host's default serves in the lock's place".

## environments-71

The rule is about which services an install asks, so the driver reads it where each request arrives: at the server of its origin, which records every request it receives, to the registry's routes, the Space's or none, with or without a credential, never from what the command line or the host says it chose.
Requests are told apart by origin alone, as the declaration's sets are: a request for the locked registry's descriptor or for the account signed in there, which a refusal's message reads, is a request to that registry; the stand-in answers both purposes on one set of routes and records only whether a request presented a credential, not which.
[environments-69](../../../specs/packages/environments.md#environments-69) guards which credential a registry call carries.

The driver replaces the global `fetch`, through which the registry client and the shared account client send every request, before any client is made: a request to an origin other than the stand-ins of the running sequence is refused as a network failure and fails the event, so no run reaches a real service and none goes unseen.
A request sent to another origin by other means than `fetch` would be neither refused nor seen; the code the rule depends on sends none.

The model takes from each stand-in that it holds the same release and serves it only to its own origin's registry-purpose access secret, answering `404` with no credential and `403` with another; from each sign-in that it stores its pair and, at a Space, lists the Space as signed in; from the trusting host its trusted origin; from the host that hands no registries its default, the project's registry; and from the home's store that it keeps every verified file for later installs, so an install whose files are all stored asks no one.

Not driven, and so not observed:

- a host whose default registry is not the project's: `default_install` hands the project's registry as the default, as `settle()` does, so a default at a third origin is not tried;
- a host trusting several origins: the declaration gives the host one;
- resolution: the lock is current at every install, so neither `spex install` nor the host resolves; a missing or stale lock, `spex add` and `spex update` resolve at the environment's registry, which is not this rule;
- a lock recording several packages from several registries: the lock records one package;
- a lock recording a registry by no address, which no install asks;
- the built-in package `sublang/playbooks`, served first from the device's seed, and Git and path sources;
- the refresh of an expired access secret, and a registry's refusal of a token.

### What the [account](account.md) adds to this review

This revision changes nothing the guard checks. All fourteen cases and four kept faults stand. The rule follows each package. The guard sees which origins received anything during one install of `team/kit`.

### Outstanding

- **Each package's own registry.** If two packages exchange destinations, `asked` can still be the same pair of origins. It cannot show one borrowing the other's trust, or which package ran after an earlier success, failure or omission.
- **No other service.** A descriptor or account read can put an origin in `asked` without a package lookup. A package request to a Space at an allowed origin leaves no separate trace, nor does a diagnostic index lookup at an origin already counted.
- **Explicit trust, even after refusal.** An independent default, an empty mapping, one skipping the recorded origin, repeats and several replacements can each change who is tried next. The guard cannot check the authority for each such attempt.
- **The registry the lock records.** A fresh solve can retain the previous origin. The guard skips the install after that choice, so cannot catch use of the resolving registry in its place.
- **Every remote read.** Reusing a tree, cached version, shared archive or individual files can suppress different calls. Partial downloads, a bad archive digest, removal and retry can leave only raw reads or a later candidate to check.
- **Built-in packages.** A seed miss, partial result or change between calls can send work to a remote service. Neither that destination nor the next package after an omission is checked.
- **Refusals and access.** Public access, missing rights, grant failure, expiry, revocation, suppression, malformed answers, outages and checksum differences can stop a call or lead to another. The guard misses which service gets the remaining reads, including diagnosis and old-version advice.
- **Where a request goes.** No case follows a redirect or distinguishes an advertised origin from a supplied client's or seed's actual destination.
- **Which inputs govern each request.** One install is one step. Another writer can change the lock, requests, tree, cache, store, seed, home or grant between reads. A host can change its arguments too. The guard cannot check later destinations against the authority then in force.

### Gaps in the evidence

- The driver varies the port on HTTP loopback. It shows neither a scheme-only difference nor distinct or equivalent host spellings and default ports. Two origins cannot separate a refusing lock, a replacement and an unrelated project, or isolate a third signed-in registry when project and lock differ.
- The driver plays both hosts, writes grants directly and scripts one private release. This shows neither an outside host's choices nor real authorization and availability. The Space cases cover a lone Space sign-in. Neither translation remembers it for mixed sign-ins, retries or a changed lock.
- The stored-files case changes the recorded origin. It does not isolate adoption of former copies or tree reuse with missing store bytes. `installed` checks the package record and file presence, not file contents.
- The driver counts receipts, discarding method, path and query. A send failing before arrival adds nothing. An undeclared `fetch` fails the binding, and the wrapper cannot see another transport. No probe supplies the missing observations.
- The cases do not separately require a diagnostic, a raw repair, a retry after partial failure or a redirect. The tests of several clients, caches, outages, grants and raw repair are outside this guard.

### Questions for the person (as read, no run has shown it)

- The library takes the clients the mapping returns. Does supplying one declare explicit trust for that source, or must there be a separate grant of trust?
- If a supplied client advertises one origin and sends elsewhere, which destination counts? How far does the rule reach into a supplied seed, an injected transport, routing or an attempt that never arrives?
- If a writer replaces the lock while an install runs, does the input snapshot or the newly published lock govern the next request?
- Where a registry and a Space share an origin, what identifies the service asked about a package?

### Where the entries belong

“In the model” says what the rule needs. The middle column shows what the guard keeps or assumes today. The last column lists work still outstanding. No entry is left open. The references in the [account](account.md#where-read) give the code for each row.

| In the model | Kept today | Still needed |
| --- | --- | --- |
| H1, H2, I1, I2 | One home and project, a current lock, `project` and `locked` for one fixed release | Root and input versions, each full package name, source, version, checksum, inventory and live inputs |
| H3, O10, O11, I3, R1 | `install` with no trust or one trusted origin, `default_install` comparing the project with the lock | Source-specific authority, actual clients in order, independent default, seed, address validity and actual destinations |
| H4, O44, I4 | `signin_registry` adds to `regs` by origin. `signin_space` leaves it alone | Home membership and read failures at startup, purpose and grant at each read |
| H5, I5 | One release with a fixed answer for each login state | Index and version answers by registry and release, including which cached answer applies |
| H6, O8, O9, O18, I6 | `stored` means all the files are available | Shared archives, individual digests present, adopted or missing, and when Git or another package supplies them |
| H7, O12, O13, I7 | Only an ordinary package, with no seed choice | Exact seed version and inventory, direct attempt and local choice afresh on each combined call |
| H8, O7, I8 | `installed` for one package | Whole or reduced tree reuse, manifest and requirements checks, separate from store contents and individual membership |
| O1–O4 | `install` without `trusted` runs the CLI on a current lock | Which earlier reads, edits, conversion, grant changes and failures lead to the install |
| O5 | The resulting lock is given | Resolution, retained origin, when each input is published and what survives a failure |
| O6 | One library install within either install event | Validation, staleness, sorted visits and which later packages run |
| O14–O17 | First success or refusal and possible trusted fallback | Remaining files before each candidate, version, archive and raw calls, partial writes and which errors stop the loop |
| O19 | Success leaves `stored` true | Removal on a digest mismatch, swap or conflict and the tree available on retry |
| O20, O21, R2 | `asked` for the whole call | Attempt, URL, delivery, service and reply per package, first refusal, diagnostic destination and input restoration |
| O23, O30 | No new solve answers in the fixture | Advisory reads and the version cache and grant changes a later install sees |
| O24–O29, R5 | A registry sign-in stays current | Time, grant lookup, refresh, conditional replacement or removal and failures |
| O31–O36 | Inputs are set before each install | Absence, conversion, edits, exclusive creation, versioned or unconditional writes and the source left behind |
| O37, O38 | No separate change to `stored` | Seed publication, partial additions, adoption and collection before the next read |
| O40–O42 | No intervening command | Changes to shared grants or release availability visible to an install |
| T1–T3 | Installs run in sequence | Separate calls, input snapshots, later writes, protected swaps and placement checks |
| T4 | The full store carries over | Changes to shared bytes and cache entries during a call |
| T5, T6 | Sign-ins between installs | Which pair a request used, changes before refusal and the next grant read |
| T7 | One fixed set of arguments per install | Source, mapping, list and client visible on each use |
| R3 | The private release serves only to its registry sign-in | Actual access, replies and failures, including denial to a signed-in caller |
| R4, R6 | Files remain available after success | Results of reads, writes, locks, removals and reuse checks, without assuming local data came from a particular source |

| Left out | What shows it |
| --- | --- |
| O22 | Placement takes the tree lock and checks local packages without a registry client (`src/lib/environment/exports.ts:1295–1305`). Keep the timing under T1–T3, restoration under O21 and whether O23 follows. |
| O39 | Preparation checks current packages, prepares artifacts and links folders without choosing a registry (`src/lib/environment/install.ts:801–822`). A changed tree still matters to O7. |
| O43, the display cache in I4 | The public descriptor carries neither a package name nor a grant. Its name is for display and selects no package client (`src/commands/home.ts:153–176`, `src/lib/environment/registry.ts:280–295`). The driver still counts the request. |

### Paths that share a step

- **CLI and library.** O2 first tries to convert empty inputs, O3 checks the lock and can read an index, O4 can stop at the parents of an indirect package. Like O1 they reach `settle()` when proceeding. Of these CLI paths only O1 with a current lock is driven. Index reads solely for resolution precede the locked install. At O6 keep the resulting lock, any prior grant and cache changes and the CLI's later failure handling. O5 retains an old origin for the same name, version and checksum (`src/lib/environment/resolve.ts:219–223,585–595`).
- **Clients.** The CLI and trusting host share O10. The helper drops duplicate canonical origins and ignores sign-ins. The CLI adds no replacement. The trusting host can add one. The library takes a host's list as given, even an empty one. Only omission takes O11. The helper's `unasked` entry does not show a stable malformed lock reaching it. O6 builds the record first (`src/lib/environment/install.ts:642`, `src/lib/environment/install-record.ts:102–108,116–123`, `src/lib/environment/lock.ts:51–55,99–104`). An invalid default address can still yield no client at O11.
- **Local bytes.** A former copy, Git, the seed and another package can all supply O18. Once the same bytes stand at the same digest, O8 checks availability by digest without consulting the producer (`src/lib/environment/store.ts:72–113`). Keep when each write or removal lands. O7 can skip O8 altogether. A direct seed attempt can leave files before O13 chooses again, and O14 rechecks what remains before each candidate.
- **Replies.** O15–O17 share O14's order. A cached version can leave an archive request, a shared archive can save it, and at most half missing or a wrong archive digest leads to raw reads from that candidate. Keep whether a request went out, what remained, grant changes and the first refusal. A version answer with a different checksum advances, while suppression, a `token_expired` reply and unreadable replies stop the loop (`src/lib/environment/install.ts:351–368,478–515`).
- **Diagnosis.** The CLI can ask again where a host would stop. For a named install error with a versioned `not_found`, the HTTP error carries the answering registry. Only a missing registry field selects the context origin (`src/commands/settle.ts:211–215`, `src/lib/environment/registry.ts:325–356`). The index read in `src/commands/versions.ts:63–72` is absent from the declaration's `code` and bypasses both named sinks. A new origin can show in `asked`. A second call to the same one cannot.
- **Shared accounts.** Sign-in, sign-out, inspection, list, search, preview and publication share O24–O29 where they read or change a grant. Keep the purpose, origin, old and new pair and time relative to the pending call. Output and sign-in presentation select no destination. Listing shares O23's cache updates. Only a solve can supply the CLI install with the index that prompts an old-version read. An existing unusable cache file blocks creation of a new yank record (`src/lib/environment/install.ts:261–267`). Search and publication are separate from installation, but a later read can see changed access or a newly available release.
- **Writers.** O31–O36 share the input changes of O5 and O21 only once the same bytes or absence are visible. Empty conversion selects no package. Keep the order of separate writes, failed comparisons and restoration. O19 and O22 take protection separately, after downloads. Keep the tree each sees and whether a conflict prevents O23. Staging names and cleanup messages can be forgotten only where the next read sees the same state. A failed swap cannot undo a request (`src/lib/environment/install.ts:194–207,717–722`, `src/commands/settle.ts:555–575`).

### Evidence and earlier faults

The stand-in's ordinary private read returns `404 not_found` both without a bearer and with one lacking access. A separate script can return `403` for reauthentication. This corrects the earlier description of another credential (`src/testing/standin-registry.ts:308–311,378–381`).
The scheme test in `src/lib/environment/environment-contract.integration.test.ts:1371–1415` advertises HTTPS but delegates to another HTTP client. It tests cache separation. The same file at lines 1287–1357 and 1470–1496 exercises several clients and failures. `src/package-registry.integration.test.ts:470–490` exercises raw repair.

The [candidate study](../../../docs/guard-candidates/reference.md) and [defect history](../../../docs/guard-candidates/defects.md) both record the omitted mapping at line 38. The three `default_install` cases and `host-default` cover that path. The study reports a replay on `6fdffe7c` against `0e24062e` with older fixtures, and one on `0a58d44d` with adapted paths and no control because the parent rejected the registry field. Neither is a run of this revision.
The project-first order once called for by the specs remains in `current-first` and `signed-in-order`. Making project and lock agree isolates the extra Space in the latter. `project-fallback` adds the default after refusal, including for the trusting host. No case has A refuse, trusted B serve or refuse, and project C remain unasked. Both translations can express three origins, but only two are declared.
The defect history assigns Space credentials to environments-68 (line 41), overtaken swaps and placements to environments-7 (lines 85–86) and redirects to environments-38 (line 98). Credential choice does not identify the service, and the swap check does not settle request-time authority. The client requests manual redirects (`src/lib/environment/registry.ts:319`). There is no redirect case or kept fault here.

## The code the rule depends on

The declaration's `code` names six files; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`commands/install.ts`](../../../src/commands/install.ts) | `spex install` settles the environment and prints what it installed. |
| [`settle.ts`](../../../src/commands/settle.ts) | `settle()` resolves only where the lock is missing or stale, then hands the library's `install()` the registries for each registry source from `Environment.installRegistries()`, and phrases a failure through `refusalOf()`. |
| [`environment.ts`](../../../src/commands/environment.ts) | `installRegistries()` maps the library's order to one registry client for each canonical origin; `registryAt()` gives the client of one origin with its registry-purpose credential, which the trusting host uses too; `registryRefusal()` reads the display name and the account of the registry that answered, at its own origin. The kept faults `signed-in-order` and `current-first` patch it. |
| [`registries.ts`](../../../src/lib/environment/registries.ts) | `installRegistryOrder()` gives the registry the lock records, then the origins trusted in its place. The kept fault `signed-in-order` patches it. |
| [`lib/environment/install.ts`](../../../src/lib/environment/install.ts) | `install()` installs from the store, fetches only the files it lacks, and asks the registries it was handed in their order; handed none, it asks its default registry only for a package the lock records from that registry's origin. The kept faults `project-fallback` and `host-default` patch it. |
| [`registry.ts`](../../../src/lib/environment/registry.ts) | `RegistryClient.request()` sends each request to its own URL and follows no redirect, so a request never goes on to another origin. |

Everything else the install reaches is input the model takes as given: `canonicalOrigin()` in [`instance.ts`](../../../src/lib/instance.ts), `registryName()` in [`home.ts`](../../../src/commands/home.ts), which reads the descriptor of the origin it is given, the composite with the device's seed in [`builtins.ts`](../../../src/lib/environment/builtins.ts), which hands any package but the built-in to its registry, the store, and the placement of the installed skill.
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that makes an install ask another origin is still found.

The kept faults: `signed-in-order` restores by hand the order before 0a58d44d, the project's registry first, then the lock's, then every Space `home.yaml` lists as signed in; `current-first` puts the project's registry ahead of the lock's in the command line's registries; `project-fallback` asks the install's default registry once every registry it was handed refuses; `host-default` reverses `0e24062e`, so an install handed no registries asks its default whatever registry the lock records.

## Sinks

`sinks` names `installRegistries`, by which [`settle()`](../../../src/commands/settle.ts) gives an install the registries of [`environment.ts`](../../../src/commands/environment.ts), and `installRegistryOrder`, by which those registries are ordered from the lock in [`registries.ts`](../../../src/lib/environment/registries.ts).
`apart` holds [registry-purpose.integration.test.ts](../../../src/registry-purpose.integration.test.ts), a test of `installRegistryOrder` that asserts the order it gives for a locked origin; no product code loads it.
