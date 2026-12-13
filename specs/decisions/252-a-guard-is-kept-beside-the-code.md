<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-252: A Guard Is Kept Beside the Code

## Status

Accepted (2026-11-25); revised (2026-12-12).
Amends [DR-145](145-merge-on-green.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-199](199-release-gated-full-validation.md), [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md), [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-244](244-a-guard-is-checked-on-the-implementation.md).
Amended by [DR-256](256-what-a-guard-models-and-observes.md), [DR-257](257-the-model-follows-the-code.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md).

## Context

[DR-243](243-guards-protect-critical-behavior-on-every-change.md) says what a guard is, and [DR-244](244-a-guard-is-checked-on-the-implementation.md) says how one is checked.
They leave open where a project keeps a guard, how a person's approval is recorded, where the tools come from, who drafts the translations and which guard comes first.
The command line has no language model of its own to call, and a project may have no IDE, running app or account.

Considered and declined:

- a guard's other files under `specs/`: the rule and the cases are already there as items, while a binding, a patch and an approval record name code and change with it;
- every probe inside the binding's folder: Go, Rust and Java compile a test only from where their build looks, so a project in one of them could have no probe;
- a kept fault free to change any copied file but a probe that writes the lines: a patch to a helper of the tests alone could have them report an effect the rule forbids, and the fault would read as caught though the code never changed;
- a case's steps in its item: typed events and effects are not for a reader of the specs, so the item holds the case in plain words and the guard file holds its steps under the same label;
- a language model that Spex calls to check, judge or report: a result would depend on an agent's sign-in and judgement, so an agent runs only by the command a project names, to bring a guard in step, and takes no part in a check ([DR-258](258-a-guard-keeps-in-step-with-the-code.md));
- a proof as something a person approves: a proof carries no meaning of its own, since Spex writes what it proves and closes what it may rest on, and every run that checks the model checks it;
- an approval record written by an agent on its own: approval is a person's act, so the skill runs `spex approve` only when the person says so;
- checking the code where it stands: a build older than its sources would be checked as if it were current;
- a stored result that lets a run skip a guard: to be trusted it would have to name every installed dependency and tool, and CI stores none;
- a pinned proof system: its maintainers publish only a rolling build, replaced under the same name, whose last fixed release dates from 2022, and the TLA+ community's own checks fetch that build by name [[2]] [[3]], so a pin would mean hosting a copy of Spex's own or proving against tools upstream no longer checks;
- tool versions in the approval: Java is the machine's, TLC is pinned by the version of Spex and the proof system follows its rolling build, so a record would hold on one machine and fail on another with nothing to review.

## Decision

This record is the first stage of [DR-243](243-guards-protect-critical-behavior-on-every-change.md) and [DR-244](244-a-guard-is-checked-on-the-implementation.md): the command line and one skill, no IDE.
It extends [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md) with `spex approve`.
It amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md) in what a shipped skill may need: the `guard` skill needs the `spex` command, Java and, for its proofs, the proof system.
It extends [DR-145](145-merge-on-green.md) and [DR-199](199-release-gated-full-validation.md) with `spex verify` in this repository's checks, run with `--full` on every pull request and in release validation.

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
| The check record | `guards/<guard>/checked.json` |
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
Translations are read in name order, and the first is the one whose model the code is validated against.
A translation's proofs are one file named after it: that its model keeps the rule and, for every translation but the first, that it agrees with the first.
A proof file holds only definitions of new names and theorems and lemmas with their proofs ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
The declaration in TLA+ and the statements to prove are not stored: Spex generates them on every run, and the same guard always gives the same bytes.

### The binding and the copy

Beside its values and events, a binding's declaration names the files a run copies, the commands that build the copy, each probe under the key `probes`, and under `tests` the one command that runs the project's tests with the probes on.
A declaration has both of those keys or neither.
Under the optional key `code` it names **the code the rule depends on**: files or folders under an entry of `files`, written as `files` entries are, that hold the steps the model follows; where it names none, every copied file but a probe is taken ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
Its module is JavaScript: it starts a fresh state and has one function for each event, which causes the event and returns the observed effect.
A probe writes one line of JSON for each event and for the start and the end of each sequence, and is compiled or loaded only in tests.
Every file whose code writes a line or works out what one holds is a probe, such as a helper the tests call to cause an event and record it; a test that only calls the probes, with the values each event is caused with, is none.
It appends each line to a file of its own process in the folder the environment variable `SPEX_RECORDS` names, and writes nothing where the variable is not set, so the project's own runs of its tests are as before.
A sequence is the lines of one file that name it, so two processes need not agree on names.
A binding has a module, probes or both.
A guard loads before its binding has either, so the cases, the translations and the proofs can be checked before the module or the probes are written.

