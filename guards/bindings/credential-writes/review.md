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
- A registry refusal travels through [Environment](../../../src/commands/environment.ts) and [RegistryClient](../../../src/lib/environment/registry.ts). The scratch project uses format 2 requests. The fixture answers the package read only after the intervening writes, using the registry's structured refusal with a nonempty message so the real client reaches grant-refusal handling. A refusal that looks up a replacement with the same access secret would erase it. The selected home, canonical origin supplied through [home.ts](../../../src/commands/home.ts) are fixed inputs to the comparison.
- These paths converge on the store's synchronous comparison and `save`. A removal beside another entry, here the pair an earlier version stored for a Space, rewrites the file. The last removal unlinks it. The temporary-write fault publishes a stale pair and restores the file before return. The first publication alone sets `wrote`, even though the final bytes match.
- The tests assume successful file operations. The rival contends the shared fs-safe lock from a second process. `lock-taken-by-age` gives a lock over by its age, and the writer then overwrites or removes the rival's pair. `compared-before-the-lock` compares outside the lock, and only the rival at `compared` shows it. The [process test](../../../src/credential-writes.integration.test.ts) separately attempts sign-out during publication.

The probe observes the synchronous Node file operations named above in this process, and the rival's through the file's bytes before and after it ran.

Not driven, and so not observed:

- most of the unreached `commit` steps are a rival at `compared` over a stale slot, where the writer changes nothing either way. The rest are a rival over the other matching pairs, or at the removal of an empty slot, which changes nothing. The same code compares each;
- a rival that signs out, one between those two moments, or one that keeps trying past its one second;
- a lock left by an ended process or by another machine, which the [process test](../../../src/credential-writes.integration.test.ts) and the [lock test](../../../src/file-locks.integration.test.ts) leave and take over;
- writes through a file descriptor, such as `openSync` and `writeSync`, and asynchronous `node:fs` calls: a pair they put in place and take back within a commit is not seen, though a lasting byte change is, and a test that asked for a rival then fails;
- the refresh lock, which a refresh and a refusal take but never contend here: the store tests in the process test and the [refresh test](../../../src/credential-refresh.integration.test.ts) contend it from other processes;
- a sign-out near the pair's expiry, which is two writers in turn, a refresh that stores its pair and a sign-out that removes that one: the refresh test drives it;
- `removeMalformed()`, which removes a slot that cannot be read;
- uncooperative file editors, failed I/O, network transport and credential stores supplied by other applications.

### Following the [account](account.md)

This revision changes nothing the guard checks. The fifteen cases and seven kept faults stand. One writer keeps one read of one slot through `outside` changes to one `commit`.

#### Outstanding

- A home, canonical origin and slot are fixed. With two origins, equivalent addresses or a bare Space key, the guard cannot tell whether the writer compares the right slot or whether work on another slot lets a change land first.
- A missing file and an empty slot beside another grant look alike. A failed load or malformed slot has no round. Cleanup after a failed read is unchecked if a good pair has appeared meanwhile.
- The first read stands for all reads before the request. If a presence check, selection and locked reread disagree, the guard cannot tell which pair a renewal replaces or a refusal removes.
- Overlapping calls can share a renewal, retry an expired token with a different pair or finish after a timeout. The guard cannot check each late refusal against its own presentation, or separate concurrent sign-ins and sign-outs.
- Sign-out can renew first. The guard cannot check which pair the later removal must spare after a successful or failed save and an intervening sign-in.
- An identical nonempty proposal compares without locking. The guard misses whether it leaves a changed file untouched.
- A writability probe can fail or release before service work. A busy store can fail to enter or lose the lock and retry. The guard cannot check that a retry still spares a pair stored between attempts.
- A refresh lock can time out or be taken over even with a live holder after a minute. The guard misses which pair each delayed exchange or refusal can still change.
- The rival signs in once and changes all three fields. A removal, a smaller change, repeated attempts or entry during preparation are unchecked. If ownership is lost or misjudged, the guard cannot tell whether a stale writer stops before publication, especially when takeover or an unlocked edit comes after the final check.
- A failed preparation, a rename followed by a directory sync error and a release error can leave different contents. The guard cannot check what was published on error or which pair a later attempt leaves alone.
- The store receives an expectation. The guard cannot check it against an earlier read a library caller has since altered.

#### Evidence gaps

