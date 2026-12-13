---
name: guard-candidates
description: Finds the n rules of a project's specs that are most valuable and critical to protect with a guard and are not guarded yet (n is 10 unless the user says otherwise). Reads every behavior item under specs/, leaves out what a guard already checks, weighs each remaining requirement by what is lost if it silently breaks, by how likely tests and review miss the break, and by how well a small model and the real code fit a guard, then spreads the choice over the project's kinds of harm and reports each rule with its defense, a model sketch and a fault to keep, with alternates and exclusions. Use when the user asks which rules to guard, what to protect with formal verification or spex verify, or where to start with guards in a project that has a specs/ tree. Not for drafting a guard, which is the guard skill.
license: Apache-2.0
compatibility: Needs a project with a specs/ tree of spec packages (behavior items and test items) and read access to its code. Independent readers need an agent that can run subagents; without them the lead reads in separate passes.
metadata:
  author: sublang-ai
  version: "1.0.0"
---

<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guard candidates

Find the n rules most worth a guard: the requirements of the project's specs whose silent breaking would cost the most, that tests and review are least likely to catch, and that a guard can actually check.

A **guard** checks one **rule**, a single behavior requirement of the specs, on every change: the rule is proved on a small model of events and their effects, and the project's real code is tested against that model, with a small defect kept as a **fault** the guard must catch.
A guard is expensive to draft and to approve, so a project guards a few rules; this skill chooses them.

## Input

`n`, the number of rules to return; 10 where none is given.

## Workflow

Change no file of the project. Read; do not run the project's tests.

### Step 1: Learn what a guard is here and what is guarded

Read `specs/map.md`, then the decision records and the spec package that define guards (search `specs/decisions/` and `specs/packages/` for "guard"), and one existing guard under `guards/` where there is one.
Note what this project's guard can observe: what a binding drives or records, and what a model must expose.

List every rule already guarded: each folder under `guards/` is named by its guard item, a test item whose text cites the rule it checks; read that item in its spec file and take the rule's ID.
These rules are out. A rule that only restates a guarded one is out with it.

### Step 2: Read every behavior item

Read every item of the behavior sections of every package under `specs/packages/`, in full, the long packages included: the strongest candidates often sit deep in the longest file.
With subagents, give each a share of the packages (split a package of more than about a thousand lines), this skill's Step 3 and Step 4 as its instructions, and ask for its ten strongest candidates with scores, not padded.
Do not leave out the package that specifies the project's own checking or verification tool, if it has one: its rules count like any others.

For each item, find the **single requirements** in it: an item often holds several, in bullets or table rows, and the one worth a guard is usually one bullet, split out. Name a candidate by its item ID and the requirement.
Where two items in different packages state the same requirement, it is one candidate, cited by both.
A candidate is one requirement and no more: do not fold a second requirement into a candidate because it concerns the same thing. What a request carries and where a request is sent, what is sent and what is stored, which source is asked and what is accepted from it, whether an act is allowed and whether it still applies when it lands, are separate candidates, each to be weighed alone.
Cite under a candidate only items that state that same requirement; an item that states a neighboring one is a candidate of its own, not an "also".

### Step 3: Set aside what is not a guard's work

A rule can matter a great deal and still be a poor guard. Set aside, with the reason, a requirement whose difficulty is any of these:

