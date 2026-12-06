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
const workflow = parse(readFileSync(join(root, ".github/workflows/ci.yml"), "utf8"));

const AFFECTED = "needs.changes.outputs.affected";
const SUITE_CONDITION = "needs.changes.result == 'success' && needs.changes.outputs.docs-only != 'true'";
const FULL_APP_CONDITION = "needs.changes.result == 'success' && needs.changes.outputs.full == 'true' && needs.changes.outputs.channel == 'app'";
const invokeVerdict = (needs) => spawnSync(process.execPath, [join(root, "scripts/ci-verdict.mjs")], {
  encoding: "utf8", env: { ...process.env, CI_NEEDS: JSON.stringify(needs) },
});
const selected = ({ full = false, channel = "app", docsOnly = false, affected = "" } = {}) => ({
  changes: { result: "success", outputs: { full: String(full), channel, "docs-only": String(docsOnly), ...(affected ? { affected } : {}), "affected-json": JSON.stringify(affected) } },
  test: { result: docsOnly ? "skipped" : "success" },
  journeys: { result: full && channel === "app" ? "success" : "skipped" },
  "desktop-browser": { result: full && channel === "app" ? "success" : "skipped" },
});

test("release-33: PRs cancel only their superseded run; CI has reusable/manual full validation and no nightly or main push (release-30, release-34)", () => {
  assert.equal(workflow.concurrency.group, "ci-${{ github.workflow }}-${{ github.event.pull_request.number || github.run_id }}");
  assert.equal(workflow.concurrency["cancel-in-progress"], "${{ github.event_name == 'pull_request' }}");
  assert.deepEqual(Object.keys(workflow.on).sort(), ["pull_request", "workflow_call", "workflow_dispatch"]);
  assert.deepEqual(workflow.on.pull_request, { branches: ["main"] });
  assert.deepEqual(workflow.on.workflow_call.inputs, {
    full: { type: "boolean", default: false }, channel: { type: "string", default: "app" },
    "release-tag": { type: "string", default: "" },
  });
  assert.equal(workflow.on.workflow_dispatch.inputs.full.default, true);
  assert.deepEqual(workflow.on.workflow_dispatch.inputs.channel.options, ["app", "cli"]);
  assert.deepEqual(workflow.permissions, { contents: "read" });
});

test("release-33: the matrix runs affected Linux/Windows PR suites, the core's in four parts beside the rest, and retains every full platform row (release-34)", () => {
  const matrix = (full, affected) => {
    const run = spawnSync(process.execPath, [join(root, "scripts/ci-verdict.mjs"), "--matrix"], {
      encoding: "utf8", env: { ...process.env, CI_FULL: String(full), CI_AFFECTED: affected },
    });
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout.trim().replace(/^matrix=/, ""));
  };
  const row = (os, version, part = "all") => ({ os, "node-version": version, part });
  // A row whose selection reaches the core: one runner for the rest, four for the core's parts.
  const split = (os, version) => ["rest", "core 1/4", "core 2/4", "core 3/4", "core 4/4"].map((part) => row(os, version, part));
  const linux = row("ubuntu-latest", 22);
  const windows = row("windows-latest", 22);
  for (const affected of ["", "apps/desktop", "apps/server", "e2e"]) {
    assert.deepEqual(matrix(false, affected), { include: [linux] }, affected);
  }
  for (const affected of ["packages/cli", "packages/ui", "packages/ui-extra packages/cli"]) {
    assert.deepEqual(matrix(false, affected), { include: [linux, windows] }, affected);
  }
  for (const affected of ["all", "packages/core apps/desktop"]) {
    assert.deepEqual(matrix(false, affected), { include: [...split("ubuntu-latest", 22), windows] }, affected);
  }
  assert.deepEqual(matrix(false, "packages/ui-extra"), { include: [linux] });
  assert.deepEqual(matrix(false, "packages/core-extra"), { include: [linux] });
  assert.deepEqual(matrix(true, "all"), { include: [
    ...split("ubuntu-latest", 22), ...split("ubuntu-latest", 24), ...split("macos-latest", 22), ...split("macos-latest", 24), windows,
  ] });
  assert.deepEqual(matrix(true, "packages/cli"), { include: [
    linux, row("ubuntu-latest", 24), row("macos-latest", 22), row("macos-latest", 24), windows,
  ] });
  assert.equal(workflow.jobs.test.strategy.matrix, "${{ fromJSON(needs.changes.outputs.matrix) }}");
  assert.equal(workflow.jobs.changes.outputs.matrix, "${{ steps.matrix.outputs.matrix }}");
  const step = workflow.jobs.changes.steps.find((step) => step.id === "matrix");
  assert.equal(step.run, 'node scripts/ci-verdict.mjs --matrix >> "$GITHUB_OUTPUT"');
  assert.deepEqual(step.env, { CI_FULL: "${{ steps.classify.outputs.full }}", CI_AFFECTED: "${{ steps.classify.outputs.affected }}" });
  for (const name of ["journeys", "desktop-browser"]) {
    assert.equal(workflow.jobs[name].needs, "changes");
    assert.equal(workflow.jobs[name].if, FULL_APP_CONDITION);
    assert.deepEqual(workflow.jobs[name].strategy.matrix.os, ["ubuntu-latest", "macos-latest"]);
  }
  assert.deepEqual(workflow.jobs.journeys.strategy.matrix.shard, [1, 2, 3]);
});