Every run uses a copy outside the project.
Spex copies the declared files and the binding, applies a kept fault's patch where there is one, runs the commands, and runs the module and the tests in processes of their own.
The tests run with `SPEX_RECORDS` naming an empty folder outside the copy, and Spex reads the lines there once the test command has ended and every process it left running that Spex can find has been stopped.
Each command and each process is stopped at the time limit.
Tests that leave a process running when they end make the result Inconclusive on the code, whatever their status: stopping it may have cut off records it had yet to write, so the records no longer show all the tests did.
Spex finds such a process by its process group, and on Linux also by the copy's folder in its environment, which finds one that started a session of its own; it cannot find one that left the group on macOS, one that also cleared that folder from its environment on Linux, or one left on Windows by a command that ended by itself, and it claims nothing about such a process.
A kept fault's patch changes existing files of the code the rule depends on only, never the binding and never a probe, whether it names the probe by its path, through a link or by a name that differs only in case, so a fault is caught only by what the code does.
A binding that fails, by an error, a record outside its declaration, a line a probe wrote that is not as the declaration says, a folder of records that cannot be read or a failed command that builds the copy, makes the result Inconclusive and never counts as catching a kept fault.
Such a line spoils its own sequence from its place on and no other, so what TLC finds in the other records stands.
The command that runs the project's tests is judged by its records and not its exit status.
Where it fails, is stopped at the time limit or cannot start, a violation, a difference or a failed case that the records give stands, with the cause under it, and without one the result is Inconclusive on the code.
On a kept fault's copy the fault is caught where a judged record's effect is one the rule forbids, whatever the status, and is not caught otherwise.
A kept fault reproduces a forbidden case where the case's steps are seen on the fault's copy and the last ends in an effect the rule forbids, in the sequence the module caused or in any sequence of the tests that opens with them, so a forbidden case's steps are those the fault's copy takes.
Where the binding has a module, each forbidden case's steps are caused on the copy of the code as a permitted case's are, its last step's record judged as any record; with probes alone a forbidden case is not looked for among the code's sequences, and Spex does not establish that the code was given what reproduced the case on a fault's copy: the same test command runs on both copies, and an effect the rule forbids in any sequence of the code is a violation.
The declared files are the code the guard reaches, and a result names their digest.
Every copy of a run holds the same copied files: the binding's folder and the probes as the run read them, with no file more, and each kept fault's copy what the copy of the code held.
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
It lists by label the items those cite, where there are any, says what changed since the last record, and writes the approval record, one digest for each of its **inputs**: the guard item, the rule and every item either cites directly ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).

Nothing else is an input: not the guard file, a translation, a proof, a kept fault, the binding's folder with its review note, nor a probe, each of which `spex verify` checks instead, nor the project's tests and the lines they write.
A record that an earlier version wrote with entries for files is read with those entries ignored, and `spex approve` writes it in the present form.

`spex verify` names each input that changed, was added or is gone, and the guard cannot pass until it is approved again.
Spex does not try to tell a person from an agent, but a record that the command bringing a guard in step writes leaves the guard not approved.
The record is a committed file, so an approval shows as a change in any review.
A guard is removed by deleting its folder, which shows the same way.

The approval covers the items that the guard item and the rule cite directly, and no further.
To any depth the first guard would cover more than a third of this tree's items.

### What a run does

`spex verify [--full] [--keep <folder>] [<guard>…]` checks every guard, or the ones it is given.
Spex calls no language model to check, judge or report, draws nothing at random and keeps no result but the check records.
An error Spex did not expect while it checks one guard leaves that guard not checked, and the others are checked all the same.

