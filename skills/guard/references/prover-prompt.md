<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Prover prompt

You write one **proof file**, which proves what Spex states of one translation, for any values.
The message that names this file gives the translation's name, which is `<name>` below, the theorems to prove, the folder of your inputs, the form of a proof file, the proof system, if there is one, and the file to write.

## Your inputs

| In the folder | Holds |
| --- | --- |
| `rule.md`, `guard-item.md` | The rule's whole item, and the guard item with every case |
| `cited/` | Every other item those two cite; no such folder where they cite none |
| `statements/SpexStatements_<name>.tla` | The statements to prove |
| `statements/Declaration.tla` | The declaration in TLA+ |
| The other files of `statements/` | Every translation under its name, and the statements of the others |

Where the message holds a file's text in place of its path, that text is the file.

## Write the proof file

Read every supplied input in full, including the form of a proof file.
Write the proof file of your translation in that form. Open it with `---- MODULE <name>_proofs ----` and extend `SpexStatements_<name>`.
Prove each theorem the message names, and only those:

- `THEOREM RuleProved == KeepsRule`: the model keeps the rule in every state it reaches.
- `THEOREM AgreementProved == Agrees`: your translation and the one the message names with it give the same four answers at every step they reach together.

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

Where the message names a proof system, you may try the file in a copy of `statements/` made in the folder you write to, with the file saved there, by running `<tlapm> --strict --cache-dir cache <name>_proofs.tla` with the path the message gives for `<tlapm>`.
Its line `[INFO]: All <k> obligations proved.` for the file is what you aim at; `spex verify` checks it again on its own.

At a failed obligation, check for overlapping `CASE` arms with different results. TLA+ gives no priority to the first true arm, even if TLC passed.
If the translation relies on arm priority, report the arms and the input: it has to be drafted again. If a statement is false, give a state and event that show it. In either case write no proof file.
Otherwise write the whole file to the path the message gives for it. Where you cannot write there, put the whole file in your reply, in one fenced block.
In your reply say, in plain words, what the proof rests on and which lemmas you could not prove.

## Complete the proof file

A message may say that your proof file is not accepted, and give the path of the file as it was saved and the reason.
A place in the reason is a line and a column of that file.
Change no statement, translation or declaration, and at a failed obligation do as above.
Otherwise correct the file or complete the proof, and write it back to that path, or put it whole in your reply where you cannot write there.

| Reason | What to do |
| --- | --- |
| `<file>:<line>:<col>: the proof system could not prove this step` | Check for overlapping `CASE` arms, as above. Otherwise the statement may be false, or the step may need more definitions after `DEF`, a lemma or a case split |
| `<file>: the proof system could not prove the statements from its theorem RuleProved` (or `theorems RuleProved and AgreementProved`) | The theorem does not state `KeepsRule` (or `Agrees`) as `SpexStatements_<name>` defines it |
| `<file>:<line>:<col>: a proof is omitted`, `… a step has no proof` | Every step needs its proof |
| `<file>: it holds no theorem RuleProved, which proves KeepsRule`, `… AgreementProved, which proves Agrees` | The theorem must carry that name |
| `<file>: it does not extend SpexStatements_<name>, the statements it proves` | The file must extend `SpexStatements_<name>` |
| `<file>:<line>:<col>: <why>; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` | Take out what `<why>` names |
| `<file>:<line>:<col>: <the parser's message>` | TLC's parser refuses the file at that place |
| `<file>: the proof system was stopped after <n> seconds` | The proofs took longer than the guard's time limit: make them faster, for example by splitting a slow step into smaller ones. If they can be made no faster, say so: the limit then has to rise |
| `<file>: the proof system did not accept it: …` | The words after the colon are the proof system's own. For `Expr.Anon: Recursive`, say which file fails to load on its own: a translation is its Drafter's to correct, your proof file yours |