test("release-33: classification chooses the exact full channel and keeps shared documentation gates; app provenance precedes installs (release-34, release-41)", () => {
  const changes = workflow.jobs.changes;
  assert.equal(changes["runs-on"], "ubuntu-latest");
  for (const output of ["docs-only", "affected", "full", "channel"]) {
    assert.equal(changes.outputs[output], `\${{ steps.classify.outputs.${output} }}`);
  }
  assert.equal(changes.outputs["affected-json"], "${{ toJSON(steps.classify.outputs.affected) }}", "an empty selection survives job-output serialization");
  const classifyAt = changes.steps.findIndex((step) => step.id === "classify");
  const classify = changes.steps[classifyAt];
  const nodeAt = changes.steps.findIndex((step) => step.uses?.startsWith("actions/setup-node@"));
  assert.ok(nodeAt >= 0 && nodeAt < classifyAt);
  assert.equal(changes.steps[nodeAt].with["node-version"], 22);
  assert.equal(classify.shell, "bash");
  assert.deepEqual(classify.env, { FULL: "${{ inputs.full || false }}", CHANNEL: "${{ inputs.channel || 'app' }}", BASE: "${{ github.base_ref || 'main' }}" });
  assert.match(classify.run, /node scripts\/affected-tests\.mjs --base "origin\/\$BASE" --github-output \| tee -a "\$GITHUB_OUTPUT"/);
  for (const channel of ["app", "cli", "unknown"]) {
    const dir = mkdtempSync(join(tmpdir(), "spex-classify-"));
    const output = join(dir, "output");
    writeFileSync(output, "");
    const run = spawnSync("bash", ["-e", "-o", "pipefail", "-c", classify.run], {
      cwd: root, encoding: "utf8", env: { ...process.env, FULL: "true", CHANNEL: channel, BASE: "main", GITHUB_OUTPUT: output },
    });
    if (channel === "unknown") assert.notEqual(run.status, 0);
    else {
      assert.equal(run.status, 0, run.stderr);
      assert.equal(readFileSync(output, "utf8"), `full=true\nchannel=${channel}\ndocs-only=false\naffected=${channel === "app" ? "all" : "packages/cli"}\n`);
    }
  }
  const guardAt = changes.steps.findIndex((step) => step.run === "node scripts/dependency-closure.mjs --registry-only");
  assert.ok(guardAt > classifyAt);
  assert.equal(changes.steps[guardAt].if, "steps.classify.outputs.full == 'true' && steps.classify.outputs.channel == 'app'");
  assert.ok(changes.steps.slice(0, guardAt).every((step) => !/npm ci/.test(step.run ?? "")));
  const gates = changes.steps.find((step) => step.name === "Documentation alone keeps the spec gates");
  assert.equal(gates.if, "steps.classify.outputs.docs-only == 'true'");
  assert.match(gates.run, /npm run build -w packages\/cli/);
  assert.match(gates.run, /node scripts\/affected-tests\.mjs --base "origin\/\$BASE" --run/);
  assert.ok(
    gates.run.indexOf('SPEX_TLAPM="$(bash scripts/proof-system.sh "$RUNNER_TEMP/tlapm")"') < gates.run.indexOf("node scripts/affected-tests.mjs"),
    "its spex verify has the proof system's rolling build (DR-252)",
  );
  assert.equal(gates.env.BASE, "${{ github.base_ref || 'main' }}");
  assert.equal(workflow.jobs.test.needs, "changes");
  assert.equal(workflow.jobs.test.if, SUITE_CONDITION);
});

test("release-33: fast gates precede selected suites, once per row; Windows retains its supported subset (release-34)", () => {
  const steps = workflow.jobs.test.steps;
  const buildAt = steps.findIndex((step) => step.name === "Build and catalogs");
  assert.ok(buildAt > steps.findIndex((step) => step.run === "npm ci"));
  assert.equal(steps[buildAt].run, "npm run build");
  assert.equal(steps[buildAt].if, undefined, "every part builds what its suites run");
  const gateAt = steps.findIndex((step) => step.name === "Types and specifications");
  assert.ok(gateAt > buildAt);
  assert.equal(steps[gateAt].shell, "bash", "Windows stops after any failed gate command");
  assert.equal(steps[gateAt].run.trim(), "node packages/cli/dist/cli.js lint\nnpm run typecheck -w e2e");
  assert.equal(steps[gateAt].if, "${{ !startsWith(matrix.part, 'core') }}", "the rest's runner or the whole row's runs the gates; no core part repeats them");
  // The guards run right after the spec gates, once per change (DR-252).
  const guardsAt = steps.findIndex((step) => step.name === "Guards");
  assert.equal(guardsAt, gateAt + 1);
  assert.deepEqual(
    steps[guardsAt].run.trim().split("\n"),
    [
      'SPEX_TLAPM="$(bash scripts/proof-system.sh "$RUNNER_TEMP/tlapm")"',
      "export SPEX_TLAPM",
      `printf '%s\\n' "SPEX_TLAPM=$SPEX_TLAPM" >> "$GITHUB_ENV"`,
      "node packages/cli/dist/cli.js verify",
    ],
    "with the proof system's rolling build, not pinned, named to the steps after it: the CLI's guard tests of the row check proofs with it",
  );
  assert.equal(steps[guardsAt].if, "${{ runner.os == 'Linux' && !startsWith(matrix.part, 'core') }}", "the repository's own guards run once per change, on Linux; no core part repeats the check");
  const atlas = steps.find(step => step.run?.split("\n").includes("npm run test:skill-atlas -w packages/cli"));
  assert.equal(atlas?.if, "(runner.os == 'Linux' || (runner.os == 'macOS' && matrix.node-version == 22)) && !startsWith(matrix.part, 'core') && (needs.changes.outputs.affected == 'all' || contains(needs.changes.outputs.affected, 'packages/cli'))", "the Skill Atlas browser suite runs on both Linux and macOS");
  assert.equal(steps.filter((step) => /cli\.js verify/.test(step.run ?? "")).length, 1, "one step runs the guards");
  const reachAt = steps.findIndex((step) => step.name === "Tests the change reaches");
  assert.ok(reachAt > guardsAt);
  assert.equal(steps[reachAt].run, `node scripts/affected-tests.mjs --run "\${{ ${AFFECTED} }}" --part "\${{ matrix.part }}"`);
  assert.equal(steps[reachAt].if, "runner.os != 'Windows'");
  const lfs = steps.find((step) => step.run === "git lfs version");
  assert.equal(lfs.if, `runner.os != 'Windows' && (${AFFECTED} == 'all' || contains(${AFFECTED}, 'packages/core'))`);
  const windows = [
    ["Windows scaffold tests", "packages/cli", "npm test -w packages/cli"],
    ["Windows UI tests", "packages/ui", "npm test -w packages/ui"],
    ["Windows native core tests", "packages/core", "node --test packages/core/dist/platform.integration.test.js packages/core/dist/windows-storage.integration.test.js packages/core/dist/compile-module-scope.integration.test.js packages/core/dist/space-git.test.js"],
  ];
  for (const [name, folder, run] of windows) {
    const step = steps.find((candidate) => candidate.name === name);
    assert.equal(step.run, run, name);
    assert.equal(step.if, `runner.os == 'Windows' && (${AFFECTED} == 'all' || contains(${AFFECTED}, '${folder}'))`, name);
  }
  // The store's and Git's removals, the clones' moves and the credential
  // helper's line run on the Node the app's Electron ships.
  const appNode = steps.find((candidate) => candidate.name === "Windows core suites on the app's Node");
  assert.equal(appNode.shell, "bash");
  assert.equal(appNode.if, `runner.os == 'Windows' && (${AFFECTED} == 'all' || contains(${AFFECTED}, 'packages/core'))`);
  assert.equal(appNode.run, "env -u ELECTRON_SKIP_BINARY_DOWNLOAD node node_modules/electron/install.js\nELECTRON_RUN_AS_NODE=1 \"$(node -p \"require('electron')\")\" --test packages/core/dist/store-removal.integration.test.js packages/core/dist/git-removal.integration.test.js packages/core/dist/git-credential.integration.test.js packages/core/dist/clone-moves.integration.test.js\n");
  assert.ok(!steps.some((step) => /^npm test\s*$/.test(step.run ?? "")));
});

