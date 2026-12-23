// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-16, guards-26, guards-27), DR-252: every
 * word `spex verify` and `spex approve` print. Reports go to standard
 * output and a refusal's cause to standard error. Nothing else in the
 * guards code prints but `progress.ts`, whose line is taken away first.
 */

import { misuse } from "../commands/run.js";
import { itemLabel, type ApprovalState } from "./approval.js";
import { seconds, type Cannot, type Comparison, type Shown } from "./checks.js";
import type { Guard } from "./files.js";
import { clearProgress } from "./progress.js";
import { TLC_PIN } from "./tlc.js";
import { markedText, sameWords, wrapText } from "./marked.js";
import { byText, showFields, showValue, type Call, type Fields } from "./types.js";
import type { Cause, Checked, Dispute, Finding, GuardReport, OnCode } from "./verify.js";

/** The widest a wrapped line may be. */
const WIDTH = 100;

/** Print lines on standard output. */
function out(lines: readonly string[]): void {
  clearProgress();
  process.stdout.write(`${lines.join("\n")}\n`);
}

/** Print a refusal's cause on standard error. */
export function refuse(command: string, cause: string): void {
  clearProgress();
  process.stderr.write(`spex ${command}: ${cause}\n`);
}

/** Print a refusal of how a command was called: the cause and the
 * command's usage line. */
export function refuseUse(command: string, cause: string): void {
  refuse(command, misuse(command, cause).message);
}

/** `text` in lines no wider than the limit, each after `indent`. */
function wrap(text: string, indent: string): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter((part) => part !== "")) {
    if (line !== "" && indent.length + line.length + 1 + word.length > WIDTH) {
      lines.push(indent + line);
      line = word;
    } else {
      line = line === "" ? word : `${line} ${word}`;
    }
  }
  if (line !== "") lines.push(indent + line);
  return lines;
}

// ---------------------------------------------------------------
// Steps
// ---------------------------------------------------------------

/** `<count> <word>`, the word in the singular after a count of one:
 * `1 state`, `2 states`. */
function counted(count: number, word: string): string {
  return `${count} ${count === 1 ? word : `${word}s`}`;
}

/** An event with its params: `use user=ann`. */
function callWords(call: Call): string {
  return Object.keys(call.params).length === 0 ? call.event : `${call.event} ${showFields(call.params)}`;
}

/** One step: its number, its event, each param, then `->` and the
 * effect, where one is shown and has a field. */
function stepLine(number: number, call: Call, effect: string | null): string {
  return `${number}. ${callWords(call)}${effect === null || effect === "" ? "" : ` -> ${effect}`}`;
}

/** An effect on one line; `{}` for an effect with no field. */
export function effectWords(effect: string): string {
  return effect === "" ? "{}" : effect;
}

/** The lines of a sequence, each step numbered from `from`, 1 where
 * it is not given, with `note` under the last one, three spaces deeper
 * than the step. */
function sequenceLines(steps: readonly Shown[], indent: string, note: readonly string[] = [], from = 1): string[] {
  const lines = steps.map((step, index) => indent + stepLine(from + index, step.call, step.effect));
  for (const line of note) lines.push(`${indent}   ${line}`);
  return lines;
}

/** A finding's sequence: the records before it, the nearest under the
 * count of the others, its own record, then the model's effect, the
 * code's and what the rule says of it; where the model does not find
 * the event legal, that, and the code's effect alone. */
function findingLines(found: Finding, indent: string, forbidden: boolean): string[] {
  const lines =
    found.earlier === 0 ? [] : [`${indent}(${counted(found.earlier, "earlier record")}, each matched)`];
  const note =
    found.model === null
      ? ["the model does not find the event legal here", `the code gave   ${effectWords(found.gave)}`]
      : [
          `${found.by === null ? "the model" : `the model of translation ${found.by}`} gives ${effectWords(found.model)}`,
          `the code gave   ${effectWords(found.gave)}`,
          forbidden ? "forbidden by the rule" : "not forbidden by the rule",
        ];
  return [...lines, ...sequenceLines([...found.steps, { call: found.last, effect: null }], indent, note, found.earlier + 1)];
}

/** A sequence the translations judge differently (guards-61): the
 * records all matched, the record at which they part with the effect
 * the code gave, and under it what each translation says of it. */