1. It loads the guard's files and items, and a guard with an error in them cannot be checked and does not pass.
2. It compares the inputs with the approval record.
3. It finds Java and the TLA+ tools. A guard cannot be checked without Java or TLC, and without the proof system its proofs, where step 6 runs, are not accepted.
4. TLC reads each translation alone, and every error is printed with its file and place before any other check.
5. At the declared values, TLC checks the cases under every translation, the translations against each other and the model against the rule.
6. Spex and TLC's parser check the form of the proof files, and the proof system checks the proofs, for any values.
7. On a copy of the project's code, the module causes each case's steps, permitted and forbidden, and every step of the model, and the project's tests run with the probes on. Each event the module causes or a probe reports is written as a record.
8. TLC judges each sequence of records, the module's and the tests', no further than its first record that is not matched, under every translation where their agreement is not proved and a record holds a value outside the declared ones.
9. Steps 7 and 8 run again on a copy with each kept fault, where each forbidden case is looked for in the module's sequence for it and the tests' sequences that open with it.

Steps 4 to 9 and the result they give are those of [DR-244](244-a-guard-is-checked-on-the-implementation.md), and the pass rule is that of [DR-243](243-guards-protect-critical-behavior-on-every-change.md).
Steps 6 to 9 run only where step 5 found nothing wrong.
Proofs that are not accepted do not keep the code from being validated.
A kept fault whose patch no longer applies, or changes none of the copied files, is not caught.
A forbidden case that no kept fault reproduces keeps the guard from passing, and the report names it.
`spex verify` exits `0` only when every guard it checked passes.

Each guard keeps a **check record**, `guards/<guard>/checked.json`, of what the tools last established of it ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)): the digest of its **model**, the approved items, the guard file, the translations, the proof files and the binding's `binding.yaml`, with the versions of Spex, TLC and the proof system that checked it, and the digest of the code the rule depends on, each file read as the copy reads it.
The model is **as recorded** where the record holds the model's digest and this version of Spex, and the code is as recorded where the record holds the code's digest or no digest of the code.
A guard's **change** touches the code where its code is not as recorded, and **touches the model** where its model is not, as it is not where the record is missing or cannot be read.

| The change | What runs on the guard |
| --- | --- |
| Touches the code and not the model | The guard is brought in step, where an agent is named, then steps 1 to 9; where none is, steps 1, 2, 3 and 7 to 9. |
| Touches the code and the model | Steps 1 to 9, no agent being called: the change already revises the guard. |
| Touches the model and not the code | Steps 1 to 9. |
| Touches neither | Steps 1, 2, 3 and 7 to 9. The form (step 4), TLC without the code (step 5) and the proofs (step 6) are not run. |

Where steps 4 to 6 are not run, the result and the pass rule take from the record that the cases fit, the translations agree, the model keeps the rule and the proofs are accepted.
The report then says `Not run again: the model check and the proofs, as the check record holds them.`, and what the result assumes gains `The check record is true of this model: not checked.`
`spex verify --full` takes nothing from any record: every step runs on every guard and no agent is called.
A guard whose model, code or check record an agent's command changed in the run takes nothing from its record either.

After it checks a guard that could be checked, `spex verify` writes the record that is true of the guard as it stands, and only where the record's bytes change.
It holds the model's digest and the three versions where steps 4 to 6 all succeeded in the run or were taken from the record, and the code's digest where the guard passes, or would pass but for being brought in step in the run, keeping the code's digest the record held otherwise.
The record is the one file `spex verify` writes in the project, and the guard's block says where it was written, so that it is committed with the change.

The one place an agent runs is the step that brings a guard in step.
It runs only without `--full`, only for a guard whose code the change touches and whose model it does not, and only where the environment variable `SPEX_AGENT` is set and not empty.
Spex splits `SPEX_AGENT` on white space into words, the program first, and runs it without a shell in the project's root, in the environment `spex verify` was given less `SPEX_AGENT`, so that a `spex verify` it runs calls no agent, stopped at the guard's time limit.
Its standard input is a fixed text that names the guard and its rule, asks for the `guard` skill's step for bringing a guard in step, and ends by asking it to commit what it revises with the check record `spex verify` leaves.
When the command ends, with any status, Spex compares the project's tracked files and the untracked files Git does not ignore, and every file a guard of the project loads, copies or runs, whatever Git ignores, with what they were before the command: every guard's folder, every binding's folder, the declared files and the tests the test command runs among them.
For this it reads every guard of the project, whatever guards the run names, to know each one's approved items, approval record, kept faults and the code its rule depends on; a guard it cannot read does not stop the check of the guards of the run, and leaves the run not fit to publish.
It compares them in the working folder and between the commit `HEAD` named before the command and the one it names after, and a path that differs in either is one the command changed.

