<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the registry calls binding observes

The [tests](requests.test.mjs) use a [probe](probe.mjs) alone. Each test starts a new [Environment](../../../src/commands/environment.ts) with its own project and Spex home, keeps the same clients across calls and ends the sequence in teardown. The command builds the copied sources. All project imports resolve relative to this binding in that copy.

| Step | Actor and observation |
| --- | --- |
| Setup | The fixture supplies the project registry and uses [home-file.ts](../../../src/lib/home-file.ts) and [fileCredentialStore](../../../src/lib/git-host.ts) to set up registry and Space accounts. Each synthetic access and refresh secret is associated with its issuer and purpose at issue time. Space grants occupy the legacy origin slots. |
| `call` | The package manager sends one request. The probe replaces `fetch` and takes the destination from the request URL. It reads the current grant slots directly from the scratch home's YAML and distinguishes the two discovery paths. Before answering, it records which issued secrets occur in the URL, header values or body. It flags unrecognized authorization and refresh credentials, cookies and proxy authorization separately. No secret is written to a record. |
| Answer | The fixture supplies a search result that prompts another read and a listed publishing namespace. It returns a new pair for a refresh secret of the requested scope at its issuing origin. One test returns a revocation on the first read. The real client updates the store. Each subsequent send is observed afresh, including the read after a refusal. |

## environments-69

[The rule](../../../specs/packages/environments.md#environments-68) applies at dispatch. The probe sees an intermediate call even when the client catches an error or a later call succeeds. Issuers are looked up independently of the intended destination and the slot the client chose. A request can expose several issuers or both purposes. Neither a missing header nor a successful response establishes that a request was anonymous.

- [Environment](../../../src/commands/environment.ts) selects and caches clients by [canonical origin](../../../src/lib/instance.ts). [home.ts](../../../src/commands/home.ts) connects them to the purpose-specific store and [GitHostClient](../../../src/lib/git-host.ts). Its refresh body and account request pass through the same observation as package requests.
- [RegistryClient](../../../src/lib/environment/registry.ts) sends package indexes, versions, files, archives, search, org checks and uploads through its request method. Descriptor and directory reads use its separate discovery method. The grant matrix exercises both methods at both ports with every combination of the four slots.
- The lock test serializes and parses a [lock entry](../../../src/lib/environment/lock.ts) and calls `installRegistries` with it. [installRegistryOrder](../../../src/lib/environment/registries.ts) supplies the recorded origin. The [built-in source](../../../src/lib/environment/builtins.ts) delegates the fixture package to the remote. The longer search and publication sequence adds a different hostname and a refresh.
- The faults exercise a Space fallback, reuse of a cached account across ports and a fallback to the default origin on a locked read. Only the copies change.

The tests drive the package manager after registry selection. They do not run a full resolution or install, interactive sign-in, sign-out, or third-party callers supplying their own token callbacks. Calls run in sequence. The probe observes requests handed to Fetch, including failed requests, and relies on manual redirect handling. It cannot see a transport that bypasses Fetch, network behavior after dispatch, or secrets transformed beyond recognition outside the credential fields it reads.
