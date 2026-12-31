<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the registry calls binding observes

The [tests](requests.test.mjs) use a [probe](probe.mjs) alone. Each test starts a new [Environment](../../../src/commands/environment.ts) with its own project and Spex home, keeps the same clients across calls and ends the sequence in teardown. The command builds the copied sources. All project imports resolve relative to this binding in that copy.

| Step | Actor and observation |
| --- | --- |
| Setup | The fixture writes format 2 requests naming the project registry and signs in to registries through [fileCredentialStore](../../../src/lib/git-host.ts). A Space sign-in is what an earlier version left: the fixture writes its pair under the bare origin in the credentials file and its entry in `home.yaml`, since no code of this version writes either. Each synthetic access and refresh secret is associated with its issuer and purpose at issue time. |
| `call` | Before client lookup, the probe holds the intended `to` from the project fixture, explicit client argument or source supplied to the lock. Serial calls keep that input across refresh and result lookups. At each fetch it reads the current grant slots directly from the scratch home's YAML. The request path distinguishes `search` and `discovery` from each other and other sends. |
| Contact | The in-process responder observes `contacted` from the request URL. For the two redirect tests the probe delegates to Node's built-in fetch and observes every request at both HTTP listeners until fetch settles, even on failure. Only the two fixture origins reach the network. The first listener issues a 302 to the other port, setting `redirect`. The second answers 502. Each ephemeral loopback origin has its own fixed label in listener order, `https://packages.invalid` then `https://packages.invalid:8443`. These labels preserve origin equality and port separation without implying TLS. |
| Credentials | At the mock boundary or each listening server, the probe checks URL, header values and body for issued secrets. It unions issuers by purpose across hops and flags unrecognized authorization or refresh credentials, cookies and proxy authorization. No secret is written to a record. |
| Answer | The fixture supplies a search result that prompts another read and a listed publishing namespace. It returns a new pair for a refresh secret of the requested scope at its issuing origin. Its package index and version metadata use format 3, search returns package descriptions and uploads receive a matching `201` receipt. One test returns a structured revocation with a nonempty message on the first read. The real client updates the store. Each subsequent send is observed afresh, including the read after a refusal. |

## environments-69