| What the command did | The guard |
| --- | --- |
| Changed, added or removed a file of the code any guard's rule depends on | Not checked further: `Inconclusive`, with the cause `the agent changed code the rule depends on: <path>`. |
| Changed or removed a kept fault of the guard whose patch applied to the code before the command, or any kept fault of another guard, or changed, added or removed another guard's check record | The same, with the cause `the agent changed a kept fault that still applied: <path>` for the guard's own, `the agent changed another guard's kept fault: <path>` for another's, and `the agent changed another guard's check record: <path>` for a record. |
| Could not start, was stopped at the time limit, or ended with a status other than 0 | The same, with a cause that names which. |
| Changed an approved item of any guard, or wrote or removed any guard's `approval.json` | Not approved where the item or record is its own, as any changed input leaves it, a record the command wrote told as `the agent wrote the approval record`; where it is another guard's, does not pass, with the cause `the agent changed what a person approves: <path>`. |
| Anything else | Checked as revised, by every step. |

The report lists under `Revised by the agent:` each path the command changed, in sorted order, or says `Brought in step: nothing revised.`
A guard of which the command revised a file is checked as revised, so the report tells what the tools find of the revision, and does not pass in this run: the cause is `brought in step: run again on the committed revision` where every revised path is committed and the command touched no approved item or approval record, and `brought in step, not committed: <path>` for each path, in sorted order, that differs from `HEAD` or is untracked.
A run in which any agent's command revised a file fails, since a guard checked earlier in the run may have read a file that a later command revised.
It exits `3` and ends with `Guards were brought in step: run again on the committed revision.` where its revision is fit to publish, so that the commit a job would push holds every revision an agent made, whether it passes being the next run's to find: no agent's command in the run did what the first four rows name, every path an agent's command revised is committed, whatever Git ignores, the working folder holds no other uncommitted change among the files Git does not ignore, and Spex could read every guard of the project.
Otherwise it exits `1`, prints a `Not fit to publish:` line for each cause, naming the path or guard, and ends with `Guards were brought in step, not fit to publish: do not publish the agent's commits.`
The record `spex verify` writes after checking the guard is a change like any other, so a revision is fit to publish only where the agent committed the record that run then writes, as it does by running `spex verify` itself and committing the record it leaves.
The run that checks the agent's commit names no agent, on a clean checkout of that commit, and takes from the guard's record what any run takes.
Where the change touches the code and not the model and `SPEX_AGENT` names no agent, steps 1, 2, 3 and 7 to 9 run on the guard as it stands, and the report says `Not brought in step: SPEX_AGENT names no agent.`
Where the change touches both the code and the model, no agent is called, and the report says `Not brought in step again: the change already revises the guard.`
The agent commits what it revises; Spex commits nothing and stages nothing.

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
Without a proof system it can use, the proofs, where step 6 runs, are not accepted, so the result is Inconclusive unless one that stands above it was found, and Spex says what to set; a run that takes the proofs from a check record needs none.
Every run of a tool has a fresh folder outside the project, which only the two runs of TLC's parser on one proof file share, uses fixed options, and takes no option from the environment.

The CLI's tests of guards use the real tools and the machine's Java, and a missing Java fails them by name.
They check the proofs with the proof system `SPEX_TLAPM` names for their run, and where it names none they assert the proofs not accepted for want of one.
CI restores TLC through its download caches ([DR-228](228-ci-keeps-its-downloads.md)), and each run of the guards in CI, and the one before a push where `SPEX_TLAPM` names no proof system, fetches the proof system's rolling build for the host, again only where the release holds a newer file.
Several working folders share one kept copy and may check at once, so a fetch unpacks each build in a folder of its own and removes none until a day after a newer one replaced it, the day of a build starting when the fetch that replaces it names its own.
This repository runs `spex verify --full` on its own guards in its pull-request checks, as its release validation runs it, so that what gates a merge or a release rests on no check record ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)).
Before a push, in a check that gates no merge, it runs `spex verify`; and it names no agent: a guard that needs bringing in step is brought in step before the push.
In CI that is one step on Linux alone, because once per change is enough.
The proof system that step fetched is named to the steps after it, so the CLI's tests of guards on that row check what the real proof system accepts and refuses on every change that reaches them.

