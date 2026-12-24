<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-258: A Guard Keeps in Step with the Code

## Status

Accepted (2026-12-10); revised (2026-12-24).
Amends [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md).
Amended by [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md), [DR-265](265-checks-follow-what-a-change-can-affect.md), [DR-272](272-the-guard-skill-brings-a-guard-in-step.md).

## Context

A model that falls behind the code it follows ([DR-257](257-the-model-follows-the-code.md)) can reject a harmless change or pass on observations that have lost their meaning.
Agents change code often enough that asking a person to approve every revision of a model, binding or probe would invite unread approvals or abandoned guards.

## Decision

### Approval

A person's recorded approval covers only the guard item with its cases, the rule and each item either cites directly.
Following citations further could require renewed approval for changes across much of the project.
Before writing the items' digests to `approval.json`, `spex approve` prints a review.
A first approval, an unreadable last record and `--full` print the whole review: the guard item's sentence and the rule, each case's kind, label and words above its steps, the other input labels and the comparison with the last approval where available.
Otherwise the review reports in one line that no approved input changed, or shows each changed input and names the unchanged items by their files, so that a person reads the difference and not the whole again.
A changed input's earlier wording is found in the repository's own Git history by the digest the record holds and marked against the current one; where only white space differs, the current wording is shown with a notice.
Either review records approval at once; a missing earlier wording never holds it back.
Printing the steps lets a person inspect the drafter's reading because no tool establishes that the steps mean what the words say, so where inputs differ the review of what changed prints the cases with their steps if the guard item changed or was added, and otherwise names the guard file and says its steps were not compared.
Ignore old file entries when comparing approval records and omit them on rewrite.
Report changed, added and missing inputs and require fresh approval when they differ.

That approval excludes the guard file, translations, proofs, kept faults, the binding with its probes and review note, project code and tests, test output and tool versions.
Including versions would make approval depend on the machine.
A proof carries no independent meaning because Spex supplies its statements and restricts what it may assume.
The checks of [DR-244](244-a-guard-is-checked-on-the-implementation.md) constrain the other files, leaving reviewers to look for misread steps or a weakened binding or fault in the diff.
Spex can compare digests but cannot identify the approver, so authority rests on review of the committed record and any repository restrictions on who may change it.
While drafting, the skill may record approval only on the person's express authorization for these inputs in this conversation [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
Removing a guard by deleting its folder also requires a person's approval.

### Protected code and faults

The binding's optional `code` names files or folders among or under its `files` that hold the steps the rule depends on.
If `code` is omitted or empty, include every file listed in `files` or under a listed folder.
Whether `code` is explicit or implicit, always exclude probes, even through links.
A kept fault changes only existing files of that code, never the binding or a probe even through a link or another letter case.
Changing a helper that prepares test observations could fake a forbidden effect.
Since a kept fault cannot touch a probe file, probes are best kept apart from code a fault may need to change.

### Bringing a guard in step

A person asks their agent to bring a guard in step with a change to the code, and the agent follows the `guard` skill ([DR-272](272-the-guard-skill-brings-a-guard-in-step.md)) [[agent-skills-16](../packages/agent-skills.md#agent-skills-16)].
Spex calls no agent, and its checks hold whoever wrote the revision.

The agent reads the changed code and revises the declaration, case steps, translations, proofs, module, probes and project tests as needed.
Where the model changes, fresh independent drafters draft the translations again.
To prevent passing by changing what is guarded, the agent never runs `spex approve` and changes no item, no guard's protected code or approval record and no other guard's check record or kept fault.
It leaves every applicable fault of its own guard intact and replaces each fault that no longer applies with one reproducing all the forbidden cases it reproduced ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
It adds a fault for a forbidden case none reproduces, as when a fix ends what the code itself did.
If the changed code breaks the rule, model it faithfully, never bend a translation to make the rule hold, and leave the code, rule and cases alone.
Leave TLC's **Rule broken on the model** and its sequence for the person when the search exposes the breach.

The agent runs `spex verify` on its assigned guard and commits its revision with the resulting check record, apart from the change to the code, so that a reviewer can tell the two.
Before it reports, it compares everything it changed since it began, committed or not, with these limits.
Neither guard command stages or commits files.
Committing is the project's act and reviewers must see the changes.

### Checking a revision

In CI a project runs `spex verify` after lint and tests with Java and the proof system.
The deciding run is on a clean checkout of the commit under review.
At any failing status a person reads the report.

## Consequences

A code change alone requires no renewed approval.
An agent's revisions need not repeat, but the checks apply regardless of authorship.
This repository's validation policy is in [DR-252](252-a-guard-is-kept-beside-the-code.md).
