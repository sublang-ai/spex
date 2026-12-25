<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Prover prompts

The lead sends a Prover one prompt for one translation's proof file, once the translations agree, and the reasons `spex verify` gives where the file is not accepted.
Text in angle brackets is filled in by the lead.

## Contents

- [What the lead fills in](#what-the-lead-fills-in)
- [Write a proof file](#write-a-proof-file)
- [Complete a proof file](#complete-a-proof-file)
- [Reading a reason](#reading-a-reason)

## What the lead fills in

| Placeholder | Holds |
| --- | --- |
| `<name>` | The translation's name, as `a`; the proof file is `<name>_proofs.tla` and its module `<name>_proofs` |
| `<assignment>` | The instruction for this translation alone, selected below |
| `<first>` | The first translation in name order, as `spex guard bundle --provers` printed it, which every other translation is proved to agree with |
| `<rule-item>`, `<guard-item>`, `<cited-items>` | The whole text of the rule, of the guard item with its cases, and of every other item those two cite, or `none`: `rule.md`, `guard-item.md` and every file of `cited/` in `<bundle>` |
| `<folder>` | The folder `<bundle>/statements/` that `spex guard bundle --provers <guard> <bundle>` wrote for all Provers |
| `<statements>` | The whole file `SpexStatements_<name>.tla` from that folder |
| `<declaration-in-tla>` | The whole file `Declaration.tla` from that folder |
| `<translations>` | Every translation from that folder, each under its file's name |
| `<proof-form>` | The path of a copy of [proof-form.md](proof-form.md) outside the project; its whole text where a Prover cannot read files |
| `<tlapm>` | The path `SPEX_TLAPM` holds, or `none` where the run has no proof system |
| `<proof-file>` | The proof file as it was saved |
| `<reason>` | The `Proofs: not accepted — …` line `spex verify` printed, without its `Proofs: not accepted — ` |

Give a Prover no code and no path into the code: a proof is about the translations alone, and needs nothing else.
One agent can write every proof file in any order, or several can work in parallel.

## Write a proof file

For `<assignment>` select just one instruction by the translation's place in name order. Fill in its names and send only that instruction in the prompt.

| Place | Instruction |
| --- | --- |
| `first` | Translation `<name>` is first in name order. Prove only `THEOREM RuleProved == KeepsRule`. |
| `later` | Translation `<name>` comes after `<first>`, the first translation in name order. Prove `THEOREM RuleProved == KeepsRule` and `THEOREM AgreementProved == Agrees`. Show that `<name>` and `<first>` give the same four answers at every step they reach together. |

Quote first:

> Rule: <rule-item>
> Guard item, with its cases: <guard-item>
> Items they cite: <cited-items>
> Statements: <statements>
> Declaration in TLA+: <declaration-in-tla>
> Translations: <translations>
> Form of a proof file: <proof-form>
> Folder with these files: <folder>
> The proof system: <tlapm>

Then the instruction:

```markdown
Read the form of a proof file in full, quoted above or at the path named for it.
Write the proof file of translation <name> in that form. Open it with `---- MODULE <name>_proofs ----` and extend `SpexStatements_<name>`.
<assignment>

`KeepsRule` says the model keeps the rule in every state it reaches.
Spex's statements rest only on what the declaration in TLA+ assumes of its sets. Prove them for any values. No step of a proof may rest on the few values TLC searched with, which are not in these files.
Of Missing the declaration assumes only that it is in no values set: no step may use that Missing differs from TRUE, FALSE, a number or a set, or that two values sets share no value. Where a statement needs one of these, do not prove it: say so, and name the operator of the translation that would have to say it another way, as membership in the field's type.

Use only what the form allows:
- extend `SpexStatements_<name>`, and besides it only standard modules of the TLA+ tools, such as `TLAPS`, `FiniteSets` or `FiniteSetTheorems`;
- define only names that no file you load defines, and write theorems and lemmas with their proofs;
- write no constant, variable, `ASSUME`, `AXIOM`, `INSTANCE`, `USE` or `HIDE`, and leave no proof `OMITTED` and no step without its proof;
- write no comment that opens with `(*{`, and no character outside printable ASCII, comments included;
- write the word MODULE only in the opening line.

Change no statement, no translation and no declaration, in this file or any other: a proof that needs one changed is no proof of the statements.
Do not read the project's code; the proofs are about the translations alone.

Where the proof system is named above, you may try the file in a copy of the folder quoted, with the file saved there, by running: <tlapm> --strict --cache-dir cache <name>_proofs.tla
Its line `[INFO]: All <k> obligations proved.` for the file is what you aim at; `spex verify` checks it again on its own.

At a failed obligation, check for overlapping `CASE` arms with different results. TLA+ gives no priority to the first true arm, even if TLC passed.
If the translation relies on arm priority, report the arms and input for redrafting in Step 4. If a statement is false, give a state and event that show it. In either case return no proof file.
Otherwise reply with the whole TLA+ file in one fenced block. After it, say in plain words what the proof rests on and which lemmas you could not prove.
```

If a file is returned, the lead saves it unchanged as `guards/<guard>/proofs/<name>_proofs.tla`, with any header comment lines the project requires under its line `---- MODULE <name>_proofs ----`.
Where the Prover reports reliance on arm priority, the lead follows Step 4 for evidence of a misreading and Step 3 for the redraft limit.
Never edit a translation to make a proof pass.
For a false statement at values TLC did not search, the lead declares more values as in Step 6.

## Complete a proof file

Sent to the Prover of a proof file that `spex verify` did not accept.
Continue the same Prover where the host allows it; otherwise send a fresh one the first prompt with these two quotes added.

> Your proof file, saved as <name>_proofs.tla: <proof-file>
> Reason it is not accepted: <reason>

```markdown
The proof file quoted above is not accepted, for the reason quoted.
A place in the reason is a line and a column of the file as it was saved.
Change no statement, translation or declaration.
At a failed obligation, check for overlapping `CASE` arms with different results. TLA+ gives no priority to the first true arm, even if TLC passed.
If the translation relies on arm priority, report the arms and input for redrafting in Step 4. If a statement is false, give a state and event that show it. In either case return no proof file.
Otherwise correct the file or complete the proof and reply with the whole TLA+ file in one fenced block.
```

The lead gives the Prover no reading of the reason beyond the table below.

## Reading a reason

What the lead may add, in plain words, to a relayed reason.
[results.md](results.md#why-the-proofs-are-not-accepted) lists every reason.

| Reason | Add |
| --- | --- |
| `<file>:<line>:<col>: the proof system could not prove this step` | Check for overlapping `CASE` arms with different results. Report reliance on arm priority for redrafting in Step 4. Never edit a translation to make a proof pass. Otherwise the statement may be false or the step may need more definitions after `DEF`, a lemma or a case split |
| `<file>: the proof system could not prove the statements from its theorem RuleProved` (or `theorems RuleProved and AgreementProved`) | The theorem does not state `KeepsRule` (or `Agrees`) as `SpexStatements_<name>` defines it |
| `<file>:<line>:<col>: a proof is omitted`, `… a step has no proof` | Every step needs its proof |
| `<file>: it holds no theorem RuleProved, which proves KeepsRule`, `… AgreementProved, which proves Agrees` | The theorem must carry that name |
| `<file>: it does not extend SpexStatements_<name>, the statements it proves` | The file must extend `SpexStatements_<name>` |
| `<file>:<line>:<col>: <why>; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` | Take out what `<why>` names |
| `<file>:<line>:<col>: <the parser's message>` | TLC's parser refuses the file at that place |
| `<file>: the proof system was stopped after <n> seconds` | The proofs took longer than the guard's time limit: split them into smaller steps, or have the person raise `limits.seconds` |
| `<file>: the proof system did not accept it: …` | Relay the proof system's own words. For `Expr.Anon: Recursive`, first isolate the file as in Step 6. Only the Drafter corrects a translation that fails to load alone. Send a proof file failure to its Prover. |