[The rule](../../../specs/packages/environments.md#environments-68) applies at dispatch. The probe sees an intermediate call even when the client catches an error or a later call succeeds. Issuers are looked up independently of the intended destination and the slot the client chose. A request can expose several issuers or both purposes. Neither a missing header nor a successful response establishes that a request was anonymous.

- [Environment](../../../src/commands/environment.ts) selects and caches clients by [canonical origin](../../../src/lib/instance.ts). [home.ts](../../../src/commands/home.ts) connects them to the credential store and [GitHostClient](../../../src/lib/git-host.ts). Its refresh body and account request pass through the same observation as package requests.
- [RegistryClient](../../../src/lib/environment/registry.ts) sends package indexes, versions, files, archives, search, org checks and uploads through its request method. Descriptor reads use its separate discovery method. The grant matrix exercises both methods at both ports with every combination of the four slots.
- The lock test serializes and parses a format 2 [lock entry](../../../src/lib/environment/lock.ts) with the canonical origin of the other port, public `main` and a complete format 3 file inventory, and calls `installRegistries` with it. This is an earlier lock naming a different source from the project's current registry; a noncanonical source string is no longer valid lock input. [installRegistryOrder](../../../src/lib/environment/registries.ts) supplies the recorded origin. The [built-in source](../../../src/lib/environment/builtins.ts) delegates the fixture package to the remote. The longer search and publication sequence adds a different hostname, `https://mirror.invalid`, and a refresh. That origin is outside the two declared ones; the proofs that the translations agree for any values let its records be judged.
- The original faults exercise a fallback to the pair stored for a Space, reuse of a cached account across ports and a fallback to the home's origin on a locked read. Only the copies change.

The anonymous project search uses the [CLI selection path](../../../src/commands/search.ts) through `registrySettings`, `registryOf` and `registryAt`. Its home names the second port. The `home-search` fault lets the home win, so the first send reaches the wrong port even though neither service has a grant. For anonymous search and descriptor redirects, both a manual refusal and delivery followed by an error reject the client call. The two listeners distinguish these outcomes. The `follow-search` and `follow-discovery` faults enable following for anonymous queries and HTTP discovery respectively.

Both translations apply `When` and `While` to every dispatch under [environments-68](../../../specs/packages/environments.md#environments-68). `Shall` requires exactly the [selected origin](../../../specs/packages/environments.md#environments-38) and allows anonymity or that registry's own grant. `Effect` predicts a single destination because all three fetch paths request manual handling. The [Undici contract](../../../spex-packages/sublang/undici-manual-redirects/spec/undici-manual-redirects.md) covers default dispatch on documented versions. The listeners observe the runtime used by the check. Discovery sends only an accept header. Other calls use a held registry grant if present, with no fallback or unknown credential. `After` keeps no history. The next dispatch reads the resulting home after renewal or revocation.

### The code the rule depends on

The declaration's `code` names the files that select the registry and credentials and send the request. The build also copies the rest of `src`.

| File | Why the rule depends on it |
| --- | --- |
| [`environment.ts`](../../../src/commands/environment.ts) | `registryOf()` selects the search destination from the project settings. `registry()` makes one `RegistryClient` for each canonical origin with the token getter `tokenAt()`, which reads that origin's registry slot and asks `clientAt()`, one account client per origin, for its access secret. `registryClientAt()` and `installRegistries()` hand out those clients, and `loginAt()` builds its own account client for the account read. The kept faults `home-search`, `cache-by-host` and `default-fallback` patch it. |
| [`home.ts`](../../../src/commands/home.ts) | `credentialsOf()` opens the registry slot of an origin, and `clientOf()` makes the client that keeps its access secret. |
| [`git-host.ts`](../../../src/lib/git-host.ts) | `fileCredentialStore()` names the slot it reads and writes, `registry:<origin>`, and so never the bare origin an earlier version stored a Space's pair under. The kept fault `space-fallback` patches it. `GitHostClient` gives the access secret of its own slot, sends the refresh secret to its own origin, and removes the pair a registry refused. |
| [`instance.ts`](../../../src/lib/instance.ts) | `canonicalOrigin()` gives the origin that names a slot, a client and a registry. |
| [`lock.ts`](../../../src/lib/environment/lock.ts) | `parseLock()` uses `parseSource()` to carry the registry recorded in the lock into the source used for an archive request. |
| [`registries.ts`](../../../src/lib/environment/registries.ts) | `installRegistryOrder()` picks, for a locked source, the registry its lock records, so a locked read goes to that origin with that origin's client. |
| [`registry.ts`](../../../src/lib/environment/registry.ts) | `RegistryClient.request()` presents the token it is given as `authorization: Bearer` and follows no redirect, so a credential never goes on to another origin; its discovery reads send no credential. |
| [`requests.ts`](../../../src/lib/environment/requests.ts) | `parseRegistrySettings()` reads the project's registry from `spex.yaml`. `environmentRegistry()` selects that origin for search, using the public registry only when the project names none. |

### Paths the tests do not drive

- a full resolution or install, which reach the same registry clients through resolving and installing code the tests do not run;
- interactive sign-in and sign-out, and third-party callers that supply their own token getters, such as another host of the library;
- overlapping calls, which could change the grant between selection and dispatch.

The two origins and sixteen slot combinations give 32 inputs per request kind and redirect choice. Of 192 legal inputs, the tests cover all 64 ordinary reads and discoveries without redirects, one anonymous search without a redirect and two anonymous redirects. Other search and redirect combinations remain untried. A call cannot be both search and discovery. Reusing clients exercises histories the model folds into the same inputs. Mirror records add no declared steps.

### Paths the observation cannot see

- Network delivery beyond a mock, transports bypassing fetch, and forwarding outside the two listeners.
- A secret transformed beyond recognition outside the credential fields the probe reads. Sets also lose repeated contacts, their order and which hop presented each credential.

### What the [account](account.md) adds to the review

The rule permits anonymity even when the code predicts use of a grant. A missing bearer in that case can disagree with the model without disclosing a credential.

#### Outstanding

- A request can keep a pair or an absence across a replacement, removal or sign-in. The guard cannot tell which overlapping call selected which credential and check it against that call's receiver.
- A slot can be malformed, empty of usable access, or filled with a Space or foreign secret. A supplier, store or token reply can supply the wrong grant. The effect can report a wrong issuer or purpose, but the model assumes both are right at acquisition.
- Calls can join a refresh, adopt a replacement or exchange a secret. A failed save, competing edit or delayed refusal can change what survives. The guard cannot trace the refresh secret to its receiver or the resulting pair to later sends.
- Sign-in can use new access before saving it. Logout can use unsaved access and forced login can revoke the displaced pair from memory. The home alone cannot establish the issuer and purpose of those sends or which grant later calls find.
- Failure, rate limits, expiry, cancellation and timeouts can stop a call or leave work running. The guard misses how that work changes the credential on a late send, retry or subsequent request.
- Resolution, install fallback, diagnostics and publication can change receivers or read a changed grant between steps. Each send can be checked separately, but the guard does not follow those choices through to the credential used at each origin.
- The guard checks the set of receivers for anonymous redirects. Delivery of credentials and package bytes through a redirect on other paths remains untested.

#### Gaps in the evidence

- Only the two anonymous redirect tests use real delivery. Other requests use a mock. The fixture issues every pair. It cannot establish a real issuer's behavior.
- The tests vary port and hostname, but skip scheme alone, equivalent default ports and normalized spellings. They use one home at a time, without competing writers, custom stores or overlapping requests.
- The locked read goes straight to an archive. There is no full solve or install, seed or cache recovery, trusted fallback, command-driven diagnosis, trial solve, withdrawal advice, publication override or recapture.
- Only `token_revoked` is scripted for package refusal. There is no comparison with `invalid_token`, `reauth_required`, expiry or malformed replies. The probe drains the body before recording it. A three-byte upload cannot show early refusal during streaming or the order of overlapping sends.
- The mirror sequence includes refresh with both grants and rights followed by upload. No approved case names either history, overlapping acquisition and refusal, trusted fallback or use of a new or displaced pair. The ordinary integration tests supply no records to this binding.

#### Questions for the person

- **as read, no run has shown it** — A direct client appears to send a supplied Space or foreign bearer, as can a client reading a mismatched store or registry slot. Must the package manager prevent this, or what guarantees may it take from callers, writers and issuers, including on refresh?
- **as read, no run has shown it** — Which independent sign-in, identity and sign-out requests count as package manager calls? Do device codes, authorization codes and verifiers count as credentials?
- **as read, no run has shown it** — What may the client rely on an injected transport to do?

#### Where the entries go

“In the model” below names what `call` keeps today. “Outstanding” names what still belongs in the model. No one has chosen to omit it. The account's “Where read” lists the code for each row. For R1, the separation of purposes is in [DR-216](../../../specs/decisions/216-registry-and-space-accounts-stay-apart.md#keeping-accounts-separate), lines 33–38. The file ends at line 45.

| Entries | Place and paths sharing a call |
| --- | --- |
| H1, O1, I1 | In the model through `to` and the chosen home's slots. Override, project and default converge on the canonical scheme, host and port. Leave out the directory search once the home and destination are fixed. It reads no grant. |
| O2 | In the model as `discovery`. A fresh cache hit makes no call. A miss, stale entry or fresh login discovery uses the separate public request without a getter. Neither the descriptor nor a fallback label changes the destination. |
| H2, O3, I2 | In the model as `registries` and `spaces`, separate even at one origin. Outstanding are the actual pair and its provenance. Absence allows an anonymous read, malformed data can stop it and empty access passes the store read but sets no package bearer. Login names and labels select no slot. |
| H3, O6, O8 | In the model each dispatch gives `to`, `contacted`, `registryFrom`, `spaceFrom` and `other`. Outstanding are the separate client caches, successive presence and pair reads, acquisition failure and the access and refusal handler retained by each call. The CLI binds the getter to the canonical URL. A library caller can choose them separately and skip the CLI's first read. |
| H6, O4, O5, T1, R3 | Outstanding. Home edits share a file lock. Equal pairs only cause a read. Other edits reload and compare, including a fresh check for malformed data before deletion. A writability check reserves nothing. Busy or changed data can prevent a write, and a directory sync error can follow a visible rename. Keep the resulting reads across writers and platforms. |
| O7, T2 | In the model a refresh body counts as a send. Outstanding are the shared pending result, per-key lock, protected reread, adoption of fresh access or exchange of the latest refresh secret, and the reply. Saving a renewal retries busy writes. Removal after refusal tries once. Different keys can refresh together. |
| O9, T3 | Outstanding. Unlocked selection can precede a competing write. Only a validated refusal with the applicable code, token and handler starts package cleanup. If the refusal arrives during refresh, the CLI waits for refresh protection and compares access, refresh and expiry. Even unchanged access can belong to a replacement that survives. The next slot set alone loses that comparison. |
| H4, O10, O11, O13 | Outstanding. Login can try identity first. Device polling and browser callback take different routes to the same new-bearer identity read before comparison with the starting snapshot. The sign-in slot excludes another flow on that client alone. Cancellation or a failed comparison can prevent storage after a send. Display text and callback pages select no pair. |
| O12 | In the model an identity request shares the ordinary send. Outstanding are the hold, near-expiry refresh, one retry after expiry and conditional removal. Unlike revocation, identity goes through account reply validation. |
| O14, O15 | Outstanding. Logout rereads under refresh protection and skips exchange on mismatch. Revocation outside that protection can use renewed access even after a failed save, then deletion compares the expected pair. The displaced login takes this path against isolated memory while the replacement stands in the home. |
| O16–O19 | In the model as separate package sends through O8. Index, version, raw file and archive build paths on the same client. Even the version's download address is checked against a relative path and never selects the next bearer or base. |
| O20 | In the model as `search` and a separate index call for each remote result. Local matches are merged after the remote lookup. Sorting and merging supply no credential. |
| O21, O22 | In the model both use the organization request. Outstanding is the race with the timeout. Listing can return null and the rights check can fail while acquisition continues. A successful check reserves no grant. |
| O23 | In the model as a separate upload through O8. Library folder capture goes straight to the supplied source without the CLI rights check. The receipt cannot undo a send or its refusal handling. |
| H5, I3, O24, O25 | In the model as the resulting sequence of origins, with no call for local answers. Outstanding is how a solve at one origin retains an older one for the same release and how each later source acquires its own grant. The CLI uses the lock. The library accepts ordered sources or a matching default. Seed, cache and archive hits can spare version, archive or raw reads. A custom format mismatch can advance to another source where the HTTP reader throws and stops. |
| I4 | Left out once the calls are fixed. Cache keys and digests select content, organization membership gates further work and duplicate names affect results. None supplies the next request's credential. |
| O26, O27 | In the model through O16, O24 and O25. Registry add first reads an index. Folder add and removal skip it. Request edits pass no bearer into the subsequent solve or install. |
| O28, O33, T4 | Outstanding. List can start index and version reads together. Withdrawal notices can read several old versions concurrently. Each shares O8, with no lock from selection to response. Calls can share a refresh on one client or proceed independently on separate clients. |
| O29, O32 | Outstanding. Missing-version diagnosis reads an index at the recorded or answering origin. Refusal handling can choose the answering origin over command context for discovery and use a fresh account client for identity, without the cached client's pending refresh. |
| O30, O31 | Outstanding. Update, install and edits can repeat O24 through trial pins or skip it with a current lock. Advice on skipped releases can acquire a grant even without a package send. Restoring project inputs after failure leaves grant changes in place for later reads. |
| O34–O36 | Outstanding. Preview and publish select the override or project default and test presence separately. Acquisition errors count as present here. Rights, each advice index and the upload acquire again. Preview stops before upload. Publication recaptures the folder before advice and upload. |
| O37, O38 | Left out. Project and built-in preparation write requests or a lock without a registry call or grant access. Their later destination enters through O1 or O25. |
| O39 | Left out as a test producer. Its numbered tokens and ownership map govern only the stand-in. Its fixed getter takes the direct O8 path. |
| T5 | Outstanding for independent callers and stores without refresh protection. Leave out project write order and label races once the resulting calls and destinations are fixed. Neither protects a credential read. |
| R1, R2 | In the model as attributed secrets, `redirect` and the set of origins reached. Outstanding are mismatched supplies and attribution per hop. Open are the guarantees of the production issuer and an unknown host's suppliers and transports. The fixture cannot establish purpose, issuer or final receiver for those configurations. |
| R4 | Outstanding where expiry, holds, timeout or cancellation change the order or occurrence of sends. Leave out exact durations once those outcomes are fixed. A package request does not itself wait on the account client's hold. |

#### Earlier evidence

The [binding](binding.yaml) runs only [requests.test.mjs](requests.test.mjs). Other tests exercise [HTTP and replacement before cleanup](../../../src/registry-purpose.integration.test.ts), [concurrent refresh](../../../src/credential-refresh.integration.test.ts), [refusals during upload](../../../src/lib/environment/registry.integration.test.ts), [ordered install sources](../../../src/lib/environment/environment-contract.integration.test.ts) and [publication advice and overrides](../../../src/package-publish.integration.test.ts).

The [study](../../../docs/guard-candidates/reference.md#guards-kept-without-a-past-defect) counts `503278ed` as a change of intent. The earlier specs called for sending the Space grant at the same origin. The anonymous read and its forbidden counterpart now distinguish that history. `space-fallback` plants the old choice. The two-account and discovery cases cover the same origin with both grants present.

The [ledger](../../../docs/guard-candidates/defects.md) credits no repaired defect to this guard. Its delayed refusal and lost slot update (`2b1137db`) and missed comparison (`95937d75`) concern what a later call finds. The older-lock probe misses the library default branch (`0e24062e`) and unreadable project settings (`cad2e32c`). The redirect in `0a58d44d` carried publication bytes. The ledger does not say it carried a credential.

The two candidate reports propose checking downstream receivers even after failure. These probes add anonymous delivery and two independent redirect faults. They plant the forwarding decision implicated in `a7ff3e08` → `0a58d44d` on GETs, without replaying the historical upload. The publication and registry-purpose tests above check direct choices but those assertions alone cannot identify a second receiver. The existing mirror sequence checks a refresh body and replacement at another host. The revocation sequence checks a later read, leaving retries and malformed legacy slots outstanding.

The reports differ on which clients the unreadable-settings repair `69b0e6d1` → `cad2e32c` covered. The home preference fault tests a valid project only. No historical credit is claimed. Nested settings, absent defaults, invalid input that should prevent any send, manifest links, overrides, account route changes (`f4f456e0`, #571), old core selection and publication advice require other command histories. A dispatch probe alone cannot establish that rejected settings prevented all contact.

## Sinks

`sinks` names `Bearer ${`, the text by which [`registry.ts`](../../../src/lib/environment/registry.ts) and [`git-host.ts`](../../../src/lib/git-host.ts) put a credential in a request's `authorization` header, and `grant_type: "refresh_token"`, the text by which [`git-host.ts`](../../../src/lib/git-host.ts) puts a refresh secret in the body of a token request, which `effect` counts as a credential sent.
No file of `src` outside the code above holds either, so nothing is held apart.
