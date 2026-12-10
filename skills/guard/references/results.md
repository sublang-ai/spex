<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Reading the report

What each line of `spex verify`'s report means, and what to do next.
The rule under all of it: never weaken a case, a translation, a proof's statement or the declared values to get a pass, and never change a translation to fit the code.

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
- [Conflict in the items](#conflict-in-the-items)
- [Violated on the code](#violated-on-the-code)
- [Code differs from the model](#code-differs-from-the-model)
- [Case failed](#case-failed)
- [Why a result is Inconclusive](#why-a-result-is-inconclusive)
- [What a passing result rests on](#what-a-passing-result-rests-on)
- [Why a kept fault is not tried or not caught](#why-a-kept-fault-is-not-tried-or-not-caught)
- [Why a guard does not pass](#why-a-guard-does-not-pass)
- [Keeping what the tools ran](#keeping-what-the-tools-ran)
- [How the command ends](#how-the-command-ends)

## What a run does

`spex verify` checks every guard, in name order; `spex verify <guard>…` checks the ones named.
Name order is by code unit, so `environments-100` comes before `environments-56`.
It calls no agent and no language model, draws nothing at random and writes nothing in the project: the same files, proof files, code and versions give the same run where the code gives the same records, through the module and in the project's tests, and those tests end the same way, unless a tool reaches the time limit.
It needs Java 11 or later, from `JAVA_HOME` or else the `java` on the path, and one pinned TLC, TLC 2.19, which the first run downloads to the Spex home, checking its digest.
Where `SPEX_TLC_JAR` names a `tla2tools.jar`, that one is used.
For the proofs it needs the TLA+ proof system, the `tlapm` executable that `SPEX_TLAPM` names; Spex finds it in no other way.

Without the code, for each guard:

1. **Form.** Each translation is read alone, by its text and by TLC's parser. Every error of every translation is printed, and nothing else is checked until there is none.
2. **Cases.** TLC checks that every translation allows each permitted case and forbids each forbidden case, and that under every translation the rule applies at some step of a permitted case.
3. **Translations against each other.** TLC checks all translations side by side at the declared values: at every step any of them reaches they must give the same four answers, compared in this order: whether the event is legal, what the model's effect is, whether the rule applies, and whether an effect is forbidden, the last for every declared effect. A guard needs two translations or more: one has nothing to be compared with, and the guard then does not pass.
4. **On the model.** TLC checks the model of the first translation in name order at the declared values: in every state the model reaches, for every legal event, the model's effect is a declared effect and the rule does not forbid it. TLC ends only when no state is left, so the check is complete for this model and the declared values.
5. **Proofs.** Where the first four hold, the proof system checks each translation's proof file, in name order: that each model keeps the rule and that every other translation agrees with the first, for any values. The first proof file not accepted ends this check, with its reason.

On a copy of the code, which is testing, and only where the first four hold:

6. **Through the module**, where the binding has one: each permitted case's steps are caused, and each stated effect field compared; then every step of the model is caused once: a fresh start, a shortest sequence to its state, then its event.
7. **Through the probes**, where it has them: the project's tests run in the copy, with `SPEX_RECORDS` naming an empty folder, and the lines they write are read into sequences, each found whole or not. Each permitted case is looked for at the opening of a sequence, and its stated effect fields compared.
8. **The records.** TLC walks every sequence, the module's and the tests', from the model's start through the model of the first translation, each no further than its first record that is not matched: an effect the rule forbids, an effect that is not the model's, or an event the model does not find legal. The records after it are counted as `not judged`.
9. Steps 6 to 8 run again on a copy with each kept fault. A fault is caught only where TLC finds a judged record's effect forbidden by the rule.

Proofs that are not accepted do not keep the code from being tested.
A **step** is one event with its params and an effect: stated in a case, given by the model, judged by the rule, observed on the code.
A **step of the model** is one legal event in one state of the model.
A **record** is one event the code completed, with its params and the effect the code gave, as the module returned it or a probe wrote it; a **sequence** of records starts from a fresh start.
A translation **allows** a permitted case where every step is legal, its model gives each effect field the step states, and no step is forbidden.
It **forbids** a forbidden case where the steps before the last go so, and at the last step the rule applies, some declared effect agrees with the stated fields, and every such effect is forbidden.
An event is **legal** where the event can happen in this state at all, as a refund cannot before a charge.
An event that is not legal is not tried on the code; it is never a violation.

This is the report of a passing run of the made-up guard:

```text
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 40 steps; the rule applied at 12 steps
    TLC's own estimate of the chance it missed a state: 8.0E-17
  Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: 40 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    112 records in 42 sequences: 112 matched, 0 not judged; the rule applied at 45; they reached 40 of the model's 40 steps
  Result: Model proved, code tested
    assumes: the translations say what the items say: checked by the cases, by their agreement and by a person's approval
             the declaration says what the rule is about, its sets as it states them: checked only by a person's approval
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system e4d66f4 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system e4d66f4 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 4.8.9 - 64 bit), LS4 (unknown)
    no Git revision, copied files sha256 9afd58e70ffc
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Passes

1 of 1 guards pass.
```

Its revision line reads `no Git revision` because the made-up project is no Git repository.
`e4d66f4` is the version this machine's `tlapm` prints; another build prints its own.
The line of counts under the cases says what TLC found of every record: the module's 42 sequences, one for each step of the model and each permitted case, hold 112 records.

The passing run of `lock-10`, whose binding has probes alone:

```text
Protect critical behavior on every change

lock-10 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 40 steps; the rule applied at 12 steps
    TLC's own estimate of the chance it missed a state: 8.0E-17
  Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 40 steps
  Result: Model proved, code tested
    assumes: the translations say what the items say: checked by the cases, by their agreement and by a person's approval
             the declaration says what the rule is about, its sets as it states them: checked only by a person's approval
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system e4d66f4 and its solvers are sound: not checked
             values outside the declared ones are given to TLC in the declared order: by Spex's own sort, of which TLC checks only that no value stands twice
             the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole
             the tests reach the behavior that matters: not checked; the result says how much of the model the records reached
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system e4d66f4 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 4.8.9 - 64 bit), LS4 (unknown)
    no Git revision, copied files sha256 17f56e2cdc05
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at record 2 of the sequence "a second taker waits" (22647.jsonl, seq "1")
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Passes

1 of 1 guards pass.
```

The tests wrote 3 sequences, one for each test, and reached 8 of the model's 40 steps: the line says how much of the model the tests reach, and nothing of a run no test made.
`22647.jsonl` is the file of the test process, named by its process number, which differs from run to run.
Where the binding has a module and probes both, the first line is the module's, and the tests' line stands under the cases' line, one count over all records:

```text
  On the code: 40 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    the project's tests ran with the probes on: 3 sequences of records, each whole
    121 records in 45 sequences: 121 matched, 0 not judged; the rule applied at 48; they reached 40 of the model's 40 steps
  Result: Model proved, code tested
```

`lock-9` run without `SPEX_TLAPM`, from its `Proofs:` line to its end:

```text
  Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable
  On the code: 40 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    112 records in 42 sequences: 112 matched, 0 not judged; the rule applied at 45; they reached 40 of the model's 40 steps
  Result: Inconclusive
    the proofs were not accepted: no proof system: set SPEX_TLAPM to a tlapm executable
    assumes: the translations say what the items say: checked by the cases, by their agreement and by a person's approval
             the declaration says what the rule is about, its sets as it states them: checked only by a person's approval
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), no proof system, Java 21.0.13.1
    no Git revision, copied files sha256 9afd58e70ffc
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Does not pass — the result is Inconclusive

0 of 1 guards pass.
```

## The lines of a guard's block

| Line | Means | Do next |
| --- | --- | --- |
| `<guard> — checks the rule <item>:` | The guard and the rule, the behavior item its guard item cites | Nothing |
| the lines under it | The rule's statement, each link printed as its text, so a citation reads `[lock-4]` | Nothing |
| `Cannot be checked — <cause>` | Something does not load or cannot be read, and nothing else ran for this guard. The block is the guard's name and these lines alone | See [A guard that cannot be checked](#a-guard-that-cannot-be-checked) |
| `Approval: approved` | Every item and file is as the approval record holds it | Nothing |
| `Approval: not approved — changed: …; added: …; gone: …` | The named items or files differ from the record | Before the first approval, nothing. Later, review each named change. Where an item changed, draft the translations and their proofs again. Then ask the person; run `spex approve <guard>` only on their word |
| `Approval: not approved — no approval record` | The guard was never approved | Finish the draft, then ask the person |
| `Approval: not approved — <path>: <cause>` | The approval record cannot be read as `spex approve` writes it, as after a merge conflict | Review the guard as for a first approval, then ask the person; `spex approve <guard>` replaces the record |
| `review the guard's items and files, then run spex approve <guard>` | Printed under every `not approved`, for the person | It is not the person's word; never run `spex approve` on this line |
| `Cases, without the code: each of <m> translations allows the <p> permitted cases and forbids the <f> forbidden cases` | Every translation allows each permitted case and forbids each forbidden case. With one translation the line starts `the translation allows` | Nothing |
| `Cases, without the code: <n> cases, <m> translations, <k> failures` | One line follows for each failure | See [Why the check of cases fails](#why-the-check-of-cases-fails) |
| `Cases, without the code: not checked — TLC was stopped after <n> seconds while it evaluated the cases` | A timeout | See [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `Translations against each other: <m> translations, in agreement at every step TLC reached` | Printed for two translations or more: TLC found no step, in any state any of them reaches at the declared values, at which their answers differ | Nothing. Agreement shows the Drafters read the items alike, not that the reading is right: the cases and the person's approval carry that |
| `Translations against each other: 1 translation, nothing to compare it with` | The guard has one translation. It is still checked and tested in full, and it does not pass | Step 2: have fresh Drafters draft the translations again, so that two or more are compared |
| `Translations against each other: <m> translations, they differ at step <k> of this sequence` | TLC's shortest sequence to a difference follows, with the question its last step puts and each translation's answer | See [A distinguishing sequence](#a-distinguishing-sequence) |
| `Translations against each other: <m> translations, not compared — TLC was stopped after <n> seconds` | A timeout | See [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `On the model: TLC <v> checked every state the model of translation <name> reaches: <n> states, <n> steps; the rule applied at <n> steps` | TLC ended with no state left: in every state, for every legal event, the model's effect is a declared one and the rule does not forbid it | A rule that applied at few steps is thinly checked: look at the declared values with the person |
| `TLC's own estimate of the chance it missed a state: <x>` | TLC's own figure, printed with every complete check: the chance that it took two different states for one | Nothing |
| `On the model: Conflict in the items — …` | The items, as translated, require an effect the rule forbids | See [Conflict in the items](#conflict-in-the-items) |
| `On the model: not checked — TLC was stopped after <n> seconds` | A timeout | See [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `Proofs: accepted — the proof system <v> proved, for any values, that each model keeps the rule and <b> agrees with <a>` | Every proof file was accepted: each model keeps the rule, and every translation after the first agrees with the first, for any values. With one translation the line ends `that the model keeps the rule`; with more, `and <b>, <c> and <d> agree with <a>` | Nothing |
| `Proofs: not accepted — <reason>` | The first proof file not accepted, and why | See [Why the proofs are not accepted](#why-the-proofs-are-not-accepted) |
| `Proofs: not checked — <why>` | The checks without the code did not all hold, so no proof was checked. `<why>` is as on the `On the code` line | See the line the reason names |
| `On the code: <n> steps tested, each after a shortest sequence from a fresh start: each gave the model's effect` | Every step of the model was caused on the copy once, and the observed effect equalled the model's each time. For a model of one step the line reads `1 step tested, after a shortest sequence from a fresh start: it gave the model's effect` | Nothing |
| `On the code: <n> steps tested, …: <a> gave the model's effect, <b> an effect the rule forbids, <c> another effect, <d> not reached` | Some did not. A step is not reached where an earlier record of its sequence was already not matched. The line ends `, <e> not judged` where TLC was stopped, or ran out of memory, while it judged the records, before it reached those steps. The counts add up to the steps tested | See the result |
| `On the code: the project's tests ran with the probes on: <s> sequences of records, each whole` | The binding has probes alone: the tests ran in the copy and wrote `<s>` sequences, each whole. `1 sequence of records, whole` for one, `<s> sequences of records, <w> whole` where some are not, and `no sequence of records` where they wrote none | Where not every one is whole, see [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `the project's tests ran with the probes on: …`, under the cases' line | The binding has a module and probes both: the same words as the line above | As above |
| `On the code: <m> of <n> steps tested` | The copy's process did not get through every step | See the cause under `Result:` |
| `the <p> permitted cases went as their steps state`, `<m> of <p> permitted cases went as their steps state` | How many permitted cases the code acted out through the module. The line is printed only where a case was caused, so not after a binding that failed before any event | For fewer than all, see [Case failed](#case-failed) |
| `the <p> permitted cases each opened a sequence and went as their steps state`, `<m> of <p> permitted cases opened a sequence and went as their steps state` | With probes alone: how many permitted cases a sequence of the tests opens with, and went as their steps state there | For fewer than all, see [Case failed](#case-failed) and [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `<r> records in <q> sequences: <a> matched, <b> not judged; the rule applied at <c>; they reached <d> of the model's <e> steps` | What TLC found of every record, the module's and the tests': each was matched, the model's effect at a legal event. `<b>` counts the records after a sequence was cut short. The rule applied at `<c>` records. The matched records reached `<d>` of the model's steps at the declared values | Where the tests reach few steps, tell the person: the tests reach that much of the model, and the code is not tested beyond it |
| `<r> records in <q> sequences: <a> matched, <f> gave an effect the rule forbids, <g> not the model's, <b> not judged; …` | Printed where a record was not matched. `<f>` is the records whose effect the rule forbids, `<g>` those whose effect is not the model's or whose event the model does not find legal; the four counts add up to `<r>` | See the result |
| `…; <h> matched beyond the declared values` | At the end of either line: `<h>` matched records stood at values outside the declared ones, so no step of the model holds them | Nothing |
| `<r> records in <q> sequences, as translation <t> judges them: …` | Either line, where another translation judged a sequence otherwise, applied the rule at another number of its records or did not judge one, and the line `On the code: <n> steps tested, …` says the same before its colon: the counts are the first translation's alone, so `<f> gave an effect the rule forbids` there is not a finding of all translations | See the cause under `Result:` |
| `On the code: not tested — <why>` | The checks without the code did not all hold, so no copy was made | See the line the reason names |
| `On the code: not tested` | A failing binding or a timeout before the copy's process started: no module and no probes, no `files`, a copy that could not be made, or a command that failed or was stopped | See the cause under `Result:` |
| `Result: <result>` | The one result for the guard, the highest row found | See [The results](#the-results) |
| `assumes: …`, and the lines under it | The things every result rests on, one to a line: seven, and eight where the binding has probes and a `values` set with an order | Tell the person every one: [What a passing result rests on](#what-a-passing-result-rests-on) |
| `Spex …, Node …, TLC … (the pinned copy), the proof system … (SPEX_TLAPM), Java …` | The versions the run used. `not the pinned copy` where `SPEX_TLC_JAR` names a jar with another digest, and `no proof system` where the run had none | For another jar, tell the person: the result is by a TLC Spex does not pin |
| `its solvers: …` | The solvers the proof system names, each with its version, or `it names none`. Printed only where the run has a proof system | Nothing |
| `revision <commit> [with changes], copied files sha256 <digest>` | The code that was tested: the Git commit, `with changes` where a copied file, or what a link among them led to elsewhere in the project, differs from it, and the first 12 hex digits of the copied files' digest. Without Git the line starts `no Git revision`; where no copy was made it ends `no files copied` | Nothing |
| `limits: <n> seconds for each run of a tool and each command` | The time limit of the guard file | Nothing |
| `Kept fault <name>: caught at step <k> of …`, `caught at record <k> of the sequence <name>` | On the copy with the fault, the code gave an effect the rule forbids; the sequence follows, with the model's effect and the observed effect at its last step | Nothing |
| `Kept fault <name>: not tried — <reason>`, `not caught — <reason>` | The guard did not catch that fault | See [Why a kept fault is not tried or not caught](#why-a-kept-fault-is-not-tried-or-not-caught) |
| `Passes` | The guard passes | Nothing |
| `Does not pass — <reasons>` | Every reason that holds | See [Why a guard does not pass](#why-a-guard-does-not-pass) |

A step of a printed sequence reads `<n>. <event> <param>=<value> … -> <field>=<value> …`: the event, its params, then an effect.
A sequence the tests wrote is named `"<test>" (<file>, seq "<seq>")`, the test as its start names it, and `(<file>, seq "<seq>")` where it names none.
Which effect it is depends on the place: the model's in a distinguishing sequence and in a conflict, the observed one in a sequence on the code, the stated one in what `spex approve` prints.
A step with no effect to show has no `->`.
A set prints as `{a, b}` and the missing value as `none`.
A string prints as itself, and in quotes, as JSON writes it, where it could be read as something else: where it is empty, holds a space or one of `,{}<>=:"`, or reads as `true`, `false`, `none` or a number.
After a count of one the report writes `case`, `translation`, `failure`, `state`, `step`, `record`, `sequence` and `second`.

## A guard that cannot be checked

The block is the guard's name and one `Cannot be checked` line for each cause.
A note and steps stand under a cause where TLC met it at a place.
A guard that cannot be checked does not pass, and is not a result: nothing was found about the items or the code.

Two translations with errors of form, both printed in one run:

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:22:24: CHOOSE is not for a translation: choose among values with <Values>First, by the order the binding declares, so no answer rests on TLC's own order
  Cannot be checked — guards/lock-9/translations/b.tla:7:1: Encountered "Beginning of definition" at line 7, column 1 and token "}"
```

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:32:1: THEOREM is not for a translation: a translation states no theorem
  Cannot be checked — guards/lock-9/translations/b.tla:7:15: it holds the character U+2014: a translation holds only printable ASCII characters and line ends, which TLC and the proof system read alike
```

An expression TLC could not evaluate, with the sequence that reached it: here `UserFirst` of an empty set, whose definition in the declaration in TLA+ uses `CHOOSE`:

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:22:27: Attempted to compute the value of an expression of form CHOOSE x \in S: P, but no element of S satisfied P.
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
| `guards/<guard>/translations: no translation; a guard needs two or more` | No translation is saved yet, or every one was dropped | Step 2 |
| `guards/<guard>/translations/<name>.tla: TLC was stopped after <n> seconds while it read the file` | A timeout while the file was parsed | Run again; if it repeats, relay it to the Drafter |
| `guards/<guard>/proofs/<name>_proofs.tla: no translation <name>; …`, `<path>: only <name>_proofs.tla files are kept in this folder` | A file in `proofs/` that is no proof file of a translation | Remove or rename it; a proof file is named after the translation it proves |
| `guards/<guard>/guard.yaml: <cause>`, `guards/bindings/<binding>/binding.yaml: <cause>`, an item or a patch | A file or an item does not load | Correct what is named. For a case with no entry, an entry for no case or a case entered twice, make the labels in the guard file and in the item the same. A change to the declaration's sets or events, other than its declared values, means drafting the translations again |
| `<guard item>: the list entry '<line>' starts with <word> and is not written as a case: …` | A list entry of the guard item starts with `permitted` or `forbidden`, in any letter case, or with `允许` or `禁止` and no Chinese character next, and is not in a case's form, so a reader would take it for a case that `spex verify` does not check | Write it as a case, in the form the line gives, or reword it so that it starts otherwise |
| `guards/bindings/<binding>/binding.yaml: probes: …`, `tests: …`, `guards/<guard>/faults/<name>.patch: <path> is a probe of the binding; …` | A probe that is not copied or not a file, `probes` without `tests` or the other way, or a kept fault that changes a probe | Correct the declaration as the line says; a kept fault changes the code, never a probe |
| `guards/bindings/<binding>/binding.yaml: the declaration in TLA+ does not parse: <message>` | Spex's own generated file was refused | Report it to the person with the message: it is an error in Spex, not in the guard |
| `TLC finds record <k> of the sequence <name> outside the declaration in TLA+, which Spex read as inside it` | Spex handed TLC a record the declaration in TLA+ does not hold | Report it to the person: it is an error in Spex, not in the guard |
| `an error Spex did not expect: <message>` | An error in Spex's own check of this one guard. The other guards are checked all the same | Report it to the person with the message: it is an error in Spex, not in the guard |
| `Java was not found: …`, `Java <version> is too old: …` | `spex verify` runs TLC, which needs Java 11 or later | Have the person install one, or set `JAVA_HOME` to one |
| `SPEX_TLC_JAR names <value>, which is no file — …` | The variable names no file | Set it to a `tla2tools.jar`, or unset it |
| `TLC 2.19 could not be downloaded from <url>: <cause> — …`, `what <url> gave is not TLC 2.19: …`, `TLC 2.19 could not be kept at <path>: …` | The pinned TLC could not be had | Have the person download the file the line names, check its sha256 against the one the line gives, and set `SPEX_TLC_JAR` to it |
| `Java ended with status <n> before TLC started: <Java's words>`, `Java was ended before TLC started` | Java ran and TLC did not. Where the line goes on `— SPEX_TLC_JAR names <jar>, which is not the pinned tla2tools.jar`, that file is the likely cause | Set `SPEX_TLC_JAR` to a `tla2tools.jar`, or unset it for Spex to download TLC. Otherwise show the person Java's words |
| `TLC ended with status <n> <doing>`, `TLC was ended <doing>`, `TLC could not start: <cause>` | A run of TLC ended in a way Spex does not read. TLC's words, or else Java's, follow a colon where there are any | Run again with `--keep` ([Keeping what the tools ran](#keeping-what-the-tools-ran)) and show the person TLC's own output |
| `TLC's parser could not start: <cause>`, `Java ended before TLC's parser started` | TLC's parser could not be run on a proof file | Run again with `--keep` and show the person what Java printed |
| `TLC's table of the model's steps cannot be read: <cause>` | TLC checked the model, and Spex could not read the table of steps it wrote; for `it is too large, <n> bytes` the model has too many steps | For a table too large, declare fewer values with the person. Otherwise run again with `--keep` and show the person |

A proof system that cannot be had, and a proof file Spex, TLC's parser or the proof system refuses, leave the guard checkable: its proofs are not accepted ([Why the proofs are not accepted](#why-the-proofs-are-not-accepted)).
The note under a cause says where TLC met it: `on the model`, `comparing the translations`, in a named case, or `judging the records of this sequence`, with the sequence before it.
A note with no steps under it, as `TLC met it on the model`, means that TLC printed no sequence.
Give the Drafter the note and the sequence with the cause: they say which state reached the expression.

## Why the check of cases fails

Each failure names one case, by its kind and its label in quotes, and one translation:

```text
  Cases, without the code: 3 cases, 2 translations, 1 failure
    forbidden case "a second taker gets the lock", translation b: step 2 is not forbidden: the rule allows granted=true holder=none waiting={} and 31 more
```

| Failure | Means | Do next |
| --- | --- | --- |
| `step <n> is not legal` | The translation finds that event cannot happen there | The case is the person's word, so the translation is wrong: drop it, by deleting its file and its proof file. Where you doubt the case's steps say what its words say, check them first |
| `at step <n> the model gives <effect>` | The translation's model gives another effect than a step states | The same |
| `step <n> is forbidden: the model gives <effect>` | The translation's rule forbids its own model's effect at a step that must be allowed | The same |
| `the rule does not apply at step <n>` | At a forbidden case's last step the translation's rule does not apply | The same |
| `step <n> is not forbidden: the rule allows <effect> and <k> more` | The translation allows what a forbidden case says must never happen: some declared effect that agrees with the fields the last step states | Check first that the step states every field the case's words speak of: a field left out stands for all its values. Then the same |
| `translation <name>: the rule applies at no step of a permitted case` | Under that translation no permitted case shows the rule at work | Where one translation says so, drop it. Where every translation does, add, with the person, a permitted case in which the rule applies |

Never edit a translation to make a case hold.
A report that lists a failure may print a distinguishing sequence too: delete each file a failure names and run again before you ask the person about it ([A distinguishing sequence](#a-distinguishing-sequence)).
If no translation is left, the items do not yet say what the person means: correct the items with them and return to Step 2 with fresh Drafters.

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
       is step 3 legal? a: no, b: yes
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 40 steps; the rule applied at 12 steps
    TLC's own estimate of the chance it missed a state: 8.0E-17
  Proofs: not checked — the translations differ
  On the code: not tested — the translations differ
  Result: Inconclusive
    the translations differ
    assumes: the translations say what the items say: checked by the cases, by their agreement and by a person's approval
             the declaration says what the rule is about, its sets as it states them: checked only by a person's approval
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system e4d66f4 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system e4d66f4 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 4.8.9 - 64 bit), LS4 (unknown)
    no Git revision, no files copied
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: not tried — the translations differ
  Does not pass — the translations differ; the result is Inconclusive; kept fault grants-twice not tried
```

The sequence is not run on the code.
The last line under the question says so, and that the effects shown on the earlier steps are the model's, on which the translations agree; each answer to the question is one translation's own.
Where the translations differ at the first step, that line reads `not run on the code` alone.
Without agreement no proof is checked and no translation judges the code: the result is `Inconclusive`, no copy is made, and each kept fault is `not tried`.
The `On the model` line is still printed, for the first translation in name order.

The person answers the question, and their answer settles the difference in one of two ways:

- **A case, where a case can show the answer.** Add the case to the guard item, under a new label and in plain words, and under the same label its steps to the guard file.
- **A reworded item, where no case can.** Reword the item with the person so that it says their answer.

Either way an item has changed, so fresh Drafters draft all the translations again from the changed items: delete the translations and their proof files and return to Step 2.
Never edit a translation to make it agree.

For every question:

1. Say it to the person in plain words, as a case would: what happened, in order, and what the last step asks. Use no notation, and do not say which translation answered what.
2. Ask them, and wait for their answer. Never choose it yourself.
3. Add the case or reword the item, as the table says.
4. Have fresh Drafters draft all the translations again (Step 2), then run again: one run prints one sequence, and the next run prints the next.

| Question | The person's answer becomes |
| --- | --- |
| `is step <k> legal?` | Legal: a permitted case that holds the step. Not legal: no case can show it, so the item is reworded |
| `what must step <k> give?` | The person names the effect, and a permitted case states it. Where no item says it, the item is reworded too |
| `does the rule apply at step <k>?` | It applies: a forbidden case that ends at the step. It does not: no case can show it, so the rule's item is reworded |
| `is this effect forbidden at step <k>?` | Forbidden: a forbidden case. Permitted, and the model's effect: a permitted case. Permitted, and not the model's effect: no case can show it, so the rule's item is reworded |

A case need not repeat the printed sequence: it may state any steps that put the same question.
Where a case was added, it also tells the translations apart without help: one that the answer contradicts fails the check of cases, with the failure named below.

**`is step <k> legal?`**

```text
  Translations against each other: 2 translations, they differ at step 3 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob -> granted=false holder=ann waiting={bob}
    3. take who=bob
       is step 3 legal? a: no, b: yes
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

Ask whether that event can happen there at all: "bob is already waiting for the lock ann holds. Can bob ask for it again?"

- It can: ask what is seen when it does, and add a permitted case that ends with that step and that effect. A translation that answers `no` fails it with `step <k> is not legal`.
- It cannot: no case can hold a step that cannot happen. Reword the item so that it says so.

**`what must step <k> give?`**

```text
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. leave who=ann
       what must step 2 give?
         a: holder=none queue=0
         b: holder=ann queue=0
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

Each translation's model gives another effect.
Ask what is seen: "ann holds the lock and nobody waits. Ann leaves. Who holds the lock then?"
The person names the effect.
Add a permitted case that ends with that step and states that effect: a translation whose model gives another fails it with `at step <k> the model gives …`.
Where no item says the effect, reword the item too, or the item it should cite, so that it does.

**`does the rule apply at step <k>?`**

```text
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. reset
       does the rule apply at step 2? a: no, b: yes
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

Ask whether the rule has anything to say about that step: "ann holds the lock, and the lock is made new. Does the rule about a held lock say what must be seen then?"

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
Ask whether it may ever be seen: "ann holds the lock and bob asks for it. Bob is refused and the lock stays with ann, and both ann and bob are reported waiting. Must that never be seen?"

| The answer | Do |
| --- | --- |
| Forbidden | Add a forbidden case that ends with that step and that effect. A translation that answers `no` fails it with `step <k> is not forbidden` |
| Permitted, and the report reads `the model gives this effect` | Add a permitted case that ends with that step and that effect. A translation that answers `yes` fails it with `step <k> is forbidden` |
| Permitted, and the report names another effect as the model's | No case can show it: a permitted case states what the items require, and the items require another effect here. With the person, reword the rule's item to say what it leaves free |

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

Act on the failure first: delete each file a failure names and run again, and ask the person nothing about a sequence printed beside a failure.
Never edit a translation to make it agree, and never delete one alone without a failure that names it.
If no translation is left, the items do not yet say what the person means: correct them with the person and return to Step 2 with fresh Drafters.

## Why the proofs are not accepted

The proofs are checked only where the checks without the code all hold, and the proof files in name order.
The first proof file not accepted ends the check, and its reason is printed after `Proofs: not accepted — ` and again under `Result:`:

```text
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:7:1: the proof system could not prove this step
  On the code: 40 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    112 records in 42 sequences: 112 matched, 0 not judged; the rule applied at 45; they reached 40 of the model's 40 steps
  Result: Inconclusive
    the proofs were not accepted: guards/lock-9/proofs/a_proofs.tla:7:1: the proof system could not prove this step
```

Proofs that are not accepted make the result `Inconclusive`, unless a higher result was found on the code, and the guard does not pass.
The code is still tested.
A failed proof prints no sequence: it does not tell a statement that is false at values TLC did not search from a proof that lacks a step.

| Reason, `<p>` being the proof file | Means | Do next |
| --- | --- | --- |
| `no proof system: set SPEX_TLAPM to a tlapm executable` | The run has no proof system | Have the person install TLAPM and set `SPEX_TLAPM` to its `tlapm`. Until then no guard passes |
| `SPEX_TLAPM names <value>, which is no file — …`, `SPEX_TLAPM (<value>) does not run as tlapm: … — …`, `SPEX_TLAPM (<value>) names <folder> as its standard modules, which is no folder — …` | `SPEX_TLAPM` names no working `tlapm` | Have the person correct `SPEX_TLAPM` |
| `<p>: not found — every translation needs its proofs` | A translation has no proof file | Step 4 of the skill |
| `<p>:<line>:<col>: the proof system could not prove this step` | The proof system did not prove the step at that place | Relay the reason to the Prover to complete the proof. Where the Prover finds the statement false, declare more values, so that TLC searches further, and return to Step 3 |
| `<p>: the proof system could not prove the statements from its theorem RuleProved`, or `theorems RuleProved and AgreementProved` | The theorems do not state what the statements state | Relay it to the Prover |
| `<p>:<line>:<col>: a proof is omitted`, `<p>:<line>:<col>: a step has no proof` | A proof was left out | Relay it to the Prover |
| `<p>: it holds no theorem RuleProved, which proves KeepsRule`, `<p>: it holds no theorem AgreementProved, which proves Agrees` | A theorem is missing or under another name | Relay it to the Prover |
| `<p>: it does not extend SpexStatements_<n>, the statements it proves` | The file does not load its statements | Relay it to the Prover |
| `<p>:<line>:<col>: it states an assumption or an axiom; a proof file holds only definitions of new names, and theorems and lemmas with their proofs`, and the same after `it declares a constant`, `it declares a variable`, `it instantiates a module`, `it holds a USE or a HIDE` | The file holds what a proof file may not | Relay it to the Prover: nothing may be assumed beyond what the declaration in TLA+ assumes |
| `<p>:<line>:<col>: it holds the character U+<hex>: …`, `<p>:<line>:<col>: a comment opened by (*{ …`, `<p>: the word MODULE stands once in the file, …` | The file's text is not of a proof file's form | Relay it to the Prover |
| `<p>:<line>:<col>: <the parser's message>`, `<p>: <the parser's message>`, `<p>: in the module <Module>: <the parser's message>` | TLC's parser refuses the file | Relay it to the Prover |
| `<p>: TLC's parser was stopped after <n> seconds …`, `<p>: the proof system was stopped after <n> seconds` | A timeout | Have the Prover split the proof into smaller steps, or raise `limits.seconds` with the person |
| `the proof system could not start: <cause>`, `<p>: the proof system did not accept it: …` | The proof system did not run, or did not report every obligation of the file proved | Run again with `--keep` and read `<n>_proofs.tlapm` in `proofs-<n>/prove`; relay it to the Prover, or show the person where the proof system itself failed |

Some of these, as printed:

```text
  Proofs: not accepted — guards/lock-9/proofs/b_proofs.tla: not found — every translation needs its proofs
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:11:9: a proof is omitted
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla: the proof system could not prove the statements from its theorem RuleProved
  Proofs: not accepted — guards/lock-9/proofs/b_proofs.tla: it holds no theorem AgreementProved, which proves Agrees
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:5:1: it states an assumption or an axiom; a proof file holds only definitions of new names, and theorems and lemmas with their proofs
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:2:73: it holds the character U+2014: a proof file holds only printable ASCII characters and line ends, which TLC and the proof system read alike
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:6:30: Unknown operator: `RuleAt'.
```

The last is a proof file that extends `TLAPS` alone, so `RuleAt` is a name TLC's parser does not know.
Never make a proof pass by changing a statement, an assumption, a translation or the declaration, and never declare fewer values for it.

## The results

A guard gets one result: the highest row of this table that a run finds.

| Result | What it establishes |
| --- | --- |
| `Conflict in the items` | TLC found a sequence after which the items, as translated, require an effect the rule forbids |
| `Violated on the code` | The code did what the rule forbids |
| `Code differs from the model` | The code gave an effect the model does not give and the rule does not forbid |
| `Case failed` | A permitted case did not go on the code as its steps state |
| `Inconclusive` | The check could not settle, as when time ran out, a case did not hold without the code, the translations differ, the rule applied at no step, the proofs were not accepted, a sequence did not repeat or was not whole, a permitted case was not seen, the tests failed, or the binding failed |
| `Model proved, code tested` | TLC checked every state the model reaches, complete for the declared values, and the model never gives an effect the rule forbids. The proof system proved, for any values, that each model keeps the rule and that every other translation agrees with the first. On the code, every step of the model was caused once through the module, or every sequence the tests wrote was whole, every record was the model's, and every permitted case went as its steps state |

Report a result in these words, with what it assumes.
`Model proved, code tested` is no proof about the code: the code can still break the rule in a run no test made.
Never call the code or the guard verified, valid or proved.

## Conflict in the items

From the `On the model:` line to the result:

```text
  On the model: Conflict in the items — TLC 2.19 found it at step 2 of this sequence, as translation a reads the items
    1. take who=bob -> granted=true holder=bob waiting={}
    2. take who=cy
       the model gives granted=true holder=bob waiting={cy}
       forbidden by the rule
  Proofs: not checked — the model conflicts with the rule
  On the code: not tested — the model conflicts with the rule
  Result: Conflict in the items
```

and the block's last two lines:

```text
  Kept fault grants-twice: not tried — the model conflicts with the rule
  Does not pass — the result is Conflict in the items; kept fault grants-twice not tried
```

In the model of the first translation in name order, TLC reached a step at which the model's effect is one the rule forbids.
The model says only what the items say, so, as that translation reads them, one item requires what the rule forbids.
No proof is checked, no code is tested, and this is settled before any agent reads the code.

1. Say the sequence to the person in plain words: what happens, what the items say is then seen, and that the rule forbids it.
2. Ask them which is meant.
3. Reword the item that says what they do not mean, with them: the rule, or the item that says what the event gives.
4. Draft the translations again, from Step 2, with fresh Drafters: the items' meaning changed.

Where the person says the items are right and do not conflict, the translation misread them, which translations in agreement make unlikely.
Then have fresh Drafters draft the translations again.
Never edit a translation to make the conflict go away.

## Violated on the code

From the `On the code:` line to the result:

```text
  On the code: 40 steps tested, each after a shortest sequence from a fresh start: 10 gave the model's effect, 6 an effect the rule forbids, 0 another effect, 24 not reached
    1 of 2 permitted cases went as their steps state
    112 records in 42 sequences: 48 matched, 32 gave an effect the rule forbids, 0 not the model's, 32 not judged; the rule applied at 32; they reached 10 of the model's 40 steps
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
It is found at a step of the model, `of this sequence`, or at a step of a permitted case.
Only the first violation is printed; the counts tell how many steps gave a forbidden effect, and how many were not reached because an earlier step of their sequence had already gone another way.

Where the binding has probes, it is found at a record of a sequence the tests wrote, here the third record of a test's sequence:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    10 records in 3 sequences: 8 matched, 1 gave an effect the rule forbids, 0 not the model's, 1 not judged; the rule applied at 5; they reached 5 of the model's 40 steps
    Violated on the code — found at record 3 of the sequence "a third taker" (4711.jsonl, seq "3")
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=bob -> granted=false holder=ann waiting={bob}
      3. take who=cy
         the model gives granted=false holder=ann waiting={bob, cy}
         the code gave   granted=true holder=ann waiting={bob, cy}
         forbidden by the rule
  Result: Violated on the code
```

The records before it are printed with the effects the code gave, the 20 nearest where there are more, and the record after it is `not judged`.
Where another translation that judged the sequence gives another effect at that record, `the model gives` reads `the model of translation <t> gives`.

The code breaks the rule on that sequence.
Show the person the sequence in plain words.
If the code is wrong, the guard has done its work: the fix is a change to the code, and the same command prints the same sequence until it is made.
If the person says the sequence is fine, the items say something they did not mean: correct the items with them and draft the translations and their proofs again.
Change no translation, case or declared value to make it go away.

## Code differs from the model

```text
  On the code: 40 steps tested, each after a shortest sequence from a fresh start: 37 gave the model's effect, 0 an effect the rule forbids, 3 another effect, 0 not reached
    1 of 2 permitted cases went as their steps state
    112 records in 42 sequences: 108 matched, 0 gave an effect the rule forbids, 4 not the model's, 0 not judged; the rule applied at 45; they reached 37 of the model's 40 steps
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

Ask the person which is right, in plain words: "After ann, bob and cy ask for the lock and ann leaves, the items say the lock passes to bob. The code passes it to cy. Which is meant?"

| The person says | Do |
| --- | --- |
| The items are right | The code is wrong, though not against this rule. The fix is a change to the code |
| The code is right | An item says something they did not mean, or leaves the effect open and the Drafters filled it in. Reword the item with them, and draft the translations and their proofs again from Step 2 |

Check the module first: a binding that reports the effect wrongly gives the same line.
Never change a translation to fit the code: what must hold comes from the items and the person.

At a record of the tests, the same words follow `found at record <k> of the sequence <name>`.
Where the model does not find the event legal there, a line says so in place of the model's effect, and no line on the rule follows:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    8 records in 3 sequences: 7 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 3; they reached 5 of the model's 40 steps
    Code differs from the model — found at record 2 of the sequence "a take twice" (4711.jsonl, seq "3")
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=ann
         the model does not find the event legal here
         the code gave   granted=false holder=ann waiting={ann}
  Result: Code differs from the model
```

The holder took the lock again, which the items say cannot happen.
An event that is not legal is never a violation: the rule says nothing there.
Ask the person as above, and check the probe and the test first: a test that does not start the code fresh, in the state the model starts in, gives this line at its first record.

## Case failed

```text
  On the code: 40 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    1 of 2 permitted cases went as their steps state
    112 records in 42 sequences: 111 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 45; they reached 40 of the model's 40 steps
    Case failed — case "the first waiting user is next", step 4, field holder: stated bob, observed cy
  Result: Case failed
```

A permitted case did not go on the code as its steps state: a stated effect field was not what the code gave.
Here every step of the model gave the model's effect, each from its one shortest sequence, and the case reached the same state of the model by another sequence: the code does not forget the order in which users came, and the model does.
The record at that step is not the model's, and is counted so, but it is a failed case and no difference from the model: where a record differs in a field its case states, the result is `Case failed`; where its effect is also one the rule forbids, `Violated on the code`.

With probes alone, the case is looked for in every sequence of the tests that opens with its steps, and the line names the sequence:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    1 of 2 permitted cases opened a sequence and went as their steps state
    9 records in 3 sequences: 8 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 3; they reached 7 of the model's 40 steps
    Case failed — case "the first waiting user is next", step 4, field holder: stated bob, observed cy, in the sequence "the first waiting user is next" (21867.jsonl, seq "2")
  Result: Case failed
    the tests ended with status 1
```

Here the project's own test of that case failed too, so the tests ended with status 1, named under the result.

Check the module first: does it cause that event and return what the code did?
A mistake there is yours to correct.
Otherwise show the person: either the case states something the code does not do, or the code is wrong.
Never change a case's words or its stated effect to match the code without them.

## Why a result is Inconclusive

The causes are printed under `Result: Inconclusive`, and under a higher result too where one was found: a violation, a difference or a failed case in the records stands, and the cause is printed under it.

| Printed cause | Means | Do next |
| --- | --- | --- |
| `the check of cases without the code failed` | A failure is listed under the `Cases, without the code` line | See [Why the check of cases fails](#why-the-check-of-cases-fails) |
| `the translations differ` | A distinguishing sequence is printed, and no translation judges the code | See [A distinguishing sequence](#a-distinguishing-sequence) |
| `the translations were not compared: TLC was stopped after <n> seconds` | Comparing them took longer than the limit | Declare fewer values, or raise `limits.seconds` where the comparison is large for good reason. Where one translation's model reaches no end of states, relay that to its Drafter |
| `a timeout: TLC was stopped after <n> seconds while it evaluated the cases`, `… while it checked the model`, `… while it judged the records` | A run of TLC took longer than the limit. Where it was a run that judged the records, no record of it or of a later run is judged, and the counts name them `not judged` | For the model: a state that grows with every event, as a count or a log does, gives a model with no end. Relay it to the Drafter of the first translation; do not raise the limit for it. Otherwise declare fewer values or raise `limits.seconds` |
| `a timeout: not done after <n> seconds` | A command, or the copy's process, was stopped at `limits.seconds`, and every process it started that Spex can find with it: those of its group, and on Linux also one that started a session of its own but still holds the copy's folder in its environment | Find what is slow or never returns in the commands, the module or the code. Raise `seconds` only where the code is slow for good reason |
| `TLC ran out of memory while it judged the records` | A run of TLC on the records needed more memory than Java gave it, as for one sequence of a million records | Have the tests write shorter sequences, or give Java more memory with the person |
| `the rule applied at no step of the model` | TLC checked the model to its end, and in no state did the rule apply | The declared values or events cannot reach what the rule speaks of. Look at the declaration with the person; a change to its sets or events means drafting the translations again |
| `a failing binding: <cause>` | The binding lacks both its module and its probes (`no binding.mjs and no tests`) or its `files` (`the declaration names no files`), the copy could not be made, as where `the project's files changed while the guard was checked[: <path>]` or `<path> leads out of the project`, a command or the test command could not start, a command ended with a non-zero status, the module did not load or lacks an export, a function threw, a returned value is not the declared effect, the copy's process ended before every sequence was caused, a probe wrote a line that is refused, the folder of records holds an entry that is no `<name>.jsonl` file, `the folder of records could not be read: <cause>`, or the tests wrote no sequence. A path the cause names inside the copy is relative to the copy. The project's files changed where a file of the binding's folder or a probe changed, was added or is gone since the guard was loaded, or the copied files changed before a kept fault's copy was made. A path leads out of the project through a link that leaves it. The folder of records could not be read where the tests removed the folder `SPEX_RECORDS` names or left a file of it unreadable, and none of their lines was read | Before Step 5, `no binding.mjs and no tests` is expected. Where the project's files changed, run again once nothing is editing the project. Where a path leads out of the project, keep the file in the project. Where the folder of records could not be read, mend the tests. Otherwise correct the module, the probe, `files`, `commands` or `tests`. Where the cause names a value outside its declared type, the declaration may be too narrow: changing its sets or events means drafting the translations again |
| `a project file loaded from outside the copy: <path>` | The module, or code it loads, reached a project file that `files` does not name. This is seen in the main thread of the copy's process alone | Add it to `files` |
| `a sequence did not repeat: caused again, its last step gave another effect` | Through the module, the same events from a fresh start gave two effects; both are printed, as `first` and `again`. TLC judges both records, so the result above it is often `Code differs from the model` | Find what the module or the code keeps from one sequence to the next, or what depends on the clock, a random number or the order of a listing. Correct the module; where it is the code's own behavior, make its cause an event, or tell the person the behavior cannot be tested this way |
| `the proofs were not accepted: <reason>` | A proof file was not accepted | See [Why the proofs are not accepted](#why-the-proofs-are-not-accepted) |
| `the tests ended with status <n>[: <cause>]`, `the tests were ended before they finished[: <cause>]` | The test command failed, or a signal ended it, `<cause>` being the last line of its standard error. Its records were judged all the same | A test of the project failed: show the person. The result stays `Inconclusive` even where every record matched |
| `the tests left processes running when they ended` | The test command ended, whatever its status, while a process it started still ran. Spex stopped that process before it read the lines, so whatever it had yet to write is missing. It can only see such a process in the test command's group, or on Linux one that holds the copy's folder in its environment; on macOS one that started a session of its own, and on Windows any, goes unseen | Find the test or the harness that starts a process and does not wait for it, as a server, a worker or a watcher, and have it wait for that process or stop it before the tests end |
| `a timeout: the tests were not done after <n> seconds` | The test command was stopped at `limits.seconds`, and all it started. The lines written so far were judged | Find the test that never ends; raise `seconds` only where the suite is slow for good reason |
| `a sequence of records is not whole: <name>: <why>[, and <n> more]` | A sequence the tests wrote lacks a line or holds one too many, so the records after the gap were not judged. `<why>` is the first that holds: `it has no start`, `its start is written twice`, `place 0 is written twice`, `its start cannot be read`, `place <k> is missing`, `place <k> is written twice`, `place <k> cannot be read`, `place <k> is a second start`, `a line stands after its end`, `it has no end` | Mend the probe: each sequence's places count from its start at 0, one more on each record, and its end one past the last. A sequence with no end is often a test that stopped before its tear-down, or a process that ended while it wrote |
| `a permitted case was not seen on the code: "<label>"` | With probes alone, no sequence of the tests opens with the case's steps | Name or write the test that makes the code fresh and opens with the case |
| `the rule applied at no record` | TLC judged every record, and at none did the rule apply | The tests do not reach what the rule speaks of: write a test that does |
| `the translations judge a sequence of records differently: <name>: <a>: <answer>; <b>: <answer>[, and <n> more]` | The proofs were not accepted, so the translations were compared only at the declared values, and the records hold a value outside them. Every translation then judged the records, and of the sequence `<name>` they say different things, each translation's `<answer>` being `every record matched`, `record <k> forbidden by the rule`, `record <k> not the model's` or `record <k> not legal`. No violation or difference from the model is taken from that sequence, and no kept fault is caught by it. Under the line the sequence is printed to the record at which the translations part, with the effect the code gave there and each translation's answer | The sequence tells two readings apart: with the printed record, the code's effect and the answers, settle it with the person as a difference between translations is settled, by a case or a reworded item, with all the translations drafted again (Step 3 of the skill). Or declare the outside value, so that TLC's own comparison of the translations finds the difference |
| `a timeout: TLC was stopped after <n> second[s] while it judged the records under translation <name>` | Where the records are judged under every translation, as in the row above, a run of translation `<name>` took longer than the limit. What the first translation found in a sequence that run did not judge is not taken | As for a run of the first translation: declare fewer values or raise `limits.seconds` |
| `TLC ran out of memory while it judged the records under translation <name>` | The same, where a run of translation `<name>` needed more memory than Java gave it | As for a run of the first translation: have the tests write shorter sequences, or give Java more memory with the person |

A failing binding:

```text
  On the code: 0 of 40 steps tested
    1 of 2 permitted cases went as their steps state
    2 records in 1 sequence: 2 matched, 0 not judged; the rule applied at 1; they reached 2 of the model's 40 steps
  Result: Inconclusive
    a failing binding: leave threw: the queue is full
```

A sequence that does not repeat, through the module:

```text
  On the code: 40 steps tested, each after a shortest sequence from a fresh start: 27 gave the model's effect, 0 an effect the rule forbids, 0 another effect, 13 not reached
    the 2 permitted cases went as their steps state
    112 records in 42 sequences: 67 matched, 0 gave an effect the rule forbids, 13 not the model's, 32 not judged; the rule applied at 24; they reached 28 of the model's 40 steps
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

Before the code is read, with the translations in agreement and both proof files accepted, from the `Proofs:` line to the result's first cause:

```text
  Proofs: accepted — the proof system e4d66f4 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: not tested
  Result: Inconclusive
    a failing binding: no binding.mjs and no tests
```

That block ends `Does not pass — not approved; the result is Inconclusive; no kept fault`, as expected until Step 5 and the approval.

A sequence that is not whole: a probe skipped place 2 of the third sequence, so its first record was judged and the one after the gap was not:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, 2 whole
    the 2 permitted cases each opened a sequence and went as their steps state
    8 records in 3 sequences: 7 matched, 1 not judged; the rule applied at 3; they reached 6 of the model's 40 steps
  Result: Inconclusive
    a sequence of records is not whole: "a lock left free" (4711.jsonl, seq "3"): place 2 is missing
```

A line that is refused: the probe wrote a `leave` with no `queue`, at line 13 of its file.
The refused line spoils its sequence from its place on, and no other:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, 2 whole
    the 2 permitted cases each opened a sequence and went as their steps state
    8 records in 3 sequences: 7 matched, 1 not judged; the rule applied at 3; they reached 6 of the model's 40 steps
  Result: Inconclusive
    a failing binding: a probe wrote what is no line of the binding: 4711.jsonl:13: event leave: effect: no value for 'queue'
    a sequence of records is not whole: "a lock left free" (4711.jsonl, seq "3"): place 2 cannot be read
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

A permitted case that no sequence opens with: the tests reach the lock passing on, but no test opens with the case's four steps:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    1 of 2 permitted cases opened a sequence and went as their steps state
    8 records in 3 sequences: 8 matched, 0 not judged; the rule applied at 2; they reached 7 of the model's 40 steps
  Result: Inconclusive
    a permitted case was not seen on the code: "the first waiting user is next"
```

The tests ended with another status: a test of the project failed, though every record matched:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 40 steps
  Result: Inconclusive
    the tests ended with status 1
```

The translations judge a sequence of records differently: the user `zed` is no declared value, and at the record where they part `a` finds the code's effect forbidden by the rule and `b` finds it only not the model's:

```text
    the translations judge a sequence of records differently: "TestFourth" (4711.jsonl, seq "3"): a: record 2 forbidden by the rule; b: record 2 not the model's, and 1 more
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=zed
         the code gave   granted=true holder=ann waiting={zed}
         a: forbidden by the rule, its model giving granted=false holder=ann waiting={zed}
         b: not the model's, its model giving granted=false holder=ann waiting={zed}
```

## What a passing result rests on

`Model proved, code tested` is three things, and say which is which:

- **The model is checked.** TLC, a model checker others trust, checked every state the model reaches, complete for this model at the declared values: the model never gives an effect the rule forbids.
- **The model is proved.** The proof system proved, for any values the declaration's assumptions allow, that each translation's model keeps the rule and that every other translation agrees with the first.
- **The code is tested.** Through the module, every step of the model was caused on the copy once, at the declared values, from a fresh start after one shortest sequence; through the probes, the project's tests ran and every sequence they wrote was whole. TLC walked every record through the model, and each was the model's. That is testing: the module leaves out none of the model's steps, the tests reach what the line of counts says, and the code can still break the rule in a run no test made.

The report's `assumes:` lines say what every result takes for granted, each with how it is held, and the person must hear every one:

| Assumed | Means |
| --- | --- |
| `the translations say what the items say: checked by the cases, by their agreement and by a person's approval` | The translations are read from the items; the cases, the agreement of translations drafted apart, and the approval tie them to the items' words. Where one agent drafted every translation, each says so in its first line, and their agreement then shows less |
| `the declaration says what the rule is about, its sets as it states them: checked only by a person's approval` | Every translation is written over the same declaration, so none can show what it leaves out: an event or a set it lacks is not checked |
| `a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files` | A proof file assumes nothing and holds only what a proof file may |
| `TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII` | The two tools are taken to read the same text the same way |
| `the proof system <v> and its solvers are sound: not checked` | The proof system takes its solvers' answers without checking them again. The line reads `the proof system and its solvers` where the run had none |
| `values outside the declared ones are given to TLC in the declared order: by Spex's own sort, of which TLC checks only that no value stands twice` | Printed only where the binding has probes and a `values` set with an order: a probe's line may hold a value the declaration does not list, and Spex, not TLC, works out where it stands in the order |
| `the module reports every event truly and in order: checked in part, by each kept fault` | The module causes each event as declared and reports what the code did |
| `the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole` | With probes alone: each probe writes every event the code completes, with what the code did. An event no probe wrote leaves no gap. With a module too, the line reads `the module and the probes report …` |
| `the tests reach the behavior that matters: not checked; the module tries each step of the model once` | Only the declared events were tried on the code, with only the declared values, each step of the model from one sequence |
| `the tests reach the behavior that matters: not checked; the result says how much of the model the records reached` | With probes alone: the project's tests chose what ran, and the line of counts says how many of the model's steps they reached |

The kept faults show that the same check, on code with a known defect, sees the rule broken.

## Why a kept fault is not tried or not caught

A kept fault is caught only where, on its copy, TLC finds a judged record whose effect the rule forbids.
A mere difference from the model, a failed case or a failed test does not catch it.
It is `not tried` where no copy was made for it, and otherwise `not caught`.
Either keeps the guard from passing.

```text
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Kept fault last-waiting: not caught — the code gave no effect the rule forbids in 40 steps tested; 3 did not give the model's effect
  Does not pass — not approved; kept fault last-waiting not caught
```

With probes alone, the catching record comes from a test, as in the passing run of `lock-10` above. With both a module and probes, either can supply the sequence that catches the fault. In both modes the count for a missed fault is the number of records judged.
`lock-10` with the kept fault `last-waiting` in place of `grants-twice`:

```text
  Kept fault last-waiting: not caught — the code gave no effect the rule forbids in 9 records judged; 1 not matched; the tests ended with status 1
  Does not pass — kept fault last-waiting not caught
```

The fault made the project's own test fail as well: the status is named, and does not catch the fault.

If the test triggered a breach during a call, keep the fault and go back to Step 5. Check where the effect was recorded and whether an earlier mismatch stopped TLC before it could judge that record. Reading only the restored state will miss a temporary breach even when every record matches.

| Printed after `Kept fault <name>:` | Means | Do next |
| --- | --- | --- |
| `not tried — the check of cases without the code failed`, `the translations differ`, `the translations were not compared`, `the model conflicts with the rule`, `the model was not checked`, `the rule applies at no step of the model` | The checks without the code did not all hold, so no copy was made | See the line the reason names |
| `not tried — the binding failed: <cause>` | The binding failed before a copy stood: it has no module and no probes, as before Step 5, its declaration names no `files`, or the copy could not be made, the fault's or that of the project's code, without which no kept fault is tried | Before Step 5, nothing. Otherwise correct what the cause names |
| `not caught — the code gave no effect the rule forbids in <n> steps tested`, with `; <k> did not give the model's effect` where some differed; with probes, `… in <n> records judged`, with `; <m> not matched`, `; the tests ended with status <s>` and `; the tests left processes running when they ended` where they hold | With the kept fault, no record judged gave an effect the rule forbids | If the test missed the trigger, exercise that path. For a module, declare missing values, add a permitted case for a history the shortest paths miss, or choose a reachable fault that tests the same observation. A replacement for a temporary breach must still restore the expected state before return. If the test triggered a breach, record its effect where it happens. If the rule allows the faulty behavior, choose a fault that breaks it |
| `not caught — the patch does not apply: <cause>` | A file it names was not copied or is not text, or a hunk matches nowhere: the code has moved | Write a replacement for the same defect on today's code. It needs the person's approval |
| `not caught — the patch changes nothing` | After the patch every copied file is as it was | Write a patch that changes what the code does |
| `not caught — the binding failed: <cause>` | With the kept fault, a command or the module failed | Where the cause names a value outside its declared type, the declaration is too narrow for what broken code returns: widen it and draft the translations again. Otherwise choose a kept fault that leaves the code building and running, and changes only what it does |
| `not caught — a timeout: not done after <n> seconds`, `a timeout: the tests were not done after <n> seconds`, `TLC was stopped after <n> seconds while it judged the records`, `TLC ran out of memory while it judged the records` | With the kept fault, a command, the copy's process, the test command or TLC was stopped | Choose a kept fault that does not hang the code |
| `not caught — a project file was loaded from outside the copy: <path>` | With the kept fault, the module reached a project file that `files` does not name | Add it to `files` |
| `not caught — the translations judge a sequence of records differently: …`, `TLC was stopped after <n> second[s] while it judged the records under translation <name>`, `TLC ran out of memory while it judged the records under translation <name>` | With the kept fault, not every translation that judged the records found the forbidden effect: they judge a sequence differently, or another translation's run was stopped before it judged it. The sequence they judge differently is printed under the line, as under `Result:` | See the same causes under [Why a result is Inconclusive](#why-a-result-is-inconclusive) |

A patch that names a path outside the binding's `files`, or that is no unified diff of the kind allowed, is not one of these: the guard is `Cannot be checked` ([formats.md](formats.md)).

## Why a guard does not pass

| Reason | Do next |
| --- | --- |
| `not approved` | Alone, at the end of a draft, it is what you want before you ask the person. Otherwise see the `Approval` line |
| `the check of cases without the code failed` | See [Why the check of cases fails](#why-the-check-of-cases-fails) |
| `only one translation` | A guard passes only with two translations or more in agreement. Step 2: have fresh Drafters draft the translations again |
| `the translations differ`, `the translations were not compared` | See [A distinguishing sequence](#a-distinguishing-sequence) and [Why a result is Inconclusive](#why-a-result-is-inconclusive) |
| `the result is <result>` | See [The results](#the-results); for `Inconclusive` with `the proofs were not accepted`, see [Why the proofs are not accepted](#why-the-proofs-are-not-accepted) |
| `no kept fault` | Step 5: a guard needs at least one |
| `kept fault <name> not tried`, `kept fault <name> not caught` | See [Why a kept fault is not tried or not caught](#why-a-kept-fault-is-not-tried-or-not-caught) |

A guard passes only where all of these hold:

- the approval is current;
- every translation allows each permitted case and forbids each forbidden case;
- it has two translations or more, and they agree;
- the result is `Model proved, code tested`, which needs the proofs accepted;
- it has at least one kept fault, and every one is caught.

## Keeping what the tools ran

`spex verify --keep <folder> [<guard>…]` leaves, for each guard that reaches TLC, `<folder>/<guard>/` with the file `spex-verify.txt`, which marks the folder as kept by `spex verify`, and one folder for each run:

| Folder | The run |
| --- | --- |
| `form-<translation>` | one translation read alone |
| `cases` | the cases under every translation |
| `compare` | the translations side by side |
| `model` | the model of the first translation, with TLC's table of its steps in `SpexModel.dump` |
| `records`, `records~<k>`, `records-<fault>`, `records-<fault>~<k>` | the records of the project's code and of each kept fault's copy, judged by TLC from `SpexRecords.tla`, in a run for each 100,000 records or 20,000 different ones |
| `lines`, `lines-<fault>` | each `<name>.jsonl` file the tests wrote, byte for byte |
| `proofs-<n>/parse` | TLC's parser on translation `<n>`'s proof file, with `SpexStatements_<n>.tla`, `Declaration.tla` and every translation |
| `proofs-<n>/prove` | the proof system on that proof file, with `SpexProved_<n>.tla` and its output in `<n>_proofs.tlapm` |

Where another translation judged the records, its runs are kept in folders named with `@<translation>` after the run's name, as `records@b` and `records-<fault>@b`.
A `proofs-<n>` folder is there only for the proof files the check reached: those in name order up to the first not accepted.
Beside the folders, `sequences.txt` and `sequences-<fault>.txt` list each sequence with its run, its number there, its name, whether it is whole, its records and those handed to TLC, then each refused line and the test command with its status and seconds:

```text
records 1: "a second taker waits" (23836.jsonl, seq "1"): whole; 2 records, 2 handed to TLC
records 2: "the first waiting user is next" (23836.jsonl, seq "2"): whole; 4 records, 4 handed to TLC
records 3: "a lock left free" (23836.jsonl, seq "3"): whole; 3 records, 3 handed to TLC
test command: node --test 'test/*.test.mjs': status 0, 0.1 seconds
```

So a line in `lines/` is found in `sequences.txt`, in the comment above its sequence in `SpexRecords.tla`, and its record in that file's `SpexRecord`.
Each folder holds the files its tools read, their output and `command.txt`, the exact command lines.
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
The folder must lie outside the project, whether or not Git ignores a folder inside it: `spex verify` writes nothing in the project, and a guard copies the folders its binding names as they stand.
If an earlier version left kept output in an ignored folder of the project, move or remove it once.
A second run replaces `<folder>/<guard>`; a folder of that name that `spex verify` did not make is refused.
Offer it to the person where they want to see what was checked.

For a guard that has no translation yet, the run reaches no TLC and needs no Java.
It ends `Cannot be checked — guards/<guard>/translations: no translation; a guard needs two or more`, and leaves `<folder>/<guard>/` with `spex-verify.txt` and `Declaration.tla`, the declaration in TLA+.
That is where Step 2 takes the file it gives the Drafters ([formats.md](formats.md)), and `proofs-<n>/parse` is where Step 4 takes the statements it gives a Prover.

## How the command ends

| Case | Exit status |
| --- | --- |
| Every guard it checked passes, or `No guards under guards/.` | `0` |
| A guard does not pass or cannot be checked; a name that is no guard; an unknown option; a `--keep` folder it cannot use; the OS temp folder in the project, `spex verify: the OS temp folder <path> lies in the project — point TMPDIR, or TEMP and TMP on Windows, at a folder outside it`; a Node older than 22.15 | `1` |
| An interrupt (SIGINT) | `130` |
| A quit (SIGQUIT) | `131` |
| A request to end (SIGTERM); a hangup (SIGHUP) | `143`; `129` |

On any of the four signals `spex verify` first stops every process it started and removes every temp folder.
The first line of a report is the heading `Protect critical behavior on every change`, and the last is `<p> of <n> guards pass.`

`spex approve <guard>` asks no question and runs neither TLC, nor the proof system, nor the code, so run `spex verify` before it and after it.
It prints, in order:

1. `<guard> — the guard item:`, and under it the guard item's statement;
2. `<behavior item> — the rule:`, and under it the rule's statement;
3. each case, in the item's order, as `<kind> — <label>`, under it its plain words, and under them its steps from the guard file, each with the effect it states;
4. `Also recorded, not printed here:`, and under it one line for every other file and item the record holds: each translation, each kept fault, the binding's files and each item the guard item or the rule cites;
5. how the guard stands against the last record: `First approval.`, `Since the last approval:` with the `changed: …`, `added: …` and `gone: …` lines under it, or `The last record cannot be read — <path>: <cause>.`;
6. `Approved <guard> — commit guards/<guard>/approval.json.`, once the record is written.

Where nothing changed since the last approval, it writes nothing and ends, in place of 5 and 6, with the one line `Nothing changed since the last approval: guards/<guard>/approval.json stands as it was.`
Where the record held the same digests in a file laid out otherwise, it prints `Nothing changed since the last approval.` at 5 and writes the record again.
It exits `0`. On a guard that cannot be checked it exits `1` with the cause and writes nothing.
The person approves the translations, the kept faults and the binding too, so show them those files where they ask: the list names them.
The proof files are not approved: every run checks them again.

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
  file guards/bindings/lock/binding.mjs
  file guards/bindings/lock/binding.yaml
  file guards/lock-9/faults/grants-twice.patch
  file guards/lock-9/translations/a.tla
  file guards/lock-9/translations/b.tla
  item lock-4

First approval.
Approved lock-9 — commit guards/lock-9/approval.json.
```
