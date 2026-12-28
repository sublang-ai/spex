<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Having the proofs written

The proof part of [Step 6](../SKILL.md#step-6-have-the-proofs-written-then-finish) of the skill.

Have an agent write each missing proof file, `guards/<guard>/proofs/<name>_proofs.tla`, in any order.
A proof file proves the **statements** Spex generates for its translation. Its theorem `RuleProved` proves `KeepsRule`, that in every state the model reaches, at every legal event at which the rule applies, the rule holds of the model's effect. For every translation but the first in name order, its theorem `AgreementProved` proves `Agrees`, that it gives the same four answers as the first.
The statements rest only on what the declaration in TLA+ assumes of its sets, so what is proved holds for any values.

1. Run `spex guard bundle --provers <guard> <folder>` once, with a new or empty folder outside the project. `<folder>/statements/` then holds `Declaration.tla`, every translation and a `SpexStatements_<name>.tla` for each, and the run names the first translation in name order. This works without proof files, Java or TLAPM, whatever the check record holds. Do not create placeholders or overwrite existing proofs to get the statements.
2. Copy [prover-prompt.md](prover-prompt.md) and [proof-form.md](proof-form.md), without opening them, into a folder of their own outside the project. Make each Prover a new, empty folder of its own to write in, outside the project too. For each missing proof file send a Prover this message and nothing else:

   ```text
   Read <copies>/prover-prompt.md in full and do what it says.
   Your translation: <name>
   Prove: RuleProved
   Your inputs: <folder>
   The form of a proof file: <copies>/proof-form.md
   The proof system: <tlapm>
   Write it to: <its own folder>/<name>_proofs.tla
   ```

   This is for the first translation in name order. For every other one the third line is `Prove: RuleProved, and AgreementProved with <first>`, which names the first. `<tlapm>` is the path `SPEX_TLAPM` holds, or `none`. Give a Prover no code and no path into the code. One can write every proof file, or several can work in parallel. Where a Prover cannot read outside the project, include every file of `<folder>` inline, under its path, with the whole prompt and form.
3. Copy each file written, unchanged, to `guards/<guard>/proofs/<name>_proofs.tla`, with any header the project requires under its line `---- MODULE <name>_proofs ----`. If a Prover reports a problem instead of a proof, follow the guidance below.
4. If no proof changed, read the `Proofs:` line of Step 5's last run, or go on to [the finish](../SKILL.md#the-finish) for `Not run again:` even without TLAPM.
   After adding or correcting proofs, run `spex verify <guard>` and read its `Proofs:` line.
   Spex checks the files in name order and stops at the first failure.

A fresh proof check needs TLAPM. If the run reports no proof system, offer to install it as in [Prerequisites](../SKILL.md#prerequisites) and run again, or report the proofs as unchecked and stop here until the proof system is available.

`Proofs: accepted — the proof system <v> proved, for any values, …` means every proof file is accepted.
`Proofs: not accepted — <reason>` explains why Spex could not check the proofs or names the first proof file not accepted and why.
For a discovery failure, follow [the proof system guidance](results.md#why-the-proofs-are-not-accepted) to check the executable on the same host.
If TLC's parser was stopped at the time limit, the file's proofs were not tried yet. Have the person raise `limits.seconds` in the guard file.
If the reason is `the proof system did not accept it: …`, `TLC's parser ended with status <n>…`, `TLC's parser was ended before it finished…` or `what TLC's parser wrote of it cannot be read: …`, the tool may be at fault and not the file. [Find out which](results.md#why-the-proofs-are-not-accepted) before you send the reason to anyone, and report a failed tool to the person.
Relay a reason to the file's Prover where it is about the file's form, a proof it lacks, a step or statement the proof system could not prove, or proofs that reached the time limit.
Copy the file, as it is saved, into its Prover's folder and send that Prover these lines. Where the host cannot continue it, make a fresh one a folder of its own and add them to the message above:

```text
Your proof file is not accepted. Complete it.
The file as it was saved: <its folder>/<name>_proofs.tla
Reason: <reason>
```

`<reason>` is the line without its opening words `Proofs: not accepted — `. Add no reading of your own: the report does not diagnose the failure.
Where the Prover cannot read outside the project, the second line holds the whole file in place of its path.

If a previously accepted step fails, distinguish a reported timeout from an unproved step. Neither alone establishes that load was the cause. Save the report, tool versions and, if kept, `proofs-<n>/prove/<n>_proofs.tlapm`.
Suggest one fresh check under ordinary load on unchanged inputs with `spex verify --full --output <fresh-folder> <guard>`, naming a new folder outside the project.
`Not run again:` means reuse. Report both outcomes and any change of failing step. Never retry until it passes.

For `Expr.Anon: Recursive` in `proofs-<n>/prove/<n>_proofs.tlapm` or a Prover's run, check which file fails to load.
In a scratch copy of `statements/`, load each suspect translation separately with TLAPM using a small module that extends just that translation and proves `THEOREM TestLoad == TRUE OBVIOUS`.
If a translation alone triggers the error, relay only its load error to its Drafter as [a correction of its form](settling.md#a-translations-form). Preserve meaning and the full input domain.
Return to Step 4 for comparison, check the code again as in Step 5 and have the affected proofs written again. Never change a translation to make a proof pass.
If only the proof file triggers the error, send it to its Prover. If the source is unclear, report the failure without changing a translation.

- At the failed obligation, check for overlapping `CASE` arms with different results, even if TLC passed. If the translation relies on arm priority, report the arms and input. Follow Step 4 for evidence of a misreading and Step 3 for the redraft limit.
- If the statement is false at values TLC did not search, take the Prover's state and event and declare more values of the sets it names, listed in the set's order. Return to Step 4 so that TLC searches further, then check the code again as in Step 5.
- If the proof lacks a step, have the proof completed.
- If the proof system was stopped at the time limit and the Prover says that its proofs can be made no faster, have the person raise `limits.seconds` in the guard file.

Adding declared values leaves the declaration in TLA+ as it was, so the translations need not be drafted again for it.
Change no statement, assumption or translation to make a proof pass, and never declare fewer values for it.

Once the proofs are accepted, go on to [the finish](../SKILL.md#the-finish).
