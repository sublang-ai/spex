// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-97, guards-99), DR-268: one guard's report as
 * data, for a program to read where a person reads its block. Every
 * key is named here and nothing of the report's own types is passed
 * on whole, so that a field added there does not become part of the
 * form. What a program acts on is a word, a number, a name or a
 * sequence of steps; `text` is what the block prints, in the words of
 * `report.ts`. A key taken away or given another meaning is a new
 * `format`. This file writes nothing: `commands.ts` has the text
 * written.
 */

import type { Comparison, Shown } from "./checks.js";
import { causeWords, effectWords } from "./report.js";
import type { Call } from "./types.js";
import { passes, type Cause, type Checked, type Dispute, type FaultCheck, type Finding, type GuardReport, type OnCode } from "./verify.js";

/** The number of the form. */
export const FORMAT = 1;

/** A step's event with its params. */
function eventOf(call: Call): object {
  return { event: call.event, params: call.params };
}

/** A step, its effect null where the report prints none: it prints
 * none for a step whose event has no effect field either. */
function stepOf(step: Shown): object {
  return { ...eventOf(step.call), effect: step.effect === "" ? null : step.effect };
}

/** An effect a line of the report is about, `{}` for one with no field. */
function effectOf(effect: string | null): string | null {
  return effect === null ? null : effectWords(effect);
}

function findingOf(found: Finding | null): object | null {
  if (found === null) return null;
  return {
    sequence: found.name,
    case: found.case === null ? null : { kind: found.case.kind, label: found.case.label },
    at: found.at,
    earlier: found.earlier,
    steps: found.steps.map(stepOf),
    last: eventOf(found.last),
    model: effectOf(found.model),
    gave: effectWords(found.gave),
    disputed: found.by !== null,
  };
}

function disputeOf(shown: Dispute): object {
  return {
    earlier: shown.earlier,
    steps: shown.steps.map(stepOf),
    last: eventOf(shown.last),
    gave: effectWords(shown.gave),
    answers: shown.answers.map((one) => ({ translation: one.translation, said: one.said, model: effectOf(one.model) })),
  };
}

/** What a cause is, before its words, and the keys of its kind. */
function causeKeys(found: Cause): { kind: string } & Record<string, unknown> {
  switch (found.kind) {
    case "cases":
      return { kind: "cases-failed" };
    case "differ":
      return { kind: "translations-differ" };
    case "not compared":
      return { kind: "tlc-halted", during: "comparison" };
    case "stopped":
      return { kind: "tlc-halted", during: found.during ?? "cases" };
    case "never applied":
      return { kind: "rule-applies-at-no-step" };
    case "binding":
    case "timeout":
    case "said":
      return found.what;
    case "outside":
      return { kind: "outside-file", file: found.file };
    case "not repeated":
      return {
        kind: "not-repeated",
        steps: found.steps.map(stepOf),
        last: eventOf(found.last),
        first: effectWords(found.gave),
        again: effectWords(found.other),
      };
    case "judged differently":
      return { kind: "judged-differently", dispute: disputeOf(found.shown) };
    case "proofs":
      return { kind: "proofs-not-accepted" };
  }
}

function causeOf(found: Cause): object {
  const { kind, ...keys } = causeKeys(found);
  return { kind, text: causeWords(found), ...keys };
}

function comparisonOf(compared: Comparison | null): object {
  if (compared === null) return { kind: "one-translation" };
  if (compared.kind === "agreement") return { kind: "agreement" };
  if (compared.kind === "not compared") return { kind: "not-compared" };
  return {
    kind: "differ",
    about: compared.about,
    steps: compared.steps.map(stepOf),
    last: eventOf(compared.last),
    effect: effectOf(compared.effect),
    model: effectOf(compared.model),
    answers: compared.answers.map((one) => ({
      translation: one.translation,
      answer: compared.about === "effect" ? effectWords(one.answer) : one.answer,
    })),
  };
}

function modelOf(model: Checked["model"]): object | null {
  if (model === null) return null;
  if (model.kind === "checked") return { kind: "checked" };
  if (model.kind === "not checked") return { kind: "not-checked" };
  return { kind: "broken", steps: model.steps.map(stepOf), last: eventOf(model.last), effect: effectWords(model.effect) };
}

