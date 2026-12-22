// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
// The repository-system audit of the merge gate (release-33, DR-145).
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { parse } from "yaml";

const root = resolve(import.meta.dirname, "..");
const PROOF_HOST = (process.platform === "linux" && process.arch === "x64") || (process.platform === "darwin" && process.arch === "arm64");

// Every run of the installer in these tests is one the test can end. It runs in a process group
// of its own, as one a terminal started does; `within` waits for its end, and where it has not
// ended by then kills it with every process of it and fails with the step's name, so that neither
// a fetch that hangs nor a command of it outlives the test.
const installer = (dest, env) => {
  const run = { code: undefined, stdout: "", stderr: "" };
  run.child = spawn("bash", [join(root, "scripts/proof-system.sh"), dest], { env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  run.child.stdout.on("data", (text) => (run.stdout += text));
  run.child.stderr.on("data", (text) => (run.stderr += text));
  run.ended = new Promise((done) =>
    run.child.on("close", (code, signal) => {
      run.code = code ?? signal;
      done(run);
    }),
  );
  // A signal a test sends is part of what it tests, so one that is not sent fails the test.
  run.signal = (signal) => process.kill(-run.child.pid, signal);
  // The end of a run that must not outlive its test: here alone, processes already gone are no failure.
  run.kill = () => {
    try {
      run.signal("SIGKILL");
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  };
  run.within = async (step = "a fetch of the proof system", limit = 60_000) => {
    let timer;
    const late = new Promise((done) => (timer = setTimeout(() => done("late"), limit)));
    const first = await Promise.race([run.ended, late]);
    clearTimeout(timer);
    if (first !== "late") return run;
    run.kill();
    await run.ended;
    throw new Error(`${step}: not ended within ${limit / 1000} seconds, and killed with every process of it\n${run.stderr}`);
  };
  return run;
};
// A fetch run to its end, which gives what it printed; one that fails is told by its own words.
const fetched = async (dest, env) => {
  const run = await installer(dest, env).within();
  if (run.code !== 0) throw new Error(`a fetch of the proof system ended with ${run.code}\n${run.stderr}`);
  return run.stdout.trim();
};

test("release-33: fetches of the proof system that run at once each keep a whole one (release-35)", { skip: !PROOF_HOST && "the rolling build has no file for this host" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "spex-proof-system-"));
  try {
    const dest = join(dir, "kept builds");
    const remote = join(dir, "remote.tar.gz");
    // A release that holds one file, a proof system that says which build it is.
    const publish = (build, seconds) => {
      const tree = join(dir, `tree-${build}`);
      mkdirSync(join(tree, "tlapm", "bin"), { recursive: true });
      writeFileSync(join(tree, "tlapm", "bin", "tlapm"), `#!/bin/sh\necho "build ${build}"\n`);
      chmodSync(join(tree, "tlapm", "bin", "tlapm"), 0o755);
      execFileSync("tar", ["-czf", remote, "-C", tree, "tlapm"]);
      utimesSync(remote, seconds, seconds);
    };
    // A stand-in for curl: it takes its time, then gives the file where it is newer than the one kept.
    const bin = join(dir, "bin");
    mkdirSync(bin);
    writeFileSync(
      join(bin, "curl"),
      [
        "#!/usr/bin/env bash",
        'out=""; kept=""',
        'while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift ;; -z) kept="$2"; shift ;; esac; shift; done',
        'if [ -n "$kept" ] && [ -f "$kept" ] && [ ! "$REMOTE" -nt "$kept" ]; then exit 0; fi',
        "sleep 0.4",
        'cp -p "$REMOTE" "$out"',
        "",
      ].join("\n"),
    );
    chmodSync(join(bin, "curl"), 0o755);
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, REMOTE: remote };
    const fetch = () => fetched(dest, env);
    // Every run is waited for, so a failed one is told by its own words and nothing is left running.
    const all = async (runs) => {
      const ended = await Promise.allSettled(runs);
      for (const run of ended) if (run.status === "rejected") throw run.reason;
      return ended.map((run) => run.value);
    };
    const says = (tlapm) => execFileSync(tlapm, ["--version"], { encoding: "utf8" }).trim();
    const builds = () => readdirSync(join(dest, "builds")).sort();
    const now = Math.floor(Date.now() / 1000);

    // Three first fetches at once: each prints a proof system that is whole and runs.
    publish(1, now - 3600);
    const first = await all([fetch(), fetch(), fetch()]);
    for (const tlapm of first) assert.equal(says(tlapm), "build 1", `a whole proof system at ${tlapm}`);
    assert.deepEqual(readdirSync(dest).filter((name) => name.startsWith("fetch.")), [], "no run leaves its download behind");
    const current = () => join(dest, "builds", readFileSync(join(dest, "current"), "utf8").trim(), "tlapm", "bin", "tlapm");
    assert.ok(first.includes(current()), "the build named is one a run unpacked whole");

    // With nothing newer in the release, a run unpacks nothing and prints the build named.
    const before = builds();
    assert.equal(await fetch(), current());
    assert.deepEqual(builds(), before);

    // A newer file in the release: runs at once each get the new build, and a run that
    // is still proving with the earlier one keeps it.
    // The build named has stood for days by then: its day starts when it is replaced.
    const days = new Date((now - 3 * 86400) * 1000);
    const named = join(dest, "builds", readFileSync(join(dest, "current"), "utf8").trim());
    utimesSync(named, days, days);
    publish(2, now - 60);
    const second = await all([fetch(), fetch()]);
    for (const tlapm of second) assert.equal(says(tlapm), "build 2");
    assert.equal(says(join(named, "tlapm", "bin", "tlapm")), "build 1", "the build replaced still stands, for a run that is proving with it");

    // An hour later it stands yet, on a host whose find counts days either way.
    const hour = new Date((now - 3600) * 1000);
    utimesSync(named, hour, hour);
    await fetch();
    assert.equal(says(join(named, "tlapm", "bin", "tlapm")), "build 1", "a build replaced an hour ago is kept");

    // A day after it was replaced a build goes; the one named stays, however old.
    for (const name of builds()) utimesSync(join(dest, "builds", name), days, days);
    const kept = await fetch();
    assert.equal(kept, current());
    assert.equal(says(kept), "build 2");
    assert.deepEqual(builds(), [readFileSync(join(dest, "current"), "utf8").trim()], "only the build named is left");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("release-33: a newer proof system starts the day of the build it replaces alone (release-35)", { skip: !PROOF_HOST && "the rolling build has no file for this host" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "spex-proof-system-"));
  try {
    const dest = join(dir, "kept builds");
    const remote = join(dir, "remote.tar.gz");
    const publish = (build, seconds) => {
      const tree = join(dir, `tree-${build}`);
      mkdirSync(join(tree, "tlapm", "bin"), { recursive: true });
      writeFileSync(join(tree, "tlapm", "bin", "tlapm"), `#!/bin/sh\necho "build ${build}"\n`);
      chmodSync(join(tree, "tlapm", "bin", "tlapm"), 0o755);
      execFileSync("tar", ["-czf", remote, "-C", tree, "tlapm"]);
      utimesSync(remote, seconds, seconds);
    };
    // A stand-in for curl that gives the file where it is newer than the one kept.
    const bin = join(dir, "bin");
    mkdirSync(bin);
    writeFileSync(
      join(bin, "curl"),
      [
        "#!/usr/bin/env bash",
        'out=""; kept=""',
        'while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift ;; -z) kept="$2"; shift ;; esac; shift; done',
        'if [ -n "$kept" ] && [ -f "$kept" ] && [ ! "$REMOTE" -nt "$kept" ]; then exit 0; fi',
        'cp -p "$REMOTE" "$out"',
        "",
      ].join("\n"),
    );
    chmodSync(join(bin, "curl"), 0o755);
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, REMOTE: remote };
    const fetch = () => fetched(dest, env);
    const named = () => readFileSync(join(dest, "current"), "utf8").trim();
    const says = (tlapm) => execFileSync(tlapm, ["--version"], { encoding: "utf8" }).trim();
    const builds = () => readdirSync(join(dest, "builds")).sort();
    const now = Math.floor(Date.now() / 1000);

    // Every fetch finds a newer release: A, then B replacing A, then C replacing B.
    publish("A", now - 3 * 3600);
    await fetch();
    const a = named();
    publish("B", now - 2 * 3600);
    await fetch();
    const b = named();
    assert.notEqual(b, a);
    // A's day started when B replaced it; that day is now over. Nothing else is aged.
    const days = new Date((now - 2 * 86400) * 1000);
    utimesSync(join(dest, "builds", a), days, days);
    publish("C", now - 3600);
    const printed = await fetch();
    const c = named();
    assert.ok(c !== a && c !== b, "C is a build of its own");
    assert.equal(printed, join(dest, "builds", c, "tlapm", "bin", "tlapm"), "the path printed is C's");
    assert.equal(says(printed), "build C");
    assert.ok(!existsSync(join(dest, "builds", a)), "A, whose day was over, goes: a newer fetch gives it no new day");
    assert.equal(says(join(dest, "builds", b, "tlapm", "bin", "tlapm")), "build B", "B, replaced only now, stands");
    assert.deepEqual(builds(), [b, c].sort());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("release-33: a newer proof system starts the day of the build named when it is published, which another fetch may have named meanwhile (release-35)", { skip: !PROOF_HOST && "the rolling build has no file for this host" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "spex-proof-system-"));
  try {
    const dest = join(dir, "kept builds");
    const remote = join(dir, "remote.tar.gz");
    const publish = (build, seconds) => {
      const tree = join(dir, `tree-${build}`);
      mkdirSync(join(tree, "tlapm", "bin"), { recursive: true });
      writeFileSync(join(tree, "tlapm", "bin", "tlapm"), `#!/bin/sh\necho "build ${build}"\n`);
      chmodSync(join(tree, "tlapm", "bin", "tlapm"), 0o755);
      execFileSync("tar", ["-czf", remote, "-C", tree, "tlapm"]);
      utimesSync(remote, seconds, seconds);
    };
    const now = Math.floor(Date.now() / 1000);
    const days = new Date((now - 2 * 86400) * 1000);
    // A file whose time is two days ago, for the stand-in to give a folder that time with `touch -r`.
    const old = join(dir, "two-days-ago");
    writeFileSync(old, "");
    utimesSync(old, days, days);
    // A stand-in for curl that gives the file where it is newer than the one kept. Where
    // $OTHER names a build, it first does what another fetch would have done after this run
    // read `current` and before it publishes: it unpacks that build, ages it and names it.
    const bin = join(dir, "bin");
    mkdirSync(bin);
    writeFileSync(
      join(bin, "curl"),
      [
        "#!/usr/bin/env bash",
        'out=""; kept=""',
        'while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift ;; -z) kept="$2"; shift ;; esac; shift; done',
        'if [ -n "$kept" ] && [ -f "$kept" ] && [ ! "$REMOTE" -nt "$kept" ]; then exit 0; fi',
        'if [ -n "${OTHER:-}" ]; then',
        '  dest="$(dirname "$(dirname "$out")")"',
        '  other="$dest/builds/$OTHER"',
        '  mkdir -p "$other/tlapm/bin"',
        '  printf \'#!/bin/sh\\necho "build C"\\n\' > "$other/tlapm/bin/tlapm"',
        '  chmod 755 "$other/tlapm/bin/tlapm"',
        '  cp -p "$REMOTE" "$other/$(basename "$out")"',
        '  touch -r "$OLD" "$other"',
        '  printf \'%s\\n\' "$OTHER" > "$dest/current"',
        "fi",
        'cp -p "$REMOTE" "$out"',
        "",
      ].join("\n"),
    );
    chmodSync(join(bin, "curl"), 0o755);
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, REMOTE: remote, OLD: old };
    const fetch = (more = {}) => fetched(dest, { ...env, ...more });
    const named = () => readFileSync(join(dest, "current"), "utf8").trim();
    const says = (tlapm) => execFileSync(tlapm, ["--version"], { encoding: "utf8" }).trim();
    const builds = () => readdirSync(join(dest, "builds")).sort();

    // A, replaced long ago by C, which another fetch named while this one was on its way:
    // this run starts from A, and C is the build B replaces.
    publish("A", now - 3 * 3600);
    await fetch();
    const a = named();
    utimesSync(join(dest, "builds", a), days, days);
    publish("B", now - 3600);
    const c = "build.Cother";
    const printed = await fetch({ OTHER: c });
    const b = named();
    assert.ok(b !== a && b !== c, "B is a build of its own");
    assert.equal(printed, join(dest, "builds", b, "tlapm", "bin", "tlapm"), "the path printed is B's");
    assert.equal(says(printed), "build B", "current names B");
    assert.equal(says(join(dest, "builds", c, "tlapm", "bin", "tlapm")), "build C", "C, named when B was published, is the build B replaced: its day starts then, though its folder was old");
    assert.ok(!existsSync(join(dest, "builds", a)), "A, replaced long ago, goes: the build this run started from gets no new day");
    assert.deepEqual(builds(), [b, c].sort());

    // `current` naming a build that is gone: the next fetch makes nothing of that name.
    writeFileSync(join(dest, "current"), "build.Gone00\n");
    publish("D", now - 60);
    await fetch();
    assert.ok(!existsSync(join(dest, "builds", "build.Gone00")), "no file stands for the build that was gone");
    assert.ok(builds().every((name) => statSync(join(dest, "builds", name)).isDirectory()));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A folder of kept builds, a release of one file and stand-ins on the path, for fetches whose
// turns are watched. Time stands in: the stand-in for mv gives a build the time of a folder that
// has stood two days as it names it, so a build that is replaced without being given its day, or
// that a fetch takes for one replaced, goes with that fetch. A fetch run with ROLE=first stops at
// that rename, says so in `at-rename` and goes on once `go` is there; one that waits its turn says
// so in `waiting` and waits for `go` and then for the turn to be down or the first fetch to have
// ended, or not at all with NO_WAIT, so that no step is as long as a clock says. The stand-in for
// mkdir says so in `paused` and waits for `go` before it makes the turn with PAUSE=before, and
// once it has made it with PAUSE=made; the stand-in for rmdir does so before it takes the turn
// down with PAUSE=release: each is stopped by a signal there as mkdir or rmdir would be. Where
// $OTHER names a build, the stand-in for curl first does what another fetch would have done
// meanwhile: it gives the build named its day and names that one, two days old.
const namingFixture = () => {
  const dir = mkdtempSync(join(tmpdir(), "spex-proof-system-"));
  const dest = join(dir, "kept builds");
  const remote = join(dir, "remote.tar.gz");
  const marks = join(dir, "marks");
  const bin = join(dir, "bin");
  mkdirSync(marks);
  mkdirSync(bin);
  const now = Math.floor(Date.now() / 1000);
  const days = new Date((now - 2 * 86400) * 1000);
  const old = join(dir, "two-days-ago");
  writeFileSync(old, "");
  utimesSync(old, days, days);
  const stand = (name, lines) => {
    writeFileSync(join(bin, name), ["#!/usr/bin/env bash", ...lines, ""].join("\n"));
    chmodSync(join(bin, name), 0o755);
  };
  const untilGo = 'while [ -d "$MARKS" ] && [ ! -e "$MARKS/go" ]; do PATH="$REAL" sleep 0.05; done';
  stand("curl", [
    'out=""; kept=""',
    'while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift ;; -z) kept="$2"; shift ;; esac; shift; done',
    'if [ -n "${OTHER:-}" ]; then',
    '  dest="$(dirname "$(dirname "$out")")"',
    '  other="$dest/builds/$OTHER"',
    '  mkdir -p "$other/tlapm/bin"',
    '  printf \'#!/bin/sh\\necho "build other"\\n\' > "$other/tlapm/bin/tlapm"',
    '  chmod 755 "$other/tlapm/bin/tlapm"',
    '  cp -p "$REMOTE" "$other/$(basename "$out")"',
    '  touch -r "$OLD" "$other"',
    '  touch "$dest/builds/$(head -n 1 "$dest/current")"',
    '  printf \'%s\\n\' "$OTHER" > "$dest/current"',
    "fi",
    'if [ -n "$kept" ] && [ -f "$kept" ] && [ ! "$REMOTE" -nt "$kept" ]; then exit 0; fi',
    'cp -p "$REMOTE" "$out"',
  ]);
  stand("mv", [
    'to="${@: -1}"',
    'if [ "$(basename "$to")" = current ]; then',
    '  from="${@: -2:1}"',
    '  touch -r "$OLD" "$(dirname "$to")/builds/$(head -n 1 "$from")"',
    '  if [ "${ROLE:-}" = first ]; then',
    '    : > "$MARKS/at-rename"',
    `    ${untilGo}`,
    "  fi",
    "fi",
    'PATH="$REAL" exec mv "$@"',
  ]);
  stand("sleep", [
    ': > "$MARKS/waiting"',
    'if [ -n "${NO_WAIT:-}" ]; then exit 0; fi',
    untilGo,
    'while [ -d "$MARKS" ] && [ -d "$TURN" ] && [ ! -e "$MARKS/first-ended" ]; do PATH="$REAL" sleep 0.05; done',
  ]);
  stand("mkdir", [
    'if [ "${@: -1}" = "$TURN" ]; then',
    '  case "${PAUSE:-}" in',
    `    before) : > "$MARKS/paused"; ${untilGo} ;;`,
    `    made) PATH="$REAL" mkdir "$@" || exit; : > "$MARKS/paused"; ${untilGo}; exit 0 ;;`,
    "  esac",
    "fi",
    'PATH="$REAL" exec mkdir "$@"',
  ]);
  stand("rmdir", [
    'if [ "${PAUSE:-}" = release ] && [ "${@: -1}" = "$TURN" ]; then',
    '  : > "$MARKS/paused"',
    `  ${untilGo}`,
    "fi",
    'PATH="$REAL" exec rmdir "$@"',
  ]);
  const turn = join(dest, "turn");
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, REAL: process.env.PATH, REMOTE: remote, OLD: old, MARKS: marks, TURN: turn };
  const started = [];
  // Let go of every fetch that waits on the test.
  const release = () => {
    for (const mark of ["go", "first-ended"]) writeFileSync(join(marks, mark), "");
  };
  // Wait for what a step shows of itself. A step that shows nothing within the limit has failed:
  // the wait ends with its name, so that the test goes on to stop what it started.
  const until = async (met, step, limit = 60_000) => {
    const end = Date.now() + limit;
    while (!met()) {
      if (Date.now() > end) throw new Error(`${step}: nothing came of it within ${limit / 1000} seconds`);
      await new Promise((next) => setTimeout(next, 20));
    }
  };
  return {
    dir,
    dest,
    marks,
    now,
    days,
    turn,
    until,
    release,
    // A release that holds one file, a proof system that says which build it is.
    publish: (build, seconds) => {
      const tree = join(dir, `tree-${build}`);
      mkdirSync(join(tree, "tlapm", "bin"), { recursive: true });
      writeFileSync(join(tree, "tlapm", "bin", "tlapm"), `#!/bin/sh\necho "build ${build}"\n`);
      chmodSync(join(tree, "tlapm", "bin", "tlapm"), 0o755);
      execFileSync("tar", ["-czf", remote, "-C", tree, "tlapm"]);
      utimesSync(remote, seconds, seconds);
    },
    // A fetch started for the test to watch.
    start: (more = {}) => {
      const run = installer(dest, { ...env, ...more });
      if (more.ROLE === "first") run.ended.then(() => existsSync(marks) && writeFileSync(join(marks, "first-ended"), ""));
      started.push(run);
      return run;
    },
    // A fetch that has no turn to wait for, run to its end.
    fetch: async (more = {}) => {
      const run = installer(dest, { ...env, NO_WAIT: "1", ...more });
      started.push(run);
      await run.within();
      return { status: run.code, stdout: run.stdout, stderr: run.stderr };
    },
    // End the test: every fetch it started is let go, one that does not end in ten seconds is
    // killed with every process of it, and the folder goes.
    stop: async () => {
      release();
      await until(() => started.every((run) => run.code !== undefined), "the fetches on their way to their ends", 10_000).catch(() => {});
      for (const run of started) if (run.code === undefined) run.kill();
      await Promise.all(started.map((run) => run.ended));
      rmSync(dir, { recursive: true, force: true });
    },
    named: () => readFileSync(join(dest, "current"), "utf8").trim(),
    tlapm: (build) => join(dest, "builds", build, "tlapm", "bin", "tlapm"),
    says: (tlapm) => execFileSync(tlapm, ["--version"], { encoding: "utf8" }).trim(),
    builds: () => readdirSync(join(dest, "builds")).sort(),
    left: () => readdirSync(dest).filter((name) => name !== "builds" && name !== "current"),
  };
};

test("release-33: fetches of the proof system take turns, a turn never taken from the fetch that holds it, and each gives the build it replaces a whole day (release-35)", { skip: !PROOF_HOST && "the rolling build has no file for this host" }, async () => {
  const { dest, marks, now, days, turn, until, release, publish, fetch, start, stop, named, tlapm, says, builds, left } = namingFixture();
  try {
    const waiting = () => existsSync(join(marks, "waiting"));
    const ended = (run) => run.code !== undefined;

    // The build both fetches start from.
    publish(1, now - 3600);
    assert.equal((await fetch()).status, 0);
    const begun = named();
    assert.deepEqual(left(), [], "the fetch left no turn");

    // A newer file in the release. The first fetch is stopped at the rename that names its build,
    // in its turn, after it read `current` and gave the build named there its day.
    publish(2, now - 60);
    const first = start({ ROLE: "first" });
    await until(() => existsSync(join(marks, "at-rename")) || ended(first) || waiting(), "the first fetch on its way to its rename");
    assert.ok(!waiting(), "the first fetch found no turn standing");
    assert.ok(!ended(first), `the first fetch stands at its rename: ${first.stderr}`);
    assert.equal(named(), begun, "which names nothing yet");
    // It stands there for long: its turn and the day it gave are two days old, and it is no less
    // the fetch that holds the turn.
    utimesSync(turn, days, days);
    utimesSync(join(dest, "builds", begun), days, days);
    // The second comes to name its own meanwhile: it waits, where a fetch that took the turn
    // would read the same `current`, name its build, and leave it to be replaced without a day.
    const second = start();
    await until(() => waiting() || ended(second), "the second fetch on its way to its turn");
    assert.ok(!ended(second), "the second fetch takes no turn from the first, however long that one has stood");
    assert.equal(named(), begun);
    assert.ok(existsSync(turn), "the first fetch's turn stands");
    release();
    await until(() => ended(first) && ended(second), "both fetches on their way to their ends");
    assert.deepEqual([first.code, second.code], [0, 0], `${first.stderr}${second.stderr}`);
    const [one, two] = [first.stdout.trim(), second.stdout.trim()];

    // The first named its build and removed in its turn, the second after it, in place of the
    // first's build: each run's proof system stands, though every build looked two days old as it
    // was named, and so does the one both started from, whose day started once the first had named.
    assert.equal(two, tlapm(named()), "the second fetch named its build after the first");
    assert.notEqual(one, two);
    assert.equal(says(one), "build 2", "the first fetch's proof system stands: the second gave it its day");
    assert.equal(says(two), "build 2");
    assert.equal(says(tlapm(begun)), "build 1", "the build both started from stands: its day is a whole one from when it was replaced");
    assert.equal(builds().length, 3);
    assert.deepEqual(left(), [], "no turn and no download is left");
  } finally {
    await stop();
  }
});

test("release-33: a fetch of the proof system that gets no turn ends and names what holds it, taking down nothing (release-35)", { skip: !PROOF_HOST && "the rolling build has no file for this host" }, async () => {
  const { marks, now, days, turn, publish, fetch, stop, named, tlapm, says, builds, left } = namingFixture();
  try {
    publish(1, now - 3600);
    assert.equal((await fetch()).status, 0);
    const begun = named();
    const before = builds();

    // A turn that has stood two days, one made just now, and a file in its place: a fetch takes
    // none of them down, with a newer file in the release or with none.
    const obstacles = [() => (mkdirSync(turn), utimesSync(turn, days, days)), () => (rmSync(turn, { recursive: true }), mkdirSync(turn)), () => (rmSync(turn, { recursive: true }), writeFileSync(turn, ""))];
    for (const [at, obstacle] of obstacles.entries()) {
      rmSync(join(marks, "waiting"), { force: true });
      obstacle();
      if (at === 1) publish(2, now - 60);
      const refused = await fetch();
      assert.equal(refused.status, 1, refused.error?.message);
      assert.ok(refused.stderr.includes(`proof-system: ${turn} is held by a run that is naming a build or removing builds`), refused.stderr);
      assert.equal(refused.stdout, "");
      assert.ok(existsSync(join(marks, "waiting")), "the fetch waited for its turn");
      assert.equal(named(), begun, "nothing is named");
      assert.deepEqual(builds(), before, "nothing is removed, and a build the fetch unpacked goes with it");
      assert.deepEqual(left(), ["turn"], "what stood in the way stands");
    }

    // Once a person removed it, the next fetch names its build and leaves no turn.
    rmSync(turn, { recursive: true });
    const next = await fetch();
    assert.equal(next.status, 0, next.stderr);
    assert.equal(says(next.stdout.trim()), "build 2");
    assert.equal(next.stdout.trim(), tlapm(named()));
    assert.equal(says(tlapm(begun)), "build 1", "the build replaced was given its day");
    assert.deepEqual(left(), []);
  } finally {
    await stop();
  }
});

test("release-33: a fetch of the proof system that finds nothing newer gives the build another fetch named meanwhile, and removes it no more than its own (release-35)", { skip: !PROOF_HOST && "the rolling build has no file for this host" }, async () => {
  const { now, publish, fetch, stop, named, tlapm, says, builds, left } = namingFixture();
  try {
    publish(1, now - 3600);
    const first = await fetch();
    assert.equal(first.status, 0, first.stderr);
    assert.equal(says(first.stdout.trim()), "build 1");
    const begun = named();

    // Nothing newer in the release for this fetch, which read `current` when another named a build
    // of its own: that build is the one named when the fetch has its turn, two days old or not.
    const other = "build.Bother";
    const second = await fetch({ OTHER: other });
    assert.equal(second.status, 0, second.stderr);
    assert.equal(named(), other);
    assert.equal(second.stdout.trim(), tlapm(other), "the fetch gives the build named last");
    assert.equal(says(tlapm(other)), "build other", "which stands: a fetch removes no build that is named");
    assert.equal(says(tlapm(begun)), "build 1", "the build it started from stands for its day");
    assert.deepEqual(builds(), [begun, other].sort());
    assert.deepEqual(left(), []);
  } finally {
    await stop();
  }
});

test("release-33: a fetch of the proof system whose unpacked build was removed while it stood names nothing (release-35)", { skip: !PROOF_HOST && "the rolling build has no file for this host" }, async () => {
  const { dest, marks, now, until, release, publish, fetch, start, stop, named, tlapm, says, builds, left } = namingFixture();
  try {
    publish(1, now - 3600);
    assert.equal((await fetch()).status, 0);
    const begun = named();

    // The fetch stands before its turn with a build unpacked, long enough for another to take that
    // build for one a stopped run left and remove it, sparing the fetch's own folder.
    publish(2, now - 60);
    const run = start({ PAUSE: "before" });
    await until(() => existsSync(join(marks, "paused")) || run.code !== undefined, "the fetch on its way to its turn");
    assert.equal(run.code, undefined, run.stderr);
    const unpacked = builds().filter((name) => name !== begun);
    assert.equal(unpacked.length, 1, "the fetch unpacked its build");
    rmSync(join(dest, "builds", unpacked[0]), { recursive: true });
    release();
    await until(() => run.code !== undefined, "the fetch on its way to its end");

    assert.equal(run.code, 1, run.stderr);
    assert.ok(run.stderr.includes("proof-system: the build this run unpacked was removed while the run stood"), run.stderr);
    assert.equal(run.stdout, "");
    assert.equal(named(), begun, "no build that is gone is named");
    assert.equal(says(tlapm(begun)), "build 1");
    assert.deepEqual(builds(), [begun]);
    assert.deepEqual(left(), [], "no turn and no download is left");
    const next = await fetch();
    assert.equal(next.status, 0, next.stderr);
    assert.equal(says(next.stdout.trim()), "build 2", "the fetch run again names its build");
  } finally {
    await stop();
  }
});

test("release-33: a fetch of the proof system that is signalled, every process of it, as it makes its turn, names its build or takes its turn down does all of its turn and leaves none (release-35)", { skip: !PROOF_HOST && "the rolling build has no file for this host" }, async () => {
  // The signals are the two a key at the terminal sends to every process at once. From making its
  // turn the fetch and its commands ignore them: it names its build, gives its answer and ends.
  const places = [
    { at: "its turn is made", stands: { PAUSE: "made" }, mark: "paused" },
    { at: "its build is named", stands: { ROLE: "first" }, mark: "at-rename" },
    { at: "its turn is taken down", stands: { PAUSE: "release" }, mark: "paused" },
  ];
  for (const signal of ["SIGINT", "SIGQUIT"]) {
    for (const { at, stands, mark } of places) {
      const { marks, now, turn, until, release, publish, fetch, start, stop, named, tlapm, says, left } = namingFixture();
      const where = `${signal} where ${at}`;
      try {
        publish(1, now - 3600);
        assert.equal((await fetch()).status, 0);
        assert.deepEqual(left(), [], "the fetch before left no turn");
        publish(2, now - 60);

        const run = start(stands);
        await until(() => existsSync(join(marks, mark)) || run.code !== undefined, `the fetch on its way to where ${at}`);
        assert.equal(run.code, undefined, run.stderr);
        assert.ok(existsSync(turn), "the fetch holds its turn");
        run.signal(signal);
        release();
        await until(() => run.code !== undefined, `the fetch on its way to its end after ${where}`);

        assert.equal(run.code, 0, `${where}: ${run.stderr}`);
        assert.deepEqual(left(), [], `no turn is left after ${where}`);
        assert.equal(says(tlapm(named())), "build 2", `${where}: the turn was not broken off, and the build the fetch unpacked is named, whole`);
        assert.equal(run.stdout.trim(), tlapm(named()), `${where}: the fetch gives its answer`);
        const next = await fetch();
        assert.equal(next.status, 0, next.stderr);
        assert.equal(next.stdout.trim(), tlapm(named()), "the next fetch has its turn");
      } finally {
        await stop();
      }
    }
  }
});

test("release-33: the pre-push check refuses a conflict marker (release-35)", () => {
  const dir = mkdtempSync(join(tmpdir(), "spex-prepush-"));
  execFileSync("git", ["init", "-q", dir]);
  mkdirSync(join(dir, "scripts"), { recursive: true });
  writeFileSync(join(dir, "scripts/prepush.sh"), readFileSync(join(root, "scripts/prepush.sh")));
  writeFileSync(join(dir, "left.ts"), "const a = 1;\n<<<<<<< HEAD\nconst b = 2;\n=======\nconst b = 3;\n>>>>>>> origin/main\n");
  execFileSync("git", ["-C", dir, "add", "-A"]);
  const run = spawnSync("bash", [join(dir, "scripts/prepush.sh")], { encoding: "utf8" });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /conflict markers left in the tree/);
  assert.match(run.stderr, /left\.ts/);
});

test("release-33: the pre-push check runs the guards on the CLI its build made (release-35, DR-252)", () => {
  const lines = readFileSync(join(root, "scripts/prepush.sh"), "utf8").split("\n");
  const buildAt = lines.indexOf("npm run -s build");
  const guardsAt = lines.findIndex(line => line.trim() === "node dist/cli.js verify");
  assert.ok(lines.indexOf("node dist/cli.js lint") > buildAt, "lint uses the freshly built CLI");
  assert.ok(guardsAt > buildAt, "the guards run after the build");
  const fetchAt = lines.findIndex((line) => line.includes("bash scripts/proof-system.sh"));
  assert.ok(fetchAt > buildAt && fetchAt < guardsAt, "the proof system is fetched where SPEX_TLAPM names none, before the guards run");
  assert.ok(lines.indexOf('echo "prepush: clean"') > guardsAt);
  assert.ok(lines.includes("set -euo pipefail"), "a guard that does not pass ends the check");
});

// The pre-push check run with stand-ins for npm, node and npx on the
// path, each writing its arguments and SPEX_AGENT, so what it hands
// `spex verify` is seen as the command receives it.
function prepushRun(docs = false) {
  const dir = mkdtempSync(join(tmpdir(), "spex-prepush-verify-"));
  const git = (...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
  execFileSync("git", ["init", "-q", "-b", "main", dir]);
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "test");
  mkdirSync(join(dir, "scripts"));
  writeFileSync(join(dir, "scripts/prepush.sh"), readFileSync(join(root, "scripts/prepush.sh")));
  writeFileSync(join(dir, "scripts/ci-scope.mjs"), readFileSync(join(root, "scripts/ci-scope.mjs")));
  writeFileSync(join(dir, "README.md"), "a\n");
  const bin = join(dir, ".git", "bin");
  mkdirSync(bin);
  const log = join(dir, ".git", "calls.log");
  for (const program of ["npm", "node", "npx"]) {
    const delegate = program === "node" ? `if [[ "$1" == scripts/ci-scope.mjs ]]; then exec "${process.execPath}" "$@"; fi` : "";
    writeFileSync(join(bin, program), `#!/usr/bin/env bash\n${delegate}\nprintf '%s %s SPEX_AGENT=%s\\n' ${program} "$*" "\${SPEX_AGENT-unset}" >> "${log}"\n`);
    chmodSync(join(bin, program), 0o755);
  }
  git("add", "-A");
  git("commit", "-q", "-m", "base");
  if (docs) git("update-ref", "refs/remotes/origin/main", "HEAD");
  writeFileSync(join(dir, "README.md"), "b\n");
  git("commit", "-q", "-am", "change");
  const run = spawnSync("bash", [join(dir, "scripts/prepush.sh")], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SPEX_TLAPM: docs ? "" : "/nowhere/tlapm", SPEX_AGENT: "claude -p" },
  });
  const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  rmSync(dir, { recursive: true, force: true });
  return { run, calls };
}

