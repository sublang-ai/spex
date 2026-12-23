<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-258: A Guard Keeps in Step with the Code

## Status

Accepted (2026-12-10); revised (2026-12-23).
Amends [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md).
Amended by [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md), [DR-265](265-checks-follow-what-a-change-can-affect.md).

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

A project can use its existing agent by naming its command in `SPEX_AGENT`, keeping agent SDKs out of the CLI ([DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md)).
Spex calls it only in a run given `--revise` ([DR-265](265-checks-follow-what-a-change-can-affect.md)).
The agent never judges the guard or supplies its report because a check must be independent of the agent's sign-in and judgment.
When [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md) calls for the command, Spex runs it at the project root without a shell, under the guard's time limit and with `SPEX_AGENT` removed from the inherited environment to prevent recursion.
On standard input it names the guard and rule and asks the agent to follow the `guard` skill and commit its revisions with the check record.

Whether called by Spex or asked by a person, the agent reads the changed code and revises the declaration, case steps, translations, proofs, module, probes and project tests as needed [[agent-skills-16](../packages/agent-skills.md#agent-skills-16)].
Where the model changes, fresh independent drafters draft the translations again.
To prevent passing by changing what is guarded, the agent never runs `spex approve` and changes no item, no guard's protected code or approval record and no other guard's check record or kept fault.
It leaves every applicable fault of its own guard intact and replaces each fault that no longer applies with one reproducing all the forbidden cases it reproduced ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
It adds a fault for a forbidden case none reproduces, as when a fix ends what the code itself did.
If the changed code breaks the rule, model it faithfully, never bend a translation to make the rule hold, and leave the code, rule and cases alone.
Leave TLC's **Rule broken on the model** and its sequence for the person when the search exposes the breach.
The agent runs `spex verify` only on its assigned guard without `--revise` and commits its revisions with the resulting check record.
Neither guard command stages or commits files, and Spex never restores the agent's work.
Committing is the project's act and reviewers must see the changes.

### What counts as the command's work

Compare working files by path, bytes and mode or link text before and after the command whatever its status, and separately compare both `HEAD` trees to catch commits even if working files were restored.
Include tracked files, unignored untracked files and everything any project guard loads, copies or runs, even for guards outside the run and even if ignored.
Count additions and removals as changes.
Read approved items from both commits when their files differ.
Identify protected code under both the earlier and later declarations and files, and under the earlier declarations applied to the later files, so moving a boundary cannot hide a change.

Stop checking the assigned guard and report `Inconclusive` for a change to protected code, a fault of that guard that applied before the command, any other guard's fault or check record, or failure of the command itself.
Otherwise check the revised guard, withholding approval for a change to its own approval inputs or record and denying a pass for changes to another guard's approval inputs or record.
Report the revised paths and identify uncommitted revisions regardless of the outcome.
Attribute further differences seen before the next command or at run end to the preceding command, apart from Spex's own record writes.
Judge them for revision reporting, pass reasons and publication against that command's guard and the patches that applied before it, without changing the decision to check it or repeating its checks [[guards-65](../packages/guards.md#guards-65)].

### Publishing revisions

Apply [DR-243](243-guards-protect-critical-behavior-on-every-change.md) even when the revised guard would otherwise pass.
In CI a project runs `spex verify` after lint and tests with Java and the proof system, adding `--revise` if it uses an agent.
Push the agent's commits to the change's branch only on exit `3`, which means the revision is fit to publish regardless of whether the revised guard will pass.
This requires successful agent commands, no prohibited change under [[guards-65](../packages/guards.md#guards-65)] and a readable declaration, guard file and items for every guard in the project before and after each command.
Every revised path must be committed even if ignored, with no other uncommitted change among files Git tracks or does not ignore.
An unfit revision gives exit `1` with reasons and an instruction to withhold it.
At any failing status other than `3` the job pushes nothing and a person reads the report.
The deciding run repeats lint, tests and ordinary verification on a clean checkout of the published commit without `--revise`.

## Consequences

A code change alone requires no renewed approval.
An agent's revisions need not repeat, but the checks apply regardless of authorship.
This repository's validation policy is in [DR-252](252-a-guard-is-kept-beside-the-code.md).
