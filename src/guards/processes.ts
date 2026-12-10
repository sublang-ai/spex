// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-12), DR-252: the processes a run starts,
 * each of a binding's commands and the copy's own process alike. A
 * process is stopped at the time limit, and whatever it started is
 * stopped with it: at the limit, when it ends, and when the run is
 * interrupted. The run never waits for what such a process prints:
 * standard error goes to a file, read once the process has ended, and
 * standard output is dropped or goes to a file the caller names.
 *
 * When a process ends by itself, what it left running is noted
 * before it is stopped, so that the caller can say so.
 *
 * On POSIX a process leads a group of its own and the whole group is
 * killed. A process that has left that group, by starting a session
 * of its own, is found only on Linux, and only where an entry of its
 * environment holds the run's mark: `/proc` shows every process's
 * group and environment. On macOS it is neither found nor stopped.
 * On Windows `taskkill /T /F` stops a process with all it started; it
 * finds them only while the process itself still runs, so what a
 * process left behind when it ended by itself is neither found nor
 * stopped.
 */

import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { closeSync, fstatSync, openSync, readFileSync, readSync, readdirSync } from "node:fs";

/** How one process ended. */
export type Ran = {
  /** Its exit status; null where a signal ended it. */
  code: number | null;
  /** It was stopped at the time limit. */
  timedOut: boolean;
  /** The end of what it wrote on standard error. */
  errors: string;
  /** Why it could not start, where it could not. */
  failed: string | null;
  /** It ended by itself and left a process it started running, which
   * was then stopped. Always false on Windows, which cannot see one. */
  left: boolean;
};

/** What `runProcess` needs beside the program and its words. */
export type RunOptions = {
  cwd: string;
  env: NodeJS.ProcessEnv;
  /** The time limit. */
  seconds: number;
  /** A file to hold what the process writes on standard error. */
  errors: string;
  /** A file to hold what it writes on standard output; dropped where
   * none is named. Where it is `errors`, both go to that one file in
   * the order written. */
  output?: string;
  /** A file whose bytes the process reads on standard input, then
   * the end of the input; none where it reads nothing. A file, and no
   * pipe, so that nothing the run holds waits on the process. */
  input?: string;
  /** Text that an entry of the environment of every process the run
   * starts holds, as a path in `env` that no other process names. On
   * Linux a process that holds it is the run's, though it left the
   * group. */
  mark?: string;
};

/** The most of a process's standard error that is read back. */
const MOST_ERRORS = 8000;

/** Each process running, with its mark. */
const running = new Map<ChildProcess, string | undefined>();
let hooked = false;

/**
 * On Linux, the processes other than this one that are not ended
 * and are of the group `group` or hold `mark` in an entry of their
 * environment; null where `/proc` cannot be read. A process that has
 * ended and is not yet collected is not counted.
 */
function linuxMembers(group: number, mark: string | undefined): number[] | null {
  if (process.platform !== "linux") return null;
  let names: string[];
  try {
    names = readdirSync("/proc");
  } catch {
    return null;
  }
  const found: number[] = [];
  for (const name of names) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    if (pid === process.pid) continue;
    let fields: string[];
    try {
      // After the name, which is in brackets: the state, the parent,
      // the group.
      const stat = readFileSync(`/proc/${name}/stat`, "utf8");
      fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    } catch {
      continue;
    }
    if (fields[0] === "Z" || fields[0] === "X" || fields[0] === "x") continue;
    if (Number(fields[2]) === group) {
      found.push(pid);
      continue;
    }
    if (mark === undefined) continue;
    try {
      if (readFileSync(`/proc/${name}/environ`, "latin1").split("\0").some((entry) => entry.includes(mark))) {
        found.push(pid);
      }
    } catch {
      // Another user's process, or one that has just ended.
    }
  }
  return found;
}

/** Whether a process of the group `group`, or on Linux one that holds
 * `mark`, still runs. Never on Windows, which cannot see one. */