test("release-33: one checks gate always evaluates every job with no stand-in or conditionally bypassed verdict (release-44)", () => {
  const checks = workflow.jobs.checks;
  assert.equal(checks.if, "always()");
  assert.deepEqual(checks.needs.slice().sort(), Object.keys(workflow.jobs).filter((name) => name !== "checks").sort());
  assert.deepEqual(checks.needs.slice().sort(), ["changes", "desktop-browser", "journeys", "test"]);
  assert.equal(checks["continue-on-error"], undefined);
  assert.equal(checks.name, undefined);
  const verify = checks.steps.find((step) => step.run === "node scripts/ci-verdict.mjs");
  assert.deepEqual(verify.env, { CI_NEEDS: "${{ toJSON(needs) }}" });
  assert.equal(verify.if, undefined);
  assert.equal(verify["continue-on-error"], undefined);
  assert.ok(Object.values(workflow.jobs).every((job) => !job.name), "no job impersonates another check");
});

test("release-33: the real verdict accepts the selected PR, documentation and full channel plans and refuses failed, cancelled, skipped or missing work (release-44)", () => {
  const plans = [selected(), selected({ affected: "packages/ui" }), selected({ docsOnly: true }),
    selected({ full: true, affected: "all" }), selected({ full: true, channel: "cli", affected: "packages/cli" })];
  for (const plan of plans) {
    const pass = invokeVerdict(plan);
    assert.equal(pass.status, 0, pass.stderr);
    for (const name of Object.keys(plan)) {
      for (const result of ["failure", "cancelled", "skipped", "success", undefined]) {
        if (plan[name].result === result) continue;
        const broken = structuredClone(plan);
        if (result === undefined) delete broken[name];
        else broken[name].result = result;
        const run = invokeVerdict(broken);
        assert.notEqual(run.status, 0, `${name} ${result}: ${run.stdout}`);
      }
    }
  }
  for (const outputs of [undefined, {}, { full: "maybe" },
    { full: "true", channel: "app", "docs-only": "false", "affected-json": '"packages/ui"' },
    { full: "true", channel: "cli", "docs-only": "false", "affected-json": '"all"' },
    { full: "false", channel: "app", "docs-only": "true", "affected-json": '"packages/ui"' },
    { full: "false", channel: "unknown", "docs-only": "false", "affected-json": '""' },
    { full: "false", channel: "app", "docs-only": "false" },
    { full: "false", channel: "app", "docs-only": "false", "affected-json": 'null' },
    { full: "false", channel: "app", "docs-only": "false", "affected-json": '' }]) {
    const plan = selected();
    plan.changes.outputs = outputs;
    assert.notEqual(invokeVerdict(plan).status, 0, JSON.stringify(outputs));
  }
});

test("release-33: each journey shard runs its third of the journeys and keeps its own report (release-34, DR-185)", () => {
  const steps = workflow.jobs.journeys.steps;
  const journeys = steps.find((step) => step.name === "Browser journeys");
  assert.equal(journeys.run, "npm run e2e -- --shard=${{ matrix.shard }}/3");
  // npm reads an option after a script's name as its own unless a `--` precedes it, so the root script ends with one.
  assert.equal(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts.e2e, "npm run journeys -w e2e --", "the shard reaches Playwright");
  const report = steps.find((step) => typeof step.uses === "string" && step.uses.startsWith("actions/upload-artifact@"));
  assert.ok(report && report.if === "failure()", "a failed shard keeps its report");
  assert.equal(report.with.name, "journey-report-${{ matrix.os }}-${{ matrix.shard }}", "one artifact name per shard");
});

