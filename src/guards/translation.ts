// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-6), DR-244 and DR-252: a translation, the
 * guard's items written in TLA+ in one file `guards/<guard>/translations/<name>.tla`.
 * Spex reads its text only to check its form: its one opening line,
 * the words a translation may not hold and the seven operators with
 * their parameters. What the translation means is TLC's to say.
 */

import { DECLARATION_MODULE, OPERATORS } from "./declaration.js";

/** A translation as loaded: its text is never evaluated here. */
export type Translation = {
  /** The file's name without `.tla`, which its `MODULE` line names too. */
  name: string;
  /** Its file, relative to the root, with `/`. */
  file: string;
  text: string;
};

/** One error of form; `line` and `col` count from 1 where the
 * error has a place. */
export type FormFault = { line: number | null; col: number | null; message: string };

/** What a translation's name is made of. */
export const TRANSLATION_NAME_RE = /^[a-z][a-z0-9_]*$/;

/** The TLA+ modules a translation may load: the declaration in TLA+
 * and four standard modules. */
export const MAY_LOAD: readonly string[] = [DECLARATION_MODULE, "Naturals", "Integers", "FiniteSets", "Sequences"];

/** Names no translation may take: a file of that name would stand in
 * for a file TLC or the proof system loads, on a file system that
 * ignores case. */
const TAKEN_MODULES: ReadonlySet<string> = new Set([
  "declaration", "naturals", "integers", "reals", "finitesets", "sequences", "bags", "tlc", "tlcext",
  "randomization", "realtime", "toolbox",
  // The proof system's standard modules.
  "tlaps", "naturalsinduction", "wellfoundedinduction", "finitesettheorems", "sequencetheorems", "functiontheorems",
  "functions", "folds", "bagstheorems",
]);

/** Why `name` cannot name a translation, or null when it can. */
export function translationNameFault(name: string): string | null {
  if (!TRANSLATION_NAME_RE.test(name)) {
    return "a translation's name is a lowercase letter, then lowercase letters, digits and _";
  }
  if (TAKEN_MODULES.has(name) || name.startsWith("spex")) {
    return `'${name}' is the name of a file TLC or Spex loads; pick another`;
  }
  // `<name>_proofs` names the proofs of the translation `<name>`.
  if (name.endsWith("_proofs")) return `'${name}' is the name of a proof file; pick another`;
  return null;
}

/** Why a translation holds no prime, `ENABLED` or `UNCHANGED`: each
 * of its operators is given its state. */
const NEXT_STATE = "a translation speaks of the state it is given, never of the next";

/** The words a translation may not hold, each with why. The prime is
 * one of them: outside a comment and a string it is TLA+'s mark of
 * the next state and nothing else. */
const REFUSED: readonly (readonly [word: string, why: string])[] = [
  ["INSTANCE", "a translation loads only what it extends"],
  ["CONSTANT", "a translation declares no constant"],
  ["CONSTANTS", "a translation declares no constant"],
  ["VARIABLE", "a translation declares no variable"],
  ["VARIABLES", "a translation declares no variable"],
  ["ASSUME", "a translation assumes nothing"],
  ["ASSUMPTION", "a translation assumes nothing"],
  ["AXIOM", "a translation assumes nothing"],
  ["THEOREM", "a translation states no theorem"],
  ["LEMMA", "a translation states no theorem"],
  ["PROPOSITION", "a translation states no theorem"],
  ["COROLLARY", "a translation states no theorem"],
  ["CHOOSE", "choose among values with <Values>First, by the order the binding declares, so no answer rests on TLC's own order"],
  ["'", NEXT_STATE],
  ["ENABLED", NEXT_STATE],
  ["UNCHANGED", NEXT_STATE],
];

/**
 * TLA+ text with each comment and each string's content blanked out,
 * every other character at its own place, so a word found is a word
 * of the translation and its line and column are the file's.
 */
export function bare(text: string): string {
  let out = "";
  let depth = 0;
  const blank = (c: string): string => (c === "\n" ? "\n" : " ");
  for (let at = 0; at < text.length; at += 1) {
    if (text.startsWith("(*", at)) {
      depth += 1;
      out += "  ";
      at += 1;
    } else if (depth > 0 && text.startsWith("*)", at)) {
      depth -= 1;
      out += "  ";
      at += 1;
    } else if (depth > 0) {
      out += blank(text[at]);
    } else if (text.startsWith("\\*", at)) {
      while (at < text.length && text[at] !== "\n") {
        out += " ";
        at += 1;
      }
      if (at < text.length) out += "\n";
    } else if (text[at] === '"') {
      out += '"';
      at += 1;
      while (at < text.length && text[at] !== '"' && text[at] !== "\n") {
        if (text[at] === "\\" && at + 1 < text.length && text[at + 1] !== "\n") {
          out += "  ";
          at += 2;
        } else {
          out += " ";
          at += 1;
        }
      }
      if (at < text.length) out += text[at] === "\n" ? "\n" : '"';
    } else {
      out += text[at];
    }
  }
  return out;
}

