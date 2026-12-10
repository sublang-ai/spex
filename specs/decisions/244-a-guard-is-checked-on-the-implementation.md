<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-244: A Guard Proves Its Rule on a Model and Validates the Code Against It

## Status

Accepted (2026-11-25); revised (2026-11-30).
Amended by [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md), [DR-257](257-the-model-follows-the-code.md).

## Context

A guard proves its rule on a model and validates the real code against that model ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)).
That needs the rule's item and what the code does in a form a tool can check and a way to see what the code did; a wrong translation or a probe that misreports would leave every check green.

Spex has no checking engine of its own.
It rests on TLA+ and two of its tools: the model checker TLC [[1]] and the TLA+ proof system [[2]].

| Need | Tool | Why this one |
| --- | --- | --- |
| Find what is wrong, fast | TLC | It searches every state of the model at the declared values and, run breadth-first with one worker, prints the shortest sequence to an error. A failed proof prints none. |
| Hold for any values | The proof system | TLC covers only the values declared, and an error can need one more. |
| Match what the code did | TLC | Spex writes each recorded event as a TLA+ value, and TLC judges each with the model's own text [[4]]. |

Trials on the first guard and on a model of a lock, run by hand with files this repository does not keep, gave the reasons in numbers.

- The proof system proved the rule for any packages in about 55 lines, and the agreement of two translations in about as many, with the translations unchanged.
- TLC walked one million records of the lock through its model, from records written as TLA+ text, in 14 seconds in one run at 2.3 GB of memory, and in 27 seconds in 11 runs of 100,000 records at 471 MB; where most of the million differ, in 144 seconds in 36 runs at 948 MB. Its counts of matched, forbidden and other records were exactly the planted ones.
- On one million records that carried the model's state with them, so that no sequence was walked, TLC took 20 to 25 seconds and flagged exactly the wrong ones.
- A run of 100,000 records with 38 different ones stayed within a 256 MB heap, and one sequence of a million records failed within a 1 GB heap.
- Records with package names outside the declared three showed the code ordering names differently from the model, which three names could not show, so a record may hold any values.
- A fault that needed three installs passed one try of each step of the model, so code state the model lacks needs longer sequences.
- The proof system reported every obligation proved for a false statement proved from an axiom its file added, for another proved from a theorem left without a proof, and for the statement of a model that breaks its rule once the proof file defined one of the statement's names again.

Considered and declined:

- proving the code itself: few languages have a model and a verifier to rely on ([DR-243](243-guards-protect-critical-behavior-on-every-change.md));
- Lean in place of TLA+: its kernel checks proofs with less to trust, but it brings no model checker of its own, and a model checker built on it, Veil [[9]], was not tried; its unpacked toolchain is 3.1 GB, and its compiled checker took 25 seconds for the million records that carried the model's state, no faster than TLC;
- the JSON reader of the community modules [[3]] to hand TLC the records: each of the 27 releases tried, from January 2022 to October 2026, fails with the pinned TLC for want of a class TLC 2.19 lacks, on a file that only reads JSON, and loads only with a class of Spex's own set before it, which would be code of Spex running inside the process that judges; with such a class it walked a million records that repeat in 11 seconds at 1.5 GB and a million that mostly differ in 119 seconds at 1.7 GB, where generated text stays within 1 GB; Spex would still read every line first and write the records a second time, since the reader refuses JSON `null` and gives a list where the model compares a set; and a run could not be made again without Spex's class;
- a checker written by hand in the code's language: it would be a second writing of the rule that nothing checks;
- recording in production: a guard is a test, and a running system should carry none of its cost or risk;
- a search or an expression language of Spex's own: they have no record others can trust;
- a language of ours compiled to TLA+: a reader would have to trust the compiler, where every judgement on TLA+ itself is made on text a specialist can read and run with the standard tools.

## Decision

This record decides how Spex checks a guard, whose results and pass rule are those of [DR-243](243-guards-protect-critical-behavior-on-every-change.md).

### The binding connects Spex to the code

A **binding** connects Spex to the code.
Its **declaration** lists each **event**, the event's **params**, which are the values it happens with, and its **effect**, which is what is observed afterwards.
An event is a step the code takes that the rule depends on ([DR-257](257-the-model-follows-the-code.md)): a call that takes several such steps is several events, each naming its call where calls can overlap, and a way a step can end that the code does not choose is a param of the event.
It gives every param and effect a set of values, lists a few of each as the **declared values**, and says how a set is ordered where the items order it.
The binding can use either or both of these sources of evidence, chosen for the rule as [DR-256](256-what-a-guard-models-and-observes.md) describes.

