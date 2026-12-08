<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-252: A Guard Is Kept Beside the Code

## Status

Accepted (2026-11-25); revised (2026-12-02).
Amends [DR-145](145-merge-on-green.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-199](199-release-gated-full-validation.md), [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md), [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-244](244-a-guard-is-checked-on-the-implementation.md).
Amended by [DR-256](256-what-a-guard-models-and-observes.md).

## Context

[DR-243](243-guards-protect-critical-behavior-on-every-change.md) says what a guard is, and [DR-244](244-a-guard-is-checked-on-the-implementation.md) says how one is checked.
They leave open where a project keeps a guard, how a person's approval is recorded, where the tools come from, who drafts the translations and which guard comes first.
The command line has no language model to call, and a project may have no IDE, running app or account.

Considered and declined:

- a guard's other files under `specs/`: the rule and the cases are already there as items, while a binding, a patch and an approval record name code and change with it;
- every probe inside the binding's folder: Go, Rust and Java compile a test only from where their build looks, so a project in one of them could have no probe;
- a kept fault free to change any copied file but a probe that writes the lines, the files it changes named for the approver: a patch to a helper of the tests alone could have them report an effect the rule forbids, and the fault would read as caught though the code never changed, leaving the approver's eye the one check;
- a case's steps in its item: typed events and effects are not for a reader of the specs, so the item holds the case in plain words and the guard file holds its steps under the same label;
- a language model called from the command line: a check would depend on an agent's sign-in, and [DR-243](243-guards-protect-critical-behavior-on-every-change.md) allows no agent in a run;
- a proof as something a person approves: a proof carries no meaning of its own, since Spex writes what it proves and closes what it may rest on, and every run checks it;
- an approval record written by an agent on its own: approval is a person's act, so the skill runs `spex approve` only when the person says so;
- checking the code where it stands: a build older than its sources would be checked as if it were current;
- a stored result that lets a run skip a guard: to be trusted it would have to name every installed dependency and tool, and CI stores none;
- a pinned proof system: its maintainers publish only a rolling build, replaced under the same name, whose last fixed release dates from 2022, and the TLA+ community's own checks fetch that build by name [[2]] [[3]], so a pin would mean hosting a copy of Spex's own or proving against tools upstream no longer checks;
- tool versions in the approval: Java is the machine's, TLC is pinned by the version of Spex and the proof system follows its rolling build, so a record would hold on one machine and fail on another with nothing to review.

## Decision

This record is the first stage of [DR-243](243-guards-protect-critical-behavior-on-every-change.md) and [DR-244](244-a-guard-is-checked-on-the-implementation.md): the command line and one skill, no IDE.
It extends [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md) with `spex approve`.
It amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md) in what a shipped skill may need: the `guard` skill needs the `spex` command, Java and, for its proofs, the proof system.
It extends [DR-145](145-merge-on-green.md) and [DR-199](199-release-gated-full-validation.md) with `spex verify` in this repository's checks.

### Where a guard is kept

A guard's rule and its guard item, with the cases, stand in the package that holds the behavior.
Its files are committed under `guards/`, beside `specs/`, in a folder named by the guard item's ID.
A binding has a folder of its own there.

| Kept | Where |
| --- | --- |
| The guard file: its binding, its time limit and each case's steps | `guards/<guard>/guard.yaml` |
| Each translation | `guards/<guard>/translations/<name>.tla` |
| Each translation's proofs | `guards/<guard>/proofs/<name>_proofs.tla` |
| Each kept fault, as a patch | `guards/<guard>/faults/` |
| The approval record | `guards/<guard>/approval.json` |
| A binding: its declaration and its module | `guards/bindings/<name>/` |
| The binding's review note, shared by its guards | `guards/bindings/<name>/review.md` |
| Each probe, every file whose code writes a line or works out what one holds | A file among the files a run copies, named in the declaration |

A probe stands wherever its language compiles or loads tests from: in the binding's folder or among the declared files.

The **guard file** holds each case a second time, as its steps in the binding's vocabulary ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
It names the case by its label in the guard item.
Whether the case is permitted or forbidden is read from the item and never repeated.
Spex checks this mapping whenever it loads a guard: every case of the item has exactly one entry of steps, and every entry names a case of the item.
A reader of the spec therefore sees every case a run carries out, and a run carries out none the spec does not show.

The guard file's **time limit**, in seconds, bounds each run of a tool and each command separately, and a run it stops makes the result Inconclusive.
The `guards` package holds the exact form of each file.

### What is stored

