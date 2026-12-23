// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-93), DR-243: what `spex verify` says on
 * standard error while it runs. A guard can take minutes, and its block
 * is printed when its checks end, so each step is said as it begins.
 * `verify` starts and ends it; until it is started, saying a step does
 * nothing, as where a guard's probe calls `checkGuard` alone.
 */

/** A step of a guard's checks, as a person waits for it. */
export type Step =
  | { kind: "read" | "agent" | "tools" | "model" | "code" }
  | { kind: "fault" | "proofs"; at: number; of: number };

/** Where the lines go: standard error, or a stand-in of the tests. */
export type Sink = { write(text: string): unknown; columns?: number };

const WORDS = {
  read: "reading the guard",
  agent: "the agent is bringing the guard in step",
  tools: "finding Java, TLC and the proof system",
  model: "checking the model",
  code: "testing the code",
} as const;

function wordsOf(step: Step): string {
  if (step.kind === "fault") return `trying kept fault ${step.at} of ${step.of}`;
  if (step.kind === "proofs") return `checking the proofs, ${step.at} of ${step.of}`;
  return WORDS[step.kind];
}

/** The time a step has taken: `45s`, `1m 12s`, `15m 03s`. */
export function elapsed(milliseconds: number): string {
  const whole = Math.max(0, Math.floor(milliseconds / 1000));
  if (whole < 60) return `${whole}s`;
  return `${Math.floor(whole / 60)}m ${String(whole % 60).padStart(2, "0")}s`;
}

/** The text cut to fit on one line of the terminal, one column short of
 * its width, so that it never wraps and can be cleared. A width that is
 * not known, or that the terminal gives as 0, counts as 80. A character
 * outside ASCII may take two columns. */
export function fitted(text: string, columns: number | undefined): string {
  let room = (columns !== undefined && columns > 0 ? columns : 80) - 1;
  let kept = "";
  for (const char of text) {
    room -= char > "\x7f" ? 2 : 1;
    if (room < 0) break;
    kept += char;
  }
  return kept;
}

/** Back to the start of the line, and all of it erased. */
const CLEAR = "\r\x1b[K";

/** What one run says while it checks `guards` guards: with `live`, one
 * line rewritten in place with the step's time; else a line for each
 * step, with neither time nor control character. */
export class Progress {
  private guard = "";
  private step: { text: string; since: number } | null = null;
  private drawn = false;
  private toolsSaid = false;
  private readonly timer: NodeJS.Timeout | null;

  constructor(
    private readonly sink: Sink,
    private readonly live: boolean,
    private readonly guards: number,
    private readonly now: () => number = Date.now,
  ) {
    // The timer keeps no process running that has nothing else to do.
    this.timer = live ? setInterval(() => this.draw(), 1000).unref() : null;
  }

  /** The guard whose steps follow, the `at`th of the run. */
  on(name: string, at: number): void {
    this.guard = `${name} (${at} of ${this.guards})`;
    this.step = null;
  }

  say(step: Step): void {
    // The tools are found once in a run.
    if (step.kind === "tools") {
      if (this.toolsSaid) return;
      this.toolsSaid = true;
    }
    const text = `${this.guard}: ${wordsOf(step)}`;
    if (this.step?.text === text) return;
    this.step = { text, since: this.now() };
    // Written here and not left to the timer: what follows can keep the
    // process from its timers for seconds.
    if (this.live) this.draw();
    else this.sink.write(`${text}\n`);
  }

  draw(): void {
    if (this.step === null) return;
    this.sink.write(`${CLEAR}${fitted(`${this.step.text}, ${elapsed(this.now() - this.step.since)}`, this.sink.columns)}`);
    this.drawn = true;
  }

  /** Take the line away before anything else is printed. It stays away
   * until the next step begins. */
  clear(): void {
    this.step = null;
    if (this.drawn) this.sink.write(CLEAR);
    this.drawn = false;
  }

  end(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.clear();
  }
}

let running: Progress | null = null;
let listening = false;

/** Start saying where a run of `guards` guards is. The line is rewritten
 * in place only where standard output is a terminal too: with it piped,
 * another program may write to the same terminal. */
export function startProgress(guards: number): void {
  // A reader that went away changes nothing of the run: without a
  // listener, a write that fails would end the process.
  if (!listening) {
    listening = true;
    process.stderr.on("error", () => {
      endProgress();
    });
  }
  const live = process.stdout.isTTY === true && process.stderr.isTTY === true && process.env.TERM !== "dumb";
  running = new Progress(process.stderr, live, guards);
}

export function progressOn(name: string, at: number): void {
  running?.on(name, at);
}

export function progress(step: Step): void {
  running?.say(step);
}

export function clearProgress(): void {
  running?.clear();
}

/** End it, the line taken away. */
export function endProgress(): void {
  const ended = running;
  running = null;
  ended?.end();
}