| Part | What it does |
| --- | --- |
| The **module** | Causes each event on the real code through an interface the project already has and reports the observed effect. |
| A **probe** | Reports each event as it happens while the project's own tests run. |

A **step** is one event with its params and an effect, as a case states it or the model gives it.
A **record** is one event as it happened on the code: the event, its params and its effect.
A **sequence** is records in order from a fresh start.
One binding serves every guard on its interface.

### A translation is a TLA+ file

A **translation** is the rule's item and the code's behavior written in TLA+, one file.
It is written over the **declaration in TLA+**, which Spex generates from the binding's declaration with every set of values as a parameter.
It defines seven operators with fixed names.

| Operator | Says |
| --- | --- |
| `Start` | the model's starting state |
| `Legal(s, e)` | the event `e` can happen in state `s` at all |
| `Effect(s, e)` | the one effect the code gives at `e` in `s` |
| `After(s, e)` | the state after it |
| `When(e)`, `While(s, e)`, `Shall(s, e, f)` | the rule, clause by clause as its GEARS item reads |

The first four are the **model**: what the code does, as far as the rule depends on it ([DR-257](257-the-model-follows-the-code.md)).
The last three are the rule.
For any step a translation answers four questions: is the event **legal**, what is **the model's effect**, does the rule **apply** (`When` and `While` hold), and is an effect **forbidden** (the rule applies and `Shall` is false of it).

A translation loads only the declaration in TLA+ and the standard modules of TLA+ for numbers, finite sets and sequences.
It declares no constant or variable, assumes nothing, states no theorem, and makes no choice that depends on a tool's internal order.
It holds only printable ASCII characters, as a proof file does: TLC's parser counts a column for each character and the proof system's for each byte, so in a trial one character of two bytes in a comment made the two read a list of conjuncts two ways.
Above each branch its drafter names the item or the step of the code the branch translates, so the model maps to the code as the rule's three operators map to the rule.

### TLC finds what is wrong, at the declared values

Before any proof, TLC checks three things without the code, and each failure comes with the shortest sequence that shows it.

1. **The cases.** Every translation must allow each permitted case and forbid each forbidden case, and the rule must apply in some permitted case.
2. **The translations against each other.** Two or more are drafted independently, each from the items, the declaration and the declared code, none seeing another's ([DR-257](257-the-model-follows-the-code.md)). A model drafted beside faulty code can follow the fault [[5]], and it then breaks the rule or a case, which come from the specs alone. TLC runs them side by side, and at every step they must give the same four answers.
3. **The model against the rule.** In every state the model reaches, the model's effect must not be one the rule forbids. A sequence TLC finds is the result **Rule broken on the model**: the code, as modeled, can do what the rule forbids. It is remedied where the sequence, read against the code and the item, shows the fault to lie: the code is changed, a model that misreads the code is drafted again, or rule operators that misread the item are drafted again against the unchanged item; the rule's item and the cases are never changed to suit the code ([DR-257](257-the-model-follows-the-code.md)).

Where TLC finds translations to differ at the declared values, its shortest sequence to the difference is the **distinguishing sequence**.
Spex prints it with the one question its last step puts and each translation's answer.
Where the models' answers differ, as to whether the event is legal or what its effect is, the question is about the code, and it is settled by reading the code.
Where the rule's answers differ, as to whether the rule applies or an effect is forbidden, the two translations are read first, since `While` reads the model's state: where their rule operators say the same of the item and the answers differ through the state an earlier step left, the question is about the code, and it is settled by reading the code.
Only where the rule operators themselves read the item differently is the question about the item, and a person answers it: where a case can show the answer, the answer becomes a case; where none can, the item is reworded to say it.
Either way all the translations are drafted again by fresh drafters, and no translation is edited to agree.

### The proof holds for any values

The proof system then checks two statements, for any values and not only the declared ones.

- In every state the model reaches, for every legal event at which the rule applies, the rule holds of the model's effect.
- Every other translation gives the same four answers as the first, at every step.

That the model's effect is one the declaration holds is part of neither statement: TLC checks it at the declared values.
Beyond them an effect outside the declaration is no record's, so no record is ever matched by it: the record is a violation where the rule forbids the record's effect, else a difference where TLC can compare the two, and where it cannot the guard cannot be checked.

