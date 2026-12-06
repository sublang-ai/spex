<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-119: Install a Known Package

## Status

Closed for the repository division.
[PR #254](https://github.com/sublang-ai/spex/pull/254) integrated Add by name.
The [CLI release record](https://github.com/sublang-ai/spex/blob/cli-v5.0.0/docs/releases/cli-5.0.0-preparation.md) records deployed private installation through the CLI.
Ordinary-user installation through the IDE remains in the [verification follow-up](https://github.com/sublang-ai/spex/issues/434).

## Intent

Let a fresh user install a known private package from the IDE without searching for it or editing `spex.yaml`.

## Deliverables

- [x] Add by name accepts a package name and explicit version requirement through the existing installer.
- [x] Real-core integration proves private direct installation, access refusal and unchanged public search.
- [x] The concise guide describes the direct flow and the namespace prerequisite.

## Tasks

1. Specify, implement, verify and document known-package installation in one coherent commit.

## Verification

- `npm test -w packages/ui -- src/components/environment-section.test.tsx`: 25 passed, including delayed acceptance and refusal across an environment change.
- `npm run build` and the final `npm run build -w packages/ui`: passed, including catalog compilation and type checks.
- `npm run typecheck -w e2e`: passed.
- `npm run journeys -w e2e -- tests/known-package.spec.ts`: one real-core browser journey passed, including authenticated private access and refusal, exact/caret/tilde resolution, invalid requests, native skill export and public search.
- `npm run prepush`: passed, including workspace build, catalogs, type checks and spec lint with zero errors and the existing `core-service-41` warning.
- Independent source, specification and integration-test review found no material issue; the root separately checked the implementation, tests and guide.
- The initial UI attempt collected no tests before the fresh worktree's core build; the initial browser attempt used the wrong fixture file location, corrected to inspect the real environment request state.
- The browser proof uses isolated registry and identity stand-ins; no live ordinary-user acceptance is claimed.
- Follow-up source review corrected the guide to create a first-level publishing group through Space's instance-heading New group form before claiming its Path, including the administrator prerequisite when creation is unavailable; no tests or builds were rerun for this documentation change.
