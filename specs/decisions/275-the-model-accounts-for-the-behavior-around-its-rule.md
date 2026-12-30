<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-275: The Model Accounts for the Behavior Around Its Rule

## Status

Accepted (2026-12-25); revised (2026-12-26).
Amends [DR-256](256-what-a-guard-models-and-observes.md), [DR-257](257-the-model-follows-the-code.md).
Amended by [DR-277](277-a-rule-names-the-outcome-to-protect.md).

## Context

A guard's model holds the steps and state its rule depends on ([DR-256](256-what-a-guard-models-and-observes.md)), read from the code ([DR-257](257-the-model-follows-the-code.md)).
Which operations and which moments that is, the boundary of the model, is chosen by the agent that drafts it.
Translations that agree, an accepted proof and caught faults all work inside that boundary.
A model drawn too narrowly proves the rule and misses the breach.

A replay of repaired Apache Fineract defects against the guards of their rules found this [[1]].
Of 13 defects that no guard's declaration could show, several lay inside the wording of their rule.
The model had left out a second writer, a change landing between an operation's read and its store, or a second record that a lookup could match.
One of them had been named when the rule was chosen and was lost before the guard was written.

An experiment redrafted those guards as far as the declaration and the driver plan, on the code as it stood before each fix [[1]].
A judge who saw only the draft said whether the finished guard would run into the defect.

| Given to the drafter | Three defects the guards had missed: yes | Yes or probably |
| --- | --- | --- |
| The skill's general method | 0 of 9 | 0 of 9 |
| The skill with the advice added to it after earlier misses | 1 of 9 | 1 of 9 |
| The general method and a description of the behavior around the rule, written from the code by a separate reader, with every entry to be accounted for | 4 of 9 | 6 of 9 |
| The same and a statement of what the code relies on | 4 of 9 | 6 of 9 |

The gain came from two of the three defects.
In both, the reader had listed a step or a record that all but one earlier draft had folded away, and the drafts that had the description kept it.

The third defect stayed missed in all twelve drafts.
One reader had written down most of what it needs: that the run reads before it takes the account, and what the database shows a read made after a wait.
The drafts placed those facts and lost the history, by treating the run as a transfer, the transfer as a deposit, and two deposits as waiting for one another.
A second reader, set to check each draft's accounting, changed several drafts and the judged outcome of one in six, to probably and through another caller.

The description also recorded a defect as behavior: one says the scheduled posting stores totals from its earlier reading, which is what the fix removed.
That is the right input to a model of the code and the wrong thing to make a requirement.

The verification work this project follows keeps one description of each component, drawn from the code and validated against it, and checks several properties against it [[2]] [[3]].
Spex has one small model for each rule and no standing description that the models of one component share.

## Decision

### A reader describes the behavior around the rule

- Before a guard's declaration is written, a reader that takes no part in the model describes the behavior around its rule, from the code and in product terms:
  - what the rule's subject holds;
  - every operation that reads or changes it, whoever starts the operation, with its reads and changes in their order;
  - how each operation identifies the records it uses;
  - which operations can be in progress together;
  - each mechanism and party the code relies on to keep the rule, with the source of its promise, including any applicable contract item ([DR-277](277-a-rule-names-the-outcome-to-protect.md)), the configuration it holds for, what it promises and what it does not cover.
- The reader is given the rule's item, the items it cites and the code, and says nowhere whether the code keeps the rule.
  Without subagents the lead writes the account in a pass of its own before the declaration and says so.
  It looks from what is held to every place that reaches it, and from everything that starts work to what that work reaches.
- This **account** says what the code does, right or wrong, and requires nothing.
  It is kept in a binding's folder ([DR-252](252-a-guard-is-kept-beside-the-code.md)), each entry under a reference of its own.
  A guard may use the account another binding keeps, naming it in its own review note.
- The account is a description to draft from.
  Nothing validates it, and the models drafted from it are validated each by its own guard.
- An entry becomes a spec item only where a person decides that it states intended behavior.
  The rule and the cases still come from the specs alone ([DR-257](257-the-model-follows-the-code.md)).
- Where a study of the code helped choose the rule ([DR-261](261-a-skill-proposes-the-rules-to-guard.md)), the lead may take its wording questions to the person before the account, but reads its implementation histories and possible faults only afterwards and says what became of each.
- An agent that brings a guard in step keeps the account in step too, a new operation on the subject included, goes again through each folding and place that rested on what changed, and names the other guards that use the account ([DR-258](258-a-guard-keeps-in-step-with-the-code.md), [DR-272](272-the-guard-skill-brings-a-guard-in-step.md)).

### Every entry has a place, and what stays open is said

- The lead places every entry of the account before the translations are drafted, in one of three ways.
  Entries placed alike for the same reason may be placed together.

  | Place | Meaning |
  | --- | --- |
  | In the model | what it distinguishes is kept |
  | Left out | the lead can show that nothing in it changes whether the rule applies, what the rule's clauses read or what a modeled step decides |
  | Open | it could change one of those and the model does not hold it |

