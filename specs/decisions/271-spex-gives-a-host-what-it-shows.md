<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-271: Spex Gives a Host What It Shows

## Status

Proposed (2026-12-24).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-259](259-guard-relationships-are-read-not-marked.md), [DR-268](268-a-program-reads-a-guards-report-as-data.md), [DR-270](270-spex-gives-the-agents-what-it-derives.md).

## Context

A host, such as the IDE, reads a project's guards through `readGuards` ([DR-259](259-guard-relationships-are-read-not-marked.md)).
It now wants to let a person approve a guard, check it and read what the check found, without a terminal.
Four things it needs are missing or stand only in printed words:

| Need | Today |
| --- | --- |
| The review a person reads before approving | `spex approve` prints it and records the approval at once [[guards-16](../packages/guards.md#guards-16)]. A host that shows the review and then runs the command may record an approval of words that changed in between. |
| Whether a run still speaks of the guard as it stands | The report file holds no digest of what its run rested on [[guards-97](../packages/guards.md#guards-97)]. The check record cannot stand in: a run that does not pass may rewrite or remove it, and a guard that cannot be checked leaves it [[guards-76](../packages/guards.md#guards-76)]. `readGuards` takes the digests of the guard as it stands and returns only their comparison with the record [[guards-73](../packages/guards.md#guards-73)]. |
| What the run did to the check record | Printed lines alone [[guards-62](../packages/guards.md#guards-62)] [[guards-76](../packages/guards.md#guards-76)]. |
| What a result assumes, and the rest a person reads | The printed report, which no file keeps [[guards-41](../packages/guards.md#guards-41)]. |

The printed report's wording is no interface ([DR-268](268-a-program-reads-a-guards-report-as-data.md)), so a host may not take any of these from it.
A host also sends requests to agents that use the `guard`, `guard-candidates` and `guard-history` skills.
Spex places a skill for agents only as a public entry of an installed spec package ([DR-174](174-what-a-package-provides-is-placed.md)), and the three ship outside any package ([DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md)), so a host cannot count on its agents having them.

## Decision

Where a host shows or records what Spex decides, Spex gives it as data or does it under a condition the host names.
A host takes each fact of a guard from data and shows printed text unchanged.

### The review as data

- `spex guard review <guard>` prints as JSON what a person needs to approve a guard, more than either review `spex approve` prints [[guards-16](../packages/guards.md#guards-16)], and writes nothing.
- It holds each approval input [[guards-14](../packages/guards.md#guards-14)] with its label, its digest, its item, path and line and its words whole, and how it stands against the last approval: the same, changed, added or gone.
- A gone input keeps its label and the digest last approved, and has no place or words of its own.
- For a changed or gone input it holds the earlier words where the project's history has them, and says so where it has not.
- It holds each case with its kind, label, words and steps, the state of the approval, and each cause for which the guard cannot be approved.
- It holds one **token**: a digest of the inputs' words, the cases with their steps and the last approval record as they stand.
- The earlier words are no part of the token: the last record's digests fix them wherever the history holds them, and a change in what the history holds changes nothing a person approves.
- It exits `0` whatever the review holds, as `spex guard read` does, and `1` for a name that is no guard or a review it cannot form.
- It asks Git for the earlier words, as `spex approve` does. Under `spex guard`, a program is therefore run by `spex guard tools`, by this command and to find the root, and by nothing else.

### An approval under the review that was read

- `spex approve --expect <token> <guard>` records the approval only where the inputs' words, the cases with their steps and the last approval record still give the token.
- Directly before it writes, after the history has been read, it reads the inputs, the cases with their steps and the last record again and takes their token anew.
- On a difference it writes nothing, prints `spex approve: <guard> changed since it was reviewed` on standard error and exits `2`, a status no other case of the command gives. That refusal may follow a review already printed.
- The comparison finds what differs at that read. A writer between that read and the write is not excluded.
- An approval that would leave the record as it is stays no change, with or without the option.
- Without `--expect` the command does what it did, and a guard that cannot be approved is refused as before.

### What a run rested on

- A guard's report file gains `inputs`: one object of named digests, of what the verdict rests on that Spex digests.
- They are the model's files, the code the rule depends on and the kept faults' inputs, as the check record counts them [[guards-75](../packages/guards.md#guards-75)], and the approval inputs with the approval record, an absent record having a value of its own.
- They are the digests of the bytes the run loaded and copied, not of the files when it ended.
- `readGuards` gives `inputs` in the same form for the guard as it stands, whether or not a check record is there, and `spex guard read` prints it with the rest.
- Either is `null` where Spex could not establish it. A reader compares two objects that are both there, and takes a `null` as nothing to compare.
- Equal objects say that those files, as each was read, match. They say nothing of the tools, of a file the digests do not count or of what the code loads from outside the project.
- A reader compares the two objects whole and reads no member. Spex may add a member, after which an older report compares unequal, which errs toward checking again.
- The report file holds no time. A host that shows a report's age takes it from the file.

### What the run did to the check record

- The report file gains `record`: whether the run wrote the check record, removed it, left it as it was or could not write it, with the cause the system gave.
- It also says where the earlier record could not be read, and where the proofs were not accepted over a record that covered this model, the two further things the report's `Check record:` lines tell.

### The printed report, kept

- `spex verify --output` leaves each guard's block of the printed report, whole whatever the terminal shows, as `report.txt` beside the report file.
- It is for a person to read. A host shows it and takes no fact from it.
- It is written before `report.json`, so the report file still marks a guard's result as whole.
- A `report.txt` that cannot be written is an output failure as a report file's is: the run names the file and exits `1`, and leaves no `report.json` for that guard.

### The skills as a spec package

- The three guard skills are also published as one spec package, `sublang/guard-skills`, built from `skills/` at a release, its `main` naming `skills/guard`, `skills/guard-candidates` and `skills/guard-history`.
- Its version rises whenever one of the three does ([DR-249](249-a-skills-version-rises-with-its-content.md)).
- A playbook that runs them is another package, which requires this one. A dependency's public entries are placed as a direct request's are ([DR-266](266-spec-package-format-3.md)), so one request places both.
- That playbook is named `guards`: its launcher is placed as a skill under the playbook's id, and an environment refuses two exported skills of one name [[environments-6](../packages/environments.md#environments-6)], so `guard` would clash with the skill.

### Declined

- **A library call that approves.**
  `readGuards` reads files, starts no process and writes nothing ([DR-259](259-guard-relationships-are-read-not-marked.md)), and a review runs Git over the history for up to seconds, which a host must not do inside its own process.
  A command keeps one path for the approval, with and without a host.
- **A lock on the approval record.**
  A guard's folder holds no file but its own [[guards-1](../packages/guards.md#guards-1)], and a lock file there would make a reader refuse the guard.
  The read directly before the write is the protection the command can give without one.
- **A listing of digests for the host to compare one by one.**
  Which files a verdict rests on is the CLI's to say, and a host that named them would be wrong at the next addition.
- **A failed run noted in the check record.**
  The record is committed evidence of what was established ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)), and a run that did not pass on one machine is no fact of the project.
- **The report as JSON on standard output.**
  As [DR-268](268-a-program-reads-a-guards-report-as-data.md) has it: the data's reader needs the files beside it.
- **The playbook in this repository.**
  A playbook is compiled and run by an engine the CLI does not depend on ([DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md)).

## Consequences

- The report file gains two keys and keeps its format number [[guards-99](../packages/guards.md#guards-99)]. Two runs on the same files no longer leave the same bytes where the first wrote the check record and the second left it, so the test that compares two `--full` runs [[guards-98](../packages/guards.md#guards-98)] changes with it.
- `readGuards` gains a field, which is part of the public release contract, and takes the model digest where no check record asks for it.
- `spex approve` gains a third exit status, and `spex guard` a command that reads Git history.
- On acceptance the items on the approval, the exit statuses, the output folder with what an unfinished guard's folder holds, the report file and `readGuards` change, an item is added for `spex guard review`, and the records this one amends are rewritten to what stays in force.
- A token says that the inputs' words, the steps and the last record did not change. It covers neither the earlier words nor the guard's other files, and it does not say who read the review: authority stays with the committed record ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
- An approval from a terminal that changes the record between a host's review and its approval refuses the host's, and the person reads the review again.
- The skills ship two ways from one source. A reader who installed a skill by hand keeps that copy in the agent folder, and the package's is left out there.
- The playbook package is the Playbook repository's to decide and publish, as `sublang/guards`. Its reference packages today require only the playbooks they call, so that rule must admit a package of skills. Until both packages are published a host can show, approve and check, and its requests to agents for guards wait.
- A host adopts these with a CLI release ([DR-255](255-two-repositories-spex-and-spex-ide.md)).
