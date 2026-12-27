// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const { DIST, W } = process.env;
const f = await import(`${DIST}/guards/guards-fixture.test.js`);
const p = await import(`${DIST}/guards/guards-probes-fixture.test.js`);
const which = process.argv[2];
const CLI = `${DIST}/cli.js`;
const MARK = "Kept by spex verify.\n";
const say = (...x) => console.log(...x);

/** Every entry below a folder with a digest of what it holds. */
function listing(dir) {
  const out = {};
  const walk = (at, rel) => {
    for (const name of readdirSync(at).sort()) {
      const path = join(at, name), r = rel + name, s = lstatSync(path);
      if (s.isDirectory()) { out[`${r}/`] = "folder"; walk(path, `${r}/`); }
      else if (s.isSymbolicLink()) out[r] = `link ${readlinkSync(path)}`;
      else out[r] = s.size > 1e6 ? `file ${s.size}` : `file ${createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12)}`;
    }
  };
  if (existsSync(dir)) walk(dir, "");
  return out;
}
/** What became of a person's folder: whether it stands, and what differs. */
function compare(before, dir, ino) {
  const stands = existsSync(dir) && lstatSync(dir).ino === ino;
  const after = stands ? listing(dir) : {};
  say("the person's folder still stands (same inode):", stands);
  const top = Object.keys(after).filter((k) => !(k in before) && !/\/./.test(k));
  const gone = Object.keys(before).filter((k) => !(k in after));
  const changed = Object.keys(before).filter((k) => k in after && after[k] !== before[k]);
  say("  removed from it:", JSON.stringify(gone));
  say("  changed in it:", JSON.stringify(changed));
  say("  added to it:", JSON.stringify(top));
  const intact = stands && !gone.length && !changed.length && !Object.keys(after).some((k) => !(k in before));
  say("  left as it was:", intact);
  return intact;
}
function setup(files, change = {}, guard = f.GUARD) {
  const dir = realpathSync(mkdtempSync(join(W, "runs", `${which}-`)));
  const root = join(dir, "project"), keep = join(dir, "keep");
  mkdirSync(keep);
  for (const [path, text] of Object.entries({ ...f.FILES, ...files })) if (change[path] !== null) f.write(root, path, text);
  for (const [path, text] of Object.entries(change)) if (text !== null) f.write(root, path, typeof text === "function" ? text({ dir, root, keep, folder: join(keep, guard) }) : text);
  return { dir, root, keep, folder: join(keep, guard), mine: join(dir, "mine"), aside: join(dir, "aside"), guard };
}
function person(at, extra) {
  for (const [path, text] of Object.entries({ "notes.txt": "mine\n", ...extra })) f.write(at.mine, path, text);
  return { before: listing(at.mine), ino: lstatSync(at.mine).ino };
}
const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
function approve(at) {
  const r = spawnSync(process.execPath, [CLI, "approve", at.guard], { cwd: at.root, env, encoding: "utf8" });
  if (r.status !== 0) throw Error(r.stdout + r.stderr);
}
function verify(at, cli = CLI) {
  const out = join(at.dir, "stdout.txt"), err = join(at.dir, "stderr.txt");
  const child = spawn(process.execPath, [cli, "verify", "--full", "--output", at.keep, at.guard], { cwd: at.root, env, stdio: ["ignore", openSync(out, "w"), openSync(err, "w")] });
  const done = new Promise((ok) => child.once("exit", (code, signal) => ok({ code, signal })));
  return { child, out, err, done };
}
async function ended(run, cli) {
  const { code, signal } = await run.done;
  say("spex verify exit:", code ?? signal);
  const text = readFileSync(run.out, "utf8");
  for (const line of text.split("\n")) if (/^\s*(Result:|Passes|Does not pass|Cannot be checked|\d+ of \d+ guards|Proofs:|.*could not)/.test(line)) say("  stdout:", line.trim());
  for (const line of readFileSync(run.err, "utf8").split("\n")) if (line && !/^\S+ \(\d+ of \d+\): /.test(line)) say("  stderr:", line.replaceAll(W, "$W"));
}
/** The guard's own command: put the person's folder where Spex's stood, once. */
const swapCommand = (base) => ({ dir, folder }) => {
  const js = `const fs = require("node:fs"); const folder = ${JSON.stringify(folder)};
if (fs.existsSync(folder + "/spex-verify.txt")) { fs.renameSync(folder, ${JSON.stringify(join(dir, "aside"))}); fs.renameSync(${JSON.stringify(join(dir, "mine"))}, folder); }`;
  return `${base}commands:\n  - [node, -e, ${JSON.stringify(js)}]\n`;
};
const show = (at, path) => say(`  ${path} now begins:`, JSON.stringify(existsSync(join(at.folder, path)) ? readFileSync(join(at.folder, path), "utf8").slice(0, 90) : null));

