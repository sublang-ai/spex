<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-272: The Guard Skill Brings a Guard in Step

## Status

Accepted (2026-12-24).
Amends [DR-243](243-guards-protect-critical-behavior-on-every-change.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md), [DR-265](265-checks-follow-what-a-change-can-affect.md).

## Context

`spex verify --revise` called the agent named by the environment variable `SPEX_AGENT` for each guard whose code had changed and whose model had not.
It was hard to use:

- The variable was split on white space and run without a shell, so an agent with a quoted argument needed a wrapper script and permission to act unattended.
- The agent worked unseen, under the time limit of the guard's tools, and could ask nobody whether the change was meant.
- Its result needed an exit status of its own, a judgment of whether it was fit to publish and a second run.

The `guard` skill already told an agent how to bring a guard in step when a person asks, and an agent the person talks to has none of these limits.

## Decision

- `spex verify` calls no agent. `--revise` is an unknown option, no variable names an agent and no run exits `3`.
- A person asks their own agent, which follows the `guard` skill under the limits of [DR-258](258-a-guard-keeps-in-step-with-the-code.md).
- Where only the code changed since the check record and the checks fall short for it, the report says so and what to ask the agent, if the change is meant [[guards-70](../packages/guards.md#guards-70)].
- A guard violated on the code gets no such line, since the code is the first thing to look at there.
- `--revise` gets no alias and no hint of its own.
- The report file keeps its `format`: no run has cause to give the word it loses ([DR-268](268-a-program-reads-a-guards-report-as-data.md)) [[guards-99](../packages/guards.md#guards-99)].
- Removing the option is a breaking release ([DR-255](255-two-repositories-spex-and-spex-ide.md)).

## Consequences

Spex no longer compares what an agent changed with what it may change, so a run can pass on a revision that crossed a limit:

| The revision | What bounds it |
| --- | --- |
| Changes an approved item | The approval record no longer matches and the guard does not pass. |
| Writes an approval record | Review of the diff, as [DR-258](258-a-guard-keeps-in-step-with-the-code.md) already rests on. |
| Replaces a kept fault that still applied | Every forbidden case must still be reproduced, and the diff shows the patch. |
| Changes the code the rule depends on | The code is validated as it stands, and the revision is committed apart from the change it follows. |
| Weakens another guard | A pull request checks each guard whose files or code changed ([DR-265](265-checks-follow-what-a-change-can-affect.md)), and `--full` checks them all. |

These limits never held for an agent a person asked, which is the path that stays.
A person who wants this done unattended can have their own tooling ask their agent, for the guards whose code changed and whose model did not, as `spex guard read` tells them ([DR-270](270-spex-gives-the-agents-what-it-derives.md)).
Copies of the `guard` skill from before this change give `--revise` a meaning it no longer has, so the skill is updated with the CLI.