test("release-33: the pre-push check runs plain spex verify, without --full or --revise (release-35, DR-265)", () => {
  // No origin/main: the check needs no merge base. SPEX_AGENT is set and
  // asks for nothing, so the check leaves it as it is.
  const { run, calls } = prepushRun();
  assert.equal(run.status, 0, run.stderr);
  const verifies = calls.filter((call) => /\bverify\b/.test(call));
  assert.deepEqual(verifies, ["node dist/cli.js verify SPEX_AGENT=claude -p"], calls.join("\n"));
  assert.match(run.stdout, /prepush: clean/);
});

test("release-33: pre-push substitutes the script tests for guard verification on documentation", () => {
  const { run, calls } = prepushRun(true);
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(calls.map(line => line.split(" SPEX_AGENT=")[0]), [
    "npm run -s build", "node dist/cli.js lint", "npm run test:scripts", "npx --no-install tsc --project browser",
  ]);
});

test("release-33: the Linux parity script names the runners' Node and Git (release-32)", () => {
  const dockerfile = readFileSync(join(root, "scripts/linux-ci/Dockerfile"), "utf8");
  assert.match(dockerfile, /FROM ubuntu:24\.04/);
  assert.match(dockerfile, /ppa:git-core\/ppa/, "the runners' current Git line");
  assert.match(dockerfile, /setup_22\.x/, "Node 22, the first matrix version");
  assert.match(dockerfile, /openjdk-21-jre-headless/, "Java for TLC, which the CLI's guard tests run");
  const script = readFileSync(join(root, "scripts/test-linux.sh"), "utf8");
  assert.match(script, /Node 22 and Git 2\.55/);
  // The pinned TLC jar is downloaded once: the container's Spex home keeps it in a volume (DR-252).
  assert.match(script, /-v spex-ci-parity-tlc:\/root\/\.spex\/tools /);
  assert.equal(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts["test:linux"], "bash scripts/test-linux.sh");
});