function disputeLines(shown: Dispute, indent: string): string[] {
  const lines = shown.earlier === 0 ? [] : [`${indent}(${counted(shown.earlier, "earlier record")}, each matched)`];
  const note = [
    `the code gave   ${effectWords(shown.gave)}`,
    ...shown.answers.map((one) => {
      if (one.said === "matched") return `${one.translation}: the model's effect`;
      if (one.said === "not legal") return `${one.translation}: its model does not find the event legal here`;
      const words = one.said === "forbidden" ? "forbidden by the rule" : "not the model's";
      return `${one.translation}: ${words}, its model giving ${effectWords(one.model ?? "")}`;
    }),
  ];
  return [...lines, ...sequenceLines([...shown.steps, { call: shown.last, effect: null }], indent, note, shown.earlier + 1)];
}

/** Where a finding was met: the number of its record in a sequence of
 * the tests, or of its step in the sequence shown under it or in a
 * case, permitted or forbidden, the module caused. */
function metWords(found: Finding): string {
  if (found.sequence !== null) return `at record ${found.at} of the sequence ${found.sequence}`;
  const step = `at step ${found.at} of`;
  return found.case === null ? `${step} this sequence` : `${step} the ${caseWords(found.case.kind, found.case.label)}`;
}

// ---------------------------------------------------------------
// One guard's block (guards-26)
// ---------------------------------------------------------------

function approvalLines(name: string, approval: Checked["approval"]): string[] {
  if (approval.approved) return ["  Approval: approved"];
  const said = approval.wrote
    ? "the agent wrote the approval record"
    : approval.unreadable ?? (approval.recorded ? changes(approval).join("; ") : "no approval record");
  return [`  Approval: not approved — ${said}`, `    The person reviewing the rule and cases can run spex approve ${name} if they agree.`];
}

/** What the block says of the check record, directly after the
 * approval's lines: that it could not be read (guards-62), and that it
 * was written, removed or could not be written (guards-76). */
function recordLines(name: string, record: Checked["record"]): string[] {
  const path = `guards/${name}/checked.json`;
  const lines: string[] = [];
  if (record.unreadable !== null) lines.push(`  Check record: cannot be read — ${path}: ${record.unreadable}`);
  const wrote = record.wrote;
  if (record.recheckProofs && (wrote?.kind === "written" || wrote?.kind === "removed")) {
    lines.push(`  Check record: ${wrote.kind} — ${path}. The previous record covered this model. Review why the proofs were not accepted and rerun spex verify --full ${name} before committing.`);
  } else if (wrote?.kind === "written") lines.push(`  Check record: written, commit ${path}`);
  else if (wrote?.kind === "removed") lines.push(`  Check record: removed, commit the removal of ${path}`);
  else if (wrote?.kind === "not written") lines.push(`  Check record: not written — ${wrote.cause}`);
  return lines;
}

/** What the block says of bringing the guard in step,
 * after the sentence (guards-63, guards-70). */
function agentLines(agent: Checked["agent"]): string[] {
  if (agent === null) return [];
  switch (agent.kind) {
    case "not revised":
      return ["  Not brought in step: --revise is not given."];
    case "again":
      return ["  Not brought in step again: the change already revises the guard."];
    case "command":
      return agent.brought.revised.length === 0
        ? ["  Brought in step: nothing revised."]
        : ["  Revised by the agent:", ...agent.brought.revised.map((path) => `    ${path}`)];
  }
}

/** The checks without the code: the four lines on the cases, the
 * translations, the model and the proofs, or, where they are taken
 * from the check record, the one line that says so (guards-63). */
function withoutCodeLines(report: Checked): string[] {
  if (report.notRunAgain) return ["  Not run again: the model check and the proofs, as the check record holds them."];
  return [
    ...casesLines(report),
    ...comparedLines(report.compared, report.cases.translations),
    ...modelLines(report),
    ...proofsLines(report),
  ];
}

/** `changed: …`, `added: …` and `gone: …`, each where it has a label. */
function changes(approval: ApprovalState): string[] {
  const said: string[] = [];
  if (approval.changed.length > 0) said.push(`changed: ${approval.changed.join(", ")}`);
  if (approval.added.length > 0) said.push(`added: ${approval.added.join(", ")}`);
  if (approval.gone.length > 0) said.push(`gone: ${approval.gone.join(", ")}`);
  return said;
}

/** A case by its kind and its label, the label in quotes so that its
 * plain words do not read on into the line: `permitted case "…"`. */
function caseWords(kind: string | null, label: string): string {
  return `${kind === null ? "" : `${kind} `}case "${label}"`;
}

