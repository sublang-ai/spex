<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the locked-installs binding observes

The [binding declaration](binding.yaml) names four events. The [driver](binding.mjs) runs each sequence with a fresh home and project under the OS temp folder and, for each origin, the library's [stand-in registry](../../../src/testing/standin-registry.ts) on `127.0.0.1`. It has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `signin_registry(at)` | The person, with `spex login --registry`. The driver stores the pair a sign-in is issued through [`credentialsOf()`](../../../src/commands/home.ts) with the registry purpose, the store [`spex login`](../../../src/commands/login.ts) keeps it in once the registry confirms the device. The device authorization itself is not driven. | It prepares the slot `registry:<origin>` of the home's credentials file, its access secret current until 2999, so that no command refreshes it. The stand-in at that origin takes that access secret, from the start of the sequence, as the one reader of the private org `team`. It reports no effect. |
| `signin_space(at)` | The person, with `spex login --space`. The driver stores the pair through the same store with the Space purpose, then lists the Space as signed in with its account through `withSignIn()`, as `spex login` does. | It prepares the slot named by the origin alone and the Space's entry in `home.yaml`. It reports no effect. |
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
Requests are told apart by origin alone, as the declaration's sets are: a request for the locked registry's descriptor or for the account signed in there, which a refusal's message reads, is a request to that registry, but a request to the Space at the locked origin would count as asking that origin too, and this guard does not tell it apart; the stand-in answers both purposes on one set of routes and records only whether a request presented a credential, not which.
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

The kept faults: `signed-in-order` restores by hand the order before 0a58d44d, the project's registry first, then the lock's, then every signed-in Space; `current-first` puts the project's registry ahead of the lock's in the command line's registries; `project-fallback` asks the install's default registry once every registry it was handed refuses; `host-default` reverses `0e24062e`, so an install handed no registries asks its default whatever registry the lock records.

## Sinks

`sinks` names `installRegistries`, by which [`settle()`](../../../src/commands/settle.ts) gives an install the registries of [`environment.ts`](../../../src/commands/environment.ts), and `installRegistryOrder`, by which those registries are ordered from the lock in [`registries.ts`](../../../src/lib/environment/registries.ts).
`apart` holds [registry-purpose.integration.test.ts](../../../src/registry-purpose.integration.test.ts), a test of `installRegistryOrder` that asserts the order it gives for a locked origin; no product code loads it.