- That a history is unlikely, large or beyond the driver is no reason to leave it out, and does not by itself make it matter.
- Open is the last place: for a history the lead could neither build nor rule out, or one the person, shown what keeping it costs, chose to leave.
  A driver that cannot reach a difference is no reason, and a difference whose history can be built stays in the model until the person has chosen, or is named as outstanding where an existing guard is strengthened in parts.
- A read is left out only once the lead has shown that it fixes nothing a later step rests on: what its unit of work is shown afterwards, a protection, a choice or the order of effects.
- An open entry leaves the rule and its cases as approved: the guard checks less than the rule says, and only a person changes what is promised ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
  It stands in for no approved case that fails, no unsettled meaning of the rule and no check Spex requires.
- Entries that each have a place can still leave a history open together.

### A shared operation forgets only what cannot matter

- Paths may share one modeled operation.
  What differs between their histories before it may be forgotten only where nothing that can follow, under the promises relied on, lets that difference change whether the rule applies or an outcome the rule tells apart.
- For each path folded into another, the lead follows the work that comes before the shared operation, work on other records in the same unit of work included, and tries to build what follows so that the difference shows.
- A difference that can show is kept together with the point at which it is settled: as a param or a state of the shared operation, or as an event of its own where another operation can come between that point and the operation.
  One that cannot is forgotten with what shows it, from the code and from a promise in the words of its entry.
  One the lead can settle neither way is open.
- A promise without a source, or not confirmed for the project's configuration, removes no difference.
- Sharing an operation is not sharing its evidence: a protection only one path can trip is exercised only on that path.
- The review note lists each entry's place, each folding with what is kept or what shows nothing is lost, each open entry or difference with the part of the rule it leaves unchecked, and each difference kept that the evidence does not yet show ([DR-256](256-what-a-guard-models-and-observes.md)).
- The differences the model keeps reach the Drafters through the declaration and the declared code, which the lead checks before the translations are drafted, and each translation after.
  The account and the review note stay out of the Drafters' inputs ([DR-257](257-the-model-follows-the-code.md), [DR-270](270-spex-gives-the-agents-what-it-derives.md)).

### A kept difference is validated

- Each difference the model keeps is reached by a step Spex drives or a sequence a probe records, with an observation that would differ if it were lost ([DR-256](256-what-a-guard-models-and-observes.md)).
- Where no approved case speaks of the history, the lead proposes a case from the rule to the person, also where the outcome is plain.
  An agent bringing a guard in step adds no case: the difference stays in the model, and the review note says that no approved case speaks of it yet ([DR-258](258-a-guard-keeps-in-step-with-the-code.md)).
- What storage or another party does is not shown by a stand-in for it: it runs on the real one, in the driver or in a probe, or the review note records it as not shown.
- Where the configurations a project supports differ in what the model takes from a mechanism, the evidence comes from each that behaves differently, or the review note names those not run.
- Where the code picks among alternatives the model allows, such as which of several matching records it takes, the model computes the pick the project's code makes and takes as an input the pick storage or another party makes.
  The driver makes the declared alternative happen or a probe observes the pick where the code uses it, and the effect is observed by another reading.
  Seeing one alternative shows that one alone, and running a sequence again does not show which ran.

### The search is broad and the model stays small

- The reader's search is not bounded by the size of a model: it describes every operation it finds on the subject.
- The model stays the smallest that tells a permitted execution from a breach ([DR-256](256-what-a-guard-models-and-observes.md)).
  The test above says what it may not forget, and the rule that each event, param and effect needs a case says what it may not add.
  A difference the test has it keep is no addition: it stays while the case proposed for it is not yet approved, and the review note says so.
- Where a difference it must keep makes the model or its validation too large to run on every change, the lead proposes a guard of its own for the behavior relied on, a narrower test with probes, or leaving it open.
  It never drops the difference without saying so, and never leaves it open by its own choice.

### What Spex checks

- Spex checks none of this.
  Describing the behavior, placing the entries and showing what a folding loses are the `guard` skill's, and `spex verify` judges the guard as before ([DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-272](272-the-guard-skill-brings-a-guard-in-step.md)).
- At the finish, the skill tells the person what the guard leaves open.

### An existing guard is strengthened in parts

- An existing guard is brought to this at its next revision.
  The lead compares the placed account with what the guard already holds before anything is rebuilt, and a model and evidence that hold a difference are kept.
- A revision may add some of the differences the account calls for and leave the others for a later one, where it keeps the approved cases and what the guard checked before, and models and validates what it adds.
  The review note names each difference left as outstanding, with the part of the rule it leaves unchecked.
- An outstanding difference is no difference left open.
  Nobody has chosen to leave it, the revision claims nothing about whether what remains is enough, and the skill tells the person that the guard has work outstanding.