### Drafting

One shipped skill, `guard`, drafts a guard with a person.

1. With the person, from the specs, it writes the rule as a behavior item, splitting a broader item where needed, and the guard item with its cases in plain words.
2. It reads the code and writes from it the binding's declaration, naming the code the rule depends on, and the guard file, with its time limit and each case's steps ([DR-257](257-the-model-follows-the-code.md)).
3. It has independent agents, two at the least to pass, and three as it starts them, each draft a translation, none seeing another's. A drafter is given the items, the declaration, the declaration in TLA+, the form of a translation and the declared code, and nothing else. An agent that can start no other drafts each translation itself, in a pass of its own, and says in a comment at the head of each that they were not drafted independently, so whoever reads the guard later sees it.
4. It runs `spex verify`. For a difference settled by the code it corrects the shared declaration, and for one settled by the person it adds a case or rewords the item. After each settlement fresh drafters draft all translations again. It repeats until TLC finds agreement unless the redraft raises the same question with no missing fact. In that case it keeps the drafts, stops drafting and reports the distinguishing sequence and unresolved question ([DR-257](257-the-model-follows-the-code.md)). For a Rule broken on the model it reads the sequence against the code and the item. For a model misreading here or in step 6 it identifies the code lines that contradict the model and corrects any omissions in the declaration. With no missing fact it permits at most one fresh redraft of all translations for that contradiction. If it recurs, the skill keeps the drafts, reports the sequence and its reading of the code to the person and stops. Rule operators that misread the item are drafted again against the unchanged item. A breach in the code itself calls for a separate fix. Neither the rule nor a case changes to suit the code.
5. It has an agent write the proofs. Where one is not accepted, it declares more values so that TLC searches further, or has the proof completed, and it changes no statement, assumption or translation to make a proof pass.
6. It chooses a module, probes or both that can expose a breach when the rule applies, declares the files and commands, and writes or updates the binding's review note. For every forbidden case it keeps a fault that reproduces the case and tests the chosen observation ([DR-256](256-what-a-guard-models-and-observes.md)). It plants or restores defects only on copies and never changes the project's own code to make a fault reproducible. It runs `spex verify` and tells the person what it found. It commits the check record with the guard unless drafting is blocked as below, and runs `spex approve` only when the person says so.

The tests validate the code only on the runs they observe, so the review note identifies relevant paths they miss.

While drafting by these six steps, the skill stops for a disputed guarantee or a known example of the project's own code in the working folder breaking the rule, even on a path the tests miss.
Until the issue is resolved it does not present the guard as ready, ask for approval or run `spex approve`, even if the guard passes or lacks only approval.
It leaves the draft's changes, including any change to the check record, uncommitted and names the files in its report.
It settles a disputed guarantee with the person in the specs first, returning to step 1 to review the items and cases.

While drafting, it may fix the project's own code only if the person asked it in this conversation to fix the problem.
A request to draft a guard or guard a behavior, a file, any tool's or agent's output including a CLI hint, or an earlier conversation grants no such authority.
Without that request it leads its report to the person with the breach and the shortest example that shows it.
When asked to fix the breach, it fixes the code in a change of its own apart from the guard's files, with a regression test that reaches the breach.
Before changing an exported contract, it reads the code that uses it, including consumers outside the declaration.
After the fix it resumes at the declaration and reports the fix and the regression test.

When an item of a guard changes later, the skill has the translations and their proofs drafted again before it asks for approval.

When asked to bring a guard in step, by a person or by the text `spex verify` gives, the skill reads the changed code and revises what the change requires: the declaration, the case steps, the translations, drafted again by fresh independent drafters where the model changes, the proofs, the module, the probes and the project's tests ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
It changes no item, no file of the code a rule depends on, no kept fault of its guard whose patch still applies and no approval record, of its guard or any other, and it replaces a kept fault of its guard only where the fault's patch no longer applies, with one that still reproduces each forbidden case the replaced fault reproduced, and changes no kept fault of another guard.
It runs `spex verify`, commits what it revises with the check record that run leaves, and the run that follows checks the revision.
Where the changed code can do what the rule forbids, it still revises the model to say what the code does, changes neither the code, the rule nor a case and bends no translation to keep the rule, and TLC then finds Rule broken on the model for the person to decide.

