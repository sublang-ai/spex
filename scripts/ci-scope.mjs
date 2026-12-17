// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// CI runs this before installing dependencies. Only a complete, nonempty
// comparison of known paths can reduce the checks.
import { spawnSync } from "node:child_process";
import { lstatSync } from "node:fs";
import { fileURLToPath } from "node:url";

const skillsSpec = "specs/packages/agent-skills.md";
const exact = new Set(["README.md", "CHANGELOG.md", "specs/map.md", skillsSpec, "scripts/skill-atlas.test.mjs"]);

export function documentationPath(path) {
  if (exact.has(path)) return true;
  if (!path.split("/").every(part => /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(part))) return false;
  if (path.endsWith(".svg")) return /^docs\/assets\/[^/]+\.svg$/.test(path);
  if (!path.endsWith(".md")) return false;
  return path.startsWith("docs/") || path.startsWith("skills/") || /^specs\/decisions\/[^/]+$/.test(path);
}

function git(...args) {
  const { error, status, stdout, stderr } = spawnSync("git", args, { encoding: "utf8" });
  // Git can warn about inaccessible directories yet still exit successfully.
  if (error || status !== 0 || stderr) throw new Error("Incomplete Git comparison");
  return stdout;
}

function fields(...args) {
  const values = git(...args).split("\0");
  if (values.pop() !== "") throw new Error("Incomplete Git output");
  return values;
}

function changed(...range) {
  // Each raw record has one header and one path. A rename gives a deletion
  // and an addition, so both names and both file modes must qualify.
  const diff = fields("-c", "core.fileMode=true", "diff", "--raw", "-z", "--no-renames", "--ignore-submodules=none", ...range, "--");
  const paths = [];
  for (let i = 0; i < diff.length; i += 2) {
    if (!/^:(?:100644|000000) (?:100644|000000) [a-f0-9]+ [a-f0-9]+ [ADM]$/.test(diff[i])) {
      throw new Error("Unexpected change or file mode");
    }
    paths.push(diff[i + 1]);
  }
  return paths;
}

function unguardedSkillsSpec() {
  // Approvals include the guard item itself, its rule and their direct
  // citations. Guard changes already require standard checks, so read HEAD.
  return fields("ls-tree", "-z", "--name-only", "HEAD", "--", "guards/").every(dir => {
    if (dir === "guards/bindings") return true;
    const { format, inputs, ...other } = JSON.parse(git("show", `HEAD:${dir}/approval.json`));
    if (format !== 1 || Object.keys(other).length || !Object.hasOwn(inputs, `item ${dir.slice("guards/".length)}`)) return false;
    return Object.entries(inputs).every(([label, digest]) => {
      if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)) return false;
      if (label.startsWith("file ")) return true; // Legacy digests (guards-19).
      return /^item [a-z0-9-]+-\d+$/.test(label) && !label.startsWith("item agent-skills-");
    });
  });
}

function docsOnly(mode, ...args) {
  if (git("rev-parse", "--show-prefix") !== "\n") return false;
  let paths;
  if (mode === "pr" && args.length === 2) {
    const [head, base, topic, ...extra] = git("rev-list", "--parents", "-1", "HEAD").trim().split(" ");
    if (head !== args[1] || base !== args[0] || !topic || extra.length) return false;
    paths = changed(base, head);
  } else if (mode === "local" && !args.length) {
    if (git("rev-parse", "--is-shallow-repository").trim() !== "false") return false;
    const base = git("merge-base", "--all", "refs/remotes/origin/main", "HEAD").trim();
    if (!base || base.includes("\n")) return false;
    // Comparing only the endpoints could hide a committed change undone in
    // the index, or a staged change undone in the working tree.
    paths = [...changed(base, "HEAD"), ...changed("--cached", "HEAD"), ...changed()];
    for (const path of fields("ls-files", "--others", "--exclude-standard", "-z")) {
      const stat = lstatSync(path);
      if (!stat.isFile() || (stat.mode & 0o111)) return false;
      paths.push(path);
    }
  } else return false;
  return paths.length > 0 && paths.every(documentationPath) && (!paths.includes(skillsSpec) || unguardedSkillsSpec());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let scope = "standard";
  try {
    if (docsOnly(...process.argv.slice(2))) scope = "docs";
  } catch {
    // Missing history, unreadable records or unexpected changes fail closed.
  }
  console.log(scope);
}