// The rolling build has a file for these hosts alone; on any other the script says so and ends.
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
  const buildAt = lines.indexOf("npm run -s build > /dev/null");
  const guardsAt = lines.indexOf("node packages/cli/dist/cli.js verify");
  assert.ok(buildAt > lines.indexOf("npx @sublang/spex lint"), "the build follows the spec lint");
  assert.ok(guardsAt > buildAt, "the guards run after the build");
  const fetchAt = lines.findIndex((line) => line.includes("bash scripts/proof-system.sh"));
  assert.ok(fetchAt > buildAt && fetchAt < guardsAt, "the proof system is fetched where SPEX_TLAPM names none, before the guards run");
  assert.ok(lines.indexOf('echo "prepush: clean"') > guardsAt);
  assert.ok(lines.includes("set -euo pipefail"), "a guard that does not pass ends the check");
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
  assert.match(script, /--jq "\(\$newest\)"' as \$checks \| \{head: \.headRefOid, mergeable, done: \(\(\$checks\|length\) > 0 and \(\[\$checks\[\] \| \.status\]/, "done read over the newest runs");
  assert.match(script, /green: \(any\(\$checks\[\]; \.workflowName == "CI" and \.name == "checks" and \.status == "COMPLETED" and \.conclusion == "SUCCESS"\)/, "the newest CI run's checks gate must succeed");
  assert.match(script, /and \(\[\$checks\[\] \| \.conclusion\] \| all\(\. == "SUCCESS" or \. == "SKIPPED" or \. == "NEUTRAL"\)\)/, "every other newest check green");
  assert.match(script, /--jq "\(\$newest\)"' \| \.\[\] \| select\(\(\.conclusion != "SUCCESS"/, "the failing checks listed from the newest runs");
  assert.doesNotMatch(script, /\.statusCheckRollup\[\]/, "no judgment over the whole rollup");
  assert.match(script, /The head moved; run again for the new head/, "a moved head is refused");
  assert.match(script, /if \[ -n "\$now" \] && \[ "\$now" != "\$head" \]; then/, "only a read naming another head is a move");
  assert.match(script, /gh pr merge "\$number" --merge --match-head-commit "\$head"/, "the merge names the head checked");
  assert.match(script, /name: \(\.name \/\/ \.context\)/, "a status context named by its context");
  assert.match(script, /conclusion: \(\.conclusion \/\/ \.state\)/, "a status context judged by its state");
  assert.equal(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts["merge-on-green"], "bash scripts/merge-on-green.sh");
});

test("release-33: the merge-on-green script judges each workflow's newest run, keeping a status context judged by its state (release-29)", (t) => {
  if (spawnSync("jq", ["--version"]).error) {
    t.skip("jq is not on PATH: the script's jq filters cannot run");
    return;
  }
  const script = readFileSync(join(root, "scripts/merge-on-green.sh"), "utf8");
  const newest = /^newest='([^']*)'$/m.exec(script)?.[1];
  const state = /--jq "\(\$newest\)"'( as \$checks [^']*)'/.exec(script)?.[1];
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
    check("checks", 39980673777, "COMPLETED", "SUCCESS"),
  ];
  const context = { __typename: "StatusContext", context: "ci/external", state: "SUCCESS", targetUrl: "https://ci.example.test/build/7" };
  const label = (entry) => `${entry.name ?? entry.context} ${entry.conclusion ?? entry.state}`;
  const [kept] = jq(newest, { statusCheckRollup: [...checks, context] });
  assert.deepEqual(kept.map(label).sort(), ["checks SUCCESS", "ci/external SUCCESS", "journeys (ubuntu-latest) SUCCESS", "test (ubuntu-latest, 22) SUCCESS"]);
  const pr = { headRefOid: "b6bd25a7", mergeable: "MERGEABLE", statusCheckRollup: checks };
  assert.deepEqual(jq(`(${newest})${state}`, pr), [{ head: "b6bd25a7", mergeable: "MERGEABLE", done: true, green: true }]);
  const red = { statusCheckRollup: [...checks.slice(0, 3), check("journeys (ubuntu-latest)", 39980673777, "COMPLETED", "FAILURE"), checks.at(-1)] };
  assert.deepEqual(jq(`(${newest})${failing}`, red), ["journeys (ubuntu-latest) FAILURE"]);
  // A commit status has no status or conclusion: its state decides both.
  assert.deepEqual(jq(`(${newest})${state}`, { ...pr, statusCheckRollup: [...checks, context] }), [{ head: "b6bd25a7", mergeable: "MERGEABLE", done: true, green: true }]);
  for (const waiting of ["PENDING", "EXPECTED"]) {
    assert.deepEqual(jq(`(${newest})${state}`, { ...pr, statusCheckRollup: [...checks, { ...context, state: waiting }] }), [{ head: "b6bd25a7", mergeable: "MERGEABLE", done: false, green: false }], waiting);
  }
  const failed = { ...pr, statusCheckRollup: [...checks, { ...context, state: "FAILURE" }] };
  assert.deepEqual(jq(`(${newest})${state}`, failed), [{ head: "b6bd25a7", mergeable: "MERGEABLE", done: true, green: false }]);
  assert.deepEqual(jq(`(${newest})${failing}`, failed), ["ci/external FAILURE"]);
  // An earlier successful gate, an unrelated workflow's namesake or an
  // optional status context cannot supply a missing gate in the newest CI run.
  for (const substitute of [
    check("checks", 9973185691, "COMPLETED", "SUCCESS"),
    { ...check("checks", 39980673778, "COMPLETED", "SUCCESS"), workflowName: "Other" },
    { ...context, context: "checks" },
  ]) {
    assert.deepEqual(jq(`(${newest})${state}`, { ...pr, statusCheckRollup: [...checks.slice(0, -1), substitute] }), [{ head: "b6bd25a7", mergeable: "MERGEABLE", done: true, green: false }]);
  }
  for (const conclusion of ["SKIPPED", "NEUTRAL", "FAILURE", "CANCELLED"]) {
    const blocked = { ...pr, statusCheckRollup: [...checks.slice(0, -1), check("checks", 39980673777, "COMPLETED", conclusion)] };
    assert.deepEqual(jq(`(${newest})${state}`, blocked), [{ head: "b6bd25a7", mergeable: "MERGEABLE", done: true, green: false }], conclusion);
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
    assert.match(run.stderr, /without a successful CI checks gate/, name);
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
  const cases = [
    { name: "a failed and an empty read, then green", replies: ["2b11055a", "fail", "", state("2b11055a")], status: 0, merged: true },
    { name: "a failed read, then another head", replies: ["2b11055a", "fail", state("3c22166b")], status: 2, merged: false },
    { name: "green, then a merge GitHub refuses", replies: ["2b11055a", state("2b11055a")], status: 2, merged: true, refused: true },
  ];
  const merge = "pr merge 232 --merge --match-head-commit 2b11055a";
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
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_LOG: log, GH_COUNT: count, GH_REPLIES: replies, GH_MERGE_FAIL: refuse },
    });
    const calls = readFileSync(log, "utf8").split("\n").filter(Boolean);
    assert.equal(run.status, c.status, `${c.name}: ${run.stderr}`);
    assert.equal(calls.includes("sleep 60"), c.replies.includes("fail"), `${c.name}: a failed read, and only a failed read, waits the poll's 60 s and reads again`);
    // Where the merge went, never how many times (release-31): the checked head, and no other.
    assert.equal(calls.includes(merge), c.merged, `${c.name}: the merge names the checked head`);
    assert.ok(calls.filter((call) => call.startsWith("pr merge ")).every((call) => call === merge), `${c.name}: no merge names another head`);
    if (c.status === 0) {
      assert.match(run.stdout, /Merged #232/, c.name);
      assert.doesNotMatch(run.stderr, /The head moved/, c.name);
    } else if (c.refused) {
      assert.match(run.stderr, /GitHub refused the merge; if the head moved, run again for the new head\./, c.name);
      assert.doesNotMatch(run.stdout, /Merged #232/, c.name);
    } else {
      assert.match(run.stderr, /The head moved; run again for the new head\./, c.name);
    }
  }
});


test("release-46: release CI injects the same version before installs", () => {
  for (const name of ["changes", "test", "journeys", "desktop-browser"]) {
    const steps = workflow.jobs[name].steps;
    const at = steps.findIndex(step => step.name === "Prepare release version");
    assert(at > 0, name);
    assert.equal(steps[at].if, "inputs.release-tag != ''");
    assert.deepEqual(steps[at].env, { RELEASE_TAG: "${{ inputs.release-tag }}", RELEASE_CHANNEL: "${{ inputs.channel }}" });
    assert.equal(steps[at].run, "node scripts/release-version.mjs prepare");
    assert(steps.slice(0, at).every(step => !/npm ci/.test(step.run ?? "")), name);
  }
  const desktopBuild = workflow.jobs["desktop-browser"].steps.find(step => step.run?.includes("electron-builder"));
  assert.match(desktopBuild.run, /--config\.mac\.identity=null --config\.mac\.forceCodeSigning=false/);
});

