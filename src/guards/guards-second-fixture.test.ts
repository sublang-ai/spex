// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-29), DR-243: the second guard that some suites
 * add to the fixture project of `guards-fixture.test.ts`. This file
 * holds no test: it is named as one so that it stays out of the
 * published package.
 */

import { FAULT, TRANSLATION_A, type Change } from "./guards-fixture.test.js";

/** The second guard: `gate-2`, on the rule `gate-1` of a package of its
 * own, with the lock's binding, one translation and a kept fault. */
export const OTHER = "gate-2";
const OTHER_SPEC_FILE = "specs/packages/gate.md";
const OTHER_SPEC = `<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# gate: A Lock Taken Free

## Intent

This package defines what a take of a free lock gives.

## External Behavior

### gate-1

When a user takes the free lock, the lock shall be granted to that user.

## Verification

### gate-2

When \`spex verify\` checks the gate, it shall find that a free lock is granted [[gate-1](#gate-1)], reading the rule by these cases:

- permitted — a free take is granted: ann takes the free lock and gets it;
- forbidden — a free take is refused: ann takes the free lock and is refused.
`;
const OTHER_GUARD_YAML = `format: 1
binding: lock
limits: { seconds: 60 }
cases:
  - case: a free take is granted
    steps:
      - { event: take, params: { who: ann }, effect: { granted: true } }
  - case: a free take is refused
    steps:
      - { event: take, params: { who: ann }, effect: { granted: false } }
`;
const OTHER_FAULT_FILE = `guards/${OTHER}/faults/grants-twice.patch`;
export const OTHER_GUARD_FILE = `guards/${OTHER}/guard.yaml`;

/** The second guard's files. */
export const SECOND: Change = {
  [OTHER_SPEC_FILE]: OTHER_SPEC,
  [OTHER_GUARD_FILE]: OTHER_GUARD_YAML,
  [`guards/${OTHER}/translations/a.tla`]: TRANSLATION_A,
  [OTHER_FAULT_FILE]: FAULT,
};
