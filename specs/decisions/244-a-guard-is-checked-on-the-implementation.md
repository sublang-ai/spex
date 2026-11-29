<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-244: A Guard Proves Its Rule on a Model and Tests the Code Against It

## Status

Accepted (2026-11-25); revised (2026-11-29).
Amended by [DR-252](252-a-guard-is-kept-beside-the-code.md).

## Context

A guard proves its rule on a model and tests the real code against that model ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)).
That needs the items in a form a tool can check and a way to see what the code did; a wrong translation or a probe that misreports would leave every check green.

Spex has no checking engine of its own.
It rests on TLA+ and three of its tools: the model checker TLC [[1]], the TLA+ proof system [[2]] and the community modules [[3]].

| Need | Tool | Why this one |
| --- | --- | --- |
| Find what is wrong, fast | TLC | It searches every state of the model at the declared values and, run breadth-first with one worker, prints the shortest sequence to an error. A failed proof prints none. |
| Hold for any values | The proof system | TLC covers only the values declared, and an error can need one more. |
| Match what the code did | TLC with the community modules | It reads recorded events from a file and judges each with the model's own text [[4]]. |

Trials on the first guard gave the reasons in numbers.

- The proof system proved the rule for any packages in about 55 lines, and the agreement of two translations in about as many, with the translations unchanged.
- TLC, started once, judged one million recorded events in 20 to 25 seconds and flagged exactly the wrong ones.
- Records with package names outside the declared three showed the code ordering names differently from the model, which three names could not show, so a record may hold any values.
- A fault that needed three installs passed one try of each step of the model, so code state the model lacks needs longer sequences.

Considered and declined:

- proving the code itself: few languages have a model and a verifier to rely on ([DR-243](243-guards-protect-critical-behavior-on-every-change.md));
- Lean in place of TLA+: its kernel checks proofs with less to trust, but it has no counterexample search like TLC's, its unpacked toolchain is 3.1 GB, the Spex code needed to confirm that a Lean file proves the intended statement was fooled four ways in a trial, and its compiled checker took 25 seconds for the same million records, no faster than TLC;
- a checker written by hand in the code's language: it would be a second writing of the rule that nothing checks;
- recording in production: a guard is a test, and a running system should carry none of its cost or risk;
- a search or an expression language of Spex's own: they have no record others can trust;
- a language of ours compiled to TLA+: a reader would have to trust the compiler, where every judgement on TLA+ itself is made on text a specialist can read and run with the standard tools.

## Decision

This record decides how Spex checks a guard, whose results and pass rule are those of [DR-243](243-guards-protect-critical-behavior-on-every-change.md).

### The binding connects Spex to the code

A **binding** connects Spex to the code.
Its **declaration** lists each **event**, the event's **params**, which are the values it happens with, and its **effect**, which is what is observed afterwards.
It gives every param and effect a set of values, lists a few of each as the **declared values**, and says how a set is ordered where the items order it.
The binding sees the code in two ways.

| Part | What it does | Used where |
| --- | --- | --- |
| The **module** | Causes each event on the real code through an interface the project already has, and reports the effect. | The behavior can be driven from outside. |
| A **probe** | Reports each event as it happens while the project's own tests run. | The behavior cannot be driven alone, as in a system with many dependencies. |

A **step** is one event with its params and an effect, as a case states it or the model gives it.
A **record** is one event as it happened on the code: the event, its params and its effect.
A **sequence** is records in order from a fresh start.
One binding serves every guard on its interface.

### A translation is a TLA+ file

A **translation** is the guard's items written in TLA+, one file.
It is written over the **declaration in TLA+**, which Spex generates from the binding's declaration with every set of values as a parameter.
It defines seven operators with fixed names.

| Operator | Says |
| --- | --- |
| `Start` | the model's starting state |
| `Legal(s, e)` | the event `e` can happen in state `s` at all |
| `Effect(s, e)` | the one effect the items require `e` to give in `s` |
| `After(s, e)` | the state after it |
| `When(e)`, `While(s, e)`, `Shall(s, e, f)` | the rule, clause by clause as its GEARS item reads |

The first four are the **model**: what the items say each event gives.
The last three are the rule.
For any step a translation answers four questions: is the event **legal**, what is **the model's effect**, does the rule **apply** (`When` and `While` hold), and is an effect **forbidden** (the rule applies and `Shall` is false of it).

A translation loads only the declaration in TLA+ and the standard files that come with TLC.
It declares no constant or variable, assumes nothing, and makes no choice that depends on a tool's internal order.
Above each branch its drafter names the item the branch translates, so the model maps to items as the rule's three operators map to the rule.