function proofsOf(proofs: Checked["proofs"]): object | null {
  switch (proofs.kind) {
    case "not run again":
      return null;
    case "accepted":
      return { kind: "accepted" };
    case "not accepted":
      return { kind: "not-accepted", text: proofs.reason };
    case "not checked":
      return { kind: "not-checked", text: proofs.cause };
  }
}

function judgedOf(judged: OnCode["judged"]): object {
  return { runs: judged.runs, halted: judged.halted };
}

function codeOf(code: OnCode | null): object | null {
  if (code === null) return null;
  const { counts, tests } = code;
  return {
    module:
      code.kind === "probes"
        ? null
        : {
            steps: code.steps,
            tested: code.tested,
            same: code.same,
            forbidden: code.forbidden,
            differs: code.differs,
            notReached: code.notReached,
            notJudged: code.notJudged,
          },
    cases: { permitted: code.cases, caused: code.casesCaused, asStated: code.casesAsStated },
    tests: tests === null ? null : { sequences: tests.sequences, whole: tests.whole },
    records: {
      count: counts.records,
      sequences: counts.sequences,
      matched: counts.matched,
      forbidden: counts.forbidden,
      differs: counts.differs,
      notJudged: counts.notJudged,
      applied: counts.applied,
      reached: counts.reached,
      steps: counts.steps,
      beyond: counts.beyond,
      disputed: counts.by !== null,
    },
    judged: judgedOf(code.judged),
    violation: findingOf(code.violation),
    difference: findingOf(code.difference),
    failed: code.failed.map((one) => ({
      case: one.case,
      step: one.step,
      field: one.field,
      stated: one.stated,
      observed: one.observed,
      sequence: one.name,
    })),
  };
}

/** One kept fault. TLC judged none of its records where no run of it
 * was made on them, whether or not its copy was. */
function faultOf(fault: FaultCheck): object {
  const judged = fault.judged === undefined || fault.judged.runs === 0 ? null : judgedOf(fault.judged);
  if (fault.caught !== null) return { name: fault.name, outcome: "caught", caught: findingOf(fault.caught), judged };
  const { kind, ...keys } = fault.why;
  return {
    name: fault.name,
    outcome: fault.tried ? "not-caught" : "not-tried",
    reason: { kind, text: fault.reason ?? "", ...keys, ...(fault.dispute == null ? {} : { dispute: disputeOf(fault.dispute) }) },
    judged,
  };
}

function checkedOf(report: Checked): object {
  const { notRunAgain, cases } = report;
  // A cause that does not say which run was stopped is the cases'.
  const stopped = report.causes.some((cause) => cause.kind === "stopped" && cause.during === undefined);
  return {
    result: report.result,
    reasons: report.reasons,
    causes: report.causes.map(causeOf),
    judging: report.judging,
    cases: notRunAgain
      ? null
      : {
          kind: stopped ? "not-checked" : cases.failures.length > 0 ? "failed" : "checked",
          failures: cases.failures.map((one) => ({ case: one.case, kind: one.kind, translation: one.translation, text: one.found })),
        },
    comparison: notRunAgain ? null : comparisonOf(report.compared),
    model: notRunAgain ? null : modelOf(report.model),
    proofs: proofsOf(report.proofs),
    code: codeOf(report.code),
    faults: report.faultsNotRunAgain ? null : report.faults.map(faultOf),
    forbidden: report.forbidden.map((one) => ({
      case: one.label,
      onCode: one.onCode,
      // Nothing was found out here about faults the record holds.
      by: report.faultsNotRunAgain ? null : one.by.map(({ fault, sequence }) => ({ fault, sequence })),
    })),
  };
}

/** What follows the verdict: a guard that cannot be checked has its
 * causes alone, one an agent's command left not checked further that
 * cause (guards-65), and any other what each check found. */
function factsOf(report: GuardReport): object {
  if ("cannot" in report) {
    return { result: null, cannot: report.cannot.map((one) => ({ text: one.cause, note: one.note, steps: one.steps.map(stepOf) })) };
  }
  if ("inconclusive" in report) {
    return { result: "Inconclusive", reasons: ["the result is Inconclusive"], causes: [{ kind: "agent", text: report.inconclusive }] };
  }
  return checkedOf(report);
}

/** The text of a guard's report file, `spex` being this CLI's version. */
export function reportFile(report: GuardReport, spex: string): string {
  const facts = { format: FORMAT, spex, guard: report.name, passes: passes(report), ...factsOf(report) };
  return `${JSON.stringify(facts, null, 2)}\n`;
}
