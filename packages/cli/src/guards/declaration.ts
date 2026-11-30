// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-8), DR-244 and DR-252: the declaration in
 * TLA+. It is the file `Declaration.tla` that Spex generates from a
 * binding's declaration, and the vocabulary every translation is
 * written in. The same declaration always gives the same bytes. Text
 * is written from data only: nothing here evaluates TLA+.
 */

import { tlaString } from "./tla.js";
import { GuardError, type Declaration, type Type } from "./types.js";

/** The TLA+ module every translation extends. */
export const DECLARATION_MODULE = "Declaration";

/** The seven operators a translation defines, with how many
 * parameters each takes. */
export const OPERATORS: readonly (readonly [name: string, params: readonly string[]])[] = [
  ["Start", []],
  ["Legal", ["s", "e"]],
  ["Effect", ["s", "e"]],
  ["After", ["s", "e"]],
  ["When", ["e"]],
  ["While", ["s", "e"]],
  ["Shall", ["s", "e", "f"]],
];

/** The theorems a proof file holds: the one that proves the model
 * keeps the rule, and, for every translation but the first, the one
 * that proves it agrees with the first. */
export const RULE_PROVED = "RuleProved";
export const AGREEMENT_PROVED = "AgreementProved";

/** Every name the statements a proof file proves, and the module that
 * proves them from it, define (`proofs.ts`). */
export const STATEMENT_NAMES: readonly string[] = [
  "T", "F", "state", "first", "other",
  "RuleInit", "RuleNext", "RuleSpec", "RuleAt", "KeepsRule",
  "AgreeInit", "AgreeNext", "AgreeSpec", "AgreeAt", "Agrees",
  RULE_PROVED, AGREEMENT_PROVED, "SpexKeepsRule", "SpexAgrees",
];

/** What the proof system's module TLAPS defines, which every proof
 * file extends. */
const TLAPS_NAMES: readonly string[] = [
  "AllIsa", "AllIsaT", "AllProvers", "AllProversT", "AllSMT", "AllSMTT", "Auto", "AutoBlast", "AutoUSE", "Blast",
  "CdotWrapper", "ENABLEDaxioms", "ENABLEDrewrites", "ENABLEDrules", "EnabledWrapper", "ExpandCdot", "ExpandENABLED",
  "Force", "Isa", "IsaM", "IsaMT", "IsaT", "IsaWithSetExtensionality", "Lambdify", "LevelComparison", "PTL",
  "PropositionalTemporalLogic", "SMT", "SMTT", "SimpleArithmetic", "Simplification", "SimplifyAndSolve", "SlowAuto",
  "SlowBlast", "SlowForce", "SlowSimplification", "SlowSimplifyAndSolve", "SlowZenon", "SlowerAuto", "SlowerBlast",
  "SlowerForce", "SlowerSimplification", "SlowerSimplifyAndSolve", "SlowerZenon", "SlowestAuto", "SlowestBlast",
  "SlowestForce", "SlowestSimplification", "SlowestSimplifyAndSolve", "SlowestZenon", "Spass", "SpassT", "Trivial",
  "VerySlowZenon", "Yices", "YicesT", "Zenon", "ZenonT", "Zipper", "ZipperT", "veriT", "veriTT",
  "SetExtensionality", "NoSetContainsEverything", "RuleTLA1", "RuleTLA2", "RuleINV1", "RuleINV2", "RuleWF1", "RuleSF1",
  "RuleWF2", "RuleSF2", "RuleInvImplication", "RuleStepSimulation",
];

/** Names the declaration in TLA+ may not define for a values set,
 * because TLA+, a module a translation may load, a translation or one
 * of Spex's own TLA+ files defines them. */
