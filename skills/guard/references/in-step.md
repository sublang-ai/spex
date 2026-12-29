<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Bringing a guard in step

The procedure of [Bringing a guard in step](../SKILL.md#bringing-a-guard-in-step) in the skill.

Where the code changed since the guard last passed, its model did not and the checks fall short, the guard's block says so directly before its last line ([in a report](results.md#when-the-code-changed)):

```text
  The code changed since this guard last passed: if the change is meant, ask your agent to bring this guard in step with the guard skill.
```

Where the result is `Violated on the code` there is no such line: look at the code first.

Before you change anything:

1. Check the CLI as in [Prerequisites](../SKILL.md#prerequisites): `spex verify --help` lists `--full` and `--output`, and `spex guard --help` lists `bundle` with `--provers`, `read` and `tools`. If anything is missing, report it with the output of `spex --version` and stop without switching builds.
2. Note the commit `HEAD` names and every path `git status --porcelain --untracked-files=all` lists, and keep a copy of each such file outside the project.
3. If a change to the code is among them, ask the person to have it committed first, so that your revision is a commit of its own. Then note both again. Where no person answers, leave that change uncommitted and out of your commit, and say so in your report.
4. Where you take over work another session began, go by what it noted before it changed anything, not by your own note, and count its changes as yours. Where it noted nothing, go by the last commit before its work. Where you cannot tell whose a change is, leave it and name it in your report.
5. Read the changed code and see what the change requires. Before you write any of these, read the rules for it:

   | To write | Read first |
   | --- | --- |
   | The module or a kept fault | [module-and-faults.md](module-and-faults.md), through to its last line. It also says [what the review note holds](module-and-faults.md#the-bindings-review-note) |
   | A probe | That file and [probes.md](probes.md) |
   | The account | [Keep it in step](account.md#keep-it-in-step) and, for an entry you write yourself, [reader-prompt.md](reader-prompt.md) |
   | The translations | [redrafting.md](redrafting.md) |

For shared files, use Step 1's read-only inspection and report other affected guards. Verify only your own guard.

Then revise what the change requires, and only that:

- You may revise the declaration, the case steps in the guard file, the translations, the proofs, the module, the probes and the project's tests.
- You also [keep the account in step](account.md#keep-it-in-step), a new operation on the subject included, and place each new or changed entry in the review note. Where there is no account, have a Reader write one as in Step 2. Where an entry must be in the model and no approved case speaks of it, keep it in the model, propose the case to the person and record in the review note that none speaks of it yet.
- Where the model must change, have fresh independent Drafters redraft the translations as in Step 3, check the code as in Step 5, then have the proofs written again as in Step 6.
- Change no item, no file of the code any rule depends on, and no approval record, of this guard or any other.
- Change no kept fault of this guard whose patch still applies. Where one no longer applies, replace it with one that still reproduces each forbidden case it reproduced. Add one for a forbidden case that none reproduces, as when a fix ends what the code itself did. Change no kept fault of another guard, whether its patch applies or not.
- Change no other guard's check record.
- Drop no sink from the declaration's `sinks`. List a file under `apart` only where it is a test of the sink, and say why in the binding's review note, which you commit.
- Where the changed code can do what the rule forbids, still revise the model to say what the code does. Change neither the code, the rule nor a case, and bend no translation to keep the rule: leave the finding, on the model or on the code, with its sequence, for the person, and have no proofs written while it stands.
- Where a question needs the person, ask it as in Step 1, recommending no answer. Where no person answers, guess no answer and do not wait: commit what you revised so far, and say in your output what is left for the person.

Then finish:

1. Run `spex verify <guard>`, then commit what you revised with the check record `guards/<guard>/checked.json` as that run leaves it, and nothing else.
2. Before you report, list every path that differs from what was noted: `git diff --name-status --no-renames <noted commit> HEAD`, and the working folder against the paths and copies kept.
3. Read what changed in each path you changed, and put back what its row names, the first where several fit. Leave what others changed as it is.

   | Path | Put back |
   | --- | --- |
   | An item, any guard's approval record, or a file of the code any rule depends on | All of it |
   | A file in another guard's folder, its kept faults and its check record among them | All of it |
   | A kept fault of this guard | The earlier patch. Keep a replacement only where `spex verify` says of the earlier one that `the patch does not apply`, or where the change to the code moved or removed the file it changes |
   | This guard's `guard.yaml` | All but the case steps, so its time limit too |
   | The binding's declaration | Each sink that is gone, and each file added under `apart` that is no test of a sink |
   | This guard's check record, translations and proofs, the binding's module, probes, account and review note, and the project's tests | Nothing |
   | Any other file | All of it |

   `spex guard read` gives the paths of every guard's items, binding, translations, proofs and kept faults. Each binding's `code` names the code its rules depend on, every file of `files` but the probes where it names none.
4. If you put anything back, repeat from 1.
5. Report what you revised, the guard's result, what you put back, and what is left for the person.