/** The check of cases without the code (guards-20): that every
 * translation allows each permitted case and forbids each forbidden
 * case, or each failure with its case, its translation and its step. */
function casesLines(report: Checked): string[] {
  const { cases } = report;
  const opening = "  Cases, without the code:";
  const translations = cases.translations.length;
  const stopped = report.causes.find((cause) => cause.kind === "stopped" && cause.during === undefined);
  if (stopped?.kind === "stopped") return [`${opening} not checked — ${stopped.cause}`];
  if (cases.failures.length === 0) {
    const who = translations === 1 ? "the translation" : `each of ${translations} translations`;
    return [
      `${opening} ${who} allows the ${counted(cases.permitted, "permitted case")} and forbids the ${counted(
        cases.forbidden,
        "forbidden case",
      )}`,
    ];
  }
  return [
    `${opening} ${counted(cases.count, "case")}, ${counted(translations, "translation")}, ${counted(
      cases.failures.length,
      "failure",
    )}`,
    ...cases.failures.map((failure) =>
      failure.case === null
        ? `    ${failure.found}`
        : `    ${caseWords(failure.kind, failure.case)}, translation ${failure.translation}: ${failure.found}`,
    ),
  ];
}

/** Under a distinguishing sequence: that it was not run on the code,
 * and, where it has steps before the one asked about, what their
 * effects are. Each answer to the question is a translation's own. */
function notRun(earlier: number): string {
  return earlier === 0
    ? "not run on the code"
    : "not run on the code: the effects of the earlier steps are the model's, on which the translations agree";
}

/** How the translations compare. A guard with one has nothing to
 * compare it with. A difference is the distinguishing sequence and
 * the one question its last step puts, with each translation's answer. */
function comparedLines(compared: Comparison | null, names: readonly string[]): string[] {
  const opening = `  Translations against each other: ${counted(names.length, "translation")}`;
  if (compared === null) return [`${opening}, nothing to compare it with`];
  if (compared.kind === "agreement") return [`${opening}, in agreement at every step TLC reached`];
  if (compared.kind === "not compared") return [`${opening}, not compared — ${compared.cause}`];
  const last = compared.steps.length + 1;
  const said = compared.answers.map((answer) => `${answer.translation}: ${answer.answer}`).join(", ");
  const question: string[] = {
    legal: [`is step ${last} legal? ${said}`],
    applies: [`does the rule apply at step ${last}? ${said}`],
    effect: [
      `what does step ${last} give?`,
      ...compared.answers.map((answer) => `  ${answer.translation}: ${effectWords(answer.answer)}`),
    ],
    // The model's effect at that step, on which the translations
    // agree, tells whether the effect asked about is the model's.
    forbidden: [
      `is this effect forbidden at step ${last}? ${effectWords(compared.effect ?? "")}`,
      `  ${said}`,
      compared.model === compared.effect ? "the model gives this effect" : `the model gives ${effectWords(compared.model ?? "")}`,
    ],
  }[compared.about];
  return [
    `${opening}, they differ at step ${last} of this sequence`,
    ...sequenceLines([...compared.steps, { call: compared.last, effect: null }], "    ", [
      ...question,
      notRun(compared.steps.length),
    ]),
  ];
}

/** What TLC found on the model (guards-38). */
function modelLines(report: Checked): string[] {
  const { model } = report;
  const tlc = `TLC ${report.versions.tlc ?? TLC_PIN.version}`;
  const opening = "  On the model:";
  if (model === null) return [];
  if (model.kind === "not checked") return [`${opening} not checked — ${model.cause}`];
  if (model.kind === "broken") {
    return [
      `${opening} Rule broken on the model — ${tlc} found it at step ${model.steps.length + 1} of this sequence, in the model of translation ${report.judging}`,
      ...sequenceLines([...model.steps, { call: model.last, effect: null }], "    ", [
        `the model gives ${effectWords(model.effect)}`,
        "forbidden by the rule",
      ]),
    ];
  }
  const lines = [
    `${opening} ${tlc} checked every state the model of translation ${report.judging} reaches: ${counted(
      model.states,
      "state",
    )}, ${counted(model.steps, "step")}; the rule applied at ${counted(model.applied, "step")}`,
  ];
  if (model.collision !== null) {
    lines.push(`    TLC's own estimate of the chance it missed a state: ${model.collision}`);
  }
  return lines;
}

