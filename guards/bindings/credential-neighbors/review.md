<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the neighboring credentials show

## storage-75

[Storage-74](../../../specs/packages/storage.md#storage-74) applies at each change of the first registry. Both translations take `commit` as `When`, with no further condition. `Shall` requires the current second grant or its absence and the intact Space grant. The [driver](binding.mjs) calls two [fileCredentialStore](../../../src/lib/git-host.ts) instances in the same home.

| Event | Input, implementation and observation |
| --- | --- |
| `begin` | The caller chooses sign-in, refresh, sign-out or malformed cleanup. Each starts a fresh home with the first slot absent, present, present or malformed respectively. The first store reads it through `load` and `entryOf`. Cleanup starts with a rejected read. No effect fields. Both models remember a pending call and the original second pair. |
| `change` | A second caller reads and conditionally replaces its own slot with the requested absence, original pair or renewed pair. An equal proposal only compares. No effect fields. The model keeps the latest choice through any number of changes. |
| `commit` | The first caller uses its earlier read in `replace`, or calls `removeMalformed`. Both reload under `change`. Only the selected key changes in `save`, so both models return the current second slot and true for Space, then return to idle. The operation need not survive in model state because all four paths leave these same neighbors. The driver retains it through completion. |

The driver parses the actual file immediately after each [publication](../../../src/lib/files.ts) by synchronous rename, copy, removal, unlink, write or append onto its path. It reports the first reading differing from the one at entry, otherwise the reading on return. Missing file means both absent. A present null, partial triple, mixed fields or unreadable map cannot pass as an absent key. Distinct triples expose loss of even one field. No returned success flag stands for the published contents.

### Following the [account](../credential-writes/account.md)

- H1–H3, O1–O2, I1–I3, R4. Fix a home and two canonical HTTPS origins. The prefixed key and bare origin stay distinct under [storage-19](../../../specs/packages/storage.md#storage-19). The actual URL normalization and YAML reader and writer run. Options and aliases resolving to those keys have no further role in `save`.
- H4, O4–O5, O8–O12, I4, T1, T3–T4, R1–R2. Keep the caller's read separate from the locked change. [Storage-69](../../../specs/packages/storage.md#storage-69) covers cooperating writers using the same file lock. The real lock surrounds reload through rename or removal. The Space pair always remains on correct runs, so last-entry removal cannot arise. An erroneous unlink is observable.
- H5–H6, O3, O7, O13–O18, O20–O52, I5, T2, T5–T6, R3, R5–R6. Sign-in and renewal supply a pair. Refusal and ordinary logout supply absence. Failed-read logout requests cleanup. CLI, package and library requests converge there. Client reads, probes, time, service replies, per-key locks and retries can select or delay a call. None supplies the other hosts to the file writer. Each successful change stands alone, including renewal followed by logout. O19 changes memory only.
- O53–O56 supply fixture states and competing calls. Direct scratch setup and teardown are outside the rule. O6 and failures before a change publish nothing. Contested ownership and failures during publication remain open below.

### Evidence and limits

The two candidate studies trace same-process and cross-process losses to fdfdc736, repaired separately in 95937d75 and 2b1137db. `stale-hosts` keeps the locked target comparison but saves the caller's old map, undoing rotation or restoring a removed grant. Local removal is the same store call even with revocation unconfirmed. Repeated changes allow addition after removal. `drops-space` deletes the bare key on save. `cleanup-loses-hosts` discards the remaining collection on malformed cleanup.

The driver alone supplies records. The declared code includes [login](../../../src/commands/login.ts), whose comment names the credentials file and whose sign-in uses the store. The four `apart` paths reference the file only in tests. Under `src/`, `testing/earlier-home.test.ts` seeds and reads Space, `credential-writes.integration.test.ts` checks static Space retention and contends one slot, `credential-refresh.integration.test.ts` holds locks during client work, and `registry-purpose.integration.test.ts` checks CLI revocation and seeds a malformed entry alone. None observes both neighbors at publication across a second registry's change.

- **Not exercised here.** A separate process writing another key during the locked step, takeover or failed I/O, external stores, actual service calls, aliases, shared mounts, Windows private creation, malformed neighbors and additional keys. No case specifically requires sign-in, equal proposals, repeated changes or addition. Shortest paths merge pending operations, so coverage of each step does not imply every operation crossed with every history. Target mismatches, a good replacement before cleanup and unknown formats are separate decisions under storage-19.
- **Outside observation.** Only the first caller's commit is sampled. A transient descriptor write, async write, alternate path or another process bypasses the synchronous hooks. Only lasting changes through those paths are visible on return. The two observed slots cannot reveal a change confined to a third neighbor, failure to update the target or crash durability.
