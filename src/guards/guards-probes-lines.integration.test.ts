// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-58), DR-244: `spex verify` on the second
 * guard of `guards-probes-fixture.test.ts` with tests that write,
 * beside the two permitted cases, a line that is no line of the
 * binding, one in each run: a failing binding with the file, the line
 * and the cause, the other sequences judged. The other rows are in
 * `guards-probes-lines-more.integration.test.ts`.
 */

import { describe } from "node:test";
import { useFixture } from "./guards-fixture.test.js";
import { refusedRows, type RefusedRow } from "./guards-probes-fixture.test.js";

useFixture();

const ROWS: RefusedRow[] = [
  { line: "a line of plain text", bad: "panic: runtime error\n", cause: "it is no JSON", placed: false },
  { line: "a key too many", bad: { spex: "record", seq: "3", n: 2, event: "take", params: { who: "bob" }, effect: { granted: false, holder: "ann", waiting: ["bob"] }, note: "x" }, cause: 'unknown key "note"', placed: true },
  { line: "an unknown event", bad: { spex: "record", seq: "3", n: 2, event: "grab", params: { who: "bob" } }, cause: 'the binding declares no event "grab"', placed: true },
  { line: "an event named constructor", bad: { spex: "record", seq: "3", n: 2, event: "constructor" }, cause: 'the binding declares no event "constructor"', placed: true },
  { line: "a field too many", bad: { spex: "record", seq: "3", n: 2, event: "take", params: { who: "bob" }, effect: { granted: false, holder: "ann", waiting: ["bob"], color: "red" } }, cause: "event take: effect: 'color' is not declared", placed: true },
];

describe("spex verify: a probe that writes what is no line of the binding", { concurrency: 3 }, () => {
  refusedRows(ROWS);
});