Spex writes the statements, and the only assumptions under them are those the declaration in TLA+ states of its sets, such as that a declared order is total.
An agent writes the proofs, which are text nobody has to trust: the proof system checks them on every run that checks the model.

A statement fixes what is proved, not what it is proved from, and the proof system does not say what a proof used.
Spex therefore closes what a proof can rest on, and the proofs are accepted only when all of these hold.

- A proof file is one module, and it loads only the declaration in TLA+, the translations, the statements and the standard modules of the TLA+ tools.
- It holds nothing but definitions of new names, which no file it loads defines, and theorems and lemmas with their proofs.
- The statements its theorems speak of are the ones Spex wrote, under their names.
- It gives no prover an instruction in a comment, which the proof system reads and TLC's parser does not.
- The proof system reports each statement proved, every obligation proved, and no proof omitted or missing in any proof file.

TLC's parser reads each proof file as well, because it refuses a name defined twice where the proof system's own does not.
Proofs that are not accepted make the result Inconclusive, unless one that stands above it was found.
A failed proof prints no sequence, and it does not tell a statement that is false at values TLC did not search from a proof that lacks a step.
More values are then declared, so that TLC searches further, or the proof is completed.
No statement, assumption or translation is changed to make a proof pass.

The proof system takes the answers of its solvers without checking them again, so it asks for more trust than a prover with a small kernel.

### The code is validated, in tests alone

Records come from two sources, and never from production.

- **The module.** Spex causes each case's steps and every step of the model, each reached by a shortest sequence from a fresh start. A case that does not go as stated is the result **Case failed**.
- **The probes.** The project's own tests run with the probes on.

Every permitted case must be seen on the code, since that is what a person approved.
A forbidden case's steps are the steps a kept fault's copy takes to the forbidden effect, and a kept fault must reproduce the case there ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)).
Where the binding has a module, a case is seen in the sequence the module caused for it, a forbidden case on the copy of the code as on each fault's copy.
Where the binding has no module, each permitted case must open a recorded sequence: its first records, before any gap, are the case's events with the case's params.
A permitted case that opens no sequence makes the result Inconclusive.
A forbidden case is then not looked for among the sequences of the project's code, and none opening with it gives no result: the code and a fault's copy can take different steps in the same test, and Spex does not establish that the project's code was given what reproduced the case on a fault's copy; the same test command runs on both copies, and TLC judges every sequence and an effect the rule forbids in any of them is Violated on the code.
Spex compares the records of a case with the fields the case **compares**, every field its steps state, of a forbidden case those of the steps before its last: in the module's sequence or, without a module, in every sequence that opens with the case.
The record of a forbidden case's last step is judged by TLC as any record, so the code passes the case where it gives the model's effect there, is Violated on the code where it gives one the rule forbids, and is Code differs from the model where it gives another.
A record that differs in a field its case compares is the result Case failed and no difference from the model.
Every translation allows the compared steps, so such a record is never the model's effect either, and Code differs from the model, which stands above Case failed, would otherwise hide every failed case.
An effect the rule forbids there is still Violated on the code, and an effect that holds every compared field and is not the model's in another is still Code differs from the model.
Spex compares only the fields a case compares, never an effect with the model's, so a record that differs in a compared field is a failed case alone, whatever its other fields hold.

No tool generates tests from the code: what the project's tests reach is theirs to decide, and the result says how much of the model the records reached.

A probe follows three rules [[6]] [[7]].

1. The model never changes to suit a probe.
2. A probe sits where the code completes one event and only records it: it changes nothing the code does, and the model, not the probe, says what should have happened.
3. A probe marks each sequence: a line where a test starts the code fresh, a line for each record, and a line where the sequence ends. Every line names its sequence and its place in it, the start at 0 and the end one past the last record, so tests that run at once can share a file and a lost last record leaves a gap.

A sequence is **whole** when it has its start, every place once and its end.
Spex checks this, and a sequence that is not whole makes the result Inconclusive, never a guess.
A line that is not as the binding declares leaves a gap at its place.
Its records from the start to the first gap are still judged, so a violation among them stands.
A whole sequence can still lack an event: one that happens where no probe sits, or that a probe does not write, leaves no gap.
That every event is recorded, in the order the events took effect, stays an assumption, as it does for others who validate recorded traces against a model [[10]].
The module needs no marks, because Spex starts each of its sequences and causes each event itself.