A translation is stored as one `.tla` file, and its name in TLA+ is its file's name.
Translations are read in name order, and the first is the one whose model the code is tested against.
A translation's proofs are one file named after it: that its model keeps the rule and, for every translation but the first, that it agrees with the first.
A proof file holds only definitions of new names and theorems and lemmas with their proofs ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
The declaration in TLA+ and the statements to prove are not stored: Spex generates them on every run, and the same guard always gives the same bytes.

### The binding and the copy

Beside its values and events, a binding's declaration names the files a run copies, the commands that build the copy, each probe under the key `probes`, and under `tests` the one command that runs the project's tests with the probes on.
A declaration has both of those keys or neither.
Its module is JavaScript: it starts a fresh state and has one function for each event, which causes the event and returns the observed effect.
A probe writes one line of JSON for each event and for the start and the end of each sequence, and is compiled or loaded only in tests.
Every file whose code writes a line or works out what one holds is a probe, such as a helper the tests call to cause an event and record it; a test that only calls the probes, with the values each event is caused with, is none.
It appends each line to a file of its own process in the folder the environment variable `SPEX_RECORDS` names, and writes nothing where the variable is not set, so the project's own runs of its tests are as before.
A sequence is the lines of one file that name it, so two processes need not agree on names.
A binding has a module, probes or both.
A guard loads before its binding has either, so the cases, the translations and the proofs can be checked before any code is read.

Every run uses a copy outside the project.
Spex copies the declared files and the binding, applies a kept fault's patch where there is one, runs the commands, and runs the module and the tests in processes of their own.
The tests run with `SPEX_RECORDS` naming an empty folder outside the copy, and Spex reads the lines there once the test command has ended and every process it left running that Spex can find has been stopped.
Each command and each process is stopped at the time limit.
Tests that leave a process running when they end make the result Inconclusive on the code, whatever their status: stopping it may have cut off records it had yet to write, so the records no longer show all the tests did.
Spex finds such a process by its process group, and on Linux also by the copy's folder in its environment, which finds one that started a session of its own; it cannot find one that left the group on macOS, one that also cleared that folder from its environment on Linux, or one left on Windows by a command that ended by itself, and it claims nothing about such a process.
A kept fault's patch changes existing files among the declared files only, never the binding and never a probe, whether it names the probe by its path, through a link or by a name that differs only in case, so a fault is caught only by what the code does.
A binding that fails, by an error, a record outside its declaration, a line a probe wrote that is not as the declaration says, a folder of records that cannot be read or a failed command that builds the copy, makes the result Inconclusive and never counts as catching a kept fault.
Such a line spoils its own sequence from its place on and no other, so what TLC finds in the other records stands.
The command that runs the project's tests is judged by its records and not its exit status.
Where it fails, is stopped at the time limit or cannot start, a violation, a difference or a failed case that the records give stands, with the cause under it, and without one the result is Inconclusive on the code.
On a kept fault's copy the fault is caught where a judged record's effect is one the rule forbids, whatever the status, and is not caught otherwise.
The declared files are the code the guard reaches, and a result names their digest.
Every copy of a run holds the same copied files: the binding's folder and the probes as the approval compared them, with no file more, and each kept fault's copy what the copy of the code held.
A copy that holds others is not made, so no result joins what two versions of the code did, and without a copy of the project's code no kept fault is tried.
A link that leads out of the project is not followed, so that a copy holds nothing a fresh checkout would lack.
A copied file keeps its mode, and so does every folder of a copy that stands for a folder of the project, the root and each folder above a declared file among them, so that the code in a copy meets its files as the project keeps them, and a kept fault's patch is written to a read-only file all the same.
A copy keeps nothing else of a file or a folder: not its times, its owner, nor a link as a link.
A kept fault's copy is held to the modes of the copy of the code as well as to its bytes, so that no fault is caught by a mode changed between the two.
What `--keep` leaves is written outside the project alone, whether or not Git ignores a folder inside it: no rule that tells kept output from the project's files among them left every file of the project in a copy and every kept file out.
Its mark decides only which folder a later run may replace.
A run is refused where the OS temp folder lies in the project, since a copy made there would lie inside the project it copies.
The project's installed dependencies are linked and not copied, so they are not held from one copy to the next.

### Approval

`spex approve <guard>` prints the guard item's sentence, the rule, then each case with its steps.
For a case it prints the label, whether the case is permitted or forbidden, its plain words from the item and, under them, its steps from the guard file.
So a person can check that the steps say what the words say.
It lists the other inputs by name, says what changed since the last record, and writes the approval record, one digest for each of these **inputs**.

