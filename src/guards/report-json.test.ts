// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-97), DR-268: a guard's report as data, from
 * reports made up here, so that each kind of a cause and of a kept
 * fault's reason is met. What a run finds is in
 * `report-json.integration.test.ts`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { reportFile } from "./report-json.js";
import type { Cause, Checked, Dispute, FaultCheck, Finding, GuardReport, OnCode, What } from "./verify.js";

const TAKE = { event: "take", params: { who: "ann" } };
const RESET = { event: "reset", params: {} };
const TAKEN = "granted=true holder=ann waiting={}";

function finding(more: Partial<Finding> = {}): Finding {
  return {
    sequence: null, name: "the module, step 3 of the model", case: null, at: 2, earlier: 0,
    steps: [{ call: TAKE, effect: TAKEN }], last: RESET, model: "", gave: "", by: null, ...more,
  };
}

const FOUND = {
  sequence: "the module, step 3 of the model", case: null, at: 2, earlier: 0,
  steps: [{ ...TAKE, effect: TAKEN }], last: RESET, model: "{}", gave: "{}", disputed: false,
};

const DISPUTE: Dispute = {
  earlier: 4,
  steps: [{ call: RESET, effect: "" }],
  last: TAKE,
  gave: TAKEN,
  answers: [
    { translation: "a", said: "matched", model: null },
    { translation: "b", said: "differs", model: "" },
    { translation: "c", said: "not legal", model: null },
  ],
};

const DISPUTED = {
  earlier: 4,
  steps: [{ ...RESET, effect: null }],
  last: TAKE,
  gave: TAKEN,
  answers: [
    { translation: "a", said: "matched", model: null },
    { translation: "b", said: "differs", model: "{}" },
    { translation: "c", said: "not legal", model: null },
  ],
};

function onCode(more: Partial<OnCode> = {}): OnCode {
  return {
    kind: "module", steps: 5, tested: 5, same: 1, forbidden: 1, differs: 1, notReached: 1, notJudged: 1,
    cases: 2, casesCaused: 2, casesAsStated: 1, tests: null,
    counts: { records: 9, sequences: 3, matched: 5, forbidden: 1, differs: 1, notJudged: 2, applied: 4, reached: 2, steps: 5, beyond: 0, by: null },
    judged: { runs: 1, halted: null }, violation: null, difference: null, failed: [], ...more,
  };
}

function checked(more: Partial<Checked> = {}): Checked {
  return {
    name: "lock-9", behavior: "lock-3", statement: "It stays.", agent: null,
    approval: { approved: true, recorded: true, changed: [], added: [], gone: [], unreadable: null },
    record: { unreadable: null, wrote: null, recheckProofs: false },
    notRunAgain: false, faultsNotRunAgain: false,
    cases: { count: 1, permitted: 1, forbidden: 0, translations: ["a", "b"], failures: [] },
    compared: { kind: "agreement" }, judging: "a",
    model: { kind: "checked", states: 1, steps: 1, applied: 1, collision: null },
    proofs: { kind: "accepted", translations: ["a", "b"] },
    code: onCode(), notValidated: null, result: "Rule proved, code validated", causes: [], assumes: [],
    versions: { spex: "0.0.0", node: "22", tlc: null, pinned: true, java: "21", proof: null },
    revision: "no Git revision", digest: null, copiedCode: null, faultsLoaded: null, limits: { seconds: 60 },
    faults: [], forbidden: [], reasons: [], brought: null, established: true, ...more,
  };
}

type Facts = Record<string, unknown>;

function facts(report: GuardReport): Facts {
  const text = reportFile(report, "1.2.3");
  const read = JSON.parse(text) as Facts;
  assert.equal(text, `${JSON.stringify(read, null, 2)}\n`, "an indent of two spaces and a newline at the end");
  return read;
}

/** The one cause of a report with `cause` alone. */
const cause = (found: Cause): unknown => (facts(checked({ causes: [found] })).causes as unknown[])[0];

/** A kept fault not caught for `why`, as the file has it. */
function reason(why: What, more: Partial<FaultCheck> = {}): Facts {
  const fault = { name: "f", tried: true, caught: null, reason: "said so", why, reproduced: [], ...more } as FaultCheck;
  return (facts(checked({ faults: [fault] })).faults as Facts[])[0];
}