### What a guard teaches about its rule goes into the spec

- What guarding a rule teaches about the rule itself is written as items.
  A requirement the rule's wording did not state becomes its wording, or an item of its own.
  A history that no case speaks of becomes a case of the guard item ([DR-256](256-what-a-guard-models-and-observes.md)): two operations that overlap, for instance, become a permitted case with both credits counted and a forbidden one with a credit left out.
  A person decides which requirements are meant.
  What the code does today is a reason to ask and no requirement by itself.
- A spec package carries that to another project as the items it already carries, linted, cited and approved like any other.
  A package holds nothing else for guards: no note, model, proof, driver, kept fault or record, and its format gives a guard no place.
- What is true of one implementation only stays in that project's account and review note: a mechanism, what it promises, where a difference arose.
  A project that guards a placed rule describes the behavior around it from its own code, as for any rule.
- An author passes on only what they require of every implementation.
  A hint that requires nothing has no place in a package.

## Consequences

- A guard is no longer drafted from one rule and the code alone.
  The account comes first, with one more reader where no binding keeps one that covers the rule.
- An account in a binding's folder is among the inputs of that binding's kept faults, so editing it has Spex try them again [[guards-75](../packages/guards.md#guards-75)].
  A guard of another binding that uses the account gets no such sign.
- The account is no law, so correcting a defect it describes breaks no requirement, and an agent may keep it in step without a person's approval of items.
- A reader can miss an operation, and nothing here finds what it missed.
- A person learns what a guard leaves open from the review note and at the finish, not from `spex verify`.
- Measured on five repaired defects of one project, drafts as far as the driver plan, each judged blind [[1]]:
  an operation whose read and store earlier drafts had folded into one step is kept apart in 4 of 4 drafts, 3 under the procedure's first wording and 1 under the present one, against 1 of 2 without the account;
  a lookup that can match another record's rows reaches the model in 4 of 6, 1 of 3 under the first wording and 3 of 3 under the present one, against 0 of 2, and the judge expected the planned evidence to show it in 2 of those 4, one "yes" and one "probably";
  a difference that depends on what storage shows a read made after a wait reaches the evidence of no draft, 9 with the account and 4 without.
  The declarations have a median of 5 events against 4, while reachable states, the time validation takes and the evidence to keep were not measured across those drafts.
  An account has 93 to 217 entries, about one more agent's work for a subject.
- One existing guard has been finished with it [[1]].
  Its lead, told of no defect, proposed the overlap that the earlier guard could not express.
  The finished guard reports a breach where the two repairs of that defect are undone on today's code, and passes on the code as it stands.
  It placed about 150 entries and proposed 21 cases, 2 of which were added, the other differences named as outstanding.
- The reader and the kept account stay the way the skill applies this decision for now.
  A guard whose model already holds its differences keeps its model.
- The 25 other guards of Spex and of that project were then reviewed against an account, with nothing they check changed [[1]].
  Of 93 claims that the code can break a rule, each run and then challenged by a second worker, 30 stand, 44 depend on how the rule is read, 17 are weaker than claimed and 2 do not stand.
  No review without an account was made for comparison.
  The reader, the lead's comparison and the writing took about 360,000 tokens for a guard on average, with GPT-6.3 Astra at Medium effort.
- What an account costs to keep in step is not known.
- What an account does not lead an agent to see, the rule's wording or a person's case can still name.
  In an earlier round on the defect that no draft reached with the account, 12 of 12 drafts given a rule that states the property could express the overlap, 3 of them given that rule alone, against 0 of 3 given the rule as first written [[1]].
  That rule was written knowing the defect, no guard was finished from those drafts, and no round compares items with prose notes.
- A project that takes up a changed guard item brings its guard in agreement with the new cases: fresh translations, proofs and approval, and a kept fault for a new forbidden case.
  Code that fails a case keeps the guard from passing, and only an effect the rule forbids shows the rule broken [[guards-23](../packages/guards.md#guards-23)].
- Knowledge that requires nothing no longer reaches other projects: why a tempting check does not settle a history, what would make the history harmless, and which settings were never run.
  Prose notes in a package carried it, and on that one defect 3 of 3 drafts with the note would probably run into the defect, by a blind judge's reading, against 0 of 3 without it [[1]].
  They are withdrawn because they bind no one and Spex can check nothing they say.

## References

[1]: https://github.com/sublang-ai/fineract/blob/develop/docs/guard-selection/boundary.md "Which behavior must go into the model: an experiment on five repaired defects"
[2]: https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3 "Bornholt et al. — Using Lightweight Formal Methods to Validate a Key-Value Storage Node in Amazon S3"
[3]: https://www.usenix.org/conference/nsdi25/presentation/howard "Howard et al. — Smart Casual Verification of the Confidential Consortium Framework"
