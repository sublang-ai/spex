<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guard files

The form of the items, the declaration, the guard file and Spex's records, as `spex verify` and `spex approve` read them.
A guard is a test item that `spex verify` carries out, together with the files under `guards/<its ID>/` that say how.
The item is the **guard item**, `guard.yaml` is the **guard file**, and the **rule** is the one behavior item the guard checks.
One guard runs through this file as the worked example: the first guard of Spex itself, `environments-56`, which checks that a spec an install placed in a project keeps its path when a later install brings another package's spec of the same name.
[module-and-faults.md](module-and-faults.md) and [probes.md](probes.md) give the forms Step 5 writes, the first with this guard's module and a kept fault.
Its translations and proofs are not shown: [translation-form.md](translation-form.md) and [proof-form.md](proof-form.md) use a made-up rule in their place, so that no Drafter of this guard reads one.

## Contents

- [Where the files are](#where-the-files-are)
- [The items](#the-items)
- [Types and values](#types-and-values)
- [The declaration: binding.yaml](#the-declaration-bindingyaml)
- [The declaration in TLA+](#the-declaration-in-tla)
- [The guard file: guard.yaml](#the-guard-file-guardyaml)
- [The approval record](#the-approval-record)
- [The check record](#the-check-record)
- [Before the binding has a module](#before-the-binding-has-a-module)

## Where the files are

The root is the top folder of the Git repository, or the current folder where there is none.

| Kept | Where |
| --- | --- |
| The rule and the guard item with its cases | one spec package, `specs/packages/<package>.md` |
| The guard file: its binding, its time limit and each case's steps | `guards/<guard>/guard.yaml` |
| Each translation, a TLA+ file | `guards/<guard>/translations/<name>.tla` |
| Each translation's proof file, a TLA+ file | `guards/<guard>/proofs/<name>_proofs.tla` |
| Each kept fault | `guards/<guard>/faults/<name>.patch` |
| The approval record, written by `spex approve` alone | `guards/<guard>/approval.json` |
| The check record, written by `spex verify` alone | `guards/<guard>/checked.json` |
| A binding's declaration and module | `guards/bindings/<binding>/binding.yaml` and `binding.mjs` |
| The binding's shared review note | `guards/bindings/<binding>/review.md` |
| [The account](account.md) of the behavior around the rule | `guards/bindings/<binding>/account.md`, one for the guards whose rules speak of the same subject |
| A binding's probes | the paths its declaration's `probes` names: in the binding's folder, or among the files a run copies, wherever the project's tests are built from |

- `<guard>` is the ID of the guard item, such as `environments-56`.
- Every folder directly under `guards/` other than `bindings` is a guard. One with no `guard.yaml` is reported as `Cannot be checked — guards/<name>/guard.yaml: not found`, so keep no other folder there.
- A guard's folder holds `guard.yaml`, `translations/`, `proofs/`, `faults/`, `approval.json` and `checked.json` and nothing else. `translations/` holds only `<name>.tla` files, `proofs/` only `<name>_proofs.tla` files and `faults/` only `<name>.patch` files. Any other entry is an error, a `.DS_Store` file aside.
- A proof file's `<name>` is the name of one of the guard's translations. One for no translation is an error: `guards/<guard>/proofs/<name>_proofs.tla: no translation <name>; a proof file is named after the translation it proves`.
- A binding's folder holds `binding.yaml`. It may lack `binding.mjs`: until Step 5 of the skill ([Before the binding has a module](#before-the-binding-has-a-module)), and for good where the binding has probes alone ([The probes](probes.md)). No file of the binding's folder is approved: `spex verify` checks the binding on every run.
- A name of a guard, binding or kept fault is letters, digits, `.`, `_` and `-`, starting with a letter or digit. A translation's name is narrower ([A translation](translation-form.md#a-translation)).
- The two YAML files hold `format: 1`. A key this file does not name is an error.
- The translations, their proof files and the kept faults are read in name order. The first translation in name order is the one whose model is checked and against which the code is validated, and the one every other translation is proved to agree with.

## The items

A spec package is one Markdown file with the sections `Intent`, `External Behavior`, optionally `Internal Behavior`, and `Verification`, in that order.
An item is a heading whose text is its ID, `<package>-<N>`, followed by one GEARS statement:

```text
[Where <fixed conditions>] [While <state>] [When <trigger>] <subject> shall <behavior>.
```

| Item | Where | Holds |
| --- | --- | --- |
| The rule, a behavior item | `External Behavior` or `Internal Behavior` | One requirement, with the system as its subject |
| The guard item | `Verification`, same file | A test item that says what `spex verify` shall find, cites the rule and no other behavior item of that file, and lists the cases |

A citation is a link to the item's heading with the ID as its text: `[[environments-55](#environments-55)]`.
An approval covers the guard item, the rule and every item either of them cites, one step away, and nothing else: the person approves the rule and the cases.
Where the project uses `spex lint`, run it after you write the items.

**The rule is one requirement.**
Where the behavior to guard is one clause of a longer item, split that item first: move the clause into an item of its own and have the old item cite it.
In the example the rule was one clause of the item that says how an install places a spec; it became `environments-55`.

**The code says what each event gives.**
A translation holds, beside the rule, a model: what the code does at each event, as far as the rule depends on it.
The Drafters read it from the code the declaration names under `code`, so the items need not say what each event gives: the rule says what is required, and the cases what the person means by it.
The example's rule cites `environments-41`, the item that says how an install places a spec, because the rule speaks of a copy that item places.

**A case** is one entry of the guard item's list:

```text
- permitted — <label>: <the case in plain words>;
- forbidden — <label>: <the case in plain words>.
```

- The entry is a list item with no indent, marked `-`, `*` or `+`, that starts `permitted — ` or `forbidden — `: the dash is an em dash, U+2014, with one space either side.
- In specs written in Chinese, `允许` may stand for `permitted` and `禁止` for `forbidden`, with Chinese punctuation: `- 允许 — <标签>：<用例>；`. The kind is the same, and reports print it in the English word.
- Any other list item is no case and is passed over, with one exception. A list item, indented or numbered ones included, that starts with the word `permitted` or `forbidden` in any letter case, or with `允许` or `禁止` and no Chinese character next, and is not written as above is an error, so that nothing a reader takes for a case goes unchecked. `- Forbidden - a second taker gets the lock: …`, with a capital and a hyphen, is such an entry.
- The label runs from the dash to the first colon: `:`, or in an entry written with `允许` or `禁止` the first of `:` and `：`. It is the case's name everywhere else, so keep it short, and give no two cases of one item the same label.
- The rest, to the end of the entry, is the case in plain words: what happens, in order, and what is seen. One `;` or `.` at its end is dropped, and in an entry written with `允许` or `禁止` one `；` or `。` as well.
- An item has at least one permitted and one forbidden case.
- Write for someone who reads only the specs. A name the behavior's users know, such as a package's, is plain words.
- Use a term such as model, translation, proof, TLC or TLA+ in an item only if it names something the project's own users know. For example, in Spex the `model` part of a check record names the proof system version that accepted the proofs. Never refer to this guard's own model, translations or proofs.
- Leave out how this guard checks the rule. Keep the binding's event names, params and value notation out of the items. In the install example, the case says which packages the person selects. The step with `event: install` belongs in `guard.yaml`.
- A change to a case's words changes the guard item, so it needs approval again.

The example's two items, in `specs/packages/environments.md`:

```markdown
## External Behavior

#### environments-55

While a package's copy stands at `specs/packages/<pkg>.md` [[environments-41](#environments-41)], with that package still selected and its release still providing the spec, when an install runs in a project's environment, the package manager shall leave that copy in place as that package's and report exactly the other selected packages whose releases provide a `<pkg>` spec as blocked at that path ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

## Verification

#### environments-56

When `spex verify` checks installs into a project in which several packages provide a spec of one name, it shall find that the code keeps the rule that a standing copy keeps its path [[environments-55](#environments-55)] at every step it tries, reading the rule by these cases:

- permitted — a later arrival is blocked: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, both releases providing a `kit` spec; `zeta/kit`'s copy still stands and `acme/kit` alone is reported blocked;
- forbidden — a later arrival takes the path: the same two installs, ending with `acme/kit`'s copy standing and `zeta/kit` reported blocked;
- forbidden — the standing package is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and both packages reported blocked;
- forbidden — a package not selected is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and `acme/kit` and `mid/kit` reported blocked;
- permitted — a copy no longer selected leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` alone, each release providing a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked;
- permitted — a copy no longer provided leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, when only `acme/kit`'s release still provides a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked.
```

`environments-55` is the rule and `environments-56` the guard item, so the guard is `environments-56`.
Its first case shows the rule at work; its second, third and fourth are what must never happen; the last two mark where the rule stops applying.

## Types and values

A type is written as text in the declaration.

| Type | Its values | Written in YAML or JSON as |
| --- | --- | --- |
| `bool` | true and false | a boolean |
| `<a>..<b>` | the whole numbers from `a` to `b`, both included; either may be negative, and neither beyond 2147483647 either side of zero | a whole number in the range |
| the name of a `values` set, such as `package` | any values of that set; TLC searches with its declared values | one of its declared values |
| `set of <values name>`, `set of <a>..<b>` | every set of those | a list without repeats, in any order |
| `<type>?` | the type's values and the missing value | the value, or `null` |

- `?` is written once, at the end: `set of package?` is a set that may be missing.
- There is no `int` word, no map, no set of sets and no set of `bool`.
- Give an effect field room for what broken code could return. A returned value outside its declared type is a failing binding and never a violation, so a kept fault that drives a balance declared `0..100` to -1 cannot be caught. A probe's record with such a value is refused, so declare a range wide enough for what the tests record.
- Values are written this way in a step's params and effects, in what the module is given and returns, and in a probe's lines. A step and the module speak only in declared values; a probe's line may hold any value of a set ([The probes](probes.md)).
- The name of a `values` set, a param or an effect field is a lowercase letter, then letters and digits. A param is not named `event`.
- An event's name is a letter, then letters, digits and `_`.
- A declared value is a string of printable ASCII, not empty, with no space at either end, and none of `none`, `true` and `false`. A value belongs to one set and is listed once.
- A `values` set is none of `bool`, `set` and `of`. In TLA+ a set `xyz` takes the names `Xyz`, `XyzSets`, `XyzNotMissing` and, where it has an order, `XyzBefore`, `XyzFirst`, `XyzBeforeIrreflexive`, `XyzBeforeTransitive` and `XyzBeforeTotal` ([The declaration in TLA+](#the-declaration-in-tla)). None of them may be a name TLA+, its tools or Spex's generated files already use, such as `Events`, `Start`, `Nat` or `Init`: `values: 'init' cannot name a values set: the declaration in TLA+ would define Init, which is taken`.

## The declaration: binding.yaml

The example's declaration, `guards/bindings/installs/binding.yaml`, without its header comment:

```yaml
format: 1
values:
  # Any package `<org>/<pkg>`; TLC searches with these three. Packages
  # claim a path in order of <org>, then of <pkg>, each compared as
  # text: the declaration in TLA+ gives that order as PackageBefore,
  # and the first of some packages as PackageFirst.
  package:
    declared: [acme/kit, mid/kit, zeta/kit]
    order: { parts: "/" }
events:
  # One install. `selected`: the packages the lock holds. `providing`:
  # the packages whose release provides a `kit` spec. Listing a package
  # that is not selected changes nothing.
  install:
    params: { selected: set of package, providing: set of package }
    # `standing`: whose copy stands at specs/packages/kit.md afterwards.
    # `blocked`: the packages the install reported blocked.
    effect: { standing: package?, blocked: set of package }
files:
  - src
  - tsconfig.json
  - package.json
# The code the rule depends on: the install's placement of specs, the
# marker a placed copy opens with, the placement record and the file
# helpers they read and write through (review.md).
code:
  - src/lib/environment/exports.ts
  - src/lib/environment/marker.ts
  - src/lib/environment/placed-record.ts
  - src/lib/files.ts
commands:
  # The library's TypeScript build, into dist of the copy.
  - [node, node_modules/typescript/bin/tsc, -p, tsconfig.json]
# The function that gives the path of a placed spec, by which every
# placement reaches it, and the function by which a copy leaves, at
# that path or at the path a previous record names (review.md).
sinks: [placedSpecPath, "removeUnchanged("]
```

| Key | Holds |
| --- | --- |
| `values` | Named sets of values, each a mapping of `declared` and, where the set is ordered, `order`. May be left out |
| `events` | What the binding can cause, and what it can observe of each. At least one event. `params` are its named inputs and `effect` the named fields observed of it, each with a type. Either may be left out |
| `files` | The project files a run copies. Paths that exist in the project, from the root, written with `/`, each listed once and with no `node_modules` or `.git` part. None is `guards` or under it, by name or through a link: the binding's folder is copied by itself and is no code under test. A path that leads out of the project, links followed, is refused: `files: '<path>' leads out of the project`. A folder is copied whole, without any entry named `node_modules`, `.git` or `.DS_Store` |
| `code` | The code the rule depends on: a list of paths, each a file or folder that is an entry of `files` or under one, written as an entry of `files` is. If `code` is omitted or empty, use every file of `files`. Always exclude probes, even under named folders. A kept fault changes only these files, and a change to one of them can leave the guard to be brought in step ([The check record](#the-check-record)). A path that is not copied is refused: `code: '<path>' is not among the files a run copies` |
| `commands` | Run in the copy, in order, to build it. Each a list of words, the program first, run without a shell with the copy as working folder. A first word of `node` runs the Node that runs `spex`. A non-zero exit is a failing binding. Each is stopped after `limits.seconds` seconds, which is a timeout. May be left out |
| `probes` | Each probe: a file holding code that writes a line or works out what one holds, as a helper the tests call to cause an event and record it does, compiled or loaded only in tests. A list of one path or more, from the root, written with `/`, each a file in the binding's folder or among `files`. A path that leads out of the project, links followed, is refused: `probes: '<path>' leads out of the project`. Stands with `tests`, or is left out ([The probes](probes.md)) |
| `tests` | The command that runs the project's tests with the probes on, written as an entry of `commands` is. Stands with `probes`, or is left out |
| `sinks` | Each **sink**: a text by which the project's code reaches the effect the rule guards, such as the call that performs it. A list of one string or more, each of printable ASCII characters with no space at either end. May be left out |
| `apart` | The files that may hold a sink though they are no code the rule depends on, such as a test of the sink. A list of paths, each written as a path of `code` is. It exempts them from the search for sinks and from nothing else. Stands only with `sinks` |

**A `values` set** is any set of values: the translations and their proofs speak of it for any values.
`declared` lists a few of them, the **declared values**, which TLC searches with, and in which a case's steps and the module speak.
`order` is given where the items rely on an order among the set's values, and left out where they do not:

| `order` | Of any two values, `a` comes before `b` when |
| --- | --- |
| `text` | `a` comes before `b` compared as text, character by character |
| `{ parts: "<separator>" }` | split at every `<separator>`, `a`'s part comes before `b`'s, compared as text, at the first place their parts differ; or, where every part of the one with fewer parts is the same as the other's at its place, `a` has fewer parts |

- Text is compared by UTF-16 code unit, so `acme-x` comes before `acme/kit`: `-` comes before `/`. `{ parts: "/" }` puts `acme/kit` before `acme-x/kit`, and `text` puts them the other way.
- The separator is one or more printable ASCII characters.
- The declared values are listed in the set's order.

Some refusals, each after `guards/bindings/<binding>/binding.yaml: `:

| Written | Said as |
| --- | --- |
| a set as a list, `user: [ann, bob, cy]` | `values user: a set is written as a mapping, not a list: declared: [<the declared values>], with order: text or order: { parts: "<separator>" } where the set is ordered` |
| declared values out of their order, `declared: [bob, ann, cy]` with `order: text` | `values user: 'bob' is listed before 'ann', which comes first in the order text; list the declared values in that order` |
| an empty separator, `order: { parts: "" }` | `values user: order: parts must be one or more printable ASCII characters, found ""` |
| a probe outside the copied files, `probes: [tools/probe.mjs]` | `probes: 'tools/probe.mjs' is not copied: list it under files, or keep it in the binding's folder` |
| `probes` without `tests` | `probes: a binding with probes names the command that runs the project's tests with them on, as tests: [<program>, <word>, …]` |
| `tests` without `probes` | `tests: a binding with a test command names each probe, as probes: [<path>, …]` |

Say in a comment beside each set, param and effect field what it means, in the items' words or the code's, as someone using the behavior would.
Never use a field comment to say what the code does in a disputed case or which answer is right.
Say in a comment what a set's order means, where it has one.
The Drafters get `values` and `events` with these comments and the whole declared code. A name alone can be read in more than one way.

**Keep the declared values few.**
TLC tries every event with every combination of its params' declared values, in every state the model reaches, and compares the translations on every declared effect of each.
The code is then validated on every one of those steps.
The example's three packages give 8 sets for `selected` and 8 for `providing`, so 64 installs to try in each state, each with 32 declared effects; a fourth package would make it 256 installs with 80.
Two or three values of each set reach the cases that matter.
The proofs cover every other value: where one is not accepted because the statement it proves is false at values TLC did not search, declare more values so that TLC finds where, as Step 6 of the skill says.
Adding or removing declared values leaves the declaration in TLA+ as it was, so the translations need not be drafted again for it.
Any other change to `values` or `events` changes the declaration the Drafters were given: draft the translations again.

**The copy.**
Every run tests a copy outside the project: the `files` and the binding's folder, at the paths they have in the project, the probes among them, links followed only inside the project, each file and folder keeping its mode, the folders above a declared file too.
The copy uses the project's installed dependencies: wherever the project holds a `node_modules` folder, at the root, in a folder above a copied path or in a copied folder, the copy has a link to it at the same place.
`files` must therefore name the project files behind everything the module or the tests load, directly or through another file.
Where the code is built, `files` names the sources and what the build reads, `commands` build them in the copy, and the module imports what that build wrote there.
Before the first driver run, declare the build commands. If the binding imports `dist`, check that a clean copy builds that path and loads it.
Use `commands` only to build from the copy's sources and `tests` to run the project's tests with probes.
Builds and tests can create fresh outputs and fixtures.
Never use a command or the module to rewrite copied project inputs or undo a kept fault.
Never name built output in `files`: the run would test the last build and not the code, and a kept fault in a source would change nothing the module loads.
Never name `guards` or a path under it either: that is an error when the guard loads.

**The sinks.**
Where `sinks` is given, `spex verify` searches every file a run copies under `files`, byte for byte, comments, strings and files that are no text among them, for each sink.
It searches no other file. A writer outside `files` goes unseen, as does one that reaches the effect through other text, such as a library that builds the statement itself.
A file of the code the rule depends on, a probe, a file under `guards/` and a file under a path of `apart` may hold one.
Any other file that holds one leaves the guard one that cannot be checked: `binding.yaml: sinks: <path> holds '<sink>' outside the code the rule depends on — list it under code, or under apart`.
List the file under `code` where the rule depends on it, which only widens what is guarded.
List it under `apart` only where it is a test of the sink, and say why in the binding's review note.
Never drop a sink to settle the error.
Place a probe at the sink where one fits, so that each caller a test runs is observed.
`spex approve` reads `sinks` and `apart` without searching.

A run that loads a project file from outside the copy is `Inconclusive` and names the file.
This is seen for files resolved in the main thread of the copy's process, by `import`, `require` or `import.meta.resolve`.
What a worker thread, a process the code starts, or the test command loads is not seen: where the code or the tests use any of them, check yourself that they read the copy alone.

## The declaration in TLA+

The **declaration in TLA+** is the file `Declaration.tla` that Spex generates from `binding.yaml`.
Every translation is written over it, and every proof rests on it.
Spex generates it on every run and keeps it nowhere in the project, and the same declaration always gives the same text.
It holds no declared value: each set is a constant that holds any values, and its order a constant too, with assumptions that make it a strict and total order.
Each run of TLC gives the sets their declared values and each order the one they are listed in.

To give it to the Drafters, run `spex guard bundle <guard> <folder>`, with a new or empty folder outside the project.
The run needs no Java and no translation.
It writes the file at `<folder>/Declaration.tla`, beside the Drafters' other inputs.
Never write the file by hand.
For the example's declaration it is:

```tla
---- MODULE Declaration ----
\* Generated by Spex from guards/bindings/installs/binding.yaml. Do not edit.
EXTENDS Integers, FiniteSets, Sequences

\* The value of a field of a type `T?` that holds nothing.
CONSTANT Missing

\* values.package: any set of values, with the order the binding declares,
\* and the member of a nonempty finite set of them that comes first in it.
CONSTANT Package, PackageBefore(_, _)
ASSUME PackageNotMissing == Missing \notin Package
ASSUME PackageBeforeIrreflexive == \A x \in Package : ~PackageBefore(x, x)
ASSUME PackageBeforeTransitive ==
  \A x, y, z \in Package : PackageBefore(x, y) /\ PackageBefore(y, z) => PackageBefore(x, z)
ASSUME PackageBeforeTotal ==
  \A x, y \in Package : x # y => PackageBefore(x, y) \/ PackageBefore(y, x)
PackageSets == {S \in SUBSET Package : IsFiniteSet(S)}
PackageFirst(S) == CHOOSE x \in S : \A y \in S : x # y => PackageBefore(x, y)

\* Every event with its params: a record whose field `event` names it.
Events ==
  [event : {"install"}, selected : PackageSets, providing : PackageSets]

\* Every effect the event `e` is declared to give.
Effects(e) ==
  CASE e.event = "install" -> [standing : (Package \cup {Missing}), blocked : PackageSets]
====
```

A set without an order has none of the `Before` and `First` lines:

```tla
\* values.xyz: any set of values, in no order the binding declares.
CONSTANT Xyz
ASSUME XyzNotMissing == Missing \notin Xyz
XyzSets == {S \in SUBSET Xyz : IsFiniteSet(S)}
```

[What the declaration in TLA+ defines](translation-form.md#what-the-declaration-in-tla-defines) says what each of its names is.

## The guard file: guard.yaml

The example's guard file, `guards/environments-56/guard.yaml`, without its header comment:

```yaml
format: 1
binding: installs
limits: { seconds: 300 }
cases:
  - case: a later arrival is blocked
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: zeta/kit, blocked: [acme/kit] }
  - case: a later arrival takes the path
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: acme/kit, blocked: [zeta/kit] }
  - case: the standing package is reported blocked
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: zeta/kit, blocked: [acme/kit, zeta/kit] }
  - case: a package not selected is reported blocked
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: zeta/kit, blocked: [acme/kit, mid/kit] }
  - case: a copy no longer selected leaves
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: acme/kit, blocked: [] }
  - case: a copy no longer provided leaves
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit] }
        effect: { standing: acme/kit, blocked: [] }
```

| Key | Holds |
| --- | --- |
| `binding` | the name of a folder under `guards/bindings/` |
| `limits` | `seconds` alone: the time limit in seconds, a whole number from 1 to 2147483, for each run of a tool (TLC, TLC's parser or the proof system), each of the binding's commands, the process that causes events on a copy and the test command, each separately |
| `cases` | one entry for each case of the guard item, with `case`, its label, and `steps` |
| a step | `event`, `params` with a value for every param of the event, and `effect` with a value for each effect field the case speaks of; `effect` may be left out |

A **step** is one event with its params and an effect.
A case states an effect, the model gives one, the rule judges one, and a run observes one on the code.

- `case` is the label exactly as the item writes it, character for character. A case's kind is read from the item and never written here.
- Every case of the item has one entry and every entry names a case of the item. A case with no entry, an entry for no case, and a label entered twice are each an error that names the label, and the guard is `Cannot be checked`.
- The entries may stand in any order; the report and `spex approve` print the cases in the item's order.
- `limits.seconds` is required, and there is nothing else to set: a run draws nothing at random, and the same files, code and versions give the same run where the code gives the same records, through the module and in the project's tests, and those tests end the same way, unless a tool reaches the time limit.
- A case has at least one step. A forbidden case's last step is the one that must never happen, and the rule must apply at it.
- A step states only what the case's words speak of: the example's `providing` lists only the packages its cases name.
- An effect field a step leaves out is not compared: a permitted case's step may then give any value of it, and a forbidden case's last step forbids every declared effect that agrees with the fields it does state.
- At the time limit the run of the tool, the command or the copy's process is stopped, and every process it started with it. That is a timeout.
- A process a command starts is stopped when that command ends: never start one in `commands` for later. Start and end what the module's sequences need in its `start` and `stop`, and what the tests need in their own setup and teardown.
- A process that has left the group of the one that started it, by starting a session of its own, is not stopped on macOS, at the time limit or at any other time. On Linux it is stopped only while an entry of its environment holds the path of the copy's own fresh folder, as the temp-folder variables it is given do. Where the code or a test starts one, end it in the module's `stop` or the tests' teardown, and after a timeout check that none is left.

**Choosing the limit.**
Give `limits.seconds` room for the slowest of them: the build, one run of TLC, the proof system on one proof file, the process that causes every step of the model on the copy, or the test command.
A model that reaches no end of states is never done at any limit: correct the translation, not the limit.

## The approval record

`spex approve <guard>` writes `guards/<guard>/approval.json`: one digest for each item the person approves, the guard item with its cases, the rule, and every item either cites, one step away.
Nothing else is in the record.
Changing only the guard file, translations, proof files, kept faults, binding or probes needs no new approval.
Run `spex verify <guard>` to check the change.
A record an earlier version wrote may also hold digests of files: they are ignored.

Show the person the whole inputs yourself before any delegated approval. The command does not ask for confirmation.
At a first approval, where the last record cannot be read, and with `--full`, `spex approve` prints the whole review: the guard item's statement, the rule's statement, then each case with its kind, plain words and steps from the guard file.
Under `Also recorded, not printed here:` it then names every other item of the record, one to a line, and prints nothing there where the two items cite no other item.
Otherwise it prints only what changed since the last approval: each changed item marked against its earlier wording from the repository's own Git history (`[-gone-]`, `{+added+}`) where that wording is found and its words differ, a gone item whose earlier wording is not found only as `earlier wording unavailable`, each unchanged item by its file, and, where the guard item changed or was added, every case with its steps, else that the cases' steps are not an approved input and not compared; or one line that nothing changed.
That review never replaces showing the person every input in full yourself.
It checks each translation's form on its text first, and needs neither Java, nor TLC, nor the proof system.
Where nothing changed since the last approval and the record's file holds the bytes it would write, it leaves the record as it is and says so.
Never write or edit the record by hand.
`spex verify` names each item that has changed, been added or gone since, and the guard does not pass until it is approved again.
A record that cannot be read as written, as after a merge conflict, leaves the guard `not approved — <path>: <cause>`; `spex approve` says so and replaces it.
A case's steps are not approved, and no tool checks that they say what its plain words say: show the person the steps with the words; a change to them shows in the diff of `guard.yaml`.

## The check record

`spex verify` writes `guards/<guard>/checked.json` after it checks the guard: what the tools last established of it, by the content they read.
Commit it with the guard and each revision.

```json
{
  "code": {
    "sha256": "<64 hex digits>"
  },
  "faults": {
    "sha256": "<64 hex digits>"
  },
  "format": 2,
  "model": {
    "proofs": "<the proof system's version>",
    "sha256": "<64 hex digits>",
    "spex": "<Spex's version>",
    "tlc": "<TLC's version>"
  }
}
```

- `model.sha256` is the digest of the guard's model files: each approved item, digested as the approval record digests it, `guard.yaml`, the binding's `binding.yaml`, and each file of `translations/` and `proofs/`. The part is written where the cases hold under every translation, the translations agree or there is one, TLC checked the model and found the rule kept and applying at some step, and the proofs were accepted.
- `code.sha256` is the digest of the files of the code the rule depends on, `code` in the declaration. The part is written where the guard passes.
- `faults.sha256` is the digest of the kept faults' inputs: the model and code digests, each file of the binding's folder, each probe and each kept fault. The part is written where every kept fault was tried and caught and the kept faults reproduced every forbidden case, and the `code` part is written anew. It is kept where the kept faults were taken from the record, and otherwise dropped.
- Any part may be absent. The record holds no time, machine or revision, and is written only where its bytes change.

Where a readable record's `model` part matches the current model digest, `spex verify` does not run the model check and the proofs again, and says `Not run again: the model check and the proofs, as the check record holds them.`
Where it holds the model and not the code, the code changed and the model did not: where the checks then fall short, the guard may need bringing in step ([SKILL.md](../SKILL.md#bringing-a-guard-in-step)).
Where the model, the code, the binding's folder, the probes and the kept faults are all as the `faults` part holds them, it tries no kept fault, takes from the record that each was caught, and says `Not run again: the kept faults, as the check record holds them.`
After changing a test or a helper outside the recorded digests, run `spex verify --full <guard>` so that the kept faults are tried afresh.
`spex verify --full` takes nothing from any record.
Never write or edit the record by hand.
A record that cannot be read, as after a merge conflict, counts as none.
Resolve any input conflicts first.
Follow Step 1 to inspect and check the affected guards by name in the working folder, then follow [the check record instructions](results.md#the-check-record) for what Spex writes.

## Before the binding has a module

`spex verify` loads a guard whose binding has no module and no probes yet, so the translations can be drafted, compared and checked by TLC before Step 5 of the skill.
For a new binding, until Step 5:

- the binding's folder holds `binding.yaml` alone, with `values`, `events`, `files` and, where it narrows them, `code`, and no `commands`, `probes` or `tests`;
- the guard's folder holds `guard.yaml` and `translations/`, and no kept fault. Its `proofs/` comes in Step 6.

Before the first translation is saved, the guard `Cannot be checked` for having none, and `spex guard bundle` writes the declaration in TLA+ for the Drafters ([The declaration in TLA+](#the-declaration-in-tla)).

With these the report's `Cases, without the code`, `Translations against each other`, `On the model` and `Proofs` lines are complete, and nothing of the project runs.
Its `On the code` line reads `not validated`, with the cause where the checks before it fell short, and its result is `Inconclusive`: with `the translations differ` while they do, and with `a failing binding: no binding.mjs and no tests` once they agree and the model is checked.
While a proof file is missing, the `Proofs` line reads `not accepted — guards/<guard>/proofs/<name>_proofs.tla: not found — every translation needs its proofs`.
The block ends `Does not pass`.
Step 5 adds the module, probes or both, the binding review note, `commands`, `probes` and `tests` where there are probes, and a kept fault for every forbidden case.