export const RESERVED: ReadonlySet<string> = new Set([
  // The declaration's own fixed names.
  "Missing", "Events", "Effects",
  // A translation's seven operators.
  ...OPERATORS.map(([name]) => name),
  // Naturals, Integers, FiniteSets and Sequences.
  "Nat", "Int", "Seq", "Len", "Head", "Tail", "Append", "SubSeq", "SelectSeq", "IsFiniteSet", "Cardinality",
  // The module TLC, which two of Spex's own files extend.
  "Print", "PrintT", "Assert", "JavaTime", "TLCGet", "TLCSet", "Permutations", "SortSeq", "RandomElement", "Any",
  "ToString", "TLCEval",
  // Spex's own files.
  "T", "M", "Form", "Agrees", "Applies", "Forbidden", "Same", "Difference", "Row", "Init", "Take", "Land", "Next",
  "Agree", "Declared", "Kept", "Reached", "Judge",
  // The name the declaration in TLA+ gives a set it speaks of.
  "S",
  // The words of the file that gives TLC a model's values, where a
  // set is named.
  "INIT", "NEXT", "SPECIFICATION", "INVARIANT", "INVARIANTS", "PROPERTY", "PROPERTIES", "CONSTRAINT", "CONSTRAINTS",
  "ACTION_CONSTRAINT", "ACTION_CONSTRAINTS", "SYMMETRY", "VIEW", "ALIAS", "POSTCONDITION", "CHECK_DEADLOCK",
  // The statements a proof file proves, and TLAPS, which it extends.
  ...STATEMENT_NAMES,
  ...TLAPS_NAMES,
  // The words of TLA+.
  "ACTION", "ASSUME", "ASSUMPTION", "AXIOM", "BOOLEAN", "BY", "CASE", "CHOOSE", "CONSTANT", "CONSTANTS",
  "COROLLARY", "DEF", "DEFINE", "DEFS", "DOMAIN", "ELSE", "ENABLED", "EXCEPT", "EXTENDS", "FALSE", "HAVE", "HIDE",
  "IF", "IN", "INSTANCE", "LAMBDA", "LEMMA", "LET", "LOCAL", "MODULE", "NEW", "OBVIOUS", "OMITTED", "ONLY", "OTHER",
  "PICK", "PROOF", "PROPOSITION", "PROVE", "QED", "RECURSIVE", "STATE", "STRING", "SUBSET", "SUFFICES", "TAKE",
  "TEMPORAL", "THEN", "THEOREM", "TRUE", "UNCHANGED", "UNION", "USE", "VARIABLE", "VARIABLES", "WITH", "WITNESS",
]);

/** A values set's name in TLA+: its first letter in upper case. */
export function setName(set: string): string {
  return set[0].toUpperCase() + set.slice(1);
}

/**
 * The names generated for one values set, whether or not it has an
 * order, so that giving a set an order never makes its name taken:
 * in the declaration in TLA+ the set, its order, its first member,
 * its finite subsets and the four assumptions on them; in Spex's own
 * files for TLC the values, the order between them, the place of each
 * value in it and the assumptions on them.
 */
function namesOf(set: string): string[] {
  const name = setName(set);
  return [
    name,
    `${name}Before`,
    `${name}First`,
    `${name}Sets`,
    ...assumptionNames(set),
    ...spexNames(set),
    ...recordsNames(set),
  ];
}

/** The four assumptions the declaration in TLA+ states of a set:
 * Missing is not in it, and, where it is ordered, its order is a
 * strict total order. */
function assumptionNames(set: string): string[] {
  const name = setName(set);
  return [`${name}NotMissing`, `${name}BeforeIrreflexive`, `${name}BeforeTransitive`, `${name}BeforeTotal`];
}

/** The names Spex's files for TLC define for a set: its declared
 * values, where the configuration file cannot write them, and its
 * declared values in order with the order they give. */
export function spexNames(set: string): [values: string, order: string, before: string] {
  const name = setName(set);
  return [`Spex${name}Values`, `Spex${name}Order`, `Spex${name}Before`];
}

/** The names the file that judges the records (`SpexRecords`) defines
 * for a set beside those of `spexNames`: the place of each value in
 * its order, and the two assumptions TLC checks of the values. */
export function recordsNames(set: string): [place: string, once: string, notMissing: string] {
  const name = setName(set);
  return [`Spex${name}Place`, `Spex${name}Once`, `Spex${name}NotMissing`];
}

/**
 * Refuse a declaration whose generated names would clash: a values
 * set, a param or an effect field TLA+ could not hold under its name.
 * Throws a GuardError; the caller adds the file.
 */
export function checkNames(declaration: Declaration): void {
  const taken = new Map<string, string>();
  for (const set of Object.keys(declaration.vocabulary.sets)) {
    for (const name of namesOf(set)) {
      if (RESERVED.has(name)) {
        throw new GuardError(
          `values: '${set}' cannot name a values set: the declaration in TLA+ would define ${name}, which is taken`,
        );
      }
      const other = taken.get(name);
      if (other !== undefined) {
        throw new GuardError(
          `values: '${set}' cannot name a values set: the declaration in TLA+ would define ${name}, as values ${other} does`,
        );
      }
      taken.set(name, set);
    }
  }
  for (const [event, declared] of Object.entries(declaration.events)) {
    if (Object.hasOwn(declared.params, "event")) {
      throw new GuardError(`event ${event}: params: 'event' names the event itself; pick another name`);
    }
  }
}