### TLC finds what is wrong, at the declared values

Before any proof, TLC checks three things without the code, and each failure comes with the shortest sequence that shows it.

1. **The cases.** Every translation must allow each permitted case and forbid each forbidden case, and the rule must apply in some permitted case.
2. **The translations against each other.** Two or more are drafted independently, before their drafters see the code, since a specification drafted beside faulty code can follow the fault and still pass [[5]]. TLC runs them side by side, and at every step they must give the same four answers.
3. **The model against the rule.** In every state the model reaches, the model's effect must not be one the rule forbids. A sequence TLC finds is the result **Conflict in the items**.

Where translations differ, TLC's shortest sequence to the difference is the **distinguishing sequence**.
Spex prints it with the one question its last step puts and each translation's answer.
A person answers the question.
Where a case can show the answer, the answer becomes a case; where none can, the item is reworded to say it.
Either way all the translations are drafted again by fresh drafters, and no translation is edited to agree.

### The proof holds for any values

The proof system then checks two statements, for any values and not only the declared ones.

- In every state the model reaches, for every legal event at which the rule applies, the rule holds of the model's effect.
- Every other translation gives the same four answers as the first, at every step.

Spex writes the statements, so no proof can prove something weaker.
An agent writes the proofs, which are text nobody has to trust: the proof system checks them on every run.
The proof system accepts the answers of its solvers without checking them again, so it asks for more trust than a prover with a small kernel.

### The code is tested, in tests alone

Records come from two sources, and never from production.

- **The module.** Spex causes each permitted case's steps and every step of the model, each reached by a shortest sequence from a fresh start. A case that does not go as stated is the result **Case failed**.
- **The probes.** The project's own tests run with the probes on.

No tool generates tests from the code: what the project's tests reach is theirs to decide, and the result says how much of the model the records reached.

A probe follows three rules [[6]] [[7]].

1. The model never changes to suit a probe.
2. A probe sits where the code completes one event and only records it: it changes nothing the code does, and the model, not the probe, says what should have happened.
3. A sequence with a record missing or incomplete makes the result Inconclusive, never a guess.

An agent writes the probes from the declaration, at the least cost that can see each event: around a boundary the code already has, else from logs it already writes, else as a line in the code that is compiled only into tests.
A person approves them with the binding.

### The model is the checker

TLC reads the records from their file in one run and walks each sequence through the first translation.
Nobody writes a checker: the judgement is the translation's own text.

| TLC says of a record | Result |
| --- | --- |
| Its effect is one the rule forbids | **Violated on the code** |
| Its event is not legal, or its effect is not the model's, with the rule not broken | **Code differs from the model** |
| Its effect is the model's | The record is matched |

A record may hold any values, not only the declared ones.
The order of a value outside them comes from the declaration, never from what the code reports.
The same test runs on a copy of the code with each kept fault, and the fault is caught only where a record's effect is one the rule forbids.

### What a result assumes

A result rests on what follows, and it is printed with them.

| Assumption | How it is held |
| --- | --- |
| The translation says what the items say. | Every translation fits the cases, two or more drafted independently agree, and a person approves the cases. |
| The proof system and its solvers are sound. | Not checked. Each is named with its version. |
| The module and the probes report truly. | Each kept fault must be caught through them, and a sequence with a record missing makes the result Inconclusive. |
| The tests reach the behavior that matters. | Not checked. The result says how much of the model the records reached. |

A result says nothing about events the binding cannot see.
It is a safety check: it finds a forbidden effect, and it cannot establish that something eventually happens.

### What remains Spex's own

Spex evaluates no TLA+ and answers none of the four questions.
It generates the declaration in TLA+, the statements and the files that put each question to a tool; it runs the tools and reads what they print; it turns each record into the model's terms; and it counts.
`spex verify --keep <folder>` leaves every generated file and the exact command of every run, so anyone can run each tool again without Spex.

### Later

| Addition | What it adds |
| --- | --- |
| Complete test suites generated from the model [[8]] | Sequences long enough to expose state the code keeps and the model lacks, complete under a stated bound on that state. |
| A prover of the code itself | A result about the code, for a language whose verifier can be trusted. |

A new engine qualifies only by catching a past or held-out defect that a real project's tests missed.

## Consequences

A translation must give the model for every legal event, not only where the rule applies, so the items must say what each event gives.
TLC's search needs a model with finitely many states at the declared values; the proof does not.
A proof has to be written again when a translation changes, which an agent does.
A guard whose records come from its module alone tries each step of the model once, so a fault that needs a longer sequence passes until the project's tests or a later suite reach it.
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
