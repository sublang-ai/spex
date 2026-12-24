<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guard files

The form of every item and file a guard is made of, as `spex verify` and `spex approve` read them.
A guard is a test item that `spex verify` carries out, together with the files under `guards/<its ID>/` that say how.
The item is the **guard item**, `guard.yaml` is the **guard file**, and the **rule** is the one behavior item the guard checks.
One guard runs through this file as the worked example: the first guard of Spex itself, `environments-56`, which checks that a spec an install placed in a project keeps its path when a later install brings another package's spec of the same name.
Its translations and proofs are not shown: [A translation](#a-translation) and [The proofs](#the-proofs) use a made-up rule in their place, so that no Drafter of this guard reads one.

## Contents

- [Where the files are](#where-the-files-are)
- [The items](#the-items)
- [Types and values](#types-and-values)
- [The declaration: binding.yaml](#the-declaration-bindingyaml)
- [The declaration in TLA+](#the-declaration-in-tla)
- [The guard file: guard.yaml](#the-guard-file-guardyaml)
- [A translation](#a-translation)
- [The proofs](#the-proofs)
- [The module: binding.mjs](#the-module-bindingmjs)
- [The probes](#the-probes)
- [Kept faults](#kept-faults)
- [The binding's review note](#the-bindings-review-note)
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
| A binding's probes | the paths its declaration's `probes` names: in the binding's folder, or among the files a run copies, wherever the project's tests are built from |

- `<guard>` is the ID of the guard item, such as `environments-56`.
- Every folder directly under `guards/` other than `bindings` is a guard. One with no `guard.yaml` is reported as `Cannot be checked — guards/<name>/guard.yaml: not found`, so keep no other folder there.
- A guard's folder holds `guard.yaml`, `translations/`, `proofs/`, `faults/`, `approval.json` and `checked.json` and nothing else. `translations/` holds only `<name>.tla` files, `proofs/` only `<name>_proofs.tla` files and `faults/` only `<name>.patch` files. Any other entry is an error, a `.DS_Store` file aside.
- A proof file's `<name>` is the name of one of the guard's translations. One for no translation is an error: `guards/<guard>/proofs/<name>_proofs.tla: no translation <name>; a proof file is named after the translation it proves`.
- A binding's folder holds `binding.yaml`. It may lack `binding.mjs`: until Step 5 of the skill ([Before the binding has a module](#before-the-binding-has-a-module)), and for good where the binding has probes alone ([The probes](#the-probes)). No file of the binding's folder is approved: `spex verify` checks the binding on every run.
- A name of a guard, binding or kept fault is letters, digits, `.`, `_` and `-`, starting with a letter or digit. A translation's name is narrower ([A translation](#a-translation)).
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
- Values are written this way in a step's params and effects, in what the module is given and returns, and in a probe's lines. A step and the module speak only in declared values; a probe's line may hold any value of a set ([The probes](#the-probes)).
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
```

| Key | Holds |
| --- | --- |
| `values` | Named sets of values, each a mapping of `declared` and, where the set is ordered, `order`. May be left out |
| `events` | What the binding can cause, and what it can observe of each. At least one event. `params` are its named inputs and `effect` the named fields observed of it, each with a type. Either may be left out |
| `files` | The project files a run copies. Paths that exist in the project, from the root, written with `/`, each listed once and with no `node_modules` or `.git` part. None is `guards` or under it, by name or through a link: the binding's folder is copied by itself and is no code under test. A path that leads out of the project, links followed, is refused: `files: '<path>' leads out of the project`. A folder is copied whole, without any entry named `node_modules`, `.git` or `.DS_Store` |
| `code` | The code the rule depends on: a list of paths, each a file or folder that is an entry of `files` or under one, written as an entry of `files` is. If `code` is omitted or empty, use every file of `files`. Always exclude probes, even under named folders. A kept fault changes only these files, and `spex verify` asks for the guard to be brought in step where one of them changes and its model does not ([The check record](#the-check-record)). A path that is not copied is refused: `code: '<path>' is not among the files a run copies` |
| `commands` | Run in the copy, in order, to build it. Each a list of words, the program first, run without a shell with the copy as working folder. A first word of `node` runs the Node that runs `spex`. A non-zero exit is a failing binding. Each is stopped after `limits.seconds` seconds, which is a timeout. May be left out |
| `probes` | Each probe: a file holding code that writes a line or works out what one holds, as a helper the tests call to cause an event and record it does, compiled or loaded only in tests. A list of one path or more, from the root, written with `/`, each a file in the binding's folder or among `files`. A path that leads out of the project, links followed, is refused: `probes: '<path>' leads out of the project`. Stands with `tests`, or is left out ([The probes](#the-probes)) |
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

[What the declaration in TLA+ defines](#what-the-declaration-in-tla-defines) says what each of its names is.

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
- A process a command starts is stopped when that command ends: start what a sequence needs in the module's `start`, never in `commands`.
- A process that has left the group of the one that started it, by starting a session of its own, is not stopped on macOS, at the time limit or at any other time. On Linux it is stopped only while an entry of its environment holds the path of the copy's own fresh folder, as the temp-folder variables it is given do. Where the code starts one, end it in the module's `stop`, and after a timeout check that none is left.

**Choosing the limit.**
Give `limits.seconds` room for the slowest of them: the build, one run of TLC, the proof system on one proof file, the process that causes every step of the model on the copy, or the test command.
A model that reaches no end of states is never done at any limit: correct the translation, not the limit.

## A translation

A translation is one TLA+ file, `guards/<guard>/translations/<name>.tla`, drafted from the guard's items and the code the rule depends on.
It holds two things:

- the **rule**, clause by clause as its item reads;
- the **model**: what the code does at each event, as far as the rule depends on it, as a start and, for each legal event, one effect and the state after it.

It is written over the **declaration in TLA+**, the file `Declaration.tla` that Spex generates from the binding's declaration.
TLC, the model checker of the TLA+ tools, reads the file as it stands and checks it at the few values the declaration lists.
The TLA+ proof system then proves what Spex states of it for any values, so the file must hold for any values of each set, not only for the listed ones.

The example in this section is not the worked guard's.
This section is what a Drafter is given, and a Drafter must never read a translation of the items it drafts from, so this file shows no translation of its worked guard.
The example here is a made-up rule on a made-up binding: a lock that one user holds while others wait.

### What the declaration in TLA+ defines

The made-up binding's declaration:

```yaml
format: 1
values:
  # The users of the lock. Waiting users are served in the order of
  # their names, compared as text: the declaration in TLA+ gives that
  # order as UserBefore, and the first of some users as UserFirst.
  user:
    declared: [ann, bob, cy]
    order: text
events:
  # `who` asks for the lock.
  take:
    params: { who: user }
    # `granted`: whether `who` got the lock.
    # `holder`: who holds the lock afterwards, if anyone.
    # `waiting`: the users who wait for it afterwards.
    effect: { granted: bool, holder: user?, waiting: set of user }
  # `who` gives the lock up.
  leave:
    params: { who: user }
    # `holder`: who holds the lock afterwards, if anyone.
    # `queue`: how many users still wait.
    effect: { holder: user?, queue: 0..2 }
  # The lock is made new: nobody holds it and nobody waits.
  reset: {}
files:
  - src
```

Its declaration in TLA+:

```tla
---- MODULE Declaration ----
\* Generated by Spex from guards/bindings/lock/binding.yaml. Do not edit.
EXTENDS Integers, FiniteSets, Sequences

\* The value of a field of a type `T?` that holds nothing.
CONSTANT Missing

\* values.user: any set of values, with the order the binding declares,
\* and the member of a nonempty finite set of them that comes first in it.
CONSTANT User, UserBefore(_, _)
ASSUME UserNotMissing == Missing \notin User
ASSUME UserBeforeIrreflexive == \A x \in User : ~UserBefore(x, x)
ASSUME UserBeforeTransitive ==
  \A x, y, z \in User : UserBefore(x, y) /\ UserBefore(y, z) => UserBefore(x, z)
ASSUME UserBeforeTotal ==
  \A x, y \in User : x # y => UserBefore(x, y) \/ UserBefore(y, x)
UserSets == {S \in SUBSET User : IsFiniteSet(S)}
UserFirst(S) == CHOOSE x \in S : \A y \in S : x # y => UserBefore(x, y)

\* Every event with its params: a record whose field `event` names it.
Events ==
  [event : {"take"}, who : User]
  \cup
  [event : {"leave"}, who : User]
  \cup
  [event : {"reset"}]

\* Every effect the event `e` is declared to give.
Effects(e) ==
  CASE e.event = "take" -> [granted : BOOLEAN, holder : (User \cup {Missing}), waiting : UserSets]
    [] e.event = "leave" -> [holder : (User \cup {Missing}), queue : (0..2)]
    [] e.event = "reset" -> {<<>>}
====
```

| Name | Is |
| --- | --- |
| `Missing` | the value of a field of a type `T?` that holds nothing. `Missing = x` is FALSE for every other value `x`, and `Missing \in S` is FALSE for a set `S` of strings or of whole numbers, both without an error. A test of `Missing` against `SUBSET` of a set is an error. To say that an optional truth value or number is present, write membership in its type, as `f.flag \in BOOLEAN`: a proof cannot use that `Missing` differs from `TRUE`, `FALSE` or a number. Nor can a proof use that a string written out, as `"done"`, differs from `Missing` or belongs to a `values` set: the proofs speak of any set, and of such a string they know only which strings it equals |
| `Xyz`, for a `values` set `xyz` | any set of values, which holds no `Missing`. TLC gives it the declared values, as strings; the proofs speak of any set |
| `XyzBefore(x, y)`, for a set with an order | that `x` comes before `y` in the order the binding declares. It is assumed strict and total on `Xyz`, and nothing more |
| `XyzFirst(S)`, for a set with an order | the member of a nonempty finite set `S` of those values that comes first in that order |
| `XyzSets` | every finite set of values of `Xyz` |
| `Events` | every event with its params. An event is a record: `e.event` is its name, a string, and `e.<param>` a param |
| `Effects(e)` | every effect the event `e` is declared to give, each a record with every effect field. An event with no effect field has the one effect `<<>>` |

A declared type is a TLA+ set: `bool` is `BOOLEAN`, `a..b` is `(a..b)`, a `values` set `xyz` is `Xyz`, `set of xyz` is `XyzSets`, `set of a..b` is `(SUBSET (a..b))`, and `T?` is `(T \cup {Missing})`.
The declared values are in no file a translation reads: TLC gives them to each set when it runs.

### The seven operators

A translation defines seven operators, with these names, each at the start of a line.
The parameters' names are free; their number is not.

| Operator | Gives | Says | TLC evaluates it |
| --- | --- | --- | --- |
| `Start` | a value | the model's starting state | once |
| `Legal(s, e)` | TRUE or FALSE | the event `e` can happen in state `s` at all | for every state the model reaches and every `e \in Events` |
| `Effect(s, e)` | a member of `Effects(e)` | the one effect the code gives at `e` in `s` | only where `Legal(s, e)` |
| `After(s, e)` | a state | the state after it | only where `Legal(s, e)` |
| `When(e)` | TRUE or FALSE | the rule's When clause | only where `Legal(s, e)` |
| `While(s, e)` | TRUE or FALSE | the rule's Where and While clauses, in the state before the event | only where `Legal(s, e)` and `When(e)` |
| `Shall(s, e, f)` | TRUE or FALSE | the effect `f` is what the rule requires | only where `Legal`, `When` and `While` hold, for any `f \in Effects(e)` |

`Start`, `Legal`, `Effect` and `After` are the model; `When`, `While` and `Shall` are the rule.

- A **step** is one event with its params and an effect. The model gives one effect for a step, and the rule judges any effect a step could have.
- An event is **legal** where the event can happen in this state at all, as a refund cannot before a charge. An event that is not legal is no step of the model; it is never a violation. So `Legal` says when an event can happen, and never what the rule forbids, which is for `Shall`, nor what the code declines to do, which is for `Effect`. An event at which the rule can apply is legal wherever the rule's Where and While clauses can hold, whatever the code decided, or left out, before it, and its effect says whether the code acted: then code that does what the rule forbids is a violation, not a difference from the model.
- The rule **applies** at a step where `When(e) /\ While(s, e)`. A step's effect `f` is **forbidden** where the rule applies and `Shall(s, e, f)` is FALSE.
- `Shall` is asked of every declared effect, not only of the model's: of an effect a case states, and of one the code gave. Write it to judge any `f \in Effects(e)`.
- A state is `Start` or a value `After` gave; its shape is the translation's own. States of two translations are never compared, only their answers.
- Keep only the state needed for later steps. If the rule needs history the code forgets, track it separately and use it only to judge the rule. The model must reach finitely many states at the declared values, or TLC does not end and is stopped at the time limit.
- Where the items rely on an order among values, use `XyzFirst` and `XyzBefore`: they say the same for any values.
- A `values` set is a type, not a list of who takes part: a translation gives the same answers at a step whatever other values a set holds, since TLC judges every sequence a run records over all the values that run's records hold. Keep who or what takes part in the state, from the events that say so.

### Choosing a branch

Make `CASE` arms disjoint and exhaustive for all inputs, including values beyond those TLC tries.
In `CASE e.event = "take" -> TRUE [] TRUE -> FALSE`, both arms apply to a take.
TLC can return `TRUE` and pass the model, but TLA+ gives the first arm no priority, so a proof that requires `TRUE` can fail.
Spex's form check does not detect overlap.

For a fallback, write `CASE e.event = "take" -> TRUE [] OTHER -> FALSE`.
Where the code gives one condition priority over another, use nested conditionals such as `IF p THEN x ELSE IF q THEN y ELSE z`.

### What a translation holds

1. Its module line, `---- MODULE <name> ----`, with four dashes or more either side, and one closing line, `====`, with `<name>` the file's name without `.tla`. Before the module line stand only blank lines and lines that start with `\*`; comment lines after it are free. The word `MODULE` stands nowhere else in the file, not even in a comment or a string.
2. The name is a lowercase letter, then lowercase letters, digits and `_`. It does not end in `_proofs` and does not start with `spex`, and it is none of `declaration`, `naturals`, `integers`, `reals`, `finitesets`, `sequences`, `bags`, `tlc`, `tlcext`, `randomization`, `realtime`, `toolbox`, `tlaps`, `naturalsinduction`, `wellfoundedinduction`, `finitesettheorems`, `sequencetheorems`, `functiontheorems`, `functions`, `folds` and `bagstheorems`.
3. `EXTENDS Declaration` and, where needed, `Naturals`, `Integers`, `FiniteSets` and `Sequences`. `Declaration` already extends the last three. A translation loads nothing else.
4. The seven operators.
5. Operators of its own where it needs them, with `LET` if needed, under names the declaration in TLA+ and the files it loads do not define. Avoid `RECURSIVE`. TLC can check a model that some TLAPM builds fail to load with `Expr.Anon: Recursive`. Keep the full input domain when writing a nonrecursive definition.
6. Above each branch, the ID of the item, or the place in the code, it translates, in a TLA+ comment. Comments, `\* …` to the end of the line and `(* … *)`, are free and are not read.

Every character of the file is printable ASCII, from space to `~`, or a line end, comments and strings included; there is no TAB.
TLC and the proof system then read the file alike.

Outside comments and strings it holds none of these:

| Word or mark | Why not |
| --- | --- |
| `INSTANCE` | a translation loads only what it extends |
| `CONSTANT`, `CONSTANTS` | a translation declares no constant |
| `VARIABLE`, `VARIABLES` | a translation declares no variable |
| `ASSUME`, `ASSUMPTION`, `AXIOM` | a translation assumes nothing |
| `THEOREM`, `LEMMA`, `PROPOSITION`, `COROLLARY` | a translation states no theorem |
| `CHOOSE` | choose among values with `XyzFirst`, by the order the binding declares, so no answer rests on TLC's own order |
| the prime `'`, `ENABLED`, `UNCHANGED` | a translation speaks of the state it is given, never of the next |

TLC stops, and the guard cannot be checked, on any of these:

- `XyzFirst` of an empty set, or of a set of two members or more that holds `Missing` or a value that is not of the set;
- a `CASE` with no true arm;
- a comparison of values of different kinds, as a string with a number;
- a field a record does not have;
- a `Legal`, `When`, `While` or `Shall` that is neither TRUE nor FALSE;
- an `Effect` that is no member of `Effects(e)`, at the declared values, where TLC checks every step of the model;
- a test of `Missing` against `SUBSET` of a set, as an `Effect` that holds `Missing` in a field of a type `set of …` without `?`;
- a name the file uses and nothing defines.

Beyond the declared values, where the project's tests record other values, TLC does not check that an `Effect` is a member of `Effects(e)`.
Such an effect matches no record.
The record is then a violation where the rule forbids the effect the code gave, else a difference from the model where TLC can compare the two effects, and where it cannot the guard cannot be checked.

### An example

The made-up items:

```markdown
#### lock-3

While a user holds the lock, when another user takes it, the lock shall stay with its holder, refuse the taker and report the taker among those waiting, as [[lock-4](#lock-4)] orders them.

#### lock-4

When the holder leaves, the lock shall pass to the waiting user who comes first among ann, bob and cy.

#### lock-9

When `spex verify` checks the lock, it shall find that a held lock stays with its holder [[lock-3](#lock-3)], reading the rule by these cases:

- permitted — a second taker waits: ann takes the free lock and gets it, and bob takes it; the lock is refused, stays with ann, and bob waits;
- forbidden — a second taker gets the lock: the same two takes, ending with the lock granted;
- permitted — the first waiting user is next: ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits.
```

`lock-3` is the rule, `lock-9` the guard item, and `lock-4` an item the rule cites.
The code the rule depends on, `src/lock.mjs`, which the made-up declaration copies under `files` and, with no `code` key, names whole:

```js
const ORDER = ["ann", "bob", "cy"];

export function create() {
  return { holder: null, waiting: [] };
}

export function take(lock, who) {
  if (lock.holder === null) {
    lock.holder = who;
    return true;
  }
  if (!lock.waiting.includes(who)) lock.waiting.push(who);
  return false;
}

export function leave(lock) {
  lock.waiting.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  lock.holder = lock.waiting.shift() ?? null;
}
```

A translation of the items and that code, in a file `a.tla`:

```tla
---- MODULE a ----
EXTENDS Declaration, Naturals, FiniteSets

\* The model's state: who holds the lock, and who waits for it.
Start == [holder |-> Missing, waiting |-> {}]

\* The holder does not take the lock again; anyone else may, a waiting user among them. Only the holder leaves.
Legal(s, e) ==
  CASE e.event = "take"  -> e.who # s.holder
    [] e.event = "leave" -> e.who = s.holder
    [] e.event = "reset" -> TRUE

After(s, e) ==
  CASE e.event = "take" ->
         IF s.holder = Missing
         THEN [holder |-> e.who, waiting |-> {}]
         ELSE [holder |-> s.holder, waiting |-> s.waiting \cup {e.who}]
    \* lock-4
    [] e.event = "leave" ->
         IF s.waiting = {}
         THEN [holder |-> Missing, waiting |-> {}]
         ELSE [holder |-> UserFirst(s.waiting), waiting |-> s.waiting \ {UserFirst(s.waiting)}]
    [] e.event = "reset" -> Start

Effect(s, e) ==
  CASE e.event = "take" ->
         [granted |-> s.holder = Missing, holder |-> After(s, e).holder, waiting |-> After(s, e).waiting]
    [] e.event = "leave" ->
         [holder |-> After(s, e).holder, queue |-> Cardinality(After(s, e).waiting)]
    [] e.event = "reset" -> <<>>

\* lock-3, clause by clause.
When(e) == e.event = "take"
While(s, e) == s.holder # Missing /\ s.holder # e.who
Shall(s, e, f) == ~f.granted /\ f.holder = s.holder /\ e.who \in f.waiting
====
```

- `When`, `While` and `Shall` read as `lock-3` does: when another user takes the lock, while a user holds it, the lock shall refuse the taker, stay with its holder and report the taker among those waiting.
- `Legal` says what cannot happen at all: the holder does not take the lock again, and only the holder leaves. A waiting user may take it again: the code refuses that take and leaves those waiting as they were, and `Effect` says so. Making such a take not legal would hide what the code does there from the rule.
- `After` uses `UserFirst` for "the waiting user who comes first", under a comment that names `lock-4`. It names no user, so it says the same for any users.
- `Effect` gives every field of the declared effect, read from the state after the event, as the code reports it.
- The state is a record of the translation's own; another translation of the same items and code may keep a pair, and the two agree as long as their answers do.

A guard needs two translations or more.
`spex verify` has TLC compare them at every step any of them reaches, and the guard passes only where they agree ([results.md](results.md)).
A guard with one translation is still checked and validated in full, and does not pass: there is nothing to compare the translation with.

## The proofs

Each translation has a proof file, `guards/<guard>/proofs/<name>_proofs.tla`, that proves the **statements** Spex generates for it, for any values.
An agent writes it. Approval covers no proof file. Spex checks it in the proof step.
This section is what a Prover is given.

### The statements

For a translation `<n>`, Spex generates the file `SpexStatements_<n>.tla`.
These are the statements of the made-up guard's second translation, `b`, whose first in name order is `a`:

```tla
---- MODULE SpexStatements_b ----
\* Generated by Spex. What the proofs of translation b must prove, for any values.
EXTENDS Declaration
T == INSTANCE b

\* The model keeps the rule: in every state the model reaches, at every legal
\* event at which the rule applies, the rule holds of the model's effect.
VARIABLE state
RuleInit == state = T!Start
RuleNext == \E e \in Events : T!Legal(state, e) /\ state' = T!After(state, e)
RuleSpec == RuleInit /\ [][RuleNext]_state
RuleAt(s) ==
  \A e \in Events :
    (T!Legal(s, e) /\ T!When(e) /\ T!While(s, e)) => T!Shall(s, e, T!Effect(s, e))
KeepsRule == RuleSpec => []RuleAt(state)

\* The translation agrees with the first, a: at every step the two reach
\* together they give the same four answers.
F == INSTANCE a
VARIABLES first, other
AgreeInit == first = F!Start /\ other = T!Start
AgreeNext ==
  \E e \in Events :
    /\ F!Legal(first, e) /\ T!Legal(other, e)
    /\ first' = F!After(first, e) /\ other' = T!After(other, e)
AgreeSpec == AgreeInit /\ [][AgreeNext]_<<first, other>>
AgreeAt(x, y) ==
  \A e \in Events :
    /\ F!Legal(x, e) = T!Legal(y, e)
    /\ F!Legal(x, e) =>
         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
         /\ F!Effect(x, e) = T!Effect(y, e)
         /\ (F!When(e) /\ F!While(x, e)) =>
              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
Agrees == AgreeSpec => []AgreeAt(first, other)
====
```

- `T` is the translation and `F` the first, so `T!Legal` is the translation's own `Legal`.
- `KeepsRule`: in every state the model reaches from `Start` by legal events, at every legal event at which the rule applies, the rule holds of the model's effect.
- `Agrees`: in every pair of states the two models reach together from their `Start`, by events legal in both, they give the same four answers for every event.
- For the first translation the file ends after the line `KeepsRule == …`: it has nothing to agree with.
- The statements rest on the declaration in TLA+ alone, so what is proved of them holds for any values its assumptions allow.

Spex also generates `SpexProved_<n>.tla`, which proves the statements from the required theorem or theorems in the proof file, so that what a proof file proves is these statements and nothing it states in their place:

```tla
---- MODULE SpexProved_b ----
\* Generated by Spex. The statements of translation b, from its proof file.
EXTENDS b_proofs
THEOREM SpexKeepsRule == KeepsRule BY RuleProved
THEOREM SpexAgrees == Agrees BY AgreementProved
====
```

For the first translation it has no line `THEOREM SpexAgrees …`.

Run `spex guard bundle --provers <guard> <folder>` once with a new or empty folder outside the project.
`<folder>/statements/` then holds `Declaration.tla`, every translation and each translation's `SpexStatements_<n>.tla`.
No proof files, proof system or run of `spex verify` are needed to get these statements.

Write the proofs in any order. Spex checks them in name order and stops at the first failure.
A run without `--full` checks no proof where the code broke the rule, differed from the model or failed a case. The exception is a `--revise` run in which an agent's command ran for the guard, or changed its code or its check record, and the check record already held this model.
The bundle's folder holds no file of a check. A run of `spex verify --output <output> <guard>` leaves those under `<output>/<guard>/`.
Where TLC's parser ran, `<output>/<guard>/proofs-<n>/parse/` holds `SpexStatements_<n>.tla`, `Declaration.tla`, every translation and the proof file.
Where the proof system has run on the file, `<output>/<guard>/proofs-<n>/prove/` holds `SpexProved_<n>.tla` too, and the proof system's output in `<n>_proofs.tlapm`.

### What a proof file holds

| Part | Rule |
| --- | --- |
| its text | printable ASCII characters, from space to `~`, and line ends alone, comments and strings included |
| its module | the word `MODULE` once in the file, in a line that holds only `---- MODULE <n>_proofs ----`, with four dashes or more either side; before that line only blank lines and lines that start with `\*` |
| what it loads | `SpexStatements_<n>`, which it extends, and through it the declaration in TLA+ and the translations; besides them only the standard modules of the TLA+ tools, as `TLAPS`, `FiniteSets` or `FiniteSetTheorems` |
| what it holds | definitions of names that no file it loads defines, and theorems with their proofs, a `THEOREM`, `LEMMA`, `PROPOSITION` or `COROLLARY` alike; no constant, variable, assumption, axiom, instance, `USE` or `HIDE` |
| `RuleProved` | a theorem of that name, from which the proof system proves `KeepsRule` |
| `AgreementProved` | for every translation but the first, a theorem of that name, from which the proof system proves `Agrees` |
| its comments | none opened by `(*{`, which the proof system reads as an instruction to a prover, and no `(*{` anywhere in its text |

The proofs are **accepted** only where every proof file holds all of these, TLC's parser reads it, and the proof system proves everything in it and the statements from it: every obligation proved, no proof omitted and no step without a proof.
A failed step may need more proof or reveal a false statement. Also check for overlapping `CASE` arms with different results.
Report a translation that relies on arm priority for redrafting in Step 4. Never edit it to make a proof pass.

### An example

The proof files of the made-up guard's two translations.
Translation `b` keeps its state as a pair, `<<holder, waiting>>`, where `a` keeps a record.
`a`'s model keeps the rule in every state, reached or not, so its proof needs no invariant:

```tla
---- MODULE a_proofs ----
\* The proofs of translation a: its model keeps the rule, for any users.
EXTENDS SpexStatements_a, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!After

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
```

`b`'s proof of agreement keeps an invariant, `Same`, that `a`'s record and `b`'s pair hold the same holder and the same users waiting:

```tla
---- MODULE b_proofs ----
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!After, T!Holder, T!Waiting

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record and b's pair hold the same holder and the same users waiting.
Same(x, y) == x.holder = y[1] /\ x.waiting = y[2]

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. F!UserFirst(x.waiting) = T!UserFirst(y[2]) BY Zenon DEF Same, F!UserFirst, T!UserFirst
<1>2. CASE e.event = "take" BY <1>2 DEF Same, F!After, T!After, T!Holder, T!Waiting
<1>3. CASE e.event = "leave" BY <1>1, <1>3 DEF Same, F!After, T!After, T!Holder, T!Waiting
<1>4. CASE e.event = "reset" BY <1>4 DEF Same, F!After, T!After, F!Start, T!Start
<1> QED BY <1>2, <1>3, <1>4 DEF Events

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1>1. ASSUME NEW e \in Events PROVE F!Effect(x, e) = T!Effect(y, e)
  <2>1. Same(F!After(x, e), T!After(y, e)) BY StepSame
  <2> QED BY <2>1, Zenon DEF Same, Events, F!Effect, T!Effect, T!Holder, F!Cardinality, T!Cardinality
<1> QED BY <1>1 DEF AgreeAt, Same, Events, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                   F!Shall, T!Shall, T!Holder, T!Waiting

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
```

- A temporal statement, `KeepsRule` or `Agrees`, is proved from facts about one state or one step with `PTL`, the proof system's rule for such statements.
- An operator of a translation is opened with `DEF T!<name>` or `DEF F!<name>`; the declaration's names, as `Events`, with `DEF` and their own names.
- A proof needs no declared value, and must use none: it holds for any users.

## The module: binding.mjs

Use the module when it can reach the relevant states through a real interface and observe a breach when the rule applies.
For a rule about a final result, read the actual return value or resource after the call. Prepare inputs through their real producer or check the fields the call relies on against that producer.

The example's module, `guards/bindings/installs/binding.mjs`, in outline, without the two helpers that write a package's release and read whose copy stands:

```js
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// The code under test, as the binding's command built it in the copy.
import { exportEnvironment } from '../../../dist/lib/environment/exports.js';

const PACKAGES = ['acme/kit', 'mid/kit', 'zeta/kit'];

// A fresh state for one sequence: an empty project under the OS temp folder.
export function start() {
  const root = mkdtempSync(join(tmpdir(), 'spex-guard-installs-'));
  mkdirSync(join(root, 'specs', 'packages'), { recursive: true });
  mkdirSync(join(root, '.git'));
  return { root };
}

// One function for each declared event: cause it, return what was observed.
export const events = {
  async install({ root }, { selected, providing }) {
    const packages = {};
    for (const name of PACKAGES) {
      rmSync(join(root, '.spex', 'packages', ...name.split('/')), { recursive: true, force: true });
      // `release` is a helper, not shown: it writes one package's release.
      if (selected.includes(name)) packages[name] = release(root, name, providing.includes(name));
    }
    const report = await exportEnvironment({
      root,
      lock: { format: 2, requests: '0'.repeat(64), packages },
      workingFolder: root,
      userHome: null,
      agents: [],
    });
    return {
      // `standing` is a helper, not shown: whose copy stands at the path.
      standing: standing(root),
      blocked: report.specs.filter((spec) => spec.state === 'blocked').map((spec) => spec.name),
    };
  },
};

// Optional; always called after a sequence.
export function stop(state) {
  if (state) rmSync(state.root, { recursive: true, force: true });
}
```

| Export | Called |
| --- | --- |
| `start()` | before each sequence, to return a fresh state of the module's own for that sequence |
| `events.<event>(state, params)` | to cause one declared event with its params, and return the effect observed |
| `stop(state)` | where exported, after each sequence, however it ended |

- The module is the one way a binding drives the code: a JavaScript module that Node loads from the copy.
- Each function may return at once or as a promise.
- An event function is given params in declared values, and returns an object with every declared effect field, each a value of its type. An event that declares no effect field may return nothing.
- The module runs from the copy, so it reaches the project's code by relative path alone.
- Every sequence starts from a fresh state. A run causes each permitted and forbidden case, then each step of the model after a shortest sequence to its state, and causes some sequences more than once: keep nothing between sequences outside what `start` returns, and let nothing depend on the clock, a random number or the order of a folder's listing.
- What the code does next must depend only on the events caused since `start`. Each step of the model is tried from one sequence, and another sequence to the same state of the model is taken to give the same effect.
- Where the behavior depends on a clock or a restart, make that an event the module causes.
- The commands and the copy's process are given the OS temp-folder variables pointing inside the copy's own fresh folder, so what the module leaves under the OS temp folder goes with the copy.
- The module reports what the code did. It never holds what should have happened.
- A **failing binding** is a binding's folder with no `binding.mjs` and a declaration with no `tests` (`no binding.mjs and no tests`), a declaration that names no `files`, a copy that cannot be made, a command that cannot start or ends with a non-zero status, a module that does not load, a missing `start` or event function, a `stop` that is no function, a function that throws, a returned value that is not the declared effect, or a process that ends before every sequence was caused. It makes the result `Inconclusive` and never counts as catching a kept fault. A path its cause names inside the copy is printed relative to the copy, as `src/lock.mjs`, never with the copy's own temporary folder.

### An outside action during a call

Spex awaits each event handler before starting the next.
The `installs` module above reads the file after `exportEnvironment` returns.
Suppose a different project's async `install(file, confirm)` already awaits confirmation after staging.
It must preserve a file another writer creates before confirmation.
Let the module control the existing `confirm` argument.
Never add a hook to project code.

1. `stage` saves the install promise and a release function in the sequence's state. Wait for the staging signal or the call to settle, whichever comes first. At the signal return `{ status: 'paused' }` with the install still pending. Return a modeled failure as a declared effect, here `full` for `ENOSPC`. Let an unexpected error throw as a failing binding.
2. `create` writes the other writer's bytes to the destination and reads them back while the install is paused.
3. `finish` releases the wait, awaits the install and reads the destination to see whose bytes remain.
4. In `stop(state)`, release any pending call and wait for it to settle, ignoring its rejection during cleanup. This applies even if a handler failed or the sequence ended after `stage`.

For a control, Spex drives `stage` then `finish` if that is the shortest path it picks for the step ending in `finish`.
If the rule and model allow that sequence but Spex misses it, add a permitted case with the person.

In this `binding.mjs` sketch, imports and synchronous file helpers are omitted.
`freshDestination` gives a path in a new temporary folder and `cleanUp` removes that folder.
`createIfAbsent` returns whether it created the file.
`readBack` reads the actual contents or returns `null` if absent.

```js
export function start() {
  return { file: freshDestination() };
}

export const events = {
  async stage(s) {
    const staged = Promise.withResolvers();
    const go = Promise.withResolvers();
    s.release = () => go.resolve(true);
    s.call = install(s.file, () => {
      staged.resolve('paused');
      return go.promise;
    }).then(() => 'done', error => {
      if (error.code === 'ENOSPC') return 'full';
      throw error;
    });
    return { status: await Promise.race([staged.promise, s.call]) };
  },
  create(s) {
    const created = createIfAbsent(s.file, 'outside');
    return { created, contents: readBack(s.file) };
  },
  async finish(s) {
    s.release();
    const status = await s.call;
    return { status, contents: readBack(s.file) };
  },
};

export async function stop(s) {
  s.release?.();
  if (s.call) await Promise.allSettled([s.call]);
  cleanUp(s.file);
}
```

A timer cannot establish this order.
If the implementation chooses the order, run a real test with a controllable dependency and use probes to record the order in which the actions take effect.

## The probes

Use **probes** for effects whose timing or order the implementation controls, or histories the project's tests reach that the module cannot reproduce faithfully.
Record the effect where it becomes observable, including any modeled refusal or failure. To cover every writer to a resource, record the relevant changes in the order they take effect and identify any path that can bypass the observation.
A probe is a small file in the code's language, compiled or loaded only in tests, that writes one line for each event the code completes.
Every file whose code writes a line or works out what one holds is a probe, and the declaration names each: a helper the tests call to cause an event and record it is one.
A test that only calls the probes, with the values each event is caused with, is none; a test that gives a probe what the code returned, or causes an event other than through a probe, is one.
So keep the code's instance inside the helper, and the tests stay free to change.

Where the binding has probes, trace each recorded field through the files the probe imports directly or indirectly and the callers that pass observed values to the probe.
Stop at the code under test. A value the product computes is the effect you observe.
Every source file listed under `probes` must be compiled or loaded only in tests.
Never list a file the product loads. Spex excludes probes from the code the rule depends on.

Suppose the lock probe below imports `dist/observe.js` to compute `queue` from `lock.waiting.length` on `leave`.
If the build compiles that helper from `test/observe.ts`, list `test/observe.ts` under `probes` and make sure `files` includes it or its folder.
If a test calls `take` and passes its return value to the probe as `granted`, list that test too.
A test that only calls the probe with `who` stays out of `probes`.

`spex verify` runs the project's tests on the copy with the probes on, reads the lines they wrote and has TLC walk each **sequence of records** through the model.
Use both the module and probes when the project's tests supply additional histories of the same events and effects.
The module drives the cases and model steps. TLC checks each sequence from its own start and the report identifies its source.

| `binding.mjs` | `tests` | The binding has | Permitted cases are seen |
| --- | --- | --- | --- |
| yes | no | a module | through the module |
| no | yes | probes | in a sequence of the tests that opens with the case |
| yes | yes | both | through the module |
| no | no | neither | a failing binding, `no binding.mjs and no tests` |

Check whether two actions could count toward the same case.
For example, if a probe records both editing a file and replacing its folder as `put` with the same params, either sequence can open with the steps of a replacement case.
If the rule or case distinguishes these actions, use separate events such as `edit` and `replace` or a param that identifies the actual action.
Check that an edit alone can neither satisfy a permitted replacement case nor reproduce a forbidden one on a kept fault's copy.
To add an event or param, return to Step 2 to revise the declaration and have all translations drafted again in Step 3.

### The three lines

```json
{"spex":"start","seq":"7","n":0,"test":"a second taker waits"}
{"spex":"record","seq":"7","n":1,"event":"take","params":{"who":"ann"},"effect":{"granted":true,"holder":"ann","waiting":[]}}
{"spex":"end","seq":"7","n":2}
```

| Key | In | Value |
| --- | --- | --- |
| `spex` | every line | `"start"`, `"record"` or `"end"` |
| `seq` | every line | the sequence: a string of 1 to 200 characters, the same on all its lines and on no other sequence's line in the same file |
| `n` | every line | the line's place: `0` on the start, `1` on the first record, one more on each record after it, and one more than the last record's on the end |
| `test` | a start, optional | a string for people: the test that made the fresh start |
| `event` | a record | a declared event's name |
| `params` | a record | a value for every declared param and no other; may be left out where the event declares none |
| `effect` | a record | a value for every declared effect field and no other; may be left out where the event declares none |

- A line holds no other key, and keys may stand in any order.
- The order of lines in a file is not read: `seq` and `n` alone place a line.
- A value is written as in [Types and values](#types-and-values), but a value of a `values` set may be any string that can be a value, not only a declared one: printable ASCII, not empty, no space at either end, and none of `none`, `true` and `false`. A whole number stays in its declared range.
- A start stands where a test makes the code fresh, in the state the model starts in; the end in the test's tear-down.

### Where the lines go

| Question | Answer |
| --- | --- |
| Where | the folder `SPEX_RECORDS` names: an absolute path, empty when the tests start, which every process the tests start inherits |
| When a probe is on | when `SPEX_RECORDS` is set and not empty; otherwise it writes nothing, so the project's own runs of its tests are as before |
| Which file | one for each process, directly in that folder, named `<name>.jsonl`; `<pid>.jsonl` is the usual one |
| How | each line appended whole by one write: one JSON object, UTF-8, ended by LF |
| Tests that run at once in one process | they share the file; the probe keeps one counter for each sequence, and guards counter and write with one lock where the language runs threads |
| Two processes | each has its own file, and each may number its sequences from 1: a sequence is one `seq` of one file |

### A sequence, and when it is whole

A **sequence** is the lines of one file that share a `seq`.
It is **whole** where place 0 holds its one start, its highest place its one end, and every place between one record that is not refused.
A sequence that is not whole is named in the report with why, as `place 2 is missing` or `it has no end`; its records before the first gap are judged, none where it has no start, and the result is `Inconclusive` unless a higher one was found.
A line that cannot be read, or that does not match the declaration, is **refused**, named by its file and line ([results.md](results.md)); it spoils its own sequence from its place on, and no other.
Name a sequence by its test: the report names it as `"<test>" (<file>, seq "<seq>")`.

### A probe in ten lines

In JavaScript, the probe of the binding below:

```js
import { appendFileSync } from "node:fs";
import { join } from "node:path";
const folder = process.env.SPEX_RECORDS;
const places = new Map();
export function line(spex, seq, rest = {}) {
  if (!folder) return;
  const n = (places.get(seq) ?? -1) + 1;
  places.set(seq, n);
  appendFileSync(join(folder, `${process.pid}.jsonl`), `${JSON.stringify({ spex, seq, n, ...rest })}\n`);
}
```

In Python, where tests may run in threads:

```python
import json, os, threading
_dir, _lock, _n = os.environ.get("SPEX_RECORDS"), threading.Lock(), {}
def line(kind, seq, **rest):
    if not _dir: return
    with _lock:
        _n[seq] = n = _n.get(seq, -1) + 1
        with open(os.path.join(_dir, "%d.jsonl" % os.getpid()), "a", encoding="utf-8") as f:
            f.write(json.dumps({"spex": kind, "seq": seq, "n": n, **rest}) + "\n")
```

Each is called as `line("start", seq, test=…)`, `line("record", seq, event=…, params=…, effect=…)` and `line("end", seq)`, the JavaScript one with an object for the rest.
The same lock written in Python, with this probe in `py/probe.py`, `files: [py]` and `tests: [python3, py/test_lock.py]`, passes the same guard as the JavaScript one below.

### A binding with probes alone

The made-up lock of [A translation](#a-translation), checked through the project's tests by a second guard item, `lock-10`, which reads as `lock-9` does but for `through the project's tests`, on the binding `lock-tests`.
Its declaration, `guards/bindings/lock-tests/binding.yaml`, holds the same `values` and `events` as the binding `lock`, then:

```yaml
files: [src, test]
probes: [test/lock-probe.mjs, test/probed.mjs]
tests: [node, --test, 'test/*.test.mjs']
```

`test/lock-probe.mjs` is the ten-line probe above.
`test/probed.mjs` gives each test a fresh lock whose takes and leaves are one sequence, reading each effect from the lock itself:

```js
import { create, leave, take } from "../src/lock.mjs";
import { line } from "./lock-probe.mjs";

let sequences = 0;

// A fresh lock for the test t: its takes and leaves are one sequence.
export function probed(t) {
  const lock = create();
  const seq = String(++sequences);
  line("start", seq, { test: t.name });
  t.after(() => line("end", seq));
  return {
    take(who) {
      const granted = take(lock, who);
      line("record", seq, { event: "take", params: { who }, effect: { granted, holder: lock.holder, waiting: [...lock.waiting] } });
      return granted;
    },
    leave(who) {
      leave(lock);
      line("record", seq, { event: "leave", params: { who }, effect: { holder: lock.holder, queue: lock.waiting.length } });
      return lock.holder;
    },
  };
}
```

The project's tests, `test/lock.test.mjs`, one for each permitted case and one more:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { probed } from "./probed.mjs";

test("a second taker waits", (t) => {
  const lock = probed(t);
  assert.equal(lock.take("ann"), true);
  assert.equal(lock.take("bob"), false);
});

test("the first waiting user is next", (t) => {
  const lock = probed(t);
  lock.take("ann");
  lock.take("cy");
  lock.take("bob");
  assert.equal(lock.leave("ann"), "bob");
});

test("a lock left free", (t) => {
  const lock = probed(t);
  lock.take("bob");
  lock.leave("bob");
  assert.equal(lock.take("cy"), true);
});
```

- The first two tests each open with a permitted case's steps, so each case is seen. A case the tests reach only in the middle of a sequence is not seen.
The first test also opens with the forbidden case's steps, so on the copy with the kept fault `grants-twice` it reproduces that case ([Kept faults](#kept-faults)).
- Both files take part in writing the lines, so both are probes: a kept fault may change neither. A kept fault that changed `test/probed.mjs` alone could have the tests report a take as granted while the lock refuses it.
- `test/probed.mjs` holds the lock, so a test can cause an event only through it, and `test/lock.test.mjs` is no probe.
- The tests' own code, `test/lock.test.mjs`, may change freely: the report's counts say how much of the model the tests reach.
- The probe changes nothing the lock does and holds no expected outcome.

## Kept faults

A kept fault is a unified diff as `git diff` writes it, in `guards/<guard>/faults/<name>.patch`.
A guard needs a kept fault for every forbidden case: one that **reproduces** the case, so that on its copy the code does what the case says must never happen and the rule forbids it there. One fault may reproduce several forbidden cases.

- Its paths are from the root. Each path it names is a file of the code the rule depends on: one of the binding's `files` or under one of them, and, where the declaration names `code`, one of its paths or under one, with no `node_modules` or `.git` part, and no probe, by its path, through a link or by a name that differs only in case: a kept fault plants a defect in the code a run copies, never in the binding, a probe or an installed dependency.
- Any other path is an error when the guard loads: `Cannot be checked — guards/<guard>/faults/<name>.patch: <path> is not among the binding's files`, `… <path> is not among the code the rule depends on`, or, for a probe, `… <path> is a probe of the binding; a kept fault changes the code, never the binding`.
- It changes text files that exist. A patch that is no unified diff, that adds, removes or renames a file, or whose hunk has more lines than its header's counts say, is an error when the guard loads, naming the file and, unless it holds no change at all, the line.
- Text before the first `diff --git` or `--- ` line is its description, for people; the report names a kept fault by its file's name.
- `spex` applies it itself, without Git, to a copy: each hunk at the line it states, else at the nearest place where its context lines and removed lines match, the earlier of two equally near. Applying it never writes to a file outside the copy.

The example has three kept faults, one for each forbidden case: `first-by-org.patch`, `every-claimant-blocked.patch` and `unselected-reported-blocked.patch`. `guards/environments-56/faults/first-by-org.patch` restores a defect the project once had, and reproduces the case "a later arrival takes the path":

```diff
Restores the behavior before 6000e8c: the path goes to the first package by <org>, even over a standing copy.

diff --git a/src/lib/environment/exports.ts b/src/lib/environment/exports.ts
--- a/src/lib/environment/exports.ts
+++ b/src/lib/environment/exports.ts
@@ -663,18 +663,10 @@
     if (!held.has(path) && standingMarker(root, path)?.name === name) held.set(path, name);
   }
 
-  // 1. The basename's claim: the package whose copy stands at the path,
-  //    else the first in name order.
-  const standsFor = (source: SpecSource): boolean => {
-    const path = placedSpecPath(source.id);
-    const digest = digestOf(path);
-    if (digest === null || digest === NOT_A_FILE) return false;
-    return previous[source.name]?.path === path || standingMarker(root, path)?.name === source.name;
-  };
-  const claimants = [...ordered].sort((a, b) => Number(standsFor(b)) - Number(standsFor(a)) || byName(a, b));
+  // 1. The basename's claim: the first in name order.
   const claims = new Map<string, SpecSource>();
   const blocked = new Set<string>();
-  for (const source of claimants) {
+  for (const source of ordered) {
     const path = placedSpecPath(source.id);
     if (claims.has(path) || held.has(path)) blocked.add(source.name);
     else claims.set(path, source);
```

Plant or restore defects only on copies.
Never change the project's own code to make a fault reproducible.

1. Make independent copies of the files outside the project. Edit only the copies.
2. Compare each original with its edited copy. Save the unified diff in `guards/<guard>/faults/<name>.patch`, using `--- a/<path>` and `+++ b/<path>` with the same project-relative path.
3. Put the description before the diff.

To restore a past defect that commit `<fix>` corrected: `git diff --src-prefix=a/ --dst-prefix=b/ <fix> <fix>~1 -- <paths> > guards/<guard>/faults/<name>.patch`, then add the description.
The two prefix options make the patch read the same under any Git setting.
Where the clone does not hold that commit, as a shallow clone may not, or the patch no longer applies to today's code, plant the same defect on a copy as above.
A patch that applies at other lines than it states needs no change.
Without Git, write the diff by hand in the form above.

Prefer one defect. Try removing each independent change and check whether the fault still reproduces its cases and tests the intended observation.
For example, two checks may independently reject the same duplicate grant. If both must fail, explain why in the patch description.
Catching the combination shows the observation detects the combined failure. It says nothing about either change in isolation.

A kept fault must leave the code building and the binding working: it changes what the code does, not whether it runs.
It must make the code give an effect the rule forbids, with the declared values, at a step of the model or of a case, or at a record the tests write.
A kept fault that only makes the code differ from the model, in a way the rule does not forbid, is not caught.
On each copy Spex checks the sequence the module causes for the forbidden case and every test sequence that opens with its steps.
Every step must give the values of all the fields it states, and TLC must say `"forbidden"` at the case's last step under every translation that judges the sequence.
If the project's own code does this, the report says `the code as it stands does this` and names the first such sequence. No fault gets credit for that case.
Otherwise the report names each fault that reproduces the case through a violation absent from the project's own code, with its first such sequence, or says `reproduced by no kept fault` (see [results.md](results.md)).
Where a rule holds throughout a call and a breach can disappear before return, choose a fault that breaks the rule during the call and restores the expected state before return. Locate the forbidden intermediate effect in the sequence that caught it.

## The binding's review note

At Step 5, write or reuse `guards/bindings/<binding>/review.md`. Name the actor and source of each declared event, including outside actions that prepare state. Name each party the code calls and what the model takes from it. Identify where and when the test reads the actual effect and why that observation can expose a breach. Put any guard-specific reason under that guard's name in the shared note.
Trace each `Effect` and `After` branch to the code and each rule operator to its clause. Show which distinctions the model needs to expose a plausible wrong decision.

List untested paths separately from paths the observation cannot see.
Suppose the CLI and a background job both call `save`.
Tests through the CLI alone may reach every model step while leaving the background job untested.
A probe on `save` could see a write from either caller, but a recovery routine that writes directly to the file bypasses the probe even if the tests run it.

For a rule about every call, show where the paths through different entry points meet before the effect. Account for every writer, paths that bypass the observation and what prevents overlapping calls if they cannot happen.
Name the source of each param and when it is read. For example, record the reply a service actually sent and observe a subsequent attempt separately. Let `After` carry the reply forward where the rule depends on it.
To claim no write during an attempt, show what began and ended that attempt and how you observed all writes throughout. Consecutive record numbers cannot reveal a write that never reached the probe.

Keep the note current when the mapping changes. Independent Drafters receive only their usual inputs. For a binding without a note, write it. The CLI needs no note to load or check a guard.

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
Where it holds the model and not the code, the code changed and the model did not: the guard is to be brought in step ([SKILL.md](../SKILL.md#bringing-a-guard-in-step)).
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
[results.md](results.md) explains the report.
