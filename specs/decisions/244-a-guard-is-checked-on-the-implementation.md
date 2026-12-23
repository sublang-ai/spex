<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-244: A Guard Proves Its Rule on a Model and Validates the Code Against It

## Status

Accepted (2026-11-25); revised (2026-12-23).
Amended by [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-256](256-what-a-guard-models-and-observes.md), [DR-257](257-the-model-follows-the-code.md), [DR-268](268-a-program-reads-a-guards-report-as-data.md).

## Context

The method behind [DR-243](243-guards-protect-critical-behavior-on-every-change.md) needs a checkable reading of the rule and code and a way to observe what the code actually did.
An inaccurate probe or a wrong translation can leave every check apparently successful.
A model drawn from code may even follow a defect [[5]].

The model checker TLC [[1]] can show a shortest sequence to a breach, but a defect can require one more value than TLC searches.
The TLA+ proof system [[2]] can prove the rule and agreement for arbitrary values on the translations TLC checks.
TLC can judge records against the model itself [[4]], avoiding an unchecked second writing of the rule in the project's language.

Few languages have a dependable model of execution and a verifier to prove the code itself ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)).
Lean's small kernel requires less trust, but Lean lacks a model checker of its own, has a large toolchain and showed no speed advantage over TLC for checking records supplied with model state.
This comparison did not evaluate Veil [[9]].
The community modules' JSON reader [[3]] needed a Spex class inside the judging process in trials with the pinned TLC, preventing independent replay with TLC alone.
It used more memory than bounded runs of generated text and still required rewriting the records because the reader rejects JSON `null` and reads lists where the model expects sets.

## Decision

