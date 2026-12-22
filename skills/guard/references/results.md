<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Reading the report

What each line of `spex verify`'s report means, and what to do next.
The rule under all of it: never weaken a case, a translation, a proof's statement or the declared values to get a pass, never change the rule or a case to suit the code, and never change a translation to fit the code.

Every report in this file is real output, for one made-up guard: `lock-9`, on a lock that one user holds while others wait, with translations `a` and `b` and their proof files, on the binding `lock` whose module drives the lock.
Where a binding has probes, the guard is `lock-10`: the same items and files, checked through the project's tests on the binding `lock-tests`.
[formats.md](formats.md) shows its items, its declaration, the translation `a`, the two proof files and the binding with probes.
Where a block is cut short, what is shown is a run of its lines as printed.

## Contents

- [What a run does](#what-a-run-does)
- [The lines of a guard's block](#the-lines-of-a-guards-block)
- [A guard that cannot be checked](#a-guard-that-cannot-be-checked)
- [Why the check of cases fails](#why-the-check-of-cases-fails)
- [A distinguishing sequence](#a-distinguishing-sequence)
- [Why the proofs are not accepted](#why-the-proofs-are-not-accepted)
- [The results](#the-results)
- [Rule broken on the model](#rule-broken-on-the-model)
- [Violated on the code](#violated-on-the-code)
- [Code differs from the model](#code-differs-from-the-model)
- [Case failed](#case-failed)
- [Why a result is Inconclusive](#why-a-result-is-inconclusive)
- [What a passing result rests on](#what-a-passing-result-rests-on)
- [Kept faults and forbidden cases](#kept-faults-and-forbidden-cases)
- [Why a guard does not pass](#why-a-guard-does-not-pass)
- [The check record](#the-check-record)
- [A guard brought in step](#a-guard-brought-in-step)
- [Keeping what the tools ran](#keeping-what-the-tools-ran)
- [How the command ends](#how-the-command-ends)
- [What spex approve prints](#what-spex-approve-prints)
- [What spex guard bundle writes](#what-spex-guard-bundle-writes)

## What a run does

`spex verify` checks every guard, in name order; `spex verify <guard>…` checks the ones named.
Name order is by code unit, so `environments-100` comes before `environments-56`.
It calls no language model, draws nothing at random and writes nothing in the project but each guard's check record ([The check record](#the-check-record)): the same files, proof files, code and versions give the same run where the code gives the same records, through the module and in the project's tests, and those tests end the same way, unless a tool reaches the time limit.
It calls an agent only where it is given `--revise`, for a guard whose check record holds its model and not its code, running the command `SPEX_AGENT` names ([A guard brought in step](#a-guard-brought-in-step)).
`SPEX_AGENT` alone asks for nothing.
It needs Java 11 or later, from `JAVA_HOME` or else the `java` on the path, and one pinned TLC, TLC 2.19, which the first run downloads to the Spex home, checking its digest.
Where `SPEX_TLC_JAR` names a `tla2tools.jar`, that one is used.
To check proofs it needs the TLA+ proof system, the `tlapm` executable that `SPEX_TLAPM` names.

Without the code, for each guard:

1. **Form.** Each translation is read alone, by its text and by TLC's parser. Every error of every translation is printed, and nothing else is checked until there is none.
2. **Cases.** TLC checks that every translation allows each permitted case and forbids each forbidden case, and that under every translation the rule applies at some step of a permitted case.
3. **Translations against each other.** TLC checks all translations side by side at the declared values: at every step any of them reaches they must give the same four answers, compared in this order: whether the event is legal, what the model's effect is, whether the rule applies, and whether an effect is forbidden, the last for every declared effect. A guard needs two translations or more: one has nothing to be compared with, and the guard then does not pass.
4. **On the model.** TLC checks the model of the first translation in name order at the declared values: in every state the model reaches, for every legal event, the model's effect is a declared effect and the rule does not forbid it. TLC ends only when no state is left, so the check is complete for this model and the declared values.

When Spex takes the model check and proofs from [the check record](#the-check-record), it skips steps 1 to 4 above and step 9 below and needs no TLAPM.
One run of TLC lists the model's steps for the code to be tested against.
When it also takes the kept faults from the record, it skips step 8 below. The code itself is always validated.

On a copy of the code, which validates the code against the model, where the first four hold, and also where step 4 found the rule broken on the model or step 2 a failed case, if the check of cases came to its end, the translations agree or there is one, and the rule applies at some step of the model:

5. **Through the module**, where the binding has one, Spex causes each case's steps. It compares each stated effect field for a case failure except at the last step of a forbidden case, where TLC judges the observed effect. Then it causes every step of the model once, each after a shortest sequence from a fresh start.
6. **Through the probes**, where it has them: the project's tests run in the copy, with `SPEX_RECORDS` naming an empty folder, and the lines they write are read into sequences, each found whole or not. With probes alone, Spex looks for each permitted case at the opening of a test sequence and compares its stated effect fields. With both sources, the module covers the permitted cases. Even with a module, Spex looks for forbidden cases at the start of test sequences. On the project's code this only names breaches. A missing opening or a mismatch adds no failure.
7. **The records.** TLC walks every sequence, the module's and the tests', from the model's start through the model of the first translation, each no further than its first record that is not matched: an effect the rule forbids, an effect that is not the model's, or an event the model does not find legal. The records after it are counted as `not judged`.
8. **Kept faults.** Steps 5 to 7 run again on a copy with each kept fault. Spex compares the violations on that copy with those on the project's own code to tell [which faults were caught and which cases they reproduced](#kept-faults-and-forbidden-cases).

Last, the proofs:

9. **Proofs.** Where the first four hold, and the code broke no rule, did not differ from the model and failed no case, Spex reports if no proof system is available. Otherwise it checks each translation's proof file in name order to establish that each model keeps the rule and that every other translation agrees with the first, for any values. The first proof file not accepted ends this check, with its reason. With `--full`, or when `--revise` brings the guard in step and the check record already held this model, it checks the proofs whatever the code did.

A **step** is one event with its params and an effect: stated in a case, given by the model, judged by the rule, observed on the code.
A **step of the model** is one legal event in one state of the model.
A **record** is one event the code completed, with its params and the effect the code gave, as the module returned it or a probe wrote it; a **sequence** of records starts from a fresh start.
A translation **allows** a permitted case where every step is legal, its model gives each effect field the step states, and no step is forbidden.
It **forbids** a forbidden case where the steps before the last go so, and at the last step the rule applies, some declared effect agrees with the stated fields, and every such effect is forbidden.
An event is **legal** where the event can happen in this state at all, as a refund cannot before a charge.
An event that is not legal is no step of the model; it is never a violation. Where a case states one, Spex can still cause it on the code, and a record of it is a difference from the model.

This is the report of a passing run of the made-up guard:

```text
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Check record: written, commit guards/lock-9/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    no Git revision, copied files sha256 c73ec52bafd3
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Passes

1 of 1 guards pass.
```

Its revision line reads `no Git revision` because the made-up project is no Git repository.
Its `Check record:` line says the run wrote the guard's check record, for the person to commit ([The check record](#the-check-record)).
`451dd89` is the version this machine's `tlapm` prints; another build prints its own.
The line of counts under the cases says what TLC found of every record: the module's 55 sequences, one for each step of the model and each case, the forbidden one among them, hold 156 records.

The passing run of `lock-10`, whose binding has probes alone:

```text
Protect critical behavior on every change

lock-10 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Check record: written, commit guards/lock-10/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             values outside the declared ones are given to TLC in the declared order: by Spex's own sort, of which TLC checks only that no value stands twice
             the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole
             the tests reach the behavior that matters: not checked; the result says how much of the model the records reached, and not that the code met a forbidden case's steps
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    no Git revision, copied files sha256 1f9160a8350d
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at record 2 of the sequence "a second taker waits" (17542.jsonl, seq "1")
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: "a second taker waits" (17542.jsonl, seq "1")
  Passes

1 of 1 guards pass.
```

The tests wrote 3 sequences, one for each test, and reached 8 of the model's 52 steps: the line says how much of the model the tests reach, and nothing of a run no test made.
`17542.jsonl` is the file of the test process, named by its process number, which differs from run to run.
On the kept fault's copy the test of the permitted case "a second taker waits" opens with the forbidden case's two takes, and the code grants the second: that sequence reproduces the forbidden case.
Where the binding has a module and probes both, the first line is the module's, and the tests' line stands under the cases' line, one count over all records:

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    the project's tests ran with the probes on: 3 sequences of records, each whole
    165 records in 58 sequences: 165 matched, 0 not judged; the rule applied at 79; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
```

`lock-9` run without a proof system, from its `Proofs:` line to its end:

```text
  Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Inconclusive
    the proofs were not accepted: no proof system: set SPEX_TLAPM to a tlapm executable
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), no proof system, Java 21.0.13.1
    no Git revision, copied files sha256 c73ec52bafd3
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Does not pass — the result is Inconclusive

0 of 1 guards pass.
```

## The lines of a guard's block

| Line | Means | Do next |
| --- | --- | --- |
| `<guard> — checks the rule <item>:` | The guard and the rule, the behavior item its guard item cites | Nothing |
| the lines under it | The rule's statement, each link printed as its text, so a citation reads `[lock-4]` | Nothing |
| `Revised by the agent:`, `Brought in step: nothing revised.`, `Not brought in step: --revise is not given.`, `Not brought in step again: the change already revises the guard.` | For a guard whose code is not as its check record holds it | See [A guard brought in step](#a-guard-brought-in-step) |
| `Cannot be checked — <cause>` | Something does not load or cannot be read, and nothing else ran for this guard. The block is the guard's name, the agent's lines where an agent's command ran for it, and these lines alone | See [A guard that cannot be checked](#a-guard-that-cannot-be-checked) |
| `Approval: approved` | The guard item, the rule and each item either cites are as the approval record holds them | Nothing |
| `Approval: not approved — changed: …; added: …; gone: …` | The named items differ from the record | Review each named change with the person. Redraft from Step 3, check the code in Step 5, then follow Step 6 for the proofs and approval |
| `Approval: not approved — no approval record` | There is no approval record | Finish the draft and follow Step 6 |
| `Approval: not approved — the agent wrote the approval record` | The agent that brought the guard in step wrote its approval record, which only a person's word may do | An agent bringing a guard in step may never approve. Leave approval to the person |
| `Approval: not approved — <path>: <cause>` | The approval record cannot be read as `spex approve` writes it, as after a merge conflict | Review the guard as for a first approval, then ask the person; `spex approve <guard>` replaces the record |
| `The person reviewing the rule and cases can run spex approve <guard> if they agree.` | Printed under every `not approved`, for the person | It is not the person's word; never run `spex approve` on this line |
| `Check record: written, commit guards/<guard>/checked.json` | The run wrote the guard's check record, which differs from what stood there | Follow [The check record](#the-check-record) |
| `Check record: removed, commit the removal of guards/<guard>/checked.json` | The record held a part this run did not establish, and keeps none | Follow [The check record](#the-check-record) |
| `Check record: <action> — guards/<guard>/checked.json. The previous record covered this model. Review why the proofs were not accepted and rerun spex verify --full <guard> before committing.` | `<action>` is `written` for a record retaining only `code` or `removed` if nothing remains. Spex did not accept the proofs for the same model | Read the reason on the `Proofs:` line. If no prover was available, set `SPEX_TLAPM` to a working TLAPM before rechecking |
| `Check record: cannot be read — guards/<guard>/checked.json: <cause>` | The record is not in the form `spex verify` writes, as after a merge conflict, so the run took nothing from it | Nothing: the run writes it anew where it establishes a part. Follow [The check record](#the-check-record) |
| `Check record: not written — <cause>` | The record could not be written. No result changes | Mend what the cause names and run again |
| `Not run again: the model check and the proofs, as the check record holds them.` | In place of the four lines from `Cases, without the code:` to `Proofs:`: the model is as the record holds it | See [The check record](#the-check-record) |
| `Not run again: the kept faults, as the check record holds them.` | After the versions, in place of the `Kept fault` lines and of the `Forbidden case` line of each case the code as it stands does not do: the model, the code, the binding's folder, the probes and the kept faults are as the record holds them, so no kept fault was tried | See [The check record](#the-check-record) |
| `Cases, without the code: each of <m> translations allows the <p> permitted cases and forbids the <f> forbidden cases` | Every translation allows each permitted case and forbids each forbidden case. With one translation the line starts `the translation allows` | Nothing |
| `Cases, without the code: <n> cases, <m> translations, <k> failures` | One line follows for each failure | See [Why the check of cases fails](#why-the-check-of-cases-fails) |
| `Cases, without the code: not checked — TLC was stopped after <n> seconds while it evaluated the cases` | A timeout | See [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `Translations against each other: <m> translations, in agreement at every step TLC reached` | Printed for two translations or more: TLC found no step, in any state any of them reaches at the declared values, at which their answers differ | Nothing. Agreement shows the Drafters read the items and the code alike, not that the reading is right: the cases, the person's approval and the code validated against the model carry that |
| `Translations against each other: 1 translation, nothing to compare it with` | The guard has one translation. It is still checked and validated in full, and it does not pass | Check in Step 3 whether you can redraft |
| `Translations against each other: <m> translations, they differ at step <k> of this sequence` | TLC's shortest sequence to a difference follows, with the question its last step puts and each translation's answer | See [A distinguishing sequence](#a-distinguishing-sequence) |
| `Translations against each other: <m> translations, not compared — TLC was stopped after <n> seconds` | A timeout | See [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `On the model: TLC <v> checked every state the model of translation <name> reaches: <n> states, <n> steps; the rule applied at <n> steps` | TLC ended with no state left: in every state, for every legal event, the model's effect is a declared one and the rule does not forbid it | A rule that applied at few steps is thinly checked: look at the declared values with the person |
| `TLC's own estimate of the chance it missed a state: <x>` | TLC's own figure, printed with every complete check: the chance that it took two different states for one | Nothing |
| `On the model: Rule broken on the model — …` | The model, which says what the code does, gives an effect the rule forbids | See [Rule broken on the model](#rule-broken-on-the-model) |
| `On the model: not checked — TLC was stopped after <n> seconds` | A timeout | See [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `Proofs: accepted — the proof system <v> proved, for any values, that each model keeps the rule and <b> agrees with <a>` | Every proof file was accepted: each model keeps the rule, and every translation after the first agrees with the first, for any values. With one translation the line ends `that the model keeps the rule`; with more, `and <b>, <c> and <d> agree with <a>` | Nothing |
| `Proofs: not accepted — <reason>` | Why Spex could not check the proofs or why it did not accept a proof file | See [Why the proofs are not accepted](#why-the-proofs-are-not-accepted) |
| `Proofs: not checked — <why>` | The checks before the proofs did not all hold, so no proof was checked. `<why>` is the first of them that fell short. Spex can validate the code all the same, where that is `the rule is broken on the model` or `the check of cases without the code failed`. `<why>` can also be `the rule is violated on the code`, `the code differs from the model` or `a case failed on the code`: the code or the model is to change, so proofs of this model wait | See the line the reason names |
| `On the code: <n> steps tested, each after a shortest sequence from a fresh start: each gave the model's effect` | Every step of the model was caused on the copy once, and the observed effect equalled the model's each time. For a model of one step the line reads `1 step tested, after a shortest sequence from a fresh start: it gave the model's effect` | Nothing |
| `On the code: <n> steps tested, …: <a> gave the model's effect, <b> an effect the rule forbids, <c> another effect, <d> not reached` | Some did not. A step is not reached where an earlier record of its sequence was already not matched. The line ends `, <e> not judged` where TLC was stopped, or ran out of memory, while it judged the records, before it reached those steps. The counts add up to the steps tested | See the result |
| `On the code: the project's tests ran with the probes on: <s> sequences of records, each whole` | The binding has probes alone: the tests ran in the copy and wrote `<s>` sequences, each whole. `1 sequence of records, whole` for one, `<s> sequences of records, <w> whole` where some are not, and `no sequence of records` where they wrote none | Where not every one is whole, see [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `the project's tests ran with the probes on: …`, under the cases' line | The binding has a module and probes both: the same words as the line above | As above |
| `On the code: <m> of <n> steps tested` | The copy's process did not get through every step | See the cause under `Result:` |
| `the <p> permitted cases went as their steps state`, `<m> of <p> permitted cases went as their steps state` | How many permitted cases the code acted out through the module. The line is printed only where a case was caused, so not after a binding that failed before any event | For fewer than all, see [Case failed](#case-failed) |
| `the <p> permitted cases each opened a sequence and went as their steps state`, `<m> of <p> permitted cases opened a sequence and went as their steps state` | With probes alone: how many permitted cases a sequence of the tests opens with, and went as their steps state there | For fewer than all, see [Case failed](#case-failed) and [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `<r> records in <q> sequences: <a> matched, <b> not judged; the rule applied at <c>; they reached <d> of the model's <e> steps` | What TLC found of every record, the module's and the tests': each was matched, the model's effect at a legal event. `<b>` counts the records after a sequence was cut short. The rule applied at `<c>` records. The matched records reached `<d>` of the model's steps at the declared values | Where the tests reach few steps, tell the person: the tests reach that much of the model, and the code is not validated beyond it |
| `<r> records in <q> sequences: <a> matched, <f> gave an effect the rule forbids, <g> not the model's, <b> not judged; …` | Printed where a record was not matched. `<f>` is the records whose effect the rule forbids, `<g>` those whose effect is not the model's or whose event the model does not find legal; the four counts add up to `<r>` | See the result |
| `…; <h> matched beyond the declared values` | At the end of either line: `<h>` matched records stood at values outside the declared ones, so no step of the model holds them | Nothing |
| `<r> records in <q> sequences, as translation <t> judges them: …` | Either line, where another translation judged a sequence otherwise, applied the rule at another number of its records or did not judge one, and the line `On the code: <n> steps tested, …` says the same before its colon: the counts are the first translation's alone, so `<f> gave an effect the rule forbids` there is not a finding of all translations | See the cause under `Result:` |
| `On the code: not validated — <why>` | The checks without the code did not all hold, so no copy was made | See the line the reason names |
| `On the code: not validated` | A failing binding or a timeout before the copy's process started: no module and no probes, no `files`, a copy that could not be made, or a command that failed or was stopped | See the cause under `Result:` |
| `Result: <result>` | The one result for the guard, the highest row found | See [The results](#the-results) |
| `assumes: …`, and the lines under it | The things every result rests on, one to a line: seven, eight where the binding has probes and a `values` set with an order, one more where the model check and the proofs were taken from the check record, and one more after it where the kept faults were too | Tell the person every one: [What a passing result rests on](#what-a-passing-result-rests-on) |
| `Spex …, Node …, TLC … (the pinned copy), the proof system … (SPEX_TLAPM), Java …` | The versions the run used. `not the pinned copy` where `SPEX_TLC_JAR` names a jar with another digest, and `no proof system` where the run had none | For another jar, tell the person: the result is by a TLC Spex does not pin |
| `its solvers: …` | The solvers the proof system names, each with its version, or `it names none`. Printed only where the run has a proof system | Nothing |
| `revision <commit> [with changes], copied files sha256 <digest>` | The code that was validated: the Git commit, `with changes` where a copied file, or what a link among them led to elsewhere in the project, differs from it, and the first 12 hex digits of the copied files' digest. Without Git the line starts `no Git revision`; where no copy was made it ends `no files copied` | Nothing |
| `limits: <n> seconds for each run of a tool and each command` | The time limit of the guard file | Nothing |
| `Kept fault <name>: caught at step <k> of …`, `caught at record <k> of the sequence <name>` | The sequence below shows the first violation on this copy absent from the project's own code, with the model's effect and the observed effect at its last step | Nothing |
| `Kept fault <name>: not tried — <reason>`, `not caught — <reason>` | The guard did not catch that fault | See [Kept faults and forbidden cases](#kept-faults-and-forbidden-cases) |
| `Forbidden case "<label>": the code as it stands does this` | The project's own code reached the forbidden effect. Its first such sequence is named below | See [Violated on the code](#violated-on-the-code) |
| `Forbidden case "<label>": reproduced by kept fault <name>`, with the sequence under it | A kept fault made the code do what the case says must never happen | Nothing |
| `Forbidden case "<label>": reproduced by no kept fault` | No kept fault made the code do it | See [Kept faults and forbidden cases](#kept-faults-and-forbidden-cases) |
| `Passes` | The guard passes | Nothing |
| `Does not pass — <reasons>` | Every reason that holds | See [Why a guard does not pass](#why-a-guard-does-not-pass) |

A step of a printed sequence reads `<n>. <event> <param>=<value> … -> <field>=<value> …`: the event, its params, then an effect.
A sequence the tests wrote is named `"<test>" (<file>, seq "<seq>")`, the test as its start names it, and `(<file>, seq "<seq>")` where it names none; one the module caused is named `the module, …`.
Which effect it is depends on the place: the model's in a distinguishing sequence and on the model, the observed one in a sequence on the code, the stated one in what `spex approve` prints.
A step with no effect to show has no `->`.
A set prints as `{a, b}` and the missing value as `none`.
A string prints as itself, and in quotes, as JSON writes it, where it could be read as something else: where it is empty, holds a space or one of `,{}<>=:"`, or reads as `true`, `false`, `none` or a number.
After a count of one the report writes `case`, `translation`, `failure`, `state`, `step`, `record`, `sequence` and `second`.

## A guard that cannot be checked

The block is the guard's name, the agent's lines where an agent's command ran for it, and one `Cannot be checked` line for each cause.
A note and steps stand under a cause where TLC met it at a place.
A guard that cannot be checked does not pass, and is not a result: nothing was found about the items or the code.

Two translations with errors of form, both printed in one run:

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:22:28: CHOOSE is not for a translation: choose among values with <Values>First, by the order the binding declares, so no answer rests on TLC's own order
  Cannot be checked — guards/lock-9/translations/b.tla:7:1: Was expecting "==== or more Module body" Encountered "Holder" at line 7, column 1 and token ">>"
```

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:4:1: THEOREM is not for a translation: a translation states no theorem
```

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:32:29: it holds the character U+2014: a translation holds only printable ASCII characters and line ends, which TLC and the proof system read alike
```

An expression TLC could not evaluate, with the sequence that reached it: here `UserFirst` of an empty set, whose definition in the declaration in TLA+ uses `CHOOSE`:

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:20:22: Attempted to compute the value of an expression of form CHOOSE x \in S: P, but no element of S satisfied P.
    TLC met it on the model, after this sequence
      1. take who=ann -> granted=true holder=ann waiting={}
```

An effect that is no declared effect:

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla: the model gives leave an effect the declaration does not hold: {holder: none, queue: 5}
    TLC met it on the model, at step 2 of this sequence
      1. take who=ann -> granted=true holder=ann waiting={}
      2. leave who=ann
```

| Cause | Means | Do next |
| --- | --- | --- |
| `guards/<guard>/translations/<name>.tla:<line>:<col>: <message>`, or the same with no line | The translation's form: a word or a prime it may not hold, a character that is not printable ASCII, the word `MODULE` where it may not stand, an operator missing or with the wrong number of parameters, text TLC's parser refuses, a file it may not load, an expression TLC could not evaluate, a definition that calls itself without end, or an effect the declaration does not hold | Relay the whole line, with any note and steps under it, to that translation's Drafter, to correct its form from the cause alone. Never correct a translation yourself |
| `guards/<guard>/translations/<name>.tla: a translation's name is …`, `'<name>' is the name of a file TLC or Spex loads; pick another`, `'<name>' is the name of a proof file; pick another` | The file's name | Rename the file and have its Drafter change its `---- MODULE <name> ----` line to match |
| `guards/<guard>/translations: no translation; a guard needs two or more` | No translation is saved yet, or every one was dropped | Step 3 of the skill |
| `guards/<guard>/translations/<name>.tla: TLC was stopped after <n> seconds while it read the file` | A timeout while the file was parsed | Run again; if it repeats, relay it to the Drafter |
| `guards/<guard>/proofs/<name>_proofs.tla: no translation <name>; …`, `<path>: only <name>_proofs.tla files are kept in this folder` | A file in `proofs/` that is no proof file of a translation | Remove or rename it; a proof file is named after the translation it proves |
| `guards/<guard>/guard.yaml: <cause>`, `guards/bindings/<binding>/binding.yaml: <cause>`, an item or a patch | A file or an item does not load | Correct what is named. For a case with no entry, an entry for no case or a case entered twice, make the labels in the guard file and in the item the same. A change to the declaration's sets or events, other than its declared values, means drafting the translations again |
| `guards/bindings/<binding>/binding.yaml: code: '<path>' is not among the files a run copies` | A path under `code` lies under no path of `files` | Name under `code` only files the run copies |
| `binding.yaml: sinks: <path> holds '<sink>' outside the code the rule depends on — list it under code, or under apart` | A copied file that is no code the rule depends on, no probe, not under `guards/` and not under `apart` holds a sink's text, in code, a comment, a string or bytes that are no text. The first such file in sorted order is named, with the first sink `sinks` lists that it holds | Where the rule depends on the file, list it under `code`. Where it is a test of the sink, list it under `apart` and say why in the binding's review note. Never drop a sink to settle it |
| `binding.yaml: sinks: <path>: <what the system said>` | A copied file could not be read in the search for sinks | Mend what the system names |
| `guards/<guard>/faults/<name>.patch: <path> is not among the code the rule depends on` | A kept fault changes a file outside the declaration's `code` | A kept fault changes only the code the rule depends on: change the patch, or, where the rule truly depends on that file, add it to `code` |
| `<guard item>: the list entry '<line>' starts with <word> and is not written as a case: …` | A list entry of the guard item starts with `permitted` or `forbidden`, in any letter case, or with `允许` or `禁止` and no Chinese character next, and is not in a case's form, so a reader would take it for a case that `spex verify` does not check | Write it as a case, in the form the line gives, or reword it so that it starts otherwise |
| `guards/bindings/<binding>/binding.yaml: probes: …`, `tests: …`, `guards/<guard>/faults/<name>.patch: <path> is a probe of the binding; …` | A probe that is not copied or not a file, `probes` without `tests` or the other way, or a kept fault that changes a probe | Correct the declaration as the line says; a kept fault changes the code, never a probe |
| `guards/bindings/<binding>/binding.yaml: the declaration in TLA+ does not parse: <message>` | Spex's own generated file was refused | Report it to the person with the message: it is an error in Spex, not in the guard |
| `TLC finds record <k> of the sequence <name> outside the declaration in TLA+, which Spex read as inside it` | Spex handed TLC a record the declaration in TLA+ does not hold | Report it to the person: it is an error in Spex, not in the guard |
| `an error Spex did not expect: <message>` | An error in Spex's own check of this one guard. The other guards are checked all the same | Report it to the person with the message: it is an error in Spex, not in the guard |
| `Java was not found: …`, `Java <version> is too old: …` | `spex verify` runs TLC, which needs Java 11 or later | Offer to install one as [the prerequisites](prerequisites.md#install) say, or set `JAVA_HOME` to one |
| `SPEX_TLC_JAR names <value>, which is no file — …` | The variable names no file | Set it to a `tla2tools.jar`, or unset it |
| `TLC 2.19 could not be downloaded from <url>: <cause> — …`, `what <url> gave is not TLC 2.19: …`, `TLC 2.19 could not be kept at <path>: …` | The pinned TLC could not be had | Have the person download the file the line names, check its sha256 against the one the line gives, and set `SPEX_TLC_JAR` to it |
| `Java ended with status <n> before TLC started: <Java's words>`, `Java was ended before TLC started` | Java ran and TLC did not. Where the line goes on `— SPEX_TLC_JAR names <jar>, which is not the pinned tla2tools.jar`, that file is the likely cause | Set `SPEX_TLC_JAR` to a `tla2tools.jar`, or unset it for Spex to download TLC. Otherwise show the person Java's words |
| `TLC ended with status <n> <doing>`, `TLC was ended <doing>`, `TLC could not start: <cause>` | A run of TLC ended in a way Spex does not read. TLC's words, or else Java's, follow a colon where there are any | Run again with `--output` ([Keeping what the tools ran](#keeping-what-the-tools-ran)) and show the person TLC's own output |
| `TLC's parser could not start: <cause>`, `Java ended before TLC's parser started` | TLC's parser could not be run on a proof file | Run again with `--output` and show the person what Java printed |
| `TLC's table of the model's steps cannot be read: <cause>` | TLC checked the model, and Spex could not read the table of steps it wrote; for `it is too large, <n> bytes` the model has too many steps | For a table too large, declare fewer values with the person. Otherwise run again with `--output` and show the person |

A proof system that cannot be had, and a proof file Spex, TLC's parser or the proof system refuses, leave the guard checkable: its proofs are not accepted ([Why the proofs are not accepted](#why-the-proofs-are-not-accepted)).
The note under a cause says where TLC met it: `on the model`, `comparing the translations`, in a named case, or `judging the records of this sequence`, with the sequence before it.
A note with no steps under it, as `TLC met it on the model`, means that TLC printed no sequence.
Give the Drafter the note and the sequence with the cause: they say which state reached the expression.

## Why the check of cases fails

Handle [Rule broken on the model](#rule-broken-on-the-model) first, even if cases fail or translations differ.
Check that the case's steps say what its words say and correct the steps where they do not.
Then check whether the translation reads the code and the item right at the failed step.
Where it misreads either, move it and its proof file to a fresh folder outside the project, out of the Drafters' inputs.
Where it reads both right, keep it and do as the last column says.

Each failure names one case, by its kind and its label in quotes, and one translation:

```text
  Cases, without the code: 3 cases, 2 translations, 1 failure
    forbidden case "a second taker gets the lock", translation b: step 2 is not forbidden: the rule allows granted=true holder=none waiting={} and 31 more
```

| Failure | Means | Where the translation reads both right |
| --- | --- | --- |
| `step <n> is not legal` | The translation finds that event cannot happen there | The code, as modeled, cannot do what the case states. Follow [When Spex finds the rule broken](../SKILL.md#when-spex-finds-the-rule-broken). At a forbidden case's last step the event cannot happen there at all, so the case shows nothing: put it to the person instead. Spex can cause the step on the code all the same: `Code differs from the model` at it says the code did take the event, so `Legal` is too narrow, and a binding that fails at it cannot cause the event, so put the case to the person |
| `at step <n> the model gives <effect>` | The translation's model gives another effect than a step states | The code, as modeled, does not do what the case states. The same |
| `step <n> is forbidden: the model gives <effect>` | The translation's rule forbids its own model's effect at a step that must be allowed | The code, as modeled, does what the rule forbids. The same. Where the rule forbids what the step itself states, the case and the item disagree: put it to the person |
| `the rule does not apply at step <n>` | At a forbidden case's last step the translation's rule does not apply | The case and the rule's item disagree, which no change to the code mends. Put it to the person: they change the case or reword the item |
| `step <n> is not forbidden: the rule allows <effect> and <k> more` | The translation allows what a forbidden case says must never happen: some declared effect that agrees with the fields the last step states | Check first that the step states every field the case's words speak of: a field left out stands for all its values. Then the same: the case and the item disagree |
| `translation <name>: the rule applies at no step of a permitted case` | Under that translation no permitted case shows the rule at work | Add, with the person, a permitted case in which the rule applies |

Never edit a translation to make a case hold.
A report that lists a failure may print a distinguishing sequence too: set aside each named translation that misreads its sources, with its proof, and run again before you settle it ([A distinguishing sequence](#a-distinguishing-sequence)).
If no translation is left, check the inputs and correct any omissions (with the person for the items), then return to Step 3.

## A distinguishing sequence

Where a guard has two translations or more, TLC checks them side by side, over every sequence of events any of them allows at the declared values.
The check is complete when it ends: `in agreement at every step TLC reached` means no step, in any state any of them reaches, at which they answer differently.
Where they differ, TLC's shortest sequence to a difference is the **distinguishing sequence**.
Every step before its last is one all the translations agree on, shown with the model's effect.
Under the last step stand the one question that step puts and each translation's answer:

```text
  Translations against each other: 2 translations, they differ at step 3 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob -> granted=false holder=ann waiting={bob}
    3. take who=bob
       is step 3 legal? a: yes, b: no
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: not checked — the translations differ
  On the code: not validated — the translations differ
  Result: Inconclusive
    the translations differ
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    no Git revision, no files copied
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: not tried — the translations differ
  Forbidden case "a second taker gets the lock": reproduced by no kept fault
  Does not pass — the translations differ; the result is Inconclusive; kept fault grants-twice not tried; forbidden case "a second taker gets the lock" reproduced by no kept fault
```

The sequence is not run on the code.
The last line under the question says so, and that the effects shown on the earlier steps are the model's, on which the translations agree; each answer to the question is one translation's own.
Where the translations differ at the first step, that line reads `not run on the code` alone:

```text
  Translations against each other: 2 translations, they differ at step 1 of this sequence
    1. reset
       is step 1 legal? a: yes, b: no
       not run on the code
```

When translations differ, the result is `Inconclusive` unless TLC reports `Rule broken on the model`. Spex skips proofs and code validation, so each kept fault is `not tried` and no forbidden case is reproduced.
The `On the model` line is still printed, for the first translation in name order.

The model says what the code does, and the rule says what the rule's item says.
So a question about the model is settled by reading the code, and a question about the rule by the person, unless it turns on the code:

| Question | Settled by | How |
| --- | --- | --- |
| `is step <k> legal?` | the code | Read whether the code can be in that state and the event can happen there. Legal is what can happen at all, never what the code declines to do |
| `what does step <k> give?` | the code | Read what the code gives at that step |
| `does the rule apply at step <k>?` | the code, where both translations' `When`, `While` and `Shall` say the same of the item and the answers part through the state an earlier step left; otherwise the person | For the person only. Applies: a forbidden case that ends with the step. Does not: no case can show it, so the rule's item is reworded with the person |
| `is this effect forbidden at step <k>?` | the same | For the person only. Forbidden: a forbidden case. Permitted, and the model's effect: a permitted case. Permitted, and not the model's effect: no case can show it, so the rule's item is reworded with the person |

Where the code settles the question, correct the declaration in Step 2.
Supply a missing event, input or file, or point to the decisive branch in a `values` or `events` comment.
Name only where to read, never what the code does there or which answer is right.
Adjust case steps as needed.
Only the person settles item meaning and changes the cases.

For a question the person settles:

1. Say it to the person in plain words, as a case would: what happened, in order, and what the last step asks. Use no notation, and do not say which translation answered what.
2. Ask them, recommending no answer as in Step 1 of the skill, and wait for theirs. Never choose it yourself.
3. Add the case or reword the item, as the table says.

After either settlement, return to Step 3 to check whether you can redraft.
Keep your answer, previous translations and how they answered out of the Drafters' inputs.
Never edit a translation to make it agree.
After a redraft run `spex verify <guard>` again.

A case need not repeat the printed sequence: it may state any steps that put the same question.
Where a case was added, it also tells the translations apart without help: one that the answer contradicts fails the check of cases, with the failure named above.

**`is step <k> legal?`**

```text
  Translations against each other: 2 translations, they differ at step 3 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob -> granted=false holder=ann waiting={bob}
    3. take who=bob
       is step 3 legal? a: yes, b: no
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

bob is already waiting for the lock ann holds. Can bob ask for it again?
Read the code: nothing in it stops a waiting user from calling `take` again, so the event can happen and is legal, whatever the code then does with it.
What the code gives there is the event's effect.
Where the code could never be in that state, or the event could never happen there, it is not legal.

**`what does step <k> give?`**

```text
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. leave who=ann
       what does step 2 give?
         a: holder=none queue=0
         b: holder=ann queue=0
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

Each translation's model gives another effect.
Read the code: ann holds the lock and nobody waits; ann leaves. Who holds the lock then?
If the Drafters missed the branch for an empty queue, use `# Read the empty-queue branch of leave.` in the `events` comment for `leave`.
Name only where to read, never what the code does there or which answer is right.
Leave the cases as the person wrote them.

**`does the rule apply at step <k>?`**

```text
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. reset
       does the rule apply at step 2? a: no, b: yes
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

Compare the two translations' `When`, `While` and `Shall`.
Where they say the same of the item, and the answers part because one model kept another state than the other at an earlier step, the code settles it: read what it keeps.
Otherwise ask the person whether the rule has anything to say about that step: "ann holds the lock, and the lock is made new. Does the rule about a held lock say what must be seen then?"

- It does: ask what must never be seen there, and add a forbidden case that ends with that step and that effect. A translation that answers `no` fails it with `the rule does not apply at step <k>`.
- It does not: no case can show it, because a translation whose rule applies there may still allow what the step gives. Reword the rule's item so that it says where it stops applying. A permitted case that ends with that step still shows a reader where the rule stops, as the last two cases of the worked guard in formats.md do.

**`is this effect forbidden at step <k>?`**

```text
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       is this effect forbidden at step 2? granted=false holder=ann waiting={ann, bob}
         a: no, b: yes
       the model gives granted=false holder=ann waiting={bob}
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

The translations agree on what the step gives and on whether the rule applies, and differ on one declared effect the rule might forbid.
The line under the answers says what the model gives at that step.
Here the effect asked about is one the model never gives: ann both holds the lock and waits for it.
Where the effect asked about is the model's own, that line reads `the model gives this effect`.
Where the rules say the same of the item, settle it by the code, as above; otherwise ask whether it may ever be seen: "ann holds the lock and bob asks for it. Bob is refused and the lock stays with ann, and both ann and bob are reported waiting. Must that never be seen?"

| The answer | Do |
| --- | --- |
| Forbidden | Add a forbidden case that ends with that step and that effect. A translation that answers `no` fails it with `step <k> is not forbidden` |
| Permitted, and the report reads `the model gives this effect` | Add a permitted case that ends with that step and that effect. A translation that answers `yes` fails it with `step <k> is forbidden` |
| Permitted, and the report names another effect as the model's | No case can settle it: a permitted case that states this effect fails under every translation by the model's effect, however each reads the rule. With the person, reword the rule's item to say what it leaves free. Where the person says the code is to give this effect, add that as a permitted case too: it fails until the code gives it |

**A sequence beside a failure**

A translation that fails the check of cases is still compared with the others, so one report may hold both a failure and a distinguishing sequence.
Here `b`'s rule allows any effect:

```text
  Cases, without the code: 3 cases, 2 translations, 1 failure
    forbidden case "a second taker gets the lock", translation b: step 2 is not forbidden: the rule allows granted=true holder=none waiting={} and 31 more
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       is this effect forbidden at step 2? granted=false holder=none waiting={}
         a: yes, b: no
       the model gives granted=false holder=ann waiting={bob}
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

Follow [the case failure guidance](#why-the-check-of-cases-fails) before settling a distinguishing sequence.
Never edit a translation to make it agree, and never drop one alone without a failure that names it.
If no translation is left, follow the same check of inputs as for a failed case above.

## Why the proofs are not accepted

Spex reaches the proof check only when the preceding checks without the code hold and the code broke no rule, did not differ from the model and failed no case. With `--full`, or when `--revise` brings the guard in step and the check record already held this model, it reaches it whatever the code did.
If no proof system is available, Spex reports why before checking any proof file.
Otherwise it checks the files in name order and stops at the first one it cannot accept.
In either case, Spex prints the reason after `Proofs: not accepted — ` and again under `Result:`, even if a higher-priority finding determines the result.

```text
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:10:21: the proof system could not prove this step
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Inconclusive
    the proofs were not accepted: guards/lock-9/proofs/a_proofs.tla:10:21: the proof system could not prove this step
```

Proofs that are not accepted make the result `Inconclusive`, unless a higher result was found on the code, and the guard does not pass.
The code has been validated all the same.
A failed proof prints no sequence. A statement may be false at values TLC did not search, or the proof may lack a step.
Also check the failed obligation for overlapping `CASE` arms with different results. TLC can pass even when a proof relies on the first true arm having priority, which TLA+ does not guarantee.
Never edit a translation to make a proof pass.

| Reason, `<p>` being the proof file | Means | Do next |
| --- | --- | --- |
| `no proof system: set SPEX_TLAPM to a tlapm executable` | This guard needs a fresh proof check and the run has no proof system | Offer to install the proof system as [the prerequisites](prerequisites.md#install) say, and pass `SPEX_TLAPM` naming its `tlapm` |
| `SPEX_TLAPM names <value>, which is no file — …`, `SPEX_TLAPM (<value>) does not run as tlapm: … — …`, `SPEX_TLAPM (<value>) names <folder> as its standard modules, which is no folder — …` | `SPEX_TLAPM` names no working `tlapm` | Check the path. Try `--version` and `--where` on that executable in the same environment. Some builds run `ps` at startup. If a required command is blocked, ask the person for a host where it is permitted |
| `<p>: not found — every translation needs its proofs` | A translation has no proof file, as expected in Step 5 | Step 6 of the skill |
| `<p>:<line>:<col>: the proof system could not prove this step`, or the same with no place | The proof system did not prove the step at that place | Relay the reason to the Prover. If the translation relies on arm priority, report the arms and input. Check the evidence in Step 4 and the redraft limit in Step 3. For a false statement, declare more values and return to Step 4. Otherwise have the proof completed |
| `<p>: the proof system could not prove the statements from its theorem RuleProved`, or `theorems RuleProved and AgreementProved` | The theorems do not state what the statements state | Relay it to the Prover |
| `<p>:<line>:<col>: a proof is omitted`, `<p>:<line>:<col>: a step has no proof` | A proof was left out | Relay it to the Prover |
| `<p>: it holds no theorem RuleProved, which proves KeepsRule`, `<p>: it holds no theorem AgreementProved, which proves Agrees` | A theorem is missing or under another name | Relay it to the Prover |
| `<p>: it does not extend SpexStatements_<n>, the statements it proves` | The file does not load its statements | Relay it to the Prover |
| `<p>:<line>:<col>: it states an assumption or an axiom; a proof file holds only definitions of new names, and theorems and lemmas with their proofs`, and the same after `it declares a constant`, `it declares a name it does not define`, `it instantiates a module`, `it holds a USE or a HIDE` | The file holds what a proof file may not | Relay it to the Prover: nothing may be assumed beyond what the declaration in TLA+ assumes |
| `<p>:<line>:<col>: it holds the character U+<hex>: …`, `<p>:<line>:<col>: a comment opened by (*{ …`, `<p>: the word MODULE stands once in the file, …` | The file's text is not of a proof file's form | Relay it to the Prover |
| `<p>:<line>:<col>: <the parser's message>`, `<p>: <the parser's message>`, `<p>: in the module <Module>: <the parser's message>` | TLC's parser refuses the file | Relay it to the Prover |
| `<p>: TLC's parser was stopped after <n> seconds …`, `<p>: the proof system was stopped after <n> seconds` | A timeout | Have the Prover split the proof into smaller steps, or raise `limits.seconds` with the person |
| `the proof system could not start: <cause>`, `<p>: the proof system did not accept it: …` | The proof system did not run or did not prove every obligation | Run again with `--output`. Read `<n>_proofs.tlapm` in `proofs-<n>/prove`. For `Expr.Anon: Recursive`, isolate the file as in Step 6. A translation that fails to load alone goes to its Drafter for form correction. A proof file goes to its Prover. Report a tool failure to the person. |

Some of these, as printed:

```text
  Proofs: not accepted — guards/lock-9/proofs/b_proofs.tla: not found — every translation needs its proofs
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:10:21: a proof is omitted
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:6:39: a step has no proof
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla: the proof system could not prove the statements from its theorem RuleProved
  Proofs: not accepted — guards/lock-9/proofs/b_proofs.tla: it holds no theorem AgreementProved, which proves Agrees
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:4:1: it states an assumption or an axiom; a proof file holds only definitions of new names, and theorems and lemmas with their proofs
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:4:7: it holds the character U+00E9: a proof file holds only printable ASCII characters and line ends, which TLC and the proof system read alike
```

Never make a proof pass by changing a statement, an assumption, a translation or the declaration, and never declare fewer values for it.

## The results

A guard gets one result: the highest row of this table that a run finds.

| Result | What it establishes |
| --- | --- |
| `Violated on the code` | The code did what the rule forbids |
| `Code differs from the model` | The code gave an effect the model does not give and the rule does not forbid, or did an event the model does not find legal there |
| `Rule broken on the model` | TLC found a sequence after which the model, which says what the code does, gives an effect the rule forbids, and the code did not show whether it does the same |
| `Case failed` | A case did not go on the code as its steps state |
| `Inconclusive` | The check could not settle, as when time ran out, a case did not hold without the code, the translations differ, the rule applied at no step, the proofs were not accepted, a sequence did not repeat or was not whole, a permitted case was not seen, the tests failed, the binding failed, or an agent changed what it may not or its command failed |
| `Rule proved, code validated` | TLC checked every state the model reaches, complete for the declared values, and the model never gives an effect the rule forbids. The proof system proved, for any values, that each model keeps the rule and that every other translation agrees with the first. On the code, every step of the model was caused once through the module, or every sequence the tests wrote was whole, every record was the model's, and every permitted case and all but the last step of each forbidden case the module caused went as stated |

Report a result in these words, with what it assumes.
`Rule proved, code validated` is no proof about the code: the code can still break the rule in a run no test made.
Never call the code or the guard verified, valid or proved.

## Rule broken on the model

From the `On the model:` line to the result:

```text
  On the model: Rule broken on the model — TLC 2.19 found it at step 2 of this sequence, in the model of translation a
    1. take who=bob -> granted=true holder=bob waiting={}
    2. take who=cy
       the model gives granted=true holder=bob waiting={cy}
       forbidden by the rule
  Proofs: not checked — the rule is broken on the model
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 42 gave the model's effect, 2 an effect the rule forbids, 0 another effect, 8 not reached
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 138 matched, 10 gave an effect the rule forbids, 0 not the model's, 8 not judged; the rule applied at 72; they reached 42 of the model's 52 steps
    Violated on the code — found at step 2 of this sequence
      1. take who=bob -> granted=true holder=bob waiting={}
      2. take who=cy
         the model gives granted=true holder=bob waiting={cy}
         the code gave   granted=true holder=bob waiting={cy}
         forbidden by the rule
  Result: Violated on the code
```

In the model of the first translation in name order, TLC reached a step at which the model's effect is one the rule forbids.
No proof is checked, but Spex runs the code all the same, and what the code did decides the result:

| Result | The code | Do |
| --- | --- | --- |
| `Violated on the code` | Breaks the rule too, as here | [Violated on the code](#violated-on-the-code) |
| `Code differs from the model` | Did something else than the model gives | [Code differs from the model](#code-differs-from-the-model): the model misreads it |
| `Rule broken on the model` | Was not validated, or no record showed what it does there | Read on |

The code is not validated where the binding is still to be written, the translations differ or were not compared, the check of cases was stopped or TLC was stopped while it listed the model's steps.
Check whether the model reads its sources right, by comparing each step with the code and the rule operators with the rule's item:

| The model | Do |
| --- | --- |
| Misreads the code | Name the file and lines that contradict the model and explain what the code does at that step. Review the declaration in Step 2 for omissions |
| Misreads the item, in a rule operator | Quote the words of the item that `When`, `While` or `Shall` contradicts and explain how the operator differs. Leave the item unchanged |
| Reads both right | That translation stands. Finish the guard and report the finding as [When Spex finds the rule broken](../SKILL.md#when-spex-finds-the-rule-broken) says |

Never settle it by changing the rule's item or a case, and never edit a translation to make it go away.

For either [misreading](../SKILL.md#a-misreading), keep your reading out of the Drafters' inputs.
Apply Step 3's limit across all findings for this guard.
With unchanged inputs you can redraft all translations at most once, whatever the reason.
If another redraft would be needed, keep the drafts, report the finding, any sequence and your reading of the code or item to the person and stop drafting.

## Violated on the code

From the `On the code:` line to the result:

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 10 gave the model's effect, 6 an effect the rule forbids, 0 another effect, 36 not reached
    1 of 2 permitted cases went as their steps state
    156 records in 55 sequences: 61 matched, 45 gave an effect the rule forbids, 0 not the model's, 50 not judged; the rule applied at 45; they reached 10 of the model's 52 steps
    Violated on the code — found at step 2 of the permitted case "a second taker waits"
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=bob
         the model gives granted=false holder=ann waiting={bob}
         the code gave   granted=true holder=ann waiting={bob}
         forbidden by the rule
    Case failed — case "a second taker waits", step 2, field granted: stated false, observed true
  Result: Violated on the code
```

On the copy, a step gave an effect the rule forbids.
The report prints the sequence with the observed effects, the model's effect and the code's at its last step, and `forbidden by the rule`.
It is found at a step of the model, `of this sequence`, or at a step of a case.
Only the first violation is printed under `On the code:`. The counts include the other violations.
Even when that first violation is in a permitted case, the report names each forbidden case the code itself carried out, in the order the guard item lists them.

```text
  Forbidden case "a second taker gets the lock": the code as it stands does this
    the module, the forbidden case "a second taker gets the lock"
```

A probe can also show a violation, here at the second record of a test's sequence.

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, 2 whole
    1 of 2 permitted cases opened a sequence and went as their steps state
    9 records in 3 sequences: 7 matched, 1 gave an effect the rule forbids, 0 not the model's, 1 not judged; the rule applied at 4; they reached 5 of the model's 52 steps
    Violated on the code — found at record 2 of the sequence "TestGrantGap" (4711.jsonl, seq "3")
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=bob
         the model gives granted=false holder=ann waiting={bob}
         the code gave   granted=true holder=ann waiting={bob}
         forbidden by the rule
    Case failed — case "a second taker waits", step 2, field granted: stated false, observed true, in the sequence "TestGrantGap" (4711.jsonl, seq "3")
  Result: Violated on the code
    a sequence of records is not whole: "TestGrantGap" (4711.jsonl, seq "3"): place 3 is missing
```

The records before it are printed with the effects the code gave, the 20 nearest where there are more, and the record after it is `not judged`.
Where another translation that judged the sequence gives another effect at that record, `the model gives` reads `the model of translation <t> gives`.

The code breaks the rule on that sequence.
Show the person the sequence in plain words.
Check that the module or the probe reports what the code did.
While drafting, finish the guard and offer it for approval as [When Spex finds the rule broken](../SKILL.md#when-spex-finds-the-rule-broken) says. It can pass once the code no longer does this and each forbidden case has a kept fault.
When bringing a guard in step, change no item and no file of the code any rule depends on.
Change no translation, case or declared value to make it go away.

## Code differs from the model

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 49 gave the model's effect, 0 an effect the rule forbids, 3 another effect, 0 not reached
    1 of 2 permitted cases went as their steps state
    156 records in 55 sequences: 152 matched, 0 gave an effect the rule forbids, 4 not the model's, 0 not judged; the rule applied at 76; they reached 49 of the model's 52 steps
    Code differs from the model — found at step 4 of this sequence
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=bob -> granted=false holder=ann waiting={bob}
      3. take who=cy -> granted=false holder=ann waiting={bob, cy}
      4. leave who=ann
         the model gives holder=bob queue=1
         the code gave   holder=cy queue=1
         not forbidden by the rule
    Case failed — case "the first waiting user is next", step 4, field holder: stated bob, observed cy
  Result: Code differs from the model
```

The code gave an effect the model does not give and the rule does not forbid.
The rule was not seen broken, and the check cannot go on from there: every later step of that sequence would start from a state the model does not describe.
So the guard does not pass.

Check the module or the probe and test first.
A binding that reports the effect wrongly gives the same line.
If the model misread the code, follow Step 4 for [evidence](../SKILL.md#a-misreading) and Step 3 for the redraft limit even if every translation agreed.
Where a case states what the code does not do, as here, show the person: either the case is wrong or the code is, and only the person changes a case.
Never change a translation to fit the code.

At a record of the tests, the same words follow `found at record <k> of the sequence <name>`.
Where the model does not find the event legal there, a line says so in place of the model's effect, and no line on the rule follows:

```text
  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    11 records in 4 sequences: 10 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps
    Code differs from the model — found at record 2 of the sequence "the holder takes again" (5361.jsonl, seq "4")
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=ann
         the model does not find the event legal here
         the code gave   granted=false holder=ann waiting={ann}
  Result: Code differs from the model
```

The holder took the lock again, which the model says cannot happen, and the code did it.
An event that is not legal is never a violation: the rule says nothing there.
Check the probe and the test first: a test that does not start the code fresh, in the state the model starts in, gives this line at its first record.
Otherwise the model's `Legal` is too narrow.
Follow the same checks as for an unexpected effect above.

## Case failed

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    1 of 2 permitted cases went as their steps state
    156 records in 55 sequences: 155 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
    Case failed — case "the first waiting user is next", step 4, field holder: stated bob, observed cy
  Result: Case failed
```

A case did not go on the code as its steps state: a stated effect field was not what the code gave.
Here every step of the model gave the model's effect, each from its one shortest sequence, and the case reached the same state of the model by another sequence: the code does not forget the order in which users came, and the model does.
The record at that step is not the model's, and is counted so, but it is a failed case and no difference from the model: where a record differs in a field its case states, the result is `Case failed`; where the model does not find its event legal either, `Code differs from the model`; where its effect is also one the rule forbids, `Violated on the code`.

With probes alone, the case is looked for in every sequence of the tests that opens with its steps, and the line names the sequence, as `Case failed — case "a second taker waits", step 2, field granted: stated false, observed true, in the sequence "TestGrantGap" (4711.jsonl, seq "3")` above.

Check the module or the probe and test first.
Did the event happen as stated, and did the binding report what the code did?
A mistake there is yours to correct.
Otherwise show the person the difference. The case stands unless they change it, and the guard fails until one of the two changes.
Never change a case's words or its stated effect to match the code without them.

Where the `Cases, without the code` line lists the case too, compare the value it says the model gives at the same step with the one observed. If they are the same and the records line counts no record as not the model's, the model reads the code right, no redraft is spent, and the failed case is the finding. If they differ, if the line gives no value for that step, or if that record is not the model's, the model misreads the code there.
If the model also misreads the code, follow Step 4 for [evidence](../SKILL.md#a-misreading) and Step 3 for the redraft limit.
In the queue example, cite the lines that preserve arrival order and compare them with the state the model kept.
If the declaration already gives the Drafters everything they need to see the order, leave it alone.
If the Drafters already redrafted on these inputs to settle a different question, keep the drafts and stop.
Show the person the case steps, the differing field (`holder`), its stated and observed values (`bob` and `cy`), and your reading of the code.

## Why a result is Inconclusive

The causes are printed under `Result: Inconclusive`, and under a higher result too where one was found: a violation, a difference or a failed case in the records stands, and the cause is printed under it.

| Printed cause | Means | Do next |
| --- | --- | --- |
| `the agent changed code the rule depends on: <path>`, `the agent changed a kept fault that still applied: <path>`, `the agent changed another guard's kept fault: <path>`, `the agent changed another guard's check record: <path>`, `the agent's command …` | The agent that brought the guard in step did what it may not, or its command failed | See [A guard brought in step](#a-guard-brought-in-step) |
| `the check of cases without the code failed` | A failure is listed under the `Cases, without the code` line | See [Why the check of cases fails](#why-the-check-of-cases-fails) |
| `the translations differ` | A distinguishing sequence is printed, and no translation judges the code | See [A distinguishing sequence](#a-distinguishing-sequence) |
| `the translations were not compared: TLC was stopped after <n> seconds` | Comparing them took longer than the limit | Declare fewer values, or raise `limits.seconds` where the comparison is large for good reason. Where one translation's model reaches no end of states, relay that to its Drafter |
| `a timeout: TLC was stopped after <n> seconds while it evaluated the cases`, `… while it checked the model`, `… while it listed the model's steps`, `… while it judged the records` | A run of TLC took longer than the limit. Where it was a run that judged the records, no record of it or of a later run is judged, and the counts name them `not judged` | For the model: a state that grows with every event, as a count or a log does, gives a model with no end. Relay it to the Drafter of the first translation; do not raise the limit for it. Otherwise declare fewer values or raise `limits.seconds` |
| `a timeout: not done after <n> seconds` | A command, or the copy's process, was stopped at `limits.seconds`, and every process it started that Spex can find with it: those of its group, and on Linux also one that started a session of its own but still holds the copy's folder in its environment | Find what is slow or never returns in the commands, the module or the code. Raise `seconds` only where the code is slow for good reason |
| `TLC ran out of memory while it judged the records` | A run of TLC on the records needed more memory than Java gave it, as for one sequence of a million records | Have the tests write shorter sequences, or give Java more memory with the person |
| `the rule applied at no step of the model` | TLC checked the model to its end, and in no state did the rule apply | The declared values or events cannot reach what the rule speaks of. Look at the declaration against the code; a change to its sets or events means drafting the translations again |
| `a failing binding: <cause>` | The binding lacks both its module and its probes (`no binding.mjs and no tests`) or its `files` (`the declaration names no files`), the copy could not be made, as where `the project's files changed while the guard was checked[: <path>]` or `<path> leads out of the project`, a command or the test command could not start, a command ended with a non-zero status, the module did not load or lacks an export, a function threw, a returned value is not the declared effect, the copy's process ended before every sequence was caused, a probe wrote a line that is refused, the folder of records holds an entry that is no `<name>.jsonl` file, `the folder of records could not be read: <cause>`, or the tests wrote no sequence. A path the cause names inside the copy is relative to the copy. The project's files changed where a file of the binding's folder or a probe changed, was added or is gone since the guard was loaded, or the copied files changed before a kept fault's copy was made. A path leads out of the project through a link that leaves it. The folder of records could not be read where the tests removed the folder `SPEX_RECORDS` names or left a file of it unreadable, and none of their lines was read | Before Step 5, `no binding.mjs and no tests` is expected. Where the project's files changed, run again once nothing is editing the project. Where a path leads out of the project, keep the file in the project. Where the folder of records could not be read, mend the tests. Otherwise correct the module, the probe, `files`, `commands` or `tests`. Where the cause names a value outside its declared type, the declaration may be too narrow for what the code returns: changing its sets or events means drafting the translations again |
| `a project file loaded from outside the copy: <path>` | The module, or code it loads, reached a project file that `files` does not name. This is seen in the main thread of the copy's process alone | Add it to `files` |
| `a sequence did not repeat: caused again, its last step gave another effect` | Through the module, the same events from a fresh start gave two effects; both are printed, as `first` and `again`. TLC judges both records, so the result above it is often `Code differs from the model` | Find what the module or the code keeps from one sequence to the next, or what depends on the clock, a random number or the order of a listing. Correct the module; where it is the code's own behavior, make its cause an event, or tell the person the behavior cannot be validated this way |
| `the proofs were not accepted: <reason>` | The proof system was unavailable or Spex could not accept a proof file | See [Why the proofs are not accepted](#why-the-proofs-are-not-accepted) |
| `the tests ended with status <n>[: <cause>]`, `the tests were ended before they finished[: <cause>]` | The test command failed, or a signal ended it, `<cause>` being the last line of its standard error. Its records were judged all the same | A test of the project failed: show the person. The result stays `Inconclusive` even where every record matched |
| `the tests left processes running when they ended` | The test command ended, whatever its status, while a process it started still ran. Spex stopped that process before it read the lines, so whatever it had yet to write is missing. It can only see such a process in the test command's group, or on Linux one that holds the copy's folder in its environment; on macOS one that started a session of its own, and on Windows any, goes unseen | Find the test or the harness that starts a process and does not wait for it, as a server, a worker or a watcher, and have it wait for that process or stop it before the tests end |
| `a timeout: the tests were not done after <n> seconds` | The test command was stopped at `limits.seconds`, and all it started. The lines written so far were judged | Find the test that never ends; raise `seconds` only where the suite is slow for good reason |
| `a sequence of records is not whole: <name>: <why>[, and <n> more]` | A sequence the tests wrote lacks a line or holds one too many, so the records after the gap were not judged. `<why>` is the first that holds: `it has no start`, `its start is written twice`, `place 0 is written twice`, `its start cannot be read`, `place <k> is missing`, `place <k> is written twice`, `place <k> cannot be read`, `place <k> is a second start`, `a line stands after its end`, `it has no end` | Mend the probe: each sequence's places count from its start at 0, one more on each record, and its end one past the last. A sequence with no end is often a test that stopped before its tear-down, or a process that ended while it wrote |
| `a permitted case was not seen on the code: "<label>"` | With probes alone, no sequence of the tests opens with the case's steps | Name or write the test that makes the code fresh and opens with the case |
| `the rule applied at no record` | TLC judged every record, and at none did the rule apply | The tests do not reach what the rule speaks of: write a test that does |
| `the translations judge a sequence of records differently: <name>: <a>: <answer>; <b>: <answer>[, and <n> more]` | The run did not take accepted proofs from the check record, so when it judged the records the translations had been compared only at the declared values, and the records hold a value outside them. Every translation then judged the records, and of the sequence `<name>` they say different things, each translation's `<answer>` being `every record matched`, `record <k> forbidden by the rule`, `record <k> not the model's` or `record <k> not legal`. No violation or difference from the model is taken from that sequence, and no kept fault is caught by it. Under the line the sequence is printed to the record at which the translations part, with the effect the code gave there and each translation's answer | You can declare the outside value to have TLC compare at that value. Follow [A distinguishing sequence](#a-distinguishing-sequence) |
| `a timeout: TLC was stopped after <n> second[s] while it judged the records under translation <name>` | Where the records are judged under every translation, as in the row above, a run of translation `<name>` took longer than the limit. What the first translation found in a sequence that run did not judge is not taken | As for a run of the first translation: declare fewer values or raise `limits.seconds` |
| `TLC ran out of memory while it judged the records under translation <name>` | The same, where a run of translation `<name>` needed more memory than Java gave it | As for a run of the first translation: have the tests write shorter sequences, or give Java more memory with the person |

A failing binding:

```text
  On the code: 0 of 52 steps tested
    1 of 2 permitted cases went as their steps state
    4 records in 2 sequences: 4 matched, 0 not judged; the rule applied at 2; they reached 2 of the model's 52 steps
  Result: Inconclusive
    a failing binding: leave threw: the queue is full
```

A sequence that does not repeat, through the module:

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 26 gave the model's effect, 0 an effect the rule forbids, 0 another effect, 26 not reached
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 66 matched, 0 gave an effect the rule forbids, 26 not the model's, 64 not judged; the rule applied at 26; they reached 27 of the model's 52 steps
    Code differs from the model — found at step 1 of this sequence
      1. take who=bob
         the model gives granted=true holder=bob waiting={}
         the code gave   granted=true holder=bob waiting={bob}
         not forbidden by the rule
  Result: Code differs from the model
    a sequence did not repeat: caused again, its last step gave another effect
      1. take who=bob
         first  granted=true holder=bob waiting={}
         again  granted=true holder=bob waiting={bob}
```

While a guard with accepted proofs lacks its module, from the `Proofs:` line to the result's first cause:

```text
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: not validated
  Result: Inconclusive
    a failing binding: no binding.mjs and no tests
```

That block ends `Does not pass — not approved; the result is Inconclusive; no kept fault; forbidden case "a second taker gets the lock" reproduced by no kept fault`, as expected until Step 5 and the approval.

A sequence that is not whole: a probe skipped place 3 of the third sequence, so the record after the gap was not judged, as in the probes violation above: `a sequence of records is not whole: "TestGrantGap" (4711.jsonl, seq "3"): place 3 is missing`.

A line that is refused: the probe wrote a `take` whose user is `"bob "`, with a space at its end, at line 13 of its file.
The refused line spoils its sequence from its place on, and no other:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, 2 whole
    the 2 permitted cases each opened a sequence and went as their steps state
    8 records in 3 sequences: 7 matched, 1 not judged; the rule applied at 3; they reached 5 of the model's 52 steps
  Result: Inconclusive
    a failing binding: a probe wrote what is no line of the binding: 4711.jsonl:13: event take: params: who: "bob " cannot be a value (printable ASCII, no space at either end)
    a sequence of records is not whole: "TestBad" (4711.jsonl, seq "3"): place 2 cannot be read
```

Every line that has no sequence or place, or is refused, is a failing binding, told by its file and line with what is wrong, as:

| Cause, after `<file>:<line>: ` | Means |
| --- | --- |
| `the line is cut short: it has no line end` | the file's last text has no LF, as where a process ended while it wrote |
| `it is no JSON`, `it is no JSON object` | the line is not one JSON object |
| `"spex" must be "start", "record" or "end", found <data>`, `"seq" must be …`, `"n" must be a whole number from 0, found <data>` | the line has no sequence or no place |
| `unknown key "<key>"`, `"test" must be a string, found <data>` | a key the line's kind does not take |
| `the binding declares no event <data>` | an event the declaration does not name |
| `event <event>: params: '<name>' is not declared`, `event <event>: effect: no value for '<name>'` | a param or field too many, or one missing |
| `event <event>: effect: <field>: expected <type>, found <data>`, `… a value repeats in <data>` | a value out of its type, or a set with a value twice |
| `event <event>: params: <field>: <the string> cannot be a value (printable ASCII, no space at either end)` | a string no value can be |
| `event <event>: params: <field>: '<value>' is a declared value of values <other>; a value belongs to one set` | a value of another set |

Where several lines are refused, the first is printed with the count of the others, `, and <n> more lines`.

A permitted case that no sequence opens with: the one test the tests ran does not open with the case's two takes:

```text
  On the code: the project's tests ran with the probes on: 1 sequence of records, whole
    0 of 2 permitted cases opened a sequence and went as their steps state
    3 records in 1 sequence: 3 matched, 0 not judged; the rule applied at 0; they reached 3 of the model's 52 steps
  Result: Inconclusive
    a permitted case was not seen on the code: "a second taker waits"
```

The tests ended with another status: a test of the project failed, though every record matched:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps
  Result: Inconclusive
    the tests ended with status 1
```

The translations judge a sequence of records differently: the user `zed` is no declared value, and at the record where they part `a` finds the code's effect forbidden by the rule and `b` finds it only not the model's:

```text
  Result: Inconclusive
    the translations judge a sequence of records differently: "TestFourth" (4711.jsonl, seq "3"): a: record 2 forbidden by the rule; b: record 2 not the model's
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=zed
         the code gave   granted=true holder=ann waiting={zed}
         a: forbidden by the rule, its model giving granted=false holder=ann waiting={zed}
         b: not the model's, its model giving granted=false holder=ann waiting={zed}
    the proofs were not accepted: guards/lock-10/proofs/b_proofs.tla:33:9: the proof system could not prove this step
```

## What a passing result rests on

`Rule proved, code validated` is three things, and say which is which:

- **The model is checked.** TLC, a model checker others trust, checked every state the model reaches, complete for this model at the declared values: the model never gives an effect the rule forbids.
- **The rule is proved.** The proof system proved, for any values the declaration's assumptions allow, that each translation's model keeps the rule and that every other translation agrees with the first.
- **The code is validated.** Through the module, every step of the model was caused on the copy once, at the declared values, from a fresh start after one shortest sequence; through the probes, the project's tests ran and every sequence they wrote was whole. TLC walked every record through the model, and each was the model's. That is testing: the module leaves out none of the model's steps, the tests reach what the line of counts says, and the code can still break the rule in a run no test made.

The report's `assumes:` lines say what every result takes for granted, each with how it is held, and the person must hear every one:

| Assumed | Means |
| --- | --- |
| `the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model` | The translations are read from the items and the code; the cases, the agreement of translations drafted apart, the approval and the code's records tie them to both. Where one agent drafted every translation, each says so in its first line, and their agreement then shows less |
| `the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault` | Every translation is written over the same declaration, so none can show what it leaves out: an event or a set it lacks is not checked. A kept fault that breaks the rule and is caught shows the declaration reaches that breach |
| `a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files` | A proof file assumes nothing and holds only what a proof file may |
| `TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII` | The two tools are taken to read the same text the same way |
| `the proof system <v> and its solvers are sound: not checked` | The proof system takes its solvers' answers without checking them again. The line reads `the proof system and its solvers` where the run had none |
| `values outside the declared ones are given to TLC in the declared order: by Spex's own sort, of which TLC checks only that no value stands twice` | Printed only where the binding has probes and a `values` set with an order: a probe's line may hold a value the declaration does not list, and Spex, not TLC, works out where it stands in the order |
| `the module reports every event truly and in order: checked in part, by each kept fault` | The module causes each event as declared and reports what the code did |
| `the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole` | With probes alone: each probe writes every event the code completes, with what the code did. An event no probe wrote leaves no gap. With a module too, the line reads `the module and the probes report …` |
| `the tests reach the behavior that matters: not checked; the module tries each step of the model once` | Only the declared events were tried on the code, with only the declared values, each step of the model from one sequence |
| `the tests reach the behavior that matters: not checked; the result says how much of the model the records reached, and not that the code met a forbidden case's steps` | With probes alone: the project's tests chose what ran, and the line of counts says how many of the model's steps they reached |
| `the check record is true of this model: not checked` | Where the model check and the proofs were taken from the check record: that they held on this model is not checked again. A full run, `spex verify --full`, rests on no record |
| `the check record is true of these kept faults: not checked` | Last, where the kept faults were taken from the check record: what the second and sixth lines say each kept fault checks is what the runs that wrote the record found. A test or helper outside the recorded digests can change a kept fault's result: after changing one, run `spex verify --full` |

On a passing run the kept faults show that the same check, on code with a known defect, sees the rule broken, and that each forbidden case can happen on the code.

## Kept faults and forbidden cases

A kept fault is caught at the first violation on its copy that Spex did not find anywhere on the project's own code.
On either copy, TLC must say `"forbidden"` at the record under every translation that judges the sequence.
Compare every record from the fresh start through that record. The events, params and observed effects must all match for two violations to be the same.
Compare values by their types, so the order of a set's members makes no difference. Ignore sequence names, sources and later records.
A mere difference from the model, a failed case or a failed test does not catch it.
It is `not tried` where no copy was made for it, and otherwise `not caught`.
Either keeps the guard from passing.
Keep each fault's own result and reason.
If the unmodified copy also fails to build or import a module, resolve that failure before investigating individual faults.
Correct only `files`, `commands` or `tests` in the declaration, or the binding's module, and run again.
Report a failure in the project's own code or build configuration to the person.
Make a separate fix only if the person asked in this conversation to fix that problem.
Never use a command or the module to rewrite copied project inputs or undo a kept fault.
Never rewrite patches to cure a shared failure.

On each copy Spex looks for each forbidden case in the sequence the module caused for it and in every test sequence that opens with its steps.
Each step must match every field it states, including at the last step, where TLC must find a violation.
If the project's code does this, the report names its first such sequence and credits no fault for the case, even one caught elsewhere.
The result already rules out a pass, so `Does not pass` gives no separate reason for that case.
Otherwise a fault **reproduces** the case only through a violation absent from the project's own code. The report names the first sequence that shows this for each such fault.

A fault caught and one not caught, from a run with both:

```text
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Kept fault last-waiting: not caught — the code gave no effect the rule forbids in 52 steps tested; 3 did not give the model's effect
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Does not pass — kept fault last-waiting not caught
```

`lock-10` with the kept fault `last-waiting` in place of `grants-twice`:

```text
  Kept fault last-waiting: not caught — the code gave no effect the rule forbids in 9 records judged; 1 not matched; the tests ended with status 1
  Forbidden case "a second taker gets the lock": reproduced by no kept fault
  Does not pass — kept fault last-waiting not caught; forbidden case "a second taker gets the lock" reproduced by no kept fault
```

The fault made the project's own test fail as well: the status is named, and does not catch the fault.
With no fault left that grants a second taker, no fault reproduces the forbidden case either.

If the test triggered a breach during a call, keep the fault and look at the evidence again. Check where the effect was recorded and whether an earlier mismatch stopped TLC before it could judge that record. Reading only the restored state will miss a temporary breach even when every record matches.

If the test triggered the defect without a breach and the original and faulty copies gave the same allowed result, compare the reasons.
Look at the code's own diagnostics when the probe records only the outcome.

For example, in Spex's guard on its own verifier, both copies can refuse publication.
On the original copy, an agent's edit to protected code both stops the guard's checks early and makes the run unfit to publish.
On the faulty copy, a patch removes the check shared by those two decisions, so the verifier continues and writes a new check record.
The uncommitted record independently blocks publication.
To test the publication decision, plant a fault only where that decision uses the shared check.
Leave the early stop, the check for uncommitted files and the probe intact.

Sometimes two checks each enforce the rule on their own.
If only a combination exposes the forbidden effect, plant it on a copy and keep it as one fault.
Explain why each change is needed in the patch description (Step 5, item 7).
Never disable a check in the project itself. Leave the probe intact when planting the fault.

| Printed after `Kept fault <name>:` | Means | Do next |
| --- | --- | --- |
| `not tried — the check of cases without the code failed`, `the translations differ`, `the translations were not compared`, `the model was not checked`, `the rule applies at no step of the model`, or `TLC was stopped after <n> seconds while it listed the model's steps` | The checks without the code did not all hold, so no copy was made | See the line the reason names |
| `not tried — the binding failed: <cause>` | The binding failed before a copy stood: it has no module and no probes, as before Step 5, its declaration names no `files`, or the copy could not be made, the fault's or that of the project's code, without which no kept fault is tried | Before Step 5, nothing. Otherwise correct what the cause names |
| `not caught — every violation on this copy was also found on the code as it stands` | TLC found violations, all present without the fault. No sequence follows | Keep the fault. The code as it stands already breaks the rule in the same way, so this run cannot show that the guard catches it. It is tried again once the code changes |
| `not caught — the code gave no effect the rule forbids in <n> steps tested`, with `; <k> did not give the model's effect` where some differed; with probes, `… in <n> records judged`, with `; <m> not matched`, `; the tests ended with status <s>` and `; the tests left processes running when they ended` where they hold | With the kept fault, no record judged gave an effect the rule forbids | If the test missed the trigger, exercise that path. For a module, declare missing values, add, with the person, a permitted case for a history the shortest paths miss, or choose a reachable fault that tests the same observation. A replacement for a temporary breach must still restore the expected state before return. If the test triggered a breach, record its effect where it happens. If the test triggered the defect without a breach and both copies gave the same allowed result, compare their reasons as above. If the defect gave a different result that the rule still allows, choose a fault that breaks the rule |
| `not caught — the patch does not apply: <cause>` | A file it names was not copied or is not text, or a hunk matches nowhere: the code has moved | Write a replacement on today's code that reproduces the same forbidden cases. While bringing a guard in step, only a fault whose patch no longer applies may be replaced |
| `not caught — the patch changes nothing` | After the patch every copied file is as it was | Write a patch that changes what the code does |
| `not caught — the binding failed: <cause>` | With the kept fault, a command or the module failed | Where the cause names a value outside its declared type, the declaration is too narrow for what broken code returns: widen it and draft the translations again. For a failure specific to this fault, choose a fault that leaves the code building and running and changes only what it does |
| `not caught — a timeout: not done after <n> seconds`, `a timeout: the tests were not done after <n> seconds`, `TLC was stopped after <n> seconds while it judged the records`, `TLC ran out of memory while it judged the records` | With the kept fault, a command, the copy's process, the test command or TLC was stopped | Choose a kept fault that does not hang the code |
| `not caught — a project file was loaded from outside the copy: <path>` | With the kept fault, the module reached a project file that `files` does not name | Add it to `files` |
| `not caught — the translations judge a sequence of records differently: …`, `TLC was stopped after <n> second[s] while it judged the records under translation <name>`, `TLC ran out of memory while it judged the records under translation <name>` | With the kept fault, not every translation that judged the records found the forbidden effect: they judge a sequence differently, or another translation's run was stopped before it judged it. The sequence they judge differently is printed under the line, as under `Result:` | See the same causes under [Why a result is Inconclusive](#why-a-result-is-inconclusive) |

For `Forbidden case "<label>": reproduced by no kept fault`:

- Where every kept fault is `not tried`, settle what kept them from being tried first.
- Otherwise write a kept fault that makes the code do what the case says must never happen, or mend the one meant to. With a module, the module causes the case on each fault's copy; with probes alone, a test must open with the case's steps on the fault's copy.
- A violation found only on a fault's copy can catch it elsewhere without reproducing this case.

A patch that names a path outside the declaration's `code`, a probe, or that is no unified diff of the kind allowed, is not one of these: the guard is `Cannot be checked` ([formats.md](formats.md)).

## Why a guard does not pass

| Reason | Do next |
| --- | --- |
| `not approved` | See the `Approval` line. |
| `the check of cases without the code failed` | See [Why the check of cases fails](#why-the-check-of-cases-fails) |
| `only one translation` | A guard passes only with two translations or more in agreement. Check in Step 3 whether you can redraft |
| `the translations differ`, `the translations were not compared` | See [A distinguishing sequence](#a-distinguishing-sequence) and [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `the result is <result>` | See [The results](#the-results); for `Inconclusive` with `the proofs were not accepted`, see [Why the proofs are not accepted](#why-the-proofs-are-not-accepted) |
| `no kept fault` | Step 5: a guard needs a kept fault for every forbidden case |
| `kept fault <name> not caught`, `kept fault <name> not tried` | See [Kept faults and forbidden cases](#kept-faults-and-forbidden-cases) |
| `forbidden case "<label>" reproduced by no kept fault` | The same |
| `the agent changed what a person approves: <path>` | See [A guard brought in step](#a-guard-brought-in-step) |
| `brought in step: run again on the committed revision`, `brought in step, not committed: <path>` | The same |

A guard passes only where all of these hold:

- the approval is current;
- every translation allows each permitted case and forbids each forbidden case;
- it has two translations or more, and they agree;
- the result is `Rule proved, code validated`, which needs the proofs accepted;
- it has at least one kept fault, and every one is caught;
- the kept faults reproduce every forbidden case the project's own code did not carry out;
- no agent revised a file in this run.

Where the kept faults were taken from the check record, the record supplies that each was caught and that they reproduce every forbidden case; the number of kept faults is counted on the guard as it stands.

## The check record

After it checks a guard, `spex verify` writes the guard's **check record**, `guards/<guard>/checked.json`: what the tools established of the guard, by the content they read ([formats.md](formats.md#the-check-record)).
If the record line asks for a recheck, do that before committing the record with the change.
It has three parts, each present only where it was established:

- `model`, the digest of the guard's **model**: the text of its guard item, its rule and each item either cites, its guard file, its binding's `binding.yaml`, and its translations and proofs, with the versions of Spex, TLC and the proof system. Written where the cases hold under every translation, the translations agree, TLC checked the model and found the rule kept and applying at some step, and the proofs were accepted.
- `code`, the digest of the guard's **code**: the files the declaration's `code` names, or else every file of `files` that is no probe. Written where the guard passes.
- `faults`, the digest of the kept faults' **inputs**: the `model` and `code` digests, each file of the binding's folder, each probe and each kept fault. Written where every kept fault was tried in this run and caught, every forbidden case reproduced, and the `code` part written anew; kept where the kept faults were taken from the record; otherwise dropped.

The next run compares the record with the guard as it stands.
The model matches when a readable record's `model` part holds its digest. The recorded versions of Spex, TLC and the proof system do not affect reuse.
The kept faults match when its `faults` part holds the digest of their inputs, which it cannot where the model or the code differ.

| The check record | What runs |
| --- | --- |
| holds the model, the code or no `code` part, and the kept faults | the code is validated; the form, the cases, the translations against each other, the model, the proofs and the kept faults are taken from the record |
| holds the model, and the code or no `code` part, and not the kept faults | every check but those of the form, the cases, the translations against each other, the model and the proofs, which are taken from the record |
| holds the model and not the code | with `--revise`, the guard brought in step ([A guard brought in step](#a-guard-brought-in-step)), then every check; without it, as the row above, and the block says `Not brought in step: --revise is not given.` |
| does not hold the model, and holds a `code` part that differs | every check, no agent being called; the block says `Not brought in step again: the change already revises the guard.` |
| does not hold the model; is missing; cannot be read | every check |

Where nothing changed since the record was committed, from the guard's `Approval:` line:

```text
  Approval: approved
  Not run again: the model check and the proofs, as the check record holds them.
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
```

Its `assumes:` lines then end with `the check record is true of this model: not checked` and `the check record is true of these kept faults: not checked`, and after the versions the block says `Not run again: the kept faults, as the check record holds them.`: the result rests on the commit that holds the record.
If you need a fresh check that the record would skip, for example after a change of proof system or after changing a test or helper outside the recorded digests, run `spex verify --full <guard>`. It calls no agent and updates only this guard's record.

A record that is not in the form `spex verify` writes counts as none.
After two branches that each changed the guard's model are merged, the record holds a conflict; the run says so, checks everything, and writes it anew:

```text
  Approval: approved
  Check record: cannot be read — guards/lock-9/checked.json: not readable as JSON
  Check record: written, commit guards/lock-9/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
```

Commit the record it writes.

A guard's item, case steps and approval record show in the diff of a change: `approval.json` changes where someone ran `spex approve`, and `guard.yaml` where a case's steps changed.
No tool checks that steps say what the case's plain words say, so show the person those steps beside the words.

## A guard brought in step

Where a guard's check record holds its model and not its code, and `spex verify` is given `--revise`, it runs the command the variable `SPEX_AGENT` holds in the project root before it checks the guard.
`--revise` is refused with `--full`, as `spex verify: --revise cannot be given with --full`, and where `SPEX_AGENT` holds no word, as `spex verify: --revise needs an agent — name its command in SPEX_AGENT`; either refusal checks no guard.
It gives the command, on standard input, this text, for the guard and its rule:

```text
Bring the guard lock-9 in step with the code its rule lock-3 depends on.
That code has changed since the guard last passed.
Follow the guard skill's step for bringing a guard in step.
Commit what you revise, with the check record `spex verify` leaves.
```

The command runs with the environment `spex verify` was given, less `SPEX_AGENT`, so a `spex verify` it runs can call no agent, whatever options it is given.
It shows nothing of the command's output.
Without `--revise`, whatever `SPEX_AGENT` holds, it calls no agent, checks the guard as it stands, and says so under the rule's statement:

```text
  Not brought in step: --revise is not given.
  Approval: approved
```

When the command ends, `spex verify` compares the project's files and the commit `HEAD` names with what they were before it, lists under `Revised by the agent:` every path the command changed, added or removed, or says `Brought in step: nothing revised.`, then checks the guard as revised.
A guard whose model, code or check record the command changed takes nothing from its record: every check runs on it.
A guard an agent revised does not pass in that run: a revision and its check are separate runs.
A run in which an agent revised every path it touched, committed each, left no other change uncommitted, changed nothing it may not and whose command did not fail is **fit to publish**: it ends with `Guards were brought in step: run again on the committed revision.` and exits `3`.
The check record Spex writes after the command counts among the changes: where it differs from the one the agent committed, it is not committed, and the run is not fit to publish.
So the agent runs `spex verify <guard>` only for its assigned guard and commits what it revises with the record that run leaves.
Here the agent planted the kept fault again where the code moved, and committed it with the record:

```text
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Revised by the agent:
    guards/lock-9/checked.json
    guards/lock-9/faults/grants-twice.patch
  Approval: approved
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
```

and, after its assumptions and versions, the block's and the run's end:

```text
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Does not pass — brought in step: run again on the committed revision

0 of 1 guards pass.
Guards were brought in step: run again on the committed revision.
```

A job may publish the agent's commits only on exit `3`; the next run, on that commit and without `--revise`, checks them.

Where the run is not fit to publish, it exits `1`, a `Not fit to publish:` line names each cause, and the last line says not to publish.
Here the agent planted the kept fault again and committed it without the check record:

```text
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Revised by the agent:
    guards/lock-9/faults/grants-twice.patch
  Approval: approved
  Check record: written, commit guards/lock-9/checked.json
  …
  Does not pass — brought in step: run again on the committed revision

0 of 1 guards pass.
Not fit to publish: changed outside the agent's revision, not committed: guards/lock-9/checked.json
Guards were brought in step, not fit to publish: do not publish the agent's commits.
```

Here the agent changed the code the rule depends on, which it may never do, and left another file uncommitted:

```text
lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Revised by the agent:
    lib/lock.mjs
    src/lock.mjs
  Result: Inconclusive
    the agent changed code the rule depends on: src/lock.mjs
  Does not pass — the result is Inconclusive

0 of 1 guards pass.
Not fit to publish: an agent changed what it may not: src/lock.mjs
Not fit to publish: not committed: lib/lock.mjs
Guards were brought in step, not fit to publish: do not publish the agent's commits.
```

| Printed | Means | Do next |
| --- | --- | --- |
| `the agent changed code the rule depends on: <path>` | The agent changed a file of the code any guard's rule depends on. The guard is not checked further | The agent brings the guard in step with the code; it never changes the code. Discard the agent's change to that file |
| `the agent changed a kept fault that still applied: <path>`, `the agent changed another guard's kept fault: <path>` | The agent changed a kept fault of this guard whose patch still applied, or any kept fault of another guard | Discard that change. Only a fault whose patch no longer applies may be replaced, and only this guard's |
| `the agent's command could not start: <cause>`, `… was stopped after <n> seconds`, `… ended with status <n>`, `… was ended before it finished` | The command failed | Show the person; correct `SPEX_AGENT` or the agent's setup |
| `Approval: not approved — the agent wrote the approval record`, `the agent changed what a person approves: <path>` | The agent changed an item a guard approves, or an approval record | Only a person's word approves. Discard that change, or have the person review it and approve |
| `brought in step, not committed: <path>` | The agent revised a path and did not commit it | The agent commits what it revises |
| `Not fit to publish: changed outside the agent's revision, not committed: <path>` | Something else in the working folder is not committed. Where the path is the guard's own `checked.json`, the agent committed no check record, or another than the one `spex verify` then wrote | The agent runs `spex verify <guard>` and commits the record it leaves with its revision. Otherwise commit or discard the change before the run |
| `the agent changed another guard's check record: <path>` | The agent changed, added or removed the check record of a guard it was not called for | Discard that change: only `spex verify` writes a guard's record, on a run that checks that guard |
| `Not fit to publish: guard <guard> could not be read` | A guard's declaration, guard file or items could not be read before or after a command | Correct what the guard's own block names |

## Keeping what the tools ran

`spex verify --output <folder> [<guard>…]` leaves `<folder>/<guard>/` for each guard it checks, made anew before the first one is checked.
The file `spex-verify.txt` marks the folder as kept by `spex verify`, and `report.json` holds the guard's report for a program to read: read the printed report yourself.
A guard that reaches TLC has these beside them:

| Folder | Contents |
| --- | --- |
| `form-<translation>` | one translation read alone |
| `cases` | the cases under every translation |
| `compare` | the translations side by side |
| `model` | the model of the first translation, with TLC's table of its steps in `SpexModel.dump` |
| `steps` | where the rule is broken on the model and the code is to be validated: a second run on that model that checks nothing of the rule, with the whole table of its steps in `SpexModel.dump`, which `model` then holds only up to the breach |
| `records`, `records~<k>`, `records-<fault>`, `records-<fault>~<k>` | the records of the project's code and of each kept fault's copy, judged by TLC from `SpexRecords.tla`, in a run for each 100,000 records or 20,000 different ones |
| `lines`, `lines-<fault>` | each `<name>.jsonl` file the tests wrote, byte for byte |
| `statements/` | once the proof check starts, `Declaration.tla`, every translation and each translation's `SpexStatements_<n>.tla`, even without proof files or TLAPM |
| `proofs-<n>/parse` | TLC's parser on translation `<n>`'s proof file, with `SpexStatements_<n>.tla`, `Declaration.tla` and every translation |
| `proofs-<n>/prove` | the proof system on that proof file, with `SpexProved_<n>.tla` and its output in `<n>_proofs.tlapm` |

Where another translation judged the records, its runs are kept in folders named with `@<translation>` after the run's name, as `records@b` and `records-<fault>@b`.
Only proof files on which a tool ran have a `proofs-<n>` folder.
Beside the folders, `sequences.txt` and `sequences-<fault>.txt` list each sequence with its run, its number there, its name, whether it is whole, its records and those handed to TLC, then each refused line and the test command with its status and seconds.
Of a binding with a module and probes, the module's sequences come first, then the tests':

```text
records 1: the module, the permitted case "a second taker waits": whole; 2 records, 2 handed to TLC
records 2: the module, the forbidden case "a second taker gets the lock": whole; 2 records, 2 handed to TLC
records 3: the module, the permitted case "the first waiting user is next": whole; 4 records, 4 handed to TLC
records 4: the module, step 1 of the model: whole; 1 record, 1 handed to TLC
```

```text
records 56: "a second taker waits" (12112.jsonl, seq "1"): whole; 2 records, 2 handed to TLC
records 57: "the first waiting user is next" (12112.jsonl, seq "2"): whole; 4 records, 4 handed to TLC
records 58: "a lock left free" (12112.jsonl, seq "3"): whole; 3 records, 3 handed to TLC
test command: node --test 'test/*.test.mjs': status 0, 0.1 seconds
```

So a line in `lines/` is found in `sequences.txt`, in the comment above its sequence in `SpexRecords.tla`, and its record in that file's `SpexRecord`.
Each tool run's folder holds the files its tools read, their output and `command.txt`, the exact command lines.
That of the model's run:

```text
# Run in this folder, with java-tmp empty and no states folder,
# and without JAVA_TOOL_OPTIONS, _JAVA_OPTIONS and JDK_JAVA_OPTIONS.
<java> -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -cp <jar> tlc2.TLC -tool -workers 1 -fp 0 -metadir states -userFile SpexModel.user -dump SpexModel.dump -config SpexModel.cfg SpexModel
```

That of the run on the records:

```text
# Run in this folder, with java-tmp empty and no states folder,
# and without JAVA_TOOL_OPTIONS, _JAVA_OPTIONS and JDK_JAVA_OPTIONS.
<java> -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -cp <jar> tlc2.TLC -tool -workers 1 -fp 0 -metadir states -userFile SpexRecords.user -config SpexRecords.cfg SpexRecords
```

That of the proof system's run on `a_proofs.tla`:

```text
# Run in this folder, with cache and tmp empty, TMPDIR set to tmp,
# and no variable whose name starts with TLAPM.
<tlapm> --strict --cache-dir cache a_proofs.tla SpexProved_a.tla
```

`<java>`, `<jar>` and `<tlapm>` stand for the absolute paths of this machine.
So anyone can run each step again without Spex, and read the files the tools judged.
The folder must lie outside the project, whether or not Git ignores a folder inside it: `spex verify` writes nothing in the project but the check records, and a guard copies the folders its binding names as they stand.
If an earlier version left kept output in an ignored folder of the project, move or remove it once.
A second run replaces `<folder>/<guard>`; a folder of that name that `spex verify` did not make is refused.
Offer it to the person where they want to see what was checked.

For a guard that has no translation yet, the run reaches no TLC and needs no Java.
It ends `Cannot be checked — guards/<guard>/translations: no translation; a guard needs two or more`, and leaves `<folder>/<guard>/` with `spex-verify.txt`, `report.json` and `Declaration.tla`, the declaration in TLA+.
Steps 3 and 6 take the declaration in TLA+ and the statements from `spex guard bundle` instead, which runs nothing ([What spex guard bundle writes](#what-spex-guard-bundle-writes)).
Where the kept faults were taken from the record, no `records-<fault>`, `lines-<fault>` or `sequences-<fault>.txt` is left: add `--full` to keep them.

## How the command ends

The usage line is `Usage: spex verify [--full | --revise] [--output <folder>] [<guard>…]`.

| Case | Exit status |
| --- | --- |
| Every guard it checked passes, or `No guards under guards/.` | `0` |
| An agent's command revised a file, and the run is fit to publish | `3` |
| A guard does not pass or cannot be checked; an agent's command revised a file and the run is not fit to publish; a name that is no guard; an unknown option; a `--output` it refuses; a `report.json` it could not write, which it names after the report; `--revise` with `--full` or with no agent named in `SPEX_AGENT`; the OS temp folder in the project, `spex verify: the OS temp folder <path> lies in the project — point TMPDIR, or TEMP and TMP on Windows, at a folder outside it`; a Node older than 22.15 | `1` |
| An interrupt (SIGINT) | `130` |
| A quit (SIGQUIT) | `131` |
| A request to end (SIGTERM); a hangup (SIGHUP) | `143`; `129` |

On any of the four signals `spex verify` first stops every process it started and removes every temp folder.
The first line of a report is the heading `Protect critical behavior on every change`, and the last is `<p> of <n> guards pass.`, or, where an agent revised a file, the line after it that says whether to publish.

## What spex approve prints

`spex approve <guard>` asks no question and runs neither TLC, nor the proof system, nor the code.
Follow Step 6. Show the complete inputs and cases with their steps. Stop at `awaiting approval` unless expressly authorized for these inputs in this conversation.
Run `spex verify <guard>` before and after approval.
It records what a person approves: the guard item, the rule and each item either cites, and nothing else.
The translations, the proofs, the kept faults, the binding and the cases' steps in the guard file are outside the approval.
At a first approval, where the last record cannot be read, and with `--full`, given before or after the guard, it prints the whole review, in order:

1. `<guard> — the guard item:`, and under it the guard item's statement;
2. `<behavior item> — the rule:`, and under it the rule's statement;
3. each case, in the item's order, as `<kind> — <label>`, under it its plain words, and under them its steps from the guard file, each with the effect it states;
4. `Also recorded, not printed here:`, and under it one line for each other item the record holds, each item the guard item or the rule cites;
5. how the guard stands against the last record: `First approval.`, `Since the last approval:` with the `changed: …`, `added: …` and `gone: …` lines under it, or `The last record cannot be read — <path>: <cause>.`;
6. `Approved <guard> — commit guards/<guard>/approval.json.`, once the record is written.

With `--full` and nothing changed since the last approval, it writes nothing and ends, in place of 5 and 6, with the one line `Nothing changed since the last approval: guards/<guard>/approval.json stands as it was.`
Where the record held the same digests in a file laid out otherwise, as one an earlier version wrote with digests of files beside those of the items, it prints `Nothing changed since the last approval.` at 5 and writes the record again.

Otherwise it prints what changed since the last approval in place of steps 1 to 5:

1. where nothing changed, only the same one line as with `--full`, writing nothing, or, for a record laid out otherwise, only `Nothing changed since the last approval.`, writing the record again;
2. `<guard> — checks the rule <rule id>. Since the last approval:`;
3. an entry for each item changed, added or gone, in the sorted order of their labels: `changed: <label> — <path>` with the earlier and current text as one marked text, `added: <label> — <path>` with the current text, or `gone: <label>` with the earlier text;
4. where the guard item changed or was added, each case as in step 3 above, with its steps;
5. `Unchanged, not printed here:` with `<label> — <path>` for each unchanged item, where there is one;
6. where the cases are not printed, `Not an approved input, not compared: the steps of its cases — <path of the guard file>`;
7. `To see the rule and every case with its steps: spex approve --full <guard>`.

In a marked text, words only the earlier text holds stand between `[-` and `-]` and those only the current text holds between `{+` and `+}`, words gone before words added within one printed line.
Across lines, words gone stand on the line of the next word of their own line that stays, or after the last where none follows, so `a X b` changed to `a Y` and `b` on two lines prints `a {+Y+}` over `[-X-] b`.
Each line holding a mark, and each line where the white space or line break between two words matched next to each other differs, is kept with the lines next to it, each run of other lines stands as one `…`, and a mark spanning lines is closed at each line's end and opened again at the next.
Where such white space or a line break differs, the entry ends with `white space or line breaks also differ`.
Wrapping breaks a line only at white space and keeps the item's own line breaks and spacing.
A `[-`, `-]`, `{+`, `+}`, backslash or line of `…` alone that the item itself holds is printed with a backslash before it.
Where only white space or line breaks differ, the entry says `only white space or line breaks differ; as it stands:` over the current text.
The earlier text is the item whose digest the last record holds, found in a commit reachable from `HEAD` in the history the repository already holds, wherever its file then stood; nothing is fetched.
Where no commit holds it, the project is no Git repository, Git cannot run, or the repository is a partial clone and Git is older than 2.45, a changed entry says `earlier wording unavailable; as it stands:` over the current text and a gone entry `earlier wording unavailable`; the approval is recorded all the same.

On success it exits `0`.
A failed write leaves the review on standard output, reports the cause on standard error and exits `1` without an `Approved` line.
On a guard that cannot be checked it exits `1` with the cause and writes nothing.
The steps are printed under each case so that the person can see they say what the words say: no tool checks that.

What it printed for the made-up guard:

```text
lock-9 — the guard item:
  When `spex verify` checks the lock, it shall find that a held lock stays with its holder [lock-3],
  reading the rule by these cases:

lock-3 — the rule:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.

permitted — a second taker waits
  ann takes the free lock and gets it, and bob takes it; the lock is refused, stays with ann, and
  bob waits
    1. take who=ann -> granted=true
    2. take who=bob -> granted=false holder=ann waiting={bob}

forbidden — a second taker gets the lock
  the same two takes, ending with the lock granted
    1. take who=ann
    2. take who=bob -> granted=true

permitted — the first waiting user is next
  ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits
    1. take who=ann
    2. take who=cy
    3. take who=bob
    4. leave who=ann -> holder=bob queue=1

Also recorded, not printed here:
  item lock-4

First approval.
Approved lock-9 — commit guards/lock-9/approval.json.
```

What it prints once that record is committed and one word of `lock-4`, kept in `specs/packages/lock.md`, is changed:

```text
lock-9 — checks the rule lock-3. Since the last approval:

changed: item lock-4 — specs/packages/lock.md
  …

  When the holder leaves, the lock shall pass to the waiting user who [-comes-] {+ranks+} first
  among ann, bob and cy.

Unchanged, not printed here:
  item lock-3 — specs/packages/lock.md
  item lock-9 — specs/packages/lock.md

Not an approved input, not compared: the steps of its cases — guards/lock-9/guard.yaml

To see the rule and every case with its steps: spex approve --full lock-9
Approved lock-9 — commit guards/lock-9/approval.json.
```

This review is for the person who approved the guard before; it never replaces showing the person every input in full before a delegated approval.

## What spex guard bundle writes

`spex guard bundle [--provers] <guard> <folder>` writes what the Drafters or the Provers read, into a new or empty folder outside the project.
It checks no guard, runs neither TLC, nor the proof system, nor the code, and writes nothing in the project.
Every file is read-only, and a folder that holds anything is refused: nothing is replaced.

| Run | Writes in `<folder>` | Prints |
| --- | --- | --- |
| `spex guard bundle <guard> <folder>`, with or without a translation | `rule.md`, `guard-item.md`, `cited/<id>.md` for each other item those two cite, `declaration.yaml` with the `values` and `events` of `binding.yaml` and their comments, `Declaration.tla`, and `code/<path>` for each file of the code the rule depends on | `Drafters' bundle of <guard>: <folder>`, `Rule: <id>`, `Guard item: <id>`, `Cited items: <ids>` or `none`, `Code: <n> files`, `Facts: <digest>` |
| `spex guard bundle --provers <guard> <folder>`, with a translation or more | the same three kinds of item files, and `statements/` with `Declaration.tla`, every translation and each translation's `SpexStatements_<n>.tla` | `Provers' bundle of <guard>: <folder>`, `Translations: <names>`, `First in name order: <name>` |

The `Facts:` digest changes with the rule, the guard item with its cases, an item either cites, a set, an event, a param or an effect field of the declaration, a comment of its `values` or `events`, and the code the rule depends on.
It stays the same with the steps in `guard.yaml`, a declared value, a translation, a proof file, a kept fault and a file that is no code the rule depends on.

| Line on standard error, exit `1` | Next |
| --- | --- |
| `spex guard bundle: <guard> cannot be read — <cause>` | Correct what the cause names in the items, the declaration or the guard file. With `--provers`, a guard with no translation has nothing to prove yet |
| `spex guard bundle: <name> is no guard under guards/` | Give the guard item's ID |
| `spex guard bundle: <folder>: the folder lies in the project — name a folder outside it` | Name a folder outside the project |
| `spex guard bundle: <folder>: the folder is not empty — name a new or empty folder` | Name a new folder: an earlier bundle is kept as it was |
| `spex: unknown command guard — …` | The CLI has no `spex guard bundle`: report its version and stop, as in the prerequisites |