describe("a guard's report as data", () => {
  it("a guard that cannot be checked has its causes and no key after them", () => {
    assert.deepEqual(
      facts({ name: "lock-9", cannot: [{ cause: "a.tla: no", note: "TLC met it", steps: [{ call: TAKE, effect: TAKEN }, { call: RESET, effect: null }] }] }),
      {
        format: 1, spex: "1.2.3", guard: "lock-9", passes: false, result: null,
        cannot: [{ text: "a.tla: no", note: "TLC met it", steps: [{ ...TAKE, effect: TAKEN }, { ...RESET, effect: null }] }],
      },
    );
  });

  it("a guard an agent's command left not checked further has that cause and no key after it", () => {
    const agent = { kind: "not revised" } as const;
    assert.deepEqual(facts({ name: "lock-9", behavior: "lock-3", statement: "It stays.", agent, inconclusive: "the agent changed code" }), {
      format: 1, spex: "1.2.3", guard: "lock-9", passes: false, result: "Inconclusive", reasons: ["the result is Inconclusive"],
      causes: [{ kind: "agent", text: "the agent changed code" }],
    });
  });

  it("a guard checked further has every key but `cannot`, in the order the item gives", () => {
    const read = facts(checked());
    assert.deepEqual(Object.keys(read), [
      "format", "spex", "guard", "passes", "result", "reasons", "causes", "judging",
      "cases", "comparison", "model", "proofs", "code", "faults", "forbidden",
    ]);
    assert.deepEqual(Object.keys(read.code as Facts), ["module", "cases", "tests", "records", "judged", "violation", "difference", "failed"]);
    assert.equal(read.passes, true);
    assert.equal(facts(checked({ reasons: ["not approved"] })).passes, false);
  });

  it("each kind of cause has its words and the keys of its kind", () => {
    const steps = [{ call: TAKE, effect: TAKEN }];
    const cases: [Cause, unknown][] = [
      [{ kind: "cases" }, { kind: "cases-failed", text: "the check of cases without the code failed" }],
      [{ kind: "differ" }, { kind: "translations-differ", text: "the translations differ" }],
      [{ kind: "not compared", cause: "stopped" }, { kind: "tlc-halted", text: "the translations were not compared: stopped", during: "comparison" }],
      [{ kind: "stopped", cause: "stopped" }, { kind: "tlc-halted", text: "a timeout: stopped", during: "cases" }],
      ...(["model", "steps", "records"] as const).map((during): [Cause, unknown] => [
        { kind: "stopped", cause: "stopped", during },
        { kind: "tlc-halted", text: "a timeout: stopped", during },
      ]),
      [{ kind: "never applied" }, { kind: "rule-applies-at-no-step", text: "the rule applied at no step of the model" }],
      [{ kind: "binding", cause: "no copy", what: { kind: "binding-failed" } }, { kind: "binding-failed", text: "a failing binding: no copy" }],
      ...(["not-started", "signal"] as const).map((ended): [Cause, unknown] => [
        { kind: "binding", cause: "no", what: { kind: "command-failed", command: 2, ended } },
        { kind: "command-failed", text: "a failing binding: no", command: 2, ended },
      ]),
      [
        { kind: "binding", cause: "no", what: { kind: "command-failed", command: 1, ended: "status", status: 3 } },
        { kind: "command-failed", text: "a failing binding: no", command: 1, ended: "status", status: 3 },
      ],
      [
        { kind: "timeout", seconds: 9, what: { kind: "command-failed", command: 1, ended: "timeout" } },
        { kind: "command-failed", text: "a timeout: not done after 9 seconds", command: 1, ended: "timeout" },
      ],
      [
        { kind: "timeout", seconds: 1, what: { kind: "module-failed", ended: "timeout" } },
        { kind: "module-failed", text: "a timeout: not done after 1 second", ended: "timeout" },
      ],
      [{ kind: "binding", cause: "no", what: { kind: "module-failed", ended: "error" } }, { kind: "module-failed", text: "a failing binding: no", ended: "error" }],
      [
        { kind: "said", text: "the tests ended with status 1", what: { kind: "tests-failed", ended: "status", status: 1 } },
        { kind: "tests-failed", text: "the tests ended with status 1", ended: "status", status: 1 },
      ],
      ...(["tests-left-processes", "sequence-not-whole", "case-not-seen", "rule-applied-at-no-record"] as const).map((kind): [Cause, unknown] => [
        { kind: "said", text: "said so", what: { kind } },
        { kind, text: "said so" },
      ]),
      [{ kind: "said", text: "out of memory", what: { kind: "tlc-halted", during: "records" } }, { kind: "tlc-halted", text: "out of memory", during: "records" }],
      [{ kind: "outside", file: "src/a.mjs" }, { kind: "outside-file", text: "a project file loaded from outside the copy: src/a.mjs", file: "src/a.mjs" }],
      [
        { kind: "not repeated", steps, last: RESET, gave: "", other: "x=1" },
        {
          kind: "not-repeated", text: "a sequence did not repeat: caused again, its last step gave another effect",
          steps: [{ ...TAKE, effect: TAKEN }], last: RESET, first: "{}", again: "x=1",
        },
      ],
      [{ kind: "judged differently", text: "judged differently", shown: DISPUTE }, { kind: "judged-differently", text: "judged differently", dispute: DISPUTED }],
      [{ kind: "proofs", reason: "no proof" }, { kind: "proofs-not-accepted", text: "the proofs were not accepted: no proof" }],
    ];
    for (const [found, expected] of cases) assert.deepEqual(cause(found), expected);
  });

  it("each kind of reason has its words and the keys of its kind, and an outcome", () => {
    const kinds: What[] = [
      { kind: "binding-failed" }, { kind: "patch-does-not-apply" }, { kind: "patch-changes-nothing" }, { kind: "also-on-the-code" },
      { kind: "command-failed", command: 1, ended: "timeout" }, { kind: "module-failed", ended: "status", status: 0 },
      { kind: "tests-failed", ended: "not-started" }, { kind: "outside-file", file: "src/a.mjs" }, { kind: "tlc-halted", during: "records" },
      { kind: "nothing-forbidden", unit: "steps", count: 52, differing: 1 }, { kind: "nothing-forbidden", unit: "records", count: 9, differing: 0 },
    ];
    for (const why of kinds) {
      assert.deepEqual(reason(why), { name: "f", outcome: "not-caught", reason: { ...why, text: "said so" }, judged: null });
    }
    assert.deepEqual(reason({ kind: "not-validated" }, { tried: false }), {
      name: "f", outcome: "not-tried", reason: { kind: "not-validated", text: "said so" }, judged: null,
    });
    assert.deepEqual(reason({ kind: "judged-differently" }, { dispute: DISPUTE, judged: { runs: 2, halted: null } }), {
      name: "f", outcome: "not-caught", reason: { kind: "judged-differently", text: "said so", dispute: DISPUTED }, judged: { runs: 2, halted: null },
    });
    // No run of TLC was given a record of its copy.
    assert.equal(reason({ kind: "binding-failed" }, { judged: { runs: 0, halted: null } }).judged, null);
  });

  it("a kept fault caught has its finding, and how the judging of its copy ended", () => {
    const fault: FaultCheck = { name: "f", tried: true, caught: finding(), reason: null, judged: { runs: 2, halted: "memory" }, reproduced: [] };
    assert.deepEqual(facts(checked({ faults: [fault] })).faults, [{ name: "f", outcome: "caught", caught: FOUND, judged: { runs: 2, halted: "memory" } }]);
  });

  it("the checks without the code have the kind each ended in", () => {
    const failure = { case: null, kind: null, translation: "b", found: "translation b: no" };
    const failed = facts(checked({ cases: { count: 1, permitted: 1, forbidden: 0, translations: ["a", "b"], failures: [failure] } }));
    assert.deepEqual(failed.cases, { kind: "failed", failures: [{ case: null, kind: null, translation: "b", text: "translation b: no" }] });
    // The run on the cases alone is stopped with no word of which it was.
    const stopped = (during?: "model" | "steps" | "records"): unknown =>
      facts(checked({ causes: [{ kind: "stopped", cause: "stopped", ...(during === undefined ? {} : { during }) }] })).cases;
    assert.deepEqual(stopped(), { kind: "not-checked", failures: [] });
    assert.deepEqual(stopped("model"), { kind: "checked", failures: [] });

    assert.deepEqual(facts(checked({ compared: null })).comparison, { kind: "one-translation" });
    assert.deepEqual(facts(checked({ compared: { kind: "not compared", cause: "stopped" } })).comparison, { kind: "not-compared" });
    const steps = [{ call: TAKE, effect: TAKEN }];
    const differ = { kind: "differ", steps, last: RESET } as const;
    const seen = { kind: "differ", steps: [{ ...TAKE, effect: TAKEN }], last: RESET };
    // An answer on an effect is one, `{}` where it has no field; any other is a word.
    assert.deepEqual(
      facts(checked({ compared: { ...differ, about: "effect", effect: null, model: null, answers: [{ translation: "a", answer: "" }] } })).comparison,
      { ...seen, about: "effect", effect: null, model: null, answers: [{ translation: "a", answer: "{}" }] },
    );
    assert.deepEqual(
      facts(checked({ compared: { ...differ, about: "forbidden", effect: "x=1", model: "", answers: [{ translation: "a", answer: "yes" }] } })).comparison,
      { ...seen, about: "forbidden", effect: "x=1", model: "{}", answers: [{ translation: "a", answer: "yes" }] },
    );

    assert.deepEqual(facts(checked({ model: { kind: "not checked", cause: "stopped" } })).model, { kind: "not-checked" });
    assert.deepEqual(facts(checked({ model: { kind: "broken", steps, last: RESET, effect: "" } })).model, {
      kind: "broken", steps: [{ ...TAKE, effect: TAKEN }], last: RESET, effect: "{}",
    });
    assert.deepEqual(facts(checked({ proofs: { kind: "not accepted", reason: "no proof" } })).proofs, { kind: "not-accepted", text: "no proof" });
    assert.deepEqual(facts(checked({ proofs: { kind: "not checked", cause: "the model was not checked" } })).proofs, { kind: "not-checked", text: "the model was not checked" });
  });

  it("what the check record holds is null", () => {
    const read = facts(checked({
      notRunAgain: true, faultsNotRunAgain: true, compared: null, proofs: { kind: "not run again" },
      forbidden: [{ label: "x", onCode: null, by: [] }],
    }));
    for (const key of ["cases", "comparison", "model", "proofs", "faults"]) assert.equal(read[key], null, key);
    assert.deepEqual(read.forbidden, [{ case: "x", onCode: null, by: null }], "not that no kept fault reproduced it");
    assert.ok(read.code !== null);
  });

  it("what the code did: a param keeps its type, a failed field its sequence's name, and another translation's answer is told", () => {
    const last = { event: "put", params: { who: null, count: 1, name: "1", among: ["ann", "bob"], now: false } };
    const violation = finding({
      sequence: '"a test" (1.jsonl, seq "1")', name: '"a test" (1.jsonl, seq "1")', last, by: "a",
      case: { kind: "permitted", label: "a case" }, model: null, earlier: 7, at: 9,
    });
    const code = onCode({
      kind: "probes", tests: { sequences: 3, whole: 2 }, violation, judged: { runs: 3, halted: "timeout" },
      counts: { ...onCode().counts, by: "a" },
      failed: [{ case: "a case", step: 1, field: "granted", stated: false, observed: null, sequence: null, name: "the module, the permitted case \"a case\"" }],
    });
    assert.deepEqual(facts(checked({ code })).code, {
      module: null,
      cases: { permitted: 2, caused: 2, asStated: 1 },
      tests: { sequences: 3, whole: 2 },
      records: { count: 9, sequences: 3, matched: 5, forbidden: 1, differs: 1, notJudged: 2, applied: 4, reached: 2, steps: 5, beyond: 0, disputed: true },
      judged: { runs: 3, halted: "timeout" },
      violation: {
        ...FOUND, sequence: '"a test" (1.jsonl, seq "1")', case: { kind: "permitted", label: "a case" }, at: 9, earlier: 7, last, model: null, disputed: true,
      },
      difference: null,
      failed: [{ case: "a case", step: 1, field: "granted", stated: false, observed: null, sequence: "the module, the permitted case \"a case\"" }],
    });
    assert.equal(facts(checked({ code: null })).code, null);
  });

  it("a forbidden case has what showed it on the code or reproduced it", () => {
    const by = [{ fault: "f", sequence: "one" }];
    assert.deepEqual(facts(checked({ forbidden: [{ label: "x", onCode: "two", by: [] }, { label: "y", onCode: null, by }] })).forbidden, [
      { case: "x", onCode: "two", by: [] },
      { case: "y", onCode: null, by },
    ]);
  });
});
