<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the registry calls binding observes

The [tests](requests.test.mjs) use a [probe](probe.mjs) alone. Each test starts a new [Environment](../../../src/commands/environment.ts) with its own project and Spex home, keeps the same clients across calls and ends the sequence in teardown. The command builds the copied sources. All project imports resolve relative to this binding in that copy.

| Step | Actor and observation |
| --- | --- |
| Setup | The fixture writes format 2 requests naming the project registry and signs in to registries through [fileCredentialStore](../../../src/lib/git-host.ts). A Space sign-in is what an earlier version left: the fixture writes its pair under the bare origin in the credentials file and its entry in `home.yaml`, since no code of this version writes either. Each synthetic access and refresh secret is associated with its issuer and purpose at issue time. |
| `call` | The package manager sends one request. The probe replaces `fetch` and takes the destination from the request URL. It reads the current grant slots directly from the scratch home's YAML and distinguishes the discovery path. Before answering, it records which issued secrets occur in the URL, header values or body. It flags unrecognized authorization and refresh credentials, cookies and proxy authorization separately. No secret is written to a record. |
| Answer | The fixture supplies a search result that prompts another read and a listed publishing namespace. It returns a new pair for a refresh secret of the requested scope at its issuing origin. Its package index and version metadata use format 3, search returns package descriptions and uploads receive a matching `201` receipt. One test returns a structured revocation with a nonempty message on the first read. The real client updates the store. Each subsequent send is observed afresh, including the read after a refusal. |

## environments-69

[The rule](../../../specs/packages/environments.md#environments-68) applies at dispatch. The probe sees an intermediate call even when the client catches an error or a later call succeeds. Issuers are looked up independently of the intended destination and the slot the client chose. A request can expose several issuers or both purposes. Neither a missing header nor a successful response establishes that a request was anonymous.

- [Environment](../../../src/commands/environment.ts) selects and caches clients by [canonical origin](../../../src/lib/instance.ts). [home.ts](../../../src/commands/home.ts) connects them to the credential store and [GitHostClient](../../../src/lib/git-host.ts). Its refresh body and account request pass through the same observation as package requests.
- [RegistryClient](../../../src/lib/environment/registry.ts) sends package indexes, versions, files, archives, search, org checks and uploads through its request method. Descriptor reads use its separate discovery method. The grant matrix exercises both methods at both ports with every combination of the four slots.
- The lock test serializes and parses a format 2 [lock entry](../../../src/lib/environment/lock.ts) with the canonical origin of the other port, public `main` and a complete format 3 file inventory, and calls `installRegistries` with it. This is an earlier lock naming a different source from the project's current registry; a noncanonical source string is no longer valid lock input. [installRegistryOrder](../../../src/lib/environment/registries.ts) supplies the recorded origin. The [built-in source](../../../src/lib/environment/builtins.ts) delegates the fixture package to the remote. The longer search and publication sequence adds a different hostname, `https://mirror.invalid`, and a refresh. That origin is outside the two declared ones; the proofs that the translations agree for any values let its records be judged.
- The faults exercise a fallback to the pair stored for a Space, reuse of a cached account across ports and a fallback to the home's origin on a locked read. Only the copies change.

The model takes from the registry and the account service that each answers after the send and that its answer reaches the next call only through the home: a refreshed pair, or a refused grant removed. The fixture plays both parties, and every call carries the grant slots as the home holds them at that send.

### The code the rule depends on

The declaration's `code` names six files; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`environment.ts`](../../../src/commands/environment.ts) | `registry()` makes one `RegistryClient` for each canonical origin with the token getter `tokenAt()`, which reads that origin's registry slot and asks `clientAt()`, one account client per origin, for its access secret. `registryClientAt()` and `installRegistries()` hand out those clients, and `loginAt()` builds its own account client for the account read. The kept faults `cache-by-host` and `default-fallback` patch it. |
| [`home.ts`](../../../src/commands/home.ts) | `credentialsOf()` opens the registry slot of an origin, and `clientOf()` makes the client that keeps its access secret. |
| [`git-host.ts`](../../../src/lib/git-host.ts) | `fileCredentialStore()` names the slot it reads and writes, `registry:<origin>`, and so never the bare origin an earlier version stored a Space's pair under. The kept fault `space-fallback` patches it. `GitHostClient` gives the access secret of its own slot, sends the refresh secret to its own origin, and removes the pair a registry refused. |
| [`instance.ts`](../../../src/lib/instance.ts) | `canonicalOrigin()` gives the origin that names a slot, a client and a registry. |
| [`registries.ts`](../../../src/lib/environment/registries.ts) | `installRegistryOrder()` picks, for a locked source, the registry its lock records, so a locked read goes to that origin with that origin's client. |
| [`registry.ts`](../../../src/lib/environment/registry.ts) | `RegistryClient.request()` presents the token it is given as `authorization: Bearer` and follows no redirect, so a credential never goes on to another origin; its discovery reads send no credential. |

### Not driven, and so not observed

- a full resolution or install, which reach the same registry clients through resolving and installing code the tests do not run;
- interactive sign-in and sign-out, and third-party callers that supply their own token getters, such as another host of the library;
- calls that overlap: the tests make them in sequence;
- a transport that bypasses `fetch`, the network after dispatch, a redirect followed outside the manual handling, and a secret transformed beyond recognition outside the credential fields the probe reads.

## Sinks

`sinks` names `Bearer ${`, the text by which [`registry.ts`](../../../src/lib/environment/registry.ts) and [`git-host.ts`](../../../src/lib/git-host.ts) put a credential in a request's `authorization` header, and `grant_type: "refresh_token"`, the text by which [`git-host.ts`](../../../src/lib/git-host.ts) puts a refresh secret in the body of a token request, which `effect` counts as a credential sent.
No file of `src` outside the code above holds either, so nothing is held apart.