test("release-33: the merge-on-green script requires the newest CI checks gate and other checks to be green (release-29)", () => {
  const script = readFileSync(join(root, "scripts/merge-on-green.sh"), "utf8");
  assert.match(script, /group_by\(\.workflowName\)/, "each workflow's checks grouped");
  assert.match(script, /\(map\(\.run\) \| max\) as \$m \| map\(select\(\.run == \$m\)\)/, "only each workflow's newest run kept");
  assert.match(script, /--jq "\(\$newest\)"' as \$checks\s+\| \(\$checks \| length > 0 and all\(\.\[\]; \.status == "COMPLETED"\)\)/, "done read over the newest runs");
  assert.match(script, /any\(\$checks\[\]; \.workflowName == "CI" and \.name == "checks" and \.status == "COMPLETED" and \.conclusion == "SUCCESS"\)/, "the newest CI run's checks gate must succeed");
  assert.match(script, /all\(\$checks\[\]; \.conclusion == "SUCCESS" or \.conclusion == "SKIPPED" or \.conclusion == "NEUTRAL"\)/, "every other newest check green");
  assert.match(script, /green: \(\$complete and \$checksGreen and \$hasPolicy and \(\$policyFailed \| not\)\)/, "artifact policy must succeed");
  assert.match(script, /--jq "\(\$newest\)"' \| \.\[\] \| select\(\(\.conclusion != "SUCCESS"/, "the failing checks listed from the newest runs");
  assert.doesNotMatch(script, /\.statusCheckRollup\[\]/, "no judgment over the whole rollup");
  assert.match(script, /The head moved; run again for the new head/, "a moved head is refused");
  assert.match(script, /if \[ -n "\$now" \] && \[ "\$now" != "\$head" \]; then/, "only a read naming another head is a move");
  assert.match(script, /gh pr merge "\$number" --merge --match-head-commit "\$head"/, "the merge names the head checked");
  assert.match(script, /name: \(\.name \/\/ \.context\)/, "a status context named by its context");
  assert.match(script, /conclusion: \(\.conclusion \/\/ \.state\)/, "a status context judged by its state");
  assert.equal(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts["merge-on-green"], "bash scripts/merge-on-green.sh");
});

test("release-59: metadata edits run the artifact policy independently and prepared notes gate publication", () => {
  const workflow = (name) => parse(readFileSync(join(root, ".github/workflows", `${name}.yml`), "utf8"));
  const artifact = workflow("artifact-policy");
  assert.deepEqual(artifact.on.pull_request_target, { types: ["opened", "reopened", "synchronize", "edited", "closed"] });
  assert.deepEqual(artifact.on.release.types, ["published", "edited"]);
  assert.equal(artifact.on.workflow_dispatch.inputs["release-id"].required, true);
  assert.deepEqual(artifact.permissions, { contents: "read" });
  const pr = artifact.jobs["check-pr"];
  assert.deepEqual(pr.permissions, { contents: "read", "pull-requests": "read", statuses: "write" });
  assert.equal(pr.steps[0].with.ref, "refs/heads/${{ github.event.repository.default_branch }}");
  assert.equal(pr.steps[0].with["persist-credentials"], false);
  assert.equal(pr.strategy["fail-fast"], false);
  assert.match(pr.strategy.matrix.head, /github\.event\.action == 'synchronize'.*github\.event\.before/);
  assert.match(pr.if, /github\.event\.changes\.base\.ref\.from == github\.event\.repository\.default_branch/);
  assert.deepEqual(pr.concurrency, { group: "artifact-policy-head-${{ matrix.head }}", "cancel-in-progress": false });
  assert.equal(pr.steps[1].env.PR_HEAD, "${{ matrix.head }}");
  assert.deepEqual(pr.steps.flatMap((step) => step.run ?? []), ['node scripts/artifact-policy.mjs pr-status "$PR_HEAD"']);
  const other = artifact.jobs["check-other-pr"];
  assert.equal(other.concurrency.group, "artifact-policy-pr-${{ github.event.number }}");
  assert.deepEqual(other.permissions, pr.permissions);
  assert.deepEqual(other.steps[0], pr.steps[0]);
  assert.deepEqual(other.steps.flatMap((step) => step.run ?? []), ["node scripts/artifact-policy.mjs pr-status"]);
  assert.deepEqual(artifact.jobs["release-text-audit"].steps.flatMap((step) => step.run ?? []), [
    "node scripts/artifact-policy.mjs release-event", 'node scripts/artifact-policy.mjs release "$RELEASE_ID"',
  ]);
  assert.ok(!workflow("ci").on.pull_request.types?.includes("edited"));

  const release = workflow("release");
  const steps = release.jobs.prepare.steps;
  const ancestry = steps.find((step) => step.run === "git merge-base --is-ancestor HEAD refs/remotes/origin/main");
  assert.equal(ancestry?.if, "github.event_name == 'push'");
  const generate = steps.findIndex((step) => step.run?.startsWith("node scripts/release-notes.mjs notes "));
  const check = steps.findIndex((step) => step.run?.startsWith("node scripts/artifact-policy.mjs release-file "));
  const upload = steps.findIndex((step) => step.uses?.startsWith("actions/upload-artifact@"));
  assert.ok(generate >= 0 && generate < check && check < upload);
  assert.equal(steps[check].if, undefined);
  assert.ok(release.jobs.release.needs.includes("prepare"));
});

test("release-33: the merge-on-green script judges each workflow's newest run, keeping a status context judged by its state (release-29)", (t) => {
  if (spawnSync("jq", ["--version"]).error) {
    t.skip("jq is not on PATH: the script's jq filters cannot run");
    return;
  }
  const script = readFileSync(join(root, "scripts/merge-on-green.sh"), "utf8");
  const newest = /^newest='([^']*)'$/m.exec(script)?.[1];
  const state = /--jq "\(\$newest\)"'( as \$checks\s+[^']*)'/.exec(script)?.[1];
  const failing = /--jq "\(\$newest\)"'( \| \.\[\] [^']*)'/.exec(script)?.[1];
  assert.ok(newest && state && failing, "the script's jq filters");
  const jq = (filter, input) => {
    const run = spawnSync("jq", ["-c", filter], { input: JSON.stringify(input), encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout.trim().split("\n").map((line) => JSON.parse(line));
  };
  const check = (name, run, status, conclusion) => ({
    __typename: "CheckRun", workflowName: "CI", name, status, conclusion,
    detailsUrl: `https://github.com/sublang-ai/spex/actions/runs/${run}/job/${run}1`,
  });
  // A close and reopen: the cancelled run's entries stay beside the new run's.
  // The new run's id has one digit more, so a textual comparison would keep the old run.
  const checks = [
    check("test (ubuntu-latest, 22)", 9973185691, "COMPLETED", "FAILURE"),
    check("journeys (ubuntu-latest)", 9973185691, "COMPLETED", "CANCELLED"),
    check("test (ubuntu-latest, 22)", 39980673777, "COMPLETED", "SUCCESS"),
    check("journeys (ubuntu-latest)", 39980673777, "COMPLETED", "SUCCESS"),
    { __typename: "StatusContext", context: "artifact-policy", state: "SUCCESS" },
    check("checks", 39980673777, "COMPLETED", "SUCCESS"),
  ];
  const context = { __typename: "StatusContext", context: "ci/external", state: "SUCCESS", targetUrl: "https://ci.example.test/build/7" };
  const label = (entry) => `${entry.name ?? entry.context} ${entry.conclusion ?? entry.state}`;
  const maintenance = { __typename: "StatusContext", context: "artifact-policy/pr-43", state: "FAILURE" };
  const [kept] = jq(newest, { statusCheckRollup: [...checks, context, maintenance] });
  assert.deepEqual(kept.map(label).sort(), ["artifact-policy SUCCESS", "checks SUCCESS", "ci/external SUCCESS", "journeys (ubuntu-latest) SUCCESS", "test (ubuntu-latest, 22) SUCCESS"]);
  const pr = { headRefOid: "b6bd25a7", mergeable: "MERGEABLE", statusCheckRollup: [...checks, maintenance] };
  const result = (done, green, waitingPolicy = false) => [{ head: pr.headRefOid, mergeable: pr.mergeable, done, green, waitingPolicy }];
  assert.deepEqual(jq(`(${newest})${state}`, pr), result(true, true));
  const missingPolicy = { ...pr, statusCheckRollup: checks.filter((entry) => entry.context !== "artifact-policy") };
  assert.deepEqual(jq(`(${newest})${state}`, missingPolicy), result(false, false, true));
  const namesake = { ...missingPolicy, statusCheckRollup: [...missingPolicy.statusCheckRollup, { ...check("artifact-policy", 39980673771, "COMPLETED", "SUCCESS"), workflowName: "Artifact Policy" }] };
  assert.deepEqual(jq(`(${newest})${state}`, namesake), result(false, false, true));
  const pendingPolicy = { ...pr, statusCheckRollup: [...missingPolicy.statusCheckRollup, { context: "artifact-policy", state: "PENDING" }] };
  assert.deepEqual(jq(`(${newest})${state}`, pendingPolicy), result(false, false));
  const failedPolicy = { ...pr, statusCheckRollup: [...missingPolicy.statusCheckRollup, { context: "artifact-policy", state: "FAILURE" }] };
  assert.deepEqual(jq(`(${newest})${state}`, failedPolicy), result(true, false));
  const red = { statusCheckRollup: [...checks.slice(0, 3), check("journeys (ubuntu-latest)", 39980673777, "COMPLETED", "FAILURE"), checks.at(-1)] };
  assert.deepEqual(jq(`(${newest})${failing}`, red), ["journeys (ubuntu-latest) FAILURE"]);
  // A commit status has no status or conclusion: its state decides both.
  assert.deepEqual(jq(`(${newest})${state}`, { ...pr, statusCheckRollup: [...checks, context] }), result(true, true));
  for (const waiting of ["PENDING", "EXPECTED"]) {
    assert.deepEqual(jq(`(${newest})${state}`, { ...pr, statusCheckRollup: [...checks, { ...context, state: waiting }] }), result(false, false), waiting);
  }
  const failed = { ...pr, statusCheckRollup: [...checks, { ...context, state: "FAILURE" }] };
  assert.deepEqual(jq(`(${newest})${state}`, failed), result(true, false));
  assert.deepEqual(jq(`(${newest})${failing}`, failed), ["ci/external FAILURE"]);
  // An earlier successful gate, an unrelated workflow's namesake or an
  // optional status context cannot supply a missing gate in the newest CI run.
  for (const substitute of [
    check("checks", 9973185691, "COMPLETED", "SUCCESS"),
    { ...check("checks", 39980673778, "COMPLETED", "SUCCESS"), workflowName: "Other" },
    { ...context, context: "checks" },
  ]) {
    assert.deepEqual(jq(`(${newest})${state}`, { ...pr, statusCheckRollup: [...checks.slice(0, -1), substitute] }), result(true, false));
  }
  for (const conclusion of ["SKIPPED", "NEUTRAL", "FAILURE", "CANCELLED"]) {
    const blocked = { ...pr, statusCheckRollup: [...checks.slice(0, -1), check("checks", 39980673777, "COMPLETED", conclusion)] };
    assert.deepEqual(jq(`(${newest})${state}`, blocked), result(true, false), conclusion);
    assert.deepEqual(jq(`(${newest})${failing}`, blocked), [`checks ${conclusion}`]);
  }
});

