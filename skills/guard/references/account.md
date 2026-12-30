<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# The account of the behavior around the rule

The **account** describes, in product terms, what the code does around what the rule speaks of.
A separate Reader writes it from the code before you write the declaration.
It says what the code does, right or wrong, and requires nothing. An entry becomes a spec item only where the person decides that it states intended behavior.
It is a description to draft from. Nothing validates it, so check an entry against the code before you rest on it.

## Its form

The account is `guards/bindings/<binding>/account.md`. `spex` does not read it.
Each **entry** has a reference, which is never given to anything else, and is of one of five kinds: **Held** (`H1` and on), a kind of record or value; **Operations** (`O1`), what an operation reads and changes; **Identification** (`I1`), how an operation finds a record; **Together** (`T1`), which operations can be in progress at once; or **Relied on** (`R1`), a mechanism or party the code relies on. It ends with where each entry was read and what the Reader could not follow.

## Reuse one or have it written

Look among `guards/bindings/*/account.md` for one that covers what the rule speaks of. Where it is another binding's, name its path in your review note and make no copy.
Where the code it describes has changed, [keep it in step](#keep-it-in-step) first.
Where there is none, or it lacks something the rule speaks of, have a Reader write or extend it. Copy [reader-prompt.md](reader-prompt.md), without opening it, into a folder of its own outside the project, and send one fresh subagent this message and nothing else:

```text
Read <copy>/reader-prompt.md in full and do what it says.
Project: <the project's root>
Account: <the account's path>, new
Rule, with the items it cites:
<the whole text of each, from its heading>
```

For an account to extend, write `extend it` in place of `new`. Give a Reader no case, declaration, guard file, review note or study of candidate rules, and no word of what you expect.
Then read the code yourself, and have the Reader correct an entry the code contradicts before you place it. Continue the Reader, or send a fresh one the message, naming the entry and where in the code to read again, never what it should say.

If a candidate study helped you choose the rule, only the wording questions and illustrative cases in **Specs to settle** may come before the account. Read the study's implementation histories and possible faults for this rule only after the account is written or checked for reuse. Say in the review note what became of each history and each fault it names.

## Place every entry

Give every entry one of three places. Entries that get the same place for the same reason can share a line.

- **In the model**, with what it distinguishes kept.
- **Left out**, because you can show that nothing in it changes whether the rule applies, what the rule's clauses read or what a modeled step decides.
- **Open**: it could change one of those and the model does not hold it. Say what part of the rule the guard then leaves unchecked.

That a history is unlikely, large or beyond the driver is no reason to leave it out, and does not by itself make it matter: what decides is whether it can change one of the three.
Open is the last place and never a convenience. Use it only where you could neither build the history nor rule it out, or where the person, shown what keeping it costs, chose to leave it. That the driver you have in mind cannot reach a difference is no reason: keep it in the model, choose the evidence afterwards, and record a difference the evidence does not show [as that](#record-it-in-the-review-note). A history you can build stays in the model until the person answers.
Entries can each have a place and still leave a history open together. Place the histories they make in combination, as below.

- **Held.** What the rule speaks of, or what decides a modeled step, is in the state, a param or an effect field.
- **Operations.** One that changes what the rule speaks of, or what a modeled step reads, is in the model however it is started. A read is left out only once you have shown that it fixes nothing a later step rests on: what its unit of work is shown afterwards, a protection it takes, a choice it makes, or the order in which effects can land.
- **Identification.** The param is the key or the request the operation is given, never the record meant. Declare the alternatives a lookup can meet that change a decision the rule depends on, such as none, the one meant or another that also matches, and no others. Where the project's code chooses among them, the model computes the choice. Where storage or another party chooses, the choice is an input with the limits it really has.
- **Together.** Where two modeled operations can be in progress together and one changes what the other reads or changes, keep their steps as separate events that name their call. Model one after the other only where the code or a Relied on entry keeps them apart.
- **Relied on.** Name the applicable contract item, other source or lack of one in the review note. Check the preconditions on each path. Take only what the source guarantees there. A promise with no source, or one not confirmed for the version, configuration or path, removes no distinction. Keep each outside outcome that changes a decision the rule depends on, with a param value or separate events so that calls can interleave. Atomic replacement alone leaves another writer free to act between a read and the replacement.

The model stays the smallest that tells a permitted outcome from a breach, and each event, param and effect field still needs a case: an approved one or, for a difference an entry has you keep, the one you [propose](#validate-each-difference-kept), until the person approves it.

An open entry is a limit of the guard that you tell the person. It never stands in for an approved case that fails, a meaning of the rule that is unsettled or a check Spex requires: those are settled as the skill says before the guard is finished.

## What a shared operation may forget

Two paths may share one modeled operation. What differs between their histories before it may be forgotten only where nothing that can follow, under the promises relied on, lets that difference change whether the rule applies or an outcome the rule tells apart.

For each path you fold into another:

1. Follow the work that comes before the shared operation on that path: what it reads, takes or decides first, work on other records in the same unit of work included.
2. Try to build what follows so that the difference shows: another operation finishing in between, a later read, a later lookup, the order two effects land in.
3. Where you can build it, keep the difference and the point at which it is settled. A param or a state of the shared operation serves where nothing can come between that point and the operation. Where another operation can, the point is an event of its own.
4. Where you cannot, say what shows that none exists, from the code and from a Relied on entry in its words.
5. Where you can do neither, the difference is open.

Where one path stands for a second and the second for a third, compare the first with the third.
Sharing an operation is not sharing its evidence: a check that only one path can trip is exercised only on that path.

The differences you keep reach the Drafters through the declaration and the declared code. Before Step 3, check that those show each one, and after it that each translation holds it. Where one does not, the declaration did not convey it: correct the declaration as Step 4 says for a question about the code, and have the translations drafted again.

## Record it in the review note

As you place the entries, before the translations are drafted, write under the guard's name in `review.md`:

| Record | Example |
| --- | --- |
| Each entry's place | `O3`: events `cancel_read` and `cancel_store` |
| or why it is left out | `O7` to `O9`: change nothing the rule or a modeled step reads |
| Each path folded into another, with what is kept or what shows nothing is lost | `O4` shares `pay` with `O2`; event `pay_look` is the call's first read of the order, since another payment can finish between it and the lock (`<file>:<line>`) |
| Each open entry or difference | Payments from two queues are not told apart: the rule is unchecked where both pay one order |
| Each difference kept that the evidence does not yet show, or that no approved case speaks of | `pay_look` before a rival payment: modeled, and run only on the test database |

## Validate each difference kept

- Each difference the model keeps is reached by a step Spex drives or a sequence a probe records, with an observation that would differ if it were lost.
- Where an approved case already speaks of the history, that evidence is enough. Where none does, propose a case from the rule to the person as in Step 1, also where the outcome is plain. Bringing a guard in step, you cannot add one: the difference stays in the model, which says what the code does, and the note records that no approved case speaks of it yet.
- Where the configurations the project supports differ in what the model takes from a mechanism, take the evidence from each that behaves differently, or name those not run in the note.
- What storage or another party does, such as which matching row a query returns or what a read is shown after a wait, is not shown by a stand-in for that party. Run it on the real one, in the driver or in a probe, or record the difference as not shown. A run you make by hand, outside what `spex verify` repeats, shows it for that day alone: record in the note what ran, on which versions and what it showed, and that no later check repeats it.
- Where the code picks among alternatives the model allows, such as which of several matching records it takes, the driver makes the declared alternative happen or a probe observes the pick where the code uses it, and the effect is observed by another reading. Seeing one alternative shows that one alone, and running a sequence again does not show which ran.

## When it is too large to run on every change

Where a difference you must keep makes the model or its validation too large for that, show the person the cost and propose a guard of its own for the behavior relied on, a narrower test with probes, or leaving it open.
Never drop it without saying so, and never leave it open by your own choice.

## Strengthen an existing guard in parts

Revising a guard that already passes, compare the placed entries with what the guard holds before you rebuild anything. Where its model and its evidence already hold a difference, keep them. Where only the evidence falls short, strengthen the driver or the probes and keep the translations and proofs.
You may add some of the differences the account calls for and leave the others for a later revision, where you keep the approved cases and everything the guard checked before.
Under `Outstanding` in the review note, name each difference you leave with the part of the rule it leaves unchecked.
Outstanding is not open: nobody chose to leave it. Claim nothing about whether what remains is enough, and tell the person at the finish that the guard has work outstanding.

## Keep it in step

When the code changes, when the rule's reach changes, and when you resume a guard:

- Correct the entries the change touches and add one for each new operation on the subject. Where you write them yourself, first read [reader-prompt.md](reader-prompt.md), then look from what is held and from what starts work, as the Reader does. Where the change is wide, have a Reader extend the account.
- Place each new or changed entry.
- Go again through each folding and each place that rested on what changed, also where the entries it names read as before: a new writer or a changed configuration can undo the reason two unchanged paths shared an operation.
- Check that the evidence still reaches each difference kept.

Name to the person the other guards whose review notes name this account, since Spex does not tell them it changed, and go through these steps for each of those you maintain. Editing the account has Spex try the kept faults of its own binding's guards again.
A guard without an account gets one at its next revision.
