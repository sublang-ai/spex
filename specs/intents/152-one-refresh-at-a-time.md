<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-152: One Refresh at a Time

## Status

Implementation complete (2026-12-22).
Independent review and delivery remain pending.

## Intent

Stop two Spex processes that share one home from signing the user out.
A refresh secret works once, and processes that find the same access secret expired all send it, so the service revokes the device.
Six `spex publish --dry-run` commands started together an hour after sign-in showed the failure.
[DR-111](../decisions/111-the-core-coordinates-as-git-does.md) and the items below settled the design at `4d23b5ce` before its implementation.

Add nothing the items do not state, and leave the registry's behavior as it is.

## Deliverables

- [x] The credential store grants each credential's refresh lock to one caller at a time [[storage-69](../packages/storage.md#storage-69)].
- [x] Calls and sign-outs refresh only under that lock, for the registry and Space alike [[git-host-43](../packages/git-host.md#git-host-43)].
- [x] A refused call removes its pair only under that lock [[git-host-44](../packages/git-host.md#git-host-44)].
- [x] The tests the items name pass [[storage-70](../packages/storage.md#storage-70)] [[git-host-45](../packages/git-host.md#git-host-45)], and the guards on this code are in step.

## Tasks

1. [x] Implement the refresh lock and its use in `src/lib/git-host.ts`, with its tests, guards and documentation.
   - Reuse `withFileLock` from `@openclaw/fs-safe/file-lock` and the credential lock's rule for a holder that has ended.
   - Give `CredentialStore` one optional method for the lock, so stores that consumers supply keep working.
   - Have a sign-out that refreshes store the new pair, then revoke and remove that pair.
   - Add the lock tests to `src/credential-writes.integration.test.ts` and the process tests to a new `src/credential-refresh.integration.test.ts`.
   - Bring the guards `storage-67` and `environments-69` in step, with their kept faults, review notes and check records. Leave [[storage-19](../packages/storage.md#storage-19)], [[storage-66](../packages/storage.md#storage-66)] and [[storage-67](../packages/storage.md#storage-67)] unchanged, so the approval stands.
   - Update the `CredentialsBusy` note in `docs/upgrading.md`, and any other statement in the guides that the change makes wrong.

## Obligations

| Request | Settled by |
| --- | --- |
| Any number of processes refresh at once and stay signed in, for the registry and Space | Task 1 |
| The simplest reliable design, reusing the library's own coordination | Task 1, within the items above |
| `spex.yaml` and `spex.lock` keep the owner's uncommitted changes and stay out of every commit | Every commit |
| Only affected tests run locally | Verification below; CI runs the full suites |
| One pull request into `main`, merged on green | Review and delivery |
| No registry change, release or issue | Every phase |

## Verification

Run these on the final commit's inputs, without the owner's changes to `spex.yaml` and `spex.lock`.

```sh
npm run build
node dist/cli.js lint
node --test --test-timeout=600000 --import=@sublang/spex/testing/exit-guard \
  dist/credential-writes.integration.test.js dist/credential-refresh.integration.test.js \
  dist/registry-purpose.integration.test.js dist/login-rollback.integration.test.js \
  dist/package-exports.test.js
node --test --test-timeout=600000 --import=@sublang/spex/testing/exit-guard \
  --test-name-pattern='^cli-16: publish by name to the registry |^cli-18: (each cause of the table |a refused sign-in gives |reauthentication during a rights check )' \
  dist/package-publish.integration.test.js dist/package-registry.integration.test.js
export SPEX_TLAPM="$(bash scripts/proof-system.sh "${XDG_CACHE_HOME:-$HOME/.cache}/spex/tlapm")"
node dist/cli.js verify --full storage-67 environments-69
```

- The last command needs Java. It must catch every kept fault, reproduce every forbidden case and leave both check records matching those committed.
- For the registry, start the simultaneous calls of [[git-host-45](../packages/git-host.md#git-host-45)] as six `spex publish --dry-run` commands. Confirm that this case fails on the code at `4d23b5ce` and passes with the change.
- Confirm that `git diff 4a125d41 --name-only HEAD` lists neither `spex.yaml` nor `spex.lock`.

### Task 1 results

On macOS, the six simultaneous commands failed on the code at `4d23b5ce` with `sign-in expired`, and so did six Space calls.
With the change, each group succeeds after one refresh request and the device stays signed in.

- `fileCredentialStore` supplies the lock as `withRefreshLock`, and `GitHostClient` holds it for each refresh and each removal after a refused call.
- A refresh ends after 30 seconds even where a client's `requestTimeoutMs` is longer, so a running refresh never outlasts its lock.
- Every check above passed on a clean checkout of the committed content: 8 store tests, 15 process tests, 14 other credential and package tests, and the 4 command tests that refuse a stored sign-in.
- Both guards passed in full, with all 8 kept faults caught and all 8 forbidden cases reproduced. Two kept faults follow the changed refusal lines. Only code and fault digests changed in the check records, and the approvals stand.
- `docs/upgrading.md` and `CHANGELOG.md` describe the change. `docs/packages.md` needed no correction.

### Review and delivery

Require a clean independent review of the full diff from `4a125d41` through the final candidate, including `b3e75b42` and `4d23b5ce`, with passing evidence for every check above at that revision.
Deliver one pull request to `sublang-ai/spex` targeting `main` and merge when its checks pass.
