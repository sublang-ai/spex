// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-1, guards-3, guards-10, guards-18), DR-252:
 * binding.yaml and guard.yaml, and loading one whole guard with every
 * error naming the file or item and the cause.
 */

import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { digest } from "./approval.js";
import { KEPT_FILE, KEPT_MARK } from "./checks.js";
import { caseSteps, changedSinceLoaded, isCode, listGuards, loadBinding, loadGuard, parseBinding, parseGuardFile, sinkFault } from "./files.js";
import { faultsFiles } from "./record.js";
import { GuardError, parseType, parseYaml, showData, type Declaration } from "./types.js";

const BINDING = `# SPDX-License-Identifier: Apache-2.0
format: 1
values:
  user:
    declared: [ann, bob]
    order: text
events:
  grant:
    params: { who: user }
  revoke:
    params: { who: user }
  use:
    params: { who: user }
    effect: { ok: bool }
files:
  - src
  - ./package.json
commands:
  - [node, -e, "process.exit(0)"]
`;

const GUARD = `format: 1
binding: ents
limits: { seconds: 30 }
cases:
  - case: a granted use fails
    steps:
      - { event: grant, params: { who: ann } }
      - { event: use, params: { who: ann }, effect: { ok: false } }
  - case: a granted user uses
    steps:
      - { event: grant, params: { who: ann } }
      - { event: use, params: { who: ann }, effect: { ok: true } }
`;

const TRANSLATION_A = `---- MODULE a ----
EXTENDS Declaration
Start == {}
Legal(s, e) == TRUE
Effect(s, e) == IF e.event = "use" THEN [ok |-> e.who \\in s] ELSE <<>>
After(s, e) == IF e.event = "grant" THEN s \\cup {e.who} ELSE IF e.event = "revoke" THEN s \\ {e.who} ELSE s
When(e) == e.event = "use"
While(s, e) == e.who \\in s
Shall(s, e, f) == f.ok
====
`;

const TRANSLATION_B = TRANSLATION_A.replace("MODULE a", "MODULE b").replace("Start == {}", "\\* The users who hold a grant.\nStart == {}");

const FAULT = `Uses fail for everyone.
--- a/src/ents.mjs
+++ b/src/ents.mjs
@@ -1,2 +1,2 @@
 export const use = (held, user) =>
-  held.has(user);
+  false;
`;

const SPEC = `# entitlements

## Intent

Who may use what.

## External Behavior

### entitlements-1

While a grant stands, a use shall succeed [[entitlements-2](#entitlements-2)].

### entitlements-2

A grant shall last until it is revoked.

## Verification

### entitlements-3

When \`spex verify\` checks uses, it shall find that each use by a user who holds a grant succeeds [[entitlements-1](#entitlements-1)], in these cases:

- permitted \u2014 a granted user uses: ann is granted and then uses, and the use succeeds;
- forbidden \u2014 a granted use fails: ann is granted and then uses, and the use fails.

### entitlements-4

Another test shall pass [[entitlements-2](#entitlements-2)].
`;

const PROJECT: Record<string, string> = {
  "package.json": `{ "type": "module" }\n`,
  "src/ents.mjs": "export const use = (held, user) =>\n  held.has(user);\n",
  "specs/packages/entitlements.md": SPEC,
  "guards/bindings/ents/binding.yaml": BINDING,
  "guards/bindings/ents/binding.mjs": "export function start() { return new Set(); }\nexport const events = {};\n",
  "guards/bindings/ents/lib/helper.mjs": "export const help = 1;\n",
  "guards/bindings/ents/node_modules/dep/index.js": "module.exports = 1;\n",
  "guards/entitlements-3/guard.yaml": GUARD,
  "guards/entitlements-3/translations/a.tla": TRANSLATION_A,
  "guards/entitlements-3/translations/b.tla": TRANSLATION_B,
  "guards/entitlements-3/faults/always-false.patch": FAULT,
};

