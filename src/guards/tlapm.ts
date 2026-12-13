// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: the TLA+ proof system, `tlapm`.
 * This file finds it, says how it is run, with fixed options and
 * nothing from the environment, and reads what it printed: whether
 * it proved every obligation of each module it was given, with no
 * proof omitted or missing. It proves nothing itself.
 */

import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";

/** The proof system as found: the program, the version it names,
 * its standard modules' folder, and where it was found. */
export type ProofSystem =
  | {
      kind: "found";
      program: string;
      version: string;
      /** What `tlapm --where` names: the folder of its standard
       * modules, TLAPS.tla among them. */
      stdlib: string;
      /** The solvers it would run, each as it names it with its
       * version, in the order it lists them; none where it lists none. */
      solvers: string[];
      /** Its bytes are a pinned release's. */
      pinned: boolean;
      /** The variable that named it, where one did. */
      variable: string | null;
    }
  | { kind: "none"; cause: string };

/** The variable that names a proof system to use. */
export const TLAPM_VARIABLE = "SPEX_TLAPM";

/**
 * The releases Spex pins, by host (`<platform>-<arch>` as Node names
 * them). None is pinned (DR-252): the proof system's maintainers
 * publish a rolling build, replaced under one name, so a host finds it
 * through the variable alone and a result names the version it reports.
 */
export const TLAPM_PINS: Readonly<Record<string, { version: string; url: string; sha256: string }>> = {};

/** Why the proofs cannot be checked where no place gave a proof system. */
const NONE = `no proof system: set ${TLAPM_VARIABLE} to a tlapm executable`;

/** The environment the proof system runs in: the host's, without
 * the variables through which tlapm takes options (`TLAPM_CACHE_DIR`,
 * `TLAPM_SMT_SOLVER` and the like). */
export function tlapmEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const clean: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(env)) if (!/^TLAPM/i.test(name)) clean[name] = value;
  return clean;
}

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

function isDir(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

/** How a program ended that did not end well: with its status, or,
 * where a signal ended it and it has none, before it finished. */
export function endedAs(status: number | null): string {
  return status === null ? "was ended before it finished" : `ended with status ${status}`;
}

/** A line of the stack the proof system prints where it ends badly. */
const STACK_LINE = /^(?:Raised|Re-raised|Called) (?:at|from|by) /;

/** A failed discovery can end with a stack trace. Preserve the last
 * line and show the start of the diagnostic before it (guards-47). */
function discoveryDiagnostic(stderr: string): string {
  const lines = stderr.split("\n").map((line) => line.trim()).filter(Boolean);
  const first = lines[0];
  const last = lines.at(-1);
  if (last === undefined) return "";
  if (first === last) return last;
  const points = [...first];
  const start = points.length > 240 ? points.slice(0, 239).join("") + "…" : first;
  return `${start} … ${last}`;
}

/** The first line a program printed for one of its options, or why
 * there is none. */
function askOf(program: string, option: string, env: NodeJS.ProcessEnv): { said: string } | { failed: string } {
  const ran = spawnSync(program, [option], { env: tlapmEnv(env), encoding: "utf8", timeout: 60_000, windowsHide: true });
  if (ran.error !== undefined) return { failed: ran.error.message };
  if (ran.status !== 0) {
    const words = discoveryDiagnostic(ran.stderr ?? "");
    return { failed: `${option} ${endedAs(ran.status)}${words === "" ? "" : `: ${words}`}` };
  }
  const said = `${ran.stdout ?? ""}`.split("\n").map((line) => line.trim()).find((line) => line !== "") ?? "";
  return said === "" ? { failed: `${option} printed nothing` } : { said };
}

/**
 * The solvers a proof system would run, read from what `--config`
 * prints: each line `<name> version == "<version>"` in order, without
 * the line of `SMT`, its name for the solver it takes by default,
 * which another line names. None where it prints no such line.
 */
export function solversOf(printed: string): string[] {
  const solvers: string[] = [];
  for (const line of printed.replace(/\r\n/g, "\n").split("\n")) {
    const found = /^(\S(?:.*\S)?) version == "(.*)"\s*$/.exec(line);
    if (found === null || found[1] === "SMT") continue;
    const one = `${found[1]} (${found[2]})`;
    if (!solvers.includes(one)) solvers.push(one);
  }
  return solvers;
}

/** What a proof system says of its solvers; none where it does not say. */
function askSolvers(program: string, env: NodeJS.ProcessEnv): string[] {
  const ran = spawnSync(program, ["--config"], { env: tlapmEnv(env), encoding: "utf8", timeout: 60_000, windowsHide: true });
  return ran.error !== undefined || ran.status !== 0 ? [] : solversOf(`${ran.stdout ?? ""}`);
}

/** The proof system a program is, asked for its version, its
 * standard modules and its solvers, or why it is none. */
function proofSystemAt(program: string, named: string, variable: string | null, pinned: boolean, env: NodeJS.ProcessEnv): ProofSystem {
  const fix = variable === null ? "" : ` \u2014 set ${variable} to a tlapm executable`;
  const version = askOf(program, "--version", env);
  if ("failed" in version) return { kind: "none", cause: `${named} does not run as tlapm: ${version.failed}${fix}` };
  const where = askOf(program, "--where", env);
  if ("failed" in where) return { kind: "none", cause: `${named} does not run as tlapm: ${where.failed}${fix}` };
  if (!isDir(where.said)) {
    return { kind: "none", cause: `${named} names ${where.said} as its standard modules, which is no folder${fix}` };
  }
  return { kind: "found", program, version: version.said, stdlib: where.said, solvers: askSolvers(program, env), pinned, variable };
}

/** One place Spex looks: a proof system, why the one there cannot be
 * used, or null to look in the next place. */
type Place = (env: NodeJS.ProcessEnv) => ProofSystem | null;

/** The file the variable names, used as it is, and named in a result
 * as not a pinned copy. */
const fromVariable: Place = (env) => {
  const named = env[TLAPM_VARIABLE]?.trim();
  if (!named) return null;
  const program = resolve(named);
  if (!isFile(program)) {
    return { kind: "none", cause: `${TLAPM_VARIABLE} names ${named}, which is no file \u2014 set it to a tlapm executable` };
  }
  return proofSystemAt(program, `${TLAPM_VARIABLE} (${named})`, TLAPM_VARIABLE, false, env);
};

/** Where Spex looks for the proof system (DR-252): the variable alone,
 * since no release is pinned to keep under the Spex home. */
const PLACES: readonly Place[] = [fromVariable];

/** Find the proof system. It never throws: without one the proofs
 * are not accepted, and the rest of a guard is checked all the same. */
export function findProofSystem(env: NodeJS.ProcessEnv = process.env): ProofSystem {
  for (const place of PLACES) {
    const found = place(env);
    if (found !== null) return found;
  }
  return { kind: "none", cause: NONE };
}

/** The words of the command line after the program, for the proof
 * file `<proofs>.tla` and the module of its statements `<proved>.tla`
 * in the folder it runs in. Every path is relative to that folder. */
export function tlapmArgs(proofs: string, proved: string): string[] {
  return ["--strict", "--cache-dir", "cache", `${proofs}.tla`, `${proved}.tla`];
}

/** A place tlapm names in a module. */
export type TlapmPlace = { module: string; line: number; col: number };

/** What a run of tlapm said of the modules it was given. */
export type TlapmVerdict =
  | { kind: "proved" }
  /** It did not prove everything: the first thing it reports, with
   * its place where it names one. */
  | { kind: "not proved"; what: "failed" | "omitted" | "missing" | "said"; place: TlapmPlace | null; words: string };

/** `File "./<module>.tla", line L, character(s) C…` as a place. */
function placeOf(line: string): TlapmPlace | null {
  const found = /File "(?:\.\/)?([^"]+?)\.tla", line (\d+), characters? (\d+)/.exec(line);
  return found === null ? null : { module: found[1], line: Number(found[2]), col: Number(found[3]) };
}