- the guard item, the rule and every item either cites directly
- the guard file, each translation, each kept fault, every file of the binding's folder and each probe outside that folder, by its own path

The project's tests, their probes aside, and the lines they write are no input.

`spex verify` names each input that changed, was added or is gone, and the guard cannot pass until it is approved again.
Spex does not try to tell a person from an agent.
The record is a committed file, so an approval shows as a change in any review.
A guard is removed by deleting its folder, which shows the same way.

The approval covers the items that the guard item and the rule cite directly, and no further.
To any depth the first guard would cover more than a third of this tree's items.

### What a run does

`spex verify` checks every guard, or the ones it is given.
An error Spex did not expect while it checks one guard leaves that guard not checked, and the others are checked all the same.

1. It loads the guard's files and items, and a guard with an error in them cannot be checked and does not pass.
2. It compares the inputs with the approval record.
3. It finds Java and the TLA+ tools. A guard cannot be checked without Java or TLC, and without the proof system its proofs are not accepted.
4. TLC reads each translation alone, and every error is printed with its file and place before any other check.
5. At the declared values, TLC checks the cases under every translation, the translations against each other and the model against the rule.
6. Spex and TLC's parser check the form of the proof files, and the proof system checks the proofs, for any values.
7. On a copy of the project's code, the module causes each permitted case's steps and every step of the model, and the project's tests run with the probes on. Each event the module causes or a probe reports is written as a record.
8. TLC judges each sequence of records, the module's and the tests', no further than its first record that is not matched, under every translation where their agreement is not proved and a record holds a value outside the declared ones.
9. Steps 7 and 8 run again on a copy with each kept fault.

Steps 4 to 9 and the result they give are those of [DR-244](244-a-guard-is-checked-on-the-implementation.md), and the pass rule is that of [DR-243](243-guards-protect-critical-behavior-on-every-change.md).
Steps 6 to 9 run only where step 5 found nothing wrong.
Proofs that are not accepted do not keep the code from being tested.
A kept fault whose patch no longer applies, or changes none of the copied files, is not caught.
`spex verify` exits `0` only when every guard it checked passes.

### Where the tools come from

`spex verify` alone needs Java 11 or later, from `JAVA_HOME` or else the `java` on the path.

Spex ships none of the TLA+ tools.

| Tool | Where it comes from |
| --- | --- |
| TLC | Pinned: TLC 2.19, the `tla2tools.jar` of TLA+ tools v1.7.4 [[1]], with SHA-256 `936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88` |
| The proof system | Not pinned: the `tlapm` the variable `SPEX_TLAPM` names, which a result names by the version it reports; the one to take, and the one this repository's checks fetch, is the rolling `1.6.0-pre` build for the host [[2]], taken by name, as the TLA+ community's own checks take it [[3]] |

For TLC Spex looks in this order.

| Where Spex looks, in order | What it does |
| --- | --- |
| The file an environment variable names | Uses it, and names it in the result as not the pinned copy unless its digest is the pinned one. |
| Its copy under the Spex home | Uses it where its digest is the pinned one. |
| The pinned release | Downloads it once, checks the digest and keeps it under the Spex home. |

Without Java, or without a TLC it can use, a guard cannot be checked, and Spex says what to install or set.
Without a proof system it can use, the proofs are not accepted, the result is Inconclusive, and Spex says what to set.
Every run of a tool has a fresh folder outside the project, which only the two runs of TLC's parser on one proof file share, uses fixed options, and takes no option from the environment.

The CLI's tests of guards use the real tools and the machine's Java, and a missing Java fails them by name.
They check the proofs with the proof system `SPEX_TLAPM` names for their run, and where it names none they assert the proofs not accepted for want of one.
CI restores TLC through its download caches ([DR-228](228-ci-keeps-its-downloads.md)), and each run of the guards in CI, and the one before a push where `SPEX_TLAPM` names no proof system, fetches the proof system's rolling build for the host, again only where the release holds a newer file.
Several working folders share one kept copy and may check at once, so a fetch unpacks each build in a folder of its own and removes none until a day after a newer one replaced it, the day of a build starting when the fetch that replaces it names its own.
This repository runs `spex verify` on its own guards in its pull-request checks and before a push.
In CI that is one step on Linux alone, because once per change is enough.
The proof system that step fetched is named to the steps after it, so the CLI's tests of guards on that row check what the real proof system accepts and refuses on every change that reaches them.

### Drafting

One shipped skill, `guard`, drafts a guard with a person.