An agent writes the probes from the declaration, at the least cost that can see each event: around a boundary the code already has, else from logs it already writes, else as a line in the code that is compiled only into tests.

### The model is the checker

Spex writes the records as TLA+ values in one generated file, each different record once and each sequence as the places of its records, and TLC walks each sequence through the first translation.
The module's sequences and the tests' take this one path, and Spex compares no effect with the model's itself.
Nobody writes a checker: the judgement is the translation's own text.
The file loads only the translation and the standard modules of the TLA+ tools, so anyone can run the judgement again with TLC as released.
TLC judges in runs of bounded size, a run for each 100,000 records or 20,000 different ones, so that a run's memory does not grow with the number of sequences the tests record.
A sequence is never cut, so one with more records is a run alone.

| TLC says of a record, the first that holds | Result |
| --- | --- |
| Its event is not legal in the model's state | **Code differs from the model** |
| Its effect is one the rule forbids | **Violated on the code** |
| Its effect is not the model's, with the rule not broken | **Code differs from the model**, or a failed case where the field that differs is one its case compares |
| Its effect is the model's | The record is matched |

The rule's three operators say something only of an event that is legal.
An event that is not legal is therefore a difference: the rule is not asked of it, and it is never a violation.

TLC compares the translations at the declared values, and a record may hold others.
Where the proofs are not accepted and a copy's records hold a value outside the declared ones, every other translation judges the same sequences in runs of its own, and a violation, a difference or a caught fault stands only in a sequence of which all say the same.
Otherwise the name that sorts first would decide what the code is said to have done.
Where they say otherwise no finding is taken from that sequence, and it is printed to the record at which they part, with the effect the code gave and what each translation says of it: a sequence of the code's own that tells two readings apart.
The counts of that copy are the first translation's, and are printed as such wherever another translation says otherwise of a sequence, applies the rule at another number of its records or did not judge one.

TLC judges a record only where every record before it in its sequence was matched, because after a record that is not matched the model no longer says where the code is.
A sequence is judged no further than its first record that is not matched, and the records after it are counted as not judged.
A record may hold any values, not only the declared ones.
The order of a value outside them comes from the declaration, never from what the code reports.
TLA+ has no order on strings, so Spex sorts the values of an ordered set by the declared order and gives TLC the list, in which one value comes before another by its place.
Of that order TLC checks only that no value stands twice in the list, which makes it strict and total; that the list follows the declared order rests on Spex's sort.
When TLC judges, each set of values holds its declared values and every other value the records of that copy hold, the same in every run of the copy, so a verdict does not depend on where a run was cut.
A set of values is therefore a type and no list of who takes part: a translation must answer the same at a step whatever other values a set holds, and a model that asks something of a whole set, as whether an unused ID is left, changes its answer with what another test records.
Who or what takes part belongs in the model's state, from the events that say so, and no tool checks that a translation keeps to this.
A value in a record is printable ASCII, as a declared value is, with no backtick, since in a trial TLC read a string holding one past its closing quote, and a whole number stays in its declared range, which is its type.
The steps the records reached are counted in the model at the declared values, and the matched records beyond that model are counted apart.
The same test runs on a copy of the code with each kept fault, and the fault is caught only where a judged record's effect is one the rule forbids.
A test of the project may fail there because its own assertion met the fault: its exit status says nothing of which rule failed, so it neither catches the fault nor spoils the records.

### What a result assumes

A result rests on what follows, and it is printed with them, the one on the order only where a record can hold a value outside the declared ones: the binding has probes, and a set of its declaration has an order.

