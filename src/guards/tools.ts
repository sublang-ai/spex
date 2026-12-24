// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-106), DR-270: `spex guard tools` says how
 * `spex verify` would find Java, TLC and the proof system now
 * (guards-9, guards-47), by the code `spex verify` finds them with, so
 * that the `guard` skill restates none of those rules. It asks Java
 * and the proof system what they are, fetches nothing, checks no guard
 * and writes nothing. It judges nothing either: it exits 0 whatever it
 * finds, since which tool a person needs depends on what they run.
 */

import { misuse } from "../commands/run.js";
import { findProofSystem } from "./tlapm.js";
import { TLC_PIN, findJava, lookJar } from "./tlc.js";
import { GuardError } from "./types.js";

const COMMAND = "guard tools";

/** A tool that is not there, with the cause `spex verify` gives. */
function none(error: unknown): string {
  if (error instanceof GuardError) return `none \u2014 ${error.message}`;
  throw error;
}

function javaLine(env: NodeJS.ProcessEnv): string {
  try {
    const { java, javaVersion } = findJava(env);
    return `${javaVersion}, ${java === "java" ? "on the path" : "from JAVA_HOME"}`;
  } catch (error) {
    return none(error);
  }
}

function tlcLine(env: NodeJS.ProcessEnv): string {
  try {
    const { named, pinned, there } = lookJar(env);
    if (named) return pinned ? `${TLC_PIN.version}, the pinned copy, from SPEX_TLC_JAR` : "not the pinned copy, from SPEX_TLC_JAR";
    return there
      ? `${TLC_PIN.version}, the pinned copy, in the Spex home`
      : `${TLC_PIN.version}, not downloaded yet \u2014 spex verify downloads it where it first needs TLC`;
  } catch (error) {
    // A jar that is there and cannot be read stops a run with what the
    // system said, so the line says it and the other tools are told.
    if (error instanceof Error && typeof (error as NodeJS.ErrnoException).code === "string") return `none \u2014 ${error.message}`;
    return none(error);
  }
}

function proofLines(env: NodeJS.ProcessEnv): string[] {
  const proof = findProofSystem(env);
  if (proof.kind === "none") return [`none \u2014 ${proof.cause}`];
  const { solvers } = proof;
  return [
    `${proof.version}, from ${proof.variable ?? "its pinned copy"}`,
    `  its solvers: ${solvers.length === 0 ? "it names none" : solvers.join(", ")}`,
  ];
}

export async function tools(words: string[]): Promise<number> {
  const word = words[0];
  if (word !== undefined) {
    const cause = word.startsWith("-") && word !== "-" ? `unknown option ${word}` : `unexpected argument ${word}`;
    process.stderr.write(`spex ${COMMAND}: ${misuse(COMMAND, cause).message}\n`);
    return 1;
  }
  const env = process.env;
  const [proof, ...solvers] = proofLines(env);
  process.stdout.write([`Java: ${javaLine(env)}`, `TLC: ${tlcLine(env)}`, `Proof system: ${proof}`, ...solvers].join("\n") + "\n");
  return 0;
}
