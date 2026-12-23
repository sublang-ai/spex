<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the credential tests observe

The [tests](writers.test.mjs) call a [probe](probe.mjs) in a fresh scratch home per sequence. The [declaration](binding.yaml) names the source files built in the copy. The tests load that build through relative imports. They use synthetic grants and an in-process service in place of a live account.

| Event | Actor and observation |
| --- | --- |
| `read` | The writer first reads its slot through [fileCredentialStore](../../../src/lib/git-host.ts). The probe reads the returned YAML bytes independently, or records an empty slot on a missing file. It labels each field separately. Any further reads before the service receives the request see that same file. |
| `outside` | While the service holds the request, a second store signs in, changes a field or signs out. The probe suspends attribution to the first writer during each competing change and reads the resulting slot from disk before answering. The store matrix supplies the outside YAML directly and checks it with the real reader. |
| `commit` | The original writer tries to store a distinct issued pair or remove its pair. The probe observes every successful rename onto the credential path in [publish](../../../src/lib/files.ts) and every removal of the file in `save`, and also every `copyFileSync`, `unlinkSync`, `writeFileSync` and `appendFileSync` onto that path. It reads the slot immediately after each operation and keeps both flags through return. It also checks for a lasting byte change. |
| `commit` with `rival` | A second Node.js process signs in once through the built store, while the writer stands just after its own read of the slot for the comparison, or at its own first change of the file. `rival` says which the test asked for, and `rivalled` whether the file's bytes differ after that process ended. |

## The rival

- **Just after the comparison's read, `compared`.** The probe starts the rival as the writer's first read of the file since the last competing write returns, with its bytes or as a missing file, and before the writer goes on. The writer cannot see that rival in the bytes it compares, so only a lock taken before that read keeps the rival out. Without this moment a writer that compares first and locks its write alone passes every other run. No path here reads the file between the service's answer and that read. One that did would let the rival in and leave the model.
- **Its first change, `changing`.** The probe starts the rival inside the writer's first call onto the credential path, a rename or a removal, before that call takes effect. By then the writer has compared the slot, written its temporary file and passed its [check that it still holds the lock](../../../src/lib/files.ts), so only a lock that no other process can take keeps the rival out. These runs do not show what the check alone does; the [lock test](../../../src/file-locks.integration.test.ts) and the [process test](../../../src/credential-writes.integration.test.ts) do.
- **The hour.** The rival's clock and its machine's uptime run an hour ahead of the writer's. To the rival, the lock's recorded creation time and its file times are an hour old, at either moment. The lock keeps its owner and its bytes, and a machine that started less than an hour ago does not make it look older than the machine. A lock's age judged against the time the file system gives a new file, or by a count kept while waiting, is not an hour here.
- **Its pair.** It differs from the original read in all three fields.
- **Its outcome.** The bytes of the file before and after the rival's process give `rivalled`. Its exit must agree: refused, it left the file as it was, and otherwise its pair stands. The rival's change counts for neither `wrote` nor `removed`. A rival that fails in any other way fails the test.
- **A writer that changes nothing** meets no rival at `changing`, and its record holds `rival` with that moment and `rivalled` false. Where the file changed and no rival came, the test fails and writes no `commit`.
- **Where it is tried.** At both moments, once at each of a first sign-in, a refresh, a sign-out, a registry refusal and the client's own refused call, and at a denied refresh and a sign-out that rewrite the file beside another grant. At both moments too, the store writes over and removes each of the three pairs that differ from the first in one field. The store matrix asks for a rival at `changing` at each comparison of two different slots, where none may come. At `compared`, three stale writes and three stale removals meet one.

## storage-67