test("release-33: merge-on-green refuses missing or skipped CI checks gates even when every other result passes (release-29)", (t) => {
  if (spawnSync("jq", ["--version"]).error) {
    t.skip("jq is not on PATH: the script's jq filters cannot run");
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "spex-merge-required-gate-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "gh"), [
    "#!/usr/bin/env bash",
    '[ "$2" = merge ] && { echo "$*" >> "$GH_LOG"; exit 0; }',
    'while [ "$#" -gt 0 ]; do',
    '  if [ "$1" = --jq ]; then shift; jq -r "$1" "$GH_PR"; exit; fi',
    '  shift',
    'done',
    'exit 1',
    "",
  ].join("\n"), { mode: 0o755 });
  const check = (name, conclusion, run = 2) => ({
    __typename: "CheckRun", workflowName: "CI", name, status: "COMPLETED", conclusion,
    detailsUrl: `https://github.com/sublang-ai/spex/actions/runs/${run}/job/21`,
  });
  for (const [name, gate] of [
    ["missing", []],
    ["earlier successful gate only", [check("checks", "SUCCESS", 1)]],
    ["skipped", [check("checks", "SKIPPED")]],
  ]) {
    const fixture = join(dir, `${name}.json`);
    const log = join(dir, `${name}.log`);
    writeFileSync(log, "");
    writeFileSync(fixture, JSON.stringify({
      headRefOid: "2b11055a", mergeable: "MERGEABLE",
      statusCheckRollup: [check("changes", "SUCCESS"), check("test", "SUCCESS"), ...gate],
    }));
    const run = spawnSync("bash", [join(root, "scripts/merge-on-green.sh"), "232"], {
      encoding: "utf8", timeout: 10000,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_PR: fixture, GH_LOG: log },
    });
    assert.equal(run.status, 1, `${name}: ${run.stderr}`);
    assert.match(run.stderr, /without successful CI and artifact-policy gates/, name);
    assert.equal(readFileSync(log, "utf8"), "", `${name}: no merge was attempted`);
    assert.doesNotMatch(run.stdout, /Merged #232/, name);
  }
});