| Assumption | How it is held |
| --- | --- |
| The translation says what the rule's item says and what the code does. | Every translation fits the cases, two or more drafted independently agree, a person approves the cases, and the code is validated against the model. Where one agent drafted every translation, which each then says in its first line ([DR-252](252-a-guard-is-kept-beside-the-code.md)), their agreement shows only that one drafter read the items and the code the same way each time. Not checked: that no answer of a translation rests on which other values a set holds. |
| The declaration says what the rule is about: its effect shows what the rule protects, and its sets are as it states them. | In part. Each kept fault must be caught through the binding ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)). Not checked otherwise: every translation is written over the same declaration, so none can show what it leaves out. |
| A proof rests on nothing beyond the declaration's assumptions. | Spex's own check of the proof files, with TLC's parser. No other tool repeats it, and in trials such a check passed proofs it should have refused, for Lean and for TLA+ alike. |
| TLC and the proof system read a file alike. | Not checked. A translation and a proof file hold only printable ASCII characters, where the two are known to differ otherwise. |
| The proof system and its solvers are sound. | Not checked. Each is named with its version, the solvers as the proof system names them. |
| The order TLC is given at values outside the declared ones is the declared one. | Spex's sort, by the code that orders the declared values. TLC checks only that no value stands twice. |
| The module and the probes report every event, truly and in order. | In part. Each kept fault must be caught through them, and a sequence that is not whole makes the result Inconclusive. Not detected: an event that no probe wrote, and an effect read from the code's own label of a thing in place of the thing. |
| The tests reach the behavior that matters. | Not checked. The result says how much of the model the records reached. |

A result says nothing about events the binding cannot see.
It is a safety check: it finds a forbidden effect, and it cannot establish that something eventually happens.

### What remains Spex's own

Spex evaluates no TLA+ and answers none of the four questions.
It generates the declaration in TLA+, the statements and the files that put each question to a tool; it runs the tools and reads what they print; it checks the form of the proof files, that each sequence is whole and that each permitted case opens one, and a forbidden case one on a kept fault's copy; it turns each record into the model's terms; it sorts the values of an ordered set, numbers the different records, compares the fields a case compares and what TLC printed of a sequence under each translation, and follows TLC's table of the model's steps to say which steps the records reached; and it counts.
`spex verify --keep <folder>` leaves every generated file, the lines the tests wrote and the exact command of every run, so anyone can run each tool again without Spex.

### Later

| Addition | What it adds |
| --- | --- |
| Complete test suites generated from the model [[8]] | Sequences long enough to expose state the code keeps and the model lacks, complete under a stated bound on that state. |
| A prover of the code itself | A result about the code, for a language whose verifier can be trusted. |

A new engine qualifies only by catching a past or held-out defect that a real project's tests missed.

## Consequences

A translation must give the model for every legal event, not only where the rule applies, so its drafters must read what the code does at each event.
TLC's search needs a model with finitely many states at the declared values; the proof does not.
A proof has to be written again when a translation changes, which an agent does.
A guard whose records come from its module alone tries each step of the model once, so a fault that needs a longer sequence passes until the project's tests or a later suite reach it.
A guard whose binding has probes alone needs, for each permitted case, a test of the project whose sequence opens with it, and for each forbidden case a test whose sequence on a kept fault's copy opens with it.
A whole-number range is a field's type for records too, so it is declared wide enough for what the tests record.
The declaration in TLA+ assumes of the missing value only that it is in no set of values, so a proof cannot use that it is no truth value, number or set, nor that two sets share no value, though TLC finds each so: a rule that needs one of these says it another way, as that a field is a truth value, or its proof is not accepted.
One sequence is one run of TLC however long, so its memory grows with its length: a million records in one sequence need more than 2 GB.
Code whose events overlap in time can be guarded only where a probe can record them in the order they took effect.
Behavior that neither a module can drive nor a probe can see cannot be guarded.

## References

[1]: https://docs.tlapl.us/using:tlc:start "TLA+ — TLC Model Checker"
[2]: https://github.com/tlaplus/tlapm "TLA+ Foundation — The TLA+ Proof System"
[3]: https://github.com/tlaplus/CommunityModules "TLA+ — Community Modules"
[4]: https://arxiv.org/abs/2404.16075 "Cirstea et al. — Validating Traces of Distributed Programs Against TLA+ Specifications"
[5]: https://arxiv.org/abs/2610.32053 "Wang et al. — Are LLM-Generated Formal Specifications Faithful to Their Requirements?"
[6]: https://www.usenix.org/conference/nsdi25/presentation/howard "Howard et al. — Smart Casual Verification of the Confidential Consortium Framework"
[7]: https://github.com/microsoft/CCF/blob/main/lean/AGENT.md "Microsoft CCF — CCF Lean objectives"
[8]: https://arxiv.org/abs/2410.19405 "Vaandrager and Melse — New Fault Domains for Conformance Testing of Finite State Machines"
[9]: https://github.com/verse-lab/veil "Veil — A Multi-Modal Verifier for Transition Systems"
[10]: https://github.com/microsoft/CCF/blob/main/doc/architecture/verification.rst "Microsoft CCF — Formal Verification and Trace Validation"
