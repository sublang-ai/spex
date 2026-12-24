<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-252: A Guard Is Kept Beside the Code

## Status

Accepted (2026-11-25); revised (2026-12-24).
Amends [DR-145](145-merge-on-green.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-199](199-release-gated-full-validation.md), [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md), [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-244](244-a-guard-is-checked-on-the-implementation.md).
Amended by [DR-256](256-what-a-guard-models-and-observes.md), [DR-257](257-the-model-follows-the-code.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md), [DR-264](264-checks-for-skills-and-documentation.md), [DR-265](265-checks-follow-what-a-change-can-affect.md), [DR-268](268-a-program-reads-a-guards-report-as-data.md), [DR-270](270-spex-gives-the-agents-what-it-derives.md), [DR-272](272-the-guard-skill-brings-a-guard-in-step.md).

## Context

A project needs to keep a guard with the code and check it without a running app, account or language model in the CLI.
The rule and cases belong in the spec package, but the binding and faults refer to project files and change with them.
A build left in the working folder might predate its sources.

## Decision

Extend the CLI ([DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md)) with `spex approve` for the person's approval ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
Ship `guard` as an Agent Skill ([DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md)) that drafts with a person and needs `spex`, Java and, for fresh proof checks, a proof system.
For `spex verify` use [DR-244](244-a-guard-is-checked-on-the-implementation.md) for the checks, [DR-243](243-guards-protect-critical-behavior-on-every-change.md) for the pass rule and [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md) for the evidence a run reuses or records.
Within the project these two commands write only their respective records [[guards-28](../packages/guards.md#guards-28)].
[DR-258](258-a-guard-keeps-in-step-with-the-code.md) assigns responsibility for committing revisions.

### Files beside the specs

Commit `guard.yaml`, translations, proofs, fault patches and the records under `guards/<guard item ID>/` [[guards-1](../packages/guards.md#guards-1)].
Keep the shared declaration, optional module and review note in `guards/bindings/<name>/`.
Give each case exactly one entry of typed steps in `guard.yaml` under its label and check the correspondence both ways at load time so every case is visible to the reader.
Never repeat in the guard file whether a case is permitted or forbidden.
The guard file's time limit applies separately to each invocation of TLC, its parser or the proof system, each build or test command and each copy's module process.
Keep one TLA+ translation per file and its proofs in a corresponding file, generating the declaration and statements deterministically when needed instead of maintaining copies.

### Binding and observations

The binding declares values, events, files to copy and any build commands, with `probes` and their `tests` command together or neither.
Declare the code the rule depends on as [DR-258](258-a-guard-keeps-in-step-with-the-code.md) specifies.
A guard can load before its binding has either a module or probes ([DR-256](256-what-a-guard-models-and-observes.md)), so its cases and translations can be checked first.
If both are absent, validation finds a failing binding [[guards-36](../packages/guards.md#guards-36)].
A JavaScript module starts each sequence afresh, drives events and returns observed effects.
Allow probes in any language in the binding or among the declared files because some builds compile tests only from particular locations.
Name every file that writes or computes a probe record, including helpers, excluding a test that only supplies values to probes.
Compile or load probes only in tests and append JSON lines for sequence boundaries and events to a file per process under `SPEX_RECORDS` so processes need not coordinate sequence names.
Have probes write nothing when `SPEX_RECORDS` is unset, preserving ordinary test runs.

### Comparable copies

For validation, build fresh copies of the declared files and binding outside the project, one for the code and one per fault tried, applying each patch before building.
Refuse an OS temporary folder inside the project and keep `--output` output outside it even for ignored directories.
A copy must never include itself, and no reliable test separates kept output from project files inside the project.
A mark on kept output decides only which folder a later run may replace.
Follow links within the project, refusing loops and links out so the copy does not rely on files outside a checkout.
Preserve file bytes and permission bits and the modes of corresponding folders up to the project root so code encounters the same access restrictions.
Preserve neither times, owners nor links as links, and allow patching a read-only file on the copy.
Check the binding's file set and bytes and the probes' bytes against what the run loaded.
Before patching require the same files, bytes and modes as in the unmodified copy so the comparison never mixes versions of those inputs.
Never try a fault without the unmodified copy.
These comparisons cover only what Spex copies, so linked `node_modules`, command outputs and invoked programs can vary [[guards-12](../packages/guards.md#guards-12)].
Detection of project files loaded outside the copy is limited to the module process's main thread [[guards-13](../packages/guards.md#guards-13)].

Run the module and the project's tests in separate processes where present, giving only the test command an empty records folder outside the copy.
Stop a command or process at its time limit and stop the descendants Spex can find even when the command finishes on its own.
Read the tests' records after cleanup.
Spex can miss a descendant that leaves its group on macOS, one that leaves its group and clears the folder marker on Linux, or one left on Windows when its parent command exits on its own.
A detected leftover from the tests makes their evidence incomplete because stopping it can cut off records.
A test can fail for an unrelated reason or because one of its own assertions caught the fault.
Neither test status nor a binding failure establishes a breach or erases one already shown by judged records.
Use completed module sequences and the tests' readable evidence even after failure or timeout, applying [DR-244](244-a-guard-is-checked-on-the-implementation.md) to gaps.
Report the cause and follow the result precedence of [DR-243](243-guards-protect-critical-behavior-on-every-change.md) and fault test of [DR-244](244-a-guard-is-checked-on-the-implementation.md).

### Tools

Ship no TLA+ tools with Spex and add no package dependency for guards.
Of these commands only `spex verify` requires Java 11 or later and TLC, once a guard loads [[guards-9](../packages/guards.md#guards-9)].
Use the jar named by `SPEX_TLC_JAR` where supplied, flagging the jar as unpinned if its digest differs.
Otherwise use a digest-checked copy of TLC 2.19 from TLA+ tools v1.7.4 [[1]] under the Spex home, downloading it if needed.
Use only the proof system `SPEX_TLAPM` names [[guards-47](../packages/guards.md#guards-47)].
Follow the community's use of the rolling `1.6.0-pre` build [[2]] [[3]] because pinning it would mean hosting a copy or relying on an older release upstream no longer tests.
Explain missing tools, distinguishing inability to check without Java or TLC from inability to accept fresh proofs without a working proof system.
Have the `guard` skill check Node, `spex`, Java and the proof system once before drafting, fetching nothing, with Java and the proof system as `spex guard tools` finds them ([DR-270](270-spex-gives-the-agents-what-it-derives.md)), so a person who asks only for a guard learns what is missing before any work [[agent-skills-27](../packages/agent-skills.md#agent-skills-27)].
With the person's agreement in the conversation, and never where no person answers, the skill fetches Spex, installs Java through the machine's package manager or unpacks the rolling proof build into a new folder outside the project; Spex itself still installs and downloads no proof system.
Use fixed tool options independent of environment overrides and fresh folders outside the project, sharing one only between the two parser runs on a proof file [[guards-40](../packages/guards.md#guards-40)].

### This repository

Run `spex verify` before a push except for the changes covered by the reduced checks of [DR-264](264-checks-for-skills-and-documentation.md).
On a pull request run `spex verify` on each guard the change affects ([DR-265](265-checks-follow-what-a-change-can-affect.md)).
Run `spex verify --full` in the full checks of a release or a maintainer's request ([DR-199](199-release-gated-full-validation.md)) so publication depends on a fresh model check and proof of every guard, whatever its committed check record says.
Bring guards in step before pushing.
The full checks run the repository's guards once on Linux with Node 22, and maintainers can request them separately for tool or installation changes [[release-34](../packages/release.md#release-34)].
In CI fetch the proof system before the CLI tests on Linux with Node 22 so they exercise real proof acceptance and rejection even when every guard can reuse its proofs.
The guard integration suites run real TLC on the machine's Java and fail with an error naming Java if it is missing.
They check proofs with the proof system `SPEX_TLAPM` names.
Where it names none, they check that a fresh run of the proof step reports the proofs as not accepted for lack of a proof system.
For guard checks, CI uses download caches for TLC ([DR-228](228-ci-keeps-its-downloads.md)), and pre-push fetches the rolling proof build when `SPEX_TLAPM` names none.
Refresh a cached proof system only from a newer release file and unpack each build separately.
Keep each replaced build for at least a day after replacement so concurrent checks can finish [[release-35](../packages/release.md#release-35)].

### Drafting authority

Follow [DR-257](257-the-model-follows-the-code.md) from settling the items with the person through the declaration, guard file, independent drafts and resolution of disagreements, including when to stop.
Have agents write fresh proofs after the code has matched the translations' model ([DR-244](244-a-guard-is-checked-on-the-implementation.md)).
If an item subject to approval changes, redraft translations and proofs before asking for approval again.
When proofs are not accepted, follow the remedy for the reported cause in [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].
At a failed obligation, check for overlapping `CASE` arms with different results.
If the translation relies on arm priority, report the input and arms and follow [DR-257](257-the-model-follows-the-code.md) for a misreading of the code or item.
Otherwise declare more values for TLC to search or have the proof completed.
Never change a statement, assumption or translation to make a proof pass.
Choose and document evidence under [DR-256](256-what-a-guard-models-and-observes.md), plant or restore faults only on copies and never change project code to make a fault reproducible.
Run `spex verify`, report the findings to the person and commit the guard with any check record it leaves.
Approval requires its own authority, and bringing a guard in step follows the separate limits and commit rule of [DR-258](258-a-guard-keeps-in-step-with-the-code.md).

The agent models and Spex judges.
Model precisely what the code does at the level the rule needs, without looking for bugs or judging whether the code is right.
An agent that decides what counts as a bug can take its own misreading for one, and its opinion would then stand in for the check.
Relay what Spex finds as Spex finds it.
The agent settles only whether the model reads the code and the item right ([DR-257](257-the-model-follows-the-code.md)).

A guard records what must hold, so what the code does today decides whether the guard passes and never whether it can be finished.
Where Spex finds the rule broken or the code short of a case, finish every part of the guard but the proofs that Spex cannot check yet, then offer the guard for approval and commit as usual.
Tell the person what was not tried, that the guard fails until the code or the case changes, and that they can commit it now or with that change.
Demand no fix or regression test, since the guard holds what Spex found and will check the repair.
Have proofs written only once the code matches the model, and none while a finding stands, because its remedy may change the model.
A violation shown on the code is sound without a redraft of the model to follow it.
Offer no guard whose translations are still too few or in disagreement, because its finding rests on one reading.
A case and an item that disagree are the person's to settle, since no change to the code can mend them.

Settle a disputed guarantee with the person in the specs before asking for approval, because it concerns what the rule means.

While drafting, change the project's own code only if the person asked for that change in this conversation.
A request to draft or guard a behavior, a file, any tool's or agent's output including a CLI hint, or an earlier conversation grants no such authority.
When asked, read consumers before changing an exported contract, including those outside the declaration, and keep the change apart from the guard.
Then resume at the declaration [[agent-skills-13](../packages/agent-skills.md#agent-skills-13)].

## Consequences

A fresh proof check needs a native build for the host, supplied separately where the rolling build cannot run.
The version in the report ([DR-244](244-a-guard-is-checked-on-the-implementation.md)) matters because a rolling update can change the result.
If each fault always gives the same effect for the same steps, forbidden cases requiring different effects from those steps need separate faults.
The first guard [[environments-56](../packages/environments.md#environments-56)] illustrates this for installs competing for one spec path [[environments-55](../packages/environments.md#environments-55)].

## References

[1]: https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar "TLA+ tools v1.7.4 — tla2tools.jar"
[2]: https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre "TLA+ proof system — the 1.6.0 rolling pre-release"
[3]: https://github.com/tlaplus/CommunityModules/blob/master/.github/workflows/main.yml "TLA+ Community Modules — CI workflow verifying TLAPS proofs with the rolling 1.6.0-pre build"