const workflowsByName = Object.fromEntries(["ci", "app-release", "release", "caches"]
  .map((name) => [name, parse(readFileSync(join(root, `.github/workflows/${name}.yml`), "utf8"))]));
const DOWNLOAD_CACHES = "./.github/actions/download-caches";
const installs = (step) => /(^|\n)\s*npm ci(\s|$)/.test(step.run ?? "");

test("release-33: every workflow step running npm ci restores the download caches first, and a job installing nothing saves no npm cache (release-49)", () => {
  let seen = 0;
  for (const [name, current] of Object.entries(workflowsByName)) {
    for (const [jobName, job] of Object.entries(current.jobs)) {
      const steps = job.steps ?? [];
      const installAt = steps.findIndex(installs);
      const node = steps.find((step) => step.uses?.startsWith("actions/setup-node@"));
      if (node?.with?.cache === "npm") assert.ok(installAt >= 0, `${name}/${jobName} saves an npm cache without installing`);
      steps.forEach((step, at) => {
        if (!installs(step)) return;
        seen += 1;
        const caches = steps.slice(0, at).find((candidate) => candidate.uses === DOWNLOAD_CACHES);
        assert.ok(caches, `${name}/${jobName} installs before restoring the download caches`);
        assert.equal(caches.if, step.if, `${name}/${jobName} restores the caches whenever it installs`);
      });
    }
  }
  assert.ok(seen >= 7, "every workflow install was inspected");
  assert.equal(workflow.jobs.changes.steps.find((step) => step.uses?.startsWith("actions/setup-node@")).with.cache, undefined, "the classifier saves no npm cache");
});

test("release-33: the download caches key each archive by platform and locked version, restoring Electron's where its installer and packager both read it (release-49)", () => {
  const action = parse(readFileSync(join(root, ".github/actions/download-caches/action.yml"), "utf8"));
  assert.equal(action.runs.using, "composite");
  const [locked, electron, dugite] = action.runs.steps;
  assert.equal(locked.id, "locked");
  assert.equal(electron.uses, "actions/cache@v4");
  assert.deepEqual(electron.with, { path: "${{ steps.locked.outputs.electron-cache }}", key: "electron-${{ runner.os }}-${{ runner.arch }}-${{ steps.locked.outputs.electron }}" });
  assert.equal(dugite.uses, "actions/cache@v4");
  assert.deepEqual(dugite.with, { path: "${{ runner.temp }}/dugite-cache", key: "dugite-${{ runner.os }}-${{ runner.arch }}-${{ steps.locked.outputs.dugite }}" });

  // The step itself, run over the repository's lockfile under a scratch home.
  const dir = mkdtempSync(join(tmpdir(), "spex-download-caches-"));
  const home = join(dir, "home");
  mkdirSync(home);
  const output = join(dir, "output");
  const env = join(dir, "env");
  writeFileSync(output, "");
  writeFileSync(env, "");
  const { XDG_CACHE_HOME: _xdg, LOCALAPPDATA: _local, electron_config_cache: _cache, ...base } = process.env;
  const run = spawnSync("bash", ["-e", "-c", locked.run], {
    cwd: root, encoding: "utf8", env: { ...base, HOME: home, GITHUB_OUTPUT: output, GITHUB_ENV: env, RUNNER_TEMP: dir },
  });
  assert.equal(run.status, 0, run.stderr);
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8")).packages;

  // Electron's installer and electron-builder each use their own copy of
  // @electron/get, neither naming a cache; under the same home both
  // default to the directory the action restores (release-49).
  const resolveFrom = (from, request) => execFileSync(process.execPath, ["-p", `require("node:module").createRequire(${JSON.stringify(join(root, from))}).resolve(${JSON.stringify(request)})`], { encoding: "utf8" }).trim();
  const installerCache = resolveFrom("node_modules/electron/install.js", "@electron/get").replace(/index\.js$/, "Cache.js");
  const packagerCache = resolveFrom("node_modules/app-builder-lib/out/util/electronGet.js", "@electron/get").replace(/index\.js$/, "Cache.js");
  const defaultRoot = (cacheModule) => {
    const probe = spawnSync(process.execPath, ["--input-type=module", "-e", `const { Cache } = await import(${JSON.stringify(pathToFileURL(cacheModule).href)}); console.log(new Cache().cacheRoot);`], {
      encoding: "utf8", env: { ...base, HOME: home },
    });
    assert.equal(probe.status, 0, probe.stderr);
    return probe.stdout.trim();
  };
  const shared = defaultRoot(installerCache);
  assert.equal(defaultRoot(packagerCache), shared, "the packager reuses the installer's archive");
  assert.equal(readFileSync(output, "utf8"), `electron=${lock["node_modules/electron"].version}\ndugite=${lock["node_modules/dugite"].version}\nelectron-cache=${shared}\n`);
  assert.equal(readFileSync(env, "utf8"), `DUGITE_CACHE_DIR=${dir}/dugite-cache\n`, "no Electron cache override parts the installer from the packager");
  for (const [name, current] of Object.entries(workflowsByName)) assert.doesNotMatch(JSON.stringify(current), /electron_config_cache|electronDownload/, name);
  assert.equal(JSON.parse(readFileSync(join(root, "apps/desktop/package.json"), "utf8")).build.electronDownload, undefined, "the packager names no cache of its own");
  assert.match(readFileSync(join(root, "node_modules/dugite/script/config.js"), "utf8"), /process\.env\.DUGITE_CACHE_DIR/);
});

