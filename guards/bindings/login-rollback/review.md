<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the login-rollback module observes

The [module](binding.mjs) runs the command line's own [`login`](../../../src/commands/login.ts), built in the copy, as `spex login --space https://space.example --force` on a fresh scratch home (`SPEX_HOME`) for each sequence.
Every request goes through the global fetch, which the module answers as the Space would; a request to any other origin fails.

| Event | Who acts, and what is read |
| --- | --- |
| `outside` | Another process of this device: the module stores the named pair in the Space's slot, or removes it, through the library's own [`fileCredentialStore`](../../../src/lib/git-host.ts), reading the slot first and replacing exactly what it read. A pair is one value whatever stores it, compared in all three fields: `issued`, `other` and `prior` each have their own access secret `<value>-access` and refresh secret `<value>-refresh` and one expiry fixed far in the future; `renewed` is `issued` with the refresh secret `renewed-refresh`, as [the rollback test](../../../src/login-rollback.integration.test.ts)'s replacement is, and `extended` is `issued` with an expiry an hour later. |
| `signin` | The login. The Space answers the device code at once, issues the pair `issued` names (`/api/v1/auth/token`), returns the account (`/api/v1/host/me`) and holds back its display name (`/api/v1/host`). The module waits until the command releases its first interrupt hold, which it does where the device flow has ended, as [the rollback test](../../../src/login-rollback.integration.test.ts) does. While the client is made, `Date.now` reads one fixed instant, so the issued pair's expiry is the one `outside` writes for the same value. `slot` is read from `local/credentials.yaml` afterwards. |
| `fail` | Where `busy`, a child process first takes the lock of `local/credentials.yaml` through the library's own file lock (`@openclaw/fs-safe`'s `withFileLockSync`), with its own process ID, this host and the current time, so the login's store finds a running holder that is not stale, and holds it until the command ended. The module writes `home.yaml` in an unreadable format, then releases the display name. The login's `updateHomeFile` throws and the command takes its rollback path. Once the command ended, the lock is released, `slot` is read from disk and `revoked` is every access secret the Space received a `/api/v1/auth/revoke` for since `fail` began, each named by the pair the Space issued this login where it is that pair's access secret, else by `issued`, `other` or `prior`, whose own secret it is; a secret none names fails the binding. `home.yaml` is then removed so a later login of the sequence starts as the first did. |

The Space is the party the code calls: the model takes from it the pair it issues (`signin`'s param), and that it confirms at once and answers every revoke.
`revoked` is what the login asked of the Space, never what the Space did: the login's sign-out tries each revocation once and ends the same whatever the Space answers (`signOut` in `git-host.ts`), and cli-29 promises the request alone.

## cli-30

[The rule](../../../specs/packages/cli.md#cli-29) judges the rollback that follows a failed record.

- `Effect` and `After` of `signin` trace to [`publish`](../../../src/lib/git-host.ts), the flow's compare-and-store of the issued pair in place of the pair `beginSignIn` read, and to the wrapper in `login.ts` that keeps `held` and `issued` from that write. Nothing writes the slot between those two reads in this binding, so the flow always stores.
  The translations never let the Space issue the pair the slot already holds, as a Space issues new secrets: there the flow's write would put a pair in place of itself, which `replace` answers by reading alone, without the lock, and the rollback would then ask the revocation of the pair still stored, busy file or not.
- `fail` traces to the `catch` after `updateHomeFile` in `login.ts`: `credentials.replace(issued, held)` compares the slot with the issued pair in all three fields in one step under the file's lock (storage-66, `samePair`), throws `CredentialsBusy` with nothing written where another process holds that lock past one second (storage-19), and only after it returned true revokes the issued pair through `heldOnly`, an in-memory store, so the revocation touches no slot. A busy store's throw leaves the `catch`, so the login ends with the store's busy failure in place of its refusal.
- `When`, `While` and `Shall` read cli-29's trigger (the record fails), its state (a sign-in has stored its issued pair and waits for its record) and its three-row table, whose second and third rows give one effect.
- Plausible wrong decisions each observation exposes: reading the slot again and treating it as the login's own (`slot` ends as the displaced pair over another's pair, `revoked` names that pair); signing out through the file store (`slot` ends empty, the displaced pair lost); restoring without comparing (`slot` ends as the displaced pair over a sign-out); comparing fewer fields than the pair has (`slot` ends as the displaced pair over a refresh); revoking before the write that may fail on a busy file (`revoked` names the pair still stored).
- The six kept faults are each one change to `login.ts`; `reread-after-failure` restores the defect c78457de repaired and `former-pair-lost` the one d929010c repaired, on today's lines; `restore-over-any`, `access-only`, `secrets-only` and `revoke-first` are made by hand.

`sinks` names `heldOnly`, the in-memory store through which a login revokes a pair without the slot; only `login.ts` holds it.

Known paths not exercised:

- a change to the slot between the command's first read and the flow's own read at `beginSignIn`: these run without a pause the module can use, so `held` and the flow's expected pair are always the same here. Today's code takes `held` from the flow's own write; a version that kept the command's first read would differ only on that path.
- a change between the flow's read and its store, which makes the flow end `stopped` with nothing stored: the rule does not apply there;
- a lock held by a process that stopped or for ten seconds, which the store takes over (storage-19): the rollback then goes as with a free lock;
- a revoke the Space refuses or does not answer, or an issued pair whose access secret is within the refresh margin, so the sign-out refreshes it first and revokes the fresh secret: the module answers every revoke and issues pairs that expire far in the future; and registry logins, which store no home entry and take no rollback;
- the record failing for another reason than an unreadable `home.yaml`: every failure of `updateHomeFile` takes the same `catch`.

Paths the observation cannot see: a write to the slot undone before the command ends (the slot is read once afterwards), and a revocation sent to another origin (the fetch fails it, so the login's `.catch` swallows it unseen).
