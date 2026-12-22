// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
// The audit of the release workflow (release-45, release-54, release-59):
// its form, and its own shell steps run against scratch repositories with
// stand-ins for `npm`, `gh` and the npm registry.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";

const root = resolve(import.meta.dirname, "..");
const load = name => parse(readFileSync(join(root, ".github/workflows", `${name}.yml`), "utf8"));
const workflow = load("release");
const actionName = step => step.uses?.split("@")[0];
const runs = job => job.steps.flatMap(step => step.run ?? []);

test("release-45: only a manual start with the commit, the version and the migration outcome starts a release (release-8, release-9)", () => {
  assert.deepEqual(Object.keys(workflow.on), ["workflow_dispatch"]);
  const { inputs } = workflow.on.workflow_dispatch;
  assert.deepEqual(Object.keys(inputs), ["commit", "version", "migration"]);
  for (const input of Object.values(inputs)) {
    assert.equal(input.type, "string");
    assert.equal(input.required, true);
    assert.equal(input.default, undefined);
  }
  assert.equal(workflow.concurrency["cancel-in-progress"], false);
});

test("release-45: the tag waits for the full checks, npm for the tag and the GitHub release for npm (release-8, release-18)", () => {
  const { jobs } = workflow;
  assert.deepEqual(Object.fromEntries(Object.entries(jobs).map(([name, { needs = [] }]) => [name, [needs].flat()])), {
    prepare: [], validate: ["prepare"], tag: ["prepare", "validate"], npm: ["prepare", "tag"], github: ["prepare", "npm"],
  });
  for (const job of Object.values(jobs)) {
    assert.equal(job.if, undefined, "a condition could pass over a failed job");
    assert.equal(job["continue-on-error"], undefined);
    for (const step of job.steps ?? []) {
      assert.equal(step.if, undefined);
      assert.equal(step["continue-on-error"], undefined);
    }
  }
  // The same definition as a manual start of CI, on the run's own commit and the given version.
  assert.equal(jobs.validate.uses, load("ci").jobs.full.uses);
  assert.deepEqual(jobs.validate.with, { version: "${{ inputs.version }}" });
  for (const job of [...Object.values(jobs), ...Object.values(load("full-checks").jobs)]) {
    for (const step of job.steps ?? []) {
      if (actionName(step) === "actions/checkout") assert.equal(step.with?.ref, undefined, "the run's own commit");
      assert.doesNotMatch(step.run ?? "", /\bgh run\b|actions\/runs/, "no earlier run stands in");
    }
  }
});

test("release-45: only the publishing steps can write, npm through OIDC, and nothing is built or tested after the checks (release-9, release-12, release-18)", () => {
  const { jobs } = workflow;
  assert.deepEqual(workflow.permissions, {});
  assert.deepEqual(Object.fromEntries(Object.entries(jobs).map(([name, job]) => [name, job.permissions])), {
    // Only a token that can write sees draft releases (release-16).
    prepare: { contents: "write" },
    validate: { contents: "read" },
    tag: { contents: "write" },
    npm: { "id-token": "write" },
    github: { contents: "write" },
  });
  const text = readFileSync(join(root, ".github/workflows/release.yml"), "utf8");
  assert.doesNotMatch(text, /secrets\.|NODE_AUTH_TOKEN|NPM_TOKEN/);
  assert.equal(jobs.npm.steps.find(step => actionName(step) === "actions/setup-node").with["registry-url"], "https://registry.npmjs.org");
  for (const name of ["tag", "npm", "github"]) {
    for (const run of runs(jobs[name])) assert.doesNotMatch(run, /\bnpm (ci|run|test|pack)\b|\bnode\b|\btsc\b/);
  }
  // Trusted publishing needs npm 11.5.1, which Node 22 does not bring.
  const npm = /^npm install -g npm@(\d+)\.(\d+)\.(\d+)$/.exec(runs(jobs.npm)[0]).slice(1).map(Number);
  assert.ok(npm[0] > 11 || (npm[0] === 11 && (npm[1] > 5 || (npm[1] === 5 && npm[2] >= 1))), `${npm}`);
  assert.equal(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts.prepublishOnly, "npm run build && npm test");
});