/**
 * Read what tlapm printed, on both its outputs in order, for the
 * modules it was given. They are proved only where it exited 0 and,
 * for each module, printed the line of the module's span followed by
 * `[INFO]: All K obligation(s) proved.` with K at least 1, and
 * printed no line of an error, of a proof omitted or missing, or of a
 * proof incomplete.
 */
export function tlapmVerdict(printed: string, status: number | null, modules: readonly string[]): TlapmVerdict {
  const lines = printed.replace(/\r\n/g, "\n").split("\n");
  for (const [at, line] of lines.entries()) {
    if (line.startsWith("[ERROR]: Could not prove or check")) {
      const before = lines.slice(0, at).reverse().find((one) => one.startsWith("File "));
      return { kind: "not proved", what: "failed", place: before === undefined ? null : placeOf(before), words: line.slice(9).trim() };
    }
  }
  for (const line of lines) {
    if (line.startsWith("Omitted proof at ")) return { kind: "not proved", what: "omitted", place: placeOf(line), words: line };
    if (line.startsWith("Missing proof at ")) return { kind: "not proved", what: "missing", place: placeOf(line), words: line };
  }
  const bad = lines.find((line) => line.startsWith("[ERROR]:") || line.startsWith("Proof incomplete"));
  if (bad !== undefined) return { kind: "not proved", what: "said", place: null, words: bad.replace(/^\[ERROR\]:\s*/, "") };
  if (status !== 0) {
    // Its own words, not a line of the stack it prints under them.
    const words = lines.map((line) => line.trim()).filter((line) => line !== "" && !line.startsWith("(*") && !STACK_LINE.test(line)).at(-1) ?? "";
    return { kind: "not proved", what: "said", place: null, words: `it ${endedAs(status)}${words === "" ? "" : `: ${words}`}` };
  }
  for (const module of modules) {
    const span = new RegExp(`^File "\\./${module.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.tla", line \\d+, character \\d+ to line \\d+, character \\d+:$`);
    const at = lines.findIndex((line, index) => span.test(line) && /^\[INFO\]: All [1-9]\d* obligations? proved\.$/.test(lines[index + 1] ?? ""));
    if (at < 0) return { kind: "not proved", what: "said", place: null, words: `it did not report every obligation of ${module} proved` };
  }
  return { kind: "proved" };
}
