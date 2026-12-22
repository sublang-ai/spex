<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-147: Broken link at `specs/packages`

## Status

Planned (2026-12-21).

## Intent

Resolve the Linux regression on `main` at `b20a8a69` after #513 and #514 that blocks `cli-v8.0.1`.
The parent check needed on Windows treats a broken link like a regular file and lets `spex add` announce success.

## Deliverables

- [ ] A broken link at `specs/packages` fails placement with repair advice and preserves the reader's inputs [[cli-2](../packages/cli.md#cli-2)] [[cli-13](../packages/cli.md#cli-13)].
- [ ] On every platform, a regular file there still blocks placement while the command succeeds [[cli-15](../packages/cli.md#cli-15)]. The other placement cases in [[cli-18](../packages/cli.md#cli-18)] still pass.

## Tasks

1. [ ] Distinguish a blocked spec from a failed placement in `planSpecs` in `src/lib/environment/exports.ts` and clarify the affected specs under [DR-174](../decisions/174-what-a-package-provides-is-placed.md) [[environments-41](../packages/environments.md#environments-41)] [[environments-92](../packages/environments.md#environments-92)].
   Keep the explicit parent check for Windows and the existing integration assertions.
   Make the smallest change that covers both deliverables, adding tests only for gaps.
   Record each correction or existing protection and the verification results.

## Verification

Run only the affected tests locally on a host that exercises symbolic links.
Leave full suites to CI.

```sh
npm run build
node dist/cli.js lint
node --test --test-timeout=600000 --import=@sublang/spex/testing/exit-guard \
  --test-name-pattern='^cli-15: a file at specs/packages |^cli-18: a (placement blocker |link to a creatable agent folder )|^environments-43: a folder or a link where a recorded copy stood' \
  dist/package-commands.integration.test.js dist/lib/environment/exports.test.js
```

- Confirm all six file and broken-link cases run. For absent and prior inputs, add exits 1 without a success message and restores the exact bytes or absence of `spex.yaml` and `spex.lock`. For an existing request, list gives repair advice without writing [[cli-6](../packages/cli.md#cli-6)] and install exits 1. Check the named obstacle survives, retry succeeds once it moves, and rollback preserves concurrent edits.
- Confirm add, list and install succeed with a regular file at `specs/packages`, name and preserve it, and install places the spec once it moves. A link at the individual spec path still blocks only that placement [[environments-43](../packages/environments.md#environments-43)].

### Review and delivery

Require clean independent review of the entire diff from the merge base with `main` through the final candidate, including any authorized work present at branch creation, and passing evidence for every required check at that revision.
Deliver one pull request to `sublang-ai/spex` targeting `main` and merge when `checks` and `artifact-policy` pass on its head.
Use the required commit credits [[git-4](../packages/git.md#git-4)] and omit AI footers, session links and session IDs from commits and the pull request.
Close no issue, create no tag and make no release.