test("release-33: the download caches restore the pinned TLC jar, name it only with the pinned digest and leave no empty folder to save (release-49)", () => {
  const action = parse(readFileSync(join(root, ".github/actions/download-caches/action.yml"), "utf8"));
  const [pin, cache, fetch] = action.runs.steps.slice(3);
  assert.equal(action.runs.steps.length, 6);
  assert.equal(pin.id, "tlc");
  assert.equal(cache.uses, "actions/cache@v4");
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
  const source = readFileSync(join(root, "packages/cli/src/guards/tlc.ts"), "utf8");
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

test("release-33: every job that runs the CLI's tests or the guards names the runner's Java 21 before it installs (release-34, release-49)", () => {
  const JAVA = "Java 21 for TLC";
  const jobs = [
    [workflow.jobs.test.steps, undefined],
    [workflow.jobs.changes.steps, "steps.classify.outputs.docs-only == 'true'"],
  ];
  for (const [steps, condition] of jobs) {
    const at = steps.findIndex((step) => step.name === JAVA);
    assert.ok(at > 0);
    assert.equal(steps[at].if, condition);
    assert.equal(steps[at].shell, "bash");
    assert.equal(steps[at - 1].uses, DOWNLOAD_CACHES, "the pinned jar is restored and named first");
    assert.equal(steps[at - 1].if, condition);
    const next = steps.slice(at + 1).findIndex(installs);
    assert.ok(next >= 0, "Java is named before the install and every later step");
    assert.equal(steps[at].run, workflow.jobs.test.steps.find((step) => step.name === JAVA).run);
  }
  const { run } = workflow.jobs.test.steps.find((step) => step.name === JAVA);
  const { JAVA_HOME_21_X64: _x64, JAVA_HOME_21_ARM64: _arm, JAVA_HOME_21_arm64: _arm2, ...base } = process.env;
  const named = (vars) => {
    const dir = mkdtempSync(join(tmpdir(), "spex-java-"));
    const env = join(dir, "env");
    writeFileSync(env, "");
    const ran = spawnSync("bash", ["-e", "-c", run], { encoding: "utf8", env: { ...base, ...vars, GITHUB_ENV: env } });
    assert.equal(ran.status, 0, ran.stderr);
    return { env: readFileSync(env, "utf8"), stdout: ran.stdout };
  };
  assert.equal(named({ JAVA_HOME_21_X64: "/opt/java/21-x64" }).env, "JAVA_HOME=/opt/java/21-x64\n");
  assert.equal(named({ JAVA_HOME_21_ARM64: "/opt/java/21-arm64" }).env, "JAVA_HOME=/opt/java/21-arm64\n");
  assert.equal(named({ JAVA_HOME_21_arm64: "/opt/java/21-arm" }).env, "JAVA_HOME=/opt/java/21-arm\n");
  // A runner that names none keeps the Java it has, and says so.
  const none = named({});
  assert.equal(none.env, "");
  assert.match(none.stdout, /::warning::This runner names no preinstalled Java 21; TLC runs on the Java it finds\./);
});

test("release-33: the cache seed runs on main's lockfile, TLC-pin and cache-tooling changes or on request on main, refusing any other ref, installing and fetching Electron in jobs of their own on every platform, each retried, and running nothing else (release-50)", () => {
  const seed = workflowsByName.caches;
  assert.deepEqual(Object.keys(seed.on).sort(), ["push", "workflow_dispatch"]);
  assert.deepEqual(seed.on.push, { branches: ["main"], paths: ["package-lock.json", ".github/workflows/caches.yml", ".github/actions/download-caches/action.yml", "packages/cli/src/guards/tlc.ts"] });
  // The jar's key is its pinned release, which the action reads from that last file.
  assert.match(readFileSync(join(root, ".github/actions/download-caches/action.yml"), "utf8"), /readFileSync\("packages\/cli\/src\/guards\/tlc\.ts", "utf8"\)/);
  assert.deepEqual(seed.permissions, { contents: "read" });
  assert.deepEqual(Object.keys(seed.jobs), ["ref", "install", "electron"]);
  // A request on any other ref would save caches no pull request or release reads.
  const ref = seed.jobs.ref;
  assert.equal(ref["runs-on"], "ubuntu-latest");
  assert.deepEqual(ref.steps.map((step) => step.uses ?? step.name), ["Seed only under main"]);
  assert.deepEqual(ref.steps[0].env, { REF: "${{ github.ref }}" });
  for (const [value, ok] of [["refs/heads/main", true], ["refs/heads/faster-ci", false], ["refs/tags/app-v1.0.0", false], ["refs/heads/main-old", false], ["", false]]) {
    const guard = spawnSync("bash", ["-e", "-c", ref.steps[0].run], { encoding: "utf8", env: { ...process.env, REF: value } });
    assert.equal(guard.status === 0, ok, value);
    if (!ok) assert.match(guard.stdout, /::error::.*main.*\b(dispatch|run) it on main\b/, value);
  }
  // Two jobs per platform, each saving only what its own success verified (DR-230).
  for (const name of ["install", "electron"]) {
    const job = seed.jobs[name];
    assert.equal(job.needs, "ref", `${name}: no platform installs or saves before the ref is main`);
    assert.deepEqual(job.strategy.matrix.os, ["ubuntu-latest", "macos-latest", "windows-latest"], name);
    assert.equal(job.strategy["fail-fast"], false, `${name}: one platform's failure cancels no other platform's save`);
    assert.equal(job["runs-on"], "${{ matrix.os }}", name);
    assert.equal(job["continue-on-error"], undefined, `${name}: a failed fetch fails its job, which then saves nothing`);
    for (const step of job.steps) assert.equal(step["continue-on-error"], undefined, `${name}: ${step.name ?? step.uses ?? step.run}`);
  }
  const install = seed.jobs.install;
  assert.deepEqual(install.steps.map((step) => step.uses ?? step.name), [
    "actions/checkout@v4", "actions/setup-node@v4", DOWNLOAD_CACHES, "Install, retrying a failed download",
  ]);
  assert.equal(install.steps[1].with.cache, "npm", "the install's success saves npm's cache");
  const electron = seed.jobs.electron;
  assert.deepEqual(electron.steps.map((step) => step.uses ?? step.run ?? step.name), [
    "actions/checkout@v4", "actions/setup-node@v4", DOWNLOAD_CACHES, "npm ci --ignore-scripts", electron.steps[4].run,
  ]);
  assert.equal(electron.steps[4].name, "Fetch Electron into its cache, retrying a failed download");
  assert.equal(electron.steps[1].with.cache, undefined, "an install without its scripts saves no npm cache");

  // dugite's own configuration names the archive in DUGITE_CACHE_DIR and its checksum; the install's cleanup reads them.
  const dugiteCache = mkdtempSync(join(tmpdir(), "spex-dugite-config-"));
  const dugiteConfig = JSON.parse(execFileSync(process.execPath, ["-p", 'JSON.stringify(require("./node_modules/dugite/script/config.js")())'], {
    cwd: root, encoding: "utf8", env: { ...process.env, DUGITE_CACHE_DIR: dugiteCache },
  }));
  assert.equal(resolve(dugiteConfig.tempFile, ".."), resolve(dugiteCache));
  assert.match(dugiteConfig.checksum, /^[0-9a-f]{64}$/);

  // Each retry loop, run with stand-ins: `npm ci` (or Electron's
  // installer) fails a given number of times, writing what a cut-short or
  // a whole download leaves in dugite's cache when told to, and npm's
  // rollback taking the project's dugite with it unless it stays installed;
  // `npm install --prefix` installs the locked dugite apart, unless the
  // registry is down; `sleep` records its delays without waiting. Each
  // fixture dugite configuration names the archive and its checksum.
  const GOOD = "a complete archive";
  const PARTIAL = "cut short";
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8")).packages;
  const configModule = (tempFile) => `module.exports = () => ({ tempFile: ${JSON.stringify(tempFile)}, checksum: ${JSON.stringify(createHash("sha256").update(GOOD).digest("hex"))} });\n`;
  const retry = (step, failures, standIn, { restored, written, dugiteInstalled = false, registry = true } = {}) => {
    const dir = mkdtempSync(join(tmpdir(), "spex-seed-retry-"));
    const log = (name) => join(dir, `${name}.log`);
    const cache = join(dir, "dugite-cache");
    mkdirSync(cache);
    const tempFile = join(cache, "dugite.tar.gz");
    if (restored !== undefined) writeFileSync(tempFile, restored);
    if (dugiteInstalled) {
      mkdirSync(join(dir, "node_modules", "dugite", "script"), { recursive: true });
      writeFileSync(join(dir, "node_modules", "dugite", "script", "config.js"), configModule(tempFile));
    }
    writeFileSync(join(dir, "package-lock.json"), JSON.stringify({ packages: { "node_modules/dugite": { version: lock["node_modules/dugite"].version } } }));
    const lockedConfig = join(dir, "locked-config.js");
    writeFileSync(lockedConfig, configModule(tempFile));
    const bin = join(dir, "bin");
    mkdirSync(bin);
    const fake = (name, body) => writeFileSync(join(bin, name), ["#!/usr/bin/env bash", `echo "$*" >> "${log(name)}"`, body, ""].join("\n"), { mode: 0o755 });
    // A failing try writes, if told to, only where dugite would: a download is fetched afresh only when no archive stands.
    const write = written === undefined ? "" : `[ -e "${tempFile}" ] || printf %s ${JSON.stringify(written)} > "${tempFile}"; `;
    const tries = (counted) => `[ "$(grep -c '${counted}' "${log(standIn)}")" -gt ${failures} ] && exit 0; ${write}exit 1`;
    if (standIn === "npm") {
      fake("npm", [
        'if [ "$1" = install ]; then',
        registry === "recovers" ? `  [ "$(grep -c '^install' "${log("npm")}")" -gt 1 ] || exit 1` : "",
        registry ? `  prefix=$(printf '%s\\n' "$@" | sed -n '/^--prefix$/{n;p;}'); mkdir -p "$prefix/node_modules/dugite/script" && cp "${lockedConfig}" "$prefix/node_modules/dugite/script/config.js"; exit 0` : "  exit 1",
        "fi",
        tries("^ci"),
      ].join("\n"));
    } else {
      fake(standIn, tries("install.js"));
    }
    fake("sleep", "exit 0");
    assert.equal(step.shell, "bash");
    const runnerTemp = join(dir, "runner-temp");
    mkdirSync(runnerTemp);
    const run = spawnSync("bash", ["-c", step.run], {
      cwd: dir, encoding: "utf8",
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, ...step.env, RETRY_SECONDS: String(step.env.RETRY_SECONDS), DUGITE_CACHE_DIR: cache, RUNNER_TEMP: runnerTemp },
    });
    const lines = (name) => (existsSync(log(name)) ? readFileSync(log(name), "utf8").split("\n").filter(Boolean) : []);
    const calls = lines(standIn).filter((line) => standIn !== "npm" || line.startsWith("ci")).length;
    return { status: run.status, calls, delays: lines("sleep"), archive: existsSync(tempFile) ? readFileSync(tempFile, "utf8") : null, installs: standIn === "npm" ? lines("npm").filter((line) => line.startsWith("install")) : [], warned: /::warning::No dugite checksum/.test(run.stdout) };
  };
  assert.deepEqual(install.steps[3].env, { RETRY_SECONDS: 60 });
  const installRun = install.steps[3];
  const pass = (calls, archive, extra = {}) => ({ status: 0, calls, delays: ["60", "120"].slice(0, calls - 1), archive, warned: false, ...extra });
  const strip = ({ installs: _installs, ...rest }) => rest;
  const first = retry(installRun, 0, "npm", { restored: GOOD });
  assert.deepEqual(strip(first), pass(1, GOOD));
  assert.equal(first.installs.length, 1, "the locked dugite is installed apart once");
  assert.match(first.installs[0], new RegExp(`^install --prefix \\S+ --no-save --ignore-scripts .*\\bdugite@${lock["node_modules/dugite"].version.replace(/\./g, "\\.")}$`), "the locked version, its scripts never run");
  assert.deepEqual(strip(retry(installRun, 1, "npm", { restored: GOOD })), pass(2, GOOD), "a restored archive stays though npm rolled the install back");
  assert.deepEqual(strip(retry(installRun, 2, "npm", { written: PARTIAL })), pass(3, null), "a partial archive is dropped though npm rolled dugite back");
  assert.deepEqual(strip(retry(installRun, 1, "npm", { written: GOOD })), pass(2, GOOD), "a cold cache keeps the archive dugite verified though another script's failure rolled the install back");
  assert.deepEqual(strip(retry(installRun, 2, "npm", { written: PARTIAL, dugiteInstalled: true, registry: false })), pass(3, null), "without the locked copy, the installed dugite's checksum still drops a partial archive");
  assert.deepEqual(strip(retry(installRun, 1, "npm", { written: PARTIAL, registry: false })), pass(2, PARTIAL, { warned: true }), "with no checksum at all, the cache is kept as it is and the run warns");
  assert.deepEqual(strip(retry(installRun, 1, "npm", { written: PARTIAL, registry: "recovers" })), pass(2, null), "a locked copy installed just before a retry checks the cache before that retry");
  assert.deepEqual(strip(retry(installRun, 3, "npm", { restored: GOOD })), { status: 1, calls: 3, delays: ["60", "120"], archive: GOOD, warned: false }, "three failed attempts fail the job");
  const fetchRun = electron.steps[4];
  assert.deepEqual(fetchRun.env, { RETRY_SECONDS: 60 });
  assert.deepEqual(strip(retry(fetchRun, 1, "node")), { status: 0, calls: 2, delays: ["60"], archive: null, warned: false });
  assert.deepEqual(strip(retry(fetchRun, 3, "node")), { status: 1, calls: 3, delays: ["60", "120"], archive: null, warned: false });
  // No other workflow gained a push-to-main or scheduled trigger.
  for (const [name, current] of Object.entries(workflowsByName)) {
    if (name === "caches") continue;
    assert.equal(current.on.schedule, undefined, name);
    assert.ok(!(current.on.push?.branches ?? []).includes("main"), name);
  }
});

/** Run each real runner against an installed copy of the exported preload. */
function runnerFixture(tree, pkg) {
  const script = `packages/${pkg}/scripts/run-tests.cjs`;
  mkdirSync(dirname(join(tree, script)), { recursive: true });
  writeFileSync(join(tree, script), readFileSync(join(root, script)));
  const installed = join(tree, "node_modules", "@sublang", "spex");
  const manifest = readFileSync(fileURLToPath(import.meta.resolve("@sublang/spex/package.json")), "utf8");
  const entry = join(installed, JSON.parse(manifest).exports["./testing/exit-guard"]);
  mkdirSync(dirname(entry), { recursive: true });
  writeFileSync(join(installed, "package.json"), manifest);
  writeFileSync(entry, readFileSync(fileURLToPath(import.meta.resolve("@sublang/spex/testing/exit-guard"))));
  mkdirSync(join(tree, "packages", pkg, "dist"));
  return join(tree, "packages", pkg);
}

test("release-33: a suite reports every result and fails by name a file that outlives its tests (release-51)", () => {
  for (const pkg of ["cli", "core"]) {
    const dir = runnerFixture(mkdtempSync(join(tmpdir(), "spex-runner-exit-")), pkg);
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
    assert.equal(clean.status, 0, `${pkg}: ${clean.output.slice(-2000)}`);
    assert.equal(clean.reported("clean"), 300, `${pkg}: every result of a clean file is reported`);
    assert.equal(clean.reported("closes"), 1, pkg);
    assert.doesNotMatch(clean.output, /test-exit-guard/, `${pkg}: a file that closes what it opened is left alone`);
    // A failing test after many passing ones, and a file that leaves its server listening.
    writeFileSync(join(dir, "dist", "failing.test.js"), many("failing", `test("failing-300", () => require("node:assert").strictEqual(1 + 1, 3, "the-assertion-shown"));`));
    writeFileSync(join(dir, "dist", "leaks.test.js"), `const { test } = require("node:test");\ntest("leaks-0", (_, done) => require("node:http").createServer().listen(0, "127.0.0.1", done));\n`);
    const failed = run();
    assert.equal(failed.status, 1, `${pkg}: ${failed.output.slice(-2000)}`);
    for (const [name, count] of [["clean", 300], ["failing", 301], ["closes", 1], ["leaks", 1]]) assert.equal(failed.reported(name), count, `${pkg}: ${name}`);
    assert.match(failed.output, /the-assertion-shown/, `${pkg}: the failing test's assertion`);
    assert.match(failed.output, /test-exit-guard: .*leaks\.test\.js was still running 2000 ms after its tests finished, holding: .*TCPServerWrap/, `${pkg}: the file and what it holds`);
    assert.match(failed.output, /^(?:not ok \d+ - |\s*✖ ).*leaks\.test\.js/m, `${pkg}: the file fails by name`);
    assert.doesNotMatch(failed.output, /test-exit-guard: .*(?:clean|closes|failing)\.test\.js/, `${pkg}: no other file is ended`);
  }
  // Neither runner forces a file's exit, which loses the results it has not reported.
  for (const pkg of ["cli", "core"]) assert.doesNotMatch(readFileSync(join(root, `packages/${pkg}/scripts/run-tests.cjs`), "utf8"), /"--test-force-exit"/, pkg);
});

test("release-33: the core's parts deal its test files largest first, every file in exactly one part (release-34)", () => {
  // The real runner over a fixture suite: files whose sizes order them f1 (largest) to f8.
  const dir = runnerFixture(mkdtempSync(join(tmpdir(), "spex-core-parts-")), "core");
  mkdirSync(join(dir, "dist", "nested"));
  const names = ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8"];
  names.forEach((name, at) => {
    const file = at === 4 ? join(dir, "dist", "nested", `${name}.test.js`) : join(dir, "dist", `${name}.test.js`);
    writeFileSync(file, `require("node:test").test("file-${name}", () => {});\n//${"x".repeat((names.length - at) * 100)}\n`);
  });
  writeFileSync(join(dir, "dist", "helper.js"), `//${"x".repeat(5000)}\n`);
  // Without this suite's own test context, so the nested run reports as a top-level one.
  const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
  const run = (shard) => {
    const result = spawnSync(process.execPath, [join(dir, "scripts", "run-tests.cjs")], {
      cwd: dir, encoding: "utf8", env: { ...env, SPEX_TEST_SHARD: shard ?? "" },
    });
    const ran = [...result.stdout.matchAll(/^(?:ok \d+ - |\s*✔ )file-(f\d)\b/gm)].map((match) => match[1]).sort();
    return { status: result.status, stderr: result.stderr, stdout: result.stdout, ran };
  };
  const whole = run();
  assert.equal(whole.status, 0, whole.stderr);
  assert.deepEqual(whole.ran, names, "with no part named, every file runs");
  const parts = ["1/3", "2/3", "3/3"].map(run);
  for (const part of parts) assert.equal(part.status, 0, part.stderr);
  assert.deepEqual(parts.map((part) => part.ran), [["f1", "f4", "f7"], ["f2", "f5", "f8"], ["f3", "f6"]], "dealt in turn, largest first");
  assert.deepEqual(parts.flatMap((part) => part.ran).sort(), names, "every file in exactly one part");
  assert.match(parts[0].stdout, /run-tests: part 1 of 3, 3 of 8 files/);
  const empty = run("9/9");
  assert.equal(empty.status, 0, empty.stderr);
  assert.deepEqual(empty.ran, []);
  for (const shard of ["4/3", "0/3", "3", "a/b"]) assert.equal(run(shard).status, 2, shard);
  // The core's own suite runs through this runner.
  assert.match(JSON.parse(readFileSync(join(root, "packages/core/package.json"), "utf8")).scripts.test, /node scripts\/run-tests\.cjs$/);
});

test("release-33: the proof system for the guards is the rolling build, by name and not pinned (DR-252)", () => {
  const script = readFileSync(join(root, "scripts/proof-system.sh"), "utf8");
  assert.match(script, /https:\/\/github\.com\/tlaplus\/tlapm\/releases\/download\/1\.6\.0-pre\/\$asset/);
  assert.match(script, /Linux-x86_64\) asset=tlapm-1\.6\.0-pre-x86_64-linux-gnu\.tar\.gz/);
  assert.match(script, /Darwin-arm64\) asset=tlapm-1\.6\.0-pre-arm64-darwin\.tar\.gz/);
  assert.doesNotMatch(script, /sha256|shasum/i, "no digest is checked");
  assert.match(script, /-z "\$tar"/, "a kept file is fetched again only where the release holds a newer one");
});