[The rule](../../../specs/packages/storage.md#storage-66) compares the original read with the slot at publication. One sequence follows one writer. The intervening states are inputs from other writers, including a removal followed by restoration of the same pair. Only the three field values and absence matter. The matrix tries both operations for every original and final slot and visits every transition between intervening slots.

- [GitHostClient](../../../src/lib/git-host.ts) runs device sign-in, refresh inside `current()` near the pair's expiry, refused refresh, sign-out and its own call refused with `invalid_token`, which signs out through `signOutLocally` under the pair's refresh lock. The fixture supplies the device code, token and account, a refusal or a revocation response. It checks the presented refresh or access secret before allowing a competing change.
- A registry refusal travels through [Environment](../../../src/commands/environment.ts) and [RegistryClient](../../../src/lib/environment/registry.ts). The scratch project uses format 2 requests. The fixture answers the package read only after the intervening writes, using the registry's structured refusal with a nonempty message so the real client reaches grant-refusal handling. A refusal that looks up a replacement with the same access secret would erase it. The selected home, canonical origin and scope supplied through [home.ts](../../../src/commands/home.ts) are fixed inputs to the comparison.
- These paths converge on the store's synchronous comparison and `save`. A removal beside another grant rewrites the file. The last removal unlinks it. The temporary-write fault publishes a stale pair and restores the file before return. The first publication alone sets `wrote`, even though the final bytes match.
- The tests assume successful file operations. The rival contends the shared fs-safe lock from a second process. `lock-taken-by-age` gives a lock over by its age, and the writer then overwrites or removes the rival's pair. `compared-before-the-lock` compares outside the lock, and only the rival at `compared` shows it. The [process test](../../../src/credential-writes.integration.test.ts) separately attempts sign-out during publication. The [Space login rollback test](../../../src/login-rollback.integration.test.ts) covers the [CLI's conditional restoration](../../../src/commands/login.ts) after a failed account update outside these sequences.

The probe observes the synchronous Node file operations named above in this process, and the rival's through the file's bytes before and after it ran.

Not driven, and so not observed:

- most of the unreached `commit` steps are a rival at `compared` over a stale slot, where the writer changes nothing either way. The rest are a rival over the other matching pairs, or at the removal of an empty slot, which changes nothing. The same code compares each;
- a rival that signs out, one between those two moments, or one that keeps trying past its one second;
- a lock left by an ended process or by another machine, which the [process test](../../../src/credential-writes.integration.test.ts) and the [lock test](../../../src/file-locks.integration.test.ts) leave and take over;
- writes through a file descriptor, such as `openSync` and `writeSync`, and asynchronous `node:fs` calls: a pair they put in place and take back within a commit is not seen, though a lasting byte change is, and a test that asked for a rival then fails;
- the refresh lock, which a refresh and a refusal take but never contend here: the store tests in the process test and the [refresh test](../../../src/credential-refresh.integration.test.ts) contend it from other processes;
- a sign-out near the pair's expiry, which is two writers in turn, a refresh that stores its pair and a sign-out that removes that one: the refresh test drives it;
- `removeMalformed()`, which removes a slot that cannot be read;
- the [Space login rollback](../../../src/commands/login.ts), which the [rollback test](../../../src/login-rollback.integration.test.ts) covers;
- uncooperative file editors, failed I/O, network transport and credential stores supplied by other applications.

## Sinks

`sinks` names `credentials.yaml`, the file's name, and `credentialsPath`, the function in [`git-host.ts`](../../../src/lib/git-host.ts) that gives its path: a writer of the file outside the store would need one of them.
`apart` lists three tests that access the file or its lock directly.
The [refresh test](../../../src/credential-refresh.integration.test.ts) makes and removes only the lock beside the file, in a scratch home, as a process that holds it would.
The [process test](../../../src/credential-writes.integration.test.ts) watches writes and contends the lock beside the file.
The [registry account test](../../../src/registry-purpose.integration.test.ts) writes a malformed entry in a scratch home to check logout.
[`home.ts`](../../../src/commands/home.ts) opens the store through `credentialsOf()`, which calls `fileCredentialStore()`, outside the code above; every write it can cause goes through the store's comparison in `git-host.ts`, so `fileCredentialStore` is no sink here, and that caller stays outside `code` as the section above says.