- **a check with one route and no history**: whether some content is well formed, a path is confined, a set equals another, decided at one place from its inputs alone. Property tests and fixtures do better. This reason is narrow; see "A barrier on every route" below before using it;
- **a plain conjunction or small decision table** that ordinary tests can exhaust;
- **parsing, text surgery, file-system identity** (links, normalization, case, modes): a small model assumes away the very distinctions that cause the defects;
- **an effect in an outside service** (a hosted workflow, a remote's own enforcement): a binding on local code would show too little;
- **wording, layout, formats of output**, and anything whose break is seen at once by whoever uses it;
- **a property of a pure function over its inputs** (a solver, a sorter): exhaustive small-scope or property tests check the function itself, with no model in between.

Keep a requirement that has **state and order**: it holds or breaks depending on what happened before, or on which of two things happened first.

**A barrier on every route.** Keep, too, a requirement that looks like a simple check at each call but is a promise over every way one effect can come about: no value belonging to one party reaches another party; nothing is used unless it matches what a record names; only the source a record names is asked.
The state of such a rule is what belongs to whom and what was recorded; its events are the routes: each source, transport, entry point, reuse of an earlier result, fallback, retry and redirect; its forbidden effect is one line.
The code may check it at one place today; the rule is broken by the next route added that does not pass that place, and a test per route does not exist for a route not yet written.
This holds where the routes are several pieces of code that can each be changed alone; a check that one shared handler applies to every request, with no second way in, is a check with one route.
Do not set such a rule aside because "every route ends in one check" or "the value is fixed at the start": that is how the code keeps the rule today, not a reason the rule needs no guard. Weigh it in Step 4 like the others; where its loss is a secret disclosed or unverified content used, it usually ranks high.

### Step 4: Weigh each remaining requirement

Score each from 1 to 5 on the four questions, and write one line of evidence for each score.

**Loss — what does a person lose if this silently breaks?** Highest where the loss is irreversible, silent and reaches others:

- a secret or credential sent to a place it was not granted for, or a private name or record disclosed;
- something published or sent under a name the person did not mean;
- a person's own work destroyed or overwritten: files they wrote, not copies the tool can make again;
- bytes installed or run that are not the ones named and verified;
- **false assurance**: the project's own checker, verifier, approval or record saying something was checked, proved, approved or caught when it was not. Where the project ships a tool others rely on for trust, this ranks with the losses above;
- authority crossed: an automated agent or a stale actor doing what only a person, or the current holder, may do.

Lower where the loss is one local edit, an arrangement or setting the person can make again, something still recoverable from version control, is seen at once, or is put right by the next run; but note that "the next run repairs it" does not undo what was done with the wrong state meanwhile.

**Escape — why would tests and review miss the break?** Highest for:

- a **stale answer**: an operation that read something, waited, and acts on what it read after someone else changed it (compare-and-swap, a check then an awaited call then a second read);
- an **overtaken operation**: two runs of the same operation, the slower finishing last;
- a **commit point**: the step where prepared work replaces what stood (a tree swapped in, a file renamed into place, a record written). The rule is that it happens only while everything the work was prepared from still stands; a test that runs one operation alone never sees it break;
- **evidence for a decision**: where the project concludes something from evidence, ask whether a partial match could count as a whole one, whether evidence for one claim could stand in for another, whether the same evidence could count twice, and whether the conclusion could outlive its grounds. Every observation is true and the conclusion is still wrong;
- **bookkeeping across runs**: what one run records decides what a later run does or skips, or what it may delete;
- **several paths to one effect**: the rule must hold on every route (each transport, each cache hit, each entry point), and fixtures cover the common one;
- a rule whose break is hidden by a success: the request succeeds, the install works, the check passes.

Look at the code: an `await` between a check and the act it guards, a second read of the same file, a fallback list, a record written at the end of a run, are where these live.

**Fit — can a guard check it?** Highest where a model of a handful of events and a few values states one **forbidden effect**; the real code can be driven from a test with stand-ins the project already has, or a hook already sits at the critical step; and the effect can be observed where it lands (the request received, the file on disk, the status returned). Write the model sketch — state, events, the forbidden effect — in three lines; if you cannot, the fit is low.

**Fault — is there one small, believable defect?** Name the one-line change a refactor could make that breaks the rule and that the guard would catch: a comparison narrowed to one field, a fallback added, a check dropped from one path, a record written one condition too early. No believable fault, no candidate.

Then two adjustments:

- **Last barrier**: raise a rule that nothing else stands behind; lower one that another check enforces again (a server that refuses the same thing, a later step that verifies it). Ask of each "if this breaks, what catches it next?" and write the answer. Be exact: a second check counts only if it can tell the bad case from the good one — a server cannot know what the person asked for, and a later run cannot tell a record a person wrote from one a program wrote.
- **Reach**: raise a rule that sits on the default path of every install, publication or check.

A defect you find in today's code is not a score. Report it, but rank the rule by what its breaking costs and by what a guard adds: a rule whose code is right today and whose silent breaking discloses a secret outranks a rule whose code is wrong today and whose breaking loses a setting.

### Step 5: Choose n with spread

Name the project's **kinds of harm**, from the losses you found (typically four to six, such as: credentials and disclosure; what is installed or published; a person's own files; trust in the checker's results).
Then choose:

1. Rank the candidates by their scores with the adjustments. Loss leads: among rules a guard fits, a higher loss is not outweighed by a more interesting order of events.
2. For each kind of harm, write down two first picks where both exist: its strongest rule of **state and order** (a stale answer, an overtaken operation or commit point, bookkeeping across runs) and its strongest **barrier on every route**. For the state-and-order pick prefer the rule at the step where the harm becomes real over a rule about an earlier decision of the same operation. The two kinds of rule fail in different ways and neither stands in for the other. First picks take their places before anything else; where they exceed n, the lowest scores among them become the first alternates.
3. Fill the remaining places by rank. One operation (one command or one flow) holds at most two places, unless a third rule guards a loss the first two leave fully open.
4. Two rules on one mechanism both stay only where **each can break while the other holds** and the losses differ (which credential is sent, and where a request is sent, are two; a write guarded twice at two steps is one — keep the step where the harm lands).
5. Of two rules resting on the same evidence, keep the **tighter**: the one whose holding makes a break of the other harmless.
6. Where the project's own checker is a candidate's subject, prefer the rule at the point where the checker **draws a conclusion from evidence** (what counts as checked, caught, reproduced, approved, fit to release) over a rule about how its inputs or working copies are prepared: a wrong conclusion is the false assurance itself, and a badly prepared input is one of several ways to reach it.
   List every conclusion the checker reports and the rule that governs each. Three kinds come first, because nothing looks at them again, and each is a first pick of the false-assurance kind where the project has it: the conclusion a **later run reuses** without checking again; the conclusion **automation acts on** (a status that lets something be pushed, merged or released); and the checker's **evidence that it can fail** (a planted defect caught, a negative example reproduced), where a loose match would report a check as effective that catches nothing. A conclusion a person reads and confirms each time comes after these.
7. Do not let the largest package crowd the list, and do not shut it out: a package that specifies a trust mechanism usually earns two or three places, rarely more.
8. Do not fill a place with a rule only because its kind is unrepresented, if Step 3 set it aside.

### Step 6: Argue against the list

Before reporting, challenge the list as a second reader would. With subagents, give a fresh one the candidates of Step 2 (not your choice) and Steps 3 to 5, take its n, and settle each place where the two lists differ; without them, do it yourself in a separate pass.
For each difference ask, in order:

1. Is either rule set aside by Step 3 when the test is applied to it as strictly as to the others? Apply to your own favorite the objection you made to another.
   And the reverse: go through the rules you set aside whose loss you would score 5. For each, is it a barrier on every route? If so it comes back as a candidate and is compared with the weakest rule on the list.
2. Does one stand as the last barrier where the other has a check behind it?
3. Is one the tighter of two on the same evidence?
4. Which loss is irreversible and reaches other people?

Then check the finished list once against Step 5: every kind of harm has its first picks or a written reason why not, no operation holds a third place without its reason, and no rule on the list has a loss you scored below 4 while a rule with loss 5 that a guard fits sits among the alternates.

Change the list where the answer goes against it. The rules that lose are the alternates.

### Step 7: Report

Give, in this order:

- **Already guarded**: the rules left out by Step 1.
- **The n rules**, grouped by kind of harm. For each: the item ID or IDs; the single requirement in one or two plain sentences that would still be understood without the spec open; the harm; why tests miss a break; the model sketch (state, events, forbidden effect); the fault to keep; and what, if anything, stands behind it.
- **Alternates**: the next five, each with the reason it lost its place.
- **Set aside**: the strongest rules Step 3 or Step 6 excluded, each with its reason, so a reader can disagree.

Say plainly that this is a judgment: which rules a project guards is the person's to decide.