function anyLeft(group: number, mark: string | undefined): boolean {
  if (process.platform === "win32") return false;
  const members = linuxMembers(group, mark);
  if (members !== null) return members.length > 0;
  try {
    process.kill(-group, 0);
    return true;
  } catch (error) {
    // EPERM: a process of the group runs as another user.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Stop one process and every process it started. `ended` says the
 * process itself is gone already. */
function stop(child: ChildProcess, ended: boolean, mark: string | undefined): void {
  if (child.pid === undefined) return;
  if (process.platform === "win32") {
    if (!ended) {
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    }
    return;
  }
  const kill = (target: number): void => {
    try {
      process.kill(target, "SIGKILL");
    } catch {
      // Nothing of it is left.
    }
  };
  kill(-child.pid);
  if (mark === undefined) return;
  // A process found by its mark may start another as it is stopped:
  // look again until none is found, a few times at most.
  for (let round = 0; round < 5; round += 1) {
    const members = linuxMembers(child.pid, mark);
    if (members === null || members.length === 0) return;
    for (const pid of members) kill(pid);
  }
}

/** Stop every process still running, with all they started. Safe to
 * call at any time; it waits for nothing. */
export function stopProcesses(): void {
  for (const [child, mark] of running) stop(child, false, mark);
}

function endOf(file: string): string {
  try {
    const fd = openSync(file, "r");
    try {
      const size = fstatSync(fd).size;
      const length = Math.min(size, MOST_ERRORS);
      const bytes = Buffer.alloc(length);
      readSync(fd, bytes, 0, length, size - length);
      return bytes.toString("utf8");
    } finally {
      closeSync(fd);
    }
  } catch {
    return "";
  }
}

/**
 * Run one program to its end or to the time limit, whichever comes
 * first. What it prints on standard output is dropped, or kept in the
 * file `output` names. When it ends, however it ends, every process
 * it started that can be found is stopped too; where it ended by
 * itself, `left` says whether one was still running.
 */
export function runProcess(program: string, args: readonly string[], options: RunOptions): Promise<Ran> {
  if (!hooked) {
    hooked = true;
    process.on("exit", stopProcesses);
  }
  return new Promise((resolve) => {
    const errors = openSync(options.errors, "w");
    const input = options.input === undefined ? null : openSync(options.input, "r");
    const output =
      options.output === undefined ? null : options.output === options.errors ? errors : openSync(options.output, "w");
    let child: ChildProcess;
    try {
      child = spawn(program, [...args], {
        cwd: options.cwd,
        env: options.env,
        // No pipe: a process left behind cannot hold one open.
        stdio: [input ?? "ignore", output ?? "ignore", errors],
        // A group of its own on POSIX, so the whole group can be stopped.
        detached: process.platform !== "win32",
        windowsHide: true,
      });
    } catch (error) {
      resolve({ code: null, timedOut: false, errors: "", failed: error instanceof Error ? error.message : String(error), left: false });
      return;
    } finally {
      closeSync(errors);
      if (input !== null) closeSync(input);
      if (output !== null && output !== errors) closeSync(output);
    }
    const { mark } = options;
    running.set(child, mark);
    let timedOut = false;
    let settled = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stop(child, false, mark);
      child.kill("SIGKILL");
    }, options.seconds * 1000);
    const settle = (code: number | null, failed: string | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      running.delete(child);
      // What it left running, seen before it is stopped.
      const left = !timedOut && failed === null && child.pid !== undefined && anyLeft(child.pid, mark);
      stop(child, true, mark);
      resolve({ code, timedOut, errors: endOf(options.errors), failed, left });
    };
    child.on("error", (error) => {
      // Only a process that never started ends here.
      if (child.pid === undefined) settle(null, error.message);
    });
    child.on("exit", (code) => settle(code, null));
  });
}

/**
 * The cause a process gave for ending early: the last line of its
 * standard error that is neither Node's `Node.js v…` line nor a line
 * of a stack, starting `at `. Empty where it wrote none.
 */
export function lastWords(errors: string): string {
  const lines = errors
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !/^Node\.js v/.test(line) && !line.startsWith("at "));
  return lines.length === 0 ? "" : lines[lines.length - 1];
}