// A stand-in command that logs its arguments. `gh` answers what the scripts
// read of GitHub, one release to a page, and like the real one needs a token,
// and a repository named to it outside a checkout. A publication fails where
// the file `fail-<name>` stands, a read of GitHub where `fail-api` does.
const STAND_IN = `#!/usr/bin/env node
const { appendFileSync, existsSync, readFileSync } = require("node:fs");
const { basename, join } = require("node:path");
const name = basename(process.argv[1]), args = process.argv.slice(2), dir = process.env.STAND_IN;
const records = JSON.parse(readFileSync(join(dir, "records.json"), "utf8"));
const file = args.find(arg => arg.endsWith(".tgz"));
appendFileSync(join(dir, "calls"), JSON.stringify({ name, args, file: file && readFileSync(file, "utf8") }) + "\\n");
if (name === "gh" && !process.env.GH_TOKEN) process.exit(4);
if (args[0] === "release" && !existsSync(".git") && process.env.GH_REPO !== "sublang-ai/spex") process.exit(1);
if (args[0] === "api" && existsSync(join(dir, "fail-api"))) process.exit(1);
if (["publish", "release"].includes(args[0])) process.exit(existsSync(join(dir, "fail-" + name)) ? 1 : 0);
if (args[0] === "install") process.exit(0);
if (args[1].startsWith("repos/sublang-ai/spex/releases?")) {
  const pages = records.releases.map(release => [release]);
  console.log(JSON.stringify(args.includes("--slurp") && args.includes("--paginate") ? pages : pages[0] ?? []));
} else if (args[1].startsWith("repos/sublang-ai/spex/commits/")) {
  const sha = args[1].split("/").at(-1);
  console.log(JSON.stringify({ sha, commit: { message: "Fix the reader", verification: { verified: records.verified, reason: "unsigned" } } }));
} else process.exit(1);
`;
const REGISTRY = `import { readFileSync } from "node:fs";
globalThis.fetch = async url => {
  const { published } = JSON.parse(readFileSync(process.env.STAND_IN + "/records.json", "utf8"));
  return { status: published.some(version => url === "https://registry.npmjs.org/@sublang%2fspex/" + version) ? 200 : 404 };
};
`;