/** A type as the TLA+ set of its values. */
export function typeSet(type: Type): string {
  switch (type.kind) {
    case "bool":
      return "BOOLEAN";
    case "int": {
      const bound = (n: number): string => (n < 0 ? `(${n})` : String(n));
      return `(${bound(type.min)}..${bound(type.max)})`;
    }
    case "value":
      return setName(type.set);
    case "set":
      // A values set is any set, so its subsets are only its finite
      // ones; a range of whole numbers is finite already.
      return type.of.kind === "value" ? `${setName(type.of.set)}Sets` : `(SUBSET ${typeSet(type.of)})`;
    case "optional":
      return `(${typeSet(type.of)} \\cup {Missing})`;
  }
}

/** The set of the records with the given fields; `{<<>>}` for none. */
function recordSet(fields: Record<string, Type>, first: readonly string[] = []): string {
  const parts = [...first, ...Object.entries(fields).map(([name, type]) => `${name} : ${typeSet(type)}`)];
  return parts.length === 0 ? "{<<>>}" : `[${parts.join(", ")}]`;
}

/** The text of `Declaration.tla` for the binding `binding`. */
export function declarationModule(declaration: Declaration, binding: string): string {
  const lines = [
    `---- MODULE ${DECLARATION_MODULE} ----`,
    `\\* Generated by Spex from guards/bindings/${binding}/binding.yaml. Do not edit.`,
    "EXTENDS Integers, FiniteSets, Sequences",
    "",
    "\\* The value of a field of a type `T?` that holds nothing.",
    "CONSTANT Missing",
  ];
  // Every set is a parameter, so what a proof proves holds for any
  // values; only these assumptions are made of them. TLC is given
  // the declared values by its configuration files.
  const { vocabulary } = declaration;
  for (const set of Object.keys(vocabulary.sets)) {
    const name = setName(set);
    const [notMissing, irreflexive, transitive, total] = assumptionNames(set);
    const before = `${name}Before`;
    if (!Object.hasOwn(vocabulary.orders, set)) {
      lines.push(
        "",
        `\\* values.${set}: any set of values, in no order the binding declares.`,
        `CONSTANT ${name}`,
        `ASSUME ${notMissing} == Missing \\notin ${name}`,
        `${name}Sets == {S \\in SUBSET ${name} : IsFiniteSet(S)}`,
      );
      continue;
    }
    lines.push(
      "",
      `\\* values.${set}: any set of values, with the order the binding declares,`,
      "\\* and the member of a nonempty finite set of them that comes first in it.",
      `CONSTANT ${name}, ${before}(_, _)`,
      `ASSUME ${notMissing} == Missing \\notin ${name}`,
      `ASSUME ${irreflexive} == \\A x \\in ${name} : ~${before}(x, x)`,
      `ASSUME ${transitive} ==`,
      `  \\A x, y, z \\in ${name} : ${before}(x, y) /\\ ${before}(y, z) => ${before}(x, z)`,
      `ASSUME ${total} ==`,
      `  \\A x, y \\in ${name} : x # y => ${before}(x, y) \\/ ${before}(y, x)`,
      `${name}Sets == {S \\in SUBSET ${name} : IsFiniteSet(S)}`,
      `${name}First(S) == CHOOSE x \\in S : \\A y \\in S : x # y => ${before}(x, y)`,
    );
  }
  const events = Object.entries(declaration.events);
  lines.push(
    "",
    "\\* Every event with its params: a record whose field `event` names it.",
    "Events ==",
    events.map(([event, { params }]) => `  ${recordSet(params, [`event : {${tlaString(event)}}`])}`).join("\n  \\cup\n"),
    "",
    "\\* Every effect the event `e` is declared to give.",
    "Effects(e) ==",
    `  CASE ${events.map(([event, { effect }]) => `e.event = ${tlaString(event)} -> ${recordSet(effect)}`).join("\n    [] ")}`,
    "====",
    "",
  );
  return lines.join("\n");
}

/**
 * The name of the assumption of the declaration in TLA+ `text` that
 * spans line `line` (from 1), or null. TLC names a false assumption
 * only by the place of its body, which may be the line after
 * `ASSUME <name> ==`.
 */
export function assumptionAt(text: string, line: number): string | null {
  const lines = text.split("\n");
  for (let at = line - 1; at >= 0 && at < lines.length; at -= 1) {
    const named = /^ASSUME (\w+) ==/.exec(lines[at]);
    if (named !== null) return named[1];
    // A body goes on only on lines that start with two spaces.
    if (!lines[at].startsWith("  ")) return null;
  }
  return null;
}