const histories = {
  async h1() {
    const at = setup({}, { [f.DECLARATION]: swapCommand(f.BINDING_YAML) });
    const was = person(at, { "sequences.txt": "my own sequences\n" });
    approve(at); await ended(verify(at)); compare(was.before, at.folder, was.ino); show(at, "sequences.txt");
  },
  async h2() {
    const at = setup({}, { [f.DECLARATION]: swapCommand(f.BINDING_YAML) });
    const was = person(at, { "statements/letter.txt": "my own letter\n" });
    approve(at); await ended(verify(at)); compare(was.before, at.folder, was.ino);
    say("  statements/ now holds:", JSON.stringify(readdirSync(join(at.folder, "statements"))));
  },

  async "h3-lines"() {
    const at = setup(p.PFILES, { [p.PDECLARATION]: swapCommand(p.PBINDING_YAML) }, p.PGUARD);
    const was = person(at, { "lines/poem.txt": "my own lines\n" });
    approve(at); await ended(verify(at)); compare(was.before, at.folder, was.ino);
    say("  lines/ now holds:", JSON.stringify(readdirSync(join(at.folder, "lines"))));
  },
  // An outside program waits for statements/, then substitutes the folder.
  async "h3-proofs"() {
    const at = setup({}); const was = person(at, { "proofs-a/letter.txt": "my own letter\n" });
    approve(at); const run = verify(at);
    while (!existsSync(join(at.folder, "statements"))) { if (run.child.exitCode !== null) throw Error("ended"); await sleep(1); }
    await sleep(50); // Let Spex finish writing the statements before the swap.
    renameSync(at.folder, at.aside); renameSync(at.mine, at.folder);
    say("outside program: substituted once statements/ stood; left aside:", JSON.stringify(readdirSync(at.aside)));
    await ended(run); compare(was.before, at.folder, was.ino);
    say("  proofs-a/ now holds:", JSON.stringify(readdirSync(join(at.folder, "proofs-a"))));
  },
  async "h3-declaration"() {
    for (let n = 1; n <= 40; n += 1) {
      const at = setup({}, { [f.A]: null, [f.B]: null, [f.PROOF_A_FILE]: null, [f.PROOF_B_FILE]: null });
      const was = person(at, { "Declaration.tla": "my own declaration\n" });
      const racer = spawn(`${W}/bin/racer`, ["second", at.folder, at.mine, at.aside], { stdio: ["ignore", "inherit", "inherit"] });
      const gone = new Promise((ok) => racer.once("exit", ok));
      say(`attempt ${n}`); await ended(verify(at)); await gone;
      const intact = compare(was.before, at.folder, was.ino); show(at, "Declaration.tla");
      if (!intact) return;
    }
  },
  // The guard's own command makes the mark file long; the report check then takes time to read it.
  async c3() {
    const at = setup({}, { [f.DECLARATION]: ({ folder }) => {
      const js = `const fs = require("node:fs"); const mark = ${JSON.stringify(join(folder, "spex-verify.txt"))};
if (fs.statSync(mark).size < 1e6) for (let n = 0; n < 400; n += 1) fs.appendFileSync(mark, "x\\n".repeat(1 << 19));`;
      return `${f.BINDING_YAML}commands:\n  - [node, -e, ${JSON.stringify(js)}]\n`;
    } });
    const was = person(at, { "report.json": "my own report\n" });
    approve(at); const run = verify(at);
    while (!/^  (Passes|Does not pass)/m.test(readFileSync(run.out, "utf8"))) { if (run.child.exitCode !== null) throw Error("ended"); await sleep(1); }
    await sleep(20);
    const reported = existsSync(join(at.folder, "report.json"));
    renameSync(at.folder, at.aside); renameSync(at.mine, at.folder);
    say("outside program: substituted 20 ms after the guard's block was printed; report.json already written:", reported);
    await ended(run); compare(was.before, at.folder, was.ino); show(at, "report.json");
    rmSync(at.aside, { recursive: true, force: true });
  },
};
say(`== ${which} — ${new Date().toISOString()}, node ${process.version}`);
await histories[which]();
process.exit(0);