// A repository with a release 1.4.0 behind the commit to release, and a
// runner that takes the workflow's jobs in order as GitHub would.
function fixture(t, { changelog = "# Changelog\n" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "spex-release-workflow-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
  for (const key of Object.keys(env)) if (key.startsWith("GIT_") && !key.startsWith("GIT_CONFIG_")) delete env[key];
  const git = (...args) => execFileSync("git", args, { cwd: join(dir, "source"), env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const origin = join(dir, "origin.git");
  for (const path of ["source/scripts", "bin", "artifacts/packed-cli"]) mkdirSync(join(dir, path), { recursive: true });
  for (const script of ["release-version", "release-notes", "artifact-policy"]) {
    cpSync(join(root, `scripts/${script}.mjs`), join(dir, `source/scripts/${script}.mjs`));
  }
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Release test");
  git("config", "user.email", "release@example.invalid");
  const commit = subject => {
    appendFileSync(join(dir, "source/reader.ts"), `${subject}\n`);
    git("add", "-A");
    git("commit", "-qm", subject);
    return git("rev-parse", "HEAD");
  };
  writeFileSync(join(dir, "source/CHANGELOG.md"), changelog);
  commit("feat: Add the reader");
  git("tag", "cli-v1.4.0");
  const head = commit("fix: Fix the reader");
  git("init", "-q", "--bare", origin);
  git("-C", origin, "config", "uploadpack.allowAnySHA1InWant", "true");
  git("remote", "add", "origin", origin);
  git("push", "-q", "origin", "main", "--tags");

  for (const name of ["npm", "gh"]) {
    writeFileSync(join(dir, "bin", name), STAND_IN);
    chmodSync(join(dir, "bin", name), 0o755);
  }
  writeFileSync(join(dir, "registry.mjs"), REGISTRY);
  const records = changes => writeFileSync(join(dir, "records.json"), JSON.stringify({
    releases: [{ tag_name: "cli-v1.4.0", draft: false, published_at: "2026-11-01T00:00:00Z" }], published: ["1.4.0"], verified: true, ...changes,
  }));
  records({});

  const context = { github: { token: "token", repository: "sublang-ai/spex" }, needs: {} };
  const fill = (value, steps) => String(value).replace(/\$\{\{ ([\w.-]+) \}\}/g, (_, path) => {
    const found = path.split(".").reduce((at, key) => at?.[key], { ...context, steps });
    assert.equal(typeof found, "string", `no value for ${path}`);
    return found;
  });
  const act = { // the actions the jobs use, over the scratch folders
    "actions/setup-node": () => {},
    // The run's commit alone, or with `fetch-depth: 0` every branch and tag.
    "actions/checkout": (cwd, options, sha) => {
      const git = (...args) => execFileSync("git", args, { cwd, env, stdio: "ignore" });
      git("init", "-q");
      git("remote", "add", "origin", pathToFileURL(origin).href);
      if (options?.["fetch-depth"] === 0) git("fetch", "-q", "origin", "+refs/heads/*:refs/remotes/origin/*", "+refs/tags/*:refs/tags/*");
      else git("fetch", "-q", "--no-tags", "--depth=1", "origin", `+${sha}:refs/remotes/origin/main`);
      git("checkout", "-q", "--detach", sha);
    },
    "actions/upload-artifact": (cwd, { name, path }) => cpSync(join(cwd, path), join(dir, "artifacts", name, path)),
    "actions/download-artifact": (cwd, { name, path }) => cpSync(join(dir, "artifacts", name), join(cwd, path), { recursive: true }),
  };
  let attempt = 0;
  const runJob = (name, sha) => {
    const cwd = join(dir, `job-${++attempt}`);
    mkdirSync(cwd);
    const outputs = {};
    for (const step of workflow.jobs[name].steps) {
      const action = actionName(step);
      if (action) {
        act[action](cwd, step.with, sha);
        continue;
      }
      const output = join(dir, "output");
      writeFileSync(output, "");
      const vars = Object.fromEntries(Object.entries({ ...workflow.env, ...step.env }).map(([key, value]) => [key, fill(value, outputs)]));
      const run = spawnSync("bash", ["-e", "-c", step.run], {
        cwd, encoding: "utf8",
        env: {
          ...env, ...vars, GITHUB_SHA: sha, GITHUB_REPOSITORY: "sublang-ai/spex", GITHUB_OUTPUT: output, STAND_IN: dir,
          NODE_OPTIONS: `--import=${pathToFileURL(join(dir, "registry.mjs"))}`,
          PATH: [join(dir, "bin"), dirname(process.execPath), process.env.PATH].join(delimiter),
        },
      });
      if (run.status !== 0) return { failed: step.name, said: run.stdout + run.stderr };
      if (step.id) outputs[step.id] = { outputs: Object.fromEntries(readFileSync(output, "utf8").trim().split("\n").map(line => line.split(/=(.*)/s))) };
    }
    context.needs[name] = { outputs: Object.fromEntries(Object.entries(workflow.jobs[name].outputs ?? {}).map(([key, value]) => [key, fill(value, outputs)])) };
    return {};
  };

  // One attempt: the jobs that have not succeeded, each once those it needs
  // have. The full checks are a stand-in that hands on one archive.
  const succeeded = new Set();
  const start = (inputs, { sha = head, checks = "success" } = {}) => {
    context.inputs = { commit: sha, version: "2.0.0", migration: "Passed with Claude Opus 5.6.", ...inputs };
    const ran = [];
    let result = {};
    for (const [name, { needs = [] }] of Object.entries(workflow.jobs)) {
      if (succeeded.has(name) || ![needs].flat().every(need => succeeded.has(need))) continue;
      ran.push(name);
      if (name === "validate") {
        if (checks !== "success") continue;
        writeFileSync(join(dir, `artifacts/packed-cli/sublang-spex-${context.inputs.version}.tgz`), "the checked archive");
        writeFileSync(join(dir, "artifacts/packed-cli/compiled-tests.tgz"), "tests");
      } else {
        const job = runJob(name, sha);
        if (job.failed) {
          result = job;
          continue;
        }
      }
      succeeded.add(name);
    }
    return { ran, ...result };
  };
  const calls = () => {
    const file = join(dir, "calls");
    return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map(line => JSON.parse(line)) : [];
  };
  return {
    dir, git, commit, head, records, start,
    // What was published, reads of GitHub and the npm upgrade aside.
    published: () => calls().filter(({ args }) => args[0] !== "api" && args[0] !== "install"),
    read: () => calls().filter(({ args }) => args[0] === "api").map(({ args }) => args[1]),
    tags: () => git("ls-remote", "--tags", "--refs", "origin").split("\n").map(line => line.split("refs/tags/")[1]),
  };
}

for (const [version, distTag, prerelease] of [["2.0.0", "latest", "false"], ["2.0.0-beta.3", "next", "true"]]) {
  test(`release-54: ${version} is tagged, then published under ${distTag} and on GitHub from the checked archive (release-7, release-10, release-11, release-19, release-52)`, t => {
    const { dir, git, head, start, published, read, tags } = fixture(t);
    const tag = `cli-v${version}`;
    // A major with no beta before it, and an outcome the shell could misread.
    const migration = `Waived: "$(touch ${dir}/pwned)" the provider's quota ran out.`;
    assert.deepEqual(start({ version, migration }), { ran: ["prepare", "validate", "tag", "npm", "github"] });

    assert.deepEqual(tags(), ["cli-v1.4.0", tag]);
    git("fetch", "-q", "origin", "tag", tag);
    assert.equal(git("rev-parse", `${tag}^{commit}`), head);
    assert.equal(git("cat-file", "-t", tag), "tag");
    assert.equal(git("tag", "--list", "--format=%(contents)", tag), `Spex CLI v${version}\n\nLive migration smoke: ${migration}`);
    assert.ok(!existsSync(join(dir, "pwned")));

    const archive = `packed/sublang-spex-${version}.tgz`;
    assert.deepEqual(published(), [
      { name: "npm", args: ["publish", `./${archive}`, "--tag", distTag, "--provenance", "--access", "public", "--ignore-scripts"], file: "the checked archive" },
      {
        name: "gh", file: "the checked archive",
        args: ["release", "create", tag, archive, "--verify-tag", "--title", `Spex CLI v${version}`, "--notes-file", "notes/release-notes.md", `--prerelease=${prerelease}`],
      },
    ]);
    const notes = readFileSync(join(dir, "artifacts/release-notes/release-notes.md"), "utf8");
    assert.match(notes, /fix: Fix the reader/);
    assert.ok(notes.includes(`compare/cli-v1.4.0...${tag}`));
    assert.ok(read().every(path => path.startsWith("repos/sublang-ai/spex/")), "no other repository is consulted");
  });
}

test("release-59: a request, source or notes that do not hold stop the release before the full checks (release-55, release-16)", t => {
  const refuse = (step, said, inputs, prepare = () => ({}), options) => {
    const release = fixture(t, options);
    const { sha = release.head, tags = ["cli-v1.4.0"] } = prepare(release) ?? {};
    const result = release.start(inputs, { sha });
    assert.deepEqual(result.ran, ["prepare"], step);
    assert.equal(result.failed, step);
    assert.match(result.said, said);
    assert.deepEqual(release.published(), []);
    assert.deepEqual(release.tags(), tags);
  };
  const request = "Check the request";
  refuse(request, /not on the commit to release/, { commit: "0".repeat(40) });
  refuse(request, /not on the commit to release/, { commit: "main" });
  refuse(request, /is not on main/, {}, ({ git, commit }) => {
    git("switch", "-qc", "elsewhere");
    const sha = commit("fix: Not merged");
    git("push", "-q", "origin", "elsewhere");
    return { sha };
  });
  refuse(request, /Give the outcome of the live migration smoke/, { migration: " " });
  refuse("Read the version", /Invalid release version/, { version: "2.0" });
  refuse("Read the version", /Invalid release version/, { version: "cli-v2.0.0" });

  const notes = "Prepare the notes and refuse a version already used";
  refuse(notes, /Tag already exists: cli-v2\.0\.0/, {}, ({ git }) => {
    git("push", "-q", "origin", "HEAD:refs/tags/cli-v2.0.0");
    return { tags: ["cli-v1.4.0", "cli-v2.0.0"] };
  });
  refuse(notes, /Release already exists: cli-v2\.0\.0/, {}, ({ records }) => records({
    releases: [{ tag_name: "cli-v1.4.0", draft: false, published_at: "2026-11-01T00:00:00Z" }, { tag_name: "cli-v2.0.0", draft: true, published_at: null }],
  }));
  refuse(notes, /Command failed: gh api/, {}, ({ dir }) => writeFileSync(join(dir, "fail-api"), ""));
  refuse(notes, /npm version already exists: 2\.0\.0/, {}, ({ records }) => records({ published: ["2.0.0"] }));

  const policy = "Check the source commit and the prepared notes";
  refuse(policy, /GitHub did not verify its signature/, {}, ({ records }) => records({ verified: false }));
  refuse(policy, /Prepared release notes/, {}, undefined, { changelog: "## [2.0.0]\n- Fix the reader.\n\nGenerated with [Claude Code](https://claude.com/claude-code)\n" });
});

test("release-45: an earlier commit on main is released from a branch that points at it (release-15)", t => {
  const { git, commit, head, start, tags } = fixture(t);
  commit("feat: Go further");
  git("push", "-q", "origin", "main");
  assert.deepEqual(start({}).ran.at(-1), "github");
  assert.deepEqual(tags(), ["cli-v1.4.0", "cli-v2.0.0"]);
  git("fetch", "-q", "origin", "tag", "cli-v2.0.0");
  assert.equal(git("rev-parse", "cli-v2.0.0^{commit}"), head);
});

test("release-45: full checks that do not succeed leave no tag and publish nothing (release-18)", t => {
  const { start, published, tags } = fixture(t);
  assert.deepEqual(start({}, { checks: "failure" }), { ran: ["prepare", "validate"] });
  assert.deepEqual(tags(), ["cli-v1.4.0"]);
  assert.deepEqual(published(), []);
});

test("release-45: a step after the checks runs again with the same archive, repeating none that succeeded (release-8)", t => {
  const { dir, git, start, published, tags } = fixture(t);
  writeFileSync(join(dir, "fail-npm"), "");
  assert.equal(start({}).failed, "Publish to npm");
  const tagged = git("ls-remote", "origin", "refs/tags/cli-v2.0.0");
  assert.deepEqual(tags(), ["cli-v1.4.0", "cli-v2.0.0"]);
  rmSync(join(dir, "fail-npm"));
  writeFileSync(join(dir, "fail-gh"), "");
  const second = start({});
  assert.deepEqual([second.ran, second.failed], [["npm", "github"], "Create the GitHub release"]);
  rmSync(join(dir, "fail-gh"));
  assert.deepEqual(start({}), { ran: ["github"] });
  assert.equal(git("ls-remote", "origin", "refs/tags/cli-v2.0.0"), tagged);
  assert.deepEqual(published().map(({ name, file }) => [name, file]), [
    ["npm", "the checked archive"], ["npm", "the checked archive"], ["gh", "the checked archive"], ["gh", "the checked archive"],
  ]);
});

test("release-45: a tag that appears while the checks run is kept and stops the publication (release-16)", t => {
  const { git, start, published, tags } = fixture(t);
  start({}, { checks: "failure" });
  git("push", "-q", "origin", "cli-v1.4.0^{commit}:refs/tags/cli-v2.0.0");
  const claimed = git("ls-remote", "origin", "refs/tags/cli-v2.0.0");
  const result = start({});
  assert.deepEqual(result.ran, ["validate", "tag"]);
  assert.equal(result.failed, "Create the release tag");
  assert.equal(git("ls-remote", "origin", "refs/tags/cli-v2.0.0"), claimed);
  assert.deepEqual(tags(), ["cli-v1.4.0", "cli-v2.0.0"]);
  assert.deepEqual(published(), []);
});
