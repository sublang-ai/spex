<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Having the proofs written

The proof part of [Step 6](../SKILL.md#step-6-have-the-proofs-written-then-finish) of the skill.

Have an agent write each missing proof file, `guards/<guard>/proofs/<name>_proofs.tla`, in any order.
A proof file proves the **statements** Spex generates for its translation: `KeepsRule`, that in every state the model reaches, at every legal event at which the rule applies, the rule holds of the model's effect; and, for every translation but the first in name order, `Agrees`, that it gives the same four answers as the first.
Tell each Prover whether its translation is first in name order. For the first, ask only for `RuleProved` to prove `KeepsRule`. For each later translation ask for `RuleProved` and `AgreementProved`, naming the first translation for `Agrees`.
The statements rest only on what the declaration in TLA+ assumes of its sets, so what is proved holds for any values.
[proof-form.md](proof-form.md), which each Prover is given, gives the form of a proof file and the statements.

1. Run `spex guard bundle --provers <guard> <folder>` once, with a new or empty folder outside the project. `<folder>/statements/` then holds `Declaration.tla`, every translation and a `SpexStatements_<name>.tla` for each, and the run names the first translation in name order. This works without proof files, Java or TLAPM, whatever the check record holds. Do not create placeholders or overwrite existing proofs to get the statements.
2. For each missing proof file, send the Prover the prompt in [prover-prompt.md](prover-prompt.md), filled in from that same folder. Provers can work in parallel. If a Prover reports a problem instead of a proof, follow the guidance below. Save each proof file returned unchanged, with any header the project requires under its line `---- MODULE <name>_proofs ----`.
3. If no proof changed, read the `Proofs:` line of Step 5's last run, or go on to [the finish](../SKILL.md#the-finish) for `Not run again:` even without TLAPM.
   After adding or correcting proofs, run `spex verify <guard>` and read its `Proofs:` line.
   Spex checks the files in name order and stops at the first failure.

A fresh proof check needs TLAPM. If the run reports no proof system, offer to install it as in [Prerequisites](../SKILL.md#prerequisites) and run again, or report the proofs as unchecked and stop here until the proof system is available.

`Proofs: accepted — the proof system <v> proved, for any values, …` means every proof file is accepted.
`Proofs: not accepted — <reason>` explains why Spex could not check the proofs or names the first proof file not accepted and why.
For a discovery failure, follow [the proof system guidance](results.md#why-the-proofs-are-not-accepted) to check the executable on the same host.
Where the reason is about the file's form, relay it to its Prover to correct.
Where the proof system could not prove a step, relay the reason to the Prover. The report does not diagnose the failure.

If a previously accepted step fails, distinguish a reported timeout from an unproved step. Neither alone establishes that load was the cause. Save the report, tool versions and, if kept, `proofs-<n>/prove/<n>_proofs.tlapm`.
Suggest one fresh check under ordinary load on unchanged inputs with `spex verify --full --output <fresh-folder> <guard>`, naming a new folder outside the project.
`Not run again:` means reuse. Report both outcomes and any change of failing step. Never retry until it passes.

For `Expr.Anon: Recursive` in `proofs-<n>/prove/<n>_proofs.tlapm` or a Prover's run, check which file fails to load.
In a scratch copy of `statements/`, load each suspect translation separately with TLAPM using a small module that extends just that translation and proves `THEOREM TestLoad == TRUE OBVIOUS`.
If a translation alone triggers the error, relay only its load error to its Drafter as a form correction. Preserve meaning and the full input domain.
Return to Step 4 for comparison, check the code again as in Step 5 and have the affected proofs written again. Never change a translation to make a proof pass.
If only the proof file triggers the error, send it to its Prover. If the source is unclear, report the failure without changing a translation.

- At the failed obligation, check for overlapping `CASE` arms with different results, even if TLC passed. If the translation relies on arm priority, report the arms and input. Follow Step 4 for evidence of a misreading and Step 3 for the redraft limit.
- If the statement is false at values TLC did not search, take the Prover's state and event and declare more values of the sets it names, listed in the set's order. Return to Step 4 so that TLC searches further, then check the code again as in Step 5.
- If the proof lacks a step, have the proof completed.

Adding declared values leaves the declaration in TLA+ as it was, so the translations need not be drafted again for it.
Change no statement, assumption or translation to make a proof pass, and never declare fewer values for it.

Once the proofs are accepted, go on to [the finish](../SKILL.md#the-finish).