test("release-33: the merge-on-green script polls again after a failed or empty read, refuses only another head and merges only the head it checked (release-29)", () => {
  const dir = mkdtempSync(join(tmpdir(), "spex-merge-on-green-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  // The stand-in gh answers its reads in turn from GH_REPLIES, `fail` failing as a dropped connection does,
  // and refuses the merge while the file GH_MERGE_FAIL names exists, as GitHub does a moved head.
  writeFileSync(join(bin, "gh"), [
    "#!/usr/bin/env bash",
    'echo "$*" >> "$GH_LOG"',
    '[ "$2" = merge ] && [ -n "${GH_MERGE_FAIL:-}" ] && [ -e "$GH_MERGE_FAIL" ] && { echo "GraphQL: Head branch was modified. Review and try the merge again. (mergePullRequest)" >&2; exit 1; }',
    '[ "$2" = merge ] && exit 0',
    'n=$(( $(cat "$GH_COUNT") + 1 )); echo "$n" > "$GH_COUNT"',
    'reply="$(sed -n "${n}p" "$GH_REPLIES")"',
    '[ "$reply" = fail ] && { echo "Post \\"https://api.github.com/graphql\\": dial tcp: i/o timeout" >&2; exit 1; }',
    "printf '%s\\n' \"$reply\"",
    "",
  ].join("\n"), { mode: 0o755 });
  writeFileSync(join(bin, "sleep"), '#!/usr/bin/env bash\necho "sleep $*" >> "$GH_LOG"\n', { mode: 0o755 });
  const state = (head) => JSON.stringify({ head, mergeable: "MERGEABLE", done: true, green: true });
  const head = "b".repeat(40);
  const text = (body) => JSON.stringify({ headRefOid: head, title: "Update documentation", body });
  const awaitingPolicy = JSON.stringify({ head, done: false, green: false, waitingPolicy: true });
  const pendingPolicy = JSON.stringify({ head, done: false, green: false, waitingPolicy: false });
  const cases = [
    { name: "a delayed artifact status", replies: [head, awaitingPolicy, pendingPolicy, state(head), text(null)], status: 0, merged: true, waits: true },
    { name: "an artifact status that stays missing", replies: [head, ...Array(11).fill(awaitingPolicy)], status: 1, merged: false, waits: true, timesOut: true },
    { name: "a failed and an empty read, then green", replies: [head, "fail", "", state(head), text("Improve Claude Code support.")], status: 0, merged: true },
    { name: "a failed read, then another head", replies: [head, "fail", state("c".repeat(40))], status: 2, merged: false },
    { name: "green, then a merge GitHub refuses", replies: [head, state(head), text(null)], status: 2, merged: true, refused: true },
    { name: "green with a footer in the latest text", replies: [head, state(head), text("Reviewer: GPT-6.2 Sol")], status: 0, merged: true },
    { name: "green with session metadata in the latest text", replies: [head, state(head), text("**Claude-Session**: opaque")], status: 1, merged: false, prohibited: true },
  ];
  const merge = `pr merge 232 --merge --match-head-commit ${head}`;
  for (const [index, c] of cases.entries()) {
    const log = join(dir, `${index}.log`);
    const count = join(dir, `${index}.count`);
    const replies = join(dir, `${index}.replies`);
    writeFileSync(log, "");
    writeFileSync(count, "0");
    writeFileSync(replies, `${c.replies.join("\n")}\n`);
    const refuse = join(dir, `${index}.refuse`);
    if (c.refused) writeFileSync(refuse, "");
    const run = spawnSync("bash", [join(root, "scripts/merge-on-green.sh"), "232"], {
      encoding: "utf8", timeout: 20000,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_LOG: log, GH_COUNT: count, GH_REPLIES: replies, GH_MERGE_FAIL: refuse },
    });
    const calls = readFileSync(log, "utf8").split("\n").filter(Boolean);
    assert.equal(run.status, c.status, `${c.name}: ${run.stderr}`);
    assert.equal(calls.includes("sleep 60"), Boolean(c.waits || c.replies.includes("fail")), `${c.name}: pending results and failed reads wait before retrying`);
    // Where the merge went, never how many times (release-31): the checked head, and no other.
    assert.equal(calls.includes(merge), c.merged, `${c.name}: the merge names the checked head`);
    assert.ok(calls.filter((call) => call.startsWith("pr merge ")).every((call) => call === merge), `${c.name}: no merge names another head`);
    if (c.status === 0) {
      assert.match(run.stdout, /Merged #232/, c.name);
      assert.doesNotMatch(run.stderr, /The head moved/, c.name);
    } else if (c.refused) {
      assert.match(run.stderr, /GitHub refused the merge; if the head moved, run again for the new head\./, c.name);
      assert.doesNotMatch(run.stdout, /Merged #232/, c.name);
    } else if (c.prohibited) {
      assert.match(run.stderr, /Current PR description: line 1 has agent session metadata/, c.name);
    } else if (c.timesOut) {
      assert.match(run.stderr, /No artifact-policy status was reported for the head after 10 retries/, c.name);
    } else {
      assert.match(run.stderr, /The head moved; run again for the new head\./, c.name);
    }
  }
});


test("release-33: workflows and composite actions pin external references to full commits (release-64)", () => {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0");
  for (const file of tracked) {
    if (!/^(?:\.github\/workflows\/[^/]+|(?:.*\/)?action)\.ya?ml$/.test(file)) continue;
    const yaml = parse(readFileSync(join(root, file), "utf8"));
    const check = ({ uses }) => {
      if (uses !== undefined && !uses.startsWith("./")) assert.match(uses, /^[^@\s]+@[0-9a-f]{40}$/, `${file}: ${uses}`);
    };
    for (const job of Object.values(yaml.jobs ?? {})) {
      check(job);
      job.steps?.forEach(check);
    }
    yaml.runs?.steps?.forEach(check);
  }
});

const actionName = step => step.uses?.split("@")[0];

test("release-33: the cache seed installs and restores TLC on every platform only on main (release-50)", () => {
  const workflow = parse(readFileSync(join(root, ".github/workflows/caches.yml"), "utf8"));
  assert.deepEqual(Object.keys(workflow.on).sort(), ["push", "workflow_dispatch"]);
  assert.deepEqual(workflow.on.push.branches, ["main"]);
  assert.deepEqual(workflow.on.push.paths.sort(), [".github/actions/download-caches/action.yml", ".github/workflows/caches.yml", "package-lock.json", "src/guards/tlc.ts"]);
  const ref = workflow.jobs.ref.steps[0];
  assert.deepEqual(ref.env, { REF: "${{ github.ref }}" });
  for (const reference of ["refs/heads/main", "refs/heads/topic", "refs/tags/cli-v1.0.0"]) {
    const checked = spawnSync("bash", ["-e", "-c", ref.run], { env: { ...process.env, REF: reference } });
    assert.equal(checked.status === 0, reference === "refs/heads/main", reference);
  }
  const seed = workflow.jobs.seed;
  assert.equal(seed.needs, "ref");
  assert.equal(seed["runs-on"], "${{ matrix.os }}");
  assert.equal(seed.strategy["fail-fast"], false);
  assert.deepEqual(seed.strategy.matrix.os, ["ubuntu-latest", "macos-latest", "windows-latest"]);
  assert.deepEqual(seed.steps.map(step => actionName(step) ?? step.run), [
    "actions/checkout", "actions/setup-node", "./.github/actions/download-caches", "npm ci",
  ]);
  assert.equal(seed.steps[1].with.cache, "npm");
});

test("release-33: the download caches restore the pinned TLC jar, name it only with the pinned digest and leave no empty folder to save (release-49)", () => {
  const action = parse(readFileSync(join(root, ".github/actions/download-caches/action.yml"), "utf8"));
  const [pin, cache, fetch] = action.runs.steps;
  assert.equal(action.runs.steps.length, 3);
  assert.equal(pin.id, "tlc");
  assert.equal(actionName(cache), "actions/cache");
  assert.deepEqual(cache.with, { path: "${{ runner.temp }}/tlc", key: "tlc-${{ runner.os }}-${{ steps.tlc.outputs.release }}" });
  assert.deepEqual(fetch.env, { TLC_URL: "${{ steps.tlc.outputs.url }}", TLC_SHA256: "${{ steps.tlc.outputs.sha256 }}" });

  // The pin is the one the CLI's source holds.
  const dir = mkdtempSync(join(tmpdir(), "spex-tlc-cache-"));
  const output = join(dir, "output");
  writeFileSync(output, "");
  const read = spawnSync("bash", ["-e", "-c", pin.run], { cwd: root, encoding: "utf8", env: { ...process.env, GITHUB_OUTPUT: output } });
  assert.equal(read.status, 0, read.stderr);
  const pinned = Object.fromEntries(readFileSync(output, "utf8").trim().split("\n").map((line) => line.split("=")));
  assert.deepEqual(Object.keys(pinned), ["release", "url", "sha256"]);
  assert.match(pinned.release, /^v\d+\.\d+\.\d+$/);
  assert.equal(pinned.url, `https://github.com/tlaplus/tlaplus/releases/download/${pinned.release}/tla2tools.jar`);
  assert.match(pinned.sha256, /^[0-9a-f]{64}$/);
  const source = readFileSync(join(root, "src/guards/tlc.ts"), "utf8");
  for (const value of Object.values(pinned)) assert.ok(source.includes(`"${value}"`), value);

  // The fetch step itself, over a stand-in jar: no network.
  const jarBytes = "a stand-in for tla2tools.jar\n";
  const digest = createHash("sha256").update(jarBytes).digest("hex");
  const source0 = join(dir, "release.jar");
  writeFileSync(source0, jarBytes);
  const run = (name, { restored, url }) => {
    const temp = join(dir, name);
    mkdirSync(temp);
    const env = join(temp, "env");
    writeFileSync(env, "");
    if (restored !== undefined) {
      mkdirSync(join(temp, "tlc"));
      writeFileSync(join(temp, "tlc", "tla2tools.jar"), restored);
    }
    const ran = spawnSync("bash", ["-e", "-c", fetch.run], {
      encoding: "utf8", env: { ...process.env, RUNNER_TEMP: temp, GITHUB_ENV: env, TLC_URL: url, TLC_SHA256: digest },
    });
    assert.equal(ran.status, 0, `${name}: ${ran.stderr}`);
    return { temp, env: readFileSync(env, "utf8"), stdout: ran.stdout };
  };
  const nowhere = pathToFileURL(join(dir, "no-such.jar")).href;
  const kept = (ran, name) => {
    assert.equal(ran.env, `SPEX_TLC_JAR=${ran.temp}/tlc/tla2tools.jar\n`, name);
    assert.equal(readFileSync(join(ran.temp, "tlc", "tla2tools.jar"), "utf8"), jarBytes, name);
    assert.doesNotMatch(ran.stdout, /::warning::/, name);
  };
  // A folder left behind would be saved, empty, under the jar's key, and
  // every later job would restore it and download again.
  const dropped = (ran, name, found) => {
    assert.equal(ran.env, "", `${name}: SPEX_TLC_JAR is not set`);
    assert.equal(existsSync(join(ran.temp, "tlc")), false, `${name}: no folder is left for the cache to save`);
    assert.ok(ran.stdout.includes(`::warning::The pinned TLC jar was not restored or downloaded intact (sha256: ${found}); SPEX_TLC_JAR is not set.`), name);
  };
  // A restored jar is used as it is: the URL is never asked.
  kept(run("restored", { restored: jarBytes, url: nowhere }), "restored");
  const other = "not the pinned jar\n";
  dropped(run("restored-other", { restored: other, url: nowhere }), "restored-other", createHash("sha256").update(other).digest("hex"));
  // A miss downloads; a download that fails or gives other bytes keeps nothing.
  if (spawnSync("curl", ["--version"]).status === 0) {
    kept(run("downloaded", { url: pathToFileURL(source0).href }), "downloaded");
    dropped(run("download-failed", { url: nowhere }), "download-failed", "no file");
    const wrong = join(dir, "wrong.jar");
    writeFileSync(wrong, other);
    dropped(run("downloaded-other", { url: pathToFileURL(wrong).href }), "downloaded-other", createHash("sha256").update(other).digest("hex"));
  }
});

/** Run each real runner against an installed copy of the exported preload. */
function runnerFixture(tree) {
  const script = "scripts/run-tests.cjs";
  mkdirSync(dirname(join(tree, script)), { recursive: true });
  writeFileSync(join(tree, script), readFileSync(join(root, script)));
  const installed = join(tree, "node_modules", "@sublang", "spex");
  const manifest = readFileSync(fileURLToPath(import.meta.resolve("@sublang/spex/package.json")), "utf8");
  const entry = join(installed, JSON.parse(manifest).exports["./testing/exit-guard"]);
  mkdirSync(dirname(entry), { recursive: true });
  writeFileSync(join(installed, "package.json"), manifest);
  writeFileSync(entry, readFileSync(fileURLToPath(import.meta.resolve("@sublang/spex/testing/exit-guard"))));
  mkdirSync(join(tree, "dist"));
  return tree;
}

test("release-33: a suite reports every result and fails by name a file that outlives its tests (release-51)", () => {
  const dir = runnerFixture(mkdtempSync(join(tmpdir(), "spex-runner-exit-")));
  const many = (name, last) => `const { test } = require("node:test");\nfor (let at = 0; at < 300; at++) test("${name}-" + at, () => {});\n${last}\n`;
  writeFileSync(join(dir, "dist", "clean.test.js"), many("clean", ""));
  // Closes what it opened in its own hook, well inside the guard's wait: no leak.
  writeFileSync(join(dir, "dist", "closes.test.js"), `const { test, after } = require("node:test");\nconst server = require("node:http").createServer();\ntest("closes-0", (_, done) => server.listen(0, "127.0.0.1", done));\nafter(() => new Promise((resolve) => setTimeout(() => server.close(resolve), 200)));\n`);
  const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
  const run = () => {
    const result = spawnSync(process.execPath, [join(dir, "scripts", "run-tests.cjs")], {
      cwd: dir, encoding: "utf8", timeout: 120_000, env: { ...env, SPEX_TEST_EXIT_GRACE_MS: "2000" },
    });
    const output = result.stdout + result.stderr;
    const reported = (name) => new Set([...output.matchAll(new RegExp(`^(?:(?:not )?ok \\d+ - |\\s*[✔✖] )${name}-(\\d+)\\b`, "gm"))].map((match) => match[1])).size;
    return { status: result.status, output, reported };
  };
  const clean = run();
  assert.equal(clean.status, 0, `${clean.output.slice(-2000)}`);
  assert.equal(clean.reported("clean"), 300, `every result of a clean file is reported`);
  assert.equal(clean.reported("closes"), 1);
  assert.doesNotMatch(clean.output, /test-exit-guard/, `a file that closes what it opened is left alone`);
  // A failing test after many passing ones, and a file that leaves its server listening.
  writeFileSync(join(dir, "dist", "failing.test.js"), many("failing", `test("failing-300", () => require("node:assert").strictEqual(1 + 1, 3, "the-assertion-shown"));`));
  writeFileSync(join(dir, "dist", "leaks.test.js"), `const { test } = require("node:test");\ntest("leaks-0", (_, done) => require("node:http").createServer().listen(0, "127.0.0.1", done));\n`);
  const failed = run();
  assert.equal(failed.status, 1, `${failed.output.slice(-2000)}`);
  for (const [name, count] of [["clean", 300], ["failing", 301], ["closes", 1], ["leaks", 1]]) assert.equal(failed.reported(name), count, `${name}`);
  assert.match(failed.output, /the-assertion-shown/, `the failing test's assertion`);
  assert.match(failed.output, /test-exit-guard: .*leaks\.test\.js was still running 2000 ms after its tests finished, holding: .*TCPServerWrap/, `the file and what it holds`);
  assert.match(failed.output, /^(?:not ok \d+ - |\s*✖ ).*leaks\.test\.js/m, `the file fails by name`);
  assert.doesNotMatch(failed.output, /test-exit-guard: .*(?:clean|closes|failing)\.test\.js/, `no other file is ended`);
});
test("release-33: the proof system for the guards is the rolling build, by name and not pinned (DR-252)", () => {
  const script = readFileSync(join(root, "scripts/proof-system.sh"), "utf8");
  assert.match(script, /https:\/\/github\.com\/tlaplus\/tlapm\/releases\/download\/1\.6\.0-pre\/\$asset/);
  assert.match(script, /Linux-x86_64\) asset=tlapm-1\.6\.0-pre-x86_64-linux-gnu\.tar\.gz/);
  assert.match(script, /Darwin-arm64\) asset=tlapm-1\.6\.0-pre-arm64-darwin\.tar\.gz/);
  assert.doesNotMatch(script, /sha256|shasum/i, "no digest is checked");
  assert.match(script, /-z "\$tar"/, "a kept file is fetched again only where the release holds a newer one");
});

const load = name => parse(readFileSync(join(root, ".github/workflows", `${name}.yml`), "utf8"));
const commands = job => job.steps.flatMap(step => step.run?.trim().split("\n").map(line => line.trim()) ?? []);
const PROOF = 'proof=$(bash scripts/proof-system.sh "$RUNNER_TEMP/tlapm")';
const LINUX_22 = "matrix.os == 'ubuntu-latest' && matrix.node == 22";

test("release-33: every pull request gets the same checks in the unconditional job a merge requires (release-34, release-44)", () => {
  const ci = load("ci");
  assert.deepEqual(ci.on, { pull_request: { branches: ["main"] }, workflow_dispatch: null }, "no path decides whether it runs");
  assert.equal(ci.concurrency.group, "ci-${{ github.workflow }}-${{ github.event.pull_request.number || github.run_id }}");
  assert.equal(ci.concurrency["cancel-in-progress"], "${{ github.event_name == 'pull_request' }}");
  assert.deepEqual(Object.keys(ci.jobs).sort(), ["checks", "full"]);
  const { checks } = ci.jobs;
  // The job's name is the result a merge requires, so it has no other.
  assert.deepEqual(Object.keys(checks).sort(), ["runs-on", "steps"], "no condition, matrix, dependency or tolerance");
  assert.equal(checks["runs-on"], "ubuntu-latest");
  for (const step of checks.steps) {
    for (const key of ["if", "continue-on-error"]) assert.equal(step[key], undefined, JSON.stringify(step));
  }
  const checkout = checks.steps.find(step => actionName(step) === "actions/checkout");
  assert.deepEqual(checkout.with, { "fetch-depth": 0 }, "the selections compare with main");
  assert.equal(checks.steps.find(step => actionName(step) === "actions/setup-node").with["node-version"], 22);
  assert.deepEqual(commands(checks), [
    "npm ci", "npm run build", "node dist/cli.js lint", PROOF, `printf '%s\\n' "SPEX_TLAPM=$proof" >> "$GITHUB_ENV"`,
    "npm run test:scripts", "npm run test:affected", "npm run verify:affected",
  ], "these checks and no other");
  for (const tool of ["actions/setup-java", "./.github/actions/download-caches"]) {
    assert.ok(checks.steps.some(step => actionName(step) === tool), tool);
  }
  const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(scripts["test:affected"], "node scripts/run-tests.cjs affected");
  assert.equal(scripts["verify:affected"], "node scripts/affected-guards.mjs");
  assert.ok(statSync(join(root, "scripts/skill-atlas.test.mjs")).isFile(), "the skill suite must be present");
});

test("release-33: the full checks pack one archive and run every check on it (release-34, release-13, release-49)", () => {
  const full = load("full-checks");
  assert.deepEqual(Object.keys(full.on), ["workflow_call"]);
  const { package: pack, cli, "skill-atlas": atlas, linux, ...others } = full.jobs;
  assert.deepEqual(others, {});
  assert.equal(pack["runs-on"], "ubuntu-latest");
  assert.equal(pack.needs, undefined);
  for (const job of [cli, atlas, linux]) assert.equal(job.needs, "package");

  // One build and one pack among all the jobs, checked before it is handed on.
  const all = Object.values(full.jobs).flatMap(commands);
  assert.equal(all.filter(command => command === "npm run build").length, 1);
  assert.equal(all.filter(command => /\bnpm (pack|publish)\b/.test(command)).length, 1);
  const packing = commands(pack);
  const order = ["npm ci", "npm run build", "npm pack --ignore-scripts --json > packed.json",
    'node scripts/release-artifacts.mjs npm --pack=packed.json --tag="${RELEASE_TAG:-cli-v$version}"'];
  assert.deepEqual(packing.filter(command => order.includes(command)), order);
  const upload = pack.steps.at(-1);
  assert.equal(actionName(upload), "actions/upload-artifact");
  assert.deepEqual(upload.with, { name: "packed-cli", path: "packed", "if-no-files-found": "error" });

  assert.equal(cli.strategy["fail-fast"], false);
  assert.deepEqual(cli.strategy.matrix.include, [
    { os: "ubuntu-latest", node: 22 }, { os: "ubuntu-latest", node: 24 }, { os: "macos-latest", node: 22 },
    { os: "macos-latest", node: 24 }, { os: "windows-latest", node: 22 },
  ]);
  assert.equal(cli["runs-on"], "${{ matrix.os }}");
  assert.equal(cli.steps.find(step => actionName(step) === "actions/setup-node").with["node-version"], "${{ matrix.node }}");
  assert.deepEqual(atlas.strategy.matrix, { os: ["ubuntu-latest", "macos-latest"] });
  assert.equal(atlas["runs-on"], "${{ matrix.os }}");
  assert.equal(linux["runs-on"], "ubuntu-latest");
  for (const job of [pack, atlas, linux]) {
    assert.equal(job.steps.find(step => actionName(step) === "actions/setup-node").with["node-version"], 22);
  }

  // Each check runs after the archive is laid over the checkout, with TLC and the proof system.
  const inOrder = (job, ...wanted) => {
    const names = job.steps.map(step => actionName(step) ?? step.run.trim().split("\n")[0]);
    const at = wanted.map(name => names.indexOf(name));
    assert.ok(at.every((place, index) => place > (at[index - 1] ?? -1)), `${wanted} in ${names}`);
  };
  const tools = ["actions/setup-java", "./.github/actions/download-caches", "npm ci", "./.github/actions/packed-cli"];
  inOrder(cli, ...tools, "node dist/cli.js lint", PROOF, "npm test");
  inOrder(linux, ...tools, PROOF, "npm run test:scripts", "node dist/cli.js verify --full", "node scripts/cli-smoke.mjs");
  assert.ok(commands(atlas).includes("npm run test:skill-atlas"));
  for (const job of [cli, linux]) {
    assert.equal(job.steps.find(step => actionName(step) === "actions/checkout").with["fetch-depth"], 0, "the package audit needs the tag history");
  }

  // Only version preparation and one platform's proof system carry a condition, so no check can be skipped.
  for (const job of Object.values(full.jobs)) {
    assert.equal(job.if, undefined);
    assert.ok(!job["continue-on-error"]);
    for (const step of job.steps) {
      assert.ok(!step["continue-on-error"]);
      assert.equal(step.env?.SPEX_AGENT, undefined);
      if (step.if === undefined) continue;
      if (step.run === "node scripts/release-version.mjs prepare --channel=cli") assert.equal(step.if, "inputs.release-tag != ''");
      else {
        assert.equal(commands({ steps: [step] })[0], PROOF);
        assert.equal(step.if, LINUX_22);
      }
    }
    // Every job of a release prepares the same version before it installs.
    inOrder(job, "actions/checkout", "node scripts/release-version.mjs prepare --channel=cli", "npm ci");
  }
});

test("release-33: a job of the full checks tests the files of the archive and installs that archive (release-34)", t => {
  const dir = mkdtempSync(join(tmpdir(), "spex-packed-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const env = { ...process.env, RUNNER_TEMP: join(dir, "temp"), GITHUB_ENV: join(dir, "env") };
  const bash = (cwd, script, vars = {}) => {
    const run = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], { cwd: join(dir, cwd), encoding: "utf8", env: { ...env, ...vars } });
    assert.equal(run.status, 0, run.stderr);
  };
  // The packing step itself, over a small package.
  const pack = load("full-checks").jobs.package.steps.find(step => step.run?.includes("npm pack"));
  write("build/package.json", JSON.stringify({
    name: "@sublang/spex", version: "1.2.3", bin: { spex: "dist/cli.js" }, files: ["dist/**/*.js", "!dist/**/*.test.js"],
  }));
  write("build/dist/cli.js", "packed");
  write("build/dist/lib/a.test.js", "compiled test");
  for (const script of ["release-artifacts.mjs", "release-version.mjs"]) write(`build/scripts/${script}`, readFileSync(join(root, "scripts", script)));
  bash("build", pack.run, { RELEASE_TAG: "", npm_config_cache: join(dir, "cache") });
  assert.deepEqual(readdirSync(join(dir, "build/packed")).sort(), ["compiled-tests.tgz", "sublang-spex-1.2.3.tgz"]);

  // What the upload and the download carry over, then the action's own step.
  mkdirSync(env.RUNNER_TEMP);
  bash(".", 'cp -R build/packed "$RUNNER_TEMP/packed-cli"');
  const action = parse(readFileSync(join(root, ".github/actions/packed-cli/action.yml"), "utf8"));
  const [download, unpack, ...rest] = action.runs.steps;
  assert.deepEqual(rest, []);
  assert.deepEqual(download.with, { name: "packed-cli", path: "${{ runner.temp }}/packed-cli" });
  assert.equal(unpack.shell, "bash");
  write("checkout/dist/cli.js", "built elsewhere");
  bash("checkout", unpack.run);
  assert.equal(readFileSync(join(dir, "checkout/dist/cli.js"), "utf8"), "packed");
  assert.equal(readFileSync(join(dir, "checkout/dist/lib/a.test.js"), "utf8"), "compiled test");
  assert.equal(readFileSync(env.GITHUB_ENV, "utf8"), `SPEX_TEST_ARCHIVE=${env.RUNNER_TEMP}/packed-cli/sublang-spex-1.2.3.tgz\n`);
});

test("release-47: a manual start calls the full checks of a release and can neither tag nor publish (release-48)", () => {
  const ci = load("ci");
  const { full } = ci.jobs;
  assert.equal(full.if, "github.event_name == 'workflow_dispatch'");
  assert.equal(full.uses, load("release").jobs.validate.uses, "the same definition as a release's");
  assert.equal(full.uses, "./.github/workflows/full-checks.yml");
  assert.equal(full.with, undefined, "the source's own version");
  const called = load("full-checks");
  for (const workflow of [ci, called]) {
    assert.deepEqual(workflow.permissions, { contents: "read" });
    for (const job of Object.values(workflow.jobs)) {
      assert.equal(job.permissions, undefined);
      assert.equal(job.secrets, undefined);
      for (const step of job.steps ?? []) {
        assert.doesNotMatch(step.run ?? "", /\bnpm publish\b|\bgit (tag|push)\b|\bgh \b/);
        assert.doesNotMatch(step.uses ?? "", /release/);
      }
    }
  }
});

test("release-45: release validation uses the tagged source; only a tag push publishes the checked tarball", () => {
  const workflow = parse(readFileSync(join(root, ".github/workflows/release.yml"), "utf8"));
  assert.deepEqual(workflow.on.push.tags, ["cli-v*"]);
  assert.equal(workflow.on.workflow_dispatch.inputs.tag.required, true);
  assert.deepEqual(workflow.jobs.validate.with, { "release-tag": "${{ inputs.tag || github.ref_name }}" });
  assert.deepEqual(workflow.jobs.release.needs, ["prepare", "validate"]);
  assert.equal(workflow.jobs.validate.uses, "./.github/workflows/full-checks.yml");
  const steps = workflow.jobs.release.steps;
  const publish = steps.find(step => step.name === "Publish to npm");
  assert.equal(publish.env.NPM_TAG, "${{ needs.prepare.outputs.beta == 'true' && 'next' || 'latest' }}");
  assert.match(publish.run, /npm publish "\$TARBALL".*--provenance --access public --ignore-scripts/);
  assert.match(publish.if, /github.event_name == 'push'/);
  assert.equal(steps.find(step => step.uses?.startsWith("softprops/action-gh-release@")).if, publish.if);
  assert.deepEqual(workflow.jobs.release.permissions, { contents: "write", "id-token": "write" });
  assert.equal(workflow.jobs.validate.if, undefined);
  for (const job of [workflow.jobs.prepare, workflow.jobs.release, load("full-checks").jobs.cli]) {
    const checkouts = job.steps.filter(step => step.uses?.startsWith("actions/checkout@"));
    assert.equal(checkouts.length, 1);
    assert.equal(checkouts[0].with?.ref, undefined, "checkout must use the triggering revision");
    assert.equal(checkouts[0].with?.["fetch-depth"], 0, "the package audit needs the tag history");
  }
  const commands = steps.filter(step => step.run).map(step => step.run);
  const requiredCommands = [
    "node scripts/release-version.mjs prepare --channel=cli",
    "npm ci",
    "npm run build",
    "npm pack --ignore-scripts --json > packed.json",
    "node scripts/release-artifacts.mjs npm --pack=packed.json",
    publish.run,
  ];
  assert.deepEqual(commands.filter(command => requiredCommands.includes(command)), requiredCommands,
    "prepare, build, pack and verify this exact tarball before publishing it");
  assert.equal(steps.find(step => step.id === "packed")?.run, requiredCommands[4]);
  assert.equal(publish.env.TARBALL, "${{ steps.packed.outputs.tarball }}");
  assert.equal(commands.some(command => /\bnpm (test|run test|run smoke)/.test(command)), false);
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(manifest.scripts.prepublishOnly, "npm run build && npm test");
});
