<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the credential tests observe

The [tests](writers.test.mjs) call a [probe](probe.mjs) in a fresh scratch home per sequence. The [declaration](binding.yaml) names the source files built in the copy. The tests load that build through relative imports. They use synthetic grants and an in-process service in place of a live account.

| Event | Actor and observation |
| --- | --- |
| `read` | The writer first reads its slot through [fileCredentialStore](../../../src/lib/git-host.ts). The probe reads the returned YAML bytes independently, or records an empty slot on a missing file. It labels each field separately. Any further reads before the service receives the request see that same file. |
| `outside` | While the service holds the request, a second store signs in, changes a field or signs out. The probe suspends attribution to the first writer during each competing change and reads the resulting slot from disk before answering. The store matrix supplies the outside YAML directly and checks it with the real reader. |
| `commit` | The original writer tries to store a distinct issued pair or remove its pair. The probe observes every successful rename onto the credential path in [publish](../../../src/lib/files.ts) and every removal of the file in `save`, and also every `copyFileSync`, `unlinkSync`, `writeFileSync` and `appendFileSync` onto that path. It reads the slot immediately after each operation and keeps both flags through return. It also checks for a lasting byte change. |

## storage-67

[The rule](../../../specs/packages/storage.md#storage-66) compares the original read with the slot at publication. One sequence follows one writer. The intervening states are inputs from other writers, including a removal followed by restoration of the same pair. Only the three field values and absence matter. The matrix tries both operations for every original and final slot and visits every transition between intervening slots.

- [GitHostClient](../../../src/lib/git-host.ts) runs device sign-in, refresh inside `current()` near the pair's expiry, refused refresh, sign-out and its own call refused with `invalid_token`, which signs out through `signOutLocally` under the pair's refresh lock. The fixture supplies the device code, token and account, a refusal or a revocation response. It checks the presented refresh or access secret before allowing a competing change.
- A registry refusal travels through [Environment](../../../src/commands/environment.ts) and [RegistryClient](../../../src/lib/environment/registry.ts). The scratch project uses format 2 requests. The fixture answers the package read only after the intervening writes, using the registry's structured refusal with a nonempty message so the real client reaches grant-refusal handling. A refusal that looks up a replacement with the same access secret would erase it. The selected home, canonical origin and scope supplied through [home.ts](../../../src/commands/home.ts) are fixed inputs to the comparison.
- These paths converge on the store's synchronous comparison and `save`. A removal beside another grant rewrites the file. The last removal unlinks it. The temporary-write fault publishes a stale pair and restores the file before return. The first publication alone sets `wrote`, even though the final bytes match.
- The tests assume successful file operations and serialization by the shared fs-safe lock. The [process test](../../../src/credential-writes.integration.test.ts) separately attempts sign-out during publication. The [Space login rollback test](../../../src/login-rollback.integration.test.ts) covers the [CLI's conditional restoration](../../../src/commands/login.ts) after a failed account update outside these sequences.

The probe observes the synchronous Node file operations named above in this process.

Not driven, and so not observed:

- a second operating-system process: every writer runs in the test's one Node.js process, so the file lock that serializes the comparison and publication across processes is taken but never contended here; the [process test](../../../src/credential-writes.integration.test.ts) contends it, takes over a lock left by an ended process and reports a held one;
- the refresh lock, which a refresh and a refusal take but never contend here: the store tests in the process test and the [refresh test](../../../src/credential-refresh.integration.test.ts) contend it from other processes;
- a sign-out near the pair's expiry, which is two writers in turn, a refresh that stores its pair and a sign-out that removes that one: the refresh test drives it;
- writes through a file descriptor, such as `openSync` and `writeSync`, and asynchronous `node:fs` calls: a pair they put in place and take back within a commit is not seen, though a lasting byte change is;
- `removeMalformed()`, which removes a slot that cannot be read;
- the [Space login rollback](../../../src/commands/login.ts), which the [rollback test](../../../src/login-rollback.integration.test.ts) covers;
- uncooperative file editors, failed I/O, network transport and credential stores supplied by other applications.

## Sinks

`sinks` names `credentials.yaml`, the file's name, and `credentialsPath`, the function in [`git-host.ts`](../../../src/lib/git-host.ts) that gives its path: a writer of the file outside the store would need one of them.
`apart` lists two tests that access the file directly.
The [process test](../../../src/credential-writes.integration.test.ts) watches writes and contends the lock beside the file.
The [registry account test](../../../src/registry-purpose.integration.test.ts) writes a malformed entry in a scratch home to check logout.
[`home.ts`](../../../src/commands/home.ts) opens the store through `credentialsOf()`, which calls `fileCredentialStore()`, outside the code above; every write it can cause goes through the store's comparison in `git-host.ts`, so `fileCredentialStore` is no sink here, and that caller stays outside `code` as the section above says.