1. With the person, it writes the rule as a behavior item, splitting a broader item where needed, and the guard item with its cases in plain words. From those items it writes the binding's declaration and the guard file, with its time limit and each case's steps.
2. It has independent agents, two at the least, each draft a translation before any agent reads the code. A drafter is given the items, the declaration, the declaration in TLA+ and the form of a translation, and nothing else. An agent that can start no other drafts each translation itself, in a pass of its own, and says in a comment at the head of each that they were not drafted independently, and that their drafter had read the code where it had; the comment is part of an approved input, so whoever reads the guard later sees it.
3. It runs `spex verify` and settles each difference, and each Conflict in the items, with the person as [DR-244](244-a-guard-is-checked-on-the-implementation.md) says, until TLC finds the translations to agree.
4. It has an agent write the proofs. Where one is not accepted, it declares more values so that TLC searches further, or has the proof completed, and it changes no statement, assumption or translation to make a proof pass.
5. Only then does it read the code. It chooses a module, probes or both that can expose a breach when the rule applies, declares the files and commands, and writes or updates the binding's review note. It plants a defect or restores a past one as a kept fault that tests the chosen observation, as [DR-256](256-what-a-guard-models-and-observes.md) describes.
6. It runs `spex verify` and tells the person what it found. If an existing binding lacks a review note, the author prepares one before the next approval of any guard that uses it. The skill runs `spex approve` only when the person says so.

When an item of a guard changes later, the skill has the translations and their proofs drafted again before it asks for approval.

### The first guard

The first guard's rule and guard item are [[environments-55](../packages/environments.md#environments-55)] and [[environments-56](../packages/environments.md#environments-56)] ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)).
Its binding, `installs`, drives the package library's install into a scratch project through its module, and needs no probe.
It reads whose copy stands from the file's first line and from the body under it, and it fails, which makes the result Inconclusive, unless both name the same package.
It declares three packages, which give `install` 64 combinations of params and 32 effects.
Its time limit is 300 seconds.
Its kept fault restores the behavior changed on 2026-11-01 in `6000e8c`, where the path went to the first package by `<org>` even over a standing spec.

Measured on the code of 2026-11-29, before probes were part of a run:

- three independently drafted translations fit the six cases and agree at every step TLC reached;
- the model has 4 states and 256 steps, and the rule applies at 48 of them;
- all 256 steps and the three permitted cases gave the model's effect on the code;
- the module's 259 sequences, the three permitted cases and each of the 256 steps after a shortest sequence, hold 454 records;
- with the kept fault, the case “a later arrival is blocked” fails at its second install, where the code gives the path to `acme/kit`, an effect the rule forbids;
- the proof system accepts the kept proofs of the three translations, of 20, 38 and 61 lines: each model keeps the rule, and the second and third agree with the first, for any packages.

The result is Model proved, code tested.

## Consequences

A project adds a guard with two commands and one skill.
A probe can be in any language, since it only writes lines of JSON; a module is JavaScript until other kinds follow, and only has to call the code.
Judging the records needs no tool beside TLC as released.
A probe outside the binding's folder is a file of the project that the guard's approval covers, so a change to it needs approval again.
A kept fault changes no file named as a probe, so a probe is best kept in a file of its own, and a helper that holds the code's instance leaves the tests free to change without approval.
The proof system is a native program, so a guard's result is Inconclusive on a host its rolling build does not run on, today any but Linux on x86-64 with glibc 2.42 or later and macOS on Apple silicon, unless `SPEX_TLAPM` names one built for it.
A result can change when upstream replaces the rolling build, and it names the proof system's version so the change is seen.
Checking guards adds no dependency to `@sublang/spex`.
The first `spex verify` on a machine downloads TLC, so a machine that cannot reach its release needs it set by hand, as the proof system always is.
An approval rests on the project's review, and a project that merges without one has only the record's history.
A guard that passed can fail later only because an input, the code, a test or a version changed, code or a test that does not repeat gave other records or ended another way, or a slower machine reached a time limit, the guard's or a solver's.
The IDE, and what [DR-243](243-guards-protect-critical-behavior-on-every-change.md) and [DR-244](244-a-guard-is-checked-on-the-implementation.md) leave for later, follow on the same stored form.

## References

[1]: https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar "TLA+ tools v1.7.4 — tla2tools.jar"
[2]: https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre "TLA+ proof system — the 1.6.0 rolling pre-release"
[3]: https://github.com/tlaplus/CommunityModules/blob/master/.github/workflows/main.yml "TLA+ Community Modules — CI workflow verifying TLAPS proofs with the rolling 1.6.0-pre build"