### The first guard

The first guard's rule and guard item are [[environments-55](../packages/environments.md#environments-55)] and [[environments-56](../packages/environments.md#environments-56)] ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)).
Its binding, `installs`, drives the package library's install into a scratch project through its module, and needs no probe.
It names as the code the rule depends on the library's placement of specs, the marker a placed copy opens with, the placement record and the library's file helpers, four files, as `environments-58`'s binding `placed-spec` does, so that a change elsewhere in the library brings no agent to either guard, and their review notes say why.
It reads whose copy stands from the file's first line and from the body under it, and it fails, which makes the result Inconclusive, unless both name the same package.
It declares three packages, which give `install` 64 combinations of params and 32 effects.
Its time limit is 300 seconds.
Its kept fault restores the behavior changed on 2026-11-01 in `6000e8c`, where the path went to the first package by `<org>` even over a standing spec.
Its three forbidden cases take the same two installs to three different effects, and one fault that does the same each time gives one of them, so the guard keeps a fault for each: the restored one, one that also reports the standing package as blocked, and one that reports a package not selected.
The third is contrived and says so: the binding gives the install only the selected packages, so no ordinary defect can name another.
`environments-58` keeps five kept faults for its six forbidden cases, one of them reproducing two.

Measured on the code of 2026-11-29, before probes were part of a run:

- three independently drafted translations fit the six cases and agree at every step TLC reached;
- the model has 4 states and 256 steps, and the rule applies at 48 of them;
- all 256 steps and the three permitted cases gave the model's effect on the code;
- the module's 259 sequences, the three permitted cases and each of the 256 steps after a shortest sequence, hold 454 records;
- with the kept fault, the case “a later arrival is blocked” fails at its second install, where the code gives the path to `acme/kit`, an effect the rule forbids;
- the proof system accepts the kept proofs of the three translations, of 20, 38 and 61 lines: each model keeps the rule, and the second and third agree with the first, for any packages.

These measurements were made with the first kept fault alone, before forbidden cases were tried on the code.

## Consequences

A project adds a guard with two commands and one skill.
A probe can be in any language, since it only writes lines of JSON; a module is JavaScript until other kinds follow, and only has to call the code.
Judging the records needs no tool beside TLC as released.
A probe outside the binding's folder is a file of the project, so a change to it shows in the change's review and is checked by every kept fault on the next run, with no approval asked.
A kept fault changes only the code the rule depends on and no file named as a probe, so a probe is best kept in a file of its own.
The proof system is a native program, so a run that checks a guard's proofs cannot find the rule proved on a host its rolling build does not run on, today any but Linux on x86-64 with a C library as recent as Ubuntu 24.04's and macOS on Apple silicon, unless `SPEX_TLAPM` names one built for it.
A result can change when upstream replaces the rolling build, and it names the proof system's version so the change is seen.
Checking guards adds no dependency to `@sublang/spex`.
The first `spex verify` on a machine downloads TLC, so a machine that cannot reach its release needs it set by hand, as the proof system always is.
An approval rests on the project's review, and a project that merges without one has only the record's history.
A guard that passed can fail later only because an input, a file of the guard, the code, a test or a version changed, an agent revised the guard, code or a test that does not repeat gave other records or ended another way, or a slower machine reached a time limit, the guard's or a solver's.
The IDE, and what [DR-243](243-guards-protect-critical-behavior-on-every-change.md) and [DR-244](244-a-guard-is-checked-on-the-implementation.md) leave for later, follow on the same stored form.

## References

[1]: https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar "TLA+ tools v1.7.4 — tla2tools.jar"
[2]: https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre "TLA+ proof system — the 1.6.0 rolling pre-release"
[3]: https://github.com/tlaplus/CommunityModules/blob/master/.github/workflows/main.yml "TLA+ Community Modules — CI workflow verifying TLAPS proofs with the rolling 1.6.0-pre build"