/** The line and column, from 1, of an offset in a text. */
export function placeOf(text: string, offset: number): { line: number; col: number } {
  const before = text.slice(0, offset);
  const line = before.split("\n").length;
  return { line, col: offset - (before.lastIndexOf("\n") + 1) + 1 };
}

/** What a file both TLC and the proof system read holds only:
 * TLC's parser counts a column for each character and the proof
 * system's for each byte, so a character of more than one byte moves
 * what follows it on its line for one of them alone, and a list of
 * `/\` or `\/` set under one another is read two ways. */
export const ASCII_ONLY = "only printable ASCII characters and line ends, which TLC and the proof system read alike";

/** Where a text first holds a character that is no printable ASCII
 * character and no line end, with the character as `U+<hex>`, or null.
 * `text` has its line ends as LF. */
export function otherCharacter(text: string): { line: number; col: number; shown: string } | null {
  const found = /[^\x20-\x7e\n]/u.exec(text);
  if (found === null) return null;
  const code = found[0].codePointAt(0) ?? 0;
  return { ...placeOf(text, found.index), shown: `U+${code.toString(16).toUpperCase().padStart(4, "0")}` };
}

/** What a file of one module is refused for where it is not one. */
export function oneModuleRule(name: string): string {
  return `the word MODULE stands once in the file, in its line ---- MODULE ${name} ----, after blank lines and \\* comment lines alone`;
}

/**
 * Whether a text is one module of this name and holds no other. The
 * tools find a module by the word, wherever it stands: before a module
 * begins they read no comment, so a commented line can open one, and a
 * module's name may stand on the line after the word. The text is
 * therefore read as it is, comments and strings included: one MODULE
 * leaves no place for a second module, and nothing before its line
 * that could open a comment for Spex alone. `text` has its line ends
 * as LF.
 */
export function oneModule(text: string, name: string): boolean {
  const words = [...text.matchAll(/\bMODULE\b/g)];
  if (words.length !== 1) return false;
  const lines = text.split("\n");
  const at = placeOf(text, words[0].index).line - 1;
  if (!new RegExp(`^ *-{4,} *MODULE +${name} *-{4,} *$`).test(lines[at])) return false;
  return lines.slice(0, at).every((line) => /^ *(?:\\\*.*)?$/.test(line));
}

/**
 * The errors of form in a translation's text, in the file's order;
 * none where its form holds. A check of the text only: whether the
 * file parses, and what it loads, TLC says.
 */
export function formFaults(translation: Translation): FormFault[] {
  const { name } = translation;
  // A line ends at LF, CRLF or a lone CR, as TLC reads it: a comment
  // ends where TLC ends it, and a place is the one TLC names.
  const text = translation.text.replace(/\r\n?/g, "\n");
  const code = bare(text);
  const faults: FormFault[] = [];

  const other = otherCharacter(text);
  if (other !== null) {
    faults.push({ line: other.line, col: other.col, message: `it holds the character ${other.shown}: a translation holds ${ASCII_ONLY}` });
  }

  if (!oneModule(text, name)) faults.push({ line: null, col: null, message: oneModuleRule(name) });
  for (const [word, why] of REFUSED) {
    const found = (word === "'" ? /'/ : new RegExp(`\\b${word}\\b`)).exec(code);
    if (found !== null) faults.push({ ...placeOf(code, found.index), message: `${word} is not for a translation: ${why}` });
  }
  for (const [operator, params] of OPERATORS) {
    const found = new RegExp(`^${operator}[ \\t]*(?:\\(([^)]*)\\))?\\s*==`, "m").exec(code);
    const shown = params.length === 0 ? operator : `${operator}(${params.join(", ")})`;
    if (found === null) {
      faults.push({ line: null, col: null, message: `it does not define ${shown}` });
      continue;
    }
    const given = found[1] === undefined ? 0 : found[1].split(",").length;
    if (given !== params.length) {
      faults.push({
        ...placeOf(code, found.index),
        message: `it defines ${operator} with ${given} ${given === 1 ? "parameter" : "parameters"}, not as ${shown}`,
      });
    }
  }
  return faults.sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.col ?? 0) - (b.col ?? 0));
}