Only [writers.test.mjs](writers.test.mjs) feeds the probe. It intervenes at the device token request from an empty slot, not during authorization, between polls or at account confirmation. Browser sign-in, replacement from a signed-in client and the login wrapper lack their own runs here.
The probe changes the slot before the refusal arrives. It misses a change while the refusal waits for the refresh lock, other refusal codes and other package requests. The [refresh test](../../../src/credential-refresh.integration.test.ts#L285-L297) exercises that wait separately.
The store matrix does not exercise every rival, caller and neighboring-slot combination. The empty removal with a rival at `compared` has a test but no case of its own. The cases also omit equal nonempty proposals, malformed cleanup, competing origins, lock recovery and failed publication. No case links two pending requests, a waiting refresh, renewal to logout removal or a busy retry to a competing change.
The [process test](../../../src/credential-writes.integration.test.ts#L136-L152) substitutes a lock during the read, before the ownership check. Its [rival](../../../src/credential-writes.integration.test.ts#L30-L64) tries to sign out at rename. Neither shows a takeover after the check.
A transient descriptor or asynchronous write can escape observation. The local child uses a real store with shifted time and uptime. Supplied replies and clocks cannot show live rotation, ordering or clock behavior. This reading establishes no run on Windows or POSIX.

#### Questions for the person — as read, no run has shown it

- Which read starts a writer under [storage-66](../../../specs/packages/storage.md#storage-66) when a caller rereads, joins a refresh, retries a request or stores a renewal before removing it? How do the pair used by the call and the pair read under the lock in [git-host-31](../../../specs/packages/git-host.md#git-host-31), [git-host-43](../../../specs/packages/git-host.md#git-host-43) and [git-host-44](../../../specs/packages/git-host.md#git-host-44) set those boundaries?
- If only expiry or refresh changed and at least a minute remains, [runRefresh](../../../src/lib/git-host.ts#L1016-L1025) can exchange the replacement because access is unchanged. Does git-host-43 require using it directly? The store compares against the reread pair.
- Does a failed first read supply an original for storage-66? [Storage-19](../../../specs/packages/storage.md#storage-19) separately protects a readable replacement. How far does storage-66 reach when a caller changes the expected value or supplies its own store?
- Does the rule cover a home shared across machines? If a writer pauses after checking ownership, could another machine [take over after ten minutes](../../../src/lib/files.ts#L250-L270) under [storage-69](../../../specs/packages/storage.md#storage-69), store a different pair and release, only for the first writer to [rename over it](../../../src/lib/files.ts#L419-L426) or [remove it](../../../src/lib/git-host.ts#L370-L375) on resuming?
- Does the same protection extend to an editor ignoring the lock under [DR-111](../../../specs/decisions/111-the-core-coordinates-as-git-does.md)? Could its change be lost in that interval too? The store supplies [no file version](../../../src/lib/files.ts#L367-L372) and neither path compares the slot again.

#### Where the entries go

**In the model** below names what belongs there. The current events are `read`, `outside` and `commit`. The differences above remain outstanding. The account's [Where read](account.md#where-read) gives the sources by entry.

| Entries | In the model and paths shared |
| --- | --- |
| H1, O1, I1, I2 | Keep the home and the key chosen by canonical origin, including when two requests reach the same key. Options, settings, defaults and recorded origins can share that result once selected. A bare origin is a different key. |
| H2, O2, R4 | Keep what each load returns or fails to parse, the selected property and whether others remain. Only absence and good pairs reach `read` and `outside` today. Keep identity and serialization outcomes, leaving out the literal random names and verifier once those outcomes are fixed. |
| H3, I3 | `read` keeps presence and all three fields. Repeated `outside` changes can restore equality. Keep the actual proposal too. Renewal tests access and remaining life for reuse, logout compares all three before exchange. |
| H4, O5, O6, I4, T1, R1 | `rivalled` records one local sign-in at either moment. Keep the target, holder, admission, takeover, comparison, pending copy, ownership check, publication and release separately wherever a writer can intervene. |
| H5, O13, T2 | Keep the separate per-key refresh lock across waits, reread or refusal, recovery and release. Other keys and file writers can proceed. Publication checks only the file lock. |
| H6, I5, T5, T6, R5 | Keep client and call identity, the sign-in marker, shared refresh, separate logout attempts, each supplied expectation, optional store operations and pending requests across turns. |
| O3, O31, O35 | Presence gates a fresh O21 in whoami and registry diagnostics. A standalone check and final diagnostic rereads fix no later write on those paths. |
| O4, O8, O9 | Direct and client writes share `commit` once expected and proposed values are fixed. Changing calls reload under lock and stop on mismatch. Both equal proposals take O4. Only empty removal models that path today. |
| O7, T3 | Keep the reads before protection and the separate probe and release before renewal or logout service work. Another writer can enter before storage. |
| O10 | After a failed read classify again under lock. Only a still malformed slot goes to deletion, sharing O11 or O12 with O9. |
| O11, O12, R2 | A rewrite without the key and unlinking the last pair both set `removed`. A pair published even briefly sets `wrote`. Keep branch and failure timing, including Windows private creation and the directory sync on other platforms. |
| O14 | Renewal and explicit logout share retries with the saved expectation and elapsed budget. A busy attempt can end before comparison. |
| O15–O18 | Browser callback and device polling share O17 then O8 with the starting pair after account confirmation. Keep cancellation and waits. Login can first run O21 and reread, or skip it with force. Its device flow takes its own expectation. |
| O20, R3, R6 | Keep time, uptime, process status, waits, service replies, lifetime and rotation wherever they decide admission, expiry, retry or refusal. O20 can run inside the refresh lock. An aborted account wait need not stop renewal. |
| O21, O22, O23 | Keep selection by expiry, joining or starting renewal, reread after waiting, absence, reuse or exchange, O14 against the exchanged pair and any second presentation. |
| O24, O34 | Account and package refusals wait with the pair used. A refused renewal already holds the lock. All share one O9 with that pair. |
| O25, O26, O32 | Keep both preliminary presence checks on the package path before O22. O26 projects access only after O25 finishes. O32 retains the returned pair for O34. |
| O27–O30 | The library wrapper and logout command delegate to O27. O28 picks access for revocation before O14 succeeds. Only success advances the removal expectation. Revocation and final O14 follow outside the refresh lock. Reporting adds no write. |
| O33 | Keep each request's provider, token actually sent, handler and reply. Only a qualifying refusal with a token and handler invokes cleanup. Public discovery asks for no grant. |
| O36–O40 | Remote search, index, release, entry and archive reads each use O33, with O32 and O34 for the CLI. Keep follow-up requests even after local results. Built-in answers alone ask for no credential. |
| O41–O45 | Add can first read an index. Add, remove and update use resolution, install resolves when needed. Keep trial solves, direct O32 checks, O35 diagnostics and each remote read at its selected or recorded origin. Project recovery does not undo a grant change. |
| O46, O47 | Keep concurrent O38 and conditional O37 starts, the missing-release O37 and possible O35, and the old yanked O38 even with a cache. Ignoring a notice failure leaves its credential effects. |
| O48, O49 | Listing and rights checks share the organization request through O33. Keep credential work that outlives the timeout and any later starts. Matching the organization only gates further work. |
| O50–O52 | Preview and publish probe O32 separately from rights, advice indexes and upload. Keep each start through O33. Signed-out preview skips rights and advice, and no preview uploads. |
| O56, T4 | Keep unlocked reads, competing writes, lock substitutions and holder states as outside actions. Only slot changes and the two rival moments are represented today. No whole-file version protects publication. |

**Left out.** O19 uses [heldOnly](../../../src/commands/login.ts#L29-L39) after replacement. Its copy of O27 assigns only a private variable. O53–O55 seed or inspect scratch files in the [Space fixture](../../../src/testing/earlier-home.test.ts#L14-L27) and [logout test](../../../src/registry-purpose.integration.test.ts#L340-L352). Keep the resulting neighboring and malformed states. Fixture construction and teardown in O56 likewise supply no product decision.

**Open.** R1 and R2 leave uncertain which file and lock coincide through aliases or shared mounts and which publication is visible after a crash. R5 leaves unspecified how an external store compares and publishes. In those settings the guard cannot establish that a changed slot leaves the file untouched.

For I4 and R1, installed fs-safe 0.26.13 checks a current snapshot, including contents and ownership token for a token-bearing handle. Stale removal has a separate decision and reclaim guard. For R4, installed yaml 2.9.1 checks duplicate keys according to its options. The loader sets only `logLevel`. Neither observation warrants assuming continued ownership or an arbitrary choice of duplicate.

#### Histories from the [study](../../../docs/guard-candidates/defects.md#L31-L34)

- The earlier refusal of a pair with unchanged access has the refresh-only change and `access-only-refusal`. Overlapping requests remain outstanding.
- The missing comparison has the store matrix, `missing-pair` and `temporary-write`. None of the seven faults drops the entire comparison as in the [historical replay](../../../docs/guard-candidates/reference.md#L32-L35).
- A rival between comparison and publication has `compared-before-the-lock` at `compared`. The [paused writer](../../../docs/guard-candidates/evaluation.md#L77-L85) losing a live local lock by age has `lock-taken-by-age` with the clock advanced. Both keep the local sign-in rival alone.

## Sinks

`sinks` names `credentials.yaml`, the file's name, and `credentialsPath`, the function in [`git-host.ts`](../../../src/lib/git-host.ts) that gives its path: a writer of the file outside the store would need one of them.
`apart` lists three tests and one test fixture that access the file or its lock directly.
The [refresh test](../../../src/credential-refresh.integration.test.ts) makes and removes only the lock beside the file, in a scratch home, as a process that holds it would.
The [process test](../../../src/credential-writes.integration.test.ts) watches writes and contends the lock beside the file.
The [registry account test](../../../src/registry-purpose.integration.test.ts) writes a malformed entry in a scratch home to check logout.
The [earlier home fixture](../../../src/testing/earlier-home.test.ts) writes, in a scratch home, the pair an earlier version stored for a Space, which no code writes any more; no product code loads it.
[`home.ts`](../../../src/commands/home.ts) opens the store through `credentialsOf()`, which calls `fileCredentialStore()`, outside the code above; every write it can cause goes through the store's comparison in `git-host.ts`, so `fileCredentialStore` is no sink here, and that caller stays outside `code` as the section above says.
