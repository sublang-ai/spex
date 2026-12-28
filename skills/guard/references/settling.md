<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Settling what a run reports

The procedures of [Step 4](../SKILL.md#step-4-settle-each-distinguishing-sequence) and [Step 5](../SKILL.md#step-5-write-the-binding-and-the-kept-faults-then-run-the-code) in the skill for what a run reports.
A translation's `When`, `While` and `Shall` are the rule, and its `Start`, `Legal`, `Effect` and `After` are the model.
`Start` is the state it starts in, `Legal(s, e)` says whether the event `e` can happen in the state `s` at all, `Effect(s, e)` is the one effect the code gives there and `After(s, e)` the state after it.
The rule applies at a step where `When(e) /\ While(s, e)`, and it forbids an effect `f` there where `Shall(s, e, f)` is FALSE.

## A translation's form

This is for a translation that `spex verify` cannot check, whose model has no end, or that the proof system cannot load on its own.
Copy the translation, as it is saved, into its Drafter's folder and send that Drafter these lines. Where the host cannot continue it, make a fresh one a folder of its own and add them to the message of [Step 3](../SKILL.md#step-3-have-the-translations-drafted):

```text
Your translation cannot be checked. Correct its form.
The file as it was saved: <its folder>/<name>.tla
Cause: <cause>
```

`<cause>` is every `Cannot be checked` line that names this translation, each with the lines printed under it.
For a model that has no end, it is the line that says TLC was stopped and, after it, this sentence of the form: `The model must reach finitely many states at the declared values, or TLC does not end and is stopped at the time limit.`
For a translation that the proof system cannot load on its own, it is that load error alone.
Give no reading of the cause and no suggestion of your own.
Where the Drafter cannot read outside the project, the second line holds the whole file in place of its path.
Copy the corrected file back, unchanged, and run again.

## A distinguishing sequence

The distinguishing sequence is TLC's shortest sequence to a step at which the translations answer differently.
Every step before its last is one all the translations agree on, shown with the model's effect, and the sequence is not run on the code.
Under its last step the report prints the one question that step puts, and each translation's answer.
A question about the model is settled by reading the code; a question about the rule is settled by the person, unless it turns on the code:

| The question printed | What settles it |
| --- | --- |
| `is step <k> legal?` | The code: read what the code does at that step. Where the code can be in that state and the event can happen there, it is legal |
| `what does step <k> give?` | The code: read what the code gives at that step |
| `does the rule apply at step <k>?` | The code, where the translations' rule operators read the item alike and the answers differ through the state an earlier step left. Otherwise the person: it applies: a forbidden case that ends at the step; it does not: no case can show it, so the rule's item is reworded with them |
| `is this effect forbidden at step <k>?` | The code, as for the question above. Otherwise the person: forbidden: a forbidden case; permitted, and the model's effect: a permitted case; permitted, and not the model's effect: no case can show it, so the rule's item is reworded with them |

To tell whether the rule operators read the item alike, compare the `When`, `While` and `Shall` of the two translations: where they say the same of the item and differ only through the state the model operators kept, the question is about the code.

For a question the code settles, return to Step 2 and correct the shared declaration.
Supply missing events, inputs or declared files.
If the issue is where to look, point to the decisive branch in a `values` or `events` comment.
That comment names only where to read, never what the code does there or which answer is right.
Keep the disputed behavior and answer out of every declaration comment you add or change.
Only these two sections of `binding.yaml` reach the Drafters.
Adjust the case steps if needed without changing what the cases mean.

For a question the person settles:

1. Say the question to the person in plain words: what happened, in order, and what the last step asks. Use no notation, and do not say which translation answered what.
2. Ask them the question, recommending no answer as in Step 1, and wait for theirs. Never choose it yourself.
3. Settle the difference by their answer, as the table says: a case, its plain words added to the guard item under a new label and its steps to the guard file, where a case can show the answer; a reworded item where none can.

After either settlement, return to Step 3.
If you can redraft, write a new bundle and have fresh Drafters draft every translation again.
Keep the disagreement and review note out of their inputs.
Give them no answer of your own, no earlier translations and no account of how those translations answered.
Never edit a translation to make it agree.
Then run `spex verify <guard>` again.

An event is legal where the event can happen in this state at all, as a refund cannot before a charge; an event that is not legal is no step of the model, and it is never a violation. Where a case states one, Spex can still cause it on the code, and a record of it is a difference from the model.
[results.md](results.md#a-distinguishing-sequence) shows each question as it is printed and how to settle it.

## A rule broken on the model

TLC found a sequence after which the model gives an effect the rule forbids.
Check one thing, whether the model reads its sources right: compare each step with the code, and `When`, `While` and `Shall` with the words of the rule's item.

- the model misreads the code, or a rule operator misreads the item. Follow [A misreading](#a-misreading), even if every translation agreed.
- neither does. That translation stands. Follow [When Spex finds the rule broken](../SKILL.md#when-spex-finds-the-rule-broken).

Never change the rule or a case to settle it, and never edit a translation.

## A misreading

Before redrafting for a misreading, show where the translation differs from its source.

- For the model, name the file and lines that contradict the model. Explain what the code does at that step and how the model differs. Return to Step 2 and check for missing events, inputs, files or a pointer to where to read. Correct any gaps and leave a complete declaration alone.
- For the rule, quote the words of the item that `When`, `While` or `Shall` contradicts. Explain how the operator differs and leave the item unchanged.

Without that evidence, do not redraft for a misreading.
Keep your reading out of the Drafters' inputs.
In either case return to Step 3 and apply its limit before redrafting.
After a redraft, compare again in Step 4.

## The run on the code

- `Violated on the code` shows the first violation. Show the person that sequence and each `Forbidden case "<label>": the code as it stands does this` with its sequence. Check that the module or the probe reports what the code did, then follow [When Spex finds the rule broken](../SKILL.md#when-spex-finds-the-rule-broken).
- `Code differs from the model` can mean an unexpected effect the rule allows or an event the model says is illegal. Check the module or the probe and test first. If the model misreads the code, follow Step 4 for [evidence](#a-misreading) and Step 3 for the redraft limit even if every translation agreed. Never edit a translation to fit the code.
- `Case failed` means the code did not act out a case as stated. Check the module or the probe and test first. Show the person any confirmed difference between the case and the code. Give the case steps, the differing field and its stated and observed values. Only the person changes a case. If the model also misreads the code, follow Step 4 for [evidence](#a-misreading) and Step 3 for the redraft limit.
- `a sequence did not repeat` means the module or the code keeps something from one sequence to the next, or depends on the clock or on chance. Find it.
- `a sequence of records is not whole` or `a probe wrote what is no line of the binding` is the probe's to mend; `a permitted case was not seen on the code` needs a test that opens with the case.
- `the tests ended with status <n>` is a test of the project that failed: the result stays `Inconclusive` even where every record matched. Show the person.
- `reproduced by no kept fault` under a forbidden case: write a kept fault that reproduces it, or mend the one meant to. Where every fault is `not tried`, or the one meant to is `not caught`, settle the cause first.
- `not caught — every violation on this copy was also found on the code as it stands` means the code as it stands already breaks the rule in the same way, so this run cannot show that the guard catches this fault. Keep the fault: it is tried again once the code changes.
- If a kept fault is `not caught` because no judged effect was forbidden, check whether the test triggered the defect.
  - If the test missed the trigger, exercise that path. With a module, declare missing input values or add, with the person, a permitted case for a history the shortest paths miss. Alternatively, choose a fault the module can reach that tests the same observation. If the fault is meant to expose a temporary breach, its replacement must also break the rule and restore the expected state before return.
  - If the test triggered a breach, keep the fault and revisit the evidence. Record the forbidden effect where it happens, even if the state is restored before return. Check whether an earlier unmatched record stopped TLC before that effect.
  - If the test triggered the defect without a breach and the original and faulty copies gave the same allowed result, compare the reasons. Look for an independent check that forced that result. On a copy, try changing just the decision under test. Leave the observation intact. If only a combination exposes the forbidden effect, keep it as one fault and explain why each change is needed in the patch description (item 5 of [Step 5](../SKILL.md#step-5-write-the-binding-and-the-kept-faults-then-run-the-code)). Never disable a check in the project itself.
  - If the defect gave a different result that the rule still allows, choose a fault that breaks the rule.
- For any other cause of `not caught`, such as a run that was stopped or a patch that does not apply, and for `not tried`, do as its row in [Kept faults and forbidden cases](results.md#kept-faults-and-forbidden-cases) says.