function fixture(files: Record<string, string | null>): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "spex-guards-files-")));
  for (const [rel, content] of Object.entries(files)) {
    if (content === null) continue;
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

/** The project with some files replaced, added, or (null) left out. */
function withProject<T>(changes: Record<string, string | null>, work: (root: string) => T): T {
  const root = fixture({ ...PROJECT, ...changes });
  try {
    return work(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** The SHA-256 of a text's bytes as they are. */
const raw = (text: string): string => createHash("sha256").update(text).digest("hex");

function message(work: () => unknown): string {
  try {
    work();
  } catch (error) {
    assert.ok(error instanceof GuardError, `expected a GuardError, got ${String(error)}`);
    return error.message;
  }
  return assert.fail("expected a GuardError, but nothing was thrown");
}

describe("guards-3: files: binding.yaml", () => {
  it("reads values, events in declared order, files and commands", () => {
    const binding = parseBinding(BINDING);
    assert.deepEqual(binding.vocabulary.sets, { user: ["ann", "bob"] });
    assert.deepEqual(binding.vocabulary.orders, { user: { rule: "text" } });
    assert.deepEqual(Object.keys(binding.events), ["grant", "revoke", "use"]);
    assert.deepEqual(binding.events.use, {
      params: { who: { kind: "value", set: "user" } },
      effect: { ok: { kind: "bool" } },
    });
    assert.deepEqual(binding.events.grant.effect, {});
    assert.deepEqual(binding.files, ["src", "package.json"]);
    assert.deepEqual(binding.commands, [["node", "-e", "process.exit(0)"]]);
  });

  it("takes a binding with no values, params, effect or commands", () => {
    const binding = parseBinding("format: 1\nevents:\n  tick:\nfiles: [src/]\n");
    assert.deepEqual(binding.events, { tick: { params: {}, effect: {} } });
    assert.deepEqual(binding.files, ["src"]);
    assert.deepEqual(binding.commands, []);
  });

  it("reads the probes and the test command, and none where the declaration names none", () => {
    const binding = parseBinding(`${BINDING}probes: [src/probe.mjs, guards/bindings/ents/probe.py]\ntests: [node, --test, test]\n`);
    assert.deepEqual(binding.probes, ["src/probe.mjs", "guards/bindings/ents/probe.py"]);
    assert.deepEqual(binding.tests, ["node", "--test", "test"]);
    assert.deepEqual(parseBinding(BINDING).probes, []);
    assert.equal(parseBinding(BINDING).tests, null);
  });

  it("reads the code the rule depends on, and none where code is left out, null or empty", () => {
    assert.deepEqual(parseBinding(`${BINDING}code: [src/ents.mjs, ./src/lib/]\n`).code, ["src/ents.mjs", "src/lib"]);
    assert.deepEqual(parseBinding(BINDING).code, []);
    assert.deepEqual(parseBinding(`${BINDING}code:\n`).code, []);
    assert.deepEqual(parseBinding(`${BINDING}code: []\n`).code, []);
  });

  it("reads the sinks and the files held apart, and none where the declaration names none", () => {
    const binding = parseBinding(`${BINDING}sinks: ['use(', 'held.has(user)']\napart: [src/test.mjs, ./src/fixtures/]\n`);
    assert.deepEqual(binding.sinks, ["use(", "held.has(user)"]);
    assert.deepEqual(binding.apart, ["src/test.mjs", "src/fixtures"]);
    assert.deepEqual(parseBinding(`${BINDING}sinks: ['use(']\n`).apart, []);
    assert.deepEqual(parseBinding(BINDING).sinks, []);
    assert.deepEqual(parseBinding(BINDING).apart, []);
  });

  it("takes a declaration that names no files", () => {
    assert.deepEqual(parseBinding("format: 1\nevents:\n  tick:\n").files, []);
    assert.deepEqual(parseBinding("format: 1\nevents:\n  tick:\nfiles: []\n").files, []);
  });

  const HEAD = "format: 1\nvalues: { user: { declared: [ann] } }\n";
  const TAIL = "files: [src]\n";
  const cases: [string, string, string][] = [
    ["another format", `format: 3\nevents: { tick: }\n${TAIL}`, "format must be 1"],
    ["an unknown key", `${HEAD}events: { tick: }\n${TAIL}controls: [clock]\n`, "unknown key 'controls'"],
    ["no events", `${HEAD}${TAIL}`, "events: expected a mapping, found nothing"],
    ["an empty events", `${HEAD}events: {}\n${TAIL}`, "events: a binding declares at least one event"],
    ["a set that is no mapping", `format: 1\nvalues: { user: ann }\nevents: { tick: }\n${TAIL}`, `values user: expected a mapping, found "ann"`],
    [
      "a set written as a list, as before",
      `format: 1\nvalues: { user: [ann] }\nevents: { tick: }\n${TAIL}`,
      `values user: a set is written as a mapping, not a list: declared: [<the declared values>], with order: text or order: { parts: "<separator>" } where the set is ordered`,
    ],
    ["declared values that are no list", `format: 1\nvalues: { user: { declared: ann } }\nevents: { tick: }\n${TAIL}`, `values user: declared: expected a list of values, found "ann"`],
    ["a set with no declared values", `format: 1\nvalues: { user: { order: text } }\nevents: { tick: }\n${TAIL}`, "values user: declared: expected a list of values, found nothing"],
    ["an empty list of declared values", `format: 1\nvalues: { user: { declared: [] } }\nevents: { tick: }\n${TAIL}`, "values user: a set needs at least one value"],
    ["an unknown key in a set", `format: 1\nvalues: { user: { declared: [ann], rank: [ann] } }\nevents: { tick: }\n${TAIL}`, "values user: unknown key 'rank'"],
    ["an order that is no rule", `format: 1\nvalues: { user: { declared: [ann], order: listed } }\nevents: { tick: }\n${TAIL}`, `values user: order must be text or { parts: "<separator>" }, found "listed"`],
    ["an order with another key", `format: 1\nvalues: { user: { declared: [ann], order: { parts: "/", by: x } } }\nevents: { tick: }\n${TAIL}`, `values user: order must be text or { parts: "<separator>" }, found {"parts":"/","by":"x"}`],
    ["an empty separator", `format: 1\nvalues: { user: { declared: [ann], order: { parts: "" } } }\nevents: { tick: }\n${TAIL}`, `values user: order: parts must be one or more printable ASCII characters, found ""`],
    ["a separator beyond ASCII", `format: 1\nvalues: { user: { declared: [ann], order: { parts: "\u2014" } } }\nevents: { tick: }\n${TAIL}`, `values user: order: parts must be one or more printable ASCII characters, found "\u2014"`],
    [
      "declared values out of their order",
      `format: 1\nvalues: { package: { declared: [b/kit, a/kit], order: { parts: "/" } } }\nevents: { tick: }\n${TAIL}`,
      `values package: 'b/kit' is listed before 'a/kit', which comes first in the order { parts: "/" }; list the declared values in that order`,
    ],
    ["a value in two sets", `format: 1\nvalues: { a: { declared: [x] }, b: { declared: [x] } }\nevents: { tick: }\n${TAIL}`, "values b: 'x' is also in values a; a value belongs to one set"],
    ["an event that is no name", `${HEAD}events: { "a b": }\n${TAIL}`, "event a b: 'a b' is not a name (a letter, then letters, digits and _)"],
    ["an unknown key in an event", `${HEAD}events: { tick: { state: {} } }\n${TAIL}`, "event tick: unknown key 'state'"],
    ["an unknown type", `${HEAD}events: { tick: { params: { at: time } } }\n${TAIL}`, `event tick: params: at: 'time' is not a type or a values name in type "time"`],
    ["a type that is not text", `${HEAD}events: { tick: { effect: { ok: [bool] } } }\n${TAIL}`, `event tick: effect: ok: write the type as text, found ["bool"]`],
    ["a param named event", `${HEAD}events: { tick: { params: { event: user } } }\n${TAIL}`, "event tick: params: 'event' names the event itself; pick another name"],
    ["an effect field that is no name", `${HEAD}events: { tick: { effect: { Ok: bool } } }\n${TAIL}`, "event tick: effect: Ok: 'Ok' is not a name (a lowercase letter, then letters and digits)"],
    ["a values set TLA+ could not name", `format: 1\nvalues: { seq: { declared: [x] } }\nevents: { tick: }\n${TAIL}`, "values: 'seq' cannot name a values set: the declaration in TLA+ would define Seq, which is taken"],
    // The set S bound in the declaration, and a word of TLC's configuration file.
    ["a values set named s", `format: 1\nvalues: { s: { declared: [x], order: text } }\nevents: { tick: }\n${TAIL}`, "values: 's' cannot name a values set: the declaration in TLA+ would define S, which is taken"],
    ["a values set named iNIT", `format: 1\nvalues: { iNIT: { declared: [x] } }\nevents: { tick: }\n${TAIL}`, "values: 'iNIT' cannot name a values set: the declaration in TLA+ would define INIT, which is taken"],
    ["a values set whose names another takes", `format: 1\nvalues: { user: { declared: [x] }, userBefore: { declared: [y] } }\nevents: { tick: }\n${TAIL}`, "values: 'userBefore' cannot name a values set: the declaration in TLA+ would define UserBefore, as values user does"],
    ["a value that is not printable ASCII", `format: 1\nvalues: { user: { declared: ["an\u00e9"] } }\nevents: { tick: }\n${TAIL}`, `values user: "an\u00e9" cannot be a value (printable ASCII, no space at either end)`],
    ["a value holding a backtick", `format: 1\nvalues: { user: { declared: ["a\`b"] } }\nevents: { tick: }\n${TAIL}`, 'values user: "a`b" cannot be a value (no backtick: TLC does not read one in a string as written)'],
    ["files that are no list", `${HEAD}events: { tick: }\nfiles: src\n`, "files: expected a list of paths to copy"],
    ["a path out of the project", `${HEAD}events: { tick: }\nfiles: [../other]\n`, "files: '../other' must be a path inside the project, written with '/'"],
    ["a path from the top of the disk", `${HEAD}events: { tick: }\nfiles: [/etc]\n`, "files: '/etc' must be a path inside the project, written with '/'"],
    ["the whole project", `${HEAD}events: { tick: }\nfiles: [.]\n`, "files: '.' must be a path inside the project, written with '/'"],
    ["a path with a backslash", `${HEAD}events: { tick: }\nfiles: ['src\\lib']\n`, "files: 'src\\lib' must be a path inside the project, written with '/'"],
    ["a node_modules path", `${HEAD}events: { tick: }\nfiles: [node_modules/x]\n`, "files: 'node_modules/x' is in a node_modules or .git folder, which a run never copies"],
    [
      "its own folder among the files",
      `${HEAD}events: { tick: }\nfiles: [src, guards/bindings/ents]\n`,
      "files: 'guards/bindings/ents' is under guards/; a binding's folder is copied by itself and is no code under test",
    ],
    [
      "the guards folder among the files",
      `${HEAD}events: { tick: }\nfiles: [./guards/]\n`,
      "files: './guards/' is under guards/; a binding's folder is copied by itself and is no code under test",
    ],
    ["a path twice", `${HEAD}events: { tick: }\nfiles: [src, ./src/]\n`, "files: './src/' is listed twice"],
    ["a path that is no text", `${HEAD}events: { tick: }\nfiles: [1]\n`, "files: expected a path, found 1"],
    // guards-3: code, held to the rules of a path of files
    ["code that is no list", `${HEAD}events: { tick: }\n${TAIL}code: src\n`, "code: expected a list of paths"],
    ["a code path that is no text", `${HEAD}events: { tick: }\n${TAIL}code: [1]\n`, "code: expected a path, found 1"],
    ["a code path out of the project", `${HEAD}events: { tick: }\n${TAIL}code: [../other]\n`, "code: '../other' must be a path inside the project, written with '/'"],
    ["a code path from the top of the disk", `${HEAD}events: { tick: }\n${TAIL}code: [/etc]\n`, "code: '/etc' must be a path inside the project, written with '/'"],
    ["a code path in node_modules", `${HEAD}events: { tick: }\n${TAIL}code: [src/node_modules/x]\n`, "code: 'src/node_modules/x' is in a node_modules or .git folder, which a run never copies"],
    ["a code path in a .git folder", `${HEAD}events: { tick: }\n${TAIL}code: [src/.git]\n`, "code: 'src/.git' is in a node_modules or .git folder, which a run never copies"],
    [
      "a code path under guards/",
      `${HEAD}events: { tick: }\n${TAIL}code: [guards/bindings/ents]\n`,
      "code: 'guards/bindings/ents' is under guards/; a binding's folder is copied by itself and is no code under test",
    ],
    ["a code path twice", `${HEAD}events: { tick: }\n${TAIL}code: [src/a.mjs, ./src/a.mjs]\n`, "code: './src/a.mjs' is listed twice"],
    ["a command that is one string", `${HEAD}events: { tick: }\n${TAIL}commands: [npm run build]\n`, `commands: command 1 must be a list of words, the program first, found "npm run build"`],
    ["an empty command", `${HEAD}events: { tick: }\n${TAIL}commands: [[node], []]\n`, "commands: command 2 must be a list of words, the program first, found []"],
    // guards-3: probes and tests
    ["probes that are no list", `${HEAD}events: { tick: }\n${TAIL}probes: test/probe.mjs\ntests: [node]\n`, 'probes: expected a list of one path or more, found "test/probe.mjs"'],
    ["an empty list of probes", `${HEAD}events: { tick: }\n${TAIL}probes: []\ntests: [node]\n`, "probes: expected a list of one path or more, found []"],
    ["a probe that is no text", `${HEAD}events: { tick: }\n${TAIL}probes: [1]\ntests: [node]\n`, "probes: expected a list of one path or more, found [1]"],
    ["probes written as nothing", `${HEAD}events: { tick: }\n${TAIL}probes:\ntests: [node]\n`, "probes: expected a list of one path or more, found null"],
    ...["/etc/probe", "C:/probe", "test\\probe.mjs", "./test/probe.mjs", "test/../probe.mjs", "test//probe.mjs", "test/", "node_modules/p.mjs", "src/.git/p"].map(
      (path): [string, string, string] => [
        `the probe path ${path}`,
        `${HEAD}events: { tick: }\n${TAIL}probes: ['${path}']\ntests: [node]\n`,
        `probes: '${path}' must be a path inside the project, written with '/'`,
      ],
    ),
    ["a probe listed twice", `${HEAD}events: { tick: }\n${TAIL}probes: [test/p.mjs, test/p.mjs]\ntests: [node]\n`, "probes: 'test/p.mjs' is listed twice"],
    ["a test command that is one string", `${HEAD}events: { tick: }\n${TAIL}probes: [test/p.mjs]\ntests: npm test\n`, 'tests: expected one command, a list of one word or more, the program first, found "npm test"'],
    ["an empty test command", `${HEAD}events: { tick: }\n${TAIL}probes: [test/p.mjs]\ntests: []\n`, "tests: expected one command, a list of one word or more, the program first, found []"],
    ["a test command with no program", `${HEAD}events: { tick: }\n${TAIL}probes: [test/p.mjs]\ntests: ["", x]\n`, 'tests: expected one command, a list of one word or more, the program first, found ["","x"]'],
    [
      "probes without a test command",
      `${HEAD}events: { tick: }\n${TAIL}probes: [test/p.mjs]\n`,
      "probes: a binding with probes names the command that runs the project's tests with them on, as tests: [<program>, <word>, \u2026]",
    ],
    ["a test command without probes", `${HEAD}events: { tick: }\n${TAIL}tests: [node, --test]\n`, "tests: a binding with a test command names each probe, as probes: [<path>, \u2026]"],
    // guards-3: sinks and apart
    ...["sinks: use(", "sinks: []", "sinks: [1]", "sinks: ['']", "sinks: [' use(']", "sinks: ['use( ']", "sinks: [\"us\\u00e9(\"]", "sinks: [\"use\\t(\"]", "sinks:"].map(
      (line): [string, string, string] => [
        `the sinks ${line}`,
        `${HEAD}events: { tick: }\n${TAIL}${line}\n`,
        `sinks: expected a list of one text or more, each printable ASCII with no space at either end, found ${showData((parseYaml(line) as { sinks?: unknown }).sinks)}`,
      ],
    ),
    ["apart without sinks", `${HEAD}events: { tick: }\n${TAIL}apart: [src/test.mjs]\n`, "apart: a binding holds files apart only from the search for its sinks, as sinks: [<text>, \u2026]"],
    ["apart with no sinks and no path", `${HEAD}events: { tick: }\n${TAIL}apart: []\n`, "apart: a binding holds files apart only from the search for its sinks, as sinks: [<text>, \u2026]"],
    ["apart that is no list", `${HEAD}events: { tick: }\n${TAIL}sinks: [x]\napart: src\n`, "apart: expected a list of paths"],
    ["an apart path out of the project", `${HEAD}events: { tick: }\n${TAIL}sinks: [x]\napart: [../other]\n`, "apart: '../other' must be a path inside the project, written with '/'"],
    ["an apart path under guards/", `${HEAD}events: { tick: }\n${TAIL}sinks: [x]\napart: [guards/x]\n`, "apart: 'guards/x' is under guards/; a binding's folder is copied by itself and is no code under test"],
    ["an apart path twice", `${HEAD}events: { tick: }\n${TAIL}sinks: [x]\napart: [src/a.mjs, src/a.mjs]\n`, "apart: 'src/a.mjs' is listed twice"],
  ];
  for (const [name, text, expected] of cases) {
    it(`refuses ${name}`, () => {
      assert.equal(message(() => parseBinding(text)), expected);
    });
  }
});

describe("guards-10: files: guard.yaml", () => {
  const declaration: Declaration = parseBinding(BINDING);
  const parse = (text: string) => parseGuardFile(text, () => declaration);

  it("reads the binding's name, the limits and each entry's steps, in the file's order", () => {
    const seen: string[] = [];
    const file = parseGuardFile(GUARD, (name) => {
      seen.push(name);
      return declaration;
    });
    assert.deepEqual(seen, ["ents"]);
    assert.equal(file.binding, "ents");
    assert.deepEqual(file.limits, { seconds: 30 });
    assert.deepEqual(file.entries, [
      {
        label: "a granted use fails",
        steps: [
          { event: "grant", params: { who: "ann" }, effect: {} },
          { event: "use", params: { who: "ann" }, effect: { ok: false } },
        ],
      },
      {
        label: "a granted user uses",
        steps: [
          { event: "grant", params: { who: "ann" }, effect: {} },
          { event: "use", params: { who: "ann" }, effect: { ok: true } },
        ],
      },
    ]);
  });

  it("gives each case of the item its steps, in the item's order and with the item's kind", () => {
    const file = parse(GUARD);
    const cases = caseSteps(
      [
        { kind: "permitted", label: "a granted user uses", words: "it succeeds" },
        { kind: "forbidden", label: "a granted use fails", words: "it fails" },
      ],
      file.entries,
    );
    assert.deepEqual(cases.map((entry) => [entry.label, entry.kind, entry.words, entry.steps[1].effect.ok]), [
      ["a granted user uses", "permitted", "it succeeds", true],
      ["a granted use fails", "forbidden", "it fails", false],
    ]);
  });

  it("names a case with no entry and an entry for no case by its label", () => {
    const file = parse(GUARD);
    const one = { kind: "permitted" as const, label: "a granted user uses", words: "it succeeds" };
    const two = { kind: "forbidden" as const, label: "a granted use fails", words: "it fails" };
    const three = { kind: "forbidden" as const, label: "a third", words: "it fails" };
    assert.equal(message(() => caseSteps([one, two, three], file.entries)), "a case with no entry: a third");
    assert.equal(message(() => caseSteps([one], file.entries)), "an entry for no case: a granted use fails");
    assert.equal(
      message(() => caseSteps([one, { ...two, label: "A granted use fails" }], file.entries)),
      "an entry for no case: a granted use fails",
      "a label is compared as written",
    );
  });

  const LIMITS = "limits: { seconds: 30 }\n";
  const HEAD = `format: 1\nbinding: ents\n${LIMITS}`;
  const ONE = "  - { case: one, steps: [{ event: grant, params: { who: ann } }] }\n";
  const cases: [string, string, string][] = [
    ["another format", `format: 0\nbinding: ents\n${LIMITS}cases: []\n`, "format must be 1"],
    ["an unknown key", `${HEAD}checks: []\ncases: []\n`, "unknown key 'checks'"],
    ["no binding", `format: 1\n${LIMITS}cases: []\n`, "binding must be a binding's name, found nothing"],
    ["no limits", "format: 1\nbinding: ents\ncases: []\n", "limits: expected a mapping, found nothing"],
    ["limits with an unknown key", "format: 1\nbinding: ents\nlimits: { seconds: 1, runs: 8 }\ncases: []\n", "limits: unknown key 'runs'"],
    ["no time limit", "format: 1\nbinding: ents\nlimits: {}\ncases: []\n", "limits.seconds must be a whole number from 1 to 2147483, found nothing"],
    ["no second at all", "format: 1\nbinding: ents\nlimits: { seconds: 0 }\ncases: []\n", "limits.seconds must be a whole number from 1 to 2147483, found 0"],
    ["a part of a second", "format: 1\nbinding: ents\nlimits: { seconds: 1.5 }\ncases: []\n", "limits.seconds must be a whole number from 1 to 2147483, found 1.5"],
    ["more seconds than a timer runs", "format: 1\nbinding: ents\nlimits: { seconds: 2147484 }\ncases: []\n", "limits.seconds must be a whole number from 1 to 2147483, found 2147484"],
    ["seconds as text", "format: 1\nbinding: ents\nlimits: { seconds: '30' }\ncases: []\n", `limits.seconds must be a whole number from 1 to 2147483, found "30"`],
    ["cases that are no list", `${HEAD}cases: {}\n`, "cases must be a list"],
    ["an entry with an unknown key", `${HEAD}cases:\n  - { case: one, kind: permitted, steps: [] }\n`, "cases entry 1: unknown key 'kind'"],
    ["an entry with no label", `${HEAD}cases:\n  - { steps: [] }\n`, "cases entry 1: case must be the label of a case of the guard item, found nothing"],
    ["a case entered twice", `${HEAD}cases:\n${ONE}${ONE}`, "a case entered twice: one"],
    ["a case with no steps", `${HEAD}cases:\n  - { case: one, steps: [] }\n`, "case 'one': steps must be a list of one or more steps"],
    ["a step with an unknown key", `${HEAD}cases:\n  - { case: one, steps: [{ event: grant, params: { who: ann }, expect: {} }] }\n`, "case 'one': step 1: unknown key 'expect'"],
    ["a step of an undeclared event", `${HEAD}cases:\n  - { case: one, steps: [{ event: renew }] }\n`, `case 'one': step 1: the binding declares no event "renew"`],
    ["a step with no event", `${HEAD}cases:\n  - { case: one, steps: [{ params: {} }] }\n`, "case 'one': step 1: the binding declares no event nothing"],
    ["a step that leaves out a param", `${HEAD}cases:\n  - { case: one, steps: [{ event: grant }] }\n`, "case 'one': step 1: params: no value for 'who'"],
    ["a step with a param of the wrong type", `${HEAD}cases:\n  - { case: one, steps: [{ event: grant, params: { who: cat } }] }\n`, `case 'one': step 1: params: who: expected user, found "cat"`],
    ["a step with an undeclared param", `${HEAD}cases:\n  - { case: one, steps: [{ event: grant, params: { who: ann, until: 3 } }] }\n`, "case 'one': step 1: params: 'until' is not declared"],
    ["a step with an effect field of the wrong type", `${HEAD}cases:\n  - { case: one, steps: [{ event: use, params: { who: ann }, effect: { ok: yes } }] }\n`, `case 'one': step 1: effect: ok: expected bool, found "yes"`],
    ["a step with an undeclared effect field", `${HEAD}cases:\n  - { case: one, steps: [{ event: grant, params: { who: ann }, effect: { ok: true } }] }\n`, "case 'one': step 1: effect: 'ok' is not declared"],
  ];
  for (const [name, text, expected] of cases) {
    it(`refuses ${name}`, () => {
      assert.equal(message(() => parse(text)), expected);
    });
  }
});

describe("guards-18: files: one whole guard", () => {
  it("loads the items, the binding, the limits, the cases, the translations and the kept faults", () => {
    withProject({}, (root) => {
      const guard = loadGuard(root, "entitlements-3");
      assert.equal(guard.name, "entitlements-3");
      assert.equal(guard.root, root);
      assert.equal(guard.folder, "guards/entitlements-3");
      assert.equal(guard.items.guard.id, "entitlements-3");
      assert.equal(guard.items.behavior.id, "entitlements-1");
      assert.deepEqual(guard.items.cited.map((item) => item.id), ["entitlements-2"]);
      assert.equal(guard.binding.name, "ents");
      assert.equal(guard.binding.folder, "guards/bindings/ents");
      assert.deepEqual(guard.binding.files, ["src", "package.json"]);
      assert.deepEqual(guard.binding.folderFiles, [
        "guards/bindings/ents/binding.mjs",
        "guards/bindings/ents/binding.yaml",
        "guards/bindings/ents/lib/helper.mjs",
      ]);
      assert.equal(guard.binding.module, true);
      assert.deepEqual(guard.limits, { seconds: 30 });
      assert.deepEqual(
        guard.cases.map((entry) => [entry.label, entry.kind, entry.words, entry.steps.length]),
        [
          ["a granted user uses", "permitted", "ann is granted and then uses, and the use succeeds", 2],
          ["a granted use fails", "forbidden", "ann is granted and then uses, and the use fails", 2],
        ],
        "in the item's order, though the guard file enters them in another",
      );
      assert.deepEqual(guard.translations.map((translation) => [translation.name, translation.file]), [
        ["a", "guards/entitlements-3/translations/a.tla"],
        ["b", "guards/entitlements-3/translations/b.tla"],
      ]);
      assert.equal(guard.translations[0].text, TRANSLATION_A, "a translation's text is kept as written");
      assert.deepEqual(guard.faults.map((fault) => [fault.name, fault.file]), [
        ["always-false", "guards/entitlements-3/faults/always-false.patch"],
      ]);
      assert.deepEqual(guard.faults[0].patch.files.map((file) => file.path), ["src/ents.mjs"]);
    });
  });

  it("digests every approval input, the items alone, the same on every load", () => {
    withProject({}, (root) => {
      const guard = loadGuard(root, "entitlements-3");
      assert.deepEqual(Object.keys(guard.inputs), [
        "item entitlements-1",
        "item entitlements-2",
        "item entitlements-3",
      ], "[guards-14] no file is an input");
      assert.equal(guard.inputs["item entitlements-3"], digest(guard.items.guard.text));
      assert.equal(
        guard.inputs["item entitlements-2"],
        digest("### entitlements-2\n\nA grant shall last until it is revoked."),
      );
      assert.deepEqual(loadGuard(root, "entitlements-3").inputs, guard.inputs);
      assert.deepEqual(loadGuard(root, "entitlements-3", undefined), guard);
    });
  });

  it("gives a CRLF checkout the same digests", () => {
    const crlf: Record<string, string> = {};
    for (const [path, text] of Object.entries(PROJECT)) crlf[path] = text.replace(/\n/g, "\r\n");
    const lf = withProject({}, (root) => loadGuard(root, "entitlements-3").inputs);
    assert.deepEqual(withProject(crlf, (root) => loadGuard(root, "entitlements-3").inputs), lf);
  });

  it("changes only the digest of the input that changed", () => {
    const before = withProject({}, (root) => loadGuard(root, "entitlements-3").inputs);
    const edited = withProject(
      { "specs/packages/entitlements.md": SPEC.replace("until it is revoked", "until someone revokes it") },
      (root) => loadGuard(root, "entitlements-3").inputs,
    );
    const changed = Object.keys(before).filter((label) => before[label] !== edited[label]);
    assert.deepEqual(changed, ["item entitlements-2"]);
    assert.deepEqual(Object.keys(edited), Object.keys(before));
  });

  it("writes nothing into the project", () => {
    withProject({}, (root) => {
      const before = readFileSync(join(root, "guards/entitlements-3/guard.yaml"), "utf8");
      loadGuard(root, "entitlements-3");
      assert.equal(readFileSync(join(root, "guards/entitlements-3/guard.yaml"), "utf8"), before);
      assert.deepEqual(listGuards(root), ["entitlements-3"]);
    });
  });

  it("changes the guard item's digest with one word of a case's plain words", () => {
    const before = withProject({}, (root) => loadGuard(root, "entitlements-3").inputs);
    const edited = withProject(
      { "specs/packages/entitlements.md": SPEC.replace("and the use fails.", "and the use is refused.") },
      (root) => loadGuard(root, "entitlements-3").inputs,
    );
    assert.deepEqual(
      Object.keys(before).filter((label) => before[label] !== edited[label]),
      ["item entitlements-3"],
    );
  });

  // guards-5, guards-14
  it("gives a binding its kind by its module and its test command", () => {
    const probed = `${BINDING}probes: [src/probe.mjs]\ntests: [node, --test]\n`;
    const kinds = [
      [{}, "module"],
      [{ "guards/bindings/ents/binding.yaml": probed, "src/probe.mjs": "x" }, "both"],
      [{ "guards/bindings/ents/binding.yaml": probed, "src/probe.mjs": "x", "guards/bindings/ents/binding.mjs": null }, "probes"],
      [{ "guards/bindings/ents/binding.mjs": null }, "neither"],
    ] as const;
    for (const [changes, kind] of kinds) {
      withProject(changes, (root) => {
        const guard = loadGuard(root, "entitlements-3");
        assert.equal(guard.binding.kind, kind);
        assert.equal(guard.binding.module, kind === "module" || kind === "both");
      });
    }
  });

  // guards-12, guards-14
  it("notes the bytes of each file of the binding's folder and each probe outside it, none of them an input", () => {
    const probed = `${BINDING}probes: [src/probe.mjs, guards/bindings/ents/lib/helper.mjs]\ntests: [node]\n`;
    withProject({ "guards/bindings/ents/binding.yaml": probed, "src/probe.mjs": "probe\r\n" }, (root) => {
      const { binding, inputs } = loadGuard(root, "entitlements-3");
      assert.deepEqual({ ...binding.loaded }, {
        "guards/bindings/ents/binding.mjs": raw(PROJECT["guards/bindings/ents/binding.mjs"]),
        "guards/bindings/ents/binding.yaml": raw(probed),
        "guards/bindings/ents/lib/helper.mjs": raw("export const help = 1;\n"),
        "src/probe.mjs": raw("probe\r\n"),
      }, "by their bytes as they are, a CR among them");
      assert.deepEqual(Object.keys(inputs), ["item entitlements-1", "item entitlements-2", "item entitlements-3"]);
      // Another file of the copied ones is not noted.
      assert.ok(!Object.hasOwn(binding.loaded, "src/ents.mjs"));
    });
  });

  // guards-12, guards-75
  it("notes a probe whose path is __proto__ as a key of its own", () => {
    const probed = `${BINDING.replace("  - ./package.json\n", "  - ./package.json\n  - __proto__\n")}probes: [__proto__]\ntests: [node]\n`;
    withProject({ "guards/bindings/ents/binding.yaml": probed, ["__proto__"]: "probe\n" }, (root) => {
      const { binding } = loadGuard(root, "entitlements-3");
      assert.ok(Object.hasOwn(binding.loaded, "__proto__"), "the probe is noted");
      assert.equal(binding.loaded["__proto__"], raw("probe\n"));
      assert.equal(faultsFiles(binding, new Map()).get("file __proto__"), raw("probe\n"), "and the kept faults' digest counts it");
      assert.equal(changedSinceLoaded(binding.loaded, root, ["__proto__"]), null);
      writeFileSync(join(root, "__proto__"), "changed\n");
      assert.equal(changedSinceLoaded(binding.loaded, root, ["__proto__"]), "__proto__");
    });
  });

  // guards-12
  it("names the first noted file a copy does not hold as it was loaded", () => {
    const probed = `${BINDING}probes: [src/probe.mjs]\ntests: [node]\n`;
    withProject({ "guards/bindings/ents/binding.yaml": probed, "src/probe.mjs": "probe\n" }, (root) => {
      const { binding } = loadGuard(root, "entitlements-3");
      const paths = [...binding.folderFiles, "src/probe.mjs"];
      assert.equal(changedSinceLoaded(binding.loaded, root, paths), null, "the project itself holds what was loaded");
      writeFileSync(join(root, "src", "probe.mjs"), "probe\r\n");
      assert.equal(changedSinceLoaded(binding.loaded, root, paths), "src/probe.mjs", "a line ending is a change too");
      rmSync(join(root, "guards", "bindings", "ents", "lib", "helper.mjs"));
      assert.equal(changedSinceLoaded(binding.loaded, root, paths), "guards/bindings/ents/lib/helper.mjs", "a file that is gone has changed");
      writeFileSync(join(root, "guards", "bindings", "ents", "lib", "new.mjs"), "x");
      assert.equal(changedSinceLoaded(binding.loaded, root, ["guards/bindings/ents/lib/new.mjs"]), "guards/bindings/ents/lib/new.mjs", "and so has one not noted");
    });
  });

  it("loads a guard whose binding's folder holds no binding.mjs", () => {
    withProject({ "guards/bindings/ents/binding.mjs": null }, (root) => {
      const guard = loadGuard(root, "entitlements-3");
      assert.equal(guard.binding.module, false);
      assert.ok(!Object.hasOwn(guard.binding.loaded, "guards/bindings/ents/binding.mjs"));
    });
  });

  it("loads a guard whose declaration names no files, with or without a kept fault", () => {
    const noFiles = BINDING.replace("files:\n  - src\n  - ./package.json\n", "");
    withProject({ "guards/bindings/ents/binding.yaml": noFiles }, (root) => {
      const guard = loadGuard(root, "entitlements-3");
      assert.deepEqual(guard.binding.files, []);
      assert.equal(guard.faults.length, 1);
    });
    withProject(
      { "guards/bindings/ents/binding.yaml": noFiles, "guards/entitlements-3/faults/always-false.patch": null },
      (root) => assert.deepEqual(loadGuard(root, "entitlements-3").faults, []),
    );
  });

  it("refuses, with a declaration that names no files, a kept fault under guards/ or node_modules alone", () => {
    const noFiles = BINDING.replace("files:\n  - src\n  - ./package.json\n", "");
    for (const path of ["guards/bindings/ents/binding.mjs", "src/node_modules/dep/index.js"]) {
      withProject(
        {
          "guards/bindings/ents/binding.yaml": noFiles,
          "guards/entitlements-3/faults/always-false.patch": FAULT.replaceAll("src/ents.mjs", path),
        },
        (root) =>
          assert.equal(
            message(() => loadGuard(root, "entitlements-3")),
            `guards/entitlements-3/faults/always-false.patch: ${path} is not among the binding's files`,
          ),
      );
    }
  });

  it("lists translations and kept faults in name order, by the name without its extension", () => {
    // `_` sorts after `.`, so by file name `a_b.tla` would come last all the same;
    // `a.tla` comes before it by its name.
    withProject(
      {
        "guards/entitlements-3/translations/a_b.tla": TRANSLATION_B.replace("MODULE b", "MODULE a_b"),
        "guards/entitlements-3/faults/always-false-2.patch": FAULT,
      },
      (root) => {
        const guard = loadGuard(root, "entitlements-3");
        assert.deepEqual(guard.translations.map((translation) => translation.name), ["a", "a_b", "b"]);
        assert.deepEqual(guard.faults.map((fault) => fault.name), ["always-false", "always-false-2"]);
      },
    );
  });

  it("takes a guard with no kept fault", () => {
    withProject({ "guards/entitlements-3/faults/always-false.patch": null }, (root) => {
      assert.deepEqual(loadGuard(root, "entitlements-3").faults, []);
    });
  });

  // guards-1, guards-14, guards-45
  it("reads each translation's proof file, in name order, as no approval input; a translation may have none", () => {
    const folder = "guards/entitlements-3";
    const proofs = { [`${folder}/proofs/b_proofs.tla`]: "---- MODULE b_proofs ----\n====\n", [`${folder}/proofs/a_proofs.tla`]: "---- MODULE a_proofs ----\n====\n" };
    withProject(proofs, (root) => {
      const guard = loadGuard(root, "entitlements-3");
      assert.deepEqual(guard.proofs, [
        { name: "a", file: `${folder}/proofs/a_proofs.tla`, text: "---- MODULE a_proofs ----\n====\n" },
        { name: "b", file: `${folder}/proofs/b_proofs.tla`, text: "---- MODULE b_proofs ----\n====\n" },
      ]);
      assert.ok(!Object.keys(guard.inputs).some((label) => label.includes("/proofs/")), "the proofs are no approval input");
    });
    withProject({ [`${folder}/proofs/b_proofs.tla`]: "x" }, (root) => {
      assert.deepEqual(loadGuard(root, "entitlements-3").proofs.map((proof) => proof.name), ["b"], "a has none, and it loads");
    });
    withProject({}, (root) => assert.deepEqual(loadGuard(root, "entitlements-3").proofs, [], "no proofs folder"));
  });

  it("does not read the approval record", () => {
    withProject({ "guards/entitlements-3/approval.json": "not json" }, (root) => {
      const guard = loadGuard(root, "entitlements-3");
      assert.ok(!Object.keys(guard.inputs).some((label) => label.endsWith("approval.json")));
    });
  });

  const G = "guards/entitlements-3";
  const PROBED = "guards/bindings/ents/binding.yaml";
  const cases: [string, Record<string, string | null>, string][] = [
    ["a guard file that is not there", { [`${G}/guard.yaml`]: null }, `${G}/guard.yaml: not found`],
    ["a guard file that does not parse", { [`${G}/guard.yaml`]: "format: {1\n" }, `${G}/guard.yaml: not readable as YAML — `],
    ["a guard file with an unknown key", { [`${G}/guard.yaml`]: `${GUARD}tools: []\n` }, `${G}/guard.yaml: unknown key 'tools'`],
    ["a stray file in the guard's folder", { [`${G}/notes.md`]: "x" }, `${G}/notes.md: not part of a guard; its folder holds guard.yaml, translations/, proofs/, faults/, approval.json and checked.json`],
    ["a binding that is not there", { [`${G}/guard.yaml`]: GUARD.replace("binding: ents", "binding: api") }, "guards/bindings/api: no such binding"],
    ["a binding name that is a path", { [`${G}/guard.yaml`]: GUARD.replace("binding: ents", "binding: ../ents") }, "'../ents' cannot be a binding's name"],
    ["a binding with no declaration", { "guards/bindings/ents/binding.yaml": null }, "guards/bindings/ents/binding.yaml: not found"],
    ["a fault in the binding's declaration", { "guards/bindings/ents/binding.yaml": BINDING.replace("effect: { ok: bool }", "effect: { ok: boolean }") }, `guards/bindings/ents/binding.yaml: event use: effect: ok: 'boolean' is not a type or a values name in type "boolean"`],
    ["a binding naming a file that is not in the project", { "src/ents.mjs": null }, "guards/bindings/ents/binding.yaml: files: 'src' is not in the project"],
    [
      "a binding naming its own folder among its files",
      { "guards/bindings/ents/binding.yaml": BINDING.replace("  - src\n", "  - src\n  - guards/bindings/ents\n") },
      "guards/bindings/ents/binding.yaml: files: 'guards/bindings/ents' is under guards/; a binding's folder is copied by itself and is no code under test",
    ],
    [
      "a binding naming another guard's folder among its files",
      { "guards/bindings/ents/binding.yaml": BINDING.replace("  - src\n", "  - src\n  - guards/entitlements-3/translations\n") },
      "guards/bindings/ents/binding.yaml: files: 'guards/entitlements-3/translations' is under guards/; a binding's folder is copied by itself and is no code under test",
    ],
    ["a step of the wrong type", { [`${G}/guard.yaml`]: GUARD.replace("effect: { ok: true }", "effect: { ok: 1 }") }, `${G}/guard.yaml: case 'a granted user uses': step 2: effect: ok: expected bool, found 1`],
    ["a guard named for no spec item", { "specs/packages/entitlements.md": SPEC.replace("### entitlements-3", "### entitlements-9") }, "entitlements-3: no spec item has this ID"],
    ["a guard item that cites no behavior item", { "specs/packages/entitlements.md": SPEC.replace("succeeds [[entitlements-1](#entitlements-1)], in", "succeeds, in") }, "entitlements-3: cites no behavior item of its own file; a guard checks one"],
    ["a guard item with no forbidden case", { "specs/packages/entitlements.md": SPEC.replace("- forbidden \u2014", "- refused \u2014") }, "entitlements-3: no forbidden case; a guard item has at least one, written '- forbidden \u2014 <label>: <the case in plain words>'"],
    ["an entry for no case of the item", { [`${G}/guard.yaml`]: GUARD.replace("case: a granted use fails", "case: a granted use is refused") }, `${G}/guard.yaml: an entry for no case: a granted use is refused`],
    ["a case of the item with no entry", { "specs/packages/entitlements.md": SPEC.replace("uses, and the use fails.", "uses, and the use fails;\n- forbidden \u2014 a third: it fails.") }, `${G}/guard.yaml: a case with no entry: a third`],
    ["a case entered twice", { [`${G}/guard.yaml`]: GUARD.replace("case: a granted use fails", "case: a granted user uses") }, `${G}/guard.yaml: a case entered twice: a granted user uses`],
    ["no translations folder", { [`${G}/translations/a.tla`]: null, [`${G}/translations/b.tla`]: null }, `${G}/translations: no translation; a guard needs two or more`],
    ["a stray file among the translations", { [`${G}/translations/c.yaml`]: TRANSLATION_A }, `${G}/translations/c.yaml: only <name>.tla files are kept in this folder`],
    ["a translation named with an upper-case letter", { [`${G}/translations/Ab.tla`]: TRANSLATION_A }, `${G}/translations/Ab.tla: a translation's name is a lowercase letter, then lowercase letters, digits and _`],
    ["a translation named as a file TLC loads", { [`${G}/translations/tlc.tla`]: TRANSLATION_A }, `${G}/translations/tlc.tla: 'tlc' is the name of a file TLC or Spex loads; pick another`],
    ["a translation named as one of Spex's own files", { [`${G}/translations/spexmodel.tla`]: TRANSLATION_A }, `${G}/translations/spexmodel.tla: 'spexmodel' is the name of a file TLC or Spex loads; pick another`],
    // guards-1, guards-6
    ["a translation named as a module of the proof system", { [`${G}/translations/tlaps.tla`]: TRANSLATION_A }, `${G}/translations/tlaps.tla: 'tlaps' is the name of a file TLC or Spex loads; pick another`],
    ["a translation named as a proof file", { [`${G}/translations/a_proofs.tla`]: TRANSLATION_A }, `${G}/translations/a_proofs.tla: 'a_proofs' is the name of a proof file; pick another`],
    ["a proof file for no translation", { [`${G}/proofs/c_proofs.tla`]: "x" }, `${G}/proofs/c_proofs.tla: no translation c; a proof file is named after the translation it proves`],
    ["a stray file among the proofs", { [`${G}/proofs/a.tla`]: "x" }, `${G}/proofs/a.tla: only <name>_proofs.tla files are kept in this folder`],
    ["proofs that are no folder", { [`${G}/proofs`]: "x" }, `${G}/proofs: expected a folder`],
    ["a kept fault that is no patch", { [`${G}/faults/always-false.patch`]: "Just words.\n" }, `${G}/faults/always-false.patch: no change found; a kept fault is a unified diff, as git diff writes it`],
    ["a stray file among the kept faults", { [`${G}/faults/README.md`]: "x" }, `${G}/faults/README.md: only <name>.patch files are kept in this folder`],
    [
      "a kept fault whose change has more lines than its header says",
      { [`${G}/faults/always-false.patch`]: `${FAULT}-extra\n` },
      `${G}/faults/always-false.patch: line 8: the change has more lines than its header says`,
    ],
    [
      "a kept fault that adds a file",
      { [`${G}/faults/always-false.patch`]: "--- /dev/null\n+++ b/src/new.mjs\n@@ -0,0 +1 @@\n+export {};\n" },
      `${G}/faults/always-false.patch: line 1: it adds or removes a file; a kept fault changes existing files`,
    ],
    [
      "a kept fault naming a file outside the binding's files",
      { [`${G}/faults/always-false.patch`]: FAULT.replaceAll("src/ents.mjs", "lib/ents.mjs") },
      `${G}/faults/always-false.patch: lib/ents.mjs is not among the binding's files`,
    ],
    [
      "a kept fault naming a file whose name only starts as one of the binding's files",
      { [`${G}/faults/always-false.patch`]: FAULT.replaceAll("src/ents.mjs", "src2/ents.mjs") },
      `${G}/faults/always-false.patch: src2/ents.mjs is not among the binding's files`,
    ],
    [
      "a kept fault naming the binding's own module",
      { [`${G}/faults/always-false.patch`]: FAULT.replaceAll("src/ents.mjs", "guards/bindings/ents/binding.mjs") },
      `${G}/faults/always-false.patch: guards/bindings/ents/binding.mjs is not among the binding's files`,
    ],
    [
      "a kept fault naming a file in a node_modules folder",
      { [`${G}/faults/always-false.patch`]: FAULT.replaceAll("src/ents.mjs", "src/node_modules/dep/index.js") },
      `${G}/faults/always-false.patch: src/node_modules/dep/index.js is not among the binding's files`,
    ],
    [
      "a kept fault naming a file in a .git folder",
      { [`${G}/faults/always-false.patch`]: FAULT.replaceAll("src/ents.mjs", "src/.git/config") },
      `${G}/faults/always-false.patch: src/.git/config is not among the binding's files`,
    ],
    // guards-3: probes the project does not hold as the declaration says
    ["a probe that is no file", { [PROBED]: `${BINDING}probes: [src/gone.mjs]\ntests: [node]\n` }, `${PROBED}: probes: 'src/gone.mjs' is no file of the project`],
    ["a probe that is a folder", { [PROBED]: `${BINDING}probes: [src]\ntests: [node]\n` }, `${PROBED}: probes: 'src' is no file of the project`],
    [
      "a probe that is not copied",
      { [PROBED]: `${BINDING}probes: [test/probe.mjs]\ntests: [node]\n`, "test/probe.mjs": "x" },
      `${PROBED}: probes: 'test/probe.mjs' is not copied: list it under files, or keep it in the binding's folder`,
    ],
    [
      "a probe in another binding's folder",
      { [PROBED]: `${BINDING}probes: [guards/bindings/other/probe.mjs]\ntests: [node]\n`, "guards/bindings/other/probe.mjs": "x" },
      `${PROBED}: probes: 'guards/bindings/other/probe.mjs' is not copied: list it under files, or keep it in the binding's folder`,
    ],
    [
      "the binding's declaration as a probe",
      { [PROBED]: `${BINDING}probes: [${PROBED}]\ntests: [node]\n` },
      `${PROBED}: probes: '${PROBED}' is the binding's declaration or its module`,
    ],
    [
      "the binding's module as a probe",
      { [PROBED]: `${BINDING}probes: [guards/bindings/ents/binding.mjs]\ntests: [node]\n` },
      `${PROBED}: probes: 'guards/bindings/ents/binding.mjs' is the binding's declaration or its module`,
    ],
    [
      "a kept fault naming a probe",
      { [PROBED]: `${BINDING}probes: [src/ents.mjs]\ntests: [node]\n` },
      `${G}/faults/always-false.patch: src/ents.mjs is a probe of the binding; a kept fault changes the code, never the binding`,
    ],
    // guards-3: code among the files a run copies
    ["a code path that is not in the project", { [PROBED]: `${BINDING}code: [src/gone.mjs]\n` }, `${PROBED}: code: 'src/gone.mjs' is not in the project`],
    ["a code path not among the files a run copies", { [PROBED]: `${BINDING}code: [lib]\n`, "lib/x.mjs": "x" }, `${PROBED}: code: 'lib' is not among the files a run copies`],
    ["a code path only beside an entry of files", { [PROBED]: `${BINDING}code: [src2]\n`, "src2/x.mjs": "x" }, `${PROBED}: code: 'src2' is not among the files a run copies`],
    // guards-11: a kept fault changes the code the rule depends on alone
    [
      "a kept fault naming a file among the files and not among the code",
      { [PROBED]: `${BINDING}code: [package.json]\n` },
      `${G}/faults/always-false.patch: src/ents.mjs is not among the code the rule depends on`,
    ],
    [
      "a kept fault naming a file outside the files, where code names a path",
      { [PROBED]: `${BINDING}code: [src]\n`, [`${G}/faults/always-false.patch`]: FAULT.replaceAll("src/ents.mjs", "lib/ents.mjs") },
      `${G}/faults/always-false.patch: lib/ents.mjs is not among the binding's files`,
    ],
    [
      "a kept fault naming a probe in a folder code names",
      { [PROBED]: `${BINDING}code: [src]\nprobes: [src/ents.mjs]\ntests: [node]\n` },
      `${G}/faults/always-false.patch: src/ents.mjs is a probe of the binding; a kept fault changes the code, never the binding`,
    ],
    ["a name that is a path", {}, "'../x' cannot be a guard's name"],
  ];
  for (const [name, changes, expected] of cases) {
    it(`refuses ${name}`, () => {
      withProject(changes, (root) => {
        const guardName = expected.startsWith("'../x'") ? "../x" : "entitlements-3";
        const found = message(() => loadGuard(root, guardName));
        if (expected.endsWith("— ")) assert.ok(found.startsWith(expected), found);
        else assert.equal(found, expected);
      });
    });
  }

  it("refuses a binding whose files reach its own folder through a link", { skip: process.platform === "win32" }, () => {
    withProject({ "guards/bindings/ents/binding.yaml": BINDING.replace("  - src\n", "  - src\n  - linked\n") }, (root) => {
      symlinkSync(join(root, "guards", "bindings", "ents"), join(root, "linked"), "dir");
      assert.equal(
        message(() => loadGuard(root, "entitlements-3")),
        "guards/bindings/ents/binding.yaml: files: 'linked' is under guards/; a binding's folder is copied by itself and is no code under test",
      );
    });
  });

  it("refuses a kept fault naming a probe by a link to it, or by a path with a `.` part", { skip: process.platform === "win32" }, () => {
    const declared = `${BINDING}probes: [src/ents.mjs]\ntests: [node]\n`;
    withProject({ [PROBED]: declared, [`${G}/faults/always-false.patch`]: FAULT.replaceAll("src/ents.mjs", "src/alias.mjs") }, (root) => {
      symlinkSync("ents.mjs", join(root, "src", "alias.mjs"));
      assert.equal(
        message(() => loadGuard(root, "entitlements-3")),
        `${G}/faults/always-false.patch: src/alias.mjs is a probe of the binding; a kept fault changes the code, never the binding`,
      );
    });
    withProject({ [PROBED]: declared, [`${G}/faults/always-false.patch`]: FAULT.replaceAll("src/ents.mjs", "src/./ents.mjs") }, (root) => {
      assert.equal(
        message(() => loadGuard(root, "entitlements-3")),
        `${G}/faults/always-false.patch: src/./ents.mjs is a probe of the binding; a kept fault changes the code, never the binding`,
      );
    });
  });

  /** `work` with a folder outside the project holding `outside.txt`. */
  function withOutside(work: (outside: string) => void): void {
    const outside = fixture({ "outside.txt": "not the project's\n" });
    try {
      work(outside);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  }

  it("refuses an entry of files that leads out of the project through a link", { skip: process.platform === "win32" }, () => {
    withOutside((outside) => {
      withProject({ [PROBED]: BINDING.replace("  - src\n", "  - src\n  - vendor\n") }, (root) => {
        symlinkSync(outside, join(root, "vendor"), "dir");
        assert.equal(message(() => loadGuard(root, "entitlements-3")), `${PROBED}: files: 'vendor' leads out of the project`);
      });
    });
  });

  it("refuses a probe that leads out of the project through a link", { skip: process.platform === "win32" }, () => {
    withOutside((outside) => {
      withProject({ [PROBED]: `${BINDING}probes: [src/probe.mjs]\ntests: [node]\n` }, (root) => {
        symlinkSync(join(outside, "outside.txt"), join(root, "src", "probe.mjs"));
        assert.equal(message(() => loadGuard(root, "entitlements-3")), `${PROBED}: probes: 'src/probe.mjs' leads out of the project`);
      });
    });
  });

  it("refuses an entry of the binding's folder that leads out of the project", { skip: process.platform === "win32" }, () => {
    withOutside((outside) => {
      withProject({}, (root) => {
        symlinkSync(join(outside, "outside.txt"), join(root, "guards", "bindings", "ents", "lib", "outside.txt"));
        assert.equal(
          message(() => loadGuard(root, "entitlements-3")),
          "guards/bindings/ents/lib/outside.txt leads out of the project",
        );
        assert.equal(message(() => loadBinding(root, "ents")), "guards/bindings/ents/lib/outside.txt leads out of the project");
      });
    });
  });

  it("leaves a file named .git or .DS_Store in the binding's folder out of its files and of what is noted of it", () => {
    withProject({ "guards/bindings/ents/.git": "gitdir: elsewhere\n", "guards/bindings/ents/lib/.DS_Store": "mac\n" }, (root) => {
      const guard = loadGuard(root, "entitlements-3");
      assert.deepEqual(guard.binding.folderFiles, [
        "guards/bindings/ents/binding.mjs",
        "guards/bindings/ents/binding.yaml",
        "guards/bindings/ents/lib/helper.mjs",
      ]);
      assert.deepEqual(
        guard.binding.loaded,
        withProject({}, (clean) => loadGuard(clean, "entitlements-3").binding.loaded),
        "what is noted is what the folder holds without them",
      );
    });
  });

  it("lists a folder `--output` wrote in the binding's folder among its files, the mark leaving nothing out", () => {
    withProject(
      {
        [`guards/bindings/ents/kept/entitlements-3/${KEPT_FILE}`]: `${KEPT_MARK}\n`,
        "guards/bindings/ents/kept/entitlements-3/sequences.tla": "kept\n",
      },
      (root) => {
        const guard = loadGuard(root, "entitlements-3");
        assert.deepEqual(guard.binding.folderFiles, [
          "guards/bindings/ents/binding.mjs",
          "guards/bindings/ents/binding.yaml",
          "guards/bindings/ents/kept/entitlements-3/sequences.tla",
          `guards/bindings/ents/kept/entitlements-3/${KEPT_FILE}`,
          "guards/bindings/ents/lib/helper.mjs",
        ], "[guards-12] every file of the marked folder is listed as any other");
        assert.ok(Object.hasOwn(guard.binding.loaded, `guards/bindings/ents/kept/entitlements-3/${KEPT_FILE}`), "[guards-12] the mark is noted as any file");
        assert.ok(Object.hasOwn(guard.binding.loaded, "guards/bindings/ents/kept/entitlements-3/sequences.tla"), "[guards-12] and so is the file beside it");
        assert.deepEqual(loadBinding(root, "ents").binding.folderFiles, guard.binding.folderFiles, "the binding loaded on its own lists the same");
      },
    );
  });

  it("takes a kept fault naming one of the binding's files, or a file under one", () => {
    const onListed = "--- a/package.json\n+++ b/package.json\n@@ -1 +1 @@\n-{ \"type\": \"module\" }\n+{}\n";
    const onMissing = FAULT.replaceAll("src/ents.mjs", "src/deep/gone.mjs");
    withProject(
      { "guards/entitlements-3/faults/listed.patch": onListed, "guards/entitlements-3/faults/missing.patch": onMissing },
      (root) => {
        const faults = loadGuard(root, "entitlements-3").faults;
        assert.deepEqual(faults.map((fault) => fault.patch.files[0].path), ["src/ents.mjs", "package.json", "src/deep/gone.mjs"]);
      },
    );
  });

  // guards-3, guards-11
  it("takes a kept fault naming a file of the code, as code names it or, where it names none, every copied file but a probe", () => {
    for (const code of ["code: [src]\n", "code: [src/ents.mjs]\n", "code: []\n", "code:\n", ""]) {
      withProject({ [PROBED]: `${BINDING}${code}` }, (root) => {
        assert.deepEqual(loadGuard(root, "entitlements-3").faults.map((fault) => fault.name), ["always-false"], code);
      });
    }
  });

  // guards-3
  it("says which paths are the code the rule depends on", () => {
    const probed = `${BINDING}probes: [src/probe.mjs, guards/bindings/ents/lib/helper.mjs]\ntests: [node]\n`;
    withProject({ [PROBED]: probed, "src/probe.mjs": "x", "src/lib/a.mjs": "x" }, (root) => {
      const { binding } = loadGuard(root, "entitlements-3");
      assert.deepEqual(binding.code, []);
      for (const path of ["src/ents.mjs", "src/lib/a.mjs", "package.json"]) assert.equal(isCode(root, binding, path), true, path);
      for (const path of ["src/probe.mjs", "guards/bindings/ents/lib/helper.mjs", "guards/bindings/ents/binding.mjs", "lib/x.mjs", "src2/a.mjs", "src/node_modules/x.js"]) {
        assert.equal(isCode(root, binding, path), false, path);
      }
    });
    withProject({ [PROBED]: `${probed}code: [src/lib, package.json]\n`, "src/probe.mjs": "x", "src/lib/a.mjs": "x", [`${G}/faults/always-false.patch`]: null }, (root) => {
      const { binding } = loadGuard(root, "entitlements-3");
      assert.deepEqual(binding.code, ["src/lib", "package.json"]);
      for (const path of ["src/lib/a.mjs", "package.json"]) assert.equal(isCode(root, binding, path), true, path);
      for (const path of ["src/ents.mjs", "src/probe.mjs", "src/lib2/a.mjs"]) assert.equal(isCode(root, binding, path), false, path);
    });
    withProject({ [PROBED]: `${BINDING}code: [src]\nprobes: [src/probe.mjs]\ntests: [node]\n`, "src/probe.mjs": "x" }, (root) => {
      const { binding } = loadGuard(root, "entitlements-3");
      assert.equal(isCode(root, binding, "src/probe.mjs"), false, "a probe in a folder code names is no code");
      assert.equal(isCode(root, binding, "src/ents.mjs"), true);
    });
  });

  it("follows links where it holds code to the files a run copies", { skip: process.platform === "win32" }, () => {
    withProject({ [PROBED]: `${BINDING}code: [linked/ents.mjs]\n`, [`${G}/faults/always-false.patch`]: null }, (root) => {
      symlinkSync("src", join(root, "linked"), "dir");
      assert.deepEqual(loadGuard(root, "entitlements-3").binding.code, ["linked/ents.mjs"], "a link into a copied folder reaches it");
    });
    // guards-11: a patch path is compared with files and code by real path.
    const throughLink = FAULT.replaceAll("src/ents.mjs", "linked/ents.mjs");
    withProject({ [PROBED]: `${BINDING}code: [linked/ents.mjs]\n`, [`${G}/faults/through-link.patch`]: throughLink }, (root) => {
      symlinkSync("src", join(root, "linked"), "dir");
      const guard = loadGuard(root, "entitlements-3");
      assert.deepEqual(guard.faults.map((fault) => fault.name), ["always-false", "through-link"], "a patch of the real file and one through the link are both code");
      for (const path of ["src/ents.mjs", "linked/ents.mjs"]) assert.equal(isCode(root, guard.binding, path), true, path);
      for (const path of ["package.json", "src/other.mjs", "linked/other.mjs"]) assert.equal(isCode(root, guard.binding, path), false, path);
    });
    const outside = "--- a/package.json\n+++ b/package.json\n@@ -1 +1 @@\n-{ \"type\": \"module\" }\n+{}\n";
    withProject({ [PROBED]: `${BINDING}code: [linked/ents.mjs]\n`, [`${G}/faults/outside.patch`]: outside }, (root) => {
      symlinkSync("src", join(root, "linked"), "dir");
      assert.equal(
        message(() => loadGuard(root, "entitlements-3")),
        `${G}/faults/outside.patch: package.json is not among the code the rule depends on`,
      );
    });
    withProject({ [PROBED]: `${BINDING}code: [linked]\n` }, (root) => {
      symlinkSync(join(root, "guards", "bindings", "ents"), join(root, "linked"), "dir");
      assert.equal(
        message(() => loadGuard(root, "entitlements-3")),
        `${PROBED}: code: 'linked' is under guards/; a binding's folder is copied by itself and is no code under test`,
      );
    });
    withOutside((outside) => {
      withProject({ [PROBED]: `${BINDING}code: [vendor]\n` }, (root) => {
        symlinkSync(outside, join(root, "vendor"), "dir");
        assert.equal(message(() => loadGuard(root, "entitlements-3")), `${PROBED}: code: 'vendor' leads out of the project`);
      });
    });
  });

  // guards-83
  it("searches the copied files for a sink, each held apart by code, probe, guards/ or apart", { skip: process.platform === "win32" }, () => {
    const sinks = `${BINDING}code: [src/ents.mjs]\nsinks: ['held.has(', 'use =']\n`;
    const said = (path: string, sink: string): string =>
      `sinks: ${path} holds '${sink}' outside the code the rule depends on — list it under code, or under apart`;
    withProject({ [PROBED]: sinks }, (root) => {
      assert.equal(sinkFault(root, loadGuard(root, "entitlements-3").binding), null, "the sink in the code alone");
    });
    withProject({ [PROBED]: sinks, "src/b.mjs": "// held.has(\n", "src/a.mjs": "x; held.has( use =\n" }, (root) => {
      assert.equal(sinkFault(root, loadGuard(root, "entitlements-3").binding), said("src/a.mjs", "held.has("), "the first file, the first sink as listed");
    });
    withProject({ [PROBED]: sinks, "src/a.bin": "\u0000\u00ffuse =\u0000" }, (root) => {
      assert.equal(sinkFault(root, loadGuard(root, "entitlements-3").binding), said("src/a.bin", "use ="), "a file that is no text");
    });
    withProject({ [PROBED]: `${sinks}apart: [src/a.mjs]\n`, "src/a.mjs": "held.has(\n" }, (root) => {
      assert.equal(sinkFault(root, loadGuard(root, "entitlements-3").binding), null, "a path of apart");
    });
    withProject({ [PROBED]: `${sinks}probes: [src/p.mjs]\ntests: [node]\n`, "src/p.mjs": "held.has(\n" }, (root) => {
      assert.equal(sinkFault(root, loadGuard(root, "entitlements-3").binding), null, "a probe");
    });
    withProject({ [PROBED]: sinks }, (root) => {
      symlinkSync(join(root, "guards", "bindings", "ents", "binding.yaml"), join(root, "src", "linked.yaml"));
      assert.equal(sinkFault(root, loadGuard(root, "entitlements-3").binding), null, "a link to a file under guards/");
    });
    // A copied file under a path of apart is held apart by its words, as
    // a path of code holds it, though it links outside apart; a link
    // under guards/ is held apart by where it leads alone.
    withProject({ [PROBED]: `${sinks}apart: [src/tests]\n`, "src/tests/keep.mjs": "", "lib/case.mjs": "held.has(\n" }, (root) => {
      symlinkSync(join(root, "lib", "case.mjs"), join(root, "src", "tests", "case.mjs"));
      assert.equal(sinkFault(root, loadGuard(root, "entitlements-3").binding), null, "a copied path under apart that links out of it");
    });
    // A file whose place cannot be resolved is named, never taken for
    // code: the walk resolves it once, the search for code again.
    withProject({ [PROBED]: sinks, "src/a.mjs": "held.has(\n" }, (root) => {
      const binding = loadGuard(root, "entitlements-3").binding;
      const target = join(root, "src", "a.mjs");
      let seen = 0;
      const real = realpathSync.native;
      mock.method(realpathSync, "native", (path: string) => {
        if (path === target && ++seen > 1) throw Object.assign(new Error(`EIO: i/o error, realpath '${path}'`), { code: "EIO" });
        return real(path);
      });
      try {
        assert.equal(sinkFault(root, binding), `sinks: src/a.mjs: EIO: i/o error, realpath '${target}'`, "[guards-83] the file is named with the system's words");
      } finally {
        mock.restoreAll();
      }
    });
    withProject({ [PROBED]: `${BINDING}code: [src/ents.mjs]\napart: [src/a.mjs]\nsinks: [x]\n`, "src/a.mjs": "x" }, (root) => {
      assert.equal(sinkFault(root, loadGuard(root, "entitlements-3").binding), null);
    });
    withProject({ [PROBED]: `${BINDING}code: [src/ents.mjs]\nsinks: [x]\napart: [src/none.mjs]\n` }, (root) => {
      assert.equal(message(() => loadGuard(root, "entitlements-3")), `${PROBED}: apart: 'src/none.mjs' is not in the project`);
    });
    withProject({ [PROBED]: `${BINDING}code: [src/ents.mjs]\nsinks: [x]\napart: [guards]\n` }, (root) => {
      assert.equal(message(() => loadGuard(root, "entitlements-3")), `${PROBED}: apart: 'guards' is under guards/; a binding's folder is copied by itself and is no code under test`);
    });
    withProject({ [PROBED]: `${BINDING}code: [src/ents.mjs]\nsinks: [x]\napart: [lib]\n`, "lib/a.mjs": "x" }, (root) => {
      assert.equal(message(() => loadGuard(root, "entitlements-3")), `${PROBED}: apart: 'lib' is not among the files a run copies`);
    });
  });

  it("loads a translation without reading what its text means", () => {
    withProject({ "guards/entitlements-3/translations/b.tla": "not TLA+ at all\n" }, (root) => {
      assert.equal(loadGuard(root, "entitlements-3").translations[1].text, "not TLA+ at all\n");
    });
  });
});

describe("guards-1: files: finding guards and bindings", () => {
  it("lists every folder under guards/ other than bindings, in name order, with or without a guard.yaml", () => {
    withProject(
      {
        "guards/billing-12/guard.yaml": GUARD,
        "guards/zz-1/guard.yaml": GUARD,
        "guards/drafts/readme.md": "not a guard",
        "guards/bindings/guard.yaml": "ignored",
        "guards/notes.txt": "x",
      },
      (root) => {
        assert.deepEqual(listGuards(root), ["billing-12", "drafts", "entitlements-3", "zz-1"]);
        assert.equal(message(() => loadGuard(root, "drafts")), "guards/drafts/guard.yaml: not found");
      },
    );
  });

  it("lists nothing where there is no guards folder", () => {
    const root = fixture({ "README.md": "x" });
    try {
      assert.deepEqual(listGuards(root), []);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("loads a binding on its own, noting the bytes of every file in its folder", () => {
    withProject({}, (root) => {
      const { binding } = loadBinding(root, "ents");
      assert.equal(binding.name, "ents");
      assert.equal(binding.module, true);
      assert.deepEqual(Object.keys(binding.events), ["grant", "revoke", "use"]);
      assert.deepEqual(binding.events.use.effect, { ok: parseType("bool", binding.vocabulary) });
      assert.deepEqual(Object.keys(binding.loaded), binding.folderFiles);
      assert.equal(binding.loaded["guards/bindings/ents/binding.yaml"], raw(BINDING));
    });
  });
});