Use TLC and the TLA+ proof system so a specialist can read and run the same text without trusting a Spex language, compiler or search.
A new expression language or search would have no track record to rely on.
Follow [DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md) for which checks to run and [DR-243](243-guards-protect-critical-behavior-on-every-change.md) for results and passing.
Spex generates the inputs, runs the tools and reads their answers [[guards-17](../packages/guards.md#guards-17)].
Spex evaluates no TLA+, answers none of the model or rule questions and proves nothing itself.

### The binding and translations

Have all guards on a given project interface share one **binding** to the code through a **module** that drives it, **probes** that record the project's tests, or both ([DR-256](256-what-a-guard-models-and-observes.md)).
Its **declaration** lists each event ([DR-257](257-the-model-follows-the-code.md)), names the types of its inputs (**params**) and observed **effect** fields and gives each named set sample **declared values** and an order where the items require one.
A **step** combines an event, its params and an effect.
A **record** is an observed step and a **sequence** consists of records in order from a fresh start.

A **translation** is one TLA+ file defining the model (`Start`, `Legal`, `Effect`, `After`) and the rule (`When`, `While`, `Shall`) over the declaration Spex generates with each named set a parameter [[guards-7](../packages/guards.md#guards-7)].
Above each branch, name the item or code step it translates so a reader can follow the correspondence.
Load only the declaration and the permitted standard modules for numbers, finite sets and sequences [[guards-6](../packages/guards.md#guards-6)].
Declare no constants or variables, assume nothing, state no theorem and never rely on a tool's internal order to choose a value.
Restrict translations and proof files to printable ASCII and line ends because TLC's parser counts characters and the proof system counts bytes, so even a comment can change how they group conjuncts.

### Searching the declared values

For a fresh model check, use TLC at the declared values before proof or validation, with finitely many reachable states.
Each translation must allow every permitted case, with every step legal, no effect forbidden, every stated field matching and the rule applying somewhere in at least one permitted case.
It must allow the steps before each forbidden case's last, find the last event legal with the rule applying and forbid every declared effect matching its stated fields there [[guards-20](../packages/guards.md#guards-20)].

With multiple translations, run them side by side, each in its own state after the same events.
For each event at every combination of states reached together, compare legality.
For a legal event also compare the model's effect, whether the rule applies (`When` and `While`) and, for every declared effect, whether it is forbidden (the rule applies and `Shall` is false).
Check that the first translation in name order gives a declared effect the rule allows at every reachable state and legal event.
On a fresh check proceed to validation if all these checks complete successfully and the rule applies at some step of the model, and also where the model breaks the rule or a case is not as marked, as [DR-243](243-guards-protect-critical-behavior-on-every-change.md) decides.
Breadth-first search with one worker gives a shortest sequence to a model breach or disagreement.
For a disagreement, show the one question at the end of this **distinguishing sequence** and each translation's answer.
Read either kind of sequence as [DR-257](257-the-model-follows-the-code.md) directs.

### Proving the statements

Check the proofs last, after validation and the kept faults, and only where the searches above succeeded.
Skip them where the code broke the rule, differed from the model or failed a case, because the model may then change and a proof of a model the code refutes says nothing of the code.
A binding that failed or a timeout is no such evidence, so check them then.
With `--full`, or where a run that checks the proofs finds the model as the check record held it, check them whatever the code did, so that no run costs the check record proofs that still hold.

Spex states for each translation that the rule holds of the model's effect wherever it applies at a legal event in any reachable state, without the search's finiteness limit.
For each translation after the first, it also requires the same four answers as the first in every pair of states reached by the same events legal in both [[guards-44](../packages/guards.md#guards-44)].
Both statements must hold for any values under the declaration's assumptions alone, including a strict total order where declared.
`Missing` lies outside each named set, but a proof cannot assume that it differs from all truth values, numbers and sets or that named sets are disjoint.
A rule needing such a distinction must express it another way or the proof cannot be accepted.
Neither statement proves that the model's effect belongs to the declared type.
Beyond the search an effect outside the type cannot match a record.
The observed effect then gives a violation if forbidden, otherwise a difference if comparable.
If TLC needs a comparison it cannot make, the guard cannot be checked.

A statement alone leaves its premises open and the proof system does not report what a proof used.
An added axiom, an unproved theorem or a redefined name can make a false statement appear proved.
Require one proof module per translation extending its generated statements and loading only those statements, the declaration, translations and standard modules [[guards-45](../packages/guards.md#guards-45)].
Allow only definitions of fresh names and theorems or lemmas with proofs.
Never allow prover instructions in comments, since the proof system reads them and TLC's parser does not.
Also use TLC's parser because it rejects repeated definitions the proof system can miss.
Accept proofs only if the proof system proves the generated statements from the designated theorems, every obligation is proved and no proof is missing or omitted [[guards-46](../packages/guards.md#guards-46)].

Unaccepted proofs alone leave the result inconclusive but do not prevent validation.
A failed obligation alone supplies no distinguishing sequence and can reflect a false statement at unsearched values or a missing proof step ([DR-252](252-a-guard-is-kept-beside-the-code.md)).

### Recording tests

Run nothing of a guard in production because running systems should bear none of its cost or risk.
The project chooses its tests, and no guard tool generates them from the code.
Where the binding has a module, Spex drives each case from a fresh start, then tries each model step once after a shortest sequence from a fresh start to its state [[guards-22](../packages/guards.md#guards-22)].
Where probes are used, record each event at completion in the project's tests, never changing behavior, predicting the outcome or adapting the model to the probe [[6]] [[7]].
Have the agent write probes from the declaration at the least cost that captures each event.
Wrap an existing boundary if possible, otherwise use existing logs or, failing that, add instrumentation under [DR-252](252-a-guard-is-kept-beside-the-code.md).
Spex controls each module sequence, but probes must mark the fresh start, every record and the end with sequence and place so concurrent tests can share a file and even a lost last record leaves a gap.
A probe sequence is whole only with a valid start and end and exactly one readable record at every place between.
An incomplete sequence gives cause for an inconclusive result.
Never guess a missing record.
Judge only the intact prefix from a valid start so any violation there stands [[guards-52](../packages/guards.md#guards-52)].

### Judging the records

Encode each distinct record once per TLC run as TLA+ text and each sequence as a list of record numbers [[guards-54](../packages/guards.md#guards-54)].
Use only the translation and standard modules so TLC as released can repeat the judgment.
Bound both total and distinct records per run to limit memory, never splitting a sequence even if it needs a larger run to itself.
Probes may record values beyond the declared samples because even an ordering fault can require another name.
Keep strings in value sets to printable ASCII without backticks, which can make TLC read past a closing quote.
Declare whole-number ranges wide enough for every observation because they also bound the records.
Use the same declared and additional values of that copy in every run so the division into runs cannot affect a verdict.
TLA+ lacks string ordering, so Spex sorts each ordered set by the declaration, never by what a recorded effect says came first.
TLC uses each value's position in that list.
TLC checks that the list has no duplicates and excludes `Missing`, but fidelity to the declared order rests on Spex's sort.
Treat sets as types and derive participation from events in model state.
A translation must give the same answers regardless of what other values another test adds to a set.

Walk each sequence through the first translation from its starting state.
An illegal event is a difference, never a violation, because the rule speaks only of legal events.
For a legal event TLC checks first for a forbidden effect, then for a difference from the model, otherwise matching the record.
Spex checks the fields a case compares but never itself compares an observed effect with the model's effect.
Count all records after the first unmatched one as unjudged because the model can no longer say where the code is.
Spex follows the matched records through TLC's table to count steps reached, counting matches beyond the search separately.

When a copy's records contain a value outside the search, unless accepted proofs come from the check record, have all other translations judge every sequence the first judged on that copy.
All sequences on that copy share the extended sets, beyond the comparison at declared values.
A violation, difference or caught fault stands only where all judges agree on the matched length and verdict, lest name order decide it.
For the first disputed sequence reported, show where the translations part, the observed effect and each available answer [[guards-61](../packages/guards.md#guards-61)].
Identify counts as the first translation's where any verdict, matched length or number of rule applications differs or another translation left a sequence unjudged.

### Comparing and reproducing cases

Every permitted case must be seen on the code because the person approved it ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
Where a module is present, compare each case on the unmodified copy against the sequence the module drove for it.
With probes alone, compare every test sequence opening with a permitted case's events and params before any gap.
With probes alone an unseen permitted case gives cause for an inconclusive result.
Seek forbidden cases in the tests of the unmodified copy too, with or without a module, only to name a case the code itself carries out [[guards-71](../packages/guards.md#guards-71)].
Never fail a case or require an opening there, because the same test command can take different steps on a fault's copy.
Compare every stated effect field except at the last step of a forbidden case, which TLC judges like any record.
The first mismatch in a compared field in a sequence fails the case and suppresses a mere effect difference at that record, even in another field, but never a violation.
Otherwise the model's agreement with the stated fields would cause a difference to hide every such failure.

Validation requires a successful binding run, every model step reached through the module where present, whole sequences with every record matching, the rule applying at least once and successful case comparisons [[guards-23](../packages/guards.md#guards-23)].

Apply the copy and test status rules of [DR-252](252-a-guard-is-kept-beside-the-code.md) to each kept fault.
Only a violation the unmodified copy did not also give catches the fault, never a failed case or a mere difference [[guards-24](../packages/guards.md#guards-24)].
Otherwise a breach already in the code would make even an unrelated fault look caught.
Treat two violations as the same where every event, param and observed effect matches from the fresh start through the forbidden record.
An inapplicable patch or one changing nothing leaves the fault uncaught.
A fault can **reproduce** a forbidden case through the module sequence for that case or any probe sequence on that copy opening with its events and params, even with both sources [[guards-71](../packages/guards.md#guards-71)].
Credit no fault for a case the unmodified copy takes to its forbidden effect, and name that case in the report with its first sequence there.
Every stated field must match at every step including the last, and every judging translation must find the last effect forbidden there [[guards-72](../packages/guards.md#guards-72)].

### What the result assumes

Cases, agreement, approval and validation test the fidelity of the readings only in part ([DR-257](257-the-model-follows-the-code.md)).
No tool checks independence from other values in the same sets, and comparing translations with a shared declaration cannot expose what that declaration omits.
Kept faults test the declaration and observations only in part.
Sequence checks cannot establish that every event was observed truly and in order [[10]], or detect reliance on the code's label in place of the fact it names.
Spex reports reliance on its ordering beyond the search only for bindings with probes and a declared order.
Spex alone checks the proof basis with TLC's parser, and such checks have admitted unsound proofs in both Lean and TLA+.
No tool checks that both parsers read a file alike.
The proof system trusts its solvers without independent checking, requiring more trust than a small kernel.
When the proof system is found, report its version and the solvers as it names them [[guards-26](../packages/guards.md#guards-26)].

### Extending and repeating checks

Admit a new engine only if it catches a past or held-out defect missed by a real project's tests.
With `spex verify --output <folder>` preserve each run's files and exact tool commands, plus the recorded lines, for replay without Spex, with the guard's report as data [[guards-41](../packages/guards.md#guards-41)].

## Consequences

These checks address safety, cannot establish eventual behavior and say nothing about events the binding cannot see.
The checks cannot establish that the project's tests reach what matters.
Trying each model step once can miss faults needing longer sequences, and complete suites generated from the model [[8]] would require a bound on the extra state the code keeps.
A single long sequence can still exhaust memory.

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
