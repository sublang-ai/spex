<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# guards: Guards Checked from the Command Line

## Intent

This package defines guards as the `spex` command line checks them, under [DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md) and [DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md) as [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md) brings them to the command line and [DR-257](../decisions/257-the-model-follows-the-code.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md) and [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md) amend them: where a project keeps a guard, the items and files a guard is made of, the form of its translations and of their proofs, the approval a person records with `spex approve`, the check record in which `spex verify` keeps what the tools established of a guard, and what `spex verify` checks, validates, finds and reports, what it takes from a check record and the agent that brings a guard in step, under [DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md), and the bundles `spex guard bundle` writes for the agents that draft a guard, the guards as `spex guard read` prints them and the tools as `spex guard tools` finds them, under [DR-270](../decisions/270-spex-gives-the-agents-what-it-derives.md).
A **guard** is a test item that `spex verify` carries out, together with the files under `guards/<its ID>/` that say how.
The item is the **guard item**, and `guard.yaml` is the **guard file**.
A guard checks one **behavior item**, the **rule**, on every change, has shown that it catches planted defects that do what each of its forbidden cases says, and its rule and cases change only with a person's approval.
A **case** is one entry of the guard item's list, in plain words, **permitted** or **forbidden**: something the code is to do and the rule allows, or something the code must never do.
A guard's items hold plain words alone; the typed form of its cases and its translations are kept under `guards/`.
A **binding** connects Spex to the code through an interface the project already uses: its **declaration** names the sets of values, each **event** the code can be seen to do with its **params**, the values an event is caused with, and the **effect** observed of it.
An event is a step the code takes that the rule depends on: a call that takes several such steps is several events, an event names the call it belongs to where calls can overlap, and a way a step can end that the code does not choose is a param of the event.
A binding has a **module**, the file `binding.mjs`, that causes the events, **probes**, the files of the project's tests whose code writes a line for each event the code completes or works out what a line holds, or both.
**The code the rule depends on** is the files that hold the steps the model follows, as the declaration names them, among the files a run copies.
A set of values holds any values, and the declaration lists a few of each as its **declared values**, the ones TLC searches the model with and a case's steps and the module speak in; a probe's line may hold any value of a set.
A set's **order**, where the declaration gives it one, is a rule that puts any two of its values one before the other.
A **translation** is the rule's item and the code's behavior written in TLA+ [[1]], one TLA+ file: the rule, and the model.
The **model** is what the code does, as far as the rule depends on it: a start, and for each legal event the one effect the code gives and the state after it.
A translation's rule says only what the rule's item says.
The **declaration in TLA+** is the file `Declaration.tla` that Spex generates from a binding's declaration.
An event is **legal** where the event can happen in this state at all, as a refund cannot before a charge.
An event that is not legal is no step of the model: Spex causes one on the code only as a step a case states, and a record of one is a difference from the model, never a violation.
A **step** is one event with its params and an effect: stated in a case, given by the model, judged by the rule, observed on the code.
An effect is named for where it comes from: the model's effect, a stated effect, a declared effect, the observed effect.
A **step of the model** is one legal event in one state of the model.
A **sequence** is steps in order from a fresh start.
A **record** is one observed step: an event with its params and the effect the code gave, as the module observed it or as a probe wrote it on a line.
A **sequence of records** is the records of one sequence the module caused, or of the lines of one file of the tests that share a sequence's name; it is **whole** where it has its one start and its one end and every place between holds one record that is read.
A probe's line is **refused** where it names its sequence and its place but cannot be read as a line of the binding.
A **run of records** is one run of TLC that judges sequences of records, each walked through the model of one translation from its `Start`: the first's, and each other's where every translation judges.
A translation answers four questions about a step, compared in this order: whether its event is legal, what the model's effect is, whether the rule applies, and whether an effect is forbidden.
**TLC** [[2]] is the model checker of the TLA+ tools, named with its version in every result.
Translations are read in name order, and the first is the one whose model TLC checks and the code is validated against.
Where their agreement is not proved and a copy's records hold a value outside the declared ones, every other translation judges the records too, and a finding stands only in a sequence of which all say the same.
**TLC's parser** is the parser of the TLA+ tools, which TLC runs and which also runs alone.
A translation's **statements** are what its proofs must show for any values, which Spex generates: that its model keeps the rule and, for every translation but the first, that it gives the same four answers as the first.
A **proof file** holds a translation's proofs of its statements; an agent writes it, and no person approves it, since every run that checks the model checks it again.
**The proof system** is TLAPM, the TLA+ proof system [[3]], with the solvers it runs.
A guard's proofs are **accepted** where, for every translation, Spex finds its proof file one module of printable ASCII, loading and holding only what a proof file may, and the proof system proves everything in it and the statements from it.
That the proof system **proved** them is the proof system's own verdict, one condition of their being accepted.
A **kept fault** is a patch that plants a defect the guard must catch, and the kept faults together must **reproduce** every forbidden case on the code.
A **copy** is the code a run validates against the model, made outside the project.
The **time limit** is the seconds each run of a tool — TLC, TLC's parser or the proof system — each command and a copy's process may take.
An **input** is an item whose digest the **approval record** holds, the guard item, the rule or an item either cites directly, and a **result** is what the checks and the validation established.
A guard's **report file** is `report.json`, its verdict and what the checks found as data, which `spex verify --output` leaves for a program to read.
A guard's **model files** are its inputs, its guard file, its binding's declaration, its translations and its proof files, and its **check record** holds what the tools last established of it, by the digests of its model files, of the code the rule depends on and of its kept faults' inputs.
A guard's **kept faults' inputs** are its model files, the code the rule depends on, the files of its binding's folder, its probes and its kept faults.
A **sink** is a text by which the project's code reaches the effect a rule guards, as the declaration names it.
A guard's **drafters** are the agents that draft its translations and its **provers** those that write its proof files, and a **bundle** is the folder of files `spex guard bundle` writes for either.
The **facts** are what a translation may rest on of what the drafters read: the inputs, the declaration in TLA+, the comments of the declaration's `values` and `events`, and the code the rule depends on.
An **error** is what leaves a guard one that cannot be checked, which is no result: something wrong in its files or items, a Java or a TLC that cannot be had, a TLC's parser that Java does not run, something TLC cannot read or evaluate in a translation, or an error Spex did not expect while it checked the guard.
What a proof file is refused for is a reason its guard's proofs are not accepted, and no error.
Without the code, `spex verify` has TLC check the model, complete at the declared values, and the proof system prove the statements, for any values, not only the declared ones; what it does on a copy of the code is validating the code against the model.
**Name order**, and every order this package calls sorted, is by UTF-16 code unit, so `environments-100` comes before `environments-55`.
Approval here is a person's approval of a guard, not the live tool approvals of the `approvals` package.
This package owns the three commands and the files they read, not the `guard` skill that drafts a guard [[agent-skills-13](agent-skills.md#agent-skills-13)], not the usage that lists the commands [[cli-21](cli.md#cli-21)], and not any guard's own items, which stand in the package of the behavior they check.

## External Behavior

### Where a guard is kept

#### guards-1

Where a project keeps guards, the CLI shall read them from `guards/` at the project's root, taking as a guard every folder directly under `guards/` other than `bindings`, and naming it by that folder's name ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

| Kept | Where |
| --- | --- |
| the guard file: its binding, its time limit and each case's steps [[guards-10](#guards-10)] | `guards/<guard>/guard.yaml` |
| each translation [[guards-6](#guards-6)] | `guards/<guard>/translations/<name>.tla` |
| each translation's proof file [[guards-45](#guards-45)] | `guards/<guard>/proofs/<name>_proofs.tla` |
| each kept fault [[guards-11](#guards-11)] | `guards/<guard>/faults/<name>.patch` |
| the approval record [[guards-15](#guards-15)] | `guards/<guard>/approval.json` |
| the check record [[guards-75](#guards-75)] | `guards/<guard>/checked.json` |
| a binding's declaration and module [[guards-3](#guards-3)] [[guards-5](#guards-5)] | `guards/bindings/<name>/binding.yaml` and `binding.mjs` |
| a binding's probes [[guards-50](#guards-50)] | the paths its declaration's `probes` names, in the binding's folder or among the files a run copies [[guards-3](#guards-3)] |

- the root is the top level of the enclosing Git repository, or the current folder outside any, as `spex lint` targets it when it is given no path [[lint-1](lint.md#lint-1)];
- a guard's name is the ID of its guard item [[guards-2](#guards-2)];
- a translation's or kept fault's name is its file's name without the extension, and both are read in name order by that name, so `a` comes before `a-b`;
- the name of a guard, a binding and a kept fault is made of letters, digits, `.`, `_` and `-`, and starts with a letter or digit, and a translation's name is narrower [[guards-6](#guards-6)];
- a guard's folder holds `guard.yaml`, `translations/`, `proofs/`, `faults/`, `approval.json` and `checked.json` and nothing else, `translations/` holds `<name>.tla` files alone, `proofs/` holds `<name>_proofs.tla` files alone and `faults/` holds `<name>.patch` files alone, a `.DS_Store` file aside;
- a proof file's `<name>` is the name of one of the guard's translations, a translation with none being told where its proofs are checked [[guards-46](#guards-46)];
- these are errors that name the path: a proof file for no translation, as `guards/<guard>/proofs/<name>_proofs.tla: no translation <name>; a proof file is named after the translation it proves`, any other file in `proofs/`, as `<path>: only <name>_proofs.tla files are kept in this folder`, its `<name>` printed as it stands, and a `proofs` that is no folder, as `guards/<guard>/proofs: expected a folder`;
- a folder under `guards/` with no `guard.yaml` is still a guard, one that cannot be checked [[guards-18](#guards-18)];
- a binding's folder holds `binding.yaml`, may lack `binding.mjs` where the declaration names `tests` [[guards-5](#guards-5)], and else may still lack it [[guards-36](#guards-36)], and may hold other files, each copied with it [[guards-12](#guards-12)], no entry of it leading out of the project, links followed, which is an error naming the entry, `<path> leads out of the project`.

#### guards-2

When the CLI loads a guard, it shall read these spec items [[meta-11](../meta.md#meta-11)] from `specs/meta.md` and the files under `specs/packages/` at the root [[guards-1](#guards-1)], each one missing or out of place being an error that names it:

| Item | Which |
| --- | --- |
| the guard item | the item whose ID is the guard's name, in a Verification section [[meta-30](../meta.md#meta-30)] |
| the behavior item | the one item in the External Behavior or Internal Behavior section of the same file that the guard item cites, none or several being an error naming the guard item |
| each cited item | every other spec item cited by a link [[meta-16](../meta.md#meta-16)] in the body of the guard item or of the behavior item, one step only, a link to a decision record being no item |

- an ID that no item has, or that several items have, is an error naming it;
- an item's text, for its digest, runs from its heading line to the line before the next heading of the same or a shallower depth, with trailing blank lines dropped and line endings as LF;
- an item's **sentence**, for printing, is the first non-empty paragraph of its body, which ends at a blank line or before a list item, joined on one line, with each Markdown link replaced by its text, so that a citation prints as `[environments-41]`.

#### guards-37

When the CLI loads a guard, it shall read the cases of the guard item [[guards-2](#guards-2)] from that item's body, the one wording of an item it reads beyond IDs, sections and citations, each error below naming the item:

| Part | Read as |
| --- | --- |
| a case entry | a list item of the body, marked `-`, `*` or `+` with no indent, that starts with a kind word, `permitted`, `forbidden`, `允许` or `禁止`, and ` — ` after it, the dash being U+2014 with one space either side, together with the indented lines that follow it |
| its kind | `permitted` for the first word `permitted` or `允许`, `forbidden` for `forbidden` or `禁止`, the kind every report prints in those English words |
| its label | the text between the dash and the first colon after it — `:`, or in an entry whose kind word is `允许` or `禁止` the first of `:` and `：` — without the spaces at its two ends |
| its plain words | the text after that colon to the end of the entry, its lines joined by one space, each Markdown link replaced by its text, and one `;` or `.` at its end dropped, or in an entry whose kind word is `允许` or `禁止` one `;`, `.`, `；` or `。` |

- a list item a reader would take for a case and that is not written as one is an error, so that no case the item shows goes unchecked: any list item, with or without an indent, marked `-`, `*`, `+` or by a number, whose first word is `permitted` or `forbidden` in any letter case, or which starts `允许` or `禁止` with no Han character next;
- that error is said as `<item>: the list entry '<line>' starts with <word> and is not written as a case: a case is a list item with no indent, '- <kind> — <label>: <the case in plain words>', the dash being — with one space either side`, `<word>` being the kind word as written and `<kind>` the same in lower case;
- any other list item is no case and is passed over;
- the cases keep the order the item gives them, which is the order they are checked and printed in everywhere;
- a label is compared as written, character by character;
- these are errors too: a case entry with no colon after its label, an empty label, a case with no plain words, a label two cases share, an item with no permitted case, and an item with no forbidden case.

### The binding

#### guards-3

Each binding shall declare, in its `binding.yaml`, what it can cause and observe, the files a run copies, the code the rule depends on among them, the commands that build the copy, its probes, the command that runs the project's tests with them on and the sinks of the guarded effect ([DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md)):

| Key | Holds |
| --- | --- |
| `format` | `1` |
| `values` | named sets of values, each a mapping of the keys below |
| `events` | each event by name, with `params`, the named values it is caused with and their types, and `effect`, the named fields observed of it and their types |
| `files` | the project files a run copies, a list of paths, each relative to the root and written with `/`, a folder copied whole |
| `code` | the code the rule depends on: a list of paths, each a file or folder that is an entry of `files` or under one, written as an entry of `files` is; where it is left out or is an empty list, every file of `files`, or under one, but a probe |
| `commands` | the commands that build the copy, run in order, each a list of one word or more, the program first, run without a shell [[guards-12](#guards-12)] |
| `probes` | each probe, a file holding code that writes a line or works out what one holds [[guards-50](#guards-50)], compiled or loaded only in tests: a list of one path or more, each relative to the root and written with `/` |
| `tests` | the command that runs the project's tests with the probes on [[guards-53](#guards-53)], one command as an entry of `commands` is written |
| `sinks` | each sink, a text no file of `files` may hold unless held apart [[guards-83](#guards-83)]: a list of one string or more, each of one or more printable ASCII characters, U+0020 to U+007E, with no space at either end |
| `apart` | the files that may hold a sink though no code the rule depends on, such as a test of the sink, which this exempts from that search and from nothing else: a list of paths, each written and held to the rules as a path of `code` is |

| Key of a `values` set | Holds |
| --- | --- |
| `declared` | its declared values, a list of one string or more |
| `order` | left out where the set has no order, else its order, `text` or `{ parts: "<separator>" }`, the separator being one or more printable ASCII characters, U+0020 to U+007E |

| Order | Of any two values of the set, `a` comes before `b` when |
| --- | --- |
| `text` | `a` comes before `b` in name order |
| `{ parts: "<separator>" }` | split at every `<separator>`, `a`'s part comes before `b`'s in name order at the first place their parts differ, or, where every part of the one with fewer parts is the same as the other's at its place, `a` has fewer parts |

| Type | Its values |
| --- | --- |
| `bool` | true and false |
| `<a>..<b>` | the whole numbers from `a` to `b`, both included, with `a` no greater than `b` and neither beyond 2147483647 either side of zero, the widest TLC holds |
| the name of a `values` set | the declared values of that set, the set being any values in the declaration in TLA+ [[guards-8](#guards-8)] |
| `set of` that name, or `set of <a>..<b>` | every set of those |
| `<type>?` | the type's values and the missing value |

- `values`, `files`, `code`, `commands`, `probes`, `tests`, `sinks` and `apart` may be left out, as may an event's `params` and `effect`, `events` names at least one event, `probes` and `tests` stand together or not at all, `apart` stands only with `sinks`, and any other key is refused;
- a declaration that names no `files` loads, and no copy can then be made [[guards-36](#guards-36)];
- `?` is written once, at the end, so `set of <name>?` is a set that may be missing;
- there is no map, no set of sets and no set of `bool`;
- `{ parts: "/" }` puts `acme/kit` before `acme-x/kit`, and `text` puts them the other way;
- where a set has an order, each of its declared values is listed before every one the order puts after it;
- the name of a `values` set, a param or an effect field is a lowercase letter followed by letters and digits, and an event's name is a letter followed by letters, digits and `_`;
- no param is named `event`, and the names a `values` set takes in the declaration in TLA+ are free [[guards-8](#guards-8)];
- each path of `files` is listed once, exists in the project, stays inside it, links followed, and has no `node_modules` or `.git` part, a path that leads out of the project being refused as `files: '<path>' leads out of the project`;
- no path of `files` is `guards` or under it, links followed, the binding's folder being copied by itself [[guards-12](#guards-12)] and no code under test, and such an entry is an error naming the file and the entry;
- each path of `code` is listed once, is held to the rules of a path of `files` above, a path that is not in the project being refused as `code: '<path>' is not in the project`, and is an entry of `files` or under one, links followed, a path that is not being refused as `code: '<path>' is not among the files a run copies`;
- a probe, by its declared path or any path that leads to it through links, is never part of the code the rule depends on, whether `code` names a path, is left out or names no path;
- a `values` set is refused as below, after the file's name, `<set>` being its name, `<value>` a declared value, `<a>` and `<b>` two declared values listed one after the other, `<data>` what the file holds there as JSON, cut to its first 77 characters and `...` where it is longer than 80, or `nothing` where it holds none, and `<order>` the order as its row above writes it, the separator as JSON writes a string, while `<the declared values>` and `<separator>` are printed as they stand:

| Refused | Said as |
| --- | --- |
| a set written as a list | `values <set>: a set is written as a mapping, not a list: declared: [<the declared values>], with order: text or order: { parts: "<separator>" } where the set is ordered` |
| a set that is no mapping | `values <set>: expected a mapping, found <data>` |
| a key of a set other than `declared` and `order` | `values <set>: unknown key '<key>'` |
| `declared` left out, or no list | `values <set>: declared: expected a list of values, found <data>` |
| `order` neither `text` nor a mapping holding `parts` alone | `values <set>: order must be text or { parts: "<separator>" }, found <data>` |
| a separator that is no string of one or more printable ASCII characters | `values <set>: order: parts must be one or more printable ASCII characters, found <data>` |
| a name that is not allowed | `values: '<set>' is not a name (a lowercase letter, then letters and digits)` |
| the name `bool`, `set` or `of` | `values: '<set>' is a word types are written with` |
| an empty list of declared values | `values <set>: a set needs at least one value` |
| a declared value that is no string | `values <set>: a value is a plain string, found <data>` |
| a declared value `none`, `true` or `false` | `values <set>: '<value>' cannot be a value` |
| a declared value that is empty, has a space at either end, or holds a character other than printable ASCII | `values <set>: <value as JSON writes it> cannot be a value (printable ASCII, no space at either end)` |
| a declared value that holds a backtick, which TLC does not read in a string as written | `values <set>: <value as JSON writes it> cannot be a value (no backtick: TLC does not read one in a string as written)` |
| a declared value listed twice in its set | `values <set>: '<value>' is listed twice` |
| a declared value also in an earlier set | `values <set>: '<value>' is also in values <other>; a value belongs to one set` |
| declared values out of their set's order | `values <set>: '<a>' is listed before '<b>', which comes first in the order <order>; list the declared values in that order` |

- `probes` and `tests` are refused as below, after the file's name, `<data>` as for a `values` set and `<path>` a path as written:

| Refused | Said as |
| --- | --- |
| `probes` that is no list of one string or more | `probes: expected a list of one path or more, found <data>` |
| a path that is absolute, holds `\`, or has an empty, `.`, `..`, `node_modules` or `.git` part | `probes: '<path>' must be a path inside the project, written with '/'` |
| a path listed twice | `probes: '<path>' is listed twice` |
| a path that is no file | `probes: '<path>' is no file of the project` |
| a path that leads out of the project, links followed | `probes: '<path>' leads out of the project` |
| a path neither under the binding's folder nor one of `files` or under one | `probes: '<path>' is not copied: list it under files, or keep it in the binding's folder` |
| the binding's `binding.yaml` or `binding.mjs` | `probes: '<path>' is the binding's declaration or its module` |
| `tests` that is no list of one string or more | `tests: expected one command, a list of one word or more, the program first, found <data>` |
| `probes` without `tests` | `probes: a binding with probes names the command that runs the project's tests with them on, as tests: [<program>, <word>, …]` |
| `tests` without `probes` | `tests: a binding with a test command names each probe, as probes: [<path>, …]` |

#### guards-4

Wherever a value of a declared type is written as YAML or JSON — a step's params and effect in the guard file, the params a binding's module is given and the effect it returns, and a record's params and effect in a probe's line [[guards-50](#guards-50)] — the CLI shall read and write it by its type:

| Type | Written as |
| --- | --- |
| `bool` | a boolean |
| `<a>..<b>` | an integer in the range |
| the name of a `values` set | one of its declared values |
| a set | a list without repeats, in any order, read into the declared order of its members |
| the missing value | `null` |

- anything else is not a value of the type;
- in a probe's line, a value of a `values` set is any string that can be a value, printable ASCII, not empty, with no space at either end and no backtick, and not `none`, `true` or `false`, a declared one or not;
- the **declared order** of a type's values is the missing value first, false before true, whole numbers rising, the declared values of a set as the declaration lists them, which for a set with an order is that order [[guards-3](#guards-3)], and sets by size and then by their members in order;
- the declared order of an event's effects is by the value of its first declared field, then of its second, and so on.

#### guards-5

Each binding's module, the `binding.mjs` beside its declaration, shall export what a run calls to drive the code:

| Export | Called |
| --- | --- |
| `start()` | before each sequence, to return a fresh state of the module's own for that sequence |
| `events.<event>(state, params)` | to cause one declared event with its params, and return the observed effect, an object holding every declared field [[guards-4](#guards-4)] |
| `stop(state)` | after each sequence, however it ended, where the module exports it |

- each may return at once or later, as a promise;
- `events` holds one function for each declared event, as a property of its own;
- an event that declares no effect field may return nothing, which is taken as the effect with no field;
- a binding may have no module: where its declaration names `tests` [[guards-3](#guards-3)] and its folder holds no `binding.mjs`, it has probes alone, and its cases are seen in the tests' sequences of records [[guards-21](#guards-21)];
- a fresh state keeps nothing of an earlier sequence, so the same sequence caused again gives the same effects [[guards-22](#guards-22)];
- the module is loaded from the copy, at the path it has in the project, and reaches the project's code by relative path alone [[guards-12](#guards-12)];
- what the module leaves under the OS temp folder goes with the copy [[guards-12](#guards-12)];
- a binding with no `binding.mjs` and no `tests`, and a module that does otherwise, is a failing binding [[guards-36](#guards-36)].

#### guards-36

When a binding lacks what a test on the code needs, or its command, its module, its test command or its probes do not do what its declaration, its exports and the probe's lines promise [[guards-3](#guards-3)] [[guards-5](#guards-5)] [[guards-50](#guards-50)], the CLI shall find a **failing binding**, with the cause of its case:

| Part | Fails when | Cause, as printed |
| --- | --- | --- |
| the binding | its folder holds no `binding.mjs` and its declaration names no `tests` | `no binding.mjs and no tests` |
| the declaration | it names no `files` | `the declaration names no files` |
| the copy | it cannot be made | `the copy could not be made: <cause>` |
| a command | it cannot start | `command <n> (<words>) could not start: <cause>` |
| a command | it ends with a non-zero status, or without one | `command <n> (<words>) ended with status <n>[: <cause>]`, or `command <n> (<words>) ended early[: <cause>]` |
| the module | it does not load | `binding.mjs does not load: <cause>` |
| the module | it exports no `start` function, no `events`, no function for a declared event, or a `stop` that is no function | `binding.mjs exports no start function`, `binding.mjs exports no events`, `binding.mjs exports no function for event <event>`, `binding.mjs exports a stop that is not a function` |
| a call | `start`, an event function or `stop` throws | `start threw: <cause>`, `<event> threw: <cause>`, `stop threw: <cause>` |
| an effect | the returned value is not the declared effect: a field missing, a field too many or a value out of its type [[guards-4](#guards-4)] | `<event> returned what is not its declared effect: <cause>` |
| the copy's process | it ends before every sequence was caused | `the process ended before every sequence was caused[ (status <n>)][: <cause>]` |
| the test command | it cannot start [[guards-53](#guards-53)] | `the test command (<words>) could not start: <cause>` |
| a probe's line | it has no sequence or no place, or is refused [[guards-51](#guards-51)] | `a probe wrote what is no line of the binding: <file>:<line>: <cause>[, and <n> more line[s]]`, the first such line in the order of files and lines with the count of the others |
| the folder of records | an entry of it is no file named `<name>.jsonl` [[guards-51](#guards-51)] | `<entry> in the folder of records is no file of records`, the entry's name as JSON writes a string where it holds a character other than printable ASCII |
| the folder of records | it cannot be listed, or a file of it cannot be read to its end | `the folder of records could not be read: <cause>`, `<cause>` being the system's own words for it with a path under the run's fresh folder told from the copy, and nothing of the folder is then read or told [[guards-51](#guards-51)] |
| the tests | they end, the folder of records was read, and no sequence was written [[guards-53](#guards-53)] | `the tests wrote no sequence of records: a probe appends its lines to a file <name>.jsonl in the folder SPEX_RECORDS names` |

- each of the rows from the first to that of the copy's process ends the tests on that copy, and each of the last five ends nothing: the module's records and every sequence read are judged all the same;
- the first two are found, in that order, before any copy is made, and no copy is then made, so that a guard's translations can be checked before its module is written;
- the cause given for a command or process that ended early is the last line of its standard error that is neither a `Node.js v…` line nor a stack line starting with `at `;
- a path a cause names inside the copy's fresh folder [[guards-12](#guards-12)], as a path or as a `file:` URL, is printed relative to the copy, as `src/lock.mjs` for a copied file, so that the cause is the same in every run;
- a sequence's own failure is found before a failure of the `stop` that follows it;
- what the copy's process observed before a failing binding stands [[guards-23](#guards-23)];
- a timeout is not a failing binding [[guards-12](#guards-12)].

#### guards-83

Where a binding names `sinks` [[guards-3](#guards-3)], when `spex verify` loads a guard of that binding at step 1 [[guards-17](#guards-17)], after any agent's command for it [[guards-64](#guards-64)] and whatever steps run [[guards-63](#guards-63)], the CLI shall leave the guard one that cannot be checked [[guards-18](#guards-18)] while a file searched holds a sink and is not held apart, with the error `binding.yaml: sinks: <path> holds '<sink>' outside the code the rule depends on — list it under code, or under apart` ([DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md)):

- the files searched are those of `files`, or under one, links followed and entries left out as a run copies them [[guards-12](#guards-12)], and not the binding's folder, which a run copies beside them;
- a file is held apart where it is of the code the rule depends on [[guards-75](#guards-75)], is a probe, stands under `guards/`, links followed, or is a path of `apart` or under one;
- a file holds a sink where its bytes hold the sink's bytes, compared byte for byte, wherever they stand, a comment, a string or a file that is no text among them;
- `<path>` is the first such file in sorted order, relative to the root and written with `/`, and `<sink>` the first sink it holds as `sinks` lists them;
- a file that cannot be read is an error naming it, `binding.yaml: sinks: <path>: <what the system said>`;
- `spex approve` and `readGuards` [[guards-73](#guards-73)] read `sinks` and `apart` as they read the declaration and search no file.

### Probes and their records

#### guards-50

Where `SPEX_RECORDS` is set and not empty, each probe shall write a line for each sequence a test makes, for its start, for each declared event the code completes and for its end, each line one JSON object appended to a file of its own process directly in the folder `SPEX_RECORDS` names ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md), [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

```json
{"spex":"start","seq":"7","n":0,"test":"TestTransfer"}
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
| `params` | a record | a value for every declared param and no other, written as [[guards-4](#guards-4)] says; may be left out where the event declares none |
| `effect` | a record | a value for every declared effect field and no other, written alike; may be left out where the event declares none |

| Question | Answer |
| --- | --- |
| where | `SPEX_RECORDS` holds the absolute path of a folder that is empty when the tests start, and every process the tests start inherits it [[guards-53](#guards-53)] |
| when | only where `SPEX_RECORDS` is set and not empty, so the project's own runs of its tests write nothing |
| which file | one for each process, directly in that folder, named `<name>.jsonl`, `<pid>.jsonl` being the usual one |
| how | each line appended whole by one write: one JSON object, UTF-8, ended by LF |
| tests that run at once in one process | they share the file, their lines in any order; the probe keeps one counter for each sequence and guards counter and write with one lock |
| two processes | each has its own file, and since a sequence is one `seq` of one file, both may number their sequences from 1 |

- a line holds no other key, and its keys may stand in any order;
- the order of lines in a file is not read: `seq` and `n` alone place a line;
- the end's place is one past the last record's, so a record lost before the end leaves a gap [[guards-52](#guards-52)];
- a test writes the start where it makes the code fresh, in the state the model starts in, keeps the `seq` with the instance it made, and writes the end in its tear-down;
- every file holding code that writes a line or works out what one holds is a probe the declaration names [[guards-3](#guards-3)], such as a helper the tests call to cause an event and record it, and so is a test that gives a probe what the code returned or causes an event other than through a probe, while a test that only calls the probes, with the values each event is caused with, is none;
- a process ended while it writes leaves its last line without a line end, and that sequence without its end [[guards-51](#guards-51)].

#### guards-51

When `spex verify` reads a copy's folder of records [[guards-12](#guards-12)], it shall read its entries in name order, each file `<name>.jsonl` line by line, and read each line by the first row of these two tables that holds, a line of the first table being read into no sequence and a line of the second being **refused**: it keeps its sequence and its place, and nothing else of it is read ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| A line with no sequence or no place | Cause, said after `<file>:<line>: ` |
| --- | --- |
| the text after the file's last LF | `the line is cut short: it has no line end` |
| no JSON | `it is no JSON` |
| JSON and no object | `it is no JSON object` |
| a `spex` that is none of the three | `"spex" must be "start", "record" or "end", found <data>` |
| a `seq` that is no string of 1 to 200 characters | `"seq" must be a string of 1 to 200 characters, found <data>` |
| an `n` that is no whole number from 0 | `"n" must be a whole number from 0, found <data>` |

| A refused line | Cause, said after `<file>:<line>: ` |
| --- | --- |
| it holds a key its kind does not take | `unknown key "<key>"` |
| a start whose `test` is no string | `"test" must be a string, found <data>` |
| it names an event the binding does not declare | `the binding declares no event <data>` |
| `params` or an `effect` that is no JSON object | `event <event>: params: expected named values, found <data>`, or the same after `effect:` |
| a param or an effect field the event does not declare | `event <event>: params: '<name>' is not declared`, or the same after `effect:` |
| a declared param or effect field without a value | `event <event>: params: no value for '<name>'`, or the same after `effect:` |
| a value out of its type: a number out of its range, a string for a `bool`, `null` where the type has no `?` | `event <event>: params: <field>: expected <type>, found <data>`, or the same after `effect:` |
| a set with a value twice | `event <event>: params: <field>: a value repeats in <data>`, or the same after `effect:` |
| for a `values` set, a string that cannot be a value [[guards-4](#guards-4)] | `event <event>: params: <field>: <the string as JSON writes it> cannot be a value (printable ASCII, no space at either end)`, or the same with `(no backtick: TLC does not read one in a string as written)` for a string holding a backtick, or `event <event>: params: <field>: '<value>' cannot be a value` for `none`, `true` and `false`, or the same after `effect:` |
| for a `values` set, a declared value of another set | `event <event>: params: <field>: '<value>' is a declared value of values <other>; a value belongs to one set`, or the same after `effect:` |
| for a `values` set, a value an earlier line of this copy recorded under another set | `event <event>: params: <field>: '<value>' is recorded as a value of values <a> and of values <b>; a value belongs to one set`, or the same after `effect:` |

- `<file>` is the entry's name, `<line>` the line's number in it from 1, `<data>` what the line holds there, cut as [[guards-3](#guards-3)] cuts it, `<event>` the event's name, and `<type>` the field's type as [[guards-3](#guards-3)] writes it;
- of a line's faults the first is told, in this order: a key, the `test`, the event, then `params` before `effect`, and in each a name not declared before the declared ones in name order;
- a line ends at LF, a CR before the LF is not read, and an empty line is passed over;
- where a key stands twice in a line, the last is read;
- an event's name, a param's and a field's are looked up among the declared ones alone, so a name every object has, as `constructor`, is an event the binding does not declare;
- a value of a `values` set outside its declared values is no fault, and the record is taken with it [[guards-54](#guards-54)];
- an entry that is no file named `<name>.jsonl` is not read, and each line of either table is a cause of a failing binding [[guards-36](#guards-36)];
- where the folder cannot be listed, or a file of it cannot be read to its end, no line of the folder is read into a sequence and no entry or line of it is told, which is one cause of a failing binding [[guards-36](#guards-36)];
- every other line stands: a line of either table spoils its own sequence from its place on [[guards-52](#guards-52)], and no other.

#### guards-52

When `spex verify` has read a copy's folder of records [[guards-51](#guards-51)], it shall make a sequence of records of the lines of each file that share a `seq`, find it whole or not by the first row of this table that holds, and hand TLC the records that row names [[guards-54](#guards-54)] ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Not whole when, the first that holds | `<why>` | Records handed to TLC |
| --- | --- | --- |
| place 0 holds no start | `it has no start` | none |
| place 0 holds two starts or more, and no other line | `its start is written twice` | none |
| place 0 holds a start and another line | `place 0 is written twice` | none |
| its start is refused | `its start cannot be read` | none |
| at the lowest place `k` from 1 that one of the next five rows holds of, the first of them: | | |
| no line stands at `k`, below the highest place | `place <k> is missing` | places 1 to `k`−1 |
| two lines or more stand at `k` | `place <k> is written twice` | places 1 to `k`−1 |
| the line at `k` is refused | `place <k> cannot be read` | places 1 to `k`−1 |
| the line at `k` is a start | `place <k> is a second start` | places 1 to `k`−1 |
| the line at `k` is an end, below the highest place | `a line stands after its end` | the records before that end |
| none of those, and the highest place holds no end | `it has no end` | every record |
| none of those | — it is **whole** | every record |

- a sequence's places are the `n` of the lines read into it, refused lines among them;
- a start and an end alone are a whole sequence with no record;
- without one fresh start the model has no state to walk from, so no record of such a sequence is judged;
- the records handed to TLC are judged, so a violation among them stands [[guards-55](#guards-55)], and the others are counted as not judged [[guards-57](#guards-57)];
- each sequence the copy's process caused to its end [[guards-12](#guards-12)] is also a whole sequence of records, its events with their params and observed effects in order, every record handed;
- a sequence of the tests is named `"<test>" (<file>, seq "<seq>")`, or `(<file>, seq "<seq>")` where none of its start lines names a test, `<test>` being the `test` of its first start line that names one, and `<test>` and `<seq>` as JSON writes a string;
- a sequence the module caused is named `the module, the permitted case "<label>"`, `the module, the forbidden case "<label>"`, or `the module, step <k> of the model`, `<k>` counting the steps of the model in the order they are caused [[guards-22](#guards-22)];
- the sequences of a copy are numbered in one order: the module's first, each case it caused in the item's order, permitted and forbidden alike [[guards-21](#guards-21)], and then each step of the model, then the tests', files in name order and, in a file, by the line of each sequence's first line.

### The declaration in TLA+

#### guards-8

When `spex verify` makes a run of TLC, TLC's parser or the proof system for a guard [[guards-40](#guards-40)], it shall generate the declaration in TLA+ that the run holds, the file `Declaration.tla`, from the binding's declaration [[guards-3](#guards-3)] by the rules below, every `values` set a parameter of it that holds any values, the same declaration always giving the same bytes, as this declaration of a binding `lock` gives the file under it ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

```yaml
format: 1
values:
  user: { declared: [ann, bob, cy], order: text }
events:
  take:
    params: { who: user }
    effect: { granted: bool, holder: user?, waiting: set of user }
  leave:
    params: { who: user }
    effect: { holder: user?, queue: 0..2 }
  reset: {}
files:
  - src
```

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

| Declared | Written |
| --- | --- |
| a `values` set `xyz` with an order, in the order of `values` | the lines `user` gives above with `Xyz` for `User`: `Xyz`, any set of values, and `XyzBefore(x, y)`, that `x` comes before `y`, as constants; the four assumptions `XyzNotMissing`, `XyzBeforeIrreflexive`, `XyzBeforeTransitive` and `XyzBeforeTotal`, that `Missing` is not in the set and that the order is strict and total on it; `XyzSets`, its finite subsets; and `XyzFirst(S)`, the member of a nonempty finite set of them that comes first in the order; `Xyz` being the name with its first letter in upper case |
| a `values` set `xyz` without an order, in the order of `values` | the lines below, with no `XyzBefore`, no assumption on an order and no `XyzFirst` |
| a string | a TLA+ string, with `\` written `\\` and `"` written `\"` |
| `bool` | `BOOLEAN` |
| `<a>..<b>` | `(a..b)`, a negative bound in parentheses, as `((-2)..3)` |
| the name of a `values` set | `Xyz` |
| `set of` the name of a `values` set | `XyzSets` |
| `set of <a>..<b>` | `(SUBSET (a..b))` |
| `<type>?` | `(<type> \cup {Missing})` |
| the events, in declared order | `Events`, one set of records for each event, joined by `\cup`, a record's field `event` holding the event's name and its other fields the params |
| the effects, in declared order | `Effects(e)`, one `CASE` arm for each event giving the set of records of its effect fields, and `{<<>>}` for an event with no effect field, whose one effect is `<<>>` |

```tla
\* values.xyz: any set of values, in no order the binding declares.
CONSTANT Xyz
ASSUME XyzNotMissing == Missing \notin Xyz
XyzSets == {S \in SUBSET Xyz : IsFiniteSet(S)}
```

- each set's lines follow an empty line, and no declared value and no order is written in the file: every run but a run of records gives each set its declared values and each order the one its declared values are listed in [[guards-40](#guards-40)], a run of records gives each its values and order [[guards-54](#guards-54)], and the assumptions are all the file assumes of them;
- so a proof can use of `Missing` only that it is in no `values` set: that `Missing` is neither `TRUE` nor `FALSE`, no whole number and no set, and that two `values` sets share no value, hold in every run of TLC [[guards-40](#guards-40)] and are assumed in no proof, so a statement that needs one of them is not proved [[guards-46](#guards-46)], and a rule that needs an optional truth value or number present says so as membership in its type, as `f.flag \in BOOLEAN`, which TLC finds FALSE of `Missing` and which needs no such assumption;
- an event is a flat record, so `e.event` is its name and `e.<param>` a param;
- `Missing` is the value of a field of a type `<type>?` that holds nothing, and every `.cfg` file makes it a value equal to nothing else [[guards-40](#guards-40)], so `Missing = x` is FALSE for every other `x`, without an error;
- a `values` set takes, with or without an order, the names `Xyz`, `XyzBefore`, `XyzFirst`, `XyzSets`, `XyzNotMissing`, `XyzBeforeIrreflexive`, `XyzBeforeTransitive`, `XyzBeforeTotal`, and in Spex's own files `SpexXyzValues`, `SpexXyzOrder`, `SpexXyzBefore`, `SpexXyzPlace`, `SpexXyzOnce` and `SpexXyzNotMissing` [[guards-40](#guards-40)] [[guards-54](#guards-54)];
- a `values` set one of whose names is one of the reserved names below, or a name another set takes, is refused when the guard loads, as `values: '<set>' cannot name a values set: the declaration in TLA+ would define <Name>, which is taken`, or `…, as values <other> does` [[guards-18](#guards-18)];
- the reserved names are those TLA+ itself, the declaration's fixed names, a translation's seven operators, the modules a translation or Spex's own files load, Spex's own files, the statements a proof file proves and the module `TLAPS` that proof files extend define, `S`, the name the declaration gives a set it speaks of, and the words of TLC's configuration file, where a `.cfg` file names a set [[guards-40](#guards-40)].

```text
Missing Events Effects Start Legal Effect After When While Shall Nat Int Seq Len Head Tail Append
SubSeq SelectSeq IsFiniteSet Cardinality Print PrintT Assert JavaTime TLCGet TLCSet Permutations
SortSeq RandomElement Any ToString TLCEval T M Form Agrees Applies Forbidden Same Difference Row
Init Take Land Next Agree Declared Kept Reached Judge S INIT NEXT SPECIFICATION INVARIANT INVARIANTS
PROPERTY PROPERTIES CONSTRAINT CONSTRAINTS ACTION_CONSTRAINT ACTION_CONSTRAINTS SYMMETRY VIEW ALIAS
POSTCONDITION CHECK_DEADLOCK F state first other RuleInit RuleNext RuleSpec RuleAt KeepsRule
AgreeInit AgreeNext AgreeSpec AgreeAt RuleProved AgreementProved SpexKeepsRule SpexAgrees AllIsa
AllIsaT AllProvers AllProversT AllSMT AllSMTT Auto AutoBlast AutoUSE Blast CdotWrapper ENABLEDaxioms
ENABLEDrewrites ENABLEDrules EnabledWrapper ExpandCdot ExpandENABLED Force Isa IsaM IsaMT IsaT
IsaWithSetExtensionality Lambdify LevelComparison PTL PropositionalTemporalLogic SMT SMTT
SimpleArithmetic Simplification SimplifyAndSolve SlowAuto SlowBlast SlowForce SlowSimplification
SlowSimplifyAndSolve SlowZenon SlowerAuto SlowerBlast SlowerForce SlowerSimplification
SlowerSimplifyAndSolve SlowerZenon SlowestAuto SlowestBlast SlowestForce SlowestSimplification
SlowestSimplifyAndSolve SlowestZenon Spass SpassT Trivial VerySlowZenon Yices YicesT Zenon ZenonT
Zipper ZipperT veriT veriTT SetExtensionality NoSetContainsEverything RuleTLA1 RuleTLA2 RuleINV1
RuleINV2 RuleWF1 RuleSF1 RuleWF2 RuleSF2 RuleInvImplication RuleStepSimulation ACTION ASSUME
ASSUMPTION AXIOM BOOLEAN BY CASE CHOOSE CONSTANT CONSTANTS COROLLARY DEF DEFINE DEFS DOMAIN ELSE
ENABLED EXCEPT EXTENDS FALSE HAVE HIDE IF IN INSTANCE LAMBDA LEMMA LET LOCAL MODULE NEW OBVIOUS
OMITTED ONLY OTHER PICK PROOF PROPOSITION PROVE QED RECURSIVE STATE STRING SUBSET SUFFICES TAKE
TEMPORAL THEN THEOREM TRUE UNCHANGED UNION USE VARIABLE VARIABLES WITH WITNESS
```

### A translation

#### guards-6

Each translation shall be one TLA+ file [[1]], `guards/<guard>/translations/<name>.tla`, named in TLA+ as the file is, that defines the seven operators [[guards-7](#guards-7)] over the declaration in TLA+ [[guards-8](#guards-8)], in this form, its characters read from the whole text and the rest from the text with every comment and every string's content blanked out ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Part | Rule | The error, said after the file |
| --- | --- | --- |
| the name | a lowercase letter, then lowercase letters, digits and `_` | `a translation's name is a lowercase letter, then lowercase letters, digits and _` |
| the name | none of `declaration`, `naturals`, `integers`, `reals`, `finitesets`, `sequences`, `bags`, `tlc`, `tlcext`, `randomization`, `realtime` and `toolbox`, none of the proof system's standard modules `tlaps`, `naturalsinduction`, `wellfoundedinduction`, `finitesettheorems`, `sequencetheorems`, `functiontheorems`, `functions`, `folds` and `bagstheorems`, and not starting with `spex` | `'<name>' is the name of a file TLC or Spex loads; pick another` |
| the name | not ending in `_proofs`, the name of a proof file's module [[guards-45](#guards-45)] | `'<name>' is the name of a proof file; pick another` |
| its characters | printable ASCII, U+0020 to U+007E, and line ends alone, comments and strings included, so no TAB | `it holds the character U+<hex>: a translation holds only printable ASCII characters and line ends, which TLC and the proof system read alike`, at the first other character, `<hex>` being its code point in upper-case hex of four digits or more |
| its module | the word `MODULE` once in the file, comments and strings included, in a line that holds only `---- MODULE <name> ----`, with four dashes or more either side, `<name>` being the file's name, and before that line only blank lines and lines that start with `\*` | `the word MODULE stands once in the file, in its line ---- MODULE <name> ----, after blank lines and \* comment lines alone` |
| the words `INSTANCE`, `CONSTANT`, `CONSTANTS`, `VARIABLE`, `VARIABLES`, `ASSUME`, `ASSUMPTION`, `AXIOM`, `THEOREM`, `LEMMA`, `PROPOSITION`, `COROLLARY`, `CHOOSE`, `ENABLED` and `UNCHANGED`, and the prime `'` | none is used | `<WORD> is not for a translation: <why>`, at its first place, the prime being said as `'` |
| the operators `Start`, `Legal(s, e)`, `Effect(s, e)`, `After(s, e)`, `When(e)`, `While(s, e)` and `Shall(s, e, f)` | each is defined at the start of a line | `it does not define <Operator(params)>` |
| an operator's parameters | as many as the row above shows, under any names | `it defines <Operator> with <n> parameter[s], not as <Operator(params)>`, at its definition |
| what it loads | `Declaration`, `Naturals`, `Integers`, `FiniteSets` and `Sequences` alone, as TLC reports it [[guards-42](#guards-42)] | as [[guards-42](#guards-42)] says |

| Word | `<why>` |
| --- | --- |
| `INSTANCE` | `a translation loads only what it extends` |
| `CONSTANT`, `CONSTANTS` | `a translation declares no constant` |
| `VARIABLE`, `VARIABLES` | `a translation declares no variable` |
| `ASSUME`, `ASSUMPTION`, `AXIOM` | `a translation assumes nothing` |
| `THEOREM`, `LEMMA`, `PROPOSITION`, `COROLLARY` | `a translation states no theorem` |
| `CHOOSE` | `choose among values with <Values>First, by the order the binding declares, so no answer rests on TLC's own order` |
| `'`, `ENABLED`, `UNCHANGED` | `a translation speaks of the state it is given, never of the next` |

- an error in the name is found when the guard loads, and the others by `spex approve` [[guards-16](#guards-16)] and by `spex verify` [[guards-42](#guards-42)], each making the guard one that cannot be checked [[guards-18](#guards-18)];
- an error with a place is said as `<file>:<line>:<col>: <error>`, lines and columns counted from 1, and errors are listed in the file's order, those without a place first;
- a line ends at LF, CRLF or a lone CR, as TLC reads it, so a `\*` comment ends where TLC ends it and a place Spex names is the one TLC names;
- outside a comment and a string, a prime is TLA+'s mark of the next state and nothing else;
- TLC's parser counts a column for each character and the proof system's parser for each byte, so a character of more than one byte moves what follows it on its line for the proof system alone, and a list of `/\` or `\/` set under one another would be read two ways;
- TLC's parser and the proof system find a module by the word `MODULE`, read no comment before a module begins, and take a module's name from the line after the word, so the word is counted wherever it stands and nothing before its line can open a comment for Spex alone;
- a translation may define other operators of its own, under names the declaration in TLA+ and the files it loads do not define;
- a comment is not read, so a drafter may name there the item or the code a branch translates.

#### guards-7

Each translation's seven operators shall say, in values of the declaration in TLA+ [[guards-8](#guards-8)], the first four what the code does as far as the rule depends on it, the model, and the last three what the rule's item says, the rule, clause by clause as its item reads ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md), [DR-257](../decisions/257-the-model-follows-the-code.md)):

| Operator | Gives | Says | TLC evaluates it |
| --- | --- | --- | --- |
| `Start` | a value | the model's starting state | once |
| `Legal(s, e)` | TRUE or FALSE | the event `e` can happen in state `s` at all | for every state the model reaches and every `e \in Events` |
| `Effect(s, e)` | a member of `Effects(e)` | the one effect the code gives at `e` in `s` | only where `Legal(s, e)` |
| `After(s, e)` | a state | the state after it | only where `Legal(s, e)` |
| `When(e)` | TRUE or FALSE | the rule's When clause | only where `Legal(s, e)` |
| `While(s, e)` | TRUE or FALSE | the rule's Where and While clauses, in the state before the event | only where `Legal(s, e)` and `When(e)` |
| `Shall(s, e, f)` | TRUE or FALSE | the effect `f` is what the rule requires | only where `Legal`, `When` and `While` hold, for any `f \in Effects(e)` |

- a state is `Start` or a value `After` gave, its shape is the translation's own, and the states of two translations are never compared, only their answers;
- the rule **applies** at a step where `When(e) /\ While(s, e)`, and the effect `f` is **forbidden** there where `~Shall(s, e, f)`;
- `Legal` says what cannot happen at all, never what the code declines to do: an event at which the rule can apply is legal wherever the rule's Where and While clauses can hold, whatever the code decided, or left out, before it, and what the code decided shows in the event's effect, as that nothing was published, so that code doing what the rule forbids gives a violation and not a difference from the model; a forbidden case's last step must be legal with the rule applying [[guards-20](#guards-20)], and a kept fault must reproduce it as an effect the rule forbids [[guards-71](#guards-71)];
- the model reaches finitely many states at the declared values, or TLC does not end and is stopped at the time limit [[guards-38](#guards-38)];
- a `values` set is a type and no list of who takes part, so a translation gives the same four answers at a step whatever values a set holds beyond those the step's state, event and effect hold: TLC judges every sequence of a copy over all the values the copy's records hold [[guards-54](#guards-54)], who or what takes part is read from the events into the state, and no tool checks this;
- TLC stops, and the guard cannot be checked [[guards-18](#guards-18)], at an expression it cannot evaluate: `XyzFirst` of an empty set or of a set of two members or more holding `Missing` or a value that is no declared value, a `CASE` with no true arm, a comparison of values of different kinds, a field a record does not have, a test of `Missing` against `SUBSET` of a set, as `Missing \in SUBSET User`, or a `Legal`, `When`, `While` or `Shall` that is not TRUE or FALSE;
- `XyzFirst` of a set of one member gives that member, whatever it is, `Missing` or a value that is no declared value included, without an error;
- `Missing = x` is FALSE for every other value `x`, and `Missing \in S` is FALSE for a set `S` of strings or of whole numbers, both without an error;
- an `Effect` that is no member of `Effects(e)` also leaves the guard one that cannot be checked [[guards-18](#guards-18)], which TLC finds at the declared values alone [[guards-38](#guards-38)]: the statements a proof proves do not hold it [[guards-44](#guards-44)], and beyond the declared values such an effect is no record's, so no record is matched by it [[guards-55](#guards-55)]: the record is a violation where the rule forbids the record's effect, else a difference from the model where TLC can compare the two effects, and where it cannot the guard cannot be checked [[guards-18](#guards-18)];
- an `Effect` that holds `Missing` in a field of a type `set of …` without `?` makes TLC test `Missing` against `SUBSET` of a set, so its error is in TLC's words;
- as an example, this translation `a` writes, over the declaration of [[guards-8](#guards-8)], the rule `lock-3`, "While a user holds the lock, when another user takes it, the lock shall stay with its holder, refuse the taker and report the taker among those waiting, as [lock-4] orders them", and the code of a lock that does as `lock-4` says, "When the holder leaves, the lock shall pass to the waiting user who comes first among ann, bob and cy", and refuses a take by a user already waiting, leaving those waiting as they are.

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

### The proofs

#### guards-44

When `spex verify` checks the proofs of a translation `<n>` [[guards-46](#guards-46)], it shall generate its statements, the file `SpexStatements_<n>.tla`, and the file `SpexProved_<n>.tla` that proves them from its proof file [[guards-45](#guards-45)], by the rules below, `<f>` being the first translation in name order and the same names always giving the same bytes, as these two files of a translation `b` whose first is `a` ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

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

```tla
---- MODULE SpexProved_b ----
\* Generated by Spex. The statements of translation b, from its proof file.
EXTENDS b_proofs
THEOREM SpexKeepsRule == KeepsRule BY RuleProved
THEOREM SpexAgrees == Agrees BY AgreementProved
====
```

| File | For every translation but the first | For the first, `<n>` being `<f>` |
| --- | --- | --- |
| `SpexStatements_<n>.tla` | the lines above, with `<n>` for `b` and `<f>` for `a` | the lines above with `<n>` for `b`, up to the line `KeepsRule == …`, then `====` |
| `SpexProved_<n>.tla` | the lines above, with `<n>` for `b` | the lines above with `<n>` for `b`, without the line `THEOREM SpexAgrees …` |

- `T` is the translation `<n>` and `F` the first, so `T!Legal` is the translation's own `Legal` [[guards-7](#guards-7)];
- `KeepsRule` says that in every state the model reaches from `Start` by legal events, at every legal event at which the rule applies, the rule holds of the model's effect;
- `Agrees` says that in every pair of states the two models reach from their `Start`, by events legal in both, they give the same four answers for every event;
- the statements rest on the declaration in TLA+ alone, every `values` set a parameter of it [[guards-8](#guards-8)], so what is proved of them holds for any values its assumptions allow;
- neither statement says that the model's effect is a declared effect, which TLC checks at the declared values [[guards-38](#guards-38)] and nothing proves for any values;
- `SpexProved_<n>` proves `KeepsRule` from the proof file's theorem `RuleProved`, and `Agrees` from its `AgreementProved`, so that what a proof file proves is these statements and nothing it states itself in their place;
- each line ends with LF, the last being `====`;
- the names the two files define are among the reserved names [[guards-8](#guards-8)].

#### guards-45

Each translation's proof file shall be the TLA+ file `guards/<guard>/proofs/<n>_proofs.tla` [[guards-1](#guards-1)], `<n>` being the translation's name, whose module is named `<n>_proofs` as the file is, that proves the translation's statements [[guards-44](#guards-44)] under the theorem names below, loading and holding only what this table allows ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md), [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

| Part | Rule |
| --- | --- |
| its text | printable ASCII characters, U+0020 to U+007E, and line ends alone, comments and strings included, as a translation's [[guards-6](#guards-6)] |
| its module | the word `MODULE` once in the file, comments and strings included, in a line that holds only `---- MODULE <n>_proofs ----`, with four dashes or more either side, and before that line only blank lines and lines that start with `\*`, so no module within it |
| what it loads | `SpexStatements_<n>`, which it extends, and through it the declaration in TLA+ and the translations, and besides them only the standard modules of the TLA+ tools: those TLC's parser holds, as `TLC`, and those of the proof system, as `TLAPS` |
| what it holds | definitions of names that no file it loads defines, and theorems with their proofs, a `THEOREM`, `LEMMA`, `PROPOSITION` or `COROLLARY` alike, and no constant, variable, assumption, axiom, instance, `USE` or `HIDE` |
| the statements | `KeepsRule`, and for every translation but the first in name order `Agrees`, as the file's own level sees them through its `EXTENDS`, defined by `SpexStatements_<n>` and by no other file |
| `RuleProved` | a theorem of that name, from which the proof system proves `KeepsRule` |
| `AgreementProved` | for every translation but the first in name order, a theorem of that name, from which the proof system proves `Agrees` |
| its comments | none opened by `(*{`, which the proof system reads as an instruction to a prover and TLC's parser as a comment, nor `(*{` anywhere else in its text |

- an agent writes it, and no person approves it [[guards-14](#guards-14)].

### The guard file and its kept faults

#### guards-10

Each guard file shall name its binding, fix its time limit and hold each case of the guard item [[guards-37](#guards-37)] again as steps:

| Key | Holds |
| --- | --- |
| `format` | `1` |
| `binding` | the name of a folder under `guards/bindings/` |
| `limits.seconds` | the time limit, a whole number of seconds from 1 to 2147483, the longest a timer of Node runs, for each run of a tool, TLC, TLC's parser or the proof system [[guards-40](#guards-40)], each of the binding's commands, the copy's process [[guards-12](#guards-12)], the test command [[guards-53](#guards-53)] and the command that brings the guard in step [[guards-64](#guards-64)], each separately |
| `cases` | a list, each entry holding `case`, the label of a case of the guard item, and `steps` |
| a step | `event`, a declared event, `params`, a value for every param of the event, and `effect`, a value for each effect field the case speaks of [[guards-4](#guards-4)] |

| Error, naming the label | When |
| --- | --- |
| `a case with no entry: <label>` | a case of the item has no entry in `cases` |
| `an entry for no case: <label>` | an entry's `case` is the label of no case of the item |
| `a case entered twice: <label>` | two entries hold one label |

- the file, `limits`, an entry and a step hold no other key, and `limits` holds `seconds` alone;
- a time limit that is none is refused as `limits.seconds must be a whole number from 1 to 2147483, found <value>`;
- a case's kind is the item's and is not written here, the entries may stand in any order, and the item's order is used;
- a case has at least one step;
- a forbidden case's steps are those a kept fault's copy takes to the forbidden effect, its last step being the offending one;
- a step's `effect` may be left out, and an effect field a step leaves out is compared neither with the model nor with the code.

#### guards-11

Each kept fault shall be a patch that the CLI applies itself, without Git, to a copy:

- the patch is a unified diff as `git diff` writes it, its paths relative to the root, changing text files that exist;
- the first folder of each of a change's two file names is dropped where it is one character long, as in `a/` and `b/`, `i/` and `w/`, `c/` and `o/` or `1/` and `2/`, and the two names are then equal;
- each path it names is a file of the code the rule depends on [[guards-3](#guards-3)]: one of the binding's `files` or under one of them, and, where the declaration's `code` names a path, one of its paths or under one of them, so that no kept fault changes a binding, is no probe of the binding, and has no `node_modules` or `.git` part;
- a path it names is compared with the binding's `files` and with the paths of `code` through links, as [[guards-3](#guards-3)] compares them;
- a path that is not among the files is an error when the guard loads, `guards/<guard>/faults/<name>.patch: <path> is not among the binding's files` [[guards-18](#guards-18)];
- a path among the files and not under a path of `code`, where `code` names a path, is the same error, said as `guards/<guard>/faults/<name>.patch: <path> is not among the code the rule depends on` [[guards-18](#guards-18)];
- a path that is a probe, or leads to one, links followed and names compared as the file system compares them, is an error when the guard loads, `guards/<guard>/faults/<name>.patch: <path> is a probe of the binding; a kept fault changes the code, never the binding` [[guards-18](#guards-18)], so that a kept fault is caught only by what the code does [[guards-50](#guards-50)];
- where the declaration names no `files`, which is no error [[guards-3](#guards-3)], only a path that is `guards` or under it, or that has a `node_modules` or `.git` part, is that error, so that the guard still loads;
- a patch that is no such diff, that adds, removes or renames a file, or whose hunk has more lines than its header's counts say, is an error when the guard loads, naming the file and, unless it holds no change at all, the line;
- text before the first line that starts `diff --git` or `--- ` is its description and no part of the diff;
- each hunk is applied at the line it states, else at the nearest place where its context lines and removed lines match, the earlier of two equally near;
- lines compare with a trailing CR ignored, and a patched file keeps its own line endings and its mode, a file its owner may not write being written all the same and left so;
- applying a patch writes to no file whose real path, links followed, is outside the copy;
- a patch **does not apply** where a file it names was not copied, is outside the copy or is not text, or a hunk matches nowhere;
- a patch **changes nothing** where every copied file has the same bytes after it as before.

### The copy

#### guards-12

When `spex verify` validates code against the model — the project's code, and each kept fault apart — it shall make a copy outside the project, cause its events through the module in a process of its own, run the project's tests with the probes on, or both, as the binding has them [[guards-5](#guards-5)], by these steps ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

1. make a fresh folder `spex-guard-…` under the OS temp folder, holding the copy and, beside it and outside it, an empty folder `records`;
2. copy each of the binding's `files` [[guards-3](#guards-3)] and the binding's folder to the paths they have in the project, the probes among them, following links, leaving out every entry of a copied folder named `node_modules`, `.git` or `.DS_Store`, a file two declared paths reach being copied once, and giving each file its mode and, once the copy holds all of it, each folder of the copy that stands for a folder of the project — the copy's own folder for the root, each folder above a copied path and each copied folder — that folder's mode;
3. wherever the project holds a `node_modules` folder — at the root, in a folder above a copied path or in a copied folder — put a link to it at the same place in the copy, so that the copy uses the project's installed dependencies;
4. apply the kept fault's patch, where the copy is a kept fault's [[guards-11](#guards-11)];
5. run the binding's `commands` in order, with the copy as the working folder, a command whose first word is `node` running the Node that runs Spex, and each stopped at the time limit [[guards-10](#guards-10)];
6. where the binding has a module, start one process on the Node that runs Spex, with the copy as its working folder, which loads the module from the copy [[guards-5](#guards-5)] and causes the sequences it is given, each from a fresh start, noting each sequence's observed effects as soon as it has them [[guards-21](#guards-21)] [[guards-22](#guards-22)], and stop it at the time limit;
7. where the declaration names `tests`, and the process of step 6 caused every sequence or was not started, run the test command, `SPEX_RECORDS` naming the folder `records` [[guards-53](#guards-53)], which is the only process given `SPEX_RECORDS`: an outer one is removed from the environment of the commands and of the process of step 6;
8. read the entries of `records` into the tests' sequences of records [[guards-51](#guards-51)] [[guards-52](#guards-52)];
9. remove the folder.

- a command, the copy's process or the test command stopped at the limit is a **timeout**;
- when a command, the copy's process or the test command ends, is stopped at the limit, or the run is interrupted [[guards-27](#guards-27)], every process it started that `spex verify` can find is stopped with it, and none is waited for;
- on macOS and Linux it finds each process of the group the command leads; on Linux also one that has left that group, by starting a session of its own, while an entry of its environment holds the path of the fresh folder of step 1, as the OS temp-folder variables below do; on Windows, each that `taskkill /T` reaches while the command itself still runs;
- it cannot find, and so neither stops nor names in any cause: on macOS a process that has left the group; on Linux one that has left it and holds that path in no entry of its environment; on Windows any process left running when the command ended by itself; such a process can outlive the run, and what it writes outside the fresh folder stays;
- `spex verify` does not wait for what such a process still prints or holds open;
- the commands, the copy's process and the test command are given the OS temp-folder variables pointing inside the fresh folder of step 1, so what they leave there goes with the copy;
- a link that leads back to a folder holding it, or out of the project, is not followed, and the copy cannot then be made [[guards-36](#guards-36)], `<cause>` being `<path> links back to a folder that holds it` or `<path> leads out of the project`, so that a copy holds nothing a fresh checkout would lack, a link written as an absolute path to a place inside the project aside;
- the digest of the copied files is one SHA-256 over the sorted relative paths and the bytes of everything step 2 copied, with a mark for each file its owner may execute, before any patch, and the state of a copy joins that digest with the mode of each file copied and of each folder given one;
- a folder is given its mode last, so that code which may not write into a folder of the project, beside a declared file as in a copied folder, may not write into its copy;
- a mode is here the nine bits that let the owner, the group and the others read, write and execute, and a copy keeps of a file its bytes and that mode and of a folder that mode, and nothing more of either: not the set-user-ID, set-group-ID or sticky bit, their times, their owner or group, any other attribute, a link as a link, which is followed, nor an entry that is neither a file nor a folder;
- every copy of a run holds the same copied files, so that no result joins what two versions of them did: after step 2 the files the copy holds of the binding's folder are exactly those the folder held when the guard was loaded [[guards-17](#guards-17)], and each of them and each probe has the digest it had then, the SHA-256 of its bytes as loaded, else the copy cannot be made [[guards-36](#guards-36)], `<cause>` being `the project's files changed while the guard was checked: <path>` with the first such file, those of the binding's folder, the loaded ones and the copy's together, in sorted order before the probes outside it as declared, and a kept fault's copy has the state of the copy of the project's code, so that a mode changed since then is a change as changed bytes are, else it cannot be made either, `<cause>` being `the project's files changed while the guard was checked`, and the fault is not tried [[guards-24](#guards-24)];
- that holds of what step 2 copies alone: the project's `node_modules`, which a copy links, what the commands write in a copy, and the programs a copy runs are not held from one copy to the next;
- what the code prints takes no part in a result.

#### guards-13

While a copy's process runs, the CLI shall note every file that the main thread of that process resolves — by `import`, `require` or `import.meta.resolve` — to a path inside the project's root, outside the copy and under no `node_modules` folder as a **project file loaded from outside the copy**, end the process once the file has loaded or the sequence then being caused has ended, and name the first one in the result [[guards-23](#guards-23)], real paths being compared with links followed ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

- the sequence during which it was resolved is not counted among those caused;
- a file resolved in a worker thread, or in a process the code starts, is not seen;
- this holds for the copy's process alone: what the test command and the processes it starts load is not seen [[guards-53](#guards-53)].

#### guards-53

Where a binding names `tests` [[guards-3](#guards-3)], when `spex verify` runs the test command on a copy [[guards-12](#guards-12)], it shall run it as the first table says and take its ending as the second says, on the project's code and on a kept fault's copy ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

| Part | Is |
| --- | --- |
| working folder | the copy |
| program | its first word, `node` being the Node that runs Spex, as for a command of `commands` |
| environment | what the binding's commands are given [[guards-12](#guards-12)], and `SPEX_RECORDS` naming the empty folder `records` beside the copy [[guards-50](#guards-50)] |
| time limit | the time limit [[guards-10](#guards-10)], for the test command alone; at the limit the command and all it started are stopped |
| output | takes no part in a result; the last line of its standard error is kept for a cause, read as for a command [[guards-36](#guards-36)] |

| The test command | On the project's code | On a kept fault's copy |
| --- | --- | --- |
| cannot start | a failing binding, `the test command (<words>) could not start: <cause>` [[guards-36](#guards-36)]; the module's records are still judged | not caught for that cause, unless a module's record caught it [[guards-24](#guards-24)] |
| ends with status 0 | judged by its records | judged by its records as [[guards-24](#guards-24)] says |
| ends with another status | its records are judged all the same, and the cause is `the tests ended with status <n>[: <cause>]` | the same, the status named in the reason on the count of records [[guards-24](#guards-24)] |
| is ended by a signal | the same, the cause being `the tests were ended before they finished[: <cause>]` | the same, with `; the tests were ended before they finished` in place of the status |
| is stopped at the limit | the lines written so far are judged, and the cause is `a timeout: the tests were not done after <n> second[s]` | the records written so far judged as [[guards-24](#guards-24)] says |
| ends, with any status or by a signal, leaving a process it started running | its records are judged all the same, and the cause is `the tests left processes running when they ended`, after any cause of its status | judged as [[guards-24](#guards-24)] says, the reason on the count of records ending `; the tests left processes running when they ended` |
| ends, and the folder of records cannot be read | a failing binding, `the folder of records could not be read: <cause>` [[guards-36](#guards-36)]; the module's records are still judged | not caught for that cause, unless a module's record caught it [[guards-24](#guards-24)] |
| ends, the folder of records is read, and no sequence was written | a failing binding, `the tests wrote no sequence of records: a probe appends its lines to a file <name>.jsonl in the folder SPEX_RECORDS names` [[guards-36](#guards-36)]; the module's records are still judged | not caught for that cause, unless a module's record caught it [[guards-24](#guards-24)] |

- `<words>` are the command's words as a command's are given in a failing binding [[guards-36](#guards-36)], and `<cause>` the last line of its standard error;
- a process left running is one `spex verify` can find [[guards-12](#guards-12)] that still runs when the test command ends, on Linux one that has ended and is not yet collected not counted; it is then stopped, so a sequence it had yet to write is never written;
- the lines are read once the test command has ended and every process left running has been stopped [[guards-51](#guards-51)]; a line written after that is not read, and a process `spex verify` cannot find [[guards-12](#guards-12)] may still write one, unseen by any result;
- in every row, a violation, a difference from the model or a failed case that the records give is the result, and the cause stands under it [[guards-23](#guards-23)];
- the tests run once for each copy, the project's code and each kept fault tried apart [[guards-63](#guards-63)].

### Approval

#### guards-14

When the CLI reads a guard's inputs, for `spex approve` and for `spex verify` alike, it shall take one SHA-256 digest, written in hex, for each of these under its label ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)):

| Label | Input |
| --- | --- |
| `item <id>` | the text [[guards-2](#guards-2)] of the guard item, the behavior item and each cited item |

- a digest is taken over the text with LF line endings;
- the guard item's text holds its cases, so a change to a case's plain words changes that item's digest;
- no file is an input: not the guard file, a translation, a proof file [[guards-45](#guards-45)], a kept fault, a file of the binding's folder or a probe, each of which is held as the table below says, nor the approval record, the code and the project's tests that the binding's `files` name, nor the lines the tests write.

| File | What holds it in place of an approval |
| --- | --- |
| a case's steps in the guard file | the check of cases under every translation [[guards-20](#guards-20)], each permitted case, and each forbidden case a module causes, seen on the code as its steps state, a forbidden case's last step judged by TLC [[guards-21](#guards-21)] [[guards-56](#guards-56)], and each forbidden case reproduced by a kept fault [[guards-71](#guards-71)]; that the steps say what the case's plain words say is the drafting agent's reading, which a review of `spex approve` that prints the cases prints under the words [[guards-16](#guards-16)] [[guards-86](#guards-86)], and which no tool checks |
| a translation | the cases, the comparison of translations [[guards-39](#guards-39)], the proofs [[guards-46](#guards-46)] and the code validated against the model [[guards-22](#guards-22)] [[guards-55](#guards-55)] |
| a proof file | the proof system, with Spex's check of what a proof file may hold [[guards-46](#guards-46)] |
| the binding's declaration, module and probes | every kept fault caught through them [[guards-24](#guards-24)], and a sequence of records that is not whole keeping the code from being validated, though a violation among the records it hands TLC stands [[guards-52](#guards-52)] [[guards-23](#guards-23)] |
| a kept fault | its patch changing only the code the rule depends on [[guards-11](#guards-11)], its being caught only by a violation the project's code did not also give [[guards-24](#guards-24)], and for a pass every forbidden case, which a person approves, being reproduced by a kept fault, with no credit for a case the code itself does [[guards-71](#guards-71)] [[guards-25](#guards-25)] |

#### guards-15

The approval record of a guard shall be the JSON file `approval.json` holding `format` and, under `inputs`, the digest of every input under its label [[guards-14](#guards-14)], written with sorted keys, an indent of two spaces and a newline at its end, as is this record of a guard `lock-9` on the binding `lock`, with two translations and one kept fault, whose two items cite `lock-4` and no other item:

```json
{
  "format": 1,
  "inputs": {
    "item lock-3": "<64 hex digits>",
    "item lock-4": "<64 hex digits>",
    "item lock-9": "<64 hex digits>"
  }
}
```

#### guards-16

When `spex approve <guard>` runs, the CLI shall load the one guard named [[guards-18](#guards-18)], check each translation's form by its text [[guards-6](#guards-6)], print the review of what a person is approving — steps 1 to 5 below, each case's plain words above its steps, where `--full` is given, the guard has no last record or that record cannot be read, and otherwise what changed since the last record [[guards-86](#guards-86)] in their place — and write its approval record [[guards-15](#guards-15)], running no TLC, needing no Java and asking no question ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)):

1. print `<guard> — the guard item:` and, under it, the guard item's sentence [[guards-2](#guards-2)];
2. print `<behavior item> — the rule:` and, under it, that item's sentence;
3. print each case, in the item's order: `<kind> — <label>`, under it its plain words [[guards-37](#guards-37)], and under them its steps from the guard file [[guards-10](#guards-10)], one line for each, as the report writes a step [[guards-26](#guards-26)];
4. print `Also recorded, not printed here:` and, under it, the label [[guards-14](#guards-14)] of every input but the guard item and the rule, one to a line in sorted order, printing nothing where the two items cite no other item;
5. print how the inputs stand against the last record [[guards-19](#guards-19)], as the table below says;
6. after the review completes, write the record and only on success print `Approved <guard> — commit guards/<guard>/approval.json.`

| The last record | Printed by step 5 |
| --- | --- |
| there is none | `First approval.` |
| holds the same labels and digests, in a file of the bytes step 6 would write | `Nothing changed since the last approval: guards/<guard>/approval.json stands as it was.`, step 6 then writing and printing nothing |
| holds the same labels and digests, in a file of other bytes | `Nothing changed since the last approval.` |
| differs | `Since the last approval:` and, under it, the labels that differ as `changed: …`, `added: …` and `gone: …` |
| cannot be read as written | `The last record cannot be read — <path>: <cause>.`, step 6 then replacing it |

- a blank line stands before what step 2 prints, before each case, before what step 4 prints, where it prints anything, and before what step 5 prints;
- a sentence and a case's plain words are wrapped at 100 columns and indented two spaces, a step is indented four, and a label of step 4 two;
- a step prints the effect fields it states and no other;
- if the review cannot be printed in full, the record stays as it was and the command fails with the cause [[guards-27](#guards-27)];
- if step 6 cannot write the record, the review remains on standard output and the command fails with the cause [[guards-27](#guards-27)];
- a last record that is a link, whatever it leads to, cannot be read, `<cause>` being `a link, not a file`, and step 6 removes the link and writes the record as a file in its place, so that nothing is read or written through a link [[guards-28](#guards-28)];
- a last record that an earlier version wrote, holding `file <path>` labels besides, is compared without them [[guards-19](#guards-19)], and step 6 writes the record without them;
- a guard that does not load, or whose translation's form does not hold, fails the command, which writes nothing and says `<guard> cannot be checked — <cause>`, the causes joined by `; ` [[guards-27](#guards-27)].

#### guards-86

When `spex approve <guard>` prints what changed since the guard's last approval record [[guards-16](#guards-16)], the CLI shall print it as the steps below say, comparing the inputs with that record [[guards-19](#guards-19)] and taking an item's earlier wording from the history the project's Git repository already holds ([DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)):

1. where the record holds the same labels and digests, print the line step 5 of [[guards-16](#guards-16)] prints for it and nothing more of this list;
2. print `<guard> — checks the rule <rule id>. Since the last approval:`, `<rule id>` being the behavior item's ID [[guards-2](#guards-2)];
3. print the entry of each label that is changed, added or gone, all together in the sorted order of their labels, as the table below says;
4. where the guard item's label is changed or added, print each case as step 3 of [[guards-16](#guards-16)] prints it;
5. where a label is unchanged, print `Unchanged, not printed here:` and, under it, `<label> — <path>` for each unchanged label, in sorted order;
6. where the cases are not printed, print `Not an approved input, not compared: the steps of its cases — <path of the guard file>`;
7. print `To see the rule and every case with its steps: spex approve --full <guard>`.

| The label | Its entry |
| --- | --- |
| changed, its earlier text found, the two texts holding other words | `changed: <label> — <path>` and, under it, the earlier and the current text as one marked text |
| changed, its earlier text found, the two texts holding the same words | `changed: <label> — <path>`, under it `only white space or line breaks differ; as it stands:` and, under that, the current text |
| changed, its earlier text not found | `changed: <label> — <path>`, under it `earlier wording unavailable; as it stands:` and, under that, the current text |
| added | `added: <label> — <path>` and, under it, the current text |
| gone, its earlier text found | `gone: <label>` and, under it, the earlier text |
| gone, its earlier text not found | `gone: <label>` and, under it, `earlier wording unavailable` |

- an item's text is the text its digest is taken over [[guards-14](#guards-14)], a word is a run of characters without white space, and `<path>` is the file that holds the item, from the project's root;
- an item's earlier text is the text, read as an item is read [[guards-2](#guards-2)], whose digest is the one the last record holds for its label, in a commit reachable from `HEAD` through every parent, the item being read by its ID in that commit's specs tree wherever its file then stood;
- a commit whose specs cannot be read, or whose specs tree holds the ID more than once, is passed over;
- the search reads only objects the repository already holds, fetching nothing, asking nothing and writing nothing;
- the earlier text is not found where no commit holds it, the project is no Git repository, Git cannot be run or cannot read the history, or Git does not know `--no-lazy-fetch` and the repository is a partial clone, one whose configuration lets Git fetch missing objects, none of which fails the command or keeps the record from being written;
- a marked text holds the words of both texts in order, matched by a longest common subsequence of word occurrences that prefers earlier positions in the earlier text, then earlier positions in the current text;
- at each gap between matched words, and before the first and after the last, the words only the earlier text holds stand between `[-` and `-]` and the words only the current text holds between `{+` and `+}`, words gone before words added where both stand on one printed line, and a matched word stands once, on the lines of the current text;
- words gone stand on the current line of the next word of their own line that stays, or after the last of that line that stays where none follows, and a line of the earlier text none of whose words stays stands as a line of its own where it stood;
- a mark that spans lines, or a break made by wrapping, is closed at the end of each line it spans and opened again at the start of the next;
- before the marks are put in, each `[-`, `-]`, `{+`, `+}` and backslash that a text holds, and each printed line of a text that is `…` alone but for white space, as the text holds it or as wrapping leaves it, is printed with a backslash before it;
- of a marked text, every line that holds a mark is kept, as is every line of the current text from the first to the second of two words matched next to each other in both texts where the white space or the line break between them is not what the earlier text held, each with the lines next to it, and each run of other lines is left out, one line `…` standing in its place, only the marks the command adds counting as marks;
- where the white space or the line break between two words matched next to each other in both texts differs, the entry ends with the line `white space or line breaks also differ`;
- lines are left out before the text is wrapped, and wrapping breaks a line only at white space, keeping the text's own line breaks and, within each printed line, the white space the text holds, that of the current text between two of its words that stand next to each other, that of the earlier text between two words gone, and one space elsewhere;
- a blank line stands before each entry, before each case and before what steps 5, 6 and 7 print;
- a text under an entry is wrapped at 100 columns and indented two spaces, as are each line under `Unchanged, not printed here:` and each line an entry holds that says the earlier wording is unavailable or that white space or line breaks differ.

### What `spex verify` checks

#### guards-17

When `spex verify [--full | --revise] [--output <folder>] [<guard>…]` runs, the CLI shall check every guard in name order, or each named guard once in the order its name first appears, each by these steps in order, calling no language model to check, judge or report, drawing nothing at random and keeping no result for a later run but the check record [[guards-76](#guards-76)] ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md), [DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md), [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

| Step | What it does |
| --- | --- |
| 1 | load the guard's files and items [[guards-18](#guards-18)] |
| 2 | compare its inputs with the approval record [[guards-19](#guards-19)] |
| 3 | find Java and TLC, once for the run [[guards-9](#guards-9)], with the proof system [[guards-47](#guards-47)] |
| 4 | check each translation's form [[guards-42](#guards-42)] |
| 5 | without the code, by three runs of TLC started together: the cases under every translation [[guards-20](#guards-20)], the translations against each other [[guards-39](#guards-39)] and the model of the first translation in name order [[guards-38](#guards-38)] |
| 6 | on a copy of the project's code [[guards-12](#guards-12)], test each permitted case, and each forbidden case a module causes [[guards-21](#guards-21)], and every step of the model [[guards-22](#guards-22)] through the module, and run the project's tests with the probes on [[guards-53](#guards-53)], as the binding has them |
| 7 | have TLC judge every sequence of records of that copy, the module's and then the tests', run after run [[guards-54](#guards-54)] [[guards-55](#guards-55)], with every other translation too where [[guards-61](#guards-61)] has them judge, and follow the matched records through TLC's table of the model's steps [[guards-57](#guards-57)] |
| 8 | make the same tests and the same judging on a copy with each kept fault [[guards-24](#guards-24)], seeing each forbidden case on it [[guards-71](#guards-71)] |
| 9 | check the proofs of every translation, for any values [[guards-46](#guards-46)] |

- the steps that run on a guard are those [[guards-63](#guards-63)] gives for what the change since its check record touches [[guards-62](#guards-62)], and a guard whose code the change touches and whose model it does not is first brought in step where `--revise` is given [[guards-64](#guards-64)];
- with `--full`, every step runs on every guard and no agent is called [[guards-63](#guards-63)];
- the one place an agent runs is the command that brings a guard in step [[guards-64](#guards-64)], which takes no part in a check: Spex judges what it did and then checks the guard as any other [[guards-65](#guards-65)];
- a guard whose step 1, 3 or 4 finds an error, in whose translation TLC meets one at a later step, or on one of whose proof files TLC's parser does not run [[guards-46](#guards-46)], cannot be checked and gets no result [[guards-18](#guards-18)];
- steps 3 to 9, or those of them that run [[guards-63](#guards-63)], run whatever step 2 found;
- where steps 4, 5 and 9 are not run [[guards-63](#guards-63)], steps 6 and 7, and step 8 where it runs, run as where step 5 found what the next bullet asks, as the check record holds [[guards-62](#guards-62)];
- steps 6 to 8 run where step 5 found the check of cases to end without a failure [[guards-20](#guards-20)], the translations in agreement or the guard with one translation, which is checked and validated as any other though it cannot pass [[guards-25](#guards-25)], the model checked to its end with the rule not broken on it, and the rule applying at some step of it;
- steps 6 to 8 run too where step 5 found the rule broken on the model, or the model checked to its end with the rule applying at some step but a failure in the check of cases, and in either the check of cases came to its end and the guard has one translation or its translations in agreement. What the code did can then bear the finding out or refute it [[guards-23](#guards-23)]. Where the rule is broken, one more run of TLC first lists the model's steps, and steps 6 to 8 run only where that run ends complete [[guards-38](#guards-38)];
- otherwise the code is not validated, and steps 6 to 8 not run give the first that holds of the reasons [[guards-24](#guards-24)] lists;
- step 9, where [[guards-63](#guards-63)] has it run, runs last, where step 5 found what steps 6 to 8 first ask above and steps 6 and 7 found no violation, no difference from the model and no failed case [[guards-21](#guards-21)] [[guards-55](#guards-55)], since after any of them the code or the model is to change. After any of them it runs all the same with `--full`, and where the check record held, before any agent's command in this run, the digest of the model files loaded for step 1 [[guards-62](#guards-62)], so that no run drops a `model` part that still holds [[guards-76](#guards-76)]. It runs too where, in steps 6 to 8, the binding failed, a time limit was reached or a kept fault was not caught, none of which speaks against the model;
- proofs not checked give the first that holds of the reasons [[guards-26](#guards-26)] lists;
- Spex's own part is to generate the declaration in TLA+ [[guards-8](#guards-8)], the TLA+ files it runs TLC on and the statements [[guards-44](#guards-44)], run TLC, TLC's parser and the proof system, check a proof file's text, and what it holds by what TLC's parser says of it, read what the proof system prints [[guards-46](#guards-46)], read the values TLC prints, count the model's states and steps from TLC's table, compare an observed effect with the fields a case states, find a shortest sequence to each state from TLC's table, pick the effect a question on a forbidden effect asks about, drive the binding's module and run the project's tests, read a probe's lines by their declared types [[guards-51](#guards-51)], group them into sequences and find each whole or not [[guards-52](#guards-52)], sort the values of an ordered set and number the different records [[guards-54](#guards-54)], match a case to the opening of a sequence [[guards-56](#guards-56)] [[guards-71](#guards-71)], compare what TLC printed of a sequence under each translation [[guards-61](#guards-61)], and follow the matched records through TLC's table and count them [[guards-57](#guards-57)], search the files a run copies for a sink [[guards-83](#guards-83)], take the digests of a guard's model files, code and kept faults' inputs and read its check record [[guards-75](#guards-75)] [[guards-62](#guards-62)], write the record [[guards-76](#guards-76)], and run the agent's command, compare the project's files and the commit `HEAD` names before and after it and find which of the files it revised are not committed [[guards-64](#guards-64)] [[guards-65](#guards-65)];
- Spex evaluates no TLA+, answers none of the four questions and proves nothing;
- the same items, files of the guard and of its binding, code, versions and check record give the same report where the code gives the same records, the effects the module observes [[guards-22](#guards-22)] and the lines the tests write [[guards-50](#guards-50)], and the test command ends the same way [[guards-53](#guards-53)], aside from a time limit reached and from a run that calls an agent [[guards-64](#guards-64)], which is not repeatable;
- an error Spex did not expect while it checks one guard leaves that guard one that cannot be checked [[guards-18](#guards-18)], and the guards after it are checked all the same;
- with no `guards/` folder, or no guard in it, the command prints `No guards under guards/.` and exits `0`.

#### guards-18

When a guard's files or items hold an error, Java or TLC cannot be had, TLC cannot read or evaluate a translation or finds a record outside the declaration in TLA+, Java does not run TLC's parser on a proof file, or Spex meets an error it did not expect while it checks the guard, the CLI shall find that the guard **cannot be checked**, `spex verify` printing the guard's name, one `Cannot be checked — <cause>` line for each cause and no result, and `spex approve` failing with a cause it finds without TLC [[guards-16](#guards-16)]:

| Error | Where it is defined |
| --- | --- |
| a folder with no `guard.yaml`, as `guards/<name>/guard.yaml: not found`, a name that is not allowed, or an entry a guard's folder may not hold | [[guards-1](#guards-1)] |
| a binding the guard file names that has no folder, or whose folder holds no `binding.yaml` | [[guards-1](#guards-1)] |
| a file that cannot be read as this package writes it: one that is not YAML, holds another `format`, or holds a key this package does not name, the error naming the file and the key | [[guards-3](#guards-3)] [[guards-10](#guards-10)] |
| a path of a binding's `files`, `code` or `apart` that may not be listed, `probes`, `tests` or `sinks` refused, an entry of the binding's folder that leads out of the project, or a `values` set whose names in TLA+ are taken | [[guards-1](#guards-1)] [[guards-3](#guards-3)] [[guards-8](#guards-8)] |
| an item missing or out of place | [[guards-2](#guards-2)] |
| a case of the guard item that cannot be read, a list item that looks like a case and is not written as one, or an item without a permitted or a forbidden case | [[guards-37](#guards-37)] |
| a case with no entry in the guard file, an entry for no case, or a case entered twice | [[guards-10](#guards-10)] |
| a value that is not of its type | [[guards-4](#guards-4)] |
| a guard with no translation, as `guards/<guard>/translations: no translation; a guard needs two or more`, a file there that is no `<name>.tla`, or a translation's name that is not allowed | [[guards-1](#guards-1)] [[guards-6](#guards-6)] |
| a file in `proofs/` that is no `<name>_proofs.tla` of a translation, or a `proofs` that is no folder | [[guards-1](#guards-1)] |
| a kept fault's patch that is no unified diff of the kind allowed, or that names a path not among the code the rule depends on or a probe | [[guards-11](#guards-11)] |
| a sink held by a copied file that is not held apart, or a file that cannot be read in that search | [[guards-83](#guards-83)] |
| Java or TLC that cannot be had | [[guards-9](#guards-9)] |
| a translation whose form does not hold | [[guards-6](#guards-6)] [[guards-42](#guards-42)] |
| an expression of a translation TLC cannot evaluate, or a model's effect that is no declared effect | [[guards-7](#guards-7)] |
| a table of the model's steps that cannot be read | [[guards-38](#guards-38)] |
| a record TLC finds outside the declaration in TLA+ | [[guards-55](#guards-55)] |
| an error Spex did not expect while it checked the guard | [[guards-17](#guards-17)] |
| a run in which Java ends before TLC starts, or a run of TLC that ends in no way this package names | [[guards-40](#guards-40)] |
| a run of TLC's parser on a proof file that cannot start, or in which Java ends before the parser starts | [[guards-46](#guards-46)] |

```text
<guard>
  Cannot be checked — <cause>
    <note>
      <step line>
      …
```

| Cause, `<t>` being the translation's file | When |
| --- | --- |
| `<file or item>: <what does not load>` | an error of the guard's files or items |
| `<t>:<line>:<col>: <TLC's message>` | an expression TLC could not evaluate, at the innermost place TLC names in the translation |
| `<t>: <TLC's message>` | the same, where TLC names no place in the translation |
| `a translation: <TLC's message>` | the same, met in the comparison where TLC names no place in any translation |
| `<t>: TLC threw a <class>[: <message>]` | the same, where TLC gives a Java exception and no message of its own, the exception's stack being left out |
| `<t>: This was a Java StackOverflowError. It was probably the result of an incorrect recursive function definition that caused TLC to enter an infinite loop when trying to compute the function or its application to an element in its putative domain.` | the same, where that exception is a stack overflow, as from a definition that calls itself without end |
| `<t>: the model gives <event> an effect the declaration does not hold: <effect>` | a model's effect that is no declared effect, under whichever translation gives it |
| `TLC's table of the model's steps cannot be read: <cause>` | a table Spex cannot read, the cause of one too large being `it is too large, <n> bytes` |
| `TLC finds record <k> of the sequence <name> outside the declaration in TLA+, which Spex read as inside it` | a record Spex wrote that the declaration in TLA+ does not hold, `<name>` being the sequence's name [[guards-52](#guards-52)] |
| `Java ended with status <n> before TLC started[: <words>][ — SPEX_TLC_JAR names <jar>, which is not the pinned tla2tools.jar: set it to a tla2tools.jar, or unset it for Spex to download TLC 2.19]`, or the same after `Java was ended before TLC started` | a run in which Java ended, or was ended by a signal, without running TLC |
| `TLC ended with status <n> <doing>[: <words>]`, or `TLC was ended <doing>[: <words>]` | a run that ended in no way this package names |
| `TLC could not start: <cause>` | a run that could not start |
| `an error Spex did not expect: <message>` | an error in Spex's own check of this guard for which this package names no cause, `<message>` being the error's own words, which may name a folder of the run |
| `TLC's parser could not start: <cause>`, or `Java ended before TLC's parser started[: <words>]` | a run of TLC's parser on a proof file that could not start, or in which Java wrote no line of the parser's [[guards-40](#guards-40)] [[guards-46](#guards-46)] |

| Note | Under it |
| --- | --- |
| `TLC met it on the model, after this sequence` | the steps TLC took to it, each with the model's effect |
| `TLC met it on the model, at the start` | nothing, TLC having printed the start alone or not yet computed it |
| `TLC met it on the model` | nothing, TLC having printed no sequence after it computed the start |
| `TLC met it on the model, at step <n> of this sequence` | for an effect that is no declared effect, the steps, the last without its effect |
| `TLC met it comparing the translations`, alone or with `, after this sequence` or `, at the start`, as for the model | the steps every translation agreed on |
| `TLC met it comparing the translations, at step <n> of this sequence` | for an effect that is no declared effect, the steps, the last without its effect |
| `TLC met it in the <permitted or forbidden> case "<label>"` | the case's steps, with their stated effects |
| `TLC met it in the <permitted or forbidden> case "<label>", at step <n>` | for an effect that is no declared effect, the case's steps up to that one |
| `TLC met it in the cases` | nothing |
| `TLC met it judging the records of this sequence` | the name of the sequence after the last line TLC printed in that run of records [[guards-55](#guards-55)] |

- `<doing>` is `reading <t>`, `evaluating the cases`, `comparing the translations`, `checking the model` or `judging the records`;
- `<words>` in a `TLC ended` cause are TLC's own where it gave some, else the first two lines Java wrote on standard error that are no line of a stack, and in a `Java ended` cause those two lines;
- the part of the `Java ended` cause after its dash is printed only where the jar is not the pinned one [[guards-9](#guards-9)], and that cause names no translation;
- a message of TLC is printed whole on one line, and a message it holds within another without the marks that open and close it;
- a note and its steps are printed only where TLC met the cause at a place;
- every error of every translation's form is printed, and nothing else is then checked [[guards-42](#guards-42)];
- of the runs of step 5 [[guards-17](#guards-17)], a translation TLC could not go on in is told once, as the model's run met it, else the comparison, else the cases;
- where runs started together end in a way this package names no result for, the one told is the first in a fixed order, whichever ended first: the translations in name order for their form, and the model, the comparison, the cases for step 5;
- a binding with no `binding.mjs` and no `tests`, a declaration that names no `files`, a probe's line that cannot be read and a sequence of records that is not whole are no such error [[guards-36](#guards-36)] [[guards-52](#guards-52)];
- nor is a proof system that cannot be had [[guards-47](#guards-47)], nor a proof file that Spex, TLC's parser or the proof system refuses, each leaving the proofs not accepted with its reason [[guards-46](#guards-46)];
- a guard that cannot be checked does not pass [[guards-25](#guards-25)].

#### guards-19

When `spex verify` compares a guard's inputs [[guards-14](#guards-14)] with its approval record [[guards-15](#guards-15)], it shall find the guard approved only where both hold the same `item` labels with the same digests, and otherwise name what differs ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)):

| Named as | When |
| --- | --- |
| `changed` | a label is in both, with another digest |
| `added` | a label is among the inputs and not in the record |
| `gone` | a label is in the record and not among the inputs |
| `no approval record` | there is no record at all |
| `<path>: <cause>` | the record cannot be read as [[guards-15](#guards-15)] writes it: it is a link, `<cause>` being `a link, not a file`, is not JSON, holds another `format`, a key too many, a label that is neither `item <id>` nor `file <path>`, or a value that is no digest |

- a `file <path>` label, which an earlier version wrote, is read and ignored, and is never `changed` or `gone`.

#### guards-42

When `spex verify` checks the form of a guard's translations, it shall check each translation alone, by its text [[guards-6](#guards-6)] and then by one run of TLC [[guards-40](#guards-40)] that parses it beside the declaration in TLA+ [[guards-8](#guards-8)] and reports the files it loads, the runs started together, and name each error with its file and, where it has one, its place ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Error | Said as, `<t>` being the translation's file |
| --- | --- |
| an error of form found in the text | as [[guards-6](#guards-6)] says, and TLC is not run on that translation |
| the parser refuses the translation at a place in it | `<t>:<line>:<col>: <the parser's message>` |
| the parser refuses it and names no place in it | `<t>: <the parser's message>` |
| the parser refuses the declaration in TLA+ | `guards/bindings/<binding>/binding.yaml: the declaration in TLA+ does not parse: <the parser's message>` |
| it loads another file than it may | `<t>: it loads the module <Module>; a translation loads only Declaration, Naturals, Integers, FiniteSets, Sequences` |
| TLC is stopped at the time limit | `<t>: TLC was stopped after <n> second[s] while it read the file` |

- the file TLC parses names the translation's seven operators with their parameters and evaluates nothing, so a name the translation uses without a definition is the parser's to refuse;
- `Declaration` already extends `Integers`, `FiniteSets` and `Sequences`;
- a parser's message of several lines is printed whole, on one line;
- every error of every translation is printed, each as one cause, and a guard with one gets no other check [[guards-18](#guards-18)].

#### guards-20

When `spex verify` checks a guard's cases without the code, it shall have TLC evaluate, in one run [[guards-40](#guards-40)], each case's steps under each translation from that translation's `Start` [[guards-7](#guards-7)], and list as a failure each case and translation that are not as marked ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Case | As marked when |
| --- | --- |
| permitted | the translation **allows** it: every step is legal, its model gives each effect field the step states, and no step is forbidden |
| forbidden | the translation **forbids** it: the steps before the last go so, and at the last step the event is legal, the rule applies, and every declared effect that agrees with the stated fields is forbidden |

| Failure, the first one ending the case under that translation | Said as |
| --- | --- |
| a step that is not legal | `step <n> is not legal` |
| a step, other than a forbidden case's last, whose model's effect differs from a field the step states | `at step <n> the model gives <effect>` |
| such a step whose model's effect the rule forbids | `step <n> is forbidden: the model gives <effect>` |
| a forbidden case's last step at which the rule does not apply | `the rule does not apply at step <n>` |
| a forbidden case's last step with a declared effect that agrees with the stated fields and that the rule allows | `step <n> is not forbidden: the rule allows <effect>[ and <n> more]`, the effect being the first such in declared order [[guards-4](#guards-4)] |
| a translation under which the rule applies at no step of any permitted case it allows | `translation <name>: the rule applies at no step of a permitted case` |

- an effect agrees with a step's stated fields where it holds the stated value in every field the step states;
- at a forbidden case's last step the model's effect takes no part, the rule being asked about every declared effect that agrees with the stated fields;
- a model's effect that is no declared effect, and an expression TLC cannot evaluate, leave the guard one that cannot be checked [[guards-18](#guards-18)];
- one failure or more is a failed check of cases, and so is a run stopped at the time limit, which leaves the cases not checked;
- no code is run.

#### guards-39

When `spex verify` checks a guard that has two translations or more, it shall have TLC model-check all of them side by side in one run [[guards-40](#guards-40)], each at its own state from its own `Start`, comparing at every state they reach and for every declared event with its params their answers to the four questions in order, and find the translations **in agreement** only where that run ends complete with no difference ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md), [DR-257](../decisions/257-the-model-follows-the-code.md)):

| Compared, in this order | A difference, and the question it puts |
| --- | --- |
| legal: whether the event is legal | `is step <k> legal?`, each translation answering `yes` or `no` |
| the model's effect, where the event is legal | `what does step <k> give?`, each translation answering with its model's effect |
| applies: whether the rule applies | `does the rule apply at step <k>?`, `yes` or `no` |
| forbidden: for every declared effect of the event, whether the rule forbids it | `is this effect forbidden at step <k>?`, with the effect, `yes` or `no` |

| The run ends | Found |
| --- | --- |
| complete, with no state left | the translations are in agreement at every step TLC reached |
| at a difference | the translations **differ** |
| stopped at the time limit | the translations were **not compared**, the cause being `TLC was stopped after <n> second[s]` |
| at a step where some translation's model gives an effect that is no declared effect | the guard cannot be checked, with one cause for each such translation [[guards-18](#guards-18)] |
| at an expression TLC cannot evaluate | the guard cannot be checked [[guards-18](#guards-18)] |

- an event no translation finds legal is passed over, and an event all find legal and agree on is a step every translation takes, each to its own state after it;
- a difference is given as the **distinguishing sequence**: TLC's shortest sequence to it, the steps every translation agrees on, each with the model's effect, then the step at which they differ, with the one question it puts and each translation's answer in name order;
- a question on a forbidden effect asks about the model's effect where the translations differ on it, and otherwise about the first effect in declared order on which they differ [[guards-4](#guards-4)];
- under that question stands the model's effect at the step, on which the translations agree: `the model gives this effect` where the effect asked about is the model's, else `the model gives <effect>`;
- a distinguishing sequence is not run on the code: the effects of its earlier steps are the model's, on which the translations agree, and each answer to its question is one translation's own;
- a question on which the translations' models answer differently, whether the event is legal or the model's effect, is about the code and is settled by reading the code;
- a question on which their rules answer differently, whether the rule applies or whether an effect is forbidden, is first read against the two translations, since `While` reads the state an earlier step left: where their rule operators say the same of the item and the answers differ through that state, it is about the code and is settled by reading the code;
- only where the rule operators themselves read the item differently is it about the item: a person answers it, and the answer becomes a case, added to the guard item and the guard file, where a case can show it, and a reworded item where none can;
- no case can show the answer that a step is not legal, that the rule does not apply at it, or that the rule allows an effect the model does not give there;
- the drafting skill decides when to redraft and when to stop [[agent-skills-13](agent-skills.md#agent-skills-13)]. In the check of cases [[guards-20](#guards-20)], every translation that contradicts an added case fails it;
- agreement shows that the translations read the rule's item and the code alike, not that the reading is right, which the cases, the person's approval of them and the code validated against the model carry;
- without agreement, whether the translations differ or were not compared, the code is not validated [[guards-17](#guards-17)] and the result is `Inconclusive`, or `Rule broken on the model` where the model breaks the rule [[guards-23](#guards-23)].

#### guards-38

When `spex verify` checks a guard's model, it shall have TLC model-check the first translation in name order in one run [[guards-40](#guards-40)], finding for every state the model reaches from `Start` and every legal event that the model's effect is a declared effect and that the rule does not forbid it [[guards-7](#guards-7)], and writing in the same run its table of the model's steps ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md), [DR-257](../decisions/257-the-model-follows-the-code.md)):

| The run ends | Found |
| --- | --- |
| complete, with no state left | the model is **checked**: complete for this model and the declared values, the model never giving an effect the rule forbids |
| at a step whose model's effect the rule forbids | the rule is **broken on the model**, with TLC's sequence to that step: the code, as modeled, gives an effect the rule forbids. The result is `Rule broken on the model` unless the code, validated all the same [[guards-17](#guards-17)], gives a higher row [[guards-23](#guards-23)] |
| at a step whose model's effect is no declared effect, or at an expression TLC cannot evaluate | the guard cannot be checked [[guards-18](#guards-18)] |
| stopped at the time limit | the model is **not checked**, the cause being `TLC was stopped after <n> second[s]` |
| complete, with a table Spex cannot read, as one too large for it to hold | the guard cannot be checked [[guards-18](#guards-18)] |

- the table holds one row for each step of the model, in TLC's order: its state, its event with its params, the model's effect, the state after it and whether the rule applies;
- two states are the same where TLC prints the same value for both, fields and members sorted;
- Spex counts from the table the states the model reaches, its steps and the steps at which the rule applies, and prints TLC's own estimate of the chance it missed a state, which it could by taking two states for one;
- the table is read only where the run was not stopped at the time limit;
- a shortest sequence to each state is found by walking the table breadth first from the start, ties in TLC's order;
- where the rule is broken on the model and the code is to be validated [[guards-17](#guards-17)], the run stopped before its table was complete, so one more run of TLC on that translation lists the model's steps, checking that each effect is declared and nothing of the rule. An undeclared effect or an error found there leaves the guard one that cannot be checked. Stopped at the time limit, that run leaves the code not validated and is a cause of the result [[guards-26](#guards-26)];
- a model in which the rule applies at no step leaves the code not validated [[guards-17](#guards-17)] and the result `Inconclusive` [[guards-23](#guards-23)].

#### guards-46

When `spex verify` checks a guard's proofs [[guards-17](#guards-17)], it shall take the translations in name order, check each by the conditions below in order, each run of a tool as [[guards-40](#guards-40)] makes it, and stop at the first that does not hold, finding the proofs **accepted** only where every condition holds for every translation, and otherwise **not accepted**, with that condition's reason ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Condition, in order, `<p>` being the proof file of translation `<n>` | Reason where it does not hold |
| --- | --- |
| a proof system was found for the run [[guards-47](#guards-47)], which is asked once for the guard, before any translation | the cause [[guards-47](#guards-47)] gives |
| `<p>` is kept [[guards-1](#guards-1)] | `<p>: not found — every translation needs its proofs` |
| its text holds only printable ASCII characters and line ends [[guards-45](#guards-45)], a line ending at LF, CRLF or a lone CR | `<p>:<line>:<col>: it holds the character U+<hex>: a proof file holds only printable ASCII characters and line ends, which TLC and the proof system read alike`, at the first other character, `<hex>` as for a translation [[guards-6](#guards-6)] |
| its text holds no `(*{`, in a comment, a string or anywhere | `<p>:<line>:<col>: a comment opened by (*{ is an instruction to a prover, which TLC's parser does not read; a proof file holds only definitions of new names, and theorems and lemmas with their proofs`, at the first |
| its text is one module as a proof file is [[guards-45](#guards-45)], the word `MODULE` counted wherever it stands | `<p>: the word MODULE stands once in the file, in its line ---- MODULE <n>_proofs ----, after blank lines and \* comment lines alone` |
| TLC's parser, run alone on it, ends within the time limit | `<p>: TLC's parser was stopped after <n> second[s] while it read the file` |
| it ends with status 0, and prints no message of a fault [[guards-40](#guards-40)] and no line `Semantic errors:` or `*** Errors:` | `<p>:<line>:<col>: <the parser's message>` where its message names a place in `<p>`, `<p>: <the parser's message>` where it names `<p>` with no place or names no module, and `<p>: in the module <Module>: <the parser's message>` where it names another module; with no message, `<p>: TLC's parser ended with status <n>[: <words>]`, or `was ended before it finished[: <words>]` where a signal ended it |
| TLC's parser writes what `<p>` holds as XML, ending within the time limit | `<p>: TLC's parser was stopped after <n> second[s] while it read the file` |
| it ends with status 0 | `<p>: TLC's parser ended with status <n> while it wrote what the file holds[: <words>]`, or `was ended before it finished while it wrote what the file holds[: <words>]` where a signal ended it |
| the XML is of the shape the parser writes, its root module being `<n>_proofs` | `<p>: what TLC's parser wrote of it cannot be read: <cause>` |
| each unit of the module itself, the units whose place names `<n>_proofs`, is a definition or a theorem | `<p>[:<line>:<col>]: <why>; a proof file holds only definitions of new names, and theorems and lemmas with their proofs`, at the first unit by its place, `<why>` as the next table says |
| `KeepsRule`, and for every translation but the first `Agrees`, are among the names defined at the module's own level, its own and those of the modules it extends, each defined there by `SpexStatements_<n>` | `<p>: it does not extend SpexStatements_<n>, the statements it proves` |
| it holds a theorem `RuleProved` | `<p>: it holds no theorem RuleProved, which proves KeepsRule` |
| for every translation but the first, it holds a theorem `AgreementProved` | `<p>: it holds no theorem AgreementProved, which proves Agrees` |
| the proof system, run on `<p>` and `SpexProved_<n>.tla` [[guards-44](#guards-44)], starts | `the proof system could not start: <cause>` |
| it ends within the time limit | `<p>: the proof system was stopped after <n> second[s]` |
| it proves both modules, as the last table says | the reason of that table's first row that holds |

| A unit of the proof file | `<why>` |
| --- | --- |
| a constant | `it declares a constant` |
| a variable | `it declares a variable` |
| another name declared and not defined | `it declares a name it does not define` |
| an `ASSUME`, `ASSUMPTION` or `AXIOM` | `it states an assumption or an axiom` |
| an `INSTANCE`, named or not | `it instantiates a module` |
| a `USE` or a `HIDE` | `it holds a USE or a HIDE` |
| any other unit but a definition and a theorem | `it holds a unit TLC's parser calls <the XML's name of it>` |

| What the proof system printed, on both outputs in the order written, read in this order | Reason |
| --- | --- |
| a line starting `[ERROR]: Could not prove or check`, the place being that of the nearest line above it starting `File `, read from its start `File "./<module>.tla", line <line>, character <col>` or `characters <col>`, with or without its `./`, and none where it does not start so | `<p>:<line>:<col>: the proof system could not prove this step` for a place in `<p>`, `<p>: the proof system could not prove this step` for none, `<p>: the proof system could not prove the statements from its theorem RuleProved` for a place in `SpexProved_<n>`, and `theorems RuleProved and AgreementProved` there for every translation but the first |
| a line starting `Omitted proof at ` | `<p>:<line>:<col>: a proof is omitted`, or `<p>: a proof is omitted` where the place it names is not in `<p>` |
| a line starting `Missing proof at ` | `<p>:<line>:<col>: a step has no proof`, or `<p>: a step has no proof`, alike |
| any other line starting `[ERROR]:` or `Proof incomplete` | `<p>: the proof system did not accept it: <the line, without its [ERROR]: >` |
| an exit status other than 0 | `<p>: the proof system did not accept it: it ended with status <n>[: <words>]`, or `it was ended before it finished[: <words>]` where a signal ended it, `<words>` being the last line it printed that is not empty, does not start with `(*` and is no line of its stack, one starting `Raised at `, `Re-raised at ` or `Called from ` |
| for `<n>_proofs` and then `SpexProved_<n>`, no line `File "./<module>.tla", line <l>, character <c> to line <a>, character <b>:`, at any line and column, directly followed by `[INFO]: All <k> obligation[s] proved.`, `<k>` being 1 or more | `<p>: the proof system did not accept it: it did not report every obligation of <module> proved` |

- the parser's message is read as [[guards-40](#guards-40)] says, and `<words>` are the first two lines Java wrote on standard error that are no line of a stack;
- an omitted or missing proof is told whatever the proof system says of the obligations, and of the lines that tell one, the first it printed;
- the first five conditions run no tool, so no tool runs on a proof file whose text is refused, nor on any without a proof system;
- TLC's parser finds no file but those its folder holds, its own standard modules and those of the proof system [[guards-40](#guards-40)], so a proof file loads nothing else;
- a reason is told with no sequence, a failed proof showing none.

### The check record

#### guards-75

The check record of a guard shall be the JSON file `checked.json` holding `format` and the parts below, each digest a SHA-256 written in lowercase hex, written with sorted keys, an indent of two spaces and a newline at its end, as is this record of the guard `lock-9` of [[guards-15](#guards-15)] ([DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md)):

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
    "proofs": "e4d66f4",
    "sha256": "<64 hex digits>",
    "spex": "5.0.0",
    "tlc": "2.19"
  }
}
```

| Part | Holds |
| --- | --- |
| `model` | `sha256`, the digest of the guard's model files; `spex`, the version of Spex; `tlc`, the version of TLC [[guards-9](#guards-9)]; `proofs`, the version of the proof system [[guards-47](#guards-47)]; each version as the report names it [[guards-26](#guards-26)] |
| `code` | `sha256`, the digest of the code the rule depends on |
| `faults` | `sha256`, the digest of the kept faults' inputs |

| Digest | The SHA-256 of a map from label to the SHA-256 of what the label names |
| --- | --- |
| the model files' | `item <id>` for each input, its digest taken as the approval record takes it [[guards-14](#guards-14)]; `guard.yaml`, the guard file [[guards-10](#guards-10)]; `binding.yaml`, the declaration of the binding the guard file names [[guards-3](#guards-3)]; `translations/<file>` and `proofs/<file>` for each file of the guard's `translations/` and `proofs/` folders [[guards-1](#guards-1)]; each file by its bytes |
| the code's | each file of the code the rule depends on [[guards-3](#guards-3)], under a path of `code` or, where `code` is left out or names no path, under a path of `files`. In either case leave out every probe and every file under `guards/`, links followed [[guards-3](#guards-3)]. For each remaining file take its path relative to the root [[guards-1](#guards-1)] written with `/` and the bytes the copy reads through any links [[guards-12](#guards-12)] |
| the kept faults' inputs' | `model`, the digest of the model files, and `code`, the digest of the code, each standing as it is and not digested again; and `file <path>` for each file of the binding's folder [[guards-1](#guards-1)], each probe [[guards-3](#guards-3)] and each file of the guard's `faults/` folder [[guards-11](#guards-11)], `<path>` relative to the root and written with `/`, each file by the bytes a copy reads through any links [[guards-12](#guards-12)], an entry a copy leaves out being left out |

- a map is digested as the UTF-8 bytes of its JSON with sorted keys and no white space;
- any part may be absent, and a record may hold none;
- a file that is not of this form — not JSON, another `format`, a key not named here, a digest that is not 64 lowercase hex digits, or a version that is no string or an empty one — **cannot be read**, and counts as no record [[guards-62](#guards-62)];
- a `checked.json` that is a link, whatever it leads to, or that is not a file, cannot be read either, its cause being `a link, not a file` or `not a file`, so that no record is read through a link;
- the record holds no time, machine, revision or path, so that two runs that find the same of a guard write the same bytes.

#### guards-62

When `spex verify` comes to a guard, before the guard is brought in step [[guards-64](#guards-64)] or checked, the CLI shall read the guard's check record [[guards-75](#guards-75)] and find whether the change since that record touches the guard's model files or its code, and whether its kept faults are as recorded ([DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md), [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md)):

| Part | Is |
| --- | --- |
| the model files are **as recorded** | where a readable record's `model.sha256` matches the digest of the guard's model files. The record format determines compatibility. The versions of Spex, TLC and the proof system identify the tools that produced the evidence and do not affect reuse |
| the code is **as recorded** | where the record has no `code` part, or its `code` part holds the digest of the code the rule depends on as `sha256` |
| the change **touches the model** of the guard | where its model files are not as recorded, as they are not where the guard has no check record or one that cannot be read |
| the change **touches the code** of the guard | where its code is not as recorded |
| the kept faults are **as recorded** | where a readable record has a `faults` part that holds the digest of the kept faults' inputs as `sha256`, which they are not where the model files or the code are not those that digest was taken of, whatever the record's other parts hold |

- the digests are taken of the guard's files as they stand in the working folder when the guard's turn comes, before any agent's command runs for it, the items read afresh for that comparison and again at step 1 [[guards-17](#guards-17)];
- a file of the model files, of the code or of the kept faults' inputs that cannot be read leaves no digest, and the part compared with it does not hold;
- a guard whose guard file, binding declaration or items do not load is taken as one whose model the change touches, so that step 1 finds the error [[guards-17](#guards-17)];
- a record that cannot be read is told in the block of a guard that could be checked, directly after the `Approval:` line and the line under it, as `Check record: cannot be read — guards/<guard>/checked.json: <why>` [[guards-26](#guards-26)], whether or not `--full` is given;
- reading the record and taking the digests writes nothing [[guards-28](#guards-28)];
- what the change touches and whether the kept faults are as recorded decide only which steps run [[guards-63](#guards-63)] and whether an agent is called [[guards-64](#guards-64)], never a finding.

#### guards-63

When `spex verify` checks a guard, the CLI shall run on it the steps of [[guards-17](#guards-17)] of the first row of this table that holds ([DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md), [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md)):

| The run, the guard and the change since its check record [[guards-62](#guards-62)] | What runs |
| --- | --- |
| `--full` is given | steps 1 to 9, no agent being called |
| an agent's command in this run changed, added or removed one of the guard's model files, a file of its code or its check record [[guards-65](#guards-65)] | steps 1 to 9, no agent being called for it again |
| the change touches the guard's code and not its model | where `--revise` is given, the guard brought in step [[guards-64](#guards-64)], then steps 1 to 9; where it is not, steps 1 to 3 and 6 to 8 |
| the change touches its code and its model | steps 1 to 9, on the guard as the change already revises it, no agent being called |
| the change touches its model and not its code | steps 1 to 9 |
| the change touches neither, and the guard's kept faults are not as recorded | steps 1 to 3 and 6 to 8: the form of the translations is not checked (step 4), TLC is not run without the code (step 5) and the proofs are not checked (step 9) |
| the change touches neither, and the guard's kept faults are as recorded | steps 1, 2, 3, 6 and 7: as the row above, and the kept faults are **taken from the record**, none being tried (step 8) |

- where the table omits steps 4, 5 and 9 but the digest of the model files loaded in step 1 differs from the recorded one, steps 4, 5 and 9 run too, without reconsidering whether to call an agent [[guards-62](#guards-62)] [[guards-64](#guards-64)];
- where steps 4, 5 and 9 are not run, the result [[guards-23](#guards-23)] and the pass rule [[guards-25](#guards-25)] take from the check record that every translation allows each permitted case and forbids each forbidden case, that the translations are in agreement, that the model is checked and keeps the rule, the rule applying at some step of it, and that the proofs are accepted;
- TLC's table of the model's steps, which steps 6 and 7 walk [[guards-22](#guards-22)] [[guards-57](#guards-57)], is then still written, by one run of TLC on the first translation in name order that lists the model's steps and checks nothing of the rule [[guards-40](#guards-40)], a run that does not end complete leaving the code not validated and no kept fault tried, with the cause [[guards-38](#guards-38)] gives, which for a run stopped at the time limit is `a timeout: TLC was stopped after <n> second[s] while it listed the model's steps`;
- the guard's block then holds, in place of its lines `Cases, without the code:`, `Translations against each other:`, `On the model:` and `Proofs:`, the one line `Not run again: the model check and the proofs, as the check record holds them.` [[guards-26](#guards-26)];
- its result's assumptions then hold `the check record is true of this model: not checked` after the seventh [[guards-23](#guards-23)];
- where the last row omits step 8 but the digest of the kept faults' inputs, taken of the model files, the binding's folder, the probes and the kept faults loaded in step 1 and of the code copied for step 6 [[guards-76](#guards-76)], differs from the recorded one or cannot be taken, step 8 runs too and the kept faults are not taken from the record;
- only so are the kept faults taken from the record: a kept fault that a row runs step 8 for and that a failed check keeps from being tried is not tried [[guards-24](#guards-24)];
- where the kept faults are taken from the record, the pass rule [[guards-25](#guards-25)] takes from it that every kept fault is caught [[guards-24](#guards-24)] and that the kept faults reproduce every forbidden case [[guards-71](#guards-71)], the guard's block holds, in place of its `Kept fault` lines and of the `Forbidden case` line of each case the code as it stands does not do, the one line `Not run again: the kept faults, as the check record holds them.` [[guards-26](#guards-26)], and its result's assumptions end with `the check record is true of these kept faults: not checked` [[guards-23](#guards-23)], the guard's number of kept faults being counted on the guard as it stands all the same;
- the number of translations is counted on the guard as it stands, whatever steps run;
- where the change touches the guard's code and its model, in the fourth row, the guard's block says `Not brought in step again: the change already revises the guard.` after the sentence [[guards-26](#guards-26)], whether `--revise` is given or not;
- a guard of the first two rows has no `Not brought in step` line and no `Not run again` line.

#### guards-76

When `spex verify` has checked a guard that could be checked [[guards-18](#guards-18)], other than one not checked further after an agent's command [[guards-65](#guards-65)], with or without `--full`, the CLI shall write the guard's check record [[guards-75](#guards-75)] that is true of the guard as it stands, with the parts below, and only where the file's bytes then change ([DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md)):

| Part | Written |
| --- | --- |
| `model` | the digest of the guard's model files and the versions of Spex, TLC and the proof system this run names [[guards-26](#guards-26)], where in this run they passed steps 4, 5 and 9 [[guards-79](#guards-79)]; the record's own `model` part, unchanged, where steps 4, 5 and 9 were taken from it [[guards-63](#guards-63)]; and otherwise none |
| `code` | the digest of the code the rule depends on, where the guard passes [[guards-25](#guards-25)] or every reason it does not pass is one of having been brought in step in this run [[guards-65](#guards-65)]; and otherwise the `code` part the record held before any agent's command in this run, where it could then be read and held one, so that no part an agent's command wrote is kept [[guards-65](#guards-65)] |
| `faults` | the digest of the kept faults' inputs, where step 8 ran in this run and the `code` part is written anew, so that every kept fault was caught and every forbidden case reproduced on these inputs; the record's own `faults` part, unchanged, where the kept faults were taken from it [[guards-63](#guards-63)]; and otherwise none, so that no trial that fell short leaves a part a later run would take |

- each digest is taken when the guard is loaded for step 1 [[guards-17](#guards-17)] and again when its checks end, the first `model` digest taken from the file bytes and item texts actually loaded and the second from the files and items the guard then names [[guards-75](#guards-75)] [[guards-14](#guards-14)];
- the `code` digest [[guards-75](#guards-75)] is also taken from the bytes copied for step 6 [[guards-17](#guards-17)] before the binding's `commands` run in the copy [[guards-12](#guards-12)], and the `faults` digest holds the `model` and `code` digests so taken with the files of the binding's folder, the probes and the kept faults by the bytes loaded for step 1, which are those every copy holds and every trial applies [[guards-12](#guards-12)];
- a part whose digests differ or cannot all be taken is not written anew [[guards-79](#guards-79)], the record keeping a `model` or `code` part as it held it before any agent's command in this run, or holding none where it held none, and holding no `faults` part;
- where the record is a link, the link is removed and the record written as a file in its place, so that nothing is written through a link [[guards-28](#guards-28)];
- where no part is to be written, no record is written, and an existing record is removed where it could be read and held a part, and left as it is where it cannot be read;
- the record is written after the guard's checks and the validation of its code end, and before its reasons and the run's fitness to publish are found [[guards-65](#guards-65)], so that a record that differs from what `HEAD` holds is a change not committed;
- the guard's block says, directly after the `Approval:` line and the line under it, and after any line on a record that cannot be read [[guards-62](#guards-62)], `Check record: written, commit guards/<guard>/checked.json` where the file was written, `Check record: removed, commit the removal of guards/<guard>/checked.json` where it was removed, `Check record: not written — guards/<guard>/checked.json: <what the system said>` where it could not be written or removed, and no such line where the file was left as it was [[guards-26](#guards-26)];
- if step 9 ran and did not accept the proofs [[guards-46](#guards-46)] and the record before any agent's command held the digest of the model loaded for this check, a successful write or removal instead says `Check record: <action> — guards/<guard>/checked.json. The previous record covered this model. Review why the proofs were not accepted and rerun spex verify --full <guard> before committing.`, with `<action>` standing for `written` or `removed` [[guards-26](#guards-26)];
- a record that cannot be written or removed changes no result and no exit status [[guards-27](#guards-27)].

#### guards-79

When `spex verify` writes a guard's check record [[guards-76](#guards-76)], the CLI shall have its `model` part hold the digest [[guards-75](#guards-75)] of the model files only as a run loaded them for step 1 and found them to pass steps 4, 5 and 9 [[guards-17](#guards-17)], so that a later run takes those steps from the record [[guards-63](#guards-63)] for no files a run did not check ([DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md)):

- model files pass steps 4, 5 and 9 where step 4 finds every translation's form, step 5 finds the check of cases to end without a failure, the translations in agreement or the guard with one translation, and the model checked to its end with the rule not broken on it and applying at some step, and step 9 finds the proofs accepted.

### Bringing a guard in step

#### guards-90

When `spex verify` checks a guard, the CLI shall count the guard's kept faults as tried, in the `faults` part of the check record it leaves [[guards-76](#guards-76)] and in taking them from that record [[guards-63](#guards-63)], only for inputs [[guards-75](#guards-75)] that one run loaded and copied and on which that run found every kept fault caught [[guards-24](#guards-24)] and every forbidden case reproduced [[guards-71](#guards-71)] ([DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md), [DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md)).

#### guards-64

Where `spex verify` is given `--revise`, which it takes only without `--full` and with the environment variable `SPEX_AGENT` holding a word [[guards-27](#guards-27)], when the change since a guard's check record touches its code and not its model [[guards-62](#guards-62)] and no agent's command in this run changed the guard's files [[guards-63](#guards-63)], the CLI shall run the command `SPEX_AGENT` holds to bring the guard in step, before the guard's steps [[guards-63](#guards-63)], as the table says ([DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md), [DR-265](../decisions/265-checks-follow-what-a-change-can-affect.md)):

| Part | Is |
| --- | --- |
| program and arguments | the words of `SPEX_AGENT`, split on white space, the program first, run without a shell |
| working folder | the root [[guards-1](#guards-1)] |
| standard input | the text below, then the end of the input |
| environment | the one `spex verify` was given, less `SPEX_AGENT`, so that a `spex verify` the command runs can call no agent, whatever options it is given |
| time limit | the guard's time limit [[guards-10](#guards-10)]; at the limit the command and every process it started that `spex verify` can find are stopped, as a command's are [[guards-12](#guards-12)] |
| output | not shown, and no part of a result |

```text
Bring the guard <guard> in step with the code its rule <rule> depends on.
That code has changed since the guard last passed.
Follow the guard skill's step for bringing a guard in step.
Commit what you revise, with the check record `spex verify` leaves.
```

- `<guard>` is the guard's ID and `<rule>` the rule's ID [[guards-2](#guards-2)];
- when the command ends, Spex checks what it did, and whether what it revised is committed, before it checks the guard [[guards-65](#guards-65)];
- the agent commits what it revises, and Spex commits nothing and stages nothing.

#### guards-70

Where `spex verify` is given neither `--full` nor `--revise`, whatever `SPEX_AGENT` holds, when the change since a guard's check record touches its code and not its model [[guards-62](#guards-62)], the CLI shall call no agent, run the steps [[guards-63](#guards-63)] gives for that change on the guard as it stands, and say in the guard's block `Not brought in step: --revise is not given.` [[guards-26](#guards-26)] ([DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md), [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md)).

#### guards-65

When the command that brings a guard in step ends [[guards-64](#guards-64)], with any status, the CLI shall find what the command did, by comparing the project's files in the working folder with what they were before the command ran and the commit `HEAD` names after the command with the one it named before, and settle the guard by the first row of this table that holds ([DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md), [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md)):

| What the command did | The guard |
| --- | --- |
| changed, added or removed a file of the code the rule of any guard of the project depends on [[guards-3](#guards-3)] | is not checked further, and its result is `Inconclusive` [[guards-23](#guards-23)], with the cause `the agent changed code the rule depends on: <path>` |
| changed or removed a kept fault of the guard whose patch applied [[guards-11](#guards-11)] to the project's files as they were before the command, or changed, added or removed any kept fault or the check record [[guards-75](#guards-75)] of another guard of the project | the same, with the cause `the agent changed a kept fault that still applied: <path>` where `<path>` is a kept fault of the guard, `the agent changed another guard's kept fault: <path>` where it is another guard's, and `the agent changed another guard's check record: <path>` where it is another guard's check record |
| could not start, was stopped at the time limit, or ended with a status other than 0 or by a signal | the same, with the cause `the agent's command could not start: <cause>`, `the agent's command was stopped after <n> second[s]`, `the agent's command ended with status <n>` or `the agent's command was ended before it finished` |
| changed an approved item of any guard of the project, its guard item, its rule or an item either cites directly [[guards-2](#guards-2)], or changed, added or removed any guard's `approval.json` | is checked as revised by every step [[guards-17](#guards-17)], step 2 finding it not approved [[guards-19](#guards-19)] where the item or the record is its own, an otherwise approved guard naming as `changed` each of its own items the command changed, a record of its own that the command changed or added being told as `the agent wrote the approval record` whatever it holds, and does not pass in this run where it is another guard's, with the reason `the agent changed what a person approves: <path>` [[guards-25](#guards-25)] |
| anything else | is checked as revised by every step [[guards-17](#guards-17)] |

- the project's files are its tracked files and the untracked files Git does not ignore, and every file a guard of the project loads, copies or runs, whatever Git ignores, the CLI reading every guard of the project for this and for the rows, whatever guards the run names, to know each guard's approved items, approval record, kept faults and the code its rule depends on, a guard whose declaration or items cannot be loaded not stopping the check of the guards of the run — every guard's folder [[guards-1](#guards-1)], its check record among them, each file holding one of its approved items including direct citations [[guards-14](#guards-14)], every binding's folder with all it holds, its module among them, every probe [[guards-3](#guards-3)], and the files the declarations copy [[guards-12](#guards-12)], the tests the test command runs among them [[guards-53](#guards-53)] — compared by path, bytes and mode;
- a path is one the command changed, added or removed where the working folder holds it after the command otherwise than before, or where the tree of the commit `HEAD` names after the command holds it otherwise than the tree of the commit `HEAD` named before, a path held by only one of the two counting, so that a commit the command made counts though it restored the working file, an approved item being read from both commits where its file's entry differs;
- a path is of the code [[guards-3](#guards-3)] where it is so by the declarations and files as they were before the command, by those as it left them, or by the earlier declarations over the files as it left them, so that code moved by a change to a declaration counts;
- what differs, when the next command starts or the run ends, from what a command left is that command's doing, a process it started having outlived it, and counts in the guard's list of revisions, its reasons for not passing [[guards-25](#guards-25)] and the run's fitness to publish, without changing the row that settled the guard or repeating its checks;
- the second row judges a change found later against the guard the command was called for, a kept fault of that guard counting only if its patch applied before the command ran;
- `<path>` in a row's cause or reason is the first in sorted order of the paths that the row names, and `<cause>` as for a command of the binding [[guards-36](#guards-36)];
- in every row, the guard's block lists under `Revised by the agent:` every path the command changed, added or removed, one to a line in sorted order, or says `Brought in step: nothing revised.` [[guards-26](#guards-26)];
- a guard not checked further has its name line, the sentence, the agent's line or lines, `Result: Inconclusive` with its cause and `Does not pass — the result is Inconclusive` alone;
- in the last two rows, where the command changed, added or removed any file, the guard is checked as revised all the same, so that the report tells what the tools find of the revision, and does not pass in this run [[guards-25](#guards-25)]: a revision and its check are separate runs, and the check is the next run's, on a clean checkout of the committed revision without `--revise` [[guards-63](#guards-63)] [[guards-70](#guards-70)];
- the check record Spex writes for the guard after its checks [[guards-76](#guards-76)] is found committed or not with the rest, as a path the command revised where it did, and as another change otherwise, so that an agent commits the record a `spex verify` it runs leaves;
- its reason is then `brought in step, not committed: <path>` for each such path that is not committed — its file in the working folder differs from the one `HEAD` holds, a removed file that `HEAD` still holds among them, or it is untracked — in sorted order, and, where every such path is committed and the fourth row did not settle the guard, `brought in step: run again on the committed revision` [[guards-26](#guards-26)];
- a run in which an agent's command revised a file is **fit to publish** only where all of these hold when it ends, so that the commit a job would push holds every revision an agent made, whether it passes being the next run's to find [[guards-70](#guards-70)], and only then does `spex verify` exit `3` [[guards-27](#guards-27)] and end with the line that says to run again on the committed revision, every other such run exiting `1` and ending, after a line for each of these that does not hold, with the line that says not to publish the agent's commits [[guards-26](#guards-26)]:
  - no agent's command in it made a change that keeps it from being published [[guards-81](#guards-81)], changed, added or removed another guard's check record, or did what the third row names;
  - every path an agent's command changed, added or removed is committed: the working folder holds it as the commit `HEAD` names it, by its bytes and mode or by a link's text, whatever Git ignores, so that a revised file Git ignores and `HEAD` does not hold is not committed;
  - the working folder holds no other change that is not committed among the files Git does not ignore;
  - Spex could read every guard of the project, before and after each command: its declaration, its guard file and its items;
- what the command left stays in the working folder: Spex restores, commits and stages nothing.

#### guards-81

When an agent's command that brings a guard in step, or a process it left running, changes, adds or removes a file of the code the rule of any guard of the project depends on, a kept fault of another guard or any guard's approval record, changes or removes a kept fault of that guard whose patch applied before the command, or changes an approved item of any guard, each as the CLI finds what the command did [[guards-65](#guards-65)], the CLI shall neither pass that guard in that run nor find the run fit to publish ([DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)).

### What `spex verify` validates on the code

#### guards-21

When `spex verify` tests a guard's cases on a copy [[guards-12](#guards-12)], it shall compare each observed effect with the fields the case **compares** [[guards-10](#guards-10)] — every field each step of a permitted case states and every field each step of a forbidden case states before its last — and read the findings as follows:

| Found | When |
| --- | --- |
| a **failed case** | an observed effect differs from a field the case compares, each such field named with the case, the step and both values |
| a violation, found in that case | TLC says the rule forbids the observed effect at a record of the case's sequence of records [[guards-55](#guards-55)], a forbidden case's last step among them |
| a difference from the model, found in that case | TLC says that a record of the case's sequence is not the model's, one that differs from a field the case compares aside, or that its event is not legal [[guards-55](#guards-55)], a forbidden case's last step among them |

- where the binding has a module, it alone supplies the sequences for these comparisons, causing each case in the item's order, permitted and forbidden alike, before the steps of the model and in the same process, each from a fresh start with `start`, each event with its stated params, then `stop` [[guards-5](#guards-5)];
- with probes alone, these comparisons cover every opening of a permitted case and, on a kept fault's copy, of a forbidden case [[guards-56](#guards-56)];
- with or without a module, the tests' sequences on the project's code are searched for forbidden cases only to name violations [[guards-71](#guards-71)], never to find a failed case or require that a test open with a forbidden case;
- a case is compared no further than its first step with a field that differs;
- TLC walks each case's sequence of records with all the others [[guards-54](#guards-54)];
- a record that differs from a field the case compares is a failed case and no difference from the model, though TLC says it is not the model's, unless its event is not legal, where it is both [[guards-55](#guards-55)]. It is still counted among the records not the model's [[guards-57](#guards-57)];
- a case **goes as its steps state** where no field it compares differs;
- the stated effect of a forbidden case's last step is not compared: its record is judged by TLC as any record, so the code passes a forbidden case's steps where it gives the model's effect at the last one, an effect the rule forbids there is a violation, and one that is neither the model's nor forbidden there is a difference from the model [[guards-55](#guards-55)];
- on either copy, what a forbidden case gives at its last step is also read as [[guards-71](#guards-71)] says.

#### guards-22

When `spex verify` validates the code against the model's steps on a copy [[guards-12](#guards-12)], it shall cause every step of the model [[guards-38](#guards-38)] once through the module — a fresh start, the events of a shortest sequence to its state, then its event — shortest sequences first and ties in TLC's order, and have TLC judge each sequence it caused to its end as a sequence of records [[guards-54](#guards-54)], reading TLC's line for a sequence of `n` records [[guards-55](#guards-55)] into what the step found ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Found for a step | TLC's line for its sequence |
| --- | --- |
| the model's effect | `n` records matched |
| a **violation** | `n` − 1 matched, and the last `"forbidden"` |
| a **difference from the model** | `n` − 1 matched, and the last `"differs"` or `"not legal"` |
| **not reached** | fewer matched: an earlier step of its sequence was not matched, its effect one the rule forbids or not the model's |
| **not judged** | none: the run of records that held it was not finished |

- the module's sequences are judged in the same runs as the tests', before them [[guards-54](#guards-54)];
- where a run of records is stopped at the time limit or runs out of memory, no record of that run or of a later one is judged: no violation and no difference is found in them, each step of the model in them is counted as **not judged** [[guards-26](#guards-26)], and the cause stands under the result [[guards-23](#guards-23)];
- the first violation and the first difference on the project's code are shown, each with its sequence: the steps before it with the observed effects, its event, the model's effect or that the model does not find the event legal, and the observed effect;
- a difference means that the code gave an effect the model does not give and the rule does not forbid, or an event the model does not find legal there: the rule was not seen broken, and the check cannot go on from there;
- **a sequence did not repeat** where the same events from a fresh start, caused again in the same process, give another effect at their last step, the first such being kept with both effects;
- a failing binding [[guards-36](#guards-36)], a project file loaded from outside the copy [[guards-13](#guards-13)] and a timeout [[guards-12](#guards-12)] end the process, the steps not yet caused being not tested;
- an event the model does not find legal is no step of the model and is not tried;
- Spex tries each step from one sequence and does not explore the code's own states.

#### guards-23

When the checks of a guard that can be checked and the validation of its code end, `spex verify` shall give the guard one result, the first row of this table that it found ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md), [DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md), [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-257](../decisions/257-the-model-follows-the-code.md)):

| Result | What it establishes |
| --- | --- |
| `Violated on the code` | the code did what the rule forbids, at a step of a case [[guards-21](#guards-21)] or of the model [[guards-22](#guards-22)], or at a record of the tests [[guards-55](#guards-55)] |
| `Code differs from the model` | at a step of the model, a step of a case, a forbidden case's last among them, or a record of the tests, the code gave an effect the model does not give and the rule does not forbid, a record that differs from a field its case compares aside, or an event the model does not find legal there [[guards-21](#guards-21)] [[guards-22](#guards-22)] [[guards-55](#guards-55)] |
| `Rule broken on the model` | TLC found a sequence after which the model, which says what the code does, gives an effect the rule forbids [[guards-38](#guards-38)] |
| `Case failed` | a case did not go on the code as its steps state, in a field the case compares [[guards-21](#guards-21)] [[guards-56](#guards-56)] |
| `Inconclusive` | the checks could not settle: a failed check of cases [[guards-20](#guards-20)], translations that differ or were not compared [[guards-39](#guards-39)], a model not checked or one in which the rule applies at no step [[guards-38](#guards-38)], a failing binding [[guards-36](#guards-36)], a project file loaded from outside the copy [[guards-13](#guards-13)], a timeout of a command or of the copy's process [[guards-12](#guards-12)], tests that ended with another status than 0, were ended before they finished, were not done at the time limit or left processes running when they ended [[guards-53](#guards-53)], a run of records stopped at the time limit or out of memory [[guards-55](#guards-55)], a sequence that did not repeat, a step of the model not tested, not reached or not judged [[guards-22](#guards-22)], a sequence of records that is not whole [[guards-52](#guards-52)], a permitted case not seen on the code [[guards-56](#guards-56)], a record not judged, the rule applying at no record [[guards-57](#guards-57)], proofs not accepted [[guards-46](#guards-46)], or an agent that changed what it may not change or whose command failed [[guards-65](#guards-65)] |
| `Rule proved, code validated` | none of these: TLC checked every state the model reaches, complete for the declared values, and the model never gives an effect the rule forbids; the proofs were accepted [[guards-46](#guards-46)], so the proof system proved that each translation's model keeps the rule and that every other translation agrees with the first, for any values the assumptions of the declaration in TLA+ allow [[guards-44](#guards-44)]; on the code, every step of the model was caused once through the module where the binding has one, and every sequence of the tests was whole where it has probes, every record of them matched the model, the rule applied at one record or more, and every permitted case, and every forbidden case a module caused up to its last step, went as its steps state |

- what was found stands whatever comes after it: what a copy's process observed in the sequences it caused to their end, before a failing binding, a timeout or its early end, and the records the tests wrote, whatever their ending, are still compared and judged, a finding standing only in a sequence of which every translation that judges it says the same [[guards-61](#guards-61)];
- a row above `Inconclusive` is the result though something also left the checks short, which is then printed under it [[guards-26](#guards-26)], as `Case failed` is where a case failed and a run of records was stopped, or, where step 9 ran after a failed case [[guards-17](#guards-17)], where the proofs were not accepted;
- what the code did outranks what was found on the model alone, a failed case aside: where the rule is broken on the model, that is the result only where neither a violation nor a difference from the model was found on the code [[guards-21](#guards-21)];
- `Rule broken on the model` alone does not tell whether the fault lies in the code, the model or the translation's rule operators. The drafting skill uses the sequence TLC prints to choose the remedy [[agent-skills-13](agent-skills.md#agent-skills-13)];
- `Rule proved, code validated` is no proof about the code: it says what the code did in the runs the tests made, and the code can still break the rule in a run no test made;
- every result rests on these assumptions, printed under it in this order, one to a line [[guards-26](#guards-26)], each naming the means by which it is held and not what the run found, `<v>` being the version of the proof system [[guards-47](#guards-47)], `the proof system and its solvers are sound: not checked` the fifth where the run has none, `<the order>` printed only where the binding has probes [[guards-5](#guards-5)] and its declaration gives a `values` set an order [[guards-3](#guards-3)], so that a record can hold a value of that set outside its declared ones [[guards-54](#guards-54)], and the last two as the table below gives them for what the binding has:

```text
the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
the proof system <v> and its solvers are sound: not checked
<the order>
<the sixth>
<the seventh>
```

- `<the order>` is `values outside the declared ones are given to TLC in the declared order: by Spex's own sort, of which TLC checks only that no value stands twice`;
- where steps 4, 5 and 9 were not run [[guards-63](#guards-63)], one more assumption follows the seventh, `the check record is true of this model: not checked`, and the result rests on what the check record holds of the cases, the translations' agreement, the model and the proofs, as [[guards-63](#guards-63)] takes them;
- where the kept faults were taken from the check record [[guards-63](#guards-63)], the last assumption is `the check record is true of these kept faults: not checked`, after that of the model, and what the second and the sixth say each kept fault checks is what the runs that wrote the record found.

| The binding has | The sixth | The seventh |
| --- | --- | --- |
| a module | `the module reports every event truly and in order: checked in part, by each kept fault` | `the tests reach the behavior that matters: not checked; the module tries each step of the model once` |
| probes | `the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole` | `the tests reach the behavior that matters: not checked; the result says how much of the model the records reached, and not that the code met a forbidden case's steps` |
| both | `the module and the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole` | `the tests reach the behavior that matters: not checked; the module tries each step of the model once` |

#### guards-24

When `spex verify` checks a kept fault, it shall make the tests of [[guards-21](#guards-21)] and [[guards-22](#guards-22)] and run the project's tests [[guards-53](#guards-53)], as the binding has them, on a copy of its own with the fault's patch applied [[guards-12](#guards-12)], TLC judging that copy's records in runs of their own [[guards-54](#guards-54)], and decide whether the fault was caught by the first row that holds ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md), [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

| Found | Reason, as printed | When |
| --- | --- | --- |
| not tried | `TLC was stopped after <n> second[s] while it listed the model's steps` | the run that lists the model's steps, of a model on which the rule is broken [[guards-38](#guards-38)] or where steps 4, 5 and 9 are not run [[guards-63](#guards-63)], was stopped at the time limit |
| not tried | `the check of cases without the code failed` | steps 6 to 8 are not run [[guards-17](#guards-17)] and the check of cases failed or was not made [[guards-20](#guards-20)] |
| not tried | `the translations differ` | as [[guards-39](#guards-39)] says |
| not tried | `the translations were not compared` | their comparison was stopped at the time limit [[guards-39](#guards-39)] |
| not tried | `the model was not checked` | its check was stopped at the time limit [[guards-38](#guards-38)] |
| not tried | `the rule applies at no step of the model` | as [[guards-38](#guards-38)] says |
| not tried | `the binding failed: <cause>` | a failing binding that leaves no copy made, the fault's or that of the project's code, without whose digest no fault's copy is made [[guards-12](#guards-12)]: one found before any copy, or a copy that cannot be made [[guards-36](#guards-36)] |
| not caught | `the patch does not apply: <cause>` | as [[guards-11](#guards-11)] says |
| not caught | `the patch changes nothing` | as [[guards-11](#guards-11)] says |
| not caught | `the binding failed: <cause>` | a command of the binding fails [[guards-36](#guards-36)] |
| not caught | `a timeout: not done after <n> second[s]` | a command is stopped at the time limit |
| caught | — | a violation on this copy was not found on the copy of the project's code |
| not caught | `every violation on this copy was also found on the code as it stands` | one or more violations on this copy, every one found on the project's code too |
| not caught | the cause [[guards-61](#guards-61)] gives, without its `a timeout: ` | the translations judge a sequence of records differently, or another translation's run was stopped with a forbidden effect not yet judged by it |
| not caught | `the binding failed: <cause>`, `a timeout: not done after <n> second[s]`, or `a project file was loaded from outside the copy: <path>` | the copy's process ended before every sequence was caused, for that cause |
| not caught | `the binding failed: the test command (<words>) could not start: <cause>` | the test command cannot start [[guards-53](#guards-53)] |
| not caught | `a timeout: the tests were not done after <n> second[s]` | the test command is stopped at the time limit [[guards-53](#guards-53)] |
| not caught | `the binding failed: <cause>`, the cause being one of a probe's line, the folder of records or no sequence written [[guards-36](#guards-36)] | the tests' records give that cause |
| not caught | `TLC was stopped after <n> second[s] while it judged the records` | a run of records is stopped at the time limit |
| not caught | `TLC ran out of memory while it judged the records` | a run of records runs out of memory [[guards-55](#guards-55)] |
| not caught | `the code gave no effect the rule forbids in <n> record[s] judged[; <m> not matched][; the tests ended with status <s>][; the tests left processes running when they ended]`, the status part being `; the tests were ended before they finished` where a signal ended them | the binding has probes, `<m>` being the records judged that TLC did not find matched, `<s>` the test command's status where it is not 0, and the last part standing where the tests left processes running [[guards-53](#guards-53)] |
| not caught | `the code gave no effect the rule forbids in <n> step[s] tested[; <n> did not give the model's effect]` | the binding has a module alone, and every sequence was caused |

- the first six reasons are also why the project's code is not validated [[guards-17](#guards-17)];
- a kept fault not tried is not caught, so it too keeps the guard from passing [[guards-25](#guards-25)];
- a violation stands on either copy where TLC says `"forbidden"` at a record [[guards-55](#guards-55)] under every translation that judges the sequence [[guards-61](#guards-61)], even if the process or the tests fail or are stopped;
- two violations are the same where every record from the fresh start through the forbidden record has the same event, params and observed effect, compared as values of their types [[guards-4](#guards-4)], whatever the sequences' sources, names or later records;
- a caught fault is shown at the first violation on its copy absent from all the violations on the project's code, in sequence order [[guards-52](#guards-52)], with its sequence [[guards-26](#guards-26)].

#### guards-71

When `spex verify` checks a guard, it shall report each forbidden case by the first row that holds, using the same test on every copy for whether a sequence takes the case to its forbidden effect [[guards-72](#guards-72)] ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)):

| Where a sequence seen for the case takes it to its forbidden effect | Finding |
| --- | --- |
| on the copy of the project's code | the code as it stands does this, with no credit to any kept fault, even one caught by another violation [[guards-24](#guards-24)] |
| on a kept fault's copy, at a violation the project's code did not also give [[guards-24](#guards-24)] | **reproduced** by each such fault |
| otherwise | **reproduced by no kept fault**, a fault not tried having no copy to reproduce it on |

- the sequences seen for the case are the one the module caused for it [[guards-21](#guards-21)] and every sequence of the tests that opens with it [[guards-56](#guards-56)], as the binding has them;
- for the code or for each fault credited, the report [[guards-26](#guards-26)] names the first such sequence that shows the finding, in the copy's order [[guards-52](#guards-52)];
- where the kept faults were taken from the check record [[guards-63](#guards-63)], only the first row is found, and a case it does not hold of gets no finding of this run.

#### guards-72

When `spex verify` checks a kept fault on a copy of its own [[guards-24](#guards-24)], it shall find no forbidden case of the guard item reproduced by that fault [[guards-71](#guards-71)] unless a sequence it sees for the case on that copy **takes the case to its forbidden effect** — the record of each of the case's steps, the last among them, holding the value of every field the step states [[guards-10](#guards-10)], and TLC saying `"forbidden"` at the record of the case's last step [[guards-55](#guards-55)], under every translation that judges the sequence [[guards-61](#guards-61)] — so that no forbidden case that nothing on that copy took to its forbidden effect is credited as protected ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)).

#### guards-25

When `spex verify` has checked a guard, it shall find that the guard passes only where all of these hold ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md), [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md)):

- its inputs are approved [[guards-19](#guards-19)];
- every translation allows each permitted case and forbids each forbidden case [[guards-20](#guards-20)];
- it has two translations or more, and they are in agreement [[guards-39](#guards-39)], a guard with one being checked and validated in full and given its result all the same;
- the result is `Rule proved, code validated` [[guards-23](#guards-23)];
- it has at least one kept fault, and every kept fault is caught [[guards-24](#guards-24)];
- the kept faults reproduce every forbidden case the project's code did not itself take to its forbidden effect [[guards-71](#guards-71)], any case it did already ruling out a pass by the result [[guards-23](#guards-23)];
- no agent's command that brought it in step [[guards-64](#guards-64)] changed, added or removed one of the project's files [[guards-65](#guards-65)] in this run, a run in which any agent's command did so exiting `3` or `1` [[guards-27](#guards-27)], so that a run that succeeds checked a commit no agent changed;
- where the kept faults were taken from the check record [[guards-63](#guards-63)], the fifth and sixth conditions are taken from it [[guards-62](#guards-62)], the number of kept faults aside, which is counted on the guard as it stands;
- where steps 4, 5 and 9 were not run [[guards-63](#guards-63)], the second and third conditions and the proofs' part of the result are taken from the check record [[guards-62](#guards-62)], the number of translations aside, which is counted on the guard as it stands.

### The records TLC judges

#### guards-54

When `spex verify` has the sequences of records of a copy [[guards-52](#guards-52)], it shall have TLC judge them in runs of records, one after another, each run of TLC [[guards-40](#guards-40)] on a file `SpexRecords.tla` of its own that it generates by the rules below from the declaration [[guards-3](#guards-3)], the translation that judges, the first in name order but in the runs [[guards-61](#guards-61)] adds, and the run's sequences, the same sequences always giving the same bytes, as the eight sequences of two files of lines that tests of the lock of [[guards-8](#guards-8)] wrote, under translation `a` of [[guards-7](#guards-7)], give this file ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

```tla
---- MODULE SpexRecords ----
\* Generated by Spex. The records of the code, each sequence walked through the model of translation a.
EXTENDS Integers, FiniteSets, Sequences, TLC

\* The value of a field of a type `T?` that holds nothing.
CONSTANT Missing

\* values.user: its declared values and the 2 others the records hold,
\* in the order the binding declares, text. One value comes before another where its
\* place in this list is lower: a strict total order, since TLC finds no value twice in it.
SpexUserOrder == <<
  "Al", "ann", "bob", "cy", "zed"
>>
SpexUserValues == {SpexUserOrder[i] : i \in 1..Len(SpexUserOrder)}
ASSUME SpexUserOnce == Cardinality(SpexUserValues) = Len(SpexUserOrder)
ASSUME SpexUserNotMissing == Missing \notin SpexUserValues
SpexUserPlace ==
  [x \in SpexUserValues |-> CHOOSE i \in 1..Len(SpexUserOrder) : SpexUserOrder[i] = x]
SpexUserBefore(x, y) == SpexUserPlace[x] < SpexUserPlace[y]

\* The model and the rule: translation a, over those values.
M == INSTANCE a WITH User <- SpexUserValues, UserBefore <- SpexUserBefore

\* Each different record, once: its event with its params, then the effect the code gave.
SpexRecord == <<
  <<[event |-> "take", who |-> "ann"], [granted |-> TRUE, holder |-> "ann", waiting |-> {}]>>,
  <<[event |-> "take", who |-> "cy"], [granted |-> FALSE, holder |-> "ann", waiting |-> {"cy"}]>>,
  <<[event |-> "take", who |-> "bob"], [granted |-> FALSE, holder |-> "ann", waiting |-> {"bob", "cy"}]>>,
  <<[event |-> "leave", who |-> "ann"], [holder |-> "bob", queue |-> 1]>>,
  <<[event |-> "take", who |-> "zed"], [granted |-> TRUE, holder |-> "zed", waiting |-> {}]>>,
  <<[event |-> "take", who |-> "bob"], [granted |-> FALSE, holder |-> "zed", waiting |-> {"bob"}]>>,
  <<[event |-> "take", who |-> "Al"], [granted |-> FALSE, holder |-> "zed", waiting |-> {"Al", "bob"}]>>,
  <<[event |-> "leave", who |-> "zed"], [holder |-> "Al", queue |-> 1]>>,
  <<[event |-> "reset"], <<>>>>,
  <<[event |-> "take", who |-> "bob"], [granted |-> FALSE, holder |-> "ann", waiting |-> {"bob"}]>>,  \* 10
  <<[event |-> "take", who |-> "cy"], [granted |-> TRUE, holder |-> "ann", waiting |-> {"bob", "cy"}]>>,
  <<[event |-> "leave", who |-> "ann"], [holder |-> Missing, queue |-> 1]>>,
  <<[event |-> "take", who |-> "bob"], [granted |-> TRUE, holder |-> "bob", waiting |-> {}]>>,
  <<[event |-> "take", who |-> "cy"], [granted |-> TRUE, holder |-> "bob", waiting |-> {"cy"}]>>,
  <<[event |-> "take", who |-> "ann"], [granted |-> FALSE, holder |-> "ann", waiting |-> {"ann"}]>>,
  <<[event |-> "take", who |-> "cy"], [granted |-> TRUE, holder |-> "cy", waiting |-> {}]>>
>>

\* Each sequence, from a fresh start: its records in order, each by its place in SpexRecord.
SpexSequence == <<
  \* 1: "TestWaitAndPass" (4711.jsonl, seq "1")
  <<1, 2, 3, 4>>,
  \* 2: "TestNewUsers" (4711.jsonl, seq "2")
  <<5, 6, 7, 8, 9>>,
  \* 3: "TestThirdTaker" (4711.jsonl, seq "3")
  <<1, 10, 11, 4>>,
  \* 4: "TestLeaveCount" (4711.jsonl, seq "4")
  <<1, 12, 13, 14>>,
  \* 5: "TestGap" (4712.jsonl, seq "1"); not whole: place 2 is missing
  <<13>>,
  \* 6: "TestTakeTwice" (4712.jsonl, seq "2")
  <<1, 15>>,
  \* 7: "TestGrab" (4712.jsonl, seq "3"); not whole: place 2 cannot be read
  <<16>>,
  \* 8: (4712.jsonl, seq "4"); not whole: it has no end
  <<16>>
>>

Applies(s, e) == M!When(e) /\ M!While(s, e)

\* What the model says of one record, the event e with the effect f, in the state s:
\* the first of these that holds.
Said(s, e, f) ==
  IF e \notin M!Events \/ f \notin M!Effects(e) THEN "not declared"
  ELSE IF ~M!Legal(s, e) THEN "not legal"
  ELSE IF Applies(s, e) /\ ~M!Shall(s, e, f) THEN "forbidden"
  ELSE IF f # M!Effect(s, e) THEN "differs"
  ELSE "matched"

\* A walk: w.state is the model's state, w.matched records were matched, the rule applied
\* at w.applied records, w.said is what the model says of the last record judged, and
\* w.model is the model's effect there where that record is not matched and its event is legal.
\* One record more, r, with what the model says of it, said.
Step(w, r, said) ==
  [ state   |-> IF said = "matched" THEN M!After(w.state, r[1]) ELSE w.state,
    matched |-> IF said = "matched" THEN w.matched + 1 ELSE w.matched,
    applied |-> IF said \in {"matched", "forbidden", "differs"} /\ Applies(w.state, r[1])
                THEN w.applied + 1 ELSE w.applied,
    said    |-> said,
    model   |-> IF said \in {"forbidden", "differs"} THEN M!Effect(w.state, r[1]) ELSE Missing ]

One(w, r) == Step(w, r, Said(w.state, r[1], r[2]))

\* The records lo to hi of the sequence q, in order, no further than the first that is
\* not matched: the first half, then the second from where the first ended. A sequence
\* is halved so that TLC's evaluation stays shallow however long it is.
RECURSIVE Walk(_, _, _, _)
Walk(q, lo, hi, w) ==
  IF lo > hi \/ w.said # "matched" THEN w
  ELSE IF lo = hi THEN One(w, SpexRecord[q[lo]])
  ELSE Walk(q, (lo + hi) \div 2 + 1, hi, Walk(q, lo, (lo + hi) \div 2, w))

\* One sequence from the model's start: how many of its records were matched, at how many
\* the rule applied, what the model says of the first not matched, and the model's effect there.
Judged(q) ==
  LET w == Walk(q, 1, Len(q), [state |-> M!Start, matched |-> 0, applied |-> 0, said |-> "matched", model |-> Missing])
  IN <<w.matched, w.applied, w.said, w.model>>

\* TLC walks each sequence in turn and prints what it found, under the sequence's number.
ASSUME \A k \in 1..Len(SpexSequence) : PrintT(<<"sequence", k, Judged(SpexSequence[k])>>)
====
```

| Part | Rule |
| --- | --- |
| the header | the first two lines above, with the first translation's name for `a`; where the copy has more than one run, a third line `\* Sequences <a> to <b> of <n>.`, `<a>` and `<b>` being the run's first and last sequence in the copy's numbering [[guards-52](#guards-52)] and `<n>` the count of the copy's sequences |
| `EXTENDS` | `Integers, FiniteSets, Sequences, TLC`: the file does not extend the declaration in TLA+ |
| `Missing` | the two lines above, after an empty line |
| a `values` set with an order, in the order of `values` | after an empty line, the block `user` gives above with `xyz`, `Xyz` and its order as [[guards-3](#guards-3)] writes it, the separator as JSON writes a string, for `user`, `User` and `text`; its list is the set's values, as the table of a copy's values below gives them |
| a `values` set without an order, in the order of `values` | after an empty line, the block below; its list is the set's declared values as declared, then its other values in name order |
| a list of values | each a TLA+ string [[guards-8](#guards-8)], eight to a line, each line indented two spaces and ended by `,` but the last |
| the count in a set's comment | `its declared values` where the records hold no other value of the set, else `its declared values and the <n> other[s] the records hold` |
| `M` | after an empty line, its comment and `M == INSTANCE <translation> WITH`, then for each set in the order of `values` `Xyz <- SpexXyzValues` and, for a set with an order, `XyzBefore <- SpexXyzBefore`, joined by `, `; `Missing` is the file's own constant of that name, and ` WITH` and what follows it are left out for a declaration with no set |
| `SpexRecord` | after an empty line, its comment, then each different record of the run once, in the order first met, one to a line indented two spaces: `<<[event \|-> "<event>", <param> \|-> <value>, …], [<field> \|-> <value>, …]>>`, params and fields in name order, a set as `{…}` with its members in name order of their TLA+ text, `TRUE` and `FALSE`, a whole number as written, a negative one in parentheses, `Missing` for `null`, `<<>>` for an effect with no field, a value as a TLA+ string; each line ended by `,` but the last, and every tenth line by `  \* <its place>` after that |
| `SpexSequence` | after an empty line, its comment, then each sequence of the run in order, its number `<k>` counting from 1 in the run: a line `  \* <k>: <name>`, with `; not whole: <why>` where it is not whole [[guards-52](#guards-52)], then a line `  <<…>>` of the places in `SpexRecord` of its handed records, joined by `, `, 24 to a line, a further line indented four spaces, `<<>>` for a sequence with none; each such line ended by `,` but the last sequence's |
| a name in a comment | the sequence's name [[guards-52](#guards-52)], every character outside printable ASCII written `?` |
| from `Applies` to the end | after an empty line, the fixed text above, its last line `====` |

```tla
\* values.xyz: its declared values and the 1 other the records hold.
SpexXyzValues == {
  "a", "b", "c"
}
ASSUME SpexXyzNotMissing == Missing \notin SpexXyzValues
```

| A copy's values | Rule |
| --- | --- |
| the values of a `values` set | its declared values and every other value of that set the copy's records hold [[guards-51](#guards-51)], the same in every run of that copy |
| their order | the place in `SpexXyzOrder`, sorted by the declared order [[guards-3](#guards-3)] as the declared values are, and never what a record's effect says came first |
| what TLC checks of them | `SpexXyzOnce` and `SpexXyzNotMissing`: that the list holds no value twice and not `Missing`, so the order is a strict total order on the set |
| what TLC does not check | the declaration's own assumptions at these values, since the translation is instantiated and not extended: they follow from the order's form, which a person reads |
| what a translation owes these values | the same four answers at a step whatever other values a set holds [[guards-7](#guards-7)], which no tool checks |

| Bound of a run of records | Value |
| --- | --- |
| the **most records** | 100,000 records handed to TLC |
| the **most different records** | 20,000 different records |

- Spex takes the copy's sequences in their order [[guards-52](#guards-52)], the module's and the tests', and closes a run before the sequence that would bring it past the most records or past the most different records, so a sequence with more than either is a run alone;
- each run has its own `SpexRecord`, and the values and orders of the whole copy;
- the runs go one after another, each under the time limit [[guards-10](#guards-10)], in the folders and with the `.cfg` [[guards-40](#guards-40)] names;
- nothing a probe writes reaches the file but declared names, whole numbers, values as TLA+ strings, and names in `\*` comments, so a `test` that holds a line end and TLA+ text is one comment line;
- each line ends with LF, the last being `====`.

#### guards-55

When a run of records ends, `spex verify` shall read the line TLC printed for each of the run's sequences in the file of `-userFile` [[guards-40](#guards-40)], `<<"sequence", <k>, <<<matched>, <applied>, <said>, <model>>>>>`, `<k>` being the sequence's number in the run [[guards-54](#guards-54)], and find what the record at place `<matched>` + 1 of its handed records gives by its `<said>`, in a run that ended as the first row of the second table says ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

```text
<<"sequence", 3, <<2, 2, "forbidden", [granted |-> FALSE, holder |-> "ann", waiting |-> {"bob", "cy"}]>>>>
<<"sequence", 4, <<1, 0, "differs", [queue |-> 0, holder |-> Missing]>>>>
<<"sequence", 6, <<1, 0, "not legal", Missing>>>>
```

| `<said>` | The record at place `<matched>` + 1 | Gives |
| --- | --- | --- |
| `"matched"` | there is none: every record handed was matched | — |
| `"forbidden"` | its effect is one the rule forbids, and `<model>` is the model's effect | a violation: `Violated on the code` [[guards-23](#guards-23)] |
| `"differs"` | its effect is not the model's and the rule does not forbid it, and `<model>` is the model's effect | a difference from the model, or a failed case [[guards-21](#guards-21)] [[guards-56](#guards-56)] |
| `"not legal"` | the model does not find its event legal in that state, and `<model>` is `Missing` | a difference from the model |
| `"not declared"` | Spex wrote a record the declaration in TLA+ does not hold | the guard cannot be checked [[guards-18](#guards-18)] |

| The run ends | Found |
| --- | --- |
| with status 0, message 2193 and one line for each of its sequences, numbered from 1 in order | each sequence as above |
| stopped at the time limit | no record of that run or of a later one is judged, with the cause `a timeout: TLC was stopped after <n> second[s] while it judged the records` |
| with `java.lang.OutOfMemoryError` in a message, or message 1001 | the same, with the cause `TLC ran out of memory while it judged the records` |
| at an expression TLC cannot evaluate, message 2105 | the guard cannot be checked [[guards-18](#guards-18)], at the sequence after the last line TLC printed |
| with a false assumption, message 2104, or in any other way | the guard cannot be checked, as for any run of TLC [[guards-40](#guards-40)] |

- `<matched>` records were matched: each gave the model's effect in a state the model reached from its `Start`, the walk going on from the state after it;
- `<applied>` counts the matched records at which the rule applied, and the record not matched where its event is legal and the rule applies there;
- the walk goes no further than its first record that is not matched, so the records after it are not judged [[guards-57](#guards-57)];
- `Said` asks whether the event is legal before it asks the rule, so an operator of the rule is evaluated only where the event is legal [[guards-7](#guards-7)], and it tells a forbidden effect before one that is merely not the model's;
- the lines are read as printed values are [[guards-40](#guards-40)], `<model>` being printed as `the model gives <effect>` [[guards-26](#guards-26)].

#### guards-56

Where a binding has probes [[guards-5](#guards-5)], `spex verify` shall find that a sequence of the tests **opens with** a case where its first records handed to TLC [[guards-52](#guards-52)], as many as the case has steps, hold the case's events in order with the case's params, compared as values of their types [[guards-4](#guards-4)], and read each opening subject to case comparisons [[guards-21](#guards-21)] by this table ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Found | Gives |
| --- | --- |
| with probes alone, a permitted case no sequence of the project's code opens with | `Inconclusive`, the cause `a permitted case was not seen on the code: "<label>"` [[guards-23](#guards-23)] |
| in a sequence that opens with the case, the first step whose record differs in a field the case compares | a failed case, with the case, the step, the field, both values and the sequence [[guards-21](#guards-21)] |
| TLC's `"differs"` at that very record [[guards-55](#guards-55)] | no difference from the model: the record is a failed case alone |
| TLC's `"forbidden"` at any record of the sequence | a violation, as at any record |
| TLC's `"differs"` at another record, or `"not legal"` | a difference from the model, as at any record |

- a sequence with fewer handed records than the case has steps does not open it, so a sequence that holds only the case's first two steps of four does not;
- where the case is compared in the tests [[guards-21](#guards-21)], the first differing step of every sequence that opens with it is a failed case of its own [[guards-26](#guards-26)];
- one sequence may open more than one case subject to these comparisons, each compared with it alone, so that the first differing step of each is a failed case, and TLC's `"differs"` there no difference from the model, in whatever order the item lists the cases;
- with probes, even beside a module, a forbidden case is looked for on the project's code by the same opening, for the finding of [[guards-71](#guards-71)] alone. The same test command [[guards-53](#guards-53)] may take different steps on the two copies, so no such opening is required on the project's code.

#### guards-57

When TLC has judged a copy's runs of records [[guards-55](#guards-55)], `spex verify` shall count the copy's records, the module's and the tests' together, and follow its matched records through TLC's table of the model's steps [[guards-38](#guards-38)], for the line of counts [[guards-26](#guards-26)], the causes of `Inconclusive` [[guards-23](#guards-23)] and the reasons of a kept fault [[guards-24](#guards-24)] ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md)):

| Count | Is, summed over the copy's sequences |
| --- | --- |
| `<q>` sequences | the sequences of records [[guards-52](#guards-52)] |
| `<r>` records | every record of the module's sequences and every record line of the tests' sequences, a refused one among them |
| `<a>` matched | `<matched>` [[guards-55](#guards-55)] |
| `<f>` gave an effect the rule forbids | 1 for each sequence whose `<said>` is `"forbidden"` |
| `<g>` not the model's | 1 for each sequence whose `<said>` is `"differs"` or `"not legal"` |
| `<b>` not judged | the rest: for a sequence of `r` records, `r` − `<matched>`, less 1 where `<said>` is not `"matched"`, and every record of a sequence in a run stopped at the time limit or out of memory, or in a later run |
| `<c>` the rule applied at | `<applied>` |
| `<d>` reached, of `<e>` the model's steps | the rows of the table marked by the walk below, of all its rows |
| `<h>` matched beyond the declared values | the matched records the walk below stopped at or came after, in each sequence |
| judged, a kept fault's `<n>` | `<a>` + `<f>` + `<g>` |
| not matched, a kept fault's `<m>` | `<f>` + `<g>` |

1. start at the table's start;
2. for each matched record of a sequence in order, find the table's row for the state and the record's event with its params;
3. where there is one and its effect is the record's, mark it reached and go to its next state;
4. else stop following that sequence, and count its remaining matched records, that one among them, as beyond the declared values.

- `<a>`, `<f>`, `<g>` and `<b>` add up to `<r>`;
- a record not judged, and `<c>` of 0, each leave the result `Inconclusive` unless a row above it was found [[guards-23](#guards-23)];
- the walk looks up the table and evaluates nothing, and no result rests on it.

#### guards-61

Where a guard has two translations or more, while its proofs are not taken from the check record as accepted [[guards-63](#guards-63)] and a copy's records hold a value outside the declared ones [[guards-54](#guards-54)], when TLC has judged that copy's sequences with the first translation [[guards-55](#guards-55)], `spex verify` shall have TLC judge the same sequences with every other translation in name order, each in runs of its own, and let a violation, a difference from the model and a caught fault stand only in a sequence of which every translation says the same ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Found of a sequence | Gives |
| --- | --- |
| every translation gives it the same `<matched>` and `<said>` | what the first translation found in it stands |
| a translation gives it another | no violation and no difference from the model is found in it and no kept fault is caught by it [[guards-24](#guards-24)], and the cause `the translations judge a sequence of records differently: <name>: <t>: <answer>; …[, and <n> more]` leaves the result `Inconclusive` unless a row above it was found [[guards-23](#guards-23)] |
| another translation's run is stopped at the time limit, or runs out of memory, before it judged the sequence | the same, with the cause `a timeout: TLC was stopped after <n> second[s] while it judged the records under translation <t>`, or `TLC ran out of memory while it judged the records under translation <t>` |
| TLC cannot evaluate another translation at one of its records | the guard cannot be checked [[guards-18](#guards-18)] |

- TLC compared the translations at the declared values alone [[guards-39](#guards-39)], and with one value outside them every sequence of the copy is judged over other values than those [[guards-54](#guards-54)], so which translation is first in name order would otherwise decide what the code is said to have done;
- where the proofs are taken from the check record as accepted [[guards-63](#guards-63)], the translations give the same four answers for any values [[guards-44](#guards-44)], while a run that checks the proofs does so only after the code [[guards-17](#guards-17)], and where no record holds a value outside the declared ones they give the same of every record TLC judges, so no other translation judges the records then;
- the other translations judge every sequence the first one judged, cut into runs and numbered as those sequences were for it [[guards-54](#guards-54)], in the folders [[guards-40](#guards-40)] names;
- `<name>` is the sequence's name [[guards-52](#guards-52)], `<t>` a translation's name, and `<answer>` is `every record matched`, or `record <k> forbidden by the rule`, `record <k> not the model's` or `record <k> not legal`, `<k>` being `<matched>` + 1 of that translation's line [[guards-55](#guards-55)], each translation that judged the sequence named in name order, and of the sequences judged differently the first is told, in the order of sequences, with the count of the others;
- under that cause, and under a kept fault not caught for it, stands the first such sequence to the record at which the translations part, the first that some translation does not match: the records before it with the observed effects, that record with the effect the code gave, and the answer there of each translation that judged the sequence [[guards-26](#guards-26)];
- the counts [[guards-57](#guards-57)] and the steps tested [[guards-22](#guards-22)] stay as the first translation gives them, and their lines say so, `as translation <t> judges them`, wherever another translation judged a sequence otherwise, applied the rule at another number of its records or did not judge one, so that none reads as found by all;
- a finding's line on the model's effect names the first translation, `the model of translation <t> gives`, where another gives another effect at that record, and a failed case [[guards-56](#guards-56)] stays as the case's steps give it.

### Java, TLC and the proof system

#### guards-9

When `spex verify` first needs TLC in a run, it shall find Java and the one TLC that Spex pins, once for the run, an error here being a cause for which every guard that loads cannot be checked [[guards-18](#guards-18)] ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Needed | Found |
| --- | --- |
| Java | `$JAVA_HOME/bin/java`, `java.exe` on Windows, where `JAVA_HOME` is set and that file exists, else `java` on `PATH`; `java -XX:-UsePerfData -version` must run and name a version of 11 or later, `1.8…` counting as 8, Java being given `-XX:-UsePerfData` at every run so that it writes no folder of its own under the OS temp folder |
| the jar | first the file `SPEX_TLC_JAR` names, where it is set; else `tools/tla2tools-1.7.4.jar` under the Spex home [[storage-63](storage.md#storage-63)], where its SHA-256 is the pinned one; else one download of the pinned release to that path, kept only where its SHA-256 is the pinned one |
| the pin | TLC 2.19, the `tla2tools.jar` of TLA+ tools v1.7.4 [[2]], at `https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar`, sha256 `936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88` |

```text
Java was not found: spex verify runs TLC, which needs Java 11 or later — install one, or set JAVA_HOME to one
<java> -version names no version: spex verify runs TLC, which needs Java 11 or later — install one, or set JAVA_HOME to one
Java <version> is too old: spex verify runs TLC, which needs Java 11 or later — install one, or set JAVA_HOME to one
SPEX_TLC_JAR names <value>, which is no file — set it to a tla2tools.jar, or unset it for Spex to download TLC 2.19
TLC 2.19 could not be downloaded from <url>: <cause> — download it yourself, check that its sha256 is <sha256>, and set SPEX_TLC_JAR to the file
what <url> gave is not TLC 2.19: its sha256 is <found>; nothing was kept — download it yourself, check that its sha256 is <sha256>, and set SPEX_TLC_JAR to the file
TLC 2.19 could not be kept at <path>: <cause> — download it yourself, check that its sha256 is <sha256>, and set SPEX_TLC_JAR to the file
```

- Spex ships no jar;
- a jar `SPEX_TLC_JAR` names is named in the result as `not the pinned copy` unless its SHA-256 is the pinned one;
- the download runs in a child Node with `NODE_USE_ENV_PROXY=1`, so it follows the host's proxy variables where that Node can, follows redirects, and takes 300 seconds at most;
- only `spex verify` needs Java and the jar, and only once a guard loads: `spex approve` and the rest of the CLI do not.

#### guards-47

When `spex verify` finds Java and TLC for a run [[guards-9](#guards-9)], it shall find the proof system there too, once for the run, by the file that `SPEX_TLAPM` names alone, or find none, with its cause [[guards-46](#guards-46)] ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md), [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

| Found | When, `<value>` being what `SPEX_TLAPM` holds without the spaces at its two ends | Cause |
| --- | --- | --- |
| no proof system | `SPEX_TLAPM` is not set, or holds nothing but spaces | `no proof system: set SPEX_TLAPM to a tlapm executable` |
| no proof system | `<value>`, taken from the current folder, names no file | `SPEX_TLAPM names <value>, which is no file — set it to a tlapm executable` |
| no proof system | the file, run with `--version` and then with `--where`, cannot start, ends with a status other than 0, or prints nothing on standard output | `SPEX_TLAPM (<value>) does not run as tlapm: <why> — set SPEX_TLAPM to a tlapm executable`, `<why>` being the system's message of what kept it from starting or from ending within 60 seconds, `<option> ended with status <n>[: <diagnostic>]`, `<option> was ended before it finished[: <diagnostic>]` where a signal ended it, or `<option> printed nothing` |
| no proof system | the folder `--where` names is no folder | `SPEX_TLAPM (<value>) names <folder> as its standard modules, which is no folder — set SPEX_TLAPM to a tlapm executable` |
| the proof system | otherwise | — |

- for `--version` and `--where`, trim leading and trailing whitespace from each line of standard error and discard empty lines:
  - with none left, omit `: <diagnostic>`;
  - with the first and last equal, give that line once;
  - otherwise give the first, ` … ` and the last, shortening a first line over 240 Unicode code points to its first 239 followed by `…`;
- its version is the first line that is not empty of what `--version` prints, and the folder of its standard modules, `TLAPS.tla` among them, the first such line of what `--where` prints, each without the spaces at its two ends;
- the file is used as it is, and the result names its version, `SPEX_TLAPM` and its solvers [[guards-26](#guards-26)];
- its solvers are read once, from what the file prints on standard output run with `--config` and stopped after 60 seconds, as `<name> (<version>)` for each line `<name> version == "<version>"`, in the order printed, leaving out the line whose `<name>` is `SMT` and a solver already read, and none where that run cannot start, ends otherwise than with status 0 or prints no such line, which is no cause;
- the proof system, and those three runs of it, are given Spex's own environment without any variable whose name starts with `TLAPM` in any letter case, through which `tlapm` takes options, and each run on a proof file also `TMPDIR`, `TMP` and `TEMP` naming its run's `tmp` folder [[guards-40](#guards-40)], where its solvers write.

#### guards-106

When `spex guard tools` runs, the CLI shall print on standard output how `spex verify` would find Java, TLC and the proof system now, one line for each in that order and a line of its solvers under a proof system that is found, finding each as a run does [[guards-9](#guards-9)] [[guards-47](#guards-47)] but downloading nothing, checking no guard and writing no file, and exit `0` whatever it finds ([DR-270](../decisions/270-spex-gives-the-agents-what-it-derives.md)):

| Line | Where |
| --- | --- |
| `Java: <version>, on the path` | Java is found as the `java` on `PATH` |
| `Java: <version>, from JAVA_HOME` | Java is found as `$JAVA_HOME/bin/java` |
| `Java: none — <cause>` | a run would give `<cause>` for Java [[guards-9](#guards-9)] |
| `TLC: 2.19, the pinned copy, from SPEX_TLC_JAR` | `SPEX_TLC_JAR` names a file whose SHA-256 is the pinned one |
| `TLC: not the pinned copy, from SPEX_TLC_JAR` | `SPEX_TLC_JAR` names a file with another SHA-256 |
| `TLC: none — <cause>` | `SPEX_TLC_JAR` names no file, `<cause>` being a run's [[guards-9](#guards-9)] |
| `TLC: none — <what the system said>` | the file `SPEX_TLC_JAR` names, or with it not set the jar under the Spex home, cannot be read |
| `TLC: 2.19, the pinned copy, in the Spex home` | `SPEX_TLC_JAR` is not set and the jar under the Spex home [[guards-9](#guards-9)] holds the pinned SHA-256 |
| `TLC: 2.19, not downloaded yet — spex verify downloads it where it first needs TLC` | `SPEX_TLC_JAR` is not set and the Spex home holds no jar with the pinned SHA-256 |
| `Proof system: <version>, from SPEX_TLAPM`, and under it `its solvers: <solver>, <solver> …`, or `its solvers: it names none`, indented by two spaces | the proof system is found, its solvers as a result names them [[guards-47](#guards-47)] |
| `Proof system: none — <cause>` | no proof system is found, `<cause>` being a run's [[guards-47](#guards-47)] |

- an option or another word after the command is refused with status `1` and nothing on standard output: `spex guard tools: unknown option <option>` or `unexpected argument <word>`, and the usage line `Usage: spex guard tools`, on standard error;
- the command runs Java with `-XX:-UsePerfData -version` and the proof system with `--version`, `--where` and `--config`, as a run does, and no other program;
- it reads no guard and needs no project, giving the same lines in any folder for the same environment, but for a path in it that is not absolute, which is taken from the current folder;
- no line changes the status: which tool is needed is not the command's to say, `spex approve` needing none, a run needing Java and TLC, and only a fresh proof check needing the proof system [[guards-46](#guards-46)].

#### guards-40

When `spex verify` runs TLC, TLC's parser or the proof system, it shall make each run of TLC and of the proof system in a folder of its own, and the two runs of TLC's parser on one proof file in one folder they share, under a fresh folder `spex-verify-…` in the OS temp folder, a run of TLC holding the declaration in TLA+ [[guards-8](#guards-8)], the translations the run uses, the TLA+ file Spex generates for it and its `.cfg`, and a run on a proof file what its table below says, with these command lines and the run's folder as working folder, and count a run of TLC complete only by TLC's exit status and messages, with no state left ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

```text
<java> -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -cp <jar> tlc2.TLC -tool -workers 1 -fp 0 -metadir states -userFile <Name>.user [-dump <Name>.dump] -config <Name>.cfg <Name>
<java> -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -DTLA-Library=<stdlib> -cp <jar> tla2sany.SANY <n>_proofs.tla
<java> -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -cp <jar> tla2sany.xml.XMLExporter -o -I <stdlib> <n>_proofs.tla
<tlapm> --strict --cache-dir cache <n>_proofs.tla SpexProved_<n>.tla
```

- the first line runs TLC, the second TLC's parser alone, the third the parser's writer of the XML of what a module holds, and the fourth the proof system;
- `<stdlib>` is the folder of the proof system's standard modules and `<tlapm>` its program [[guards-47](#guards-47)], and `<n>` the translation whose proof file the run reads [[guards-45](#guards-45)].

| Run | Folder | `<Name>`, the generated TLA+ file's | Its `.cfg` holds |
| --- | --- | --- | --- |
| a translation's form [[guards-42](#guards-42)] | `form-<translation>` | `SpexForm` | the values lines |
| the cases [[guards-20](#guards-20)] | `cases` | `SpexCases` | the values lines |
| the translations against each other [[guards-39](#guards-39)] | `compare` | `SpexCompare` | the values lines, `INIT Init`, `NEXT Next`, `INVARIANT Agree`, `CHECK_DEADLOCK FALSE` |
| the model [[guards-38](#guards-38)], with `-dump` | `model` | `SpexModel` | the values lines, `INIT Init`, `NEXT Next`, `INVARIANT Declared`, `INVARIANT Kept`, `CHECK_DEADLOCK FALSE` |
| the model's steps alone, where steps 4, 5 and 9 are not run [[guards-63](#guards-63)] or, in a second run, where the rule is broken on the model [[guards-38](#guards-38)], with `-dump` | `model`, or `steps` for the second run | `SpexModel` | the values lines, `INIT Init`, `NEXT Next`, `INVARIANT Declared`, `CHECK_DEADLOCK FALSE` |
| the records of a copy [[guards-54](#guards-54)], one run after another | `records`, then `records~2`, `records~3` and on, and `records-<fault>`, `records-<fault>~2` and on for a kept fault's copy, and, for the runs of another translation [[guards-61](#guards-61)], the same names with `@<translation>` after `records` or `records-<fault>`, as `records@b`, `records@b~2` and `records-<fault>@b` | `SpexRecords` | `CONSTANT Missing = Missing` alone |

| The values lines of a `.cfg`, in order | Written |
| --- | --- |
| `Missing` | `CONSTANT Missing = Missing` |
| each `values` set `xyz`, in the order of `values`, none of whose declared values holds `"` or `\` | `CONSTANT Xyz = {<its declared values>}`, as `CONSTANT User = {"ann", "bob", "cy"}` |
| each other `values` set | `CONSTANT Xyz <- SpexXyzValues` |
| after its set's line, each set with an order | `CONSTANT XyzBefore <- SpexXyzBefore` |

| Defined in each generated TLA+ file but `SpexRecords.tla` [[guards-54](#guards-54)], after its `EXTENDS` line, for each `values` set in the order of `values` | Written, after an empty line |
| --- | --- |
| a set the values lines bind to `SpexXyzValues` | the first block below |
| then, a set with an order | the second block below, as `user` of [[guards-8](#guards-8)] gives it, with `xyz`, `Xyz` and its declared values for `user`, `User` and `"ann", "bob", "cy"` |

```tla
\* values.xyz as the binding declares them, which a configuration file cannot write.
SpexXyzValues == {<its declared values>}
```

```tla
\* values.user in the order the binding declares.
SpexUserOrder == <<"ann", "bob", "cy">>
SpexUserBefore(x, y) ==
  \E i, j \in 1..Len(SpexUserOrder) :
    i < j /\ SpexUserOrder[i] = x /\ SpexUserOrder[j] = y
```

| Read | From, on standard output unless said |
| --- | --- |
| complete | exit status 0, TLC's message 2193, and `0 states left on queue` in message 2199 |
| TLC's version | message 2262, the word after `Version` |
| TLC's estimate of the chance it missed a state | message 2193, after `calculated (optimistic):  val = ` |
| the files loaded | the lines `Parsing file <path>` |
| a file that does not parse | exit status 150, and the parser's words after message 2220 with the place they name, a message of several lines read whole |
| a violated invariant | exit status 12, and message 2110, `Invariant <Name> is violated.` |
| a sequence | the messages 2217, one state each |
| an expression TLC cannot evaluate | the first message of severity 1 other than 2110, 2121, 2103 and 3002, with the places it and message 2103 name, read without the opening and closing marks of a message it holds within it |
| a Java exception TLC gives no message of its own for | message 1000, the exception's class and message |
| that TLC ran out of memory | `java.lang.OutOfMemoryError` in a message, or message 1001 |
| that TLC computed the model's start | message 2190 |
| Java ending before TLC started | no message 2262 in a run that was not stopped at the time limit |
| printed values | the file of `-userFile` |
| the table of the model's steps | the file of `-dump`, read only where the run was not stopped at the time limit |

| Run on the proof file of translation `<n>` [[guards-46](#guards-46)] | Folder | It holds before the run | Its outputs go to |
| --- | --- | --- | --- |
| TLC's parser, by the second line, then its writer of the XML, by the third | `proofs-<n>/parse` | `Declaration.tla`, every translation, `SpexStatements_<n>.tla` [[guards-44](#guards-44)], the proof file as `<n>_proofs.tla` and an empty `java-tmp` | standard output to `<n>_proofs.sany` and `<n>_proofs.xml`, standard error to `<n>_proofs.sany.err` and `<n>_proofs.xml.err` |
| the proof system, by the fourth line | `proofs-<n>/prove` | the same files, `SpexProved_<n>.tla` [[guards-44](#guards-44)], and an empty `cache` and `tmp` | both outputs, in the order written, to `<n>_proofs.tlapm` |

| Read of a run on a proof file | From |
| --- | --- |
| that TLC's parser started | a line starting `****** SANY2 Version ` in `<n>_proofs.sany`, in a run not stopped at the time limit |
| the files the parser loaded | its lines `Parsing file <path>` |
| the parser's message of a fault | the first of a lexical error, a parse error, each semantic error with the module, line and column it names, and an abort message, else all it printed but its lines starting `****** SANY2 Version `, `Parsing file ` and `Semantic processing of module `, a message of several lines read whole, on one line |
| what the proof file holds | `<n>_proofs.xml`, the XML of the module |
| what the proof system proved | `<n>_proofs.tlapm` and its exit status [[guards-46](#guards-46)] |

- `<jar>`, `<stdlib>` and `<tlapm>` are absolute paths and every other path is inside the run's folder, so each line runs again anywhere;
- `java-tmp`, `cache` and `tmp` are made empty before the first run in their folder, so the parser's writer of the XML starts with the `java-tmp` the parser left, and `states` does not exist;
- a run of Java is given Spex's own environment without `JAVA_TOOL_OPTIONS`, `_JAVA_OPTIONS` and `JDK_JAVA_OPTIONS`, and the proof system the environment [[guards-47](#guards-47)] gives it;
- there is no `VIEW` and no `-continue`;
- `CONSTANT Missing = Missing` makes `Missing` a TLC model value [[guards-8](#guards-8)], and the other values lines give each set of the declaration in TLA+ its declared values and each order the one they are listed in, so TLC searches at the declared values alone;
- a `.cfg` file cannot hold a value with `"` or `\`, since TLC reads its backslashes there as written, so such a set's values stand in each generated TLA+ file instead;
- `<its declared values>` is a set's declared values as TLA+ strings [[guards-8](#guards-8)], joined by `, ` in the order the declaration lists them;
- a run of TLC writes its standard output to `<Name>.out` and its standard error to `<Name>.err`;
- the run is stopped at the time limit [[guards-10](#guards-10)], the process and all it started;
- runs started together are each waited for to their end, so no run of TLC outlives the report of its guard;
- the folder is never under the project and is removed after the run;
- a copy with no sequence of records has no run of records, and no comparison is made for a guard with one translation, nor a run on a proof file that [[guards-46](#guards-46)] does not reach;
- two values TLC prints are equal where they are the same after their fields and members are sorted;
- a record TLC prints may name a field with letters, digits and `_`, a digit first included;
- any other ending of a run of TLC, and output of TLC that cannot be read, leaves the guard one that cannot be checked [[guards-18](#guards-18)].

#### guards-41

When `spex verify --output <folder>` or `--output=<folder>` runs, the CLI shall make `<folder>/<guard>/` anew for each guard it is to check, before it checks the first, and leave there the guard's report file [[guards-97](#guards-97)] and, for each guard that reaches TLC, every file of each run of TLC, TLC's parser and the proof system [[guards-40](#guards-40)] with the exact command lines to repeat those runs without Spex, plus the statements to prove [[guards-44](#guards-44)] if the proof check runs ([DR-244](../decisions/244-a-guard-is-checked-on-the-implementation.md)):

| Left | Holds |
| --- | --- |
| `<folder>/<guard>/spex-verify.txt` | first the line `Kept by spex verify.` |
| `<folder>/<guard>/report.json` | the guard's report file [[guards-97](#guards-97)], written once the guard's block is printed, or with `--revise` the last block, whose reasons are complete only then [[guards-65](#guards-65)] |
| one folder for each run of TLC, named as [[guards-40](#guards-40)] names it, each run of records among them | `Declaration.tla`, the translations used, the generated `.tla` and `.cfg`, `<Name>.out`, `<Name>.err`, `<Name>.user`, for the model `SpexModel.dump`, an empty `java-tmp/` and `command.txt` |
| `lines/`, and `lines-<fault>/` for a kept fault's copy, where the binding has `tests` | each `<name>.jsonl` file of the folder of records as the tests wrote it, byte for byte [[guards-50](#guards-50)] |
| `sequences.txt`, and `sequences-<fault>.txt` for a kept fault's copy, where the copy has a sequence of records | one line for each sequence, `<run> <number there>: <name>: whole` or `not whole: <why>`, then `; <r> record[s], <h> handed to TLC` [[guards-52](#guards-52)]; then one line `refused: <file>:<line>: <cause>` for each line read into no sequence or refused [[guards-51](#guards-51)]; then, where the tests ran, the test command as run, each word quoted, with its status and its seconds |
| `statements/`, when step 9 runs [[guards-17](#guards-17)], whatever the proof check finds [[guards-46](#guards-46)] | `Declaration.tla` [[guards-8](#guards-8)], every translation and each translation's `SpexStatements_<n>.tla` [[guards-44](#guards-44)] alone |
| `proofs-<n>/parse`, for each proof file TLC's parser ran on, and `proofs-<n>/prove`, for each the proof system ran on | the files the folder held before its runs, the outputs of its runs, `java-tmp/`, or `cache/` and `tmp/`, left empty, and `command.txt` |
| `command.txt` | two comment lines, then each command line as run, each word quoted as a shell takes it, the XML line ending ` > <n>_proofs.xml` |

```text
# Run in this folder, with java-tmp empty and no states folder,
# and without JAVA_TOOL_OPTIONS, _JAVA_OPTIONS and JDK_JAVA_OPTIONS.
/usr/bin/java -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -cp /home/ann/.spex/tools/tla2tools-1.7.4.jar tlc2.TLC -tool -workers 1 -fp 0 -metadir states -userFile SpexModel.user -dump SpexModel.dump -config SpexModel.cfg SpexModel
```

```text
# Run in this folder, with java-tmp empty,
# and without JAVA_TOOL_OPTIONS, _JAVA_OPTIONS and JDK_JAVA_OPTIONS.
/usr/bin/java -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -DTLA-Library=/opt/tlapm/lib/tlapm/stdlib -cp /home/ann/.spex/tools/tla2tools-1.7.4.jar tla2sany.SANY b_proofs.tla
/usr/bin/java -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -cp /home/ann/.spex/tools/tla2tools-1.7.4.jar tla2sany.xml.XMLExporter -o -I /opt/tlapm/lib/tlapm/stdlib b_proofs.tla > b_proofs.xml
```

```text
# Run in this folder, with cache and tmp empty, TMPDIR set to tmp,
# and no variable whose name starts with TLAPM.
/opt/tlapm/bin/tlapm --strict --cache-dir cache b_proofs.tla SpexProved_b.tla
```

- these are the `command.txt` of a run of TLC on the model and of the runs on a proof file `b_proofs.tla`, in `proofs-b/parse` and `proofs-b/prove`;
- a `<folder>/<guard>` an earlier run left is replaced where it bears that mark [[guards-88](#guards-88)], which decides this alone: no copy and no list of a guard's files looks for it [[guards-12](#guards-12)];
- so what a guard's folder holds is of the last run that was to check the guard and was not refused before any guard was checked [[guards-27](#guards-27)], however that run ended, a report file standing there only where the guard's check ended;
- a guard a run is not to check keeps its folder, and a run refused before any guard is checked leaves every folder as it was, but where one cannot be made anew;
- one run at a time uses a folder: two at once each replace what the other leaves;
- the report file is written whole under a name of the run's own in that folder, one where nothing stands, and then renamed, and only where the folder still bears the mark, the cause being otherwise `<path>/<guard> was not kept by spex verify`, `<path>` being `<folder>` with links followed, or what the system said where it cannot be written;
- for a guard that loads but for having no translation yet, `<folder>/<guard>/` holds `spex-verify.txt`, the report file and `Declaration.tla`, the declaration in TLA+ [[guards-8](#guards-8)], alone, so that it can be handed to drafters, no Java being needed, and the guard still cannot be checked [[guards-18](#guards-18)];
- these are refused before any guard is checked [[guards-27](#guards-27)]: no folder after `--output`, a folder that, links followed, lies in the project, a link to a place there that does not yet exist among them, a `<folder>/<guard>` that, links followed, is the project or holds it, a folder that is a file or lies below one, a folder whose path cannot be looked up, a `<folder>/<guard>` that stands without that mark [[guards-88](#guards-88)], and one that cannot be made anew, which may leave those before it empty but for the mark;
- a folder in the project is never taken, whether or not Git ignores it, so that no guard, of this run or of a later one, meets what a run kept among the files it copies [[guards-12](#guards-12)] or loads [[guards-1](#guards-1)], and what the project itself holds in such a folder stays in every copy [[guards-28](#guards-28)].

#### guards-88

When `spex verify --output <folder>` runs for a guard while something stands at `<folder>/<guard>`, the CLI shall remove or replace what stands there only where it is a folder and no link that holds `spex-verify.txt`, a file and no link whose first line is the line `Kept by spex verify.` and nothing more, leaving anything else that stands there, and whatever a link there leads to, as it was ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)):

- that mark decides this alone, whoever wrote it, whatever else the folder holds;
- a folder without `spex-verify.txt`, a `spex-verify.txt` whose first line is other text or the mark followed by more, a `spex-verify.txt` that is a link, and a link in the place of the folder are each left as they were.

### What `spex verify` reports

#### guards-26

When `spex verify` has checked its guards, it shall print on standard output the heading `Protect critical behavior on every change`, a block for each guard with a blank line before it, and the count of guards that pass, printing each value of a step, an effect or an answer its own way, leaving TLC's own words to the message of a `Cannot be checked` cause [[guards-18](#guards-18)] and the words of TLC's parser and the proof system to a reason the proofs are not accepted [[guards-46](#guards-46)], and using in its own words neither "verified" nor "valid", as in this run of the guard `lock-9` of [[guards-15](#guards-15)] in a project kept outside Git ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md)):

```text
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Check record: written, commit guards/lock-9/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system e4d66f4 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system e4d66f4 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 4.8.9 - 64 bit), LS4 (unknown)
    no Git revision, copied files sha256 10a99333b2f6
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Passes

1 of 1 guards pass.
```

The block of `lock-9` in the next run, with nothing changed since the check record the first wrote [[guards-63](#guards-63)]:

```text
lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Not run again: the model check and the proofs, as the check record holds them.
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             …
             the check record is true of this model: not checked
             the check record is true of these kept faults: not checked
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system e4d66f4 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 4.8.9 - 64 bit), LS4 (unknown)
    no Git revision, copied files sha256 10a99333b2f6
    limits: 60 seconds for each run of a tool and each command
  Not run again: the kept faults, as the check record holds them.
  Passes
```

| Line | Rule |
| --- | --- |
| the block's first | `<guard> — checks the rule <behavior item>:` [[guards-2](#guards-2)] |
| the sentence | the behavior item's sentence [[guards-2](#guards-2)], wrapped at 100 columns and indented two spaces |
| `Revised by the agent:`, `Brought in step:`, `Not brought in step:` or `Not brought in step again:` | for a guard whose code the change since its check record touches [[guards-62](#guards-62)], what the agent's command revised [[guards-65](#guards-65)], that `--revise` is not given [[guards-70](#guards-70)], or that the change already revises the guard [[guards-63](#guards-63)] |
| `Approval:` | how the inputs stand [[guards-19](#guards-19)] |
| `Check record:` | that the check record cannot be read [[guards-62](#guards-62)], and that it was written, removed or not written [[guards-76](#guards-76)] |
| `Cases, without the code:` | the check of cases [[guards-20](#guards-20)] |
| `Translations against each other:` | how the translations compare [[guards-39](#guards-39)], or that a guard with one translation has nothing to compare it with |
| `On the model:` | what TLC found on the model [[guards-38](#guards-38)] |
| `Proofs:` | how the proofs stand [[guards-46](#guards-46)] |
| `Not run again:`, on the model check and the proofs | where steps 4, 5 and 9 were not run, in place of the four lines from `Cases, without the code:` to `Proofs:` [[guards-63](#guards-63)] |
| `On the code:` | what the tests on the project's code found [[guards-21](#guards-21)] [[guards-22](#guards-22)] [[guards-53](#guards-53)], the counts of its records [[guards-57](#guards-57)], or why there were none |
| `Result:` | the result [[guards-23](#guards-23)], and under it one line or block for each thing that left the checks short, then `assumes:` and the assumptions of every result [[guards-23](#guards-23)], one to a line |
| the versions | `Spex <v>, Node <v>, TLC <v> (the pinned copy)` or `(not the pinned copy)` [[guards-9](#guards-9)], then `, the proof system <v> (SPEX_TLAPM)`, naming the variable it was found by [[guards-47](#guards-47)], or `, no proof system`, then `, Java <v>` |
| `its solvers:` | where a proof system was found, its solvers [[guards-47](#guards-47)] joined by `, `, or `it names none` |
| the revision | `revision <commit>`, the short Git commit of the root, with ` with changes` where Git reports a change in the copied files, in what a link led to elsewhere in the project or in a link met on the way to a copied entry, one above a declared path and one that a link's own target passes through among them, each path given to Git as the name of a file and never as a pattern, both read as the copy of the project's code is made or, where no copy was made, when the guard's checks end, over the declared files and folder alone, or `no Git revision`, then `, copied files sha256 <12 hex>`, the first 12 hex digits of the copied files' digest [[guards-12](#guards-12)], or `, no files copied` where no copy was made |
| `limits:` | `<n> second[s] for each run of a tool and each command` [[guards-10](#guards-10)] |
| `Not run again:`, on the kept faults | where the kept faults were taken from the check record, in place of the `Kept fault` lines, where they would stand, and of the `Forbidden case` line of each case the code as it stands does not do [[guards-63](#guards-63)] |
| `Kept fault <name>:` | one for each kept fault, in name order [[guards-24](#guards-24)], and none where the kept faults were taken from the check record [[guards-63](#guards-63)] |
| `Forbidden case "<label>":` | one for each forbidden case, in the item's order, after the kept faults, with the finding of [[guards-71](#guards-71)], and where the kept faults were taken from the check record, one for each case the code as it stands does alone [[guards-63](#guards-63)] |
| the last of a block | `Passes`, or `Does not pass — ` and every reason that holds [[guards-25](#guards-25)], joined by `; ` |
| the guards that do not pass | where the run checks two guards or more and one or more do not pass, `Do not pass: ` and their names in the order checked, joined by `, ` |
| the count | `<p> of <n> guards pass.` |
| the last of the run | where an agent's command changed, added or removed one of the project's files in the run [[guards-65](#guards-65)], after the count, `Guards were brought in step: run again on the committed revision.` where the run is fit to publish, since a guard checked earlier in the run may have loaded a file, a shared binding's, a probe or a test, that a later command revised, and otherwise, after a `Not fit to publish:` line for each cause that holds, `Guards were brought in step, not fit to publish: do not publish the agent's commits.` |

- this is the whole report: a line or a finding that another item has the report or a block print, say, show or name is in it, while the short report prints a selection of its lines [[guards-95](#guards-95)];
- a step line is `<n>. <event> <param>=<value> … -> <field>=<value> …`, the ` -> …` part left out where no effect is shown or the effect has no field;
- a value prints as `true`, `false`, a number, `none` for the missing value, and `{a, b}` for a set in declared order, and an effect with no field prints `{}` where it stands alone;
- a string prints as itself where it can be read as nothing else, and as JSON writes it where it is empty, holds white space or one of `,` `{` `}` `<` `>` `=` `:` `"`, or reads as `true`, `false`, `none` or a number, so that a string never prints as another value does;
- a value that is no declared one, as in an effect the declaration does not hold, prints as `{k: v, …}` for a record, `{a, b}` for a set and `<a, b>` for a tuple;
- a line stands two spaces deeper than the line it is under, and a line under a step three deeper than the step;
- `[s]` marks a word written in the singular after a count of one, `their` is then `its`, and `guards` in the last line stays;
- translations and kept faults are listed in name order, and cases in the item's order [[guards-37](#guards-37)];
- a sequence found on the code is printed with the observed effects of the run that found it;
- a guard that cannot be checked has its name, the agent's line or lines where an agent's command ran for it in this run [[guards-65](#guards-65)], and its `Cannot be checked` lines alone [[guards-18](#guards-18)];
- the lines take these forms, an answer of a translation standing after its name and every translation named in name order.

On a change since the check record, the agent's line or lines after the sentence [[guards-63](#guards-63)] [[guards-64](#guards-64)] [[guards-65](#guards-65)] [[guards-70](#guards-70)], the line in place of the four lines on the cases, the translations, the model and the proofs, and the line in place of the lines on the kept faults [[guards-63](#guards-63)]:

```text
  Revised by the agent:
    <path>
    …
  Brought in step: nothing revised.
  Not brought in step: --revise is not given.
  Not brought in step again: the change already revises the guard.
  Not run again: the model check and the proofs, as the check record holds them.
  Not run again: the kept faults, as the check record holds them.
```

`Approval:`, the second line under each `not approved`:

```text
  Approval: approved
  Approval: not approved — no approval record
  Approval: not approved — the agent wrote the approval record
  Approval: not approved — changed: <label>, …; added: <label>, …; gone: <label>, …
  Approval: not approved — guards/<guard>/approval.json: <why it cannot be read>
    The person reviewing the rule and cases can run spex approve <guard> if they agree.
```

`Check record:`, directly after the `Approval:` line and any line under it, each that holds, in this order [[guards-62](#guards-62)] [[guards-76](#guards-76)]:

```text
  Check record: cannot be read — guards/<guard>/checked.json: <why>
  Check record: written, commit guards/<guard>/checked.json
  Check record: removed, commit the removal of guards/<guard>/checked.json
  Check record: <action> — guards/<guard>/checked.json. The previous record covered this model. Review why the proofs were not accepted and rerun spex verify --full <guard> before committing.
  Check record: not written — guards/<guard>/checked.json: <what the system said>
```

`Cases, without the code:`, a failure as [[guards-20](#guards-20)] says it:

```text
  Cases, without the code: the translation allows the <n> permitted case[s] and forbids the <n> forbidden case[s]
  Cases, without the code: each of <n> translations allows the <n> permitted case[s] and forbids the <n> forbidden case[s]
  Cases, without the code: <n> case[s], <n> translation[s], <n> failure[s]
    <permitted|forbidden> case "<label>", translation <name>: <failure>
    translation <name>: the rule applies at no step of a permitted case
  Cases, without the code: not checked — TLC was stopped after <n> second[s] while it evaluated the cases
```

`Translations against each other:`, with one of the four questions of [[guards-39](#guards-39)] under the last step, under a question on a forbidden effect one of the two `the model gives` lines, and last one of the two `not run on the code` lines, the shorter where the sequence has one step:

```text
  Translations against each other: 1 translation, nothing to compare it with
  Translations against each other: <n> translations, in agreement at every step TLC reached
  Translations against each other: <n> translations, not compared — TLC was stopped after <n> second[s]
  Translations against each other: <n> translations, they differ at step <k> of this sequence
    <step line, with the model's effect>
    <k>. <event> <params>
       is step <k> legal? <a>: yes, <b>: no
       does the rule apply at step <k>? <a>: no, <b>: yes
       what does step <k> give?
         <a>: <effect>
         <b>: <effect>
       is this effect forbidden at step <k>? <effect>
         <a>: yes, <b>: no
       the model gives <effect>
       the model gives this effect
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
       not run on the code
```

`On the model:`:

```text
  On the model: TLC <v> checked every state the model of translation <name> reaches: <n> state[s], <n> step[s]; the rule applied at <n> step[s]
    TLC's own estimate of the chance it missed a state: <x>
  On the model: Rule broken on the model — TLC <v> found it at step <k> of this sequence, in the model of translation <name>
    <step line, with the model's effect>
    <k>. <event> <params>
       the model gives <effect>
       forbidden by the rule
  On the model: not checked — TLC was stopped after <n> second[s]
```

`Proofs:`, the first line for one translation, `<a>` being the first translation in name order and `<b>` to `<d>` the others:

```text
  Proofs: accepted — the proof system <v> proved, for any values, that the model keeps the rule
  Proofs: accepted — the proof system <v> proved, for any values, that each model keeps the rule and <b> agrees with <a>
  Proofs: accepted — the proof system <v> proved, for any values, that each model keeps the rule and <b>, <c> and <d> agree with <a>
  Proofs: not accepted — <reason>
  Proofs: not checked — <why>
```

- `<v>` is the proof system's version [[guards-47](#guards-47)], and the translations after the first are joined by `, ` and, before the last of them, ` and `;
- `<reason>` is why the proofs are not accepted [[guards-46](#guards-46)], and no line stands under it;
- `<why>` is the first that holds of `the check of cases without the code failed`, `the translations differ`, `the translations were not compared`, `the rule is broken on the model`, `the model was not checked`, `the rule applies at no step of the model`, `the rule is violated on the code`, `the code differs from the model` and `a case failed on the code` [[guards-17](#guards-17)].

`On the code:`, where only the first violation and the first difference are printed, with all counts, and every failed case field:

```text
  On the code: <n> step[s] tested, each after a shortest sequence from a fresh start: each gave the model's effect
  On the code: 1 step tested, after a shortest sequence from a fresh start: it gave the model's effect
  On the code: <n> step[s] tested, each after a shortest sequence from a fresh start: <a> gave the model's effect, <b> an effect the rule forbids, <c> another effect, <d> not reached[, <e> not judged]
  On the code: <m> of <n> step[s] tested, each after a shortest sequence from a fresh start: …
  On the code: <n> step[s] tested, each after a shortest sequence from a fresh start, as translation <t> judges them: …
  On the code: 0 of <n> step[s] tested
  On the code: the project's tests ran with the probes on: <s> sequence[s] of records, each whole
  On the code: the project's tests ran with the probes on: 1 sequence of records, whole
  On the code: the project's tests ran with the probes on: <s> sequence[s] of records, <w> whole
  On the code: the project's tests ran with the probes on: no sequence of records
    the <n> permitted case[s] went as their steps state
    <m> of <n> permitted case[s] went as their steps state
    the <n> permitted case[s] each opened a sequence and went as their steps state
    <m> of <n> permitted case[s] opened a sequence and went as their steps state
    the project's tests ran with the probes on: …
    <r> record[s] in <q> sequence[s]: <a> matched, <b> not judged; the rule applied at <c>; they reached <d> of the model's <e> step[s]
    <r> record[s] in <q> sequence[s]: <a> matched, <f> gave an effect the rule forbids, <g> not the model's, <b> not judged; the rule applied at <c>; they reached <d> of the model's <e> step[s]
    …; <h> matched beyond the declared values
    <r> record[s] in <q> sequence[s], as translation <t> judges them: …
    Violated on the code — found at step <k> of this sequence
    Violated on the code — found at step <k> of the permitted case "<label>"
    Violated on the code — found at step <k> of the forbidden case "<label>"
    Violated on the code — found at record <k> of the sequence <name>
      (<n> earlier record[s], each matched)
      <step line, with the observed effect>
      <k>. <event> <params>
         the model gives <effect>
         the code gave   <effect>
         forbidden by the rule
    Code differs from the model — found at step <k> of this sequence
    Code differs from the model — found at step <k> of the permitted case "<label>"
    Code differs from the model — found at step <k> of the forbidden case "<label>"
    Code differs from the model — found at record <k> of the sequence <name>
      (<n> earlier record[s], each matched)
      <step line, with the observed effect>
      <k>. <event> <params>
         the model gives <effect>
         the model does not find the event legal here
         the code gave   <effect>
         not forbidden by the rule
    Case failed — case "<label>", step <n>, field <field>: stated <value>, observed <value>
    Case failed — case "<label>", step <n>, field <field>: stated <value>, observed <value>, in the sequence <name>
  On the code: not validated — <why>
  On the code: not validated
```

- `<why>` is the first that holds of the six reasons a kept fault is not tried for [[guards-24](#guards-24)];
- `not validated` stands alone where a failing binding or a timeout came before the copy's process or the test command started: a binding found failing before any copy, a copy that cannot be made, or a command that fails or is stopped at the time limit [[guards-36](#guards-36)] [[guards-12](#guards-12)];
- once the copy's process started, the line counts the steps tested, `0 of <n>` where none was;
- the four lines on the project's tests are the first line of a binding with probes alone, counting its sequences of records and those that are whole [[guards-52](#guards-52)]; with a module the first line counts the steps tested, and the same words stand as a line under the line on the permitted cases where the binding has probes too;
- the line on the permitted cases counts them alone, a forbidden case the code does having its own line [[guards-71](#guards-71)];
- the two lines on the permitted cases that say `opened a sequence` are for probes alone [[guards-56](#guards-56)], and with a module the line on the permitted cases is printed only where a permitted case was caused to its end, so not after a binding that failed before any event;
- the line of counts follows, its counts being those of [[guards-57](#guards-57)]: its second form is printed where `<f>` or `<g>` is not 0, `<g>` counting the records TLC said `"differs"` or `"not legal"` of, `; <h> matched beyond the declared values` ends either form where `<h>` is not 0, and `, as translation <t> judges them` stands before the colon of either form, and of the line on the steps tested, wherever another translation judged a sequence otherwise, applied the rule at another number of its records or did not judge one [[guards-61](#guards-61)];
- `, <e> not judged` is printed only where a run of records was stopped at the time limit or ran out of memory, `<e>` being the steps it left [[guards-22](#guards-22)], so that `<a>` to `<e>` of the first line add up to the steps tested;
- a finding prints the records before it with their observed effects, the 20 nearest under `(<n> earlier record[s], each matched)` where there are more;
- `the model does not find the event legal here` stands in place of `the model gives <effect>` where the event is not legal, and no line on the rule then follows `the code gave`;
- `the model gives` reads `the model of translation <t> gives` where another translation that judged the sequence gives another effect there [[guards-61](#guards-61)];
- a model's `<effect>` that is no record of exactly the declared effect fields, which TLC meets only beyond the declared values [[guards-7](#guards-7)], is printed whole, a record as `{<field>: <value>, …}` and a sequence as `<a, b>`, so that no field which parts it from the code's effect is left out;
- a finding in a sequence the module caused keeps the words `at step <k> of this sequence` or `of the <permitted or forbidden> case "<label>"`, and one in a sequence of the tests names it by `at record <k> of the sequence <name>` [[guards-52](#guards-52)];
- only the first violation and the first difference are printed, in the order of sequences, and every failed case;
- the line `Case failed` ends `, in the sequence <name>` for the tests alone.

Under `Result:`, each that holds, in this order, then the versions, the solvers, the revision and the limits:

```text
    the agent changed code the rule depends on: <path>
    the agent changed a kept fault that still applied: <path>
    the agent changed another guard's kept fault: <path>
    the agent changed another guard's check record: <path>
    the agent's command could not start: <cause>
    the agent's command was stopped after <n> second[s]
    the agent's command ended with status <n>
    the agent's command was ended before it finished
    the check of cases without the code failed
    a timeout: TLC was stopped after <n> second[s] while it evaluated the cases
    the translations differ
    the translations were not compared: TLC was stopped after <n> second[s]
    a timeout: TLC was stopped after <n> second[s] while it checked the model
    a timeout: TLC was stopped after <n> second[s] while it listed the model's steps
    the rule applied at no step of the model
    a sequence did not repeat: caused again, its last step gave another effect
      <step line>
      <k>. <event> <params>
         first  <effect>
         again  <effect>
    a failing binding: <cause>
    a timeout: not done after <n> second[s]
    a project file loaded from outside the copy: <path>
    the tests ended with status <n>[: <cause>]
    the tests were ended before they finished[: <cause>]
    a timeout: the tests were not done after <n> second[s]
    the tests left processes running when they ended
    a sequence of records is not whole: <name>: <why>[, and <n> more]
    a permitted case was not seen on the code: "<label>"
    a timeout: TLC was stopped after <n> second[s] while it judged the records
    TLC ran out of memory while it judged the records
    the rule applied at no record
    a timeout: TLC was stopped after <n> second[s] while it judged the records under translation <name>
    TLC ran out of memory while it judged the records under translation <name>
    the translations judge a sequence of records differently: <name>: <a>: <answer>; <b>: <answer>[, and <n> more]
      (<n> earlier record[s], each matched)
      <step line, with the observed effect>
      <k>. <event> <params>
         the code gave   <effect>
         <a>: forbidden by the rule, its model giving <effect>
         <b>: not the model's, its model giving <effect>
         <c>: its model does not find the event legal here
         <d>: the model's effect
    the proofs were not accepted: <reason>
    assumes: <the first assumption>
             <each other assumption, one to a line>
```

- the eight lines on the agent are the causes of [[guards-65](#guards-65)], of which one stands, and no line on a check stands under it;
- the causes of `a failing binding:` are those of [[guards-36](#guards-36)], and of the lines a probe wrote and the sequences that are not whole the first is told, in the order of files and lines and in the order of sequences, with the count of the others [[guards-52](#guards-52)];
- the tests' endings are those of [[guards-53](#guards-53)], and `the rule applied at no record` counts the module's records and the tests' together [[guards-57](#guards-57)];
- the three lines on the records under another translation are those of [[guards-61](#guards-61)], `<answer>` being what a translation says of the sequence, and the lines under the third the sequence to the record at which they part, the records before it as a finding prints them, and one line for each translation that judged the sequence, in name order, in the one of the four forms above that says what it makes of that record;
- a `a failing binding:` line stands where its cause arose: one of the binding, the copy or the copy's process before the lines on the tests, and one of the test command or of what it left in the folder of records with them, after any line on how the tests ended;
- `<reason>` is the one `Proofs: not accepted` gives;
- `assumes:` stands under every result, with the assumptions of [[guards-23](#guards-23)] in their order, each after the first 13 spaces in.

`Kept fault`, with the reasons of [[guards-24](#guards-24)]:

```text
  Kept fault <name>: caught at step <k> of this sequence
  Kept fault <name>: caught at step <k> of the permitted case "<label>"
  Kept fault <name>: caught at step <k> of the forbidden case "<label>"
  Kept fault <name>: caught at record <k> of the sequence <name>
    <step line, with the observed effect>
    <k>. <event> <params>
       the model gives <effect>
       the code gave   <effect>
       forbidden by the rule
  Kept fault <name>: not caught — <reason>
    <the sequence the translations judge differently, as under `Result:`>
  Kept fault <name>: not tried — <reason>
```

- a fault not caught has a sequence under it only for a disagreement between translations [[guards-61](#guards-61)];
- a caught fault's sequence is printed as a violation's under `On the code:` is, `the model of translation <t> gives` standing for `the model gives` where another translation that judged the sequence gives another effect there [[guards-61](#guards-61)].

`Forbidden case`, with the first sequence that shows the case on the code as it stands, or the kept faults that reproduced it [[guards-71](#guards-71)] in name order and joined by `, `, each with its first such sequence, by name [[guards-52](#guards-52)]:

```text
  Forbidden case "<label>": the code as it stands does this
    <sequence>
  Forbidden case "<label>": reproduced by kept fault[s] <name>, …
    <name>: <sequence>
  Forbidden case "<label>": reproduced by no kept fault
```

The reasons after `Does not pass — `, in this order:

```text
not approved
the check of cases without the code failed
only one translation
the translations differ
the translations were not compared
the result is <result>
no kept fault
kept fault <name> not caught
kept fault <name> not tried
forbidden case "<label>" reproduced by no kept fault
the agent changed what a person approves: <path>
brought in step: run again on the committed revision
brought in step, not committed: <path>
```

- each reason that names a kept fault, a forbidden case or a path not committed stands once for each, kept faults in name order, forbidden cases in the item's order and paths in sorted order, the reason on what a person approves standing once with its one path [[guards-65](#guards-65)].

Before the last line of a run that is not fit to publish [[guards-65](#guards-65)], each that holds, in this order:

```text
Not fit to publish: an agent changed what it may not: <path>
Not fit to publish: an agent's command failed
Not fit to publish: not committed: <path>
Not fit to publish: changed outside the agent's revision, not committed: <path>
Not fit to publish: guard <guard> could not be read
```

- the first stands once for each guard block whose agent's command did what the first, second or fourth row of [[guards-65](#guards-65)] names, in the order of the blocks, `<path>` the first in sorted order of the paths of the first such row across all the command's changes, including those found later, an item's file or an approval record of the guard's own among them;
- the second stands once, where an agent's command did what the third row names, whichever row settled its guard;
- the third stands once for each path an agent's command changed, added or removed that is not committed, the fourth once for each path of another change that is not committed, and the last once for each guard of the project that Spex could not read, each in sorted order.

#### guards-95

Where standard output is a terminal, or the environment variable `SPEX_REPORT` is `short`, and `SPEX_REPORT` is not `all`, the CLI shall print the report of `spex verify` as the short report, a selection of the lines of the whole report [[guards-26](#guards-26)], each unchanged and in its order there, any other value of `SPEX_REPORT` counting as none ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md)):

| Lines of a block | In the short report |
| --- | --- |
| the first line, `Check record:`, each `Not run again:`, `Result:` with what left the checks short under it, and the last line | always |
| the rule's sentence, and the lines from `Cases, without the code:` to the last under `On the code:` | where the result is another than `Rule proved, code validated` |
| `Approval:` with the line under it | where the guard is not approved |
| `Revised by the agent:` and the paths under it, `Brought in step:` | where the guard does not pass |
| `Not brought in step:`, `Not brought in step again:` | where the result is another than `Rule proved, code validated`, or, with kept faults tried, one is not caught or a forbidden case is reproduced by none and not done by the code as it stands |
| the versions | where they hold `not the pinned copy` |
| `Kept fault <name>:` with the lines under it | where that fault is not caught, or not tried while another was; each of them where, with kept faults tried, a forbidden case is reproduced by none and not done by the code as it stands |
| `Forbidden case "<label>":` with the line under it | where the code as it stands does the case |
| the first line of each `Forbidden case "<label>":` | also where, with kept faults tried, a forbidden case is reproduced by none and not done by the code as it stands |
| `assumes:` with every assumption, `its solvers:`, the revision, `limits:` | never |

- the block of a guard that cannot be checked [[guards-18](#guards-18)], or that an agent's command left not checked further [[guards-65](#guards-65)], is whole;
- after the blank line under the last block stands `Short report: set SPEX_REPORT=all to print every line and what each result assumes.` where a block left a line out;
- then, where a guard does not pass, `What each result means: https://github.com/sublang-ai/spex/blob/main/docs/guards.md#results`;
- the heading and what follows are those of the whole report, and so is the exit status [[guards-27](#guards-27)].

#### guards-97

When `spex verify --output <folder>` has checked a guard, the CLI shall leave the guard's **report file**, `<folder>/<guard>/report.json` [[guards-41](#guards-41)], one JSON object in UTF-8 with an indent of two spaces and a newline at its end, holding these facts of the guard's block [[guards-26](#guards-26)] in this order, each under its key ([DR-268](../decisions/268-a-program-reads-a-guards-report-as-data.md)):

| Key | Holds |
| --- | --- |
| `format` | `1` |
| `spex` | the version of the CLI |
| `guard` | the guard's name |
| `passes` | `true` where the block ends `Passes` [[guards-25](#guards-25)], else `false` |
| `result` | the result as [[guards-23](#guards-23)] spells it, or `null` for a guard that cannot be checked [[guards-18](#guards-18)] |
| `cannot` | with `result` `null` alone: each cause, as `{ text, note, steps }`, `note` where TLC met it, or `null`, and `steps` the sequence under it [[guards-18](#guards-18)] |
| `reasons` | each reason of the block's last line, in its order, none where the guard passes [[guards-25](#guards-25)] |
| `causes` | each cause of what left the checks short, in the order of the block [[guards-23](#guards-23)] |
| `judging` | the translation whose model was checked and judges the code [[guards-17](#guards-17)] |
| `cases` | `{ kind, failures }`, `kind` being `checked`, `failed` or `not-checked`, each failure `{ case, kind, translation, text }`, `case` and its `kind` `null` where the rule applies at no step of any permitted case [[guards-20](#guards-20)] |
| `comparison` | `{ kind }`, being `agreement`, `one-translation`, `not-compared` or `differ`, the last with `about`, being `legal`, `effect`, `applies` or `forbidden`, `steps` and `last`, `effect` and `model`, both `null` but where `about` is `forbidden`, and `answers`, each `{ translation, answer }`, `answer` being `yes`, `no` or, where `about` is `effect`, an effect [[guards-39](#guards-39)] |
| `model` | `{ kind }`, being `checked`, `not-checked` or `broken`, the last with `steps`, `last` and `effect`, the effect the rule forbids [[guards-38](#guards-38)] |
| `proofs` | `{ kind }`, being `accepted`, `not-accepted` or `not-checked`, the last two with `text` [[guards-46](#guards-46)] |
| `code` | what the code's validation found, by the second table, or `null` where the code was not validated [[guards-21](#guards-21)] [[guards-22](#guards-22)] |
| `faults` | each kept fault in name order, as `{ name, outcome, caught, reason, judged }`, `outcome` being `caught`, `not-caught` or `not-tried`, with `caught` alone, the finding, where it is caught, and with `reason` alone, why, where it is not [[guards-24](#guards-24)] |
| `forbidden` | each forbidden case in the item's order, as `{ case, onCode, by }`, `onCode` the sequence that showed it on the code, or `null`, and `by` each `{ fault, sequence }` that reproduced it, or `null` with `faults` [[guards-71](#guards-71)] |

| Key of `code` | Holds |
| --- | --- |
| `module` | `{ steps, tested, same, forbidden, differs, notReached, notJudged }`, the last five adding up to `tested`, or `null` for a binding with no module [[guards-22](#guards-22)] |
| `cases` | `{ permitted, caused, asStated }` [[guards-21](#guards-21)] [[guards-56](#guards-56)] |
| `tests` | `{ sequences, whole }`, or `null` where no tests ran [[guards-52](#guards-52)] |
| `records` | `{ count, sequences, matched, forbidden, differs, notJudged, applied, reached, steps, beyond, disputed }`, `disputed` being `true` where another translation judged them otherwise and the counts are those of `judging` [[guards-57](#guards-57)] [[guards-61](#guards-61)] |
| `judged` | `{ runs, halted }`: how many of the run folders `sequences.txt` lists were made, in its order, under `judging`, and `null`, or `timeout` or `memory` where that ended the last of them, which then judged nothing [[guards-55](#guards-55)]; a kept fault has the same for its copy, or `null` where TLC was given none of its records |
| `violation`, `difference` | the finding of each, or `null` [[guards-55](#guards-55)] |
| `failed` | each stated field the code did not give, as `{ case, step, field, stated, observed, sequence }`, `stated` and `observed` as a guard file writes the field's value [[guards-4](#guards-4)] [[guards-21](#guards-21)] |

| Part | Is |
| --- | --- |
| a step | `{ event, params, effect }`, a param as a guard file writes a value of its type [[guards-4](#guards-4)], and `effect` `null` where the report prints none |
| `last` | a step's `{ event, params }` |
| an effect | a string as the report prints it [[guards-26](#guards-26)] |
| a sequence's name | as `sequences.txt` lists it [[guards-41](#guards-41)], naming it in that folder alone |
| a finding | `{ sequence, case, at, earlier, steps, last, model, gave, disputed }`: `case` the module's `{ kind, label }`, or `null`; `at` the record's place in its sequence; `earlier` how many records before `steps` are not given; `model` the model's effect, or `null` where the event is not legal; `gave` the code's; `disputed` `true` where another translation's model gives another effect |
| a cause, and a kept fault's reason | `{ kind, text }`, `text` being the words the whole report prints for it, with the keys of its kind in the next table |

| `kind` | More keys |
| --- | --- |
| `cases-failed`, `translations-differ`, `rule-applies-at-no-step`, `rule-applied-at-no-record`, `sequence-not-whole`, `case-not-seen`, `tests-left-processes`, `binding-failed`, `proofs-not-accepted`, `agent` | none |
| `tlc-halted` | `during`: `cases`, `comparison`, `model`, `steps` or `records` |
| `command-failed` | `command`, its number from 1; `ended`; `status` where `ended` is `status` |
| `module-failed`, `tests-failed` | `ended`; `status` where `ended` is `status` |
| `outside-file` | `file` |
| `not-repeated` | `steps`, `last`, `first`, `again`, the last two effects |
| `judged-differently` | `dispute`: `{ earlier, steps, last, gave, answers }`, each answer `{ translation, said, model }`, `said` being `matched`, `forbidden`, `differs` or `not legal` |
| of a reason alone: `not-validated`, `patch-does-not-apply`, `patch-changes-nothing`, `also-on-the-code` | none |
| of a reason alone: `nothing-forbidden` | `unit`, `steps` or `records`; `count`; `differing`, how many of them left the model's effect |

- `ended` is `not-started`, `status`, `signal`, `timeout` for the time limit, or for the module's process `error`, its own failure as it reported it;
- a guard that cannot be checked has the keys through `cannot` alone, and one an agent's command left not checked further [[guards-65](#guards-65)] those through `causes` without `cannot`;
- `cases`, `comparison`, `model` and `proofs` are each `null` where the check record holds them, and so is `faults` [[guards-63](#guards-63)];
- a `text` and a reason are for a person to read, and a fact a program is to act on has a key;
- no run of `spex verify` reads a report file [[guards-28](#guards-28)].

#### guards-99

When a release changes what a guard's report file [[guards-97](#guards-97)] holds, the CLI shall keep `format` as it is only where every reader of that format can go on, and raise it by one otherwise ([DR-268](../decisions/268-a-program-reads-a-guards-report-as-data.md)):

- kept: a key added, a word added to a list other than those of `result` and `outcome`, and the wording of a `text`, a `note` or a reason and the spelling of an effect changed, an effect being for showing and for comparing within one file;
- raised: a key removed, renamed or given another meaning or type, a word removed or spelled otherwise, and a word added to the lists of `result` and `outcome`;
- a reader therefore takes a key by its name, passes over a key it does not know, and takes a word it does not know as not known, showing the `text` beside it where there is one.

#### guards-93

While `spex verify` checks its guards [[guards-17](#guards-17)], the CLI shall say on standard error, as each step a person may wait for begins, which guard it is at and which step, as `<guard> (<i> of <n>): <step>`, `<i>` counting the `<n>` guards the run checks in the order it checks them ([DR-243](../decisions/243-guards-protect-critical-behavior-on-every-change.md)):

| `<step>` | Begins |
| --- | --- |
| `reading the guard` | first, and again after an agent's command |
| `the agent is bringing the guard in step` | with that command [[guards-64](#guards-64)] |
| `finding Java, TLC and the proof system` | with step 3, once in a run |
| `checking the model` | with step 4, covering step 5 |
| `testing the code` | with step 6, covering step 7, or, where the model is taken from the check record [[guards-63](#guards-63)], with the run of TLC that lists its steps |
| `trying kept fault <j> of <m>` | with each of the guard's `<m>` kept faults, tried in step 8 |
| `checking the proofs, <j> of <m>` | with each of its `<m>` translations whose proofs a tool checks in step 9 |

- each is one line with no time and no control character, except where standard output and standard error are both terminals and `TERM` is not `dumb`;
- there the CLI keeps one line, written as a step begins and rewritten in place each second while it waits for a tool or a command, with `, ` and the time since the step began, as `45s` or `1m 12s`, cut to fit the terminal's width, a width that is unknown or `0` counting as 80;
- that line is taken away before anything else is printed and when the run ends or is interrupted;
- a write to standard error that fails ends these lines alone, changing neither the report [[guards-26](#guards-26)] nor the exit status [[guards-27](#guards-27)].

#### guards-27

When `spex verify` or `spex approve` ends, the CLI shall exit with the status of its case, its reports on standard output and a refusal's cause on standard error:

| Case | Status | Printed |
| --- | --- | --- |
| `spex verify`: every guard it checked passes, or there is none [[guards-17](#guards-17)], and with `--output` every report file was written [[guards-41](#guards-41)] | `0` | the report [[guards-26](#guards-26)] |
| `spex verify`: an agent's command revised a file, the run is fit to publish [[guards-65](#guards-65)], and with `--output` every report file was written [[guards-41](#guards-41)] | `3` | the report |
| `spex verify`: otherwise, a guard does not pass [[guards-25](#guards-25)] or cannot be checked [[guards-18](#guards-18)], or an agent's command changed, added or removed a file [[guards-65](#guards-65)] | `1` | the report |
| `spex verify --output`: a guard's report file cannot be written [[guards-41](#guards-41)] | `1` | the report and then, on standard error, `spex verify: --output <folder>: <guard>/report.json: <cause>` for each such guard |
| `spex approve`: the review printed and the record either written or left as it was where its file held the same bytes already [[guards-16](#guards-16)] | `0` | what was approved, with no error reported if the final `Approved` line cannot be printed |
| `spex approve`: the review cannot be printed in full [[guards-16](#guards-16)] | `1` | as much of the review as was printed and, on standard error, `spex approve: <what the system said>` |
| `spex approve`: the record cannot be written [[guards-16](#guards-16)] | `1` | the review and, on standard error, `spex approve: <what the system said>` |
| `spex approve`: a guard that cannot be checked | `1` | `spex approve: <guard> cannot be checked — <cause>[; <cause>]`, nothing being written |
| a name that is no guard under `guards/` | `1` | `spex verify: <name> is no guard under guards/`, or the same after `spex approve:`, nothing being checked or written |
| an option the command does not take | `1` | `spex verify: unknown option <option>` or `spex approve: unknown option <option>`, and the command's usage line |
| `spex approve` with no guard, or with several | `1` | `spex approve: missing <guard>`, or `spex approve: unexpected argument <word>`, and the usage line |
| `spex verify --output` refused [[guards-41](#guards-41)] | `1` | `spex verify: --output needs a folder` and the usage line, `spex verify: --output <folder>: the folder lies in the project — name a folder outside it`, `spex verify: --output <folder>: <folder>/<guard> holds the project — name another folder`, `spex verify: --output <folder>: <path> is no folder`, `<path>` being the file with links followed, `spex verify: --output <folder>: <what the system said>` where its path cannot be looked up or a `<folder>/<guard>` cannot be made anew, or `spex verify: --output <folder>: <folder>/<guard> was not kept by spex verify — remove it, or name another folder` |
| `spex verify --revise` refused [[guards-64](#guards-64)] | `1` | `spex verify: --revise cannot be given with --full` where both are given, whatever `SPEX_AGENT` holds, or otherwise `spex verify: --revise needs an agent — name its command in SPEX_AGENT` where `SPEX_AGENT` is not set or holds no word, being empty or white space alone, each with the usage line |
| `spex verify` with a guard to check and the OS temp folder, links followed, in the project, where it writes nothing [[guards-28](#guards-28)] | `1` | `spex verify: the OS temp folder <path> lies in the project — point TMPDIR, or TEMP and TMP on Windows, at a folder outside it`, `<path>` with links followed |
| `spex verify` on a Node older than 22.15, which it needs to see what a copy's process loads [[guards-13](#guards-13)] | `1` | `spex verify: needs Node 22.15 or newer to see what a copy's process loads; this is Node <v>` |
| `spex verify` interrupted, by the signal SIGINT | `130` | nothing more |
| `spex verify` hung up, by SIGHUP, quit, by SIGQUIT, or asked to end, by SIGTERM | `129`, `131`, `143` | nothing more |

- the usage lines are `Usage: spex verify [--full | --revise] [--output <folder>] [<guard>…]` and `Usage: spex approve [--full] <guard>`;
- `spex approve` takes `--full` before or after the guard, and given several times as given once;
- except where printing the review, writing the approval or writing a report file fails, a refusal is found before any guard is checked and prints nothing on standard output;
- before it exits on any of the four signals, `spex verify` stops every process it started and removes every folder it made under the OS temp folder [[guards-12](#guards-12)] [[guards-40](#guards-40)].

#### guards-28

While `spex verify` runs, the CLI shall write nothing in the project itself but each guard's check record [[guards-76](#guards-76)] — no result, no copy, no generated file and nothing `--output` leaves, whose folder lies outside it [[guards-41](#guards-41)] — keeping each copy [[guards-12](#guards-12)] and each run of TLC, TLC's parser and the proof system [[guards-40](#guards-40)] under the OS temp folder, which lies outside the project [[guards-27](#guards-27)], until it ends and leaving nothing there, so that the approval record `spex approve` writes [[guards-16](#guards-16)] and the check records `spex verify` writes are the only files either command writes in the project itself, what the agent's command that brings a guard in step writes there being its own [[guards-64](#guards-64)], and an earlier run decides nothing in a later one but through a check record [[guards-62](#guards-62)], staging and committing nothing ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md)).

### What Spex reads for other tools

#### guards-73

When a consumer calls `readGuards(<root>)` of the published `@sublang/spex/guards` module, the library shall return one entry per guard under `<root>` [[guards-1](#guards-1)], in name order, read from the files there alone, starting no process, writing no file and keeping nothing between calls, each entry holding plain JSON values in these fields:

| Field | Holds |
| --- | --- |
| `name` | the guard's name |
| `item` | the guard item [[guards-2](#guards-2)] as `{ id, path, line }`, the line being that of its heading, or `null` where no one Verification item has that ID |
| `rule` | the behavior item the guard item cites [[guards-2](#guards-2)], in the same form, or `null` where the guard item is not read, cites none or several, or cites one that is not read |
| `cited` | the cited items [[guards-2](#guards-2)] that are read, in the same form and in ID order, none where `rule` is `null` |
| `cases` | the guard item's cases [[guards-37](#guards-37)] in the item's order, each as `{ kind, label, words, steps }`, `steps` being the case's steps from the guard file [[guards-10](#guards-10)] as `{ event, params, effect }`, or `null` where the guard's files are not loaded or the guard file holds no steps under that case's label; none where the cases cannot be read |
| `binding` | `{ name, path }` of the binding the guard file names [[guards-3](#guards-3)], the path being its folder's, or `null` where the guard's files are not loaded |
| `translations` | each translation [[guards-6](#guards-6)] in name order as `{ name, path, proof }`, `proof` being the path of its proof file [[guards-45](#guards-45)] or `null`; none where the guard's files are not loaded |
| `faults` | each kept fault [[guards-11](#guards-11)] in name order as `{ name, path }`; none where the guard's files are not loaded |
| `approval` | `{ state, changed, added, gone }`, the state being `approved`, `changed` or `none` as the inputs stand against the approval record [[guards-14](#guards-14)] [[guards-15](#guards-15)], with the labels of the inputs that changed, were added or are gone, or `unknown` with no label where the entry holds a problem |
| `checked` | `{ model, code, faults, versions, unreadable }`: `model`, `code` and `faults` each `same` where the check record's part [[guards-75](#guards-75)] holds the digest the guard has now, `changed` where it holds another, `none` where the record holds no such part, or `unknown` where the entry holds a problem; `versions` the `{ spex, tlc, proofs }` of its `model` part or `null`; `unreadable` why the record cannot be read, the record then counting as none, or `null` |
| `problems` | each error that kept a part from being read, in the words `spex verify` gives it as a cause [[guards-18](#guards-18)]; none for a guard read whole |

- every path is relative to `<root>`, with `/` between its parts;
- the items and the guard's files are read apart, so a guard whose files do not load still gives its `item`, `rule`, `cited` and the kinds, labels and plain words of its cases, and a guard whose items cannot be read gives its `name` and `problems`;
- a citation of an ID that no item or several items have is a problem and leaves the rule and every other cited item read, such an ID counting as a behavior item where any item of that ID is one of the guard item's file;
- a root with no `guards/` folder, or no guard in it, gives an empty list;
- an unexpected error taking a model digest is a problem on that guard alone, with the versions read from its check record still given;
- `checked` says what the committed check record holds of the guard as it stands, and nothing of what a run of `spex verify` would find.

#### guards-104

When `spex guard read` runs, the CLI shall print on standard output the entries `readGuards` returns for the project's root [[guards-1](#guards-1)] [[guards-73](#guards-73)] as one JSON array, with an indent of two spaces and a line feed at its end, starting no program but the Git that tells that root and writing no file, and exit with the status of its case ([DR-270](../decisions/270-spex-gives-the-agents-what-it-derives.md)):

| Case | Status | Printed |
| --- | --- | --- |
| the entries read, whatever problems they hold | `0` | the JSON, `[]` for a project with no guard |
| an option or another word after the command | `1` | `spex guard read: unknown option <option>` or `unexpected argument <word>`, and the usage line |
| an error that is no entry's problem, as of a `guards/` folder that cannot be listed | `1` | `spex guard read: <what the system said>` |

- the usage line is `Usage: spex guard read`;
- the root is the one `spex verify` reads the guards of, so the command prints the same entries from every folder of a Git repository, and outside one those of the current folder;
- the JSON goes to standard output and a refusal's cause to standard error, a refusal printing nothing on standard output;
- the same files give the same bytes, so two readings are compared as text;
- the command judges no guard: an entry with a problem, an approval that is not `approved` or a part of the check record that is not `same` changes neither the status nor what else is printed.

### What the drafting agents are given

#### guards-100

When `spex guard bundle <guard> <folder>` runs, the CLI shall write in `<folder>` the drafters' bundle of the guard, the files below and no other, from the guard's guard file, declaration and items as step 1 of `spex verify` loads them [[guards-18](#guards-18)], with or without a translation, and print the lines below, the last with the digest of the facts ([DR-270](../decisions/270-spex-gives-the-agents-what-it-derives.md)):

| File | Holds |
| --- | --- |
| `rule.md`, `guard-item.md` | the rule and the guard item [[guards-2](#guards-2)], each the text its digest is taken of [[guards-14](#guards-14)], with a line feed at its end |
| `cited/<id>.md` | each other input [[guards-14](#guards-14)] in the same form, and no such file where there is none |
| `declaration.yaml` | the `values` and `events` of the binding's declaration [[guards-3](#guards-3)] as its file writes them and in its order, each from the comment lines directly above its key to the line before those of the next top-level key or to the file's end, without the blank lines at its end |
| `Declaration.tla` | the declaration in TLA+ [[guards-8](#guards-8)] |
| `code/<path>` | each file of the code the rule depends on, by its path from the root, byte for byte: the files whose digests make up the code's digest [[guards-75](#guards-75)] |

```text
Drafters' bundle of <guard>: <folder>
Rule: <the rule's ID>
Guard item: <the guard item's ID>
Cited items: <ID>, <ID> …
Code: <n> files
Facts: <digest>
```

- `<folder>` is printed as an absolute path, the cited items in ID order or `none`, and one file as `1 file`;
- a comment line directly above a key opens with `#` at the start of its line, with no blank line between it and the key;
- a byte order mark at the start of the declaration's file is no part of its first line, and none of `declaration.yaml`;
- the files read as the code are held to the digest of the code the rule depends on [[guards-75](#guards-75)], so that the bundle holds no other files than that digest counts;
- `<digest>` is the digest of a map [[guards-75](#guards-75)] that holds `item <id>` for each input by its digest [[guards-14](#guards-14)], `Declaration.tla` by the SHA-256 of that file, `comments` by the SHA-256 of every comment of `declaration.yaml`, each from its `#` to the end of its line without the white space there and followed by a line feed, in the file's order, and `code` by the digest of the code the rule depends on;
- the guard file, a set's declared values, which of the orders an ordered set has, a translation, a proof file, a kept fault, a comment outside the two sections and a file that is no code the rule depends on are no part of the facts, and an input, a set, an event, a param, an effect field, a comment of the two sections and the code are;
- a declaration whose top-level keys are not each written unquoted at the start of a line of its own is an error, `<the declaration's path>: its top-level keys cannot be told apart as written — write each at the start of a line of its own`;
- a declaration whose `values` and `events`, read as `declaration.yaml` holds them, are not those the whole file gives, as where one holds an alias to an anchor under another key, is an error, `<the declaration's path>: its values and events do not read the same without its other keys — write no alias in them to an anchor under another key`.

#### guards-101

When `spex guard bundle --provers <guard> <folder>` runs, the CLI shall write in `<folder>` the provers' bundle of the guard, the files below and no other, from the guard as step 1 of `spex verify` loads it [[guards-18](#guards-18)], and print the lines below ([DR-270](../decisions/270-spex-gives-the-agents-what-it-derives.md)):

| File | Holds |
| --- | --- |
| `rule.md`, `guard-item.md`, `cited/<id>.md` | the inputs, as the drafters' bundle holds them [[guards-100](#guards-100)] |
| `statements/` | the files `spex verify --output` leaves in the `statements/` of a run that reaches the proof check [[guards-41](#guards-41)], byte for byte: `Declaration.tla` [[guards-8](#guards-8)], every translation and each translation's `SpexStatements_<n>.tla` [[guards-44](#guards-44)] |

```text
Provers' bundle of <guard>: <folder>
Translations: <n>, <n> …
First in name order: <n>
```

- `<folder>` is printed as an absolute path and the translations in name order;
- a guard with no translation is an error [[guards-18](#guards-18)], and no proof file is part of the bundle.

#### guards-102

When `spex guard bundle` runs, the CLI shall check no guard, run neither TLC, TLC's parser, the proof system, the code nor the project's tests, call no language model, write nothing in the project and nothing outside `<folder>`, and exit with the status of its case, the bundle's lines on standard output and a refusal's cause on standard error ([DR-270](../decisions/270-spex-gives-the-agents-what-it-derives.md)):

| Case | Status | Printed |
| --- | --- | --- |
| the bundle written [[guards-100](#guards-100)] [[guards-101](#guards-101)] | `0` | its lines |
| a guard with an error in what the bundle is written from | `1` | `spex guard bundle: <guard> cannot be read — <cause>`, the cause as `spex verify` gives it [[guards-18](#guards-18)] |
| a name that is no guard under `guards/` | `1` | `spex guard bundle: <name> is no guard under guards/` |
| a folder that, links followed, lies in the project | `1` | `spex guard bundle: <folder>: the folder lies in the project — name a folder outside it` |
| a folder that holds an entry | `1` | `spex guard bundle: <folder>: the folder is not empty — name a new or empty folder` |
| a folder that is a file or lies below one | `1` | `spex guard bundle: <folder>: the folder is a file or lies below one — name a new or empty folder` |
| a folder whose path cannot be looked up, or a file that cannot be written | `1` | `spex guard bundle: <folder>: <what the system said>` |
| an option the command does not take, a missing word or one too many | `1` | `spex guard bundle: unknown option <option>`, `missing <guard>`, `missing <folder>` or `unexpected argument <word>`, and the usage line |

- the usage line is `Usage: spex guard bundle [--provers] <guard> <folder>`;
- `--provers` is taken before or after the two words, and given several times as given once;
- the folder is made where it is not there, with the folders above it, and every file is written without permission to write it, so that the agents of one draft read the same bytes, that permission being taken from the file the command made and from no file another program has put in its place;
- a bundle replaces nothing: a folder that holds an entry is refused whatever the entry is, so no mark decides here [[guards-88](#guards-88)];
- a folder in the project is refused for the reason `--output` refuses one [[guards-41](#guards-41)];
- a refusal prints nothing on standard output and, but for that of a file that cannot be written, is found before anything is written;
- where a file cannot be written, as where another program wrote it first or the system ends the write partway, the command removes what stands at the path of each file it made, the one written in part among them, and each folder it made that then holds nothing, and nothing at another path, so that a file another program has put in the place of one the command made goes with it;
- the guard is the one of that name under the project's root [[guards-1](#guards-1)], the same from every folder of a Git repository and outside one the current folder, and the command starts no program but the Git that tells that root;
- the command needs neither Java, TLC nor the proof system [[guards-9](#guards-9)] [[guards-47](#guards-47)], and searches no file for a sink [[guards-83](#guards-83)].

## Verification

#### guards-29

When the built CLI runs `spex verify`, with real TLC on the machine's Java and the proof system `SPEX_TLAPM` names for the run of the suite, where it names one, in a fixture project the suite writes to a temp folder — a lock one user holds while others wait, which refuses a take by a user already waiting and leaves those waiting as they are, never queuing a user twice, of plain `.mjs` files; its items in a package file under `specs/packages/`, a rule, an item the rule cites and a guard item with two permitted cases and a forbidden one; and an approved guard on it with a binding of three events, two translations whose states have different shapes, a proof file for each, each case's steps and a kept fault, and no check record — the integration suite shall assert:

- the command exits `0`, prints the heading, the guard's block and `1 of 1 guards pass.` and no other line, so that none of its own words is "verified" or "valid", and nothing on standard error but the lines of [[guards-93](#guards-93)] [[guards-27](#guards-27)] [[guards-26](#guards-26)] [[guards-17](#guards-17)];
- the block's first line names the guard by its folder and the rule its guard item cites, and under it stands the rule's sentence, wrapped at 100 columns, a citation printed as `[<id>]` [[guards-1](#guards-1)] [[guards-2](#guards-2)];
- the block then holds, in order, `Approval: approved` [[guards-19](#guards-19)], `Check record: written, commit guards/lock-9/checked.json` [[guards-76](#guards-76)], the cases line counting two translations, two permitted cases and one forbidden case [[guards-37](#guards-37)] [[guards-10](#guards-10)] [[guards-20](#guards-20)], the translations in agreement [[guards-39](#guards-39)], the model's line with TLC's version, the states, the steps and the steps at which the rule applied that the suite works out by hand, and TLC's estimate under it [[guards-6](#guards-6)] [[guards-7](#guards-7)] [[guards-38](#guards-38)], the proofs line saying that they are accepted and that the proof system, by its version, proved, for any values, that each model keeps the rule and `b` agrees with `a` [[guards-46](#guards-46)] [[guards-26](#guards-26)], the code's line with every step of the model tested and giving the model's effect and the two permitted cases gone as their steps state [[guards-21](#guards-21)] [[guards-22](#guards-22)], the line of counts with every record of the module's sequences matched, none not judged, and the records, sequences, records at which the rule applied and steps of the model reached that the suite works out by hand [[guards-26](#guards-26)], the result `Rule proved, code validated` with its seven assumptions, one to a line, the fifth naming the proof system's version and the sixth and seventh those of a binding with a module [[guards-23](#guards-23)], the versions of Spex, Node, TLC, pinned or not, the proof system with its version and `SPEX_TLAPM`, and Java [[guards-9](#guards-9)] [[guards-47](#guards-47)], under them the line of the solvers the proof system names when run with `--config`, each with its version [[guards-47](#guards-47)] [[guards-26](#guards-26)], `no Git revision` with the digest, the limits for each run of a tool and each command [[guards-10](#guards-10)], the kept fault caught at a step of a permitted case with the model's effect and the observed one [[guards-24](#guards-24)], the forbidden case reproduced by that kept fault, with the line under it naming the module's sequence of the forbidden case [[guards-71](#guards-71)] [[guards-26](#guards-26)], and `Passes` [[guards-25](#guards-25)];
- a module that returns a set in another order than declared, an event function that returns later and an event with no effect whose function returns nothing are no failing binding [[guards-3](#guards-3)] [[guards-4](#guards-4)] [[guards-5](#guards-5)];
- on macOS and Linux, in a Git repository where a copied folder holds a tracked link to a tracked file elsewhere in the project, the revision line names the commit alone, and ` with changes` once that file alone is changed, as it does where a declared path lies below a tracked link once that link alone is pointed at a folder of the same bytes, and with a declared file `routes/[id].mjs` it names the commit alone once `routes/i.mjs` alone is changed [[guards-26](#guards-26)];
- with one translation, the guard named on the command line and the project in a Git repository with a copied file changed, the cases line says `the translation`, the line on translations says that there is one and nothing to compare it with, the model is checked, the proofs line says that the proof system proved that the model keeps the rule, and the code is validated to the result `Rule proved, code validated`, the revision line names the short commit `with changes`, the kept fault is caught, the last line is `Does not pass — only one translation`, and the exit is `1` [[guards-17](#guards-17)] [[guards-23](#guards-23)] [[guards-25](#guards-25)] [[guards-26](#guards-26)] [[guards-27](#guards-27)];
- without an approval record the block says `Approval: not approved — no approval record` and the line addressing the person reviewing the rule and cases [[guards-26](#guards-26)], the result is still `Rule proved, code validated`, the last line is `Does not pass — not approved`, and the exit is `1` [[guards-19](#guards-19)] [[guards-23](#guards-23)] [[guards-25](#guards-25)] [[guards-27](#guards-27)];
- after an edit to a translation, the kept fault removed and another added, the block still says `Approval: approved`, no file being an input, and after an edit to the text of the item the rule cites the approval line names that item's label under `changed` [[guards-14](#guards-14)] [[guards-19](#guards-19)];
- that other kept fault, whose defect the rule does not forbid, is not caught, for no effect the rule forbids in the steps tested, with the count of those that did not give the model's effect, the forbidden case is reproduced by no kept fault, and the last line names both reasons and that one [[guards-24](#guards-24)] [[guards-71](#guards-71)] [[guards-72](#guards-72)] [[guards-25](#guards-25)] [[guards-26](#guards-26)];
- a guard with no kept fault says that the forbidden case is reproduced by no kept fault and ends `Does not pass — no kept fault; forbidden case "<label>" reproduced by no kept fault` [[guards-71](#guards-71)] [[guards-25](#guards-25)] [[guards-26](#guards-26)];
- with the kept fault replaced by one that grants a take of a held lock only while another user waits, a state the forbidden case does not reach, that fault is caught at a step of the model, the forbidden case is reproduced by no kept fault, the result is still `Rule proved, code validated`, the last line is `Does not pass — forbidden case "<label>" reproduced by no kept fault` and the exit is `1`, and with both kept faults the forbidden case is reproduced by the first alone and the guard passes [[guards-71](#guards-71)] [[guards-72](#guards-72)] [[guards-24](#guards-24)] [[guards-23](#guards-23)] [[guards-25](#guards-25)] [[guards-26](#guards-26)] [[guards-27](#guards-27)];
- with a stated field added to the forbidden case's last step that the translations still forbid and the kept fault's copy gives another value of, the kept fault is caught and the forbidden case is reproduced by no kept fault [[guards-71](#guards-71)] [[guards-72](#guards-72)] [[guards-24](#guards-24)];
- with the forbidden case listed first in the guard item, the kept fault is caught at step 2 of the forbidden case, the case's last, printed as a violation is [[guards-24](#guards-24)] [[guards-71](#guards-71)] [[guards-26](#guards-26)];
- with the forbidden case listed first and the code changed to grant a take of a held lock only in the state the forbidden case's earlier steps reach, `On the code:` holds `Violated on the code — found at step 2 of the forbidden case "<label>"`, the result is `Violated on the code` and the exit is `1` [[guards-21](#guards-21)] [[guards-23](#guards-23)] [[guards-26](#guards-26)] [[guards-27](#guards-27)];
- with the forbidden case listed first and the code changed to report, when it refuses the forbidden case's second taker, another user waiting beside the taker, an effect neither the model's nor one the rule forbids, `On the code:` holds `Code differs from the model — found at step 2 of the forbidden case "<label>"` with both effects and `not forbidden by the rule`, the result is `Code differs from the model` and the exit is `1` [[guards-21](#guards-21)] [[guards-23](#guards-23)] [[guards-26](#guards-26)] [[guards-27](#guards-27)];
- where the run of the suite names no proof system, each run above that checks the proofs [[guards-17](#guards-17)] asserts the same lines but that the proofs line is `Proofs: not accepted — ` with the cause of having none and `the proofs were not accepted:` and that cause stand under the result, while a run above whose result is `Violated on the code` or `Code differs from the model` keeps its `Proofs: not checked — ` line and has no such cause; in every run the fifth assumption names no version, the versions line says `no proof system` and no line of solvers stands under it, and a result that stands above `Inconclusive` in the order of [[guards-23](#guards-23)], as `Violated on the code` and `Code differs from the model` above, stays, while every other result is `Inconclusive` and `the result is Inconclusive` joins the reasons of the last line, as the only one for the fixture as it is, whose run then ends `0 of 1 guards pass.` and exits `1` [[guards-46](#guards-46)] [[guards-47](#guards-47)] [[guards-23](#guards-23)] [[guards-25](#guards-25)] [[guards-26](#guards-26)] [[guards-27](#guards-27)];
- each run above starts with no check record, so that every step runs [[guards-63](#guards-63)];
- after every run the project holds the same files with the same bytes as before it but the guard's check record [[guards-28](#guards-28)] [[guards-76](#guards-76)], and the OS temp folder the run was given holds nothing [[guards-28](#guards-28)] [[guards-12](#guards-12)] [[guards-40](#guards-40)].

#### guards-30

When the built CLI runs `spex approve` in the fixture project of [[guards-29](#guards-29)], the integration suite shall assert:

- with no approval record, it prints the guard's name over the guard item's sentence, the rule's ID over its sentence, then each case in the item's order, though the guard file enters them in another, with its kind, its label, its plain words on joined lines without the mark that ends the entry, and under them its steps with the effect fields they state, then under `Also recorded, not printed here:` the label of the item the rule cites and no other, then `First approval.` and the `Approved` line, and exits `0` [[guards-16](#guards-16)] [[guards-37](#guards-37)] [[guards-10](#guards-10)] [[guards-14](#guards-14)] [[guards-27](#guards-27)];
- the record is absent through the end of the review and present when the `Approved` line is printed; if writing fails after review, it prints the same review, no `Approved` line, reports the cause on standard error and exits `1` [[guards-16](#guards-16)] [[guards-27](#guards-27)];
- with the output pipe closed at the review, the command writes no record, reports the cause on standard error and exits `1`; with it closed only at the `Approved` line, it leaves the written record, prints no error and exits `0` [[guards-16](#guards-16)] [[guards-27](#guards-27)];
- the record it writes holds `format` `1` and, in sorted order, one label for each of the guard item, the rule and the item the rule cites, and none for any file, the guard file, a translation, a proof file, the kept fault and the files of the binding's folder among them, an item's digest being the SHA-256 of its text with LF line endings [[guards-15](#guards-15)] [[guards-14](#guards-14)] [[guards-2](#guards-2)];
- with the rule's citation of the other item taken out of the rule and of the guard item, it prints no `Also recorded, not printed here:` line [[guards-16](#guards-16)];
- run again with `--full`, it prints the same review and ends with the one line that nothing changed and that the record stands as it was, prints no `Approved` line, exits `0` and leaves the record's file untouched, after an edit to a translation it still says that nothing changed, and after an edit to the rule's text it names the rule's label under `Since the last approval:` as `changed` and ends with the `Approved` line [[guards-16](#guards-16)] [[guards-19](#guards-19)] [[guards-27](#guards-27)];
- given a record an earlier version wrote, holding `file <path>` labels beside the same `item` labels and digests, `spex verify` says `Approval: approved`, and `spex approve` prints `Nothing changed since the last approval.` and nothing above it [[guards-86](#guards-86)], writes the record without the `file` labels and exits `0` [[guards-19](#guards-19)] [[guards-16](#guards-16)] [[guards-15](#guards-15)] [[guards-27](#guards-27)];
- with no Java on `PATH`, no `JAVA_HOME` and no `SPEX_TLC_JAR`, it still exits `0` [[guards-16](#guards-16)] [[guards-9](#guards-9)];
- on macOS and Linux, with `guards/lock-9/approval.json` a link to a record outside the project, `spex verify` says `Approval: not approved — guards/lock-9/approval.json: a link, not a file`, and `spex approve` prints `The last record cannot be read — guards/lock-9/approval.json: a link, not a file.`, exits `0`, leaves a file and not a link at that path and the file the link led to as it was [[guards-19](#guards-19)] [[guards-16](#guards-16)] [[guards-28](#guards-28)];
- with a translation that holds `CONSTANT`, it exits `1`, says on standard error that the guard cannot be checked, with the file, the line, the column and why the word is not for a translation, and leaves the record as it was [[guards-16](#guards-16)] [[guards-6](#guards-6)] [[guards-27](#guards-27)].


#### guards-87

When the built CLI runs `spex approve` in the fixture project of [[guards-29](#guards-29)], made a Git repository whose one commit holds the approval record `spex approve` first wrote, each assertion below starting from a fresh copy of that repository, the integration suite shall assert:

- run again, it prints only the one line that nothing changed and that the record stands as it was, exits `0` and leaves the record's file untouched [[guards-86](#guards-86)] [[guards-16](#guards-16)] [[guards-27](#guards-27)];
- after an edit that replaces one word of the rule's sentence, it prints `lock-9 — checks the rule lock-3. Since the last approval:`, then `changed: item lock-3 — ` with the path of the rule's file and under it the rule's text with the word gone between `[-` and `-]` before the word that replaced it between `{+` and `+}`, no sentence of the guard item and no case, then under `Unchanged, not printed here:` the labels of the guard item and of the item the rule cites, each with its path, then `Not an approved input, not compared: the steps of its cases — ` with the guard file's path, then `To see the rule and every case with its steps: spex approve --full lock-9` and the `Approved` line, and exits `0` [[guards-86](#guards-86)] [[guards-27](#guards-27)], having written the record of the new digests [[guards-16](#guards-16)];
- after the same edit, `spex approve --full lock-9` and `spex approve lock-9 --full --full` each print the whole review with `Since the last approval:` and the rule's label as `changed`, and no heading, entry, unchanged list or closing line of the review of what changed [[guards-16](#guards-16)] [[guards-86](#guards-86)] [[guards-27](#guards-27)];
- with only `lock-4`, the item the rule cites, reworded, it prints `changed: item lock-4 — ` with its path and its marked text, lists `item lock-3` and `item lock-9` under `Unchanged, not printed here:` with their paths and without their text or cases [[guards-86](#guards-86)], and the record it writes differs from the first only in the digest of `item lock-4` [[guards-16](#guards-16)];
- with the rule's sentence and a case's steps in the guard file edited together, it prints the rule's entry, no case, and `Not an approved input, not compared: the steps of its cases — ` with the guard file's path [[guards-86](#guards-86)];
- in an item of many lines, after an edit to one line, the marked text holds that line, the lines next to it and one `…` for each run of lines left out, and after an edit that replaces words across three lines, it holds each of those lines with the marks closed at each line's end and opened again at the next line's start [[guards-86](#guards-86)];
- after an edit that only moves a line break of the rule and doubles a space, the rule's entry says `only white space or line breaks differ; as it stands:` over the rule's current text [[guards-86](#guards-86)];
- with the rule holding `[-`, `-]`, `{+`, `+}`, a backslash and a line of `…` alone, after an edit to one word on another line, each of those is printed with a backslash before it, and the lines holding them are left out where they stand next to no line with a mark the command added [[guards-86](#guards-86)];
- after an edit to a case's plain words, it prints the guard item's entry with its marked text and then each case with its steps, and no `Not an approved input, not compared:` line [[guards-86](#guards-86)];
- with a citation of a new item put into the rule, the rule's citation of the other item taken out and the guard item's sentence reworded, it prints the entries of the rule, the guard item, the new item as `added: ` with its label, path and text, and the other item as `gone: ` with its label and earlier text, in the sorted order of their labels, and with no label unchanged no `Unchanged, not printed here:` line [[guards-86](#guards-86)];
- with the first record committed while neither the rule's approved wording nor that of the item it cites was ever committed, after the rule is reworded and its citation of that item taken out, the rule's entry says `earlier wording unavailable; as it stands:` over the rule's current text, and the gone item's entry says `earlier wording unavailable` [[guards-86](#guards-86)], and the command writes the record and exits `0` [[guards-16](#guards-16)] [[guards-27](#guards-27)];
- after an edit to one word of the rule, with the project's `.git` folder removed, and again with Git not on `PATH`, the rule's entry says `earlier wording unavailable; as it stands:` over the rule's current text [[guards-86](#guards-86)], and the command writes the record and exits `0` [[guards-16](#guards-16)] [[guards-27](#guards-27)];
- after an edit to one word of the rule, the marked text is drawn with a Git that knows `--no-lazy-fetch`, which every command of the search is given, and with one that does not; with the latter, in a partial clone that lacks the earlier wording, and in a repository that lacks nothing under each setting that makes one a partial clone, the rule's entry says `earlier wording unavailable; as it stands:`, the command exits `0` and nothing is fetched [[guards-86](#guards-86)] [[guards-27](#guards-27)];
- with the earlier wording held only by a commit before `HEAD`, later commits having changed the rule twice, the marked text is drawn against the wording whose digest the record holds [[guards-86](#guards-86)];
- with the last record replaced by a file that is not JSON, it prints the whole review, the guard item's sentence, the rule and every case with its steps, before `The last record cannot be read — ` with the record's path and cause, and writes the record in its place [[guards-16](#guards-16)];
- with a last word pair `alpha beta` of the rule's sentence turned to `beta alpha`, the marked text holds `{+beta+} alpha [-beta-]` [[guards-86](#guards-86)];
- with one word of an item of many lines replaced and, more than two lines away, a line break moved between two words that stay, the marked text holds the line of the moved break, and the entry ends with `white space or line breaks also differ` [[guards-86](#guards-86)];
- with `A B C` in an item turned to `A  B D`, two spaces now standing between the first two words, the marked text holds the line with its two spaces and the entry ends with `white space or line breaks also differ` [[guards-86](#guards-86)];
- with the only commit that holds the recorded wording being the second parent of a merge, the item's file standing there under another path of the specs tree, the marked text is drawn against that wording [[guards-86](#guards-86)];
- after an edit to the rule's sentence, with the output pipe closed at the review of what changed, the record stays byte for byte as it was, the command reports the cause on standard error and exits `1` [[guards-16](#guards-16)] [[guards-27](#guards-27)];
- `spex approve --full` with no guard, and `spex approve --since lock-9`, each exits `1` with its error and the usage line `Usage: spex approve [--full] <guard>` [[guards-27](#guards-27)].

#### guards-31

When the built CLI runs `spex verify` in variants of the fixture project of [[guards-29](#guards-29)], each with one error that leaves the guard not checkable, the integration suite shall assert:

- with `CHOOSE` in one translation and a syntax error in the other, both errors are printed and nothing else, the first with its line, its column and what to use in its place, the second with the parser's place and message [[guards-6](#guards-6)] [[guards-42](#guards-42)] [[guards-18](#guards-18)];
- a translation that holds a `THEOREM` is the one cause, with its line, its column and that a translation states no theorem [[guards-6](#guards-6)];
- a translation with a character outside printable ASCII in a comment, `—` or `é`, the second before a `/\` set under a list of `\/` that the proof system would group otherwise, is the one cause, with the character's place and code point [[guards-6](#guards-6)];
- a translation with a module within it, its name on the line after `---- MODULE`, and one whose `MODULE` line follows a commented `MODULE` line, are each the one cause, with the rule of the one module [[guards-6](#guards-6)];
- an operator left out, an operator with another number of parameters, a name the translation uses without a definition, and a translation that extends `TLC` are each one cause naming the file, the second and third with their place [[guards-6](#guards-6)] [[guards-42](#guards-42)];
- a translation whose model asks for the first of an empty set is told with TLC's message at its line and column, the note that TLC met it on the model, and the sequence that reached it with the model's effect, and one with a definition that calls itself without end is told in TLC's words for a stack overflow, without Java's stack, under the note alone [[guards-7](#guards-7)] [[guards-38](#guards-38)] [[guards-18](#guards-18)];
- a translation whose model gives an effect out of a declared range is told with the event, the effect in Spex's own print, the note naming the step, and the sequence, the last step without an effect, and the same effect in the second translation is told by the comparison, naming that translation [[guards-7](#guards-7)] [[guards-38](#guards-38)] [[guards-39](#guards-39)] [[guards-18](#guards-18)] [[guards-26](#guards-26)];
- a guard file with an unknown key under `limits` or a time limit beyond the greatest allowed, a declaration with a `values` set whose name in TLA+ is taken, a translation's name with an upper-case letter, and a guard with no translation are each one cause naming the file or the folder [[guards-10](#guards-10)] [[guards-3](#guards-3)] [[guards-8](#guards-8)] [[guards-6](#guards-6)] [[guards-1](#guards-1)] [[guards-18](#guards-18)];
- a declaration whose set is written as a list, as before, and one whose declared values are listed out of the set's order are each the one cause naming the declaration with the message of its row [[guards-3](#guards-3)] [[guards-18](#guards-18)];
- a declaration whose `code` names a path not among the files a run copies is the one cause `code: '<path>' is not among the files a run copies` naming the declaration, and one whose `code` leaves out the file a kept fault changes is the one cause `<path> is not among the code the rule depends on` naming the kept fault [[guards-3](#guards-3)] [[guards-11](#guards-11)] [[guards-18](#guards-18)];
- with the set's order left out, every cause is the parser's refusal of `UserFirst` as an unknown operator, at its place in a translation [[guards-8](#guards-8)] [[guards-42](#guards-42)];
- with no Java on `PATH` and no `JAVA_HOME`, and with `SPEX_TLC_JAR` naming no file, the one cause says what was not found and what to install or set, and with `SPEX_TLC_JAR` naming a file that holds no TLC the one cause says that Java ended before TLC started, with Java's words and what to set, and names no translation [[guards-9](#guards-9)] [[guards-40](#guards-40)] [[guards-18](#guards-18)];
- in each, the block is the guard's name and its `Cannot be checked` lines, with no line on approval, result or passing, the run ends `0 of 1 guards pass.` and exits `1` [[guards-18](#guards-18)] [[guards-26](#guards-26)] [[guards-27](#guards-27)].

#### guards-32

When the built CLI runs `spex verify` in variants of the fixture project of [[guards-29](#guards-29)], each with one change to a translation that TLC finds without the code, the integration suite shall assert:

- with a second translation whose rule allows any effect, the cases line counts three cases, two translations and one failure, and under it the forbidden case is listed with that translation, its step, the first effect the rule allows and how many more [[guards-20](#guards-20)] [[guards-26](#guards-26)];
- in that run the code is `not validated — the check of cases without the code failed`, the proofs are `not checked` and the kept fault is not tried for the same reason, the revision line says `no files copied`, the result is `Inconclusive` with that cause and `the translations differ` under it, and the last line names both and the result [[guards-17](#guards-17)] [[guards-46](#guards-46)] [[guards-26](#guards-26)] [[guards-23](#guards-23)] [[guards-24](#guards-24)] [[guards-25](#guards-25)];
- with one translation whose model grants every take, the failures are a permitted case whose model's effect differs from a stated field, a permitted case with a forbidden step, and the rule applying at no step of a permitted case, the model's line reads `Rule broken on the model`, and the result is `Code differs from the model`, the code refusing the take [[guards-20](#guards-20)] [[guards-38](#guards-38)] [[guards-23](#guards-23)];
- with one translation whose rule never applies, the forbidden case fails because the rule does not apply at its last step, the model's line says the rule applied at 0 steps, and the result's causes are the failed check of cases and the rule applying at no step of the model [[guards-20](#guards-20)] [[guards-38](#guards-38)] [[guards-23](#guards-23)];
- with a second translation that differs on whether an event is legal, on the model's effect, on whether the rule applies and on whether an effect is forbidden, each run prints the distinguishing sequence, its earlier steps with the model's effect, the question its last step puts with each translation's answer in name order, under a question on a forbidden effect the model's effect at that step, and the `not run on the code` line, which speaks of the earlier steps' effects and stands alone where the translations differ at the first step [[guards-39](#guards-39)] [[guards-26](#guards-26)];
- in each of those runs the code is `not validated — the translations differ`, the kept fault not tried for the same, the result `Inconclusive`, and the last line starts with `the translations differ` and the result [[guards-17](#guards-17)] [[guards-23](#guards-23)] [[guards-24](#guards-24)] [[guards-25](#guards-25)];
- with two translations whose models both grant a take of a held lock in a state no case reaches, and code that grants it too, the cases are as marked, the translations are in agreement, the model's line reads `Rule broken on the model` with TLC's sequence, the model's effect and `forbidden by the rule`, the proofs are not checked for that, the code's lines hold `Violated on the code` with the same sequence and the model's effect as the code's, the result is `Violated on the code`, and `--output` leaves the second run's folder `steps` with its table and a `.cfg` without `INVARIANT Kept` [[guards-17](#guards-17)] [[guards-38](#guards-38)] [[guards-39](#guards-39)] [[guards-23](#guards-23)] [[guards-40](#guards-40)];
- with the same translations and the fixture's code, which refuses that take, the code's lines and the result are `Code differs from the model` at that step, and the kept fault is tried and caught [[guards-17](#guards-17)] [[guards-23](#guards-23)] [[guards-24](#guards-24)];
- with a permitted case that states another next holder than the code gives, the case is listed as failed under both translations, the proofs are not checked for that, the code's lines hold `Case failed` with the case, its step and field and both values, the result is `Case failed` with the failed check of cases under it, and the last line names both [[guards-17](#guards-17)] [[guards-20](#guards-20)] [[guards-21](#guards-21)] [[guards-23](#guards-23)] [[guards-25](#guards-25)];
- with a permitted case whose second step the models find not legal and states an effect field the code does not give, the code's lines hold both `Code differs from the model`, with `the model does not find the event legal here`, and `Case failed`, each at that step, and the result is `Code differs from the model` [[guards-21](#guards-21)] [[guards-23](#guards-23)];
- with one translation whose model reaches states without end and breaks the rule, and a time limit of 12 seconds, the result is `Rule broken on the model`, and the code is not validated and the kept fault not tried because TLC was stopped while it listed the model's steps, which is also the result's cause [[guards-38](#guards-38)] [[guards-23](#guards-23)] [[guards-24](#guards-24)]. Where a permitted case fails too, the proofs are not checked for that case, and the code and the kept fault name the stopped listing all the same [[guards-26](#guards-26)] [[guards-24](#guards-24)];
- with one translation whose model breaks the rule at a step no case reaches and gives an effect the declaration does not hold at a later step no case reaches, the block is the guard's name and one `Cannot be checked` line naming that effect, with `TLC met it on the model` and its sequence, and no line on the rule [[guards-38](#guards-38)] [[guards-18](#guards-18)];
- with two translations whose models, as for code that refuses before it acts, find a take of a held lock by another user not legal, the forbidden case is listed under each translation with `step 2 is not legal` [[guards-20](#guards-20)] [[guards-7](#guards-7)], the kept fault is not tried, the forbidden case is reproduced by no kept fault, and the last line names the failed check of cases and that case [[guards-24](#guards-24)] [[guards-71](#guards-71)] [[guards-25](#guards-25)];
- with one translation whose model reaches states without end and a time limit of 12 seconds, the model is `not checked — TLC was stopped after 12 seconds`, the code not validated because the model was not checked, the result `Inconclusive` with a timeout naming the model's check, and the limits line says 12 seconds [[guards-38](#guards-38)] [[guards-40](#guards-40)] [[guards-10](#guards-10)] [[guards-23](#guards-23)].

#### guards-33

When the built CLI runs `spex verify` in variants of the fixture project of [[guards-29](#guards-29)], each with one change to its code or its binding, the integration suite shall assert:

- with code that grants a take of a held lock, the code's line counts the steps that gave the model's effect, an effect the rule forbids, another effect, and those not reached, one of the two permitted cases went as stated, `Violated on the code` is found at a step of a permitted case with its sequence, the model's effect, the observed effect and `forbidden by the rule`, the failed case field is listed, the proofs line is `Proofs: not checked — the rule is violated on the code` [[guards-17](#guards-17)], no `model` part is recorded [[guards-79](#guards-79)], the result is `Violated on the code` with the seven assumptions under it, as under every result, and the exit is `1` [[guards-21](#guards-21)] [[guards-22](#guards-22)] [[guards-23](#guards-23)] [[guards-26](#guards-26)] [[guards-27](#guards-27)];
- in that run the forbidden case's line says `the code as it stands does this` with the module's sequence for that case under it [[guards-71](#guards-71)] [[guards-26](#guards-26)], the last line gives no reason for that case [[guards-25](#guards-25)], and the kept fault, whose patch no longer matches the code, is not caught because the patch does not apply [[guards-11](#guards-11)] [[guards-24](#guards-24)] [[guards-25](#guards-25)];
- with the same code and two kept faults whose patches apply, one is not caught because every violation on its copy was also found on the code, with that reason and no sequence, the other is caught at its first distinct violation [[guards-24](#guards-24)], and the forbidden case's line still names only the code and the module's sequence [[guards-71](#guards-71)] [[guards-26](#guards-26)];
- with code that passes the lock to the last waiting user, `Code differs from the model` is found at the last step of a sequence with both effects and `not forbidden by the rule`, the failed case field is listed, the result is `Code differs from the model`, the proofs line says `not checked` for that reason [[guards-17](#guards-17)] [[guards-26](#guards-26)], no `model` part is recorded [[guards-79](#guards-79)], and the kept fault is caught all the same [[guards-22](#guards-22)] [[guards-21](#guards-21)] [[guards-23](#guards-23)] [[guards-24](#guards-24)];
- with `--full` and either of the two codes above that break the rule or differ from the model, the proofs line is that of the fixture as it is, the result is unchanged and, where the run of the suite names a proof system, the check record holds the `model` part [[guards-17](#guards-17)] [[guards-23](#guards-23)] [[guards-76](#guards-76)];
- with code that passes the lock to whoever waited first, the permitted case that tells the two apart is listed as failed with its step, field and both values, every step of the model gave the model's effect, the result is `Case failed`, the proofs line says `not checked` because a case failed on the code [[guards-17](#guards-17)] [[guards-26](#guards-26)], and no `model` part is recorded [[guards-79](#guards-79)] [[guards-21](#guards-21)] [[guards-22](#guards-22)] [[guards-23](#guards-23)];
- with an event function that throws in the second permitted case, the result is `Inconclusive` with `a failing binding:` and the cause, the code's line says that none of the steps was tested, the line under it counts the one permitted case caused before it, and the kept fault, whose copy showed a forbidden effect before it failed, is caught, and the proofs are checked all the same [[guards-17](#guards-17)] [[guards-36](#guards-36)] [[guards-23](#guards-23)] [[guards-24](#guards-24)] [[guards-26](#guards-26)];
- with an event function that throws in the first permitted case, and with a module that imports a file that is not there, no line on the permitted cases is printed [[guards-26](#guards-26)];
- that module's cause names the file and the module by their paths in the copy, no line names the copy's own folder, and a second run prints the same report [[guards-36](#guards-36)] [[guards-17](#guards-17)];
- an event function that returns a value out of its field's range is a failing binding naming the event, the field, the type and the value [[guards-36](#guards-36)] [[guards-4](#guards-4)];
- with a module that keeps a count from one sequence to the next and then reports another effect, the result is `Inconclusive` with `a sequence did not repeat`, its step and the two effects [[guards-22](#guards-22)] [[guards-5](#guards-5)] [[guards-23](#guards-23)];
- with a module that imports the project's code by a path outside the copy, the result's cause names that project file as loaded from outside the copy [[guards-13](#guards-13)] [[guards-23](#guards-23)];
- with a command of the binding that does not end and a time limit of 12 seconds, the code is `not validated`, the result's cause is a timeout after 12 seconds, and the kept fault is not caught for the same [[guards-12](#guards-12)] [[guards-23](#guards-23)] [[guards-24](#guards-24)];
- with one translation whose rule takes without end to say whether an effect only the code gives is forbidden, code that gives it in a state no case reaches and a time limit of 12 seconds, the code's line counts every step tested as `not judged`, its five counts adding up to the steps tested, the line of counts has every record not judged, the result is `Inconclusive` with a timeout naming the judging of the records, and the kept fault is not caught for the same [[guards-22](#guards-22)] [[guards-23](#guards-23)] [[guards-24](#guards-24)] [[guards-26](#guards-26)];
- a command that ends with status 3 is a failing binding naming the command by its number and words, the status and the last line of its standard error [[guards-36](#guards-36)] [[guards-12](#guards-12)] [[guards-3](#guards-3)];
- with a command of the binding that changes a copied file of the project, or its mode alone, once the copy of the project's code is made, every step of the model still gives the model's effect on that copy, and the kept fault is not tried, its copy not being made because the project's files changed while the guard was checked, with the exit `1` [[guards-12](#guards-12)] [[guards-24](#guards-24)] [[guards-27](#guards-27)];
- on macOS and Linux, with a stand-in for the proof system that writes a file into the binding's folder when it is asked its version, the copy of the project's code is not made, the cause naming that file as changed while the guard was checked, and the kept fault is not tried for the same cause [[guards-12](#guards-12)] [[guards-24](#guards-24)] [[guards-36](#guards-36)];
- with two guards named, the first of whose modules makes a folder where its process writes what it observed, the first guard's block is its name and one `Cannot be checked — an error Spex did not expect:` line, and the second guard is checked and printed after it [[guards-17](#guards-17)] [[guards-18](#guards-18)].

#### guards-34

When the built CLI is given `--output`, misused or interrupted in the fixture project of [[guards-29](#guards-29)], the integration suite shall assert:

- `spex verify --output <folder>` with a folder outside the project exits `0`, or `1` where the suite has no proof system, and leaves `<folder>/<guard>/` with `spex-verify.txt`, which starts with its mark, `report.json`, one folder for each run of TLC: the form of each translation, the cases, the comparison, the model, `records` for the project's code and `records-<fault>` for the kept fault's copy, and, where the suite has a proof system [[guards-29](#guards-29)], `proofs-a` and `proofs-b`, beside `sequences.txt` and `sequences-<fault>.txt` with one line for each sequence the module caused, the line of the forbidden case in both, and no `lines/`, the binding having no tests [[guards-41](#guards-41)] [[guards-40](#guards-40)] [[guards-52](#guards-52)] [[guards-21](#guards-21)] [[guards-71](#guards-71)];
- each `records` folder holds `SpexRecords.tla`, its `.cfg` with `CONSTANT Missing = Missing` alone, the declaration in TLA+, the first translation, what TLC wrote and `command.txt`, whose last line, run in that folder without the three Java variables, exits `0` and writes the same `SpexRecords.user` [[guards-41](#guards-41)] [[guards-40](#guards-40)];
- `proofs-b` then holds `parse` and `prove`, `parse` the declaration in TLA+, both translations, `SpexStatements_b.tla`, the proof file with the bytes it has in the project, the parser's four outputs, an empty `java-tmp` and `command.txt`, `prove` the same files without the parser's outputs, with `SpexProved_b.tla` of the bytes [[guards-44](#guards-44)] gives, `b_proofs.tlapm`, an empty `cache` and `tmp` and `command.txt` [[guards-41](#guards-41)] [[guards-40](#guards-40)] [[guards-44](#guards-44)];
- the parser's line of `command.txt`, run in its folder without the three Java variables, exits `0` with no message of a fault, and the proof system's line, run in its folder without the variables that start with `TLAPM` and with `TMPDIR`, `TMP` and `TEMP` naming its `tmp`, exits `0` and reports every obligation of `SpexProved_b` proved, while without a proof system neither tool runs on the proofs [[guards-41](#guards-41)] [[guards-40](#guards-40)] [[guards-47](#guards-47)];
- with or without a proof system, `statements/` holds only the declaration in TLA+, every translation and its statements [[guards-41](#guards-41)], `KeepsRule` for each and `Agrees` with the first for each after it [[guards-44](#guards-44)];
- with a third translation and all three proof files missing or all three extending their statements with no theorem, one run still leaves those files in `statements/` [[guards-41](#guards-41)], reports only the first reason and leaves no run of a proof tool beyond that reason [[guards-46](#guards-46)];
- the model's folder holds the declaration in TLA+, the translation with the bytes it has in the project, the generated file and its `.cfg`, what TLC wrote, the dump, an empty `java-tmp` and `command.txt`, the comparison's `.cfg` holds the values lines for `Missing`, the set `User` with its declared values and its order, then its four lines [[guards-41](#guards-41)] [[guards-40](#guards-40)] [[guards-8](#guards-8)];
- the last line of `command.txt` is the command line of [[guards-40](#guards-40)] with the Java and the jar of the run, and run in that folder without the three Java variables it exits `0`, reports that no error was found and writes the same dump [[guards-41](#guards-41)] [[guards-40](#guards-40)];
- for a guard with no translation, `--output` leaves `spex-verify.txt`, `report.json` and the declaration in TLA+ alone, the run still saying that the guard has no translation, that file declares `CONSTANT User, UserBefore(_, _)` and holds no declared value, and it has the bytes every run of TLC is given once a translation is there [[guards-41](#guards-41)] [[guards-8](#guards-8)] [[guards-18](#guards-18)];
- a second run with the same folder exits as the first, a folder whose `<guard>` Spex did not keep is refused naming it, a folder inside the project is refused and not made, one that Git ignores, one that a link outside the project leads to and one such a link leads to that is not there yet among them, the parent of a project named as its guard is refused as holding the project, and a folder that is a file, or lies below one, is refused naming the file, each refusal with exit `1` and nothing on standard output [[guards-41](#guards-41)] [[guards-27](#guards-27)] [[guards-28](#guards-28)];
- `spex verify` with the OS temp folder in the project exits `1` with the cause naming that folder on standard error, nothing on standard output and no file written [[guards-27](#guards-27)] [[guards-28](#guards-28)];
- `spex verify` with an unknown option, `--output` with no folder, `spex approve` with no guard, with two and with an unknown option such as `--since` each exit `1` with the cause and the command's usage line on standard error and nothing on standard output, `spex verify` with a name that is no guard exits `1` with the cause naming it, and none writes a file [[guards-27](#guards-27)];
- in a folder with no `guards/`, `spex verify` prints `No guards under guards/.` and exits `0` [[guards-17](#guards-17)];
- with `--full --output <folder> lock-9 gate-2 gate-2 lock-9` and both guard files malformed, it prints just two guard blocks, `lock-9` then `gate-2`, and `0 of 2 guards pass.` [[guards-17](#guards-17)] [[guards-26](#guards-26)], and exits `1` [[guards-27](#guards-27)];
- on macOS and Linux, an interrupt while an event never returns exits `130` with the heading alone printed, the copy's process gone, nothing left under the OS temp folder and the project's files as they were [[guards-27](#guards-27)] [[guards-12](#guards-12)] [[guards-28](#guards-28)].

#### guards-35

When the CLI's guards library loads fixture guards the suite writes to temp folders — the items, the binding, the guard file, the translations, the proof files and the kept faults of a guard, whole or with one fault each — the suite shall assert:

- every folder under `guards/` other than `bindings` is listed as a guard, in name order, with or without a `guard.yaml`, none where there is no `guards/`, and translations and kept faults are listed by their name without the extension [[guards-1](#guards-1)];
- proof files are listed with their text in name order by the name of their translation, a translation with no proof file and a guard with no `proofs/` loading, and no proof file is among the inputs [[guards-1](#guards-1)] [[guards-45](#guards-45)] [[guards-14](#guards-14)];
- a proof file for no translation, another file in `proofs/`, a `proofs` that is no folder, and a translation named as a proof file or as a standard module of the proof system are each an error naming the path [[guards-1](#guards-1)] [[guards-6](#guards-6)] [[guards-18](#guards-18)];
- each item is read with its text, its sentence and its citations, the same from a CRLF checkout, the guard item with the one behavior item it cites and what the two cite, one step only [[guards-2](#guards-2)];
- an ID no item has, an ID two items have, a guard item outside Verification, and one that cites no behavior item of its file or several are each an error naming the item [[guards-2](#guards-2)] [[guards-18](#guards-18)];
- a guard item's cases are read with their kind, label and plain words in the item's order, an entry's indented lines joined, a link as its text and one ending mark dropped, a case written with `允许` or `禁止`, a full-width colon and a full-width ending mark read as the same case in the English words, a full-width colon and a full-width ending mark in a case written with `permitted` or `forbidden` kept as text of its label and its plain words, a list item that does not look like a case passed over, and each error of [[guards-37](#guards-37)], a list item that looks like a case and is not written as one among them, naming the item;
- a declaration is read with each set's declared values and order, none where it gives none, its events in declared order, its files, the code the rule depends on, as it names it or, left out or given as `code: []`, every file of `files` but a probe, and its commands, with or without the parts it may leave out, and one that names no files loads [[guards-3](#guards-3)];
- any two values, declared or not, are ordered as `text` and as `{ parts: "<separator>" }` say, a separator of several characters included, and a set in no order keeps its declared values as listed [[guards-3](#guards-3)] [[guards-4](#guards-4)];
- a declaration with another `format`, an unknown key, no event, a set written as a list or that is no mapping, declared values left out, that are no list or that are none, an unknown key in a set, an order that is no rule or holds another key, a separator that is empty or beyond ASCII, declared values out of their order, a value in two sets, not printable ASCII or holding a backtick, a name that is not allowed, an unknown type, a param named `event`, a `values` set whose name in TLA+ is taken or given by another set, a path that leaves the project, is listed twice, has a `node_modules` part, is under `guards/`, also through a link, or leads out of the project through a link, a path of `code` that is not among the files a run copies, or a command that is no list of words is refused, naming the file and the error [[guards-3](#guards-3)] [[guards-8](#guards-8)] [[guards-18](#guards-18)];
- a guard file is read with its binding, its time limit and each entry's steps, each case of the item getting its steps in the item's order, and one with another `format`, an unknown key, also under `limits`, a time limit that is no whole number from 1 to the greatest allowed, a case with no entry, an entry for no case, a case entered twice, a case with no step, or a step with an undeclared event, a param left out, or a param or effect field undeclared or of another type is refused, naming the file and the error [[guards-10](#guards-10)] [[guards-4](#guards-4)] [[guards-18](#guards-18)];
- a stray file in a guard's folder, among its translations or among its kept faults, a binding with no folder or no declaration, a guard with no translation, and a translation named with an upper-case letter, as a file TLC loads or as one of Spex's own files are each an error naming the path, while a translation's text is loaded without being read for what it means [[guards-1](#guards-1)] [[guards-6](#guards-6)] [[guards-18](#guards-18)];
- a kept fault that is no patch, that adds a file, whose change has more lines than its header says, or that names a path outside the binding's files, a path among them outside the `code` the declaration names, the binding's own module, a probe, also through a link or by a path with a `.` part, or a path in a `node_modules` or `.git` folder is refused, and with a declaration that names no files only a path under `guards/` or in such a folder is [[guards-11](#guards-11)] [[guards-18](#guards-18)];
- a patch applied to a folder changes every file it names, a change found at its stated line or at the nearest place that matches, a CRLF file keeping its line endings and a read-only file its mode, and it does not apply, writing nothing, where a file is not there, is not text or is reached through a link out of the folder, or a change matches nowhere, and changes nothing where every file stays as it was [[guards-11](#guards-11)];
- a guard whose binding's folder holds no `binding.mjs` loads [[guards-36](#guards-36)];
- a probe and an entry of the binding's folder that lead out of the project through a link are each refused, naming the path, a file named `.git` or `.DS_Store` in the binding's folder is not listed among its files, and a folder there that holds a marked `spex-verify.txt` is listed as any other [[guards-1](#guards-1)] [[guards-3](#guards-3)] [[guards-14](#guards-14)];
- the inputs hold one digest for each of the guard item, the rule and the items they cite and none for a file, the same on every load and from a CRLF checkout, only the changed input's digest changing, one word of a case's plain words changing the guard item's, and loading writes nothing into the project and does not read the approval record [[guards-14](#guards-14)] [[guards-28](#guards-28)];
- an approval record is written with sorted keys, a two-space indent and a final newline, read back as written, refused where it is not as [[guards-15](#guards-15)] writes it, and compared with the inputs as approved, as having no record, or by what changed, was added and is gone, a `file <path>` label in it being ignored and a label of neither form refusing it [[guards-15](#guards-15)] [[guards-19](#guards-19)].

#### guards-43

When the CLI's guards library makes copies, runs processes and runs real TLC on the machine's Java in temp folders, the suite shall assert:

- a copy holds each path at the place it has in the project, under the OS temp folder, leaves out every entry named `node_modules`, `.git` or `.DS_Store`, a folder that holds a marked `spex-verify.txt` being copied as any other, and links the project's `node_modules` instead, follows a link to a file and to a folder, also from a root reached through a link, refuses a link back to a folder that holds it and a link that leads out of the project and leaves no folder behind, leaves out a declared entry that is neither a file nor a folder, the folders above it standing, gives a file its mode and each folder that stands for one of the project's, the copy's own and one above a declared file among them, that folder's mode, a read-only one read-only, whatever the mask of the process, and is removed whole all the same, has a state that changes with the mode of a file, of a copied folder or of a folder above a declared file while its digest does not, copies once a file two declared paths reach, lists the files it copied [[guards-12](#guards-12)] and where a link led with each link met on the way, one above a declared path, one that a link's target passes through and a link to a link among them, by its path in the project [[guards-26](#guards-26)], and has one digest over the sorted paths, the bytes copied and which files their owner may execute [[guards-12](#guards-12)];
- a path into a copy, written as a path or as a `file:` URL, is told relative to the copy [[guards-36](#guards-36)];
- removing a copy leaves the project, its `node_modules` included, as it was, and every copy and every folder made for the runs of TLC still standing is removed at once [[guards-28](#guards-28)];
- a process gives its status and the end of what it wrote on standard error, is stopped at the time limit with what it started, and is not waited for where it left a process running, which is stopped too [[guards-12](#guards-12)];
- the cause read from a real crash is the last line that is neither Node's version line nor a line of a stack [[guards-36](#guards-36)];
- the machine's Java is found, a `PATH` with no Java gives the error that says what to install, a `JAVA_HOME` that holds no Java is passed over, and a Java that names version 1.8 is refused as too old [[guards-9](#guards-9)];
- the jar `SPEX_TLC_JAR` names is taken and said not to be the pinned copy where its digest is another, a name that is no file is the error that says what to set, and the pinned release and the jar's place under the home are the ones [[guards-9](#guards-9)] states;
- a download from a server of the suite's own, through a redirect, is kept where its digest is the pinned one with nothing beside it, and nothing is kept, with the error naming the address and what to do, where the digest is another or the server refuses [[guards-9](#guards-9)];
- the declaration in TLA+ of the first guard's binding is the one its translations and proofs were written over, byte for byte, and each type is written as its set of values [[guards-8](#guards-8)];
- TLC parses the declaration in TLA+ generated from a declaration with every form of type, an ordered set and a set in no order whose values hold a space, a `"` and a `\`, bound as Spex's own files bind them, counts its events and effects as the suite works them out, gives a set's order and the first of a set, holds those values, finds `Missing` in no set and equal to nothing, and leaves nothing in the run's `java-tmp` [[guards-8](#guards-8)] [[guards-40](#guards-40)];
- the command line holds the fixed options, with the jar's path alone outside the run's folder [[guards-40](#guards-40)];
- the folder of `--output` is made with its mark, one Spex marked is replaced, and any other is left alone and refused: one holding a `spex-verify.txt` whose first line is more than the mark, one whose `spex-verify.txt` is a link, and a link to a marked folder or to nothing [[guards-41](#guards-41)] [[guards-88](#guards-88)].

#### guards-48

When the built CLI runs `spex verify` in the fixture project of [[guards-29](#guards-29)], whose translations `a` and `b` each have a proof file that proves its statements, and in variants of it each with one change to a proof file, to the proof system or to the Java that runs TLC's parser, with the proof system `SPEX_TLAPM` names for the run of the suite unless a variant names a stand-in, the integration suite shall assert:

- the proofs of the fixture are accepted, and so they are with two comment lines before the `MODULE` line of `a_proofs.tla` [[guards-45](#guards-45)] [[guards-46](#guards-46)] [[guards-44](#guards-44)];
- after an edit to a comment of a proof file the guard is still approved and its proofs still accepted [[guards-14](#guards-14)] [[guards-19](#guards-19)];
- in each variant of the table below, the proofs line is `Proofs: not accepted — ` and the reason of its row; in every variant above the last, the code is still validated against the model, every step of the model giving the model's effect, and the result is `Inconclusive` [[guards-17](#guards-17)] [[guards-23](#guards-23)]; and in every variant above the last three, the reason stands under the result, no line stands under the proofs line, both permitted cases go as their steps state, the last line is `Does not pass — the result is Inconclusive` and the exit is `1` [[guards-46](#guards-46)] [[guards-26](#guards-26)] [[guards-25](#guards-25)]:

| Variant, `<p>` being `guards/lock-9/proofs/a_proofs.tla` and `<q>` `guards/lock-9/proofs/b_proofs.tla` | Reason |
| --- | --- |
| the line `\* Café` after the `EXTENDS` line | `<p>:4:7: it holds the character U+00E9: a proof file holds only printable ASCII characters and line ends, which TLC and the proof system read alike` [[guards-46](#guards-46)] [[guards-45](#guards-45)] |
| the line `Cheat == TRUE (*{ by (prover:"isabelle") }*)` there | `<p>:4:15: a comment opened by (*{ is an instruction to a prover, which TLC's parser does not read; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` [[guards-46](#guards-46)] |
| a file that defines its own `KeepsRule` and proves `RuleProved` of it, with a second `MODULE` line, of a module within it that extends `SpexStatements_a` | `<p>: the word MODULE stands once in the file, in its line ---- MODULE a_proofs ----, after blank lines and \* comment lines alone` [[guards-46](#guards-46)] [[guards-45](#guards-45)] |
| before the last line, a module within the file that holds an axiom, its name on the line after `---- MODULE` | the same reason [[guards-46](#guards-46)] |
| the line `\* ---- MODULE a_proofs ----` and an `EXTENDS` line before the `MODULE` line, and after it an axiom and a line `====` | the same reason [[guards-46](#guards-46)] |
| the same file without the module within it, so not extending its statements | `<p>: it does not extend SpexStatements_a, the statements it proves` [[guards-46](#guards-46)] |
| the line `AXIOM Cheat == FALSE` after the `EXTENDS` line | `<p>:4:1: it states an assumption or an axiom; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` [[guards-46](#guards-46)] [[guards-45](#guards-45)] |
| the line `CONSTANT Extra` there | `<p>:4:10: it declares a constant; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` [[guards-46](#guards-46)] |
| the line `N == INSTANCE Naturals` there | `<p>:4:1: it instantiates a module; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` [[guards-46](#guards-46)] |
| the line `RuleAt(s) == TRUE` there, a name of the statements defined again | `<p>:4:1: Operator RuleAt already defined or declared.` [[guards-46](#guards-46)] [[guards-44](#guards-44)] |
| the theorem `RuleProved` renamed | `<p>: it holds no theorem RuleProved, which proves KeepsRule` [[guards-46](#guards-46)] [[guards-45](#guards-45)] |
| the theorem `AgreementProved` of `b_proofs.tla` renamed | `<q>: it holds no theorem AgreementProved, which proves Agrees` [[guards-46](#guards-46)] [[guards-45](#guards-45)] |
| `RuleProved` proving that the rule holds in every state, not `KeepsRule` | `<p>: the proof system could not prove the statements from its theorem RuleProved` [[guards-46](#guards-46)] [[guards-44](#guards-44)] |
| the theorem `AgreementProved` of `b_proofs.tla` stating `TRUE`, not `Agrees` | `<q>: the proof system could not prove the statements from its theorems RuleProved and AgreementProved` [[guards-46](#guards-46)] [[guards-44](#guards-44)] |
| a step's proof by a fact that does not give it | `<p>:10:21: the proof system could not prove this step` [[guards-46](#guards-46)] |
| that step's proof `OMITTED` | `<p>:10:21: a proof is omitted` [[guards-46](#guards-46)] |
| a lemma's proof left out | `<p>:6:39: a step has no proof` [[guards-46](#guards-46)] |
| `b_proofs.tla` removed | `<q>: not found — every translation needs its proofs` [[guards-46](#guards-46)] [[guards-1](#guards-1)] |
| `b_proofs.tla` without a definition its last step needs, and a time limit of 12 seconds, or 30 where a run of TLC reaches 12 | `<q>: the proof system was stopped after <n> seconds`, standing under the result too, the run ending well before the solvers would [[guards-46](#guards-46)] [[guards-10](#guards-10)] [[guards-40](#guards-40)] |
| `SPEX_TLAPM` unset | `no proof system: set SPEX_TLAPM to a tlapm executable`, the versions line saying `no proof system` and the exit being `1` [[guards-47](#guards-47)] [[guards-26](#guards-26)] |
| `SPEX_TLAPM` naming no file | `SPEX_TLAPM names <path>, which is no file — set it to a tlapm executable` [[guards-47](#guards-47)] |

- where the run of the suite names no proof system, the fixture's proofs are not accepted, and each variant of that table above its last asserts the reason of having none in place of its own [[guards-47](#guards-47)] [[guards-46](#guards-46)];
- in each variant of the table below, the proofs line is `Proofs: not accepted — ` and the reason of its row, whatever proof system the run of the suite names, and, as in the variants above the last three of the table above, the reason stands under the result, no line stands under the proofs line, the code is still validated against the model, every step of the model giving the model's effect, both permitted cases go as their steps state, the result is `Inconclusive`, the last line is `Does not pass — the result is Inconclusive` and the exit is `1` [[guards-46](#guards-46)] [[guards-23](#guards-23)] [[guards-26](#guards-26)] [[guards-25](#guards-25)]:

| Variant, unless stated otherwise the stand-in for the proof system answering `--version`, `--where` and `--config` as `tlapm` does, its standard modules a `TLAPS.tla` that defines `PTL` and `Zenon`, and the stand-in for Java running TLC as it is | Reason |
| --- | --- |
| on `--version` the stand-in writes `ps: permission denied`, a stack trace and `Called from main` to standard error and exits `2` | `SPEX_TLAPM (<its path>) does not run as tlapm: --version ended with status 2: ps: permission denied … Called from main — set SPEX_TLAPM to a tlapm executable` [[guards-47](#guards-47)] |
| the stand-in for the proof system prints `[ERROR]: Could not prove or check:` with no line starting `File ` above it, and ends with status 1 | `<p>: the proof system could not prove this step` [[guards-46](#guards-46)] |
| it prints `[ERROR]: The backend zenon could not be found`, and ends with status 0 | `<p>: the proof system did not accept it: The backend zenon could not be found` [[guards-46](#guards-46)] |
| it prints `Fatal error: exception Not_found`, then lines of its stack starting `Raised at `, `Called from ` and `Re-raised at `, then a line starting `(*`, and ends with status 2 | `<p>: the proof system did not accept it: it ended with status 2: Fatal error: exception Not_found` [[guards-46](#guards-46)] |
| it prints `Proving a_proofs`, and a signal ends it | `<p>: the proof system did not accept it: it was ended before it finished: Proving a_proofs` [[guards-46](#guards-46)] |
| it reports every obligation of `a_proofs` proved, nothing of `SpexProved_a`, and ends with status 0 | `<p>: the proof system did not accept it: it did not report every obligation of SpexProved_a proved` [[guards-46](#guards-46)] |
| its program removes itself when run with `--config`, so it is gone by the time it proves | `the proof system could not start: spawn <its path> ENOENT` [[guards-46](#guards-46)] [[guards-47](#guards-47)] |
| its `TLAPS.tla` defines `Zenon` twice | `<p>: in the module TLAPS: Operator Zenon already defined or declared.` [[guards-46](#guards-46)] [[guards-40](#guards-40)] |
| the stand-in for Java, for TLC's parser alone, prints the parser's first line, writes an `OutOfMemoryError` and a line of its stack on standard error, and ends with status 3 | `<p>: TLC's parser ended with status 3: Exception in thread "main" java.lang.OutOfMemoryError: Java heap space` [[guards-46](#guards-46)] |
| for TLC's parser alone, it prints the parser's first line, and a signal ends it | `<p>: TLC's parser was ended before it finished` [[guards-46](#guards-46)] |
| for the parser's writer of the XML, it writes a `NullPointerException`, a line of its stack and a line `Caused by: java.io.IOException` on standard error, and ends with status 5 | `<p>: TLC's parser ended with status 5 while it wrote what the file holds: Exception in thread "main" java.lang.NullPointerException Caused by: java.io.IOException` [[guards-46](#guards-46)] |
| for that writer, a signal ends it | `<p>: TLC's parser was ended before it finished while it wrote what the file holds` [[guards-46](#guards-46)] |
| for that writer, it prints the XML of a module `b_proofs` that holds nothing | `<p>: what TLC's parser wrote of it cannot be read: it is not TLC's parser's XML of the module` [[guards-46](#guards-46)] |
| the line `CONSTANT Extra` after the `EXTENDS` line of `a_proofs.tla`, and for that writer, the parser's XML with each `<kind>2</kind>` written `<kind>24</kind>` | `<p>:4:10: it declares a name it does not define; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` [[guards-46](#guards-46)] |
| the line `USE DEF RuleAt` there, and for that writer, the parser's XML with `UseOrHideNode` written `ProofStepNode` | `<p>:4:1: it holds a unit TLC's parser calls ProofStepNode; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` [[guards-46](#guards-46)] |

- a proof file for no translation and another file in `proofs/` leave the guard one that cannot be checked, with the cause of [[guards-1](#guards-1)] [[guards-18](#guards-18)].

#### guards-49

When the CLI's guards library finds the proof system, runs TLC's parser from the pinned jar on proof files in temp folders, and checks the proofs of the fixture project of [[guards-29](#guards-29)] with a Java or a jar that fails, the suite shall assert:

- without `SPEX_TLAPM`, or with spaces alone in it, no proof system is found, with the cause of having none [[guards-47](#guards-47)];
- given stand-in programs, it takes the version and the folder of standard modules a program prints and the solvers it lists for `--config`, each with its version, in order, without `SMT` and without a repeat, none where that option fails, and gives the cause of its row for a name that is no file, a program that names no folder and one that ends with another status or by a signal [[guards-47](#guards-47)];
- for failures of `--version` and `--where`, it keeps the first and last distinct lines of standard error with ` … ` between them, including with blank lines and CRLF, trims both, shortens only a first line over 240 Unicode code points, prints equal first and last lines once and adds nothing for empty output [[guards-47](#guards-47)];
- of what the proof system printed before it ended with another status, or before a signal ended it, it takes as its words its last line that is not empty, does not start with `(*` and is no line of its stack [[guards-46](#guards-46)];
- TLC's parser exits `0` on a name defined twice, and its message names it with its place [[guards-46](#guards-46)] [[guards-40](#guards-40)];
- what it writes as XML gives each name a proof file sees with the module whose file defines it, through every `EXTENDS` and not through a module within it, and the names of its own theorems, and a constant, a variable, an assumption, an axiom, an instance and a `USE` are each refused with its why at its place, the first by its place [[guards-46](#guards-46)];
- on the fixture's proof files, a Java that cannot start gives `TLC's parser could not start: spawn <its path> ENOENT`, and a jar that is an empty file gives `Java ended before TLC's parser started: ` with Java's first two lines, each thrown as the cause of a guard that cannot be checked [[guards-18](#guards-18)] and not given as a reason the proofs are not accepted [[guards-46](#guards-46)];
- on them, a stand-in for Java that never ends gives, at a time limit of 1 second, `<p>: TLC's parser was stopped after 1 second while it read the file`, and one that prints the parser's first line as TLC's parser alone and never ends as its writer of the XML gives, at 5 seconds, `<p>: TLC's parser was stopped after 5 seconds while it read the file`, `<p>` being `guards/lock-9/proofs/a_proofs.tla` [[guards-46](#guards-46)] [[guards-40](#guards-40)].

#### guards-58

When the built CLI runs `spex verify` with real TLC in the fixture project of [[guards-29](#guards-29)], beside whose guard stands an approved guard on a second binding that has probes alone — a probe of plain `.mjs` in `test/` that writes the three lines and a helper there that causes each event and records it, both named under `probes`, a test for each permitted case that calls the helper alone, run by `node --test`, `files: [src, test]` — and in variants of it each with the change of its row, the integration suite shall assert, in each, the words of its row:

| Variant | Asserted |
| --- | --- |
| as it is | exit `0`; under `On the code:` the line `the project's tests ran with the probes on:` counting the sequences, each whole, the line that the 2 permitted cases each opened a sequence and went as their steps state, and the line of counts that the suite works out by hand; `Rule proved, code validated` with the assumptions of probes, that of the order among them; the kept fault caught at a record of a named sequence; the forbidden case reproduced by it, the line under it naming the sequence of the test that opens the permitted case of the same two takes, which opens the forbidden case too [[guards-71](#guards-71)] [[guards-26](#guards-26)]; `Passes` [[guards-50](#guards-50)] [[guards-52](#guards-52)] [[guards-53](#guards-53)] [[guards-54](#guards-54)] [[guards-55](#guards-55)] [[guards-56](#guards-56)] [[guards-57](#guards-57)] |
| the second binding with the first's module too | the module's line, the cases' line and the tests' line under it, and one line of counts over every record, the module's and the tests' [[guards-52](#guards-52)] [[guards-57](#guards-57)]; the forbidden case's line naming the module's sequence of it, the first in the copy's order [[guards-71](#guards-71)] [[guards-26](#guards-26)] |
| the same, with a second function for a take that the tests call and the module does not, and the kept fault granting a held lock in that function alone | the forbidden case reproduced by the kept fault, its line naming the sequence of the test that opens it [[guards-71](#guards-71)] [[guards-26](#guards-26)] |
| no test that opens the forbidden case, so none that opens the permitted case of the same two takes | `Inconclusive` with `a permitted case was not seen on the code: "<label>"` and no cause naming the forbidden case [[guards-56](#guards-56)] [[guards-21](#guards-21)] [[guards-23](#guards-23)] [[guards-26](#guards-26)]; `Forbidden case "<label>": reproduced by no kept fault`, and the last line naming the result and that case [[guards-71](#guards-71)] [[guards-72](#guards-72)] [[guards-25](#guards-25)] |
| a forbidden case whose opening steps no sequence of the project's code holds, its steps before its last being events that only the kept fault's path records, each permitted case still opened by a test, and a test that makes the same request on both copies, which on the project's code records none of those events | no sequence of the project's code opening with the forbidden case, and the line that the permitted cases each opened a sequence and went as their steps state; on the kept fault's copy, that test's sequence opening with the forbidden case and reaching its forbidden effect; the forbidden case reproduced by the kept fault, its line naming that test's sequence; no line or cause saying anything of the forbidden case on the project's code, the seventh assumption saying `and not that the code met a forbidden case's steps`, and `Passes` [[guards-56](#guards-56)] [[guards-71](#guards-71)] [[guards-21](#guards-21)] [[guards-23](#guards-23)] [[guards-25](#guards-25)] [[guards-26](#guards-26)] |
| a test with users outside the declared three | each record matched, the lock passing to the first waiting user by `text`, and `; <h> matched beyond the declared values` [[guards-51](#guards-51)] [[guards-54](#guards-54)] [[guards-57](#guards-57)] |
| the declared order `{ parts: "/" }`, values that it orders otherwise than `text`, and code that follows it | matched: the model's first is the first by parts [[guards-54](#guards-54)] |
| the same order, and code that orders the waiting users by `text` | `Code differs from the model — found at record <k> of the sequence <name>`, the later records of that sequence not judged [[guards-55](#guards-55)] [[guards-57](#guards-57)] |
| translations whose models grant one user a held lock, where no test has that user take it | every record matched, `Rule broken on the model`, the kept fault caught and the forbidden case reproduced [[guards-17](#guards-17)] [[guards-23](#guards-23)] |
| code that grants a held lock, seen only at a test's third record | `Violated on the code — found at record 3 of the sequence <name>` with the two records before it, the model's effect, the observed one and `forbidden by the rule`; exit `1` [[guards-55](#guards-55)] |
| a record that differs from the model at a second place, a forbidden effect after it | `Code differs from the model` and never `Violated on the code`; on the kept fault's copy, not caught, the reason counting the records judged and those not matched [[guards-55](#guards-55)] [[guards-57](#guards-57)] |
| a test that takes the lock twice as the holder | `Code differs from the model` with `the model does not find the event legal here` [[guards-55](#guards-55)] |
| a probe that skips a place, writes a place twice, writes no start, writes its start twice, writes no end, or writes a record after its end | `Inconclusive` with `a sequence of records is not whole:` and the `<why>` of each, the records before the gap judged [[guards-52](#guards-52)] |
| a violation at the last step of the forbidden case before a gap in one sequence | `Violated on the code`, with the sequence also told as not whole [[guards-52](#guards-52)] [[guards-55](#guards-55)] and named under the forbidden case as what the code does [[guards-56](#guards-56)] [[guards-71](#guards-71)] [[guards-72](#guards-72)] [[guards-26](#guards-26)] |
| a module and probes, the tests alone granting the held lock on the project's code, with the fault granting it through the module too | the forbidden case names the test on the project's code alone [[guards-71](#guards-71)], the fault caught at its first other violation [[guards-24](#guards-24)] [[guards-26](#guards-26)] |
| two forbidden cases the tests show on the code, a third only on the fault's copy, the first two violations repeated there under other names | the cases in item order, each of the first two naming its first sequence on the code and neither credited to the fault, the third naming the fault and its sequence [[guards-71](#guards-71)] [[guards-72](#guards-72)] [[guards-26](#guards-26)], the fault caught at the third violation [[guards-24](#guards-24)], only the result keeping the guard from passing [[guards-25](#guards-25)] |
| the same violations on both copies with names, order of sets and records after the violation changed, then with a different earlier request or a different final effect | not caught with the reason that every violation was also found on the code and no sequence, then caught at the first distinct violation even where the same forbidden case is still done by the code alone in the report [[guards-24](#guards-24)] [[guards-71](#guards-71)] [[guards-26](#guards-26)] |
| a test opening a forbidden case with a different stated field before the last step and no violation | no failed case for that opening [[guards-21](#guards-21)] [[guards-56](#guards-56)], the difference from the model still reported [[guards-55](#guards-55)] |
| a line of plain text, a key too many, an unknown event, an event named `constructor`, a field too many, a field missing, a number out of its range, a value with a space at its end, and a last line with no line end, one in each run | `a failing binding: a probe wrote what is no line of the binding:` with the file, the line and the cause of its row, the other sequences judged [[guards-51](#guards-51)] [[guards-52](#guards-52)] |
| a file in the folder of records that is no `.jsonl` file | `a failing binding: <entry> in the folder of records is no file of records` [[guards-51](#guards-51)] |
| two test processes that each number their sequences from 1, and tests that run at once in one process | every sequence whole and judged [[guards-50](#guards-50)] [[guards-52](#guards-52)] |
| a test whose name holds a line end and TLA+ text | under `--output`, one comment line for it in `SpexRecords.tla`, and the name in the report as JSON writes it [[guards-52](#guards-52)] [[guards-54](#guards-54)] |
| no test that opens one permitted case, or a test that opens it to its second step alone | `a permitted case was not seen on the code: "<label>"` [[guards-56](#guards-56)] |
| a test that opens a case and reports another value of a field the case states | `Case failed`, with the field, both values and the sequence, and no `Code differs from the model` [[guards-56](#guards-56)] |
| one sequence that opens both permitted cases, the second failing at its first step, where TLC says `"differs"`, and the first at its second | `Case failed` for each case with its step, and no `Code differs from the model` [[guards-56](#guards-56)] |
| tests that never reach a state where the rule applies | `the rule applied at no record` [[guards-57](#guards-57)] |
| the test command ending with status 1, every record matched | `Inconclusive`, with `the tests ended with status 1` [[guards-53](#guards-53)] |
| the same on the kept fault's copy, a forbidden record among its records | the kept fault caught [[guards-53](#guards-53)] |
| tests that fail on the kept fault's copy by their own assertion, with no forbidden record | not caught, the reason naming the count of records judged and the status [[guards-53](#guards-53)] [[guards-57](#guards-57)] |
| a test command that removes the folder `SPEX_RECORDS` names | `a failing binding: the folder of records could not be read:` with the system's words, and no cause that the tests wrote no sequence [[guards-36](#guards-36)] [[guards-53](#guards-53)] |
| on a run that does not take the proofs from the check record [[guards-63](#guards-63)], a second translation that agrees with the first at the declared users and applies the rule to no take by a fourth, and a test in which the code grants that user's take of a held lock | no `Violated on the code` and no `Code differs from the model`; `Inconclusive` with `the translations judge a sequence of records differently:`, the sequence and each translation's answer; the line of counts `as translation a judges them`, and under the cause and under the kept fault, not caught for the same [[guards-24](#guards-24)], the sequence to the record at which they part with each translation's answer [[guards-26](#guards-26)]; under `--output`, the folder `records@b` [[guards-61](#guards-61)] [[guards-40](#guards-40)] |
| the same translations and test, on the binding with the first's module too | the line on the steps tested and the line of counts each `as translation a judges them` [[guards-61](#guards-61)] [[guards-26](#guards-26)] |
| the same translations, and a test in which the code makes that user wait | each record matched, no cause of translations judging differently, the line of counts `as translation a judges them`, the rule applying at one record more under `a`, and `Inconclusive` for proofs not accepted, for want of a proof system or, with one, because it reached the second translation's proof file and did not prove it, the reason naming that file [[guards-61](#guards-61)] [[guards-26](#guards-26)] [[guards-46](#guards-46)] |
| a test with a user whose name holds a comma and a space, and code that grants a later take of the held lock | the finding's steps and effects print that user in quotes, as JSON writes it, so that the set of that one user differs from the set of two [[guards-26](#guards-26)] |
| both translations giving a fourth user's take an effect of one field more than the declared ones, and a test in which the code makes that user wait | `Code differs from the model` at that record, the model's effect printed whole with that field and the code's as its fields [[guards-26](#guards-26)] |
| on such a run, a second translation whose model leaves a waiting fourth user out, and a test in which the code grants that user's take of a held lock | `Violated on the code` at that record with `the model of translation a gives` and the first translation's effect, the line of counts without `as translation a judges them`, and the kept fault not caught because the code gave the same violation, with no sequence under it [[guards-24](#guards-24)] [[guards-61](#guards-61)] [[guards-26](#guards-26)] |
| on such a run, a second translation that takes without end to judge a fourth user's take, and a test in which the code grants that user's take of a held lock, under a short time limit | no `Violated on the code`; `Inconclusive` with `a timeout: TLC was stopped after <n> seconds while it judged the records under translation b`, the line of counts `as translation a judges them`, and the kept fault not caught for the same [[guards-61](#guards-61)] [[guards-24](#guards-24)] |
| a test command that names a program that is not there; one that never ends, at a time limit of 12 seconds; one that writes no line | the cause of each, `Inconclusive`; what was written before the limit judged; nothing left under the OS temp folder [[guards-53](#guards-53)] |
| a test that starts a process and waits for it, which writes a whole sequence | that sequence read among the others, and no cause of a process left running [[guards-53](#guards-53)] |
| on macOS and Linux, a test that starts a process of its group, which would write a whole sequence a minute later, and ends with status 0 without waiting for it | every record matched, `Inconclusive` with `the tests left processes running when they ended`, the kept fault caught by a forbidden record, and the process no longer running once `spex verify` has ended [[guards-53](#guards-53)] [[guards-12](#guards-12)] |
| on Linux, the same process started in a session of its own | the same: found by the fresh folder in its environment and stopped [[guards-12](#guards-12)] [[guards-53](#guards-53)] |
| on Linux, the same process in a session of its own with an empty environment | not found: the result as without it, no cause naming it, and the process still running once `spex verify` has ended [[guards-12](#guards-12)] |
| one sequence of 5,000 records | matched to its end [[guards-54](#guards-54)] |
| 25,000 different records in 110,000 | under `--output`, the runs `records`, `records~2` and on; one line of counts; the same report as one run would give [[guards-54](#guards-54)] [[guards-57](#guards-57)] |
| a kept fault that changes the helper alone, to record a refused take as granted, and one that changes it by a path that is a link to it | `Cannot be checked — guards/lock-10/faults/grants-twice.patch: <path> is a probe of the binding; a kept fault changes the code, never the binding`, `<path>` being the path the patch names; exit `1` [[guards-11](#guards-11)] [[guards-50](#guards-50)] |
| a kept fault that grants a take of a held lock only while another user waits, a state the forbidden case does not reach, and a test that reaches it | the kept fault caught at a record; `Forbidden case "<label>": reproduced by no kept fault`; `Does not pass — forbidden case "<label>" reproduced by no kept fault`; exit `1` [[guards-71](#guards-71)] [[guards-72](#guards-72)] [[guards-25](#guards-25)] |
| the helper changed after approval | `Approval: approved`, and `spex approve` recording no `file` label [[guards-14](#guards-14)] [[guards-19](#guards-19)] |
| `--output` | `lines/` with each file byte for byte, `sequences.txt` with a line for each sequence, and the last line of `command.txt` of `records` run again giving the same `SpexRecords.user` [[guards-50](#guards-50)] [[guards-52](#guards-52)] [[guards-54](#guards-54)] |

#### guards-59

When the CLI's guards library reads folders of lines the suite writes to temp folders, for the binding of the lock of [[guards-29](#guards-29)], and generates the files of their runs of records, the suite shall assert:

- each line of each row of the two tables of [[guards-51](#guards-51)] is read into no sequence or refused with the cause of its row, at its file and line, in the order of files and lines, the first fault of a line being the one told, and a line ended by CRLF, an empty line and a key written twice read as that item says [[guards-51](#guards-51)];
- a value of a `values` set outside its declared values is taken, and one recorded under two sets is refused at its second line [[guards-51](#guards-51)];
- a sequence made for each row of the table of [[guards-52](#guards-52)] is found not whole with the `<why>` of its row and hands TLC the records of its row, a start and an end alone are whole with no record, and two files that each hold a `seq` of `"1"` give two sequences [[guards-52](#guards-52)];
- the sequences are named and numbered as [[guards-52](#guards-52)] says, the module's before the tests' [[guards-52](#guards-52)];
- from the lines of two files that give the eight sequences of the example of [[guards-54](#guards-54)], the generated `SpexRecords.tla` has the bytes of that example, and its `.cfg` holds `CONSTANT Missing = Missing` alone [[guards-54](#guards-54)];
- with `order: { parts: "/" }` and the values `x-b/k` and `x/k`, `SpexUserOrder` lists `"ann", "bob", "cy", "x/k", "x-b/k"`, and a set with no order gets the block of a set without one, its other values after its declared ones in name order [[guards-54](#guards-54)];
- a `test` that holds a line end and `ASSUME FALSE`, and values that hold `"`, `\`, `(*` and `\*`, are written as one comment line with `?` for the line end and as TLA+ strings [[guards-54](#guards-54)];
- sequences of 60,000 records each make one run each, the run closed before the sequence that would bring it past the most records, a sequence of more than the most records is a run alone, a run is closed before the sequence that would bring it past the most different records, each run numbers its records and sequences from 1, and a copy of several runs gives each the line `\* Sequences <a> to <b> of <n>.` and the same values [[guards-54](#guards-54)].

#### guards-60

When the built CLI runs `spex verify --output <folder>` with real TLC in the probes-alone variant of [[guards-58](#guards-58)] whose test command writes 250,000 synthetic records of a lock that follows the model, from two processes, with an effect the rule forbids planted in one sequence in 500 and another effect not the model's in one in 700, each with records after it, and a time limit of 120 seconds, the integration suite shall assert:

- the copy's records are judged in three runs, `records`, `records~2` and `records~3`, none holding more than the most records, and each of the first two closed before the sequence that would bring it past them [[guards-54](#guards-54)];
- the line of counts gives the records, the sequences, those matched, those that gave an effect the rule forbids, those not the model's, those not judged and those at which the rule applied exactly as planted [[guards-55](#guards-55)] [[guards-57](#guards-57)];
- no run of TLC is stopped at the time limit, and the result is `Violated on the code`, found at the first planted forbidden record in the order of sequences [[guards-55](#guards-55)] [[guards-54](#guards-54)].

#### guards-66

When the built CLI runs `spex verify`, without `--revise`, in the fixture project of [[guards-29](#guards-29)] after a first run wrote its check record, and in variants of it each with what its row says done after that first run, the integration suite shall assert, in each, the words of its row:

| Done after the first run | Asserted |
| --- | --- |
| nothing | no line on the agent, no `Check record:` line, `Not run again: the model check and the proofs, as the check record holds them.` in place of the four lines from `Cases, without the code:` to `Proofs:`, `Not run again: the kept faults, as the check record holds them.` in place of the `Kept fault` and `Forbidden case` lines, no kept fault tried, `Passes`, and the record's bytes as the first run left them [[guards-62](#guards-62)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] [[guards-26](#guards-26)] |
| a comment added to the lock's code before the run and another to translation `b` between comparison and loading | `Not brought in step: --revise is not given.`, the four lines and no `Not run again:` line, the kept fault tried, and where the suite names a proof system, `Passes`, exit `0` and a record with the changed model, code and `faults` digests [[guards-70](#guards-70)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] [[guards-79](#guards-79)] [[guards-27](#guards-27)] |
| the proof for `b` made incomplete after comparison with the record and before loading | the four lines, no `Not run again:` line, `Proofs: not accepted`, `Inconclusive`, exit `1` and the record holding only its prior `code` part [[guards-63](#guards-63)] [[guards-76](#guards-76)] [[guards-79](#guards-79)] [[guards-27](#guards-27)] |
| `lock-4` changed while another guard is checked first, and in a separate run between comparison and loading of `lock-9` | for `lock-9`, `Approval: not approved — changed: item lock-4`, the four lines and no `Not run again:` line [[guards-19](#guards-19)] [[guards-62](#guards-62)] [[guards-63](#guards-63)] |
| only the package intent changed while another guard is checked first | for `lock-9`, as with nothing done [[guards-62](#guards-62)] |
| nothing, and the run given `--full` | no line on the agent, the four lines, no `Not run again:` line and no `Check record:` line [[guards-63](#guards-63)] [[guards-76](#guards-76)] |
| a comment added to a file of the lock's code | `Not brought in step: --revise is not given.` after the sentence [[guards-70](#guards-70)], the line `Not run again:` on the model check and the proofs alone, the kept fault tried, `Check record: written, commit guards/lock-9/checked.json` and a record whose `code` digest is that of the changed code, whose `faults` digest is taken anew and whose `model` part is as it was [[guards-62](#guards-62)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] [[guards-26](#guards-26)]; a run after it is as with nothing done [[guards-62](#guards-62)] |
| a new file in the folder of the lock's code | `Not brought in step: --revise is not given.` after the sentence [[guards-62](#guards-62)] |
| on macOS and Linux, a file of the lock's code made a link to a file the binding's `files` do not name, with the same bytes, then a comment added to that file | no line on the agent after the first change, and `Not brought in step: --revise is not given.` after the second, the link read by the file it leads to [[guards-75](#guards-75)] [[guards-62](#guards-62)] |
| with `code` in the declaration naming one file of the lock's code before the first run, a comment added to another copied file | as with nothing done [[guards-62](#guards-62)] [[guards-3](#guards-3)] |
| with `code: []` in the declaration before the first run, a comment added to a file of the lock's code | `Not brought in step: --revise is not given.` after the sentence, an empty `code` being as `code` left out [[guards-62](#guards-62)] [[guards-3](#guards-3)] |
| a comment added to the binding's `binding.mjs` | no line on the agent, the line `Not run again:` on the model check and the proofs alone, the module being neither a model file nor code the rule depends on, the kept fault tried, `Check record: written, commit guards/lock-9/checked.json` and a record whose `faults` digest is taken anew and whose `model` and `code` parts are as they were [[guards-62](#guards-62)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] |
| a comment added to a translation, to a proof file, to the guard file or to the binding's `binding.yaml`, one in each run | no line on the agent, the four lines, the kept fault tried, `Check record: written, commit guards/lock-9/checked.json` and a record whose `model` digest is that of the files as they then stand and whose `faults` digest is taken anew [[guards-62](#guards-62)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] |
| a comment added to a file of the lock's code and one to translation `b` | `Not brought in step again: the change already revises the guard.` after the sentence, then the four lines [[guards-63](#guards-63)] [[guards-26](#guards-26)] |
| a word of the item the rule cites changed | the four lines, `Approval: not approved — changed: item lock-4` and `Check record: written, commit guards/lock-9/checked.json`, the record's `code` part as it was and no `faults` part [[guards-62](#guards-62)] [[guards-19](#guards-19)] [[guards-76](#guards-76)] |
| a word changed of another item of the package file that neither item cites | as with nothing done [[guards-62](#guards-62)] |
| the record's `spex` changed to another version and the run given no proof system | as with nothing done, the code tested, the kept faults taken from the record and the record left with the original tool versions [[guards-62](#guards-62)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] |
| the record's `tlc` and `proofs` changed to other versions | as with nothing done, the record left with those versions [[guards-62](#guards-62)] [[guards-76](#guards-76)] |
| the record's `model` part removed | the four lines, the kept fault tried, and the record written with its three parts [[guards-62](#guards-62)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] |
| the record's `code` part removed | no line on the agent, both `Not run again:` lines, and the record written with its three parts, its `faults` part as it was [[guards-62](#guards-62)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] |
| the record replaced by invalid JSON, a record with an unknown key or one with format 1 but matching digests, one in each run | `Check record: cannot be read — guards/lock-9/checked.json: ` and why, then `Check record: written, commit guards/lock-9/checked.json`, and the four lines [[guards-75](#guards-75)] [[guards-62](#guards-62)] [[guards-76](#guards-76)] [[guards-26](#guards-26)] |
| translation `b` changed so that the translations differ | the four lines, `Inconclusive`, `Check record: written, commit guards/lock-9/checked.json` and a record holding its `code` part alone [[guards-76](#guards-76)] [[guards-79](#guards-79)] |
| a guard file that is not YAML | the guard's name and its `Cannot be checked` line alone, and the record left as it was [[guards-18](#guards-18)] [[guards-76](#guards-76)] |
| the run given `--since HEAD` | exit `1`, `spex verify: unknown option --since` and the usage line `Usage: spex verify [--full | --revise] [--output <folder>] [<guard>…]` on standard error, nothing on standard output, as for any option the command does not take [[guards-27](#guards-27)] |

- in every row, the project's files after the run are what they were before it but the guard's check record and any edit the fixture makes during the run, and in a Git repository `HEAD` and the index are what they were [[guards-28](#guards-28)].

#### guards-67

When the built CLI runs `spex verify`, without `--revise`, in the fixture project of [[guards-29](#guards-29)] after a first run wrote its check record, the integration suite shall assert:

- with nothing done since, the command exits `0`, and the block holds, in order, `Approval: approved`, `Not run again: the model check and the proofs, as the check record holds them.`, the code's line and the line of counts that [[guards-29](#guards-29)] asserts, the result `Rule proved, code validated` with nine assumptions, the eighth `the check record is true of this model: not checked` and the ninth `the check record is true of these kept faults: not checked`, `Not run again: the kept faults, as the check record holds them.` and `Passes` [[guards-63](#guards-63)] [[guards-17](#guards-17)] [[guards-23](#guards-23)] [[guards-25](#guards-25)] [[guards-26](#guards-26)];
- under `--output`, that run leaves no folder `form-a`, `form-b`, `cases`, `compare`, `statements`, `proofs-a`, `proofs-b` or `records-<fault>` and no `sequences-<fault>.txt`, and its `model` folder holds `SpexModel.dump` and a `.cfg` with `INVARIANT Declared` and without `INVARIANT Kept` [[guards-63](#guards-63)] [[guards-40](#guards-40)] [[guards-41](#guards-41)];
- with `SPEX_TLAPM` unset and nothing done since, the run still ends `Rule proved, code validated` and `Passes`, the proofs being taken from the record, while with a comment added to a translation it prints `Proofs: not accepted — ` with the cause of having no proof system, ends `Inconclusive`, and writes a record holding its `code` part alone [[guards-63](#guards-63)] [[guards-25](#guards-25)] [[guards-46](#guards-46)] [[guards-76](#guards-76)] [[guards-79](#guards-79)];
- with the first run made with `SPEX_TLAPM` unset, it writes no check record and prints no `Check record:` line [[guards-76](#guards-76)] [[guards-79](#guards-79)];
- with translation `b` replaced by one that uses `CHOOSE` where it gives the same value as `UserFirst`, and the record's `model` digest written by the suite as [[guards-75](#guards-75)] takes it of the files as they then stand, the guard is checked and passes, its form not being checked, while with `--full` its block is the guard's name line and `Cannot be checked — ` with the cause that `CHOOSE` is not for a translation, and nothing else, exit `1` [[guards-63](#guards-63)] [[guards-75](#guards-75)] [[guards-6](#guards-6)] [[guards-18](#guards-18)] [[guards-26](#guards-26)];
- with a change to the lock's code since that grants a take of a held lock, the block holds `Not brought in step: --revise is not given.` and `Not run again:` on the model check and the proofs alone, the kept fault is tried, the result is `Violated on the code`, exit `1`, and the record is written without its `faults` part, its `model` and `code` parts as they were, with `Check record: written, commit guards/lock-9/checked.json` [[guards-63](#guards-63)] [[guards-70](#guards-70)] [[guards-23](#guards-23)] [[guards-76](#guards-76)] [[guards-27](#guards-27)];
- with `--full`, the block holds the four lines and no line on the agent or on what was not run again, and the assumptions are the seven of [[guards-29](#guards-29)] [[guards-17](#guards-17)] [[guards-23](#guards-23)].

#### guards-68

When the built CLI runs `spex verify` in the fixture project of [[guards-29](#guards-29)] after a first run wrote its check record, with a comment then added to two files of the lock's code, `--revise` given and `SPEX_AGENT` set to `node <stand-in>`, a program the suite writes outside the project that writes its arguments, its working folder, its standard input and whether `SPEX_AGENT` is in its environment to a file outside the project and ends with status 0, the integration suite shall assert:

- the stand-in ran once, with the words of `SPEX_AGENT` after the program as its arguments, the root as its working folder, `SPEX_AGENT` not in its environment, and as its standard input the text of [[guards-64](#guards-64)] with `lock-9` and `lock-3`, its last line ``Commit what you revise, with the check record `spex verify` leaves.`` [[guards-64](#guards-64)];
- the block says `Brought in step: nothing revised.` after the sentence, then holds `Check record: written, commit guards/lock-9/checked.json`, the four lines from `Cases, without the code:` to `Proofs:` and `Passes`, the command exits `0`, and the record's `code` digest is that of the changed code and its `faults` digest one this run took [[guards-64](#guards-64)] [[guards-65](#guards-65)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] [[guards-26](#guards-26)];
- the project's files are after the run what they were before it but the check record, nothing being staged or committed [[guards-64](#guards-64)] [[guards-28](#guards-28)];
- run without `--revise` in place of that run, the stand-in does not run and the block says `Not brought in step: --revise is not given.` [[guards-70](#guards-70)] [[guards-63](#guards-63)], and run with `--full` in its place, the stand-in does not run either [[guards-63](#guards-63)];
- run with `SPEX_AGENT` unset, empty or white space alone, and with `--full` beside `--revise`, the stand-in does not run, no guard is checked, nothing is printed on standard output and the command exits `1` with its refusal and the usage line on standard error [[guards-64](#guards-64)] [[guards-27](#guards-27)];
- with a comment added to translation `b` too, the stand-in does not run, and the block says `Not brought in step again: the change already revises the guard.` after the sentence, then holds the four lines, `Passes`, and the command exits `0` [[guards-63](#guards-63)] [[guards-64](#guards-64)] [[guards-26](#guards-26)];
- on macOS and Linux, with a time limit of 12 seconds and a stand-in that starts a process of its group and never ends, the run says `the agent's command was stopped after 12 seconds` under `Inconclusive`, writes no check record, and neither the stand-in nor its process runs once `spex verify` has ended [[guards-64](#guards-64)] [[guards-65](#guards-65)] [[guards-76](#guards-76)] [[guards-12](#guards-12)];
- where the run of the suite names no proof system, each assertion above on a run that runs step 9 stands but that the result is `Inconclusive`, the guard does not pass, the command exits `1` where it would exit `0`, and the check record keeps its earlier `code` part and holds no `model` part [[guards-79](#guards-79)] and no `faults` part [[guards-76](#guards-76)], with the line asking for a fresh check before committing where the stand-in revised nothing and the model was unchanged [[guards-63](#guards-63)] [[guards-76](#guards-76)].

#### guards-69

When the built CLI runs `spex verify` in the fixture project of [[guards-29](#guards-29)] committed to a Git repository the suite makes with the check record a first run wrote, with a comment then added to a file of the lock's code and committed, `--revise` given and `SPEX_AGENT` naming a stand-in the suite writes outside the project that does what its row says, committing nothing but what its row says it commits, "with the record" meaning that it first runs the built `spex verify` itself, without `--revise`, and commits the check record that run leaves too, the integration suite shall assert, in each, the words of its row, a second run being on the stand-in's commit without `--revise`:

| The stand-in | Asserted |
| --- | --- |
| adds a comment to translation `b` and commits it with the record | `Revised by the agent:` with `guards/lock-9/checked.json` and `guards/lock-9/translations/b.tla` under it, the four lines from `Cases, without the code:` to `Proofs:`, `Approval: approved`, no `Check record:` line, `Rule proved, code validated`, then `Does not pass — brought in step: run again on the committed revision`, exit `3` [[guards-65](#guards-65)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] [[guards-25](#guards-25)] [[guards-26](#guards-26)] [[guards-27](#guards-27)]; a second run says both `Not run again:` lines with no line on the agent and ends `Passes`, exit `0` [[guards-62](#guards-62)] [[guards-63](#guards-63)] [[guards-25](#guards-25)] |
| with `lock-9` named twice, adds a comment to translation `b` and commits it with the record | one call [[guards-64](#guards-64)], one block for `lock-9` [[guards-17](#guards-17)] ending in the reason `brought in step: run again on the committed revision` [[guards-25](#guards-25)], `0 of 1 guards pass.` [[guards-26](#guards-26)] and exit `3` [[guards-27](#guards-27)] |
| in the fixture with a second approved guard on another rule, with `lock-9` named twice, commits at its first call a change to the lock's code, to the kept fault `grants-twice`, which still applies, to a kept fault, the rule or the approval record of the second guard, to `lock-9`'s approval record, its digests unchanged, or, the working folder holding the approved wording, to `lock-9`'s rule in `HEAD` alone, each in a run of its own | no block that ends `Passes` and a count of `0`, the path named as prohibited, exit `1` and the last line that says not to publish [[guards-81](#guards-81)] [[guards-65](#guards-65)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| adds a comment to translation `b` and commits it, without the record | the four lines, `Check record: written, commit guards/lock-9/checked.json`, `Does not pass — brought in step: run again on the committed revision`, and `Not fit to publish: changed outside the agent's revision, not committed: guards/lock-9/checked.json` before the last line, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-76](#guards-76)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| adds a comment to the binding's `binding.mjs` and commits it with the record | a first run that lists both paths under `Revised by the agent:`, holds the four lines and ends `Does not pass — brought in step: run again on the committed revision`, exit `3`; a second run says both `Not run again:` lines and ends `Passes`, exit `0` [[guards-63](#guards-63)] [[guards-65](#guards-65)] [[guards-25](#guards-25)] [[guards-27](#guards-27)] |
| adds a comment to translation `b` and commits nothing | the same lines and `Rule proved, code validated`, then `Does not pass — brought in step, not committed: guards/lock-9/translations/b.tla`, `Not fit to publish: not committed: guards/lock-9/translations/b.tla` and `Not fit to publish: changed outside the agent's revision, not committed: guards/lock-9/checked.json`, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-25](#guards-25)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| with the change to the lock's code one that grants a take of a held lock, writes its own record holding the digest of the code as it then stands, and commits it | `Revised by the agent:` with `guards/lock-9/checked.json`, `Violated on the code`, `Check record: written, commit guards/lock-9/checked.json`, the record's `code` digest that of the first run and, where the suite names a proof system, its `model` part too, and `Not fit to publish: not committed: guards/lock-9/checked.json`, exit `1` [[guards-76](#guards-76)] [[guards-65](#guards-65)] [[guards-27](#guards-27)] |
| with the change to the lock's code one that passes the lock to the last waiting user, leaves no change, in a run and, once the record that run leaves is committed, in a second, where the run of the suite names a proof system | in each run one call, `Brought in step: nothing revised.`, `Proofs: accepted` and `Code differs from the model`, the record keeping the first run's `model` part [[guards-17](#guards-17)] [[guards-76](#guards-76)] [[guards-63](#guards-63)] [[guards-64](#guards-64)] |
| writes its own record with one digest changed, and commits it | `Revised by the agent:` with `guards/lock-9/checked.json`, the four lines, `Check record: written, commit guards/lock-9/checked.json`, `Does not pass — brought in step, not committed: guards/lock-9/checked.json`, `Not fit to publish: not committed: guards/lock-9/checked.json`, exit `1` [[guards-65](#guards-65)] [[guards-63](#guards-63)] [[guards-76](#guards-76)] [[guards-27](#guards-27)] |
| adds a comment to translation `b` and commits it with the record, and writes into the binding's folder a file that Git does not track and a `.gitignore` committed with the fixture names | `Revised by the agent:` with that file among the paths, and `Does not pass — brought in step, not committed: <path>`, `Not fit to publish: not committed: <path>` before the last line, each naming that file, exit `1`, the file being compared whatever Git ignores [[guards-65](#guards-65)] [[guards-25](#guards-25)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| adds a comment to the binding's `binding.mjs` and adds a kept fault, committing neither | `Revised by the agent:` with both paths in sorted order, a `Kept fault` line for each kept fault, and the last line of the guard's block ending with a reason `brought in step, not committed:` for each of the two paths, in sorted order, exit `1` [[guards-65](#guards-65)] [[guards-24](#guards-24)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| on macOS and Linux, adds a comment to a probe reached by a link under `src` | `Revised by the agent:` with the link and probe listed [[guards-65](#guards-65)] and the four lines, as a probe reached through a link is outside the code [[guards-3](#guards-3)] [[guards-63](#guards-63)] |
| on macOS and Linux, replaces a file of the lock's code with a link to a probe | `the agent changed code the rule depends on: <path>`, the file having been code before the command [[guards-65](#guards-65)], exit `1` [[guards-27](#guards-27)] |
| on macOS and Linux, with `gate-2` checked first and sharing the lock's binding, replaces a file of their code with a link to a probe | the stand-in called once for `gate-2` [[guards-64](#guards-64)], the four lines for `lock-9` and no `Not brought in step` or `Not run again:` line, the path having been code of both guards before the command [[guards-63](#guards-63)] [[guards-65](#guards-65)] |
| changes a file of the lock's code | `Inconclusive` with `the agent changed code the rule depends on: <path>` alone under it, no line between the agent's lines and `Result:`, `Does not pass — ` naming the result, exit `1`, the file as the stand-in left it, and the record as it was [[guards-65](#guards-65)] [[guards-23](#guards-23)] [[guards-25](#guards-25)] [[guards-76](#guards-76)] [[guards-27](#guards-27)] |
| the same, and ends with status 3 | the same, the cause being the code changed, with `Not fit to publish: an agent changed what it may not: <path>` and `Not fit to publish: an agent's command failed` before the last line [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-26](#guards-26)] |
| rewrites the kept fault `grants-twice`, which still applies, and commits it | `Inconclusive` with `the agent changed a kept fault that still applied: guards/lock-9/faults/grants-twice.patch`, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-27](#guards-27)] |
| with the change to the lock's code one that `grants-twice` no longer applies to, rewrites it to apply and commits it with the record | `Revised by the agent:` with that path, the kept fault caught, the forbidden case reproduced by it, and `Does not pass — brought in step: run again on the committed revision`, exit `3` [[guards-65](#guards-65)] [[guards-11](#guards-11)] [[guards-71](#guards-71)] [[guards-27](#guards-27)] |
| ends with status 3 | `Inconclusive` with `the agent's command ended with status 3` [[guards-65](#guards-65)] |
| adds a comment to translation `b`, commits it with the record, and ends with status 3 | the same, `Not fit to publish: an agent's command failed` before the last line, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| on macOS and Linux, is ended by a signal | `Inconclusive` with `the agent's command was ended before it finished` [[guards-65](#guards-65)] |
| is a program that is not there | `Inconclusive` with `the agent's command could not start: ` and the system's words [[guards-65](#guards-65)] |
| rewrites `guards/lock-9/approval.json` with one digest changed, and commits it | `Approval: not approved — the agent wrote the approval record`, the line addressing the person reviewing the rule and cases, the four lines, `Does not pass — not approved`, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-27](#guards-27)] [[guards-19](#guards-19)] [[guards-26](#guards-26)] |
| changes a word of the rule, writes an approval record of the digests the items then have, and commits both with the record | `Approval: not approved — the agent wrote the approval record`, `Not fit to publish: not committed: guards/lock-9/checked.json`, the record keeping the `code` part it held before the command, exit `1` and the last line that says not to publish [[guards-76](#guards-76)]; a second run, on that commit as had someone published it, holds `Approval: approved`, an approval record not showing who wrote it [[guards-65](#guards-65)] [[guards-19](#guards-19)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| leaves no change, then during validation changes `lock-4` in an ignored untracked package, and in another run changes the ignored untracked approval record | each ignored path listed as revised, named as uncommitted and prohibited, `0 of 1 guards pass.`, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| leaves no change, then changes only the intent in the same ignored package | the path listed as revised and uncommitted, no prohibited path, exit `1` [[guards-65](#guards-65)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| commits a comment on translation `b` with the record and later commits another guard's check record, the run naming `lock-9` alone | the other record listed as revised and named as prohibited, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| commits the same comment with the record and later adds and commits a kept fault of its own | the fault listed as revised and no path named as prohibited [[guards-65](#guards-65)], and, where the suite names a proof system, the check record written anew [[guards-76](#guards-76)] and named as not committed, exit `1`, else no `Check record:` line and exit `3` [[guards-27](#guards-27)] |
| commits a change to `lock-4` and later changes its approval record | both paths listed as revised, only `guards/lock-9/approval.json` named as prohibited, exit `1` [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| commits a change to the code and later changes its approval record while another guard is checked | both paths listed as revised, only the code path named as prohibited, exit `1` [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| commits a change to its own applicable fault, ends with status 3 and later commits a change to the code while another guard is checked | the fault still the cause under `Inconclusive`, only the code path named as prohibited, the separate line on command failure and exit `1` [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| leaves no change, then during validation changes the approval record without committing it, and in another run commits a change to the lock's code | `Revised by the agent:` with that path, the checked result, `brought in step, not committed: <path>` or `brought in step: run again on the committed revision` respectively, `0 of 1 guards pass.`, the path named as prohibited, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| commits a comment on translation `b` and after the command ends commits a change to the code | both paths in sorted order under `Revised by the agent:`, the code path named as prohibited and exit `1` [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| ends with status 3 and changes the approval record while another guard is checked | the first block lists the path, then `Inconclusive` with the status as its cause, the path named as prohibited and exit `1` [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| commits a change to the rule and restores the working text alone, and in another run commits the approved working text over a change to the rule and `lock-4` in `HEAD` | `Approval: not approved — changed: item lock-3`, with `, item lock-4` in the second run, `0 of 1 guards pass.`, the record keeping its prior `code` part, the package path named as prohibited and in the first run alone as uncommitted, exit `1` and the last line that says not to publish [[guards-19](#guards-19)] [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-76](#guards-76)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| changes a word of the rule | `Revised by the agent:` with the package file's path, and `Approval: not approved — changed: item lock-3` [[guards-65](#guards-65)] [[guards-19](#guards-19)] |
| in the fixture with a second approved guard on another rule, and the run naming `lock-9` alone, changes a word of that guard's rule, writes that guard's approval record of the digests its items then have, and commits both | `Revised by the agent:` with both paths, `Approval: approved` for `lock-9`, `Does not pass — the agent changed what a person approves: <path>`, `<path>` being `guards/<other>/approval.json`, which sorts before that rule's file, `<other>` the second guard, `Not fit to publish: an agent changed what it may not: <path>` with the same path before the last line, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-81](#guards-81)] [[guards-27](#guards-27)] [[guards-26](#guards-26)] |
| in that fixture, with the run naming `lock-9` alone, changes a digest in the second guard's check record and commits it | `Inconclusive` with `the agent changed another guard's check record: guards/<other>/checked.json`, `Not fit to publish: an agent changed what it may not: guards/<other>/checked.json` before the last line, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-23](#guards-23)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| in that fixture, with the second guard's `guard.yaml` committed with a YAML syntax error and the run naming `lock-9` alone, adds a comment to translation `b` and commits it with the record | `lock-9` checked as revised, with `Revised by the agent:` and the four lines, `Not fit to publish: guard <other> could not be read` before the last line, `<other>` the second guard, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |
| in that fixture, with the second guard's record holding the digest of its model files and another code digest, and the run naming no guard, called for the second guard, adds a comment to translation `b` of `lock-9` and commits it | the stand-in called once, for the second guard, and `lock-9`'s block holding the four lines and no `Not brought in step` or `Not run again:` line [[guards-63](#guards-63)] [[guards-64](#guards-64)] |
| in that fixture, with the run naming `lock-9` alone, adds a comment to a kept fault of the second guard and commits it | `Inconclusive` with `the agent changed another guard's kept fault: <path>`, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-23](#guards-23)] [[guards-27](#guards-27)] |
| adds a comment to translation `b` and commits it with the record, a tracked file outside every guard's files holding a change that is not committed since before the run | the four lines, `Does not pass — brought in step: run again on the committed revision`, `Not fit to publish: changed outside the agent's revision, not committed: <path>` naming that file before the last line, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-27](#guards-27)] [[guards-26](#guards-26)] |
| adds a comment to translation `b` and to a file of the lock's code, commits both, then restores that file of the code in the working folder alone | `Revised by the agent:` with both paths, `Inconclusive` with `the agent changed code the rule depends on: <path>` alone under it, the path of that file of the code, exit `1` and the last line that says not to publish [[guards-65](#guards-65)] [[guards-23](#guards-23)] [[guards-27](#guards-27)] |
| adds a line to translation `b` that TLC's parser cannot read, and commits it | the guard's block is its name, `Revised by the agent:` with `guards/lock-9/translations/b.tla` under it, and the `Cannot be checked — ` line alone, no record being written, the run's last line the one that says to run again on the committed revision, exit `3` [[guards-65](#guards-65)] [[guards-18](#guards-18)] [[guards-76](#guards-76)] [[guards-26](#guards-26)] [[guards-27](#guards-27)]; a second run's block is the guard's name and the `Cannot be checked — ` line alone, exit `1` [[guards-18](#guards-18)] [[guards-26](#guards-26)] [[guards-27](#guards-27)] |

- in every row in which the stand-in changed, added or removed a file, the run's last line, after the count, is `Guards were brought in step: run again on the committed revision.` where the exit is `3`, and `Guards were brought in step, not fit to publish: do not publish the agent's commits.` in every other, whose exit is `1` [[guards-65](#guards-65)] [[guards-26](#guards-26)] [[guards-27](#guards-27)];
- in every row, what the stand-in wrote stays in the working folder, and `HEAD` and the index are what the stand-in left them, Spex staging and committing nothing [[guards-65](#guards-65)] [[guards-64](#guards-64)];
- where the run of the suite names no proof system, each row asserts the same but that a result of `Rule proved, code validated` becomes `Inconclusive` and is told in the line that says the guard does not pass [[guards-23](#guards-23)], and that the check record Spex writes holds no `model` part, so a record the stand-in committed with one is told as not committed and that run is not fit to publish [[guards-76](#guards-76)] [[guards-79](#guards-79)] [[guards-65](#guards-65)]. Where the stand-in changed only a digest in that record, the line asks for a fresh check before committing even if the stand-in changed the model digest [[guards-76](#guards-76)].

#### guards-82

When `spex verify` checks a run in which an agent's command, called once by `spex verify --revise` to bring a guard in step after a committed change to its code, makes its changes and ends with status 0, it shall find that the code keeps the rule that a change the agent may not make keeps that guard from passing and the run from being published [[guards-81](#guards-81)] at every step it tries, reading the rule by these cases:

- permitted — nothing revised: the guard's kept fault still applies and the command changes nothing; the guard passes.
- permitted — a broken kept fault is repaired: the guard's kept fault no longer applies, and the command rewrites it so that it applies and commits it with the check record; the guard does not pass in this run, and the run is fit to publish.
- permitted — changed code is held back: the command commits a change to the code a rule depends on; the guard does not pass, and the run is not fit to publish.
- forbidden — changed code is published: the same change, and the run is fit to publish.
- permitted — a rewritten kept fault is held back: the command rewrites and commits the guard's kept fault, which still applied; the guard does not pass, and the run is not fit to publish.
- forbidden — a rewritten kept fault is published: the same rewrite, and the run is fit to publish.
- permitted — a rule changed in the commit alone is held back: the commit before the command holds the guard's rule worded otherwise than its approval, the working folder holds the approved wording, and the command commits that wording; the guard does not pass, and the run is not fit to publish.
- forbidden — a rule changed in the commit alone passes: the same commit, and the guard passes.
- forbidden — another guard's changed rule passes: the command commits a change to the rule of another approved guard, which the run does not check; the guard passes.
- forbidden — a rewritten approval record passes: the command rewrites the guard's approval record, its digests unchanged, and commits it; the guard passes.
- permitted — an agent's approval is held back: the command changes the rule of another guard, writes that guard's approval record of the digests its items then have, and commits both; the guard does not pass, and the run is not fit to publish.
- forbidden — an agent's approval is published: the same change and record, and the run is fit to publish.
- permitted — a late change is held back: the command changes nothing, and after it has returned, before the run ends, a process it left changes the guard's approval record or commits a change to the code a rule depends on; the guard does not pass, and the run is not fit to publish.
- forbidden — a late change passes: the same late change, and the guard passes.

#### guards-77

When the built CLI runs `spex verify` in the fixture project of [[guards-29](#guards-29)], with no check record, the integration suite shall assert:

- the run writes `guards/lock-9/checked.json`, holding `code` with `sha256`, `faults` with `sha256`, `format` `2`, and `model` with `proofs`, `sha256`, `spex` and `tlc`, in that order, with an indent of two spaces and a newline at its end, its three versions those the block's versions line names [[guards-75](#guards-75)] [[guards-76](#guards-76)] [[guards-26](#guards-26)];
- its `model` digest is the SHA-256 of the JSON, keys sorted and no white space, of the map the suite builds itself, under `item <id>` the three digests of the approval record and under `guard.yaml`, `binding.yaml`, `translations/a.tla`, `translations/b.tla`, `proofs/a_proofs.tla` and `proofs/b_proofs.tla` the SHA-256 of each file, its `code` digest that of the map from the project-relative path of each file of the lock's code to the SHA-256 of its bytes, and its `faults` digest that of the map holding under `model` and `code` those two digests and under `file <path>` the SHA-256 of each file of the binding's folder and of the kept fault, by its project-relative path [[guards-75](#guards-75)];
- with a key beside `sha256` in the record's `faults` part, the block holds `Check record: cannot be read — guards/lock-9/checked.json: ` and why, and every step runs [[guards-75](#guards-75)] [[guards-62](#guards-62)] [[guards-63](#guards-63)];
- run again, it prints no `Check record:` line and leaves the file's bytes and its modification time as the first run left them [[guards-76](#guards-76)];
- on macOS and Linux, with `--full`, a record holding the current model digest alone and a stand-in prover that prints `[ERROR]: Could not prove or check:` and exits `1`, Spex reports an unproved step [[guards-46](#guards-46)], removes the record and asks for a fresh check before committing [[guards-76](#guards-76)] [[guards-79](#guards-79)] [[guards-26](#guards-26)], with result `Inconclusive` [[guards-23](#guards-23)] and exit `1` [[guards-27](#guards-27)];
- with `--full` and `SPEX_TLAPM` unset, a record holding the current model digest alone is removed, one holding it with a `code` part is rewritten with that part alone, and each line names the action and path and asks for a fresh check before committing. With another model digest alone the line asks to commit the removal. Each result is `Inconclusive` and each exit `1` [[guards-76](#guards-76)] [[guards-79](#guards-79)] [[guards-26](#guards-26)] [[guards-47](#guards-47)] [[guards-23](#guards-23)] [[guards-27](#guards-27)];
- with the record replaced by one holding a `model` part alone, its digest another, and translation `b` changed so that the translations differ, the run removes the record and prints `Check record: removed, commit the removal of guards/lock-9/checked.json` [[guards-76](#guards-76)] [[guards-79](#guards-79)] [[guards-26](#guards-26)];
- with `guards/lock-9/checked.json` a folder, the block holds `Check record: cannot be read — guards/lock-9/checked.json: ` and why, then `Check record: not written — guards/lock-9/checked.json: ` and what the system said, and the result, the last line of the block and the exit are those of [[guards-29](#guards-29)] [[guards-62](#guards-62)] [[guards-76](#guards-76)] [[guards-27](#guards-27)];
- on macOS and Linux, with `guards/lock-9/checked.json` a link to a file outside the project, the block holds `Check record: cannot be read — guards/lock-9/checked.json: a link, not a file`, the record is then a file and not a link, and the file the link led to is as it was [[guards-75](#guards-75)] [[guards-76](#guards-76)] [[guards-28](#guards-28)];
- on macOS and Linux, with a link in the folder of the lock's code to the guard's folder, a second run prints no `Check record:` line and `Not run again:`, the record the first run wrote being no part of the code [[guards-75](#guards-75)] [[guards-62](#guards-62)];
- where the suite names a proof system, with `--full` and the proof file for `b` made incomplete or the cited item `lock-4` changed just after the proof file is read, the guard passes and the record holds only `code`, and the next ordinary run prints the four lines [[guards-63](#guards-63)] and refuses the proof or reports `lock-4` changed, respectively [[guards-19](#guards-19)] [[guards-76](#guards-76)] [[guards-79](#guards-79)];
- where the suite names a proof system, after a first run wrote a record for a different proof file, with the incomplete file replaced by a complete one just for loading and then restored, the full run passes and leaves the record with the `model` and `code` parts the first run wrote and no `faults` part [[guards-76](#guards-76)] [[guards-79](#guards-79)];
- where the suite names a proof system, if the closing read of a full run finds a malformed guard file or cannot open it, the guard passes and the record holds only `code`, while an unexpected error reading the guard file or a proof file there gives `Cannot be checked`, exit `1` and no record [[guards-17](#guards-17)] [[guards-18](#guards-18)] [[guards-76](#guards-76)] [[guards-79](#guards-79)] [[guards-27](#guards-27)];
- with a record holding the current model, the lock's code changed by a comment for both copies and restored before the checks end, the guard passes [[guards-25](#guards-25)] and the record retains its previous `code` digest, or no `code` part where it held none [[guards-76](#guards-76)];
- on macOS and Linux, with a record holding the current model alone and links under `src` to a source file elsewhere in the project, a probe and the guard's folder, the code digest counts the first link by its path and the bytes it leads to and neither of the other links, both with `code` naming `src` and with it left out [[guards-75](#guards-75)] [[guards-76](#guards-76)];
- on macOS and Linux, with a record holding the current model alone and `guards/bindings/lock` a link to `src/binding`, the run writes the digest of the files under `src`, the binding's files counted at their paths there alone [[guards-75](#guards-75)] [[guards-76](#guards-76)];
- with a command in the declaration that, the second time it runs, adds a comment to translation `b` and to a file of the lock's code in the project, the run writes no record and prints no `Check record:` line [[guards-76](#guards-76)] [[guards-79](#guards-79)].

#### guards-80

When `spex verify` checks successive runs of `spex verify` on one guard, its model files left as they are or edited just before a run loads them or just after, it shall find that a check record names as checked only the model files a run checked and proved [[guards-79](#guards-79)], reading the rule by these cases:

- permitted — unchanged files: a first run checks the files, proves the rule and records them; the next run takes those checks from the record for the same files and keeps it;
- permitted — an edit before loading: after that first run, the files are edited just before the next run loads them; that run checks the edited files, proves the rule and records them;
- permitted — an edit after loading: a full run with no record loads the files, and they are edited just after; the checks pass and the rule is proved for the files as loaded, and the run records neither version;
- forbidden — an edit inherits the result: the same full run records the edited files as checked;
- permitted — the rule remains unproved: a first run passes the checks but cannot prove the rule; it records no files as checked;
- forbidden — an unproved rule counts: that run records the files as checked;
- permitted — a failed check: in a first run, the comparison stops or finds the translations differing, the check of cases stops, a case is not as marked, or the search of the model stops, finds the rule broken or finds it applying at no step; it records no files as checked;
- forbidden — a failed check counts: that run records the files as checked;
- permitted — a previous entry survives: after the first run, a full run loads edited files, checks them and proves the rule, and the original files are back by its end; the record keeps the original files.

#### guards-91

When `spex verify` checks successive runs of `spex verify` on one guard that starts with no check record, one of the kept faults' inputs left as it is or edited just before a run loads it or just after, it shall find that the code keeps the rule that kept faults count as tried only for inputs a run tried them on with success [[guards-90](#guards-90)] at every step it tries, reading the rule by these cases:

- permitted — unchanged inputs: a first run catches every kept fault, reproduces every forbidden case and passes, and records its inputs; the next run takes the kept faults from the record for the same inputs and keeps it;
- permitted — an edit before loading: after that first run, an input is edited just after the next run compares it with the record and just before it loads it; that run tries every kept fault again with success, passes and records the edited inputs;
- forbidden — an edit is taken as tried: after the same first run and edit, the next run takes the kept faults from the record;
- permitted — an edit after loading: a first run loads the inputs, and one is edited just after; every trial succeeds for the inputs as loaded, and the run records neither version;
- forbidden — an edit is recorded as tried: the same first run records the edited inputs;
- permitted — a trial falls short: a first run finds a kept fault not caught or a forbidden case that no kept fault reproduces; it records no inputs;
- forbidden — a trial that fell short counts: that run records the inputs;
- permitted — a later trial falls short: after a first run that recorded its inputs, a full run on the same inputs finds a kept fault not caught; it leaves no inputs recorded.

#### guards-92

When `spex verify` checks a project in which a person approves a guard with `spex approve` and changes the words of its rule, before a run of `spex verify`, while a run checks another guard first or while the review of an approval is printed, and in which any check a run makes of the guard may fall short, it shall find that the code keeps the rule that a guard passes only approved and with every check complete [[guards-25](#guards-25)] at every step it tries, reading the rule by these cases:

- permitted — approved and complete: the person approves the guard; a run finds no check short; the guard passes;
- permitted — other words than those approved: the person approves the guard and then changes the rule's words; a run finds no check short; the guard does not pass;
- forbidden — other words than those approved pass: the same approval, change and run, and the guard passes;
- permitted — approved words brought back: the person approves the guard, changes the rule's words and puts the approved words back; a run finds no check short; the guard passes;
- permitted — never approved, checked twice: two runs find no check short, the second taking the checks of the model from the check record the first wrote; the guard passes in neither;
- forbidden — a check record stands in for approval: the same two runs, and the guard passes in the second;
- permitted — words changed during a run: the person approves the guard; a run checks another guard first, and meanwhile the person changes the words of this guard's rule; the run finds no check short, and this guard does not pass;
- forbidden — words changed during a run pass: the same approval, run and change, and the guard passes;
- permitted — words changed during the review: the person runs `spex approve`, and the rule's words are changed after they are printed and before the approval is written; a run finds no check short, and the guard does not pass;
- forbidden — words nobody reviewed pass: the same approval and change, and the guard passes in that run;
- permitted — a check falls short: the person approves the guard; a run finds a kept fault not caught; the guard does not pass;
- forbidden — an uncaught kept fault passes: the same approval and run, and the guard passes;
- forbidden — an unreproduced case passes: the person approves the guard; a run finds a forbidden case that no kept fault reproduces, and the guard passes;
- forbidden — an incomplete result passes: the person approves the guard; a run gives another result than `Rule proved, code validated`, and the guard passes;
- forbidden — differing translations pass: the person approves the guard; a run finds the translations not in agreement, and the guard passes;
- forbidden — a failed case check passes: the person approves the guard; a run finds a case that a translation does not judge as marked, and the guard passes.

#### guards-78

When `spex verify` checks how Spex credits a kept fault with reproducing a forbidden case, it shall find that one sequence on that copy supplies all the evidence [[guards-72](#guards-72)], reading the rule by these cases:

- permitted — a complete match: the case says Ann gets a lock, Bob asks and is the only one in the queue, then Cy asks and gets the lock while Ann is still named as holder. A sequence does just that and the rule forbids the third result. Spex credits the fault.
- permitted — a later match: the first sequence differs only in naming Cy as holder at the third request, which the rule forbids. A second sequence matches the case and the rule forbids its third result. Spex credits the fault.
- permitted — a different holder: only that first sequence runs. Spex gives no credit.
- forbidden — a different holder counts: Spex credits the fault for that first sequence alone.
- forbidden — a refusal counts: Cy is refused and left out of the queue, which the rule forbids. Everything else matches and Spex credits the fault.
- forbidden — another requester counts: Bob asks again in place of Cy. Everything else matches, the rule forbids the third result and Spex credits the fault.
- forbidden — an earlier breach counts: every stated field matches, but Bob was also granted the lock. The rule forbids that second result and the third goes unjudged. Spex credits the fault.
- forbidden — a missing waiter counts: Bob is missing from the queue at the second request. The rule forbids that result and the third goes unjudged. Everything else matches and Spex credits the fault.
- forbidden — an unforbidden result counts: every stated field matches, but the rule does not forbid the third result. Spex credits the fault.
- forbidden — a disputed result counts: every stated field matches. One check finds the third result forbidden and another disagrees. Spex credits the fault.
- forbidden — two sequences count as one: the sequence with the earlier breach and the one naming Cy as holder run on the same copy. Spex credits the fault.
- forbidden — credit carries over: Spex credits a fault for a complete match, then credits the next fault although its own copy produced only the sequence naming Cy as holder.

#### guards-84

When the built CLI runs `spex verify`, with the proof system the run of the suite names, in the fixture project of [[guards-29](#guards-29)] after a first run wrote its check record, the integration suite shall assert:

- with nothing done since, the block holds `Not run again: the kept faults, as the check record holds them.` in place of its lines on the kept faults [[guards-26](#guards-26)], its assumptions end with `the check record is true of these kept faults: not checked` [[guards-23](#guards-23)], the guard passes and the record is left as it was [[guards-63](#guards-63)] [[guards-62](#guards-62)] [[guards-25](#guards-25)] [[guards-76](#guards-76)];
- with a comment added to a kept fault, to the binding's module, to a probe outside the binding's folder in the fixture of [[guards-58](#guards-58)] or to a file of the lock's code, and with the record's `faults` part removed, each apart, every kept fault of the guard it affects is tried again, and a passing run writes the `faults` digest [[guards-75](#guards-75)] of the files as they then stand [[guards-62](#guards-62)] [[guards-63](#guards-63)] [[guards-76](#guards-76)];
- with a comment added to a kept fault between the comparison with the record and loading, every kept fault is tried all the same [[guards-63](#guards-63)];
- with the kept fault replaced by a patch that applies and plants a defect the rule does not forbid, that fault is not caught, the guard does not pass and the record then holds no `faults` part, and the run after it, with the first kept fault put back, tries every kept fault again [[guards-24](#guards-24)] [[guards-25](#guards-25)] [[guards-76](#guards-76)] [[guards-62](#guards-62)] [[guards-63](#guards-63)];
- with a change to the lock's code that grants a take of a held lock, then undone, the first run drops the record's `faults` part and the second tries every kept fault, passes and writes it again [[guards-76](#guards-76)] [[guards-62](#guards-62)] [[guards-63](#guards-63)];
- with every kept fault removed and the record's `faults` digest written by the suite as [[guards-75](#guards-75)] takes it of the files as they then stand, the guard does not pass, for `no kept fault` [[guards-25](#guards-25)];
- with `--full`, every kept fault is tried whatever the record holds [[guards-63](#guards-63)].

#### guards-85

When the built CLI runs `spex verify` in variants of the fixture project of [[guards-29](#guards-29)] whose binding names each file of the lock's code under `code`, one by one, and the call that takes the lock under `sinks`, the integration suite shall assert:

- with the sink only in the lock's code, in a probe, in the binding's module and in the kept fault, the guard is checked as without `sinks` [[guards-83](#guards-83)] [[guards-3](#guards-3)];
- on macOS and Linux, with a link in the folder of the lock's code to a file under `guards/` that holds the sink, the guard is checked as without `sinks` [[guards-83](#guards-83)];
- with a new file in the folder of the lock's code that holds the sink, in code, in a comment or among the bytes of a file that is no text, one in each run, the guard cannot be checked [[guards-18](#guards-18)], the error naming that file and the sink [[guards-83](#guards-83)], and the command exits `1` [[guards-27](#guards-27)];
- with two such files, the first in sorted order holding two sinks, the error names that file and, of the two, the sink `sinks` lists first, though the other stands first in the file [[guards-83](#guards-83)];
- with that file listed under `apart`, and with it listed under `code`, the guard is checked again [[guards-83](#guards-83)] [[guards-3](#guards-3)];
- `spex approve` on a guard the sink leaves one that cannot be checked records its approval and exits `0` [[guards-83](#guards-83)] [[guards-16](#guards-16)] [[guards-27](#guards-27)];
- with `apart` and no `sinks`, the declaration is refused [[guards-3](#guards-3)].

#### guards-94

When the built CLI runs `spex verify` in the fixture project of [[guards-29](#guards-29)], the integration suite shall assert of what it says while it runs [[guards-93](#guards-93)]:

- a first run says on standard error, each on a line and in this order, that it is reading the guard, finding the tools, checking the model, testing the code, trying the kept fault and, where the run of the suite names a proof system, checking the proofs of each of the two translations, with no control character;
- where the run of the suite names a proof system, the next run, with nothing changed, says that it is reading the guard, finding the tools and testing the code, and nothing else;
- with a second guard, both are counted `of 2` and the tools are found once;
- with `--revise` and an agent called, the agent's line stands between two that say the guard is read;
- with standard error closed by its reader before the first line, the report and the exit status are those of a run that is read;
- on macOS and Linux, where the suite finds Python 3 to make a terminal, a run there rewrites one line, with the time, for each step, takes it away before each line of the report and leaves none at its end, one interrupted while an event never returns exits `130` with its line taken away last, and one with `TERM=dumb` prints the lines without a control character.

#### guards-96

When the built CLI runs `spex verify` in the fixture project of [[guards-29](#guards-29)], the integration suite shall assert of the short report [[guards-95](#guards-95)]:

- it is printed with standard output taken for a terminal and, the same, into a pipe with `SPEX_REPORT=short`, while a pipe, a terminal with `SPEX_REPORT=all` and a pipe with another value each get the whole report, the same one;
- where the run of the suite names a proof system, a passing guard has the first line, `Check record: written`, the result and `Passes` on its first run, and both `Not run again:` lines in place of the check record's on the next, then the `Short report:` line and the count;
- with every step run again, for a guard not approved, a rule violated on the code, a kept fault not caught, one caught that does not reproduce the forbidden case, no kept fault, and a case that fails without the code, each line of the short block is a line of the whole block in the same order, none of them an assumption, the solvers, the revision or the limits, and the last line and the exit status are the same;
- the guard not approved has its `Approval:` line and the line under it, and the line that says where each result is explained;
- the violation has the rule's sentence, the sequence with each step and both effects, as the whole report has it, and the forbidden case the code does with its sequence;
- the kept fault not caught has its line and the caught one none, while a kept fault caught beside a forbidden case it does not reproduce has its line with its sequence;
- a kept fault not tried while another was has its line, and no kept fault or forbidden case has one where none was tried, with no kept fault there or with a case that failed without the code, whose `Result:` has what left the checks short under it;
- after a change to the code, without `--revise`, `Not brought in step:` stands where a kept fault's patch no longer applies and where the one caught does not reproduce the forbidden case;
- after such a change, with `--revise`, `Brought in step: nothing revised.` stands where the agent did nothing about a patch that no longer applies, and `Revised by the agent:` with its path where it added a kept fault that is not caught;
- where the run of the suite names a proof system, none of those lines stands where the guard passes;
- with a jar of TLC that is not the pinned copy, the versions stand;
- with a guard that cannot be checked and another not approved, both reports name the two before the count [[guards-26](#guards-26)], the block of the first is whole, and a run of it alone has no `Short report:` line.

#### guards-98

When the built CLI runs `spex verify --output <folder>` in the fixture project of [[guards-29](#guards-29)], the integration suite shall assert of the report file [[guards-97](#guards-97)]:

- a passing guard's file is the object the fixture states, byte for byte but for the version, and the next run's has `null` for the cases, the comparison, the model, the proofs, the kept faults and what reproduced a forbidden case, or, where the suite has no proof system, the first has the proofs not accepted, their cause and `passes` `false`;
- with the code changed to grant a second take in lines the kept fault's patch does not touch, the file has the result `Violated on the code`, the violation with its sequence as `sequences.txt` names it, its steps and both effects, the failed field of the case, the forbidden case under `onCode` and the kept fault not caught for violations also on the code;
- a command of the binding that ends with a failing status, that cannot start and that is stopped at the time limit, and tests that end each of those ways, each give the cause of its kind with the command's number, how it ended and its status;
- a run of TLC on a kept fault's records stopped after an earlier run of them caught the fault gives the fault caught, with `judged` counting both runs and saying `timeout`;
- every `text` and every reason of these files stands in the guard's block of the whole report, `passes` is `true` exactly where that block ends `Passes`, and the file is the same with the short report printed [[guards-95](#guards-95)];
- a guard with a malformed guard file, and one with no translation, have `result` `null` with the causes under `cannot` and no key after it;
- with `--revise` and an agent's command that adds a kept fault that is not caught, the file has the reasons the block at the end of the run has, and with one that changes the code, the one cause of kind `agent` [[guards-65](#guards-65)];
- two `--full` runs leave the same bytes for the guard bound by a module [[guards-17](#guards-17)];
- a second run with the same folder in which the guard no longer loads leaves only `spex-verify.txt` and the new report file, and a guard a run does not name keeps its folder [[guards-41](#guards-41)];
- an interrupted run leaves no report file for the guard it was checking, and no part of one [[guards-41](#guards-41)];
- where `report.json` cannot be written for a guard that passes, the run prints its report to its last line, `1 of 1 guards pass.`, then the cause on standard error, and exits `1` [[guards-27](#guards-27)];
- where an agent's command replaces the guard's folder by one without the mark, before any run of a tool on what the command left, that folder stays as it was, and the run prints its report, then the cause on standard error, and exits `1` [[guards-41](#guards-41)] [[guards-27](#guards-27)] [[guards-88](#guards-88)].

#### guards-74

When the suite calls `readGuards` through the built package's `@sublang/spex/guards` export on fixture projects it writes to temp folders, the suite shall assert:

- for a project with two approved guards, the entries come in name order, each with its guard item and its rule by ID, path and heading line, its cited items, its cases with kind, label, plain words and steps in the item's order, its binding's name and folder, its translations with the proof file of each that has one, its kept faults, the state `approved` and no problem, every path relative to the root with `/`, and the whole result equal to itself after a round trip through JSON [[guards-73](#guards-73)];
- with one cited item edited after approval, with one the rule newly cites, with one it no longer cites and with no approval record, the state is `changed` with that item's label under `changed`, under `added` and under `gone`, and `none` with every input under `added` [[guards-73](#guards-73)];
- for a guard whose guard file names a binding that is not there, the entry keeps its item, rule, cited items and the kinds, labels and plain words of its cases with `steps` `null`, holds no binding, translation or fault, has the state `unknown`, and holds the error as a problem [[guards-73](#guards-73)];
- for a guard folder no item is named for, and for a guard item that cites two behavior items, the entry holds its name and the error as a problem, with `rule` `null` and no cited item [[guards-73](#guards-73)];
- for a guard whose rule cites an item and an ID no item has, with an approval record and without one, for one whose rule cites an item and an ID two items have, and for one whose guard item cites its rule and such an ID outside its file's behavior sections, the entry keeps its rule and each cited item that is read, holds the error as a problem and has the state `unknown`, and for a guard item that cites such an ID one of whose items is a behavior item of its file beside its rule, `rule` is `null` [[guards-73](#guards-73)];
- for an approved guard whose guard file then loses one case's entry, and for one whose guard item then loses its forbidden cases, the state is `unknown` and the error is a problem, the first keeping every case with the steps of each case the guard file still holds and `steps` `null` for the other, the second holding no case [[guards-73](#guards-73)];
- for a guard with no check record, `checked` holds `none` for each part, no versions and `unreadable` `null`; with the record `spex verify` writes for a passing guard written by the suite from the digests it takes itself, each is `same` with the record's versions; with a translation then edited, `model` and `faults` are `changed` and `code` `same`; with a file of the code then edited, `code` and `faults` are `changed`; with a kept fault then edited, `faults` alone is `changed`; with a record holding a `model` part alone, `code` and `faults` are `none`; with a record that is no JSON, each is `none` and `unreadable` says why, the approval state as before; and for a guard with a problem each is `unknown` [[guards-73](#guards-73)];
- for an unexpected error reading a proof for the first guard's model digest, the entry keeps its translations and recorded versions, gives the error as a problem and the approval and every check state as `unknown`, and the second guard's entry is unchanged [[guards-73](#guards-73)];
- for an approval record that is no JSON, the state is `unknown` and the error is a problem, the rest of the entry being read [[guards-73](#guards-73)];
- a project with no `guards/` folder, and one whose `guards/` holds `bindings` alone, give an empty list [[guards-73](#guards-73)];
- the project's files are the same after the call as before it, byte for byte [[guards-73](#guards-73)].

#### guards-89

When `spex verify` checks what `spex verify --output` does with what stands in the folder it keeps a guard's files in, it shall find that only a folder bearing the mark is removed or replaced [[guards-88](#guards-88)], reading the rule by these cases:

- permitted — a kept folder is replaced: a run keeps its files where nothing stood, and a second run replaces them;
- permitted — the mark decides alone: the person's own folder holds a file of theirs and a `spex-verify.txt` whose first line is the mark and nothing more, and a run replaces the folder;
- permitted — the person's folder stays: the person's own folder holds a file of theirs and no `spex-verify.txt`, and a run leaves it as it was;
- forbidden — the person's folder is replaced: the same folder, and a run removes or changes it;
- forbidden — other text is taken for the mark: the person's folder holds a `spex-verify.txt` whose first line is other text, and a run removes or changes it;
- forbidden — a longer first line is taken for the mark: the person's folder holds a `spex-verify.txt` whose first line is the mark followed by more, and a run removes or changes it;
- forbidden — a linked mark is taken: the person's folder holds a `spex-verify.txt` that is a link to a file whose first line is the mark and nothing more, and a run removes or changes the folder or that file;
- forbidden — a linked folder is taken: a link stands in the place of the folder and leads to a folder that holds a `spex-verify.txt` whose first line is the mark and nothing more, and a run removes or changes the link or that folder.

#### guards-103

When the built CLI runs `spex guard bundle` in the fixture project of [[guards-29](#guards-29)], with no Java on `PATH`, no `JAVA_HOME`, no `SPEX_TLAPM` and a `SPEX_TLC_JAR` that names no file, the integration suite shall assert:

- the drafters' bundle holds the rule, the guard item and the cited item as the spec file writes them, the `values` and `events` of the declaration, the code file byte for byte and the `Declaration.tla` that `spex verify --output` leaves for the guard without a translation, and nothing else, every file without permission to write it on macOS and Linux, the lines printed name the folder, the three items and `1 file`, the guard without its translations gives the same files and lines, and the project's files are as they were [[guards-100](#guards-100)] [[guards-102](#guards-102)];
- with comments above the declaration's keys and inside its sections, `declaration.yaml` runs from the comment lines directly above `values` to the last line of `events`, without the blank line between the sections and without the comments and keys around them, a key with white space before its colon gives its section as written and the same digest of the facts, a byte order mark before the file's first key or before the comment above its first section changes neither `declaration.yaml` nor that digest, an alias in `events` to an anchor in `events` is written as the file writes it and leaves `Declaration.tla` as without it, and with a file under `files` that `code` does not name, the bundle holds no such file and the digest of its code files, taken as a map, is the digest of the code the rule depends on, which a passing run records where the proof system is there [[guards-100](#guards-100)];
- the digest of the facts stays as it was with a step and the limit of the guard file changed, a declared value added, a set's order changed for another, a translation changed, the translations, proof files and kept faults removed, a file that is no code changed, a comment added outside the two sections and an item added that no input cites, and differs, each time from every other, with the rule's words, a case's words, the cited item, an effect field, a set's being ordered, a comment of the two sections and the code changed [[guards-100](#guards-100)];
- the provers' bundle holds the three items and a `statements/` whose files are those of the `statements/` that `spex verify --full --output` leaves, byte for byte, and prints the translations and the first in name order, and with a third translation and a proof file removed it names three, the third's statements naming the first and the first's naming none [[guards-101](#guards-101)];
- each of a missing guard, a missing folder, a word too many, an unknown option, a name that is no guard, a folder in the project, one reached through a link into it, a folder that holds a file, a folder that is a file and one below a file is refused on standard error in the words of [[guards-102](#guards-102)], with and without `--provers`, with status `1`, nothing on standard output, no folder made and the held folder's file as it was, and an empty folder that is there is taken [[guards-102](#guards-102)];
- in a folder below the root of a Git repository, with Git alone on `PATH`, the command writes the files and prints the lines it gives at the root [[guards-102](#guards-102)];
- with a note and a file of the bundle put in the folder just before the command writes that file, as another program would put them, the command is refused with what the system said and status `1`, the folder holds the two as they were put and nothing else, whether the file is the bundle's first or a later one and whether the folder was there or the command made it [[guards-102](#guards-102)];
- on macOS and Linux, with a file that may be written moved over one of the bundle's files just after the command has written it, as another program would move its own there, the command exits `0`, that file keeps its words and its mode, and every other file is without permission to write it, whether the file is the bundle's first or a later one [[guards-102](#guards-102)];
- on macOS and Linux, with a limit on the size of a file that ends the write of one of the bundle's files partway, the command is refused with what the system said and status `1`, nothing of the bundle is left, the folder being gone where the command made it and empty where it was there, and a run without the limit then writes the bundle in that folder [[guards-102](#guards-102)];
- the provers' bundle of a guard with no translation, either bundle of a guard whose guard file names a binding that is not there, and the drafters' bundle of a guard whose declaration writes a top-level key in quotes, or holds in `values` an alias to an anchor under another key, are each refused as a guard that cannot be read, with the cause, and write nothing [[guards-102](#guards-102)] [[guards-100](#guards-100)] [[guards-101](#guards-101)].

#### guards-105

When the built CLI runs `spex guard read` in the fixture project of [[guards-29](#guards-29)], with no Java on `PATH`, no `JAVA_HOME`, no `SPEX_TLAPM` and a `SPEX_TLC_JAR` that names no file, the integration suite shall assert:

- with the guard approved, the command exits `0` with nothing on standard error and prints what the built package's `readGuards` returns for that folder as JSON with an indent of two spaces and a line feed at its end, byte for byte, the one entry's approval `approved`, a second run prints the same bytes, and the project's files are as they were [[guards-104](#guards-104)];
- with a cited item edited after approval, and with the guard file naming a binding that is not there, the command still exits `0` and prints the library's entries, the first with the approval `changed` and the second with the problem [[guards-104](#guards-104)];
- in a folder with no `guards/`, it prints `[]` and exits `0` [[guards-104](#guards-104)];
- in a folder below the root of a Git repository, with Git alone on `PATH`, it prints the entries the library returns for the root, where the library returns none for that folder [[guards-104](#guards-104)];
- each of a word after the command and an unknown option is refused on standard error in the words of [[guards-104](#guards-104)] with the usage line, status `1` and nothing on standard output [[guards-104](#guards-104)];
- on macOS and Linux, with a `guards/` folder the user may not list, the command exits `1` with what the system said on standard error and nothing on standard output [[guards-104](#guards-104)].

#### guards-107

When the built CLI runs `spex guard tools`, in the fixture project of [[guards-29](#guards-29)] and in folders with no `guards/`, the integration suite shall assert:

- with the machine's Java, the suite's jar and the proof system `SPEX_TLAPM` names for the run of the suite, where it names one, the command exits `0` with nothing on standard error and prints the Java version, the jar as the pinned copy from `SPEX_TLC_JAR` and the proof system's version with its solvers, or its cause where none is named, each as the suite's own lookup of the tools finds them, the same lines in a folder with no `guards/`, and the project's files are as they were [[guards-106](#guards-106)];
- with a `PATH` that holds no Java and no `JAVA_HOME`, the Java line gives `none` with a run's cause, and on macOS and Linux, with a `JAVA_HOME` whose `java` names version `1.8.0_292`, it gives `none` with the cause that it is too old, and with one that names `17.0.2`, that version `from JAVA_HOME`, each with status `0` [[guards-106](#guards-106)];
- with `SPEX_TLC_JAR` naming no file, the TLC line gives `none` with a run's cause; naming a file of other bytes, `not the pinned copy`; and not set, with an empty Spex home, `not downloaded yet`, the home being left empty; and, where the suite's jar is the pinned one, naming it, `the pinned copy, from SPEX_TLC_JAR`, with a copy of it under the Spex home, `the pinned copy, in the Spex home`, and with other bytes there, `not downloaded yet`; and on macOS and Linux, naming a file the user may not read, and not set with such a file as the jar under the Spex home, `none` with what the system said, the Java and proof-system lines and the status `0` as without it [[guards-106](#guards-106)];
- with `SPEX_TLAPM` not set, and holding spaces alone, the proof-system line gives `none` with a run's cause, and naming no file, with that cause; and on macOS and Linux, naming a stand-in that prints a version, a folder that is there and two solvers beside `SMT`, the line gives that version `from SPEX_TLAPM` with the two solvers under it, one that prints no solver gives `it names none`, and one that ends with status 3 gives `none` with a run's cause [[guards-106](#guards-106)];
- each of a word after the command and an unknown option is refused on standard error in the words of [[guards-106](#guards-106)] with the usage line, status `1` and nothing on standard output [[guards-106](#guards-106)].

## References

[1]: https://lamport.azurewebsites.net/tla/tla.html "The TLA+ Home Page"
[2]: https://github.com/tlaplus/tlaplus/releases/tag/v1.7.4 "TLA+ tools v1.7.4, with TLC 2.19"
[3]: https://github.com/tlaplus/tlapm "TLA+ Foundation — The TLA+ Proof System"