/** And-joined names: `b`, `b and c`, `b, c and d`. */
function joined(names: readonly string[]): string {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** How the proofs stand: accepted for any values, with what they
 * prove, or why not. */
function proofsLines(report: Checked): string[] {
  const { proofs } = report;
  const opening = "  Proofs:";
  if (proofs.kind === "not run again") return [];
  if (proofs.kind === "not checked") return [`${opening} not checked — ${proofs.cause}`];
  if (proofs.kind === "not accepted") return [`${opening} not accepted — ${proofs.reason}`];
  const [first, ...others] = proofs.translations;
  const system = `the proof system${report.versions.proof === null ? "" : ` ${report.versions.proof.version}`}`;
  const what =
    others.length === 0
      ? "the model keeps the rule"
      : `each model keeps the rule and ${joined(others)} ${others.length === 1 ? "agrees" : "agree"} with ${first}`;
  return [`${opening} accepted — ${system} proved, for any values, that ${what}`];
}

/** How many sequences the project's tests wrote, and how many are
 * whole. */
function testsWords(tests: { sequences: number; whole: number }): string {
  const opening = "the project's tests ran with the probes on:";
  if (tests.sequences === 0) return `${opening} no sequence of records`;
  const whole =
    tests.whole === tests.sequences ? (tests.sequences === 1 ? "whole" : "each whole") : `${tests.whole} whole`;
  return `${opening} ${counted(tests.sequences, "sequence")} of records, ${whole}`;
}

/** The records of a copy, as TLC judged them (guards-57). */
function countsLine(counts: OnCode["counts"]): string {
  const judged =
    counts.forbidden + counts.differs === 0
      ? `${counts.matched} matched, ${counts.notJudged} not judged`
      : `${counts.matched} matched, ${counts.forbidden} gave an effect the rule forbids, ${counts.differs} not the model's, ${counts.notJudged} not judged`;
  const beyond = counts.beyond === 0 ? "" : `; ${counts.beyond} matched beyond the declared values`;
  const by = counts.by === null ? "" : `, as translation ${counts.by} judges them`;
  return `    ${counted(counts.records, "record")} in ${counted(counts.sequences, "sequence")}${by}: ${judged}; the rule applied at ${counts.applied}; they reached ${counts.reached} of the model's ${counted(counts.steps, "step")}${beyond}`;
}

/** What the tests on the copy found (guards-21, guards-22, guards-57). */
function codeLines(report: Checked): string[] {
  const { code } = report;
  const opening = "  On the code:";
  if (code === null) return [`${opening} not validated${report.notValidated === null ? "" : ` — ${report.notValidated}`}`];
  const lines: string[] = [];
  const their = code.cases === 1 ? "its" : "their";
  if (code.kind === "probes") {
    lines.push(`${opening} ${testsWords(code.tests ?? { sequences: 0, whole: 0 })}`);
    if (code.cases > 0) {
      lines.push(
        code.casesAsStated === code.cases
          ? `    the ${counted(code.cases, "permitted case")} each opened a sequence and went as ${their} steps state`
          : `    ${code.casesAsStated} of ${counted(code.cases, "permitted case")} opened a sequence and went as ${their} steps state`,
      );
    }
  } else {
    const tested =
      code.tested === code.steps ? counted(code.steps, "step") : `${code.tested} of ${counted(code.steps, "step")}`;
    const gave =
      code.same === code.tested
        ? code.tested === 1
          ? "it gave the model's effect"
          : "each gave the model's effect"
        : `${code.same} gave the model's effect, ${code.forbidden} an effect the rule forbids, ${code.differs} another effect, ${code.notReached} not reached${
            code.notJudged === 0 ? "" : `, ${code.notJudged} not judged`
          }`;
    lines.push(
      code.tested === 0
        ? `${opening} ${tested} tested`
        : `${opening} ${tested} tested, ${code.tested === 1 ? "" : "each "}after a shortest sequence from a fresh start${code.counts.by === null ? "" : `, as translation ${code.counts.by} judges them`}: ${gave}`,
    );
    // The cases' line only where a case was caused: a binding that
    // failed before any event shows nothing of how a case goes.
    if (code.casesCaused > 0) {
      lines.push(
        code.casesAsStated === code.cases
          ? `    the ${counted(code.cases, "permitted case")} went as ${their} steps state`
          : `    ${code.casesAsStated} of ${counted(code.cases, "permitted case")} went as ${their} steps state`,
      );
    }
    if (code.tests !== null) lines.push(`    ${testsWords(code.tests)}`);
  }
  lines.push(countsLine(code.counts));
  if (code.violation !== null) {
    lines.push(`    Violated on the code — found ${metWords(code.violation)}`, ...findingLines(code.violation, "      ", true));
  }
  if (code.difference !== null) {
    lines.push(
      `    Code differs from the model — found ${metWords(code.difference)}`,
      ...findingLines(code.difference, "      ", false),
    );
  }
  for (const found of code.failed) {
    lines.push(
      `    Case failed — ${caseWords(null, found.case)}, step ${found.step}, field ${found.field}: stated ${showValue(
        found.stated,
      )}, observed ${showValue(found.observed)}${found.sequence === null ? "" : `, in the sequence ${found.sequence}`}`,
    );
  }
  return lines;
}

/** What left the checks short, in the words of its first line. */
export function causeWords(found: Cause): string {
  switch (found.kind) {
    case "cases":
      return "the check of cases without the code failed";
    case "differ":
      return "the translations differ";
    case "not compared":
      return `the translations were not compared: ${found.cause}`;
    case "stopped":
      return `a timeout: ${found.cause}`;
    case "never applied":
      return "the rule applied at no step of the model";
    case "binding":
      return `a failing binding: ${found.cause}`;
    case "outside":
      return `a project file loaded from outside the copy: ${found.file}`;
    case "timeout":
      return `a timeout: not done after ${seconds(found.seconds)}`;
    case "said":
    case "judged differently":
      return found.text;
    case "proofs":
      return `the proofs were not accepted: ${found.reason}`;
    case "not repeated":
      return "a sequence did not repeat: caused again, its last step gave another effect";
  }
}

/** The lines under the result for what left the checks short: its
 * words, and under them the sequence it is about, where there is one. */
function causeLines(found: Cause): string[] {
  const lines = [`    ${causeWords(found)}`];
  if (found.kind === "judged differently") lines.push(...disputeLines(found.shown, "      "));
  if (found.kind === "not repeated") {
    lines.push(
      ...sequenceLines([...found.steps, { call: found.last, effect: null }], "      ", [
        `first  ${effectWords(found.gave)}`,
        `again  ${effectWords(found.other)}`,
      ]),
    );
  }
  return lines;
}

/** The result, and under it what left the checks short. */
function resultLines(report: Checked): string[] {
  return [`  Result: ${report.result}`, ...report.causes.flatMap(causeLines)];
}

/** What the result rests on: the assumptions, the versions, the
 * revision and the limits. */
function restsOnLines(report: Checked): string[] {
  const lines: string[] = [];
  // One assumption to a line, the later ones under the first.
  report.assumes.forEach((assumed, at) => lines.push(`    ${at === 0 ? "assumes:" : "        "} ${assumed}`));
  const { versions, limits } = report;
  const tlc =
    versions.tlc === null
      ? "TLC not run"
      : `TLC ${versions.tlc} (${versions.pinned ? "the pinned copy" : "not the pinned copy"})`;
  // A proof system a variable names is used as it is: the line says
  // which variable named it.
  const proof =
    versions.proof === null
      ? "no proof system"
      : `the proof system ${versions.proof.version} (${versions.proof.pinned ? "the pinned copy" : (versions.proof.variable ?? "not the pinned copy")})`;
  lines.push(`    Spex ${versions.spex}, Node ${versions.node}, ${tlc}, ${proof}, Java ${versions.java}`);
  // The solvers answer for the proofs and no tool checks them again:
  // the result names each as the proof system does.
  if (versions.proof !== null) {
    const { solvers } = versions.proof;
    lines.push(`    its solvers: ${solvers.length === 0 ? "it names none" : solvers.join(", ")}`);
  }
  lines.push(
    report.digest === null
      ? `    ${report.revision}, no files copied`
      : `    ${report.revision}, copied files sha256 ${report.digest.slice(0, 12)}`,
  );
  lines.push(`    limits: ${seconds(limits.seconds)} for each run of a tool and each command`);
  return lines;
}

function faultLines(report: Checked): string[] {
  // Kept faults taken from the check record: one line in place of
  // theirs (guards-63).
  if (report.faultsNotRunAgain) return ["  Not run again: the kept faults, as the check record holds them."];
  return report.faults.flatMap(oneFaultLines);
}

function oneFaultLines(fault: Checked["faults"][number]): string[] {
  if (fault.caught === null) {
    return [
      `  Kept fault ${fault.name}: not ${fault.tried ? "caught" : "tried"} — ${fault.reason}`,
      ...(fault.dispute != null ? disputeLines(fault.dispute, "    ") : []),
    ];
  }
  return [`  Kept fault ${fault.name}: caught ${metWords(fault.caught)}`, ...findingLines(fault.caught, "    ", true)];
}

/** Each forbidden case in the item's order, with the first sequence
 * that showed it on the code or on each fault's copy (guards-71). */
function forbiddenLines(report: Checked): string[] {
  return report.forbidden.flatMap((entry) => oneForbiddenLines(entry, report.faultsNotRunAgain));
}

function oneForbiddenLines(entry: Checked["forbidden"][number], faultsNotRunAgain: boolean): string[] {
  const opening = `  Forbidden ${caseWords(null, entry.label)}:`;
  if (entry.onCode !== null) return [`${opening} the code as it stands does this`, `    ${entry.onCode}`];
  // With the kept faults taken from the check record, only a case the
  // code as it stands does has a line (guards-63, guards-71).
  if (faultsNotRunAgain) return [];
  if (entry.by.length === 0) return [`${opening} reproduced by no kept fault`];
  const names = entry.by.map((one) => one.fault).join(", ");
  return [
    `${opening} reproduced by kept ${entry.by.length === 1 ? "fault" : "faults"} ${names}`,
    ...entry.by.map((one) => `    ${one.fault}: ${one.sequence}`),
  ];
}

/** Why a guard cannot be checked: each cause, and under it where TLC
 * met it. */
function cannotLines(cannot: readonly Cannot[]): string[] {
  const lines: string[] = [];
  for (const one of cannot) {
    lines.push(`  Cannot be checked — ${one.cause}`);
    if (one.note !== null) lines.push(`    ${one.note}`);
    lines.push(...sequenceLines(one.steps, "      "));
  }
  return lines;
}

/** One guard's block in the short report (guards-95): the lines of its
 * whole block that say what was found and what a person may have to do,
 * each as it stands there. A block no check settled is whole. */
function shortLines(report: GuardReport): string[] {
  if ("cannot" in report || "inconclusive" in report) return blockLines(report);
  const proved = report.result === "Rule proved, code validated";
  const passes = report.reasons.length === 0;
  const tried = report.faults.some((fault) => fault.tried);
  const caught = report.faults.every((fault) => fault.caught !== null);
  // A forbidden case that no kept fault reproduced, though some were
  // tried: how each was caught, and what it reproduced, tells why.
  const missing = tried && report.forbidden.some((entry) => entry.onCode === null && entry.by.length === 0);
  const inStep = report.agent?.kind === "command" ? !passes : !proved || (tried && !caught) || missing;
  return [
    `${report.name} — checks the rule ${report.behavior}:`,
    ...(proved ? [] : wrap(report.statement, "  ")),
    ...(inStep ? agentLines(report.agent) : []),
    ...(report.approval.approved ? [] : approvalLines(report.name, report.approval)),
    ...recordLines(report.name, report.record),
    ...(proved && !report.notRunAgain ? [] : withoutCodeLines(report)),
    ...(proved ? [] : codeLines(report)),
    ...resultLines(report),
    ...restsOnLines(report).filter((line) => line.includes("(not the pinned copy)")),
    ...(report.faultsNotRunAgain ? faultLines(report) : []),
    ...report.faults.flatMap((fault) => {
      const lines = oneFaultLines(fault);
      if (fault.caught !== null) return missing ? lines : [];
      return tried ? lines : [];
    }),
    ...report.forbidden.flatMap((entry) => {
      const lines = oneForbiddenLines(entry, report.faultsNotRunAgain);
      if (entry.onCode !== null) return lines;
      return missing ? lines.slice(0, 1) : [];
    }),
    lastLine(report),
  ];
}

function lastLine(report: Checked): string {
  return report.reasons.length === 0 ? "  Passes" : `  Does not pass — ${report.reasons.join("; ")}`;
}

/** One guard's block. */
function blockLines(report: GuardReport): string[] {
  // A guard that cannot be checked: its name, the agent's lines where
  // an agent's command ran for it, and its causes alone (guards-18,
  // guards-26).
  if ("cannot" in report) return [report.name, ...agentLines(report.agent ?? null), ...cannotLines(report.cannot)];
  // A guard an agent's command left not checked further: no line
  // between the agent's lines and the result, and no other reason
  // (guards-65).
  if ("inconclusive" in report) {
    return [
      `${report.name} — checks the rule ${report.behavior}:`,
      ...wrap(report.statement, "  "),
      ...agentLines(report.agent),
      "  Result: Inconclusive",
      `    ${report.inconclusive}`,
      "  Does not pass — the result is Inconclusive",
    ];
  }
  return [
    `${report.name} — checks the rule ${report.behavior}:`,
    ...wrap(report.statement, "  "),
    ...agentLines(report.agent),
    ...approvalLines(report.name, report.approval),
    ...recordLines(report.name, report.record),
    ...withoutCodeLines(report),
    ...codeLines(report),
    ...resultLines(report),
    ...restsOnLines(report),
    ...faultLines(report),
    ...forbiddenLines(report),
    lastLine(report),
  ];
}

// ---------------------------------------------------------------
// `spex verify`
// ---------------------------------------------------------------

/** There is nothing to check. */
export function sayNoGuards(): void {
  out(["No guards under guards/."]);
}

/** The report's heading. */
export function sayHeading(): void {
  leftOut = false;
  failing = [];
  out(["Protect critical behavior on every change"]);
}

/** Whether the report is the short one (guards-95): as `SPEX_REPORT`
 * says, or else where standard output is a terminal, so that a person
 * reads it as it comes. What reads a pipe or a file has it whole. */
function isShort(): boolean {
  const asked = process.env.SPEX_REPORT;
  return asked === "short" || (asked !== "all" && process.stdout.isTTY === true);
}

/** Whether a block of this run left a line of its whole out, and the
 * guards whose block does not end `Passes`, in the order printed. */
let leftOut = false;
let failing: string[] = [];

/** One guard's block, after a blank line. */
export function sayGuard(report: GuardReport): void {
  const whole = blockLines(report);
  const lines = isShort() ? shortLines(report) : whole;
  if (lines.length < whole.length) leftOut = true;
  if (lines[lines.length - 1] !== "  Passes") failing.push(report.name);
  out(["", ...lines]);
}

/** Where a person reads what each result means. */
const RESULTS_GUIDE = "https://github.com/sublang-ai/spex/blob/main/docs/guards.md#results";

/** How many guards pass, after a blank line, and before it which do
 * not, where the run checked several: their blocks may be far above. */
export function sayCount(passing: number, checked: number): void {
  out([
    "",
    ...(leftOut ? ["Short report: set SPEX_REPORT=all to print every line and what each result assumes."] : []),
    ...(isShort() && failing.length > 0 ? [`What each result means: ${RESULTS_GUIDE}`] : []),
    ...(checked > 1 && failing.length > 0 ? [`Do not pass: ${failing.join(", ")}`] : []),
    `${passing} of ${checked} guards pass.`,
  ]);
}

/** The last of a run in which an agent's command revised a file
 * (guards-26): where it is fit to publish, the line that says to run
 * again on the committed revision; else each `Not fit to publish:`
 * line, then the line that says not to publish. */
export function sayBroughtInStep(notFit: readonly string[] | null): void {
  out(
    notFit === null
      ? ["Guards were brought in step: run again on the committed revision."]
      : [...notFit, "Guards were brought in step, not fit to publish: do not publish the agent's commits."],
  );
}

// ---------------------------------------------------------------
// `spex approve` (guards-16)
// ---------------------------------------------------------------

/** What `record` holds against the inputs: null for no record, a
 * text for one that could not be read. */
export type Since = ApprovalState | string | null;

/** Each case in the item's order: its kind and label, its plain words
 * and under them its steps (guards-16 step 3), each after a blank line. */
function caseLines(guard: Guard): string[] {
  const lines: string[] = [];
  for (const entry of guard.cases) {
    lines.push("", `${entry.kind} \u2014 ${entry.label}`, ...wrap(entry.words, "  "));
    entry.steps.forEach((step, at) => {
      const stated: Fields = step.effect;
      lines.push(`    ${stepLine(at + 1, { event: step.event, params: step.params }, showFields(stated))}`);
    });
  }
  return lines;
}

/** The line that says nothing changed since the last approval, and
 * that the record stands as it was where it is not written again. */
function nothingChanged(path: string, willWrite: boolean): string {
  return willWrite ? "Nothing changed since the last approval." : `Nothing changed since the last approval: ${path} stands as it was.`;
}

/** Finish printing what a person is approving before the caller
 * replaces the record, even when standard output is a pipe: the whole
 * review (guards-16). */
export function sayReview(guard: Guard, since: Since, path: string, willWrite: boolean): Promise<void> {
  const { items } = guard;
  const lines = [
    `${guard.name} \u2014 the guard item:`,
    ...wrap(items.guard.statement, "  "),
    "",
    `${items.behavior.id} \u2014 the rule:`,
    ...wrap(items.behavior.statement, "  "),
    ...caseLines(guard),
  ];
  // The record holds more than is printed above: each item the two
  // cite, by the label it is recorded under.
  const shown = new Set([itemLabel(items.guard.id), itemLabel(items.behavior.id)]);
  const others = Object.keys(guard.inputs).filter((label) => !shown.has(label));
  if (others.length > 0) lines.push("", "Also recorded, not printed here:", ...others.map((label) => `  ${label}`));
  lines.push("");
  if (since === null) lines.push("First approval.");
  else if (typeof since === "string") lines.push(`The last record cannot be read \u2014 ${since}.`);
  else if (!since.approved) lines.push("Since the last approval:", ...changes(since).map((line) => `  ${line}`));
  else lines.push(nothingChanged(path, willWrite));
  return approvalOutput(lines.join("\n"));
}

/**
 * The review of what changed since the last approval record (guards-86):
 * where nothing did, the one line that says so; else the heading, the
 * entry of each label changed, added or gone in label order, each case
 * where the guard item changed or was added, the unchanged labels, the
 * line on the cases' steps where the cases are not printed, and the
 * line that names the whole review. `earlier` holds each item's earlier
 * text that was found, by its label.
 */
export function sayChanges(
  guard: Guard,
  since: ApprovalState,
  earlier: ReadonlyMap<string, string>,
  path: string,
  willWrite: boolean,
): Promise<void> {
  if (since.approved) return approvalOutput(nothingChanged(path, willWrite));
  const { items } = guard;
  const current = new Map([items.guard, items.behavior, ...items.cited].map((item) => [itemLabel(item.id), item]));
  const lines = [`${guard.name} \u2014 checks the rule ${items.behavior.id}. Since the last approval:`];
  const entries = [
    ...since.changed.map((label) => ({ label, how: "changed" as const })),
    ...since.added.map((label) => ({ label, how: "added" as const })),
    ...since.gone.map((label) => ({ label, how: "gone" as const })),
  ].sort((a, b) => byText(a.label, b.label));
  // Lines are appended one at a time: an entry may hold more lines than
  // one call can take as arguments.
  const append = (more: readonly string[]): void => {
    for (const said of more) lines.push(said);
  };
  for (const { label, how } of entries) {
    lines.push("");
    const before = earlier.get(label);
    if (how === "gone") {
      lines.push(`gone: ${label}`);
      append(before === undefined ? ["  earlier wording unavailable"] : wrapText(before, "  "));
      continue;
    }
    const item = current.get(label);
    if (item === undefined) throw new Error(`${label} is an input with no item`);
    lines.push(`${how}: ${label} \u2014 ${item.file}`);
    if (how === "added") append(wrapText(item.text, "  "));
    else if (before === undefined) {
      lines.push("  earlier wording unavailable; as it stands:");
      append(wrapText(item.text, "  "));
    } else if (sameWords(before, item.text)) {
      lines.push("  only white space or line breaks differ; as it stands:");
      append(wrapText(item.text, "  "));
    } else append(markedText(before, item.text, "  "));
  }
  const guardLabel = itemLabel(items.guard.id);
  const casesShown = since.changed.includes(guardLabel) || since.added.includes(guardLabel);
  if (casesShown) append(caseLines(guard));
  const moved = new Set([...since.changed, ...since.added]);
  const unchanged = Object.keys(guard.inputs)
    .filter((label) => !moved.has(label))
    .sort(byText);
  if (unchanged.length > 0) {
    lines.push("", "Unchanged, not printed here:");
    for (const label of unchanged) append(wrapText(`${label} \u2014 ${current.get(label)?.file ?? ""}`, "  "));
  }
  if (!casesShown) lines.push("", `Not an approved input, not compared: the steps of its cases \u2014 ${guard.folder}/guard.yaml`);
  lines.push("", `To see the rule and every case with its steps: spex approve --full ${guard.name}`);
  return approvalOutput(lines.join("\n"));
}

function approvalOutput(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // A stream can emit an error after passing it to the callback.
    process.stdout.once("error", reject);
    process.stdout.write(`${text}\n`, (error) => {
      if (error) return reject(error);
      process.stdout.off("error", reject);
      resolve();
    });
  });
}

export function sayApproved(name: string, path: string): Promise<void> {
  // Losing the final line cannot undo a successful write.
  return approvalOutput(`Approved ${name} \u2014 commit ${path}.`).catch(() => {});
}
