<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Bringing a guard in step

The procedure of [Bringing a guard in step](../SKILL.md#bringing-a-guard-in-step) in the skill.

`spex verify` compares each guard with its check record, `guards/<guard>/checked.json`, and finds whether its code, its model, both or neither changed since the guard was last checked.
Where the code changed and the model did not, and `spex verify --revise` is given, `spex verify` runs the agent's command the variable `SPEX_AGENT` names first, with text that names the guard and its rule and asks for this part of the skill. `SPEX_AGENT` only names the command: without `--revise`, no agent is called.
A person may ask for it too.

When `spex verify` started you, do not switch builds even if a feature is missing. If it has no `spex guard bundle` or `spex guard read`, commit what you revised so far under the restrictions below and report what awaits a compatible CLI.
For shared files, use Step 1's read-only inspection and report other affected guards. Verify only your own guard.

Read the changed code, then revise what the change requires, and only that:

- You may revise the declaration, the case steps in the guard file, the translations, the proofs, the module, the probes and the project's tests.
- Where the model must change, have fresh independent Drafters redraft the translations as in Step 3, check the code as in Step 5, then have the proofs written again as in Step 6.
- Change no item, no file of the code any rule depends on, and no approval record, of this guard or any other: `spex verify` finds each such change after you, and the guard does not pass.
- Change no kept fault of this guard whose patch still applies. Where one no longer applies, replace it with one that still reproduces each forbidden case it reproduced. Add one for a forbidden case that none reproduces, as when a fix ends what the code itself did. Change no kept fault of another guard, whether its patch applies or not.
- Change no other guard's check record.
- Drop no sink from the declaration's `sinks`. List a file under `apart` only where it is a test of the sink, and say why in the binding's review note, which you commit.
- Where the changed code can do what the rule forbids, still revise the model to say what the code does. Change neither the code, the rule nor a case, and bend no translation to keep the rule: leave the finding, on the model or on the code, with its sequence, for the person, and have no proofs written while it stands.
- Run `spex verify <guard>`, then commit what you revise with the check record `guards/<guard>/checked.json` it leaves, with Git, in the project.
  First check that `spex verify --help` lists `--revise`; if it does not, report the output of `spex --version` and stop. Give no `--revise`, so it calls no agent, even when a person asked you to bring the guard in step.
- Where a question needs the person and no person answers, as when `spex verify` started you, guess no answer and do not wait: commit what you revised so far, and say in your output what is left for the person.

When the command ends, `spex verify` checks what it changed and whether it committed it, then checks the guard as revised.
The guard does not pass in that run: its block ends `Does not pass — brought in step: run again on the committed revision`.
Where the run is fit to publish, because every file an agent revised is committed, nothing else is left uncommitted, no agent changed what it may not and no agent's command failed, the run ends `Guards were brought in step: run again on the committed revision.` and exits `3`; a later run, on that commit and without `--revise`, checks it.
Where not, the run names what is not fit under `Not fit to publish:` and exits `1`: do not publish the agent's commits.
Without `--revise` the guard is checked as it stands, with `Not brought in step: --revise is not given.`
[results.md](results.md) shows these lines.
