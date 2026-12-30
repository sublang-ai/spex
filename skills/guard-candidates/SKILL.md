---
name: guard-candidates
description: Recommends the most valuable unguarded rules for Spex guards from specifications, code, tests and the project's defect history in commits, issues, pull requests or a bug tracker. Puts rules that past defects prove ahead of rules of comparable loss that none does. Works with complete, partial or no specs. Use when asked which rules to guard, where to start with formal verification or which defects a guard could catch. Gives recommendations only. Use guard to draft a chosen rule and guard-history to check a drafted guard against the past defects.
license: Apache-2.0
metadata:
  author: sublang-ai
  version: "2.3.1"
---

<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guard candidates

Choose the `n` behavior requirements most worth a guard. Default to 10. If the person asks for the smallest complete set, `n` has no preset value and step 5 says where to stop. Cover the requested scope or the whole project. Work from the project root without running the project's tests or changing the project, but for a ledger file the person asks you to write. Never scaffold, draft, approve or verify a guard during selection.

A **guard** protects one **rule** on every change. It proves the rule on a small model of events and effects and checks the real implementation against the model. A small, plausible defect kept as a **fault** must make the guard fail. Drafting and approving a guard takes work. Look for serious losses that ordinary tests and review can easily miss and a guard can prevent.

## Step 1. Establish what a guard can check here

Read project guidance, purpose and limits. Inspect the actual entry points, background jobs, major effects and shared controls. Read the spec index, guard decisions, definitions and examples where available. Check for tests, accessible history and issue or pull request sources. Note every source of past defects the project has: version history, issues, pull requests, a bug tracker, change logs. Find out what a model can expose and a binding can drive and observe.

If missing context could change the selection, **ask the user once** for what is missing, for example “Are there important losses to prioritize, or issues, PRs or incidents I should include? Links, exports or a date range help.” Use what they already supplied. Continue with available evidence if they have none or cannot answer. Never ask them to classify their specs.

Inspect each direct folder under `guards/` except `bindings`. For every existing guard, follow its test item (the folder name) through its single same-file behavior citation and read the cases. Record the item ID and precise promise protected. Exclude that promise and its restatements where the guard reaches them, as below. Do this regardless of approval or check status. Other clauses of the same item and similar operations on other resources remain eligible. If the link is ambiguous or missing, inspect cases, translations and bindings. Set unresolved matches aside as uncertain. Neither a spec nor an ordinary test establishes guard coverage.

**Read what each guard reaches.** Read its binding under `guards/bindings/`: the declared events and values, and any note of what it leaves out. A guard closes its promise only on the routes, writers, stored inputs and values its binding causes. List each one of the same promise that it never causes as open, a way to strengthen that guard. Before setting aside a neighboring requirement because a guard protects its consequence, name the event of that guard's binding that would expose the break.

## Step 2. Find the requirements before ranking them

**Start from the operation.** Follow [Mining project evidence](references/project-evidence.md) for every consequential operation, even where the specs appear complete. Identify what people entrust to the project. Use documentation, tests and repairs to infer what they stand to lose. Derive the expected outcome independently of the item's wording. Use the same method with partial specs, no specs or only specs supporting existing guards. Continue without Git or a tracker.

Read every behavior item of every spec package in full within scope, including long packages and the project's own checking and automation tools. Follow cross-references. Map each consequential operation, its routes and effects to the promises actually stated. Check the match in both directions. Keep a line even for an item that names only a mechanism or quality, such as “uses a lock” or “is consistent”. Mark the outcome you inferred.

Merge both sources into one inventory before ranking. Cite item IDs where available and file and symbol otherwise. Label inferred promises and assumptions, preserve the stated wording and flag the conflict wherever the evidence disagrees. Use the same [ranking criteria](references/ranking.md) throughout.

**Build a defect ledger.** Where the project has version history, issues or a tracker, list its repaired defects before ranking, whatever the specs cover. Where the person names a [ledger file](references/project-evidence.md#the-ledger-file), start from it as that section says, and search only what it has not covered. Follow [Review the defect history](references/project-evidence.md#review-the-defect-history). For each serious repair record the fix, the commit that introduced the defect, the trigger and the old wrong result. Attribute it to the one rule that most directly forbids that result, after checking it against the exclusions, and count it under no other rule. The ledger is the one search of the history: readers of the inventory take their candidates' defects from it. Add an inventory line for any rule the ledger shows and the specs or the survey missed. A defect of a promise an existing guard already protects goes with the exclusions. A defect you notice in today's code is no entry: only a repaired one is evidence. Record the sources, the range read and any sample.

**Say how far the history can be trusted.** A record of repairs follows where people looked as much as where the code breaks. Before ranking, state in two or three lines how long the code has existed, whether repairs are tracked in issues or kept as regression tests, what share of the ledger's repairs came from review of the same change or from drafting a guard, and what share were changes of intent. Call the history **strong** where independent reports over a long time found the defects, and **thin** otherwise. A thin history still shows which kinds of mistake this project makes, such as acting on an earlier reading or writing through a link: look for each kind at the operations of greatest loss, whether or not a defect was recorded there.

Only the lead assigns readers. With subagents, divide packages or operations among them, splitting long ones. Give each the read-only scope, exclusions, steps 2 through 5 and applicable references. Without subagents, use separate passes.

Build a **compact inventory before pruning**. Each reader returns one line per consequential requirement, including any scored low or set aside and why, plus scores and evidence for the strongest candidates. Pool these inventories without a per-reader cutoff. Both later readings can miss an entire kind of loss if they see only local favorites.

In the inventory, give the item ID or source, operation or mode, effect, and condition that must hold for the effect to be allowed. Read bullets and table rows individually. For each consequential operation, follow it from the person's choice to what actually happens. Ask these questions wherever they apply.

- **Who learns what?** Separate where a request may go, what it may carry, and what may be accepted from the reply. Suppose the request has no secret attached, fails, and its reply is discarded. Could the contact alone disclose something? Compare open-ended searches with operations bound by a prior choice. Account for every attempt, including fallbacks.
- **Who may change what?** Distinguish creation, replacement and removal. Inspect each operation that can write over existing work, including maintenance modes. Hold the name fixed and vary who supplied the present contents. Something originally generated can become a person's own work. What evidence still permits replacement?
- **From which states?** For each change of status, keep the same authorized actor. Record in the inventory which starting states the rule permits, forbids or leaves open. “Only the author may publish” leaves open whether the author may publish a withdrawn document as well as a draft. Put the open cases in **Specs to settle**.
- **Whose decision takes effect?** Separate permission to begin from permission to finish. Follow delayed successes, refusals and cleanup through their last write. What if someone else changed just one relevant fact while the operation waited? Compare the identity the person chose with the identity acted on.
- **Who wrote what the program trusts?** List what the program stores, reads back and acts on: records, manifests, markers, caches, locks and earlier results. Name every writer besides this version of the program, such as another version, a checkout of someone else's commit, a merge, another tool, an agent or a hand edit. Suppose one of them stored a value this program would never write. Follow each path, name and digest in it to what the program then removes, overwrites, sends, skips or reports. For each record that names what to remove or overwrite, note the test that puts in it a value the program would never write, such as a path outside what it owns or the person's own file. Where no test does, stage one as in step 4. A record in a folder the project commits or a person copies counts, even one the program ignores in Git. A promise that holds only while the program is the sole writer of its records gets its own line.
- **Who can reach what the program exposes?** Consider each port, socket, callback and file others can write. What does it do or return for a caller other than the intended one, and which check on each route tells them apart?
- **What is now believed?** List the conclusions a system reports, records or acts on and the rule governing each. Trace each claim back to the observations that justify it and forward to whoever relies on it. Separate making the claim from deciding to use it.
- **What must still be true later?** Can two readers disagree, or can a later result undo an earlier one even as a version number grows? Where a call may fail, can it return a wrong answer instead? Interrupt the work after an acknowledgement. What must survive recovery? Distinguish what must hold throughout from what is owed only at completion or once work settles.
- **Who owes the promise?** Check [outside contracts](references/project-evidence.md#outside-contracts). Check each route against the preconditions and try each outcome the outside party leaves possible. Rank only the project's obligations.

**Start with a permitted run.** Wherever the inventory lists a condition for the whole operation to proceed, assume it holds. What can still go wrong with an individual action? In a batch, can two members require different treatment solely because of their histories? For a choice, try two equally eligible targets, only one of which was chosen. Give any clause that distinguishes them its own line alongside the general precondition.

**Split different promises.** Try to break A while keeping B completely, then reverse them. If each leaves a different harm possible, give each its own inventory line, observation and fault. Two such rules take two places if selected, even when one call exposes both. An item cited for one clause can be the primary source for another. Merge restatements across packages and cite only the items defining that rule.

**Keep the whole promise.** Different ways of triggering one prohibition belong together. If any of several changes invalidates a decision, include every specified class of change and what that invalidation means for the result. One fault may exercise just one case. Its scope must not narrow the rule.

## Step 3. Decide where a model adds value

Apply these tests to the proposed effect before excluding a candidate. Describe two histories an ordinary test might treat alike but the rule must distinguish.

**State and order.** Keep a rule if the same final action is legitimate in one history and wrong in another. Vary what happened between a read and a write, who acted last, what an earlier run recorded, or what changed after a successful check. Find the commit point where the decision takes effect.

**Try a fault that keeps every check.** Before dismissing a shared or repeated comparison, write down what was chosen, what each check saw and what the action finally used or changed. Try one plausible refactor that reads again by name after validation, or saves a decision earlier and reuses it after a wait. If the underlying value can change in between, model that change as an event. The refactor is the only fault. If all checks can pass on one version while the action affects another in violation of the rule, weigh the rule as state and order. A test that fails when a check is removed can still pass here.

**A barrier on every route.** Keep a rule that must hold across independently changeable ways of producing one effect. Trace sources, entry points, transports, previously stored results, retries and redirects. Several routes can converge on one correct check today. Ask whether one route could supply a different value, reuse an earlier result or bypass that check while the others still work. Observe what actually arrives or is used. Several callers that all supply the same kind of input to one unavoidable, history-free decision are weaker evidence.

**Evidence for a conclusion.** A history is still a history when a pure function reads it all at once. Can every observation be true while the conclusion is false? Try two attempts, each missing a different part of the evidence. For example, two laps that missed different checkpoints can cover the course between them without either being a complete lap. If the claim requires one qualifying history, vary which events belong together, their order and where the decisive outcome occurred. Keep the rule when a model can independently establish the claim from events and compare it with the real verdict.

**Find a finite breach.** Set aside a promise of eventual progress if no finite history can show it broken. Keep any observable part. For example, “the job will eventually finish” leaves the wait open, but reporting success while a required write is missing can already be wrong.

Set aside, with a reason, requirements whose essential difficulty remains one of the following.

- An isolated predicate, solver, sorter, conjunction or small decision table that direct property tests or exhaustive fixtures can check. Show why history, attribution and independently changeable routes add nothing before using this exclusion.
- Parsing, text surgery or filesystem identity where the model would assume away the hard distinctions, such as links, normalization or case. A decision about ownership may be observable using ordinary distinct values even when editing the contents is hard to model. Where the path, name or key comes from stored state or from outside, separate two questions. Fixtures settle whether the value stays within what the program owns. A model can hold whether ownership follows from the right history, with one value outside.
- An effect under the control of an outside service that a local binding cannot observe. The project's own decision to send something can still qualify.
- Wording, layout or presentation whose failure is immediately apparent.

Setting a requirement aside for direct tests ends the search for a guard, not the concern for its loss. For each one whose loss scores 4 or 5, name the test that settles it, by file and name, with the late or hostile value it uses. Without one, report the requirement under **Needs a direct test**.

## Step 4. Weigh each candidate

Score Loss, Escape, Fit and Fault from 1 to 5 each. Keep a short reason for each score. Use the same standard for code that looks correct and code where you notice a defect today.

**Loss.** What does someone lose if this silently breaks? Use the most serious credible history permitted by the surrounding rules. Assume other checks work. Describe the loss at the effect itself and any established use before repair. A short window for the failure affects how often it can happen. Score the consequences assuming it did happen.

- Give 5 to irreversible loss of value, silent disclosure of private information, unintended publication, destruction of unique work, use of unverified material as trusted, a change of effective authority contrary to the holder's decision, or false assurance that others rely on without independent checking.
- Judge a delayed action as if someone performed it directly. Restoring withdrawn access or displacing a newer grant changes who has authority. The ability to repeat a setup step does not reduce that loss to inconvenience.
- Ask what can restore the **exact** work present at the instant of a destructive write. Version control and a clean state observed earlier give no protection to an edit saved since. Regenerating the original still loses that edit.
- Give 4 to serious but recoverable harm or substantial exposure with a further barrier. Use 1–3 for readily reconstructed state, visible inconvenience and smaller losses. If a replaceable result is temporarily wrong, identify who uses it and what that use costs. Count harm before repair, distinguishing a demonstrated consequence from a possible further mistake.

**Escape.** Why might ordinary tests and review miss the break? Name a test that would still pass and the change of history or route that exposes the fault. Look for stale answers, overtaken operations, waits between validation and use, bookkeeping across runs, partial evidence and unusual paths to an apparent success. Read what fixtures actually assert. If no relevant test is available, say so and label the example test as hypothetical. Missing tests alone do not justify a high score. Score high when even a straightforward test of the requirement misses the distinction. An absent but decisive one-case fixture adds little reason to invest in a guard.

**Fit.** Sketch the state, the events and one forbidden effect in three lines. Identify how a module, existing fixture or small probe could drive the real decision and observe the effect where it lands. Stand-ins can supply inputs and capture effects. The implementation must make the decision. Score high when a handful of values and events suffice and the observation is faithful.

**Fault.** Name one small change a refactor might make, such as narrowing a comparison, trying one more destination or acting on an earlier snapshot. Say which observation would expose it. Score its plausibility and precision. Without a credible fault or a way to check the real effect, set the rule aside.

**Stage it.** Where a forbidden history of a finalist, of a stored record noted in step 2 as untested, or of a requirement set aside with loss 5, can be staged in a few minutes with the built program in a scratch folder outside the project, stage it with a scratch home and no real account or service. A breach earns no rank. Report it as a possible defect, and say beside the rule that its guard will fail until the code changes. That is no reason to wait: the guard shows the defect and checks its repair.

**History.** List the ledger's defects that this exact rule forbids. Each is a confirmed production repair whose trigger reaches a violation in the model and whose old effect the observation would show. Give the fix and the introducing commit of each, and the defect's trigger as the events of the three-line sketch. A defect whose trigger needs an event, a value or a second actor the sketch lacks, as a record another version wrote or two guards in one run, counts only once the sketch holds it: widen the sketch and score the fit again, or leave the defect out. Prefer a defect whose trigger a test can stage on the code of its day through that code's own interface. Count independent repairs separately, the rounds of review of one unmerged change as one repair, and neither the opposite direction, a refusal of something permitted, nor a change of intent, where the specs of the day required the old effect. Say whether each defect reached released code. Write `none found` only where the rule's code and its earlier names were searched through the whole history, and `unknown` where there is no history, where it was sampled or where the code is young. Where a past defect fits, name it as the fault to keep: a restored defect is a fault nobody has to imagine.

**Last barrier.** With the proposed fault present, what independent check can still distinguish the bad history from the good one before the loss? Name it and the routes it covers. A check that would accept either target, or that saw only an earlier version, cannot prevent that substitution. Give priority to the rule where the last opportunity to prevent the loss disappears.

**Reach.** Identify how often the effect occurs and who depends on it. Use reach and the convenience of existing test hooks to settle close comparisons once the consequences and the value added by a guard are comparable. Finding a defect today earns no points.

## Step 5. Choose n with spread

Name the project's kinds of harm by who loses what. Group different causes of the same harm. Keep distinct interests visible even when the same operation puts them at risk.

**Rank by loss first.** Among rules a guard can check, compare the losses in words even when both scored 5. Prefer a direct, irreversible loss with no further barrier over damage to replaceable state whose lasting cost depends on another action. Then compare what ordinary tests miss, how faithfully a guard can check the effect and the strength of the fault. For comparable losses weigh confirmed serious failures, independent recurrence and reach. When several paths enforce the same outcome, prefer the rule at the effect over one path's internal safeguard if it catches the same loss. Do not count one repair again for its test or edit. Unknown history carries no penalty. A searched history that shows no defect of a rule counts as the next paragraph says. Do not add the four numbers.

**Let history decide between comparable losses.** The order is loss, then spread across harms, then history. Under a thin history it decides only between rules that are otherwise equal, and the report says so. Within one kind of harm, and among the places left after each serious harm has its first pick, a rule that past defects prove comes before a rule of comparable loss that none does. The first has broken in this project. Prefer a rule repaired in several independent changes to one repaired once. History never takes a serious harm's only place: where the strongest rule for a harm has no past defect, recommend it and mark it `no past defect`.

Count a missing defect against a rule only where the comparison is fair: its code has been open to change for about as long as the code of the rules that have defects, and the search covered both alike. Otherwise the history is `unknown`, as step 4 says: rank without it and say so.

**Choose first picks.** For each serious kind of harm, nominate its strongest rule of state and order and its strongest barrier on every route where they exist. One rule may earn both. Prefer the decision that commits the harm over earlier preparation.

**Destruction of work.** Give each independent operation that can silently destroy different irreplaceable work its own first pick. Compare a deliberate edit with routine maintenance that can touch work the person never chose to change. Follow ownership through replacement and later removal. Can a decision to skip something now create a false claim to it later? If ownership at the boundary is unclear, test the unambiguous case first. An uncertain exception does not weaken an explicit guarantee.

**Trace both ends of a handoff.** If others rely on what is delivered, compare these independently before giving a second place to one operation.

- **Identity at commitment.** Hold authorization, destination and validation correct. Could a different, equally valid object be committed under the identity the person chose? Follow that choice through every lookup. Compare the harm of a false attribution with a change of contents or destination alone.
- **Integrity at use.** What lets the recipient trust the result? Keep the original evidence valid and vary the value actually put to use. An earlier check of a mutable source cannot settle this. A short interval, even inside one call, still admits two histories if another writer can intervene.

For a system that checks or approves work, use the inventory of conclusions from section 2. Prefer the conclusions others trust over how their inputs are prepared. Give each of the following its own first pick wherever an ordinary path relies on it without independent verification.

- **A conclusion later work reuses.** First ask who can write the assertion. A rule for the writer binds only the program's own writer. Where a person, an agent, a merge or another tool can put the assertion where it is read, the rule that admits it is the only barrier against them and takes a first pick of its own. Then compare the rule for making the assertion with the rule for using it. Suppose the reader follows its rule perfectly. Could it accept an apparently matching assertion about work that never justified it? If so, prefer the rule governing what the writer may attest to. State that rule at the write and show the later reliance in the harm and model. If the assertion is sound and only its use can go wrong, choose the reader.
- **A conclusion automation acts on.** Trace the action back to the decision that authorizes it. Collect all alternative grounds for the same veto, including those outside the example used for the fault. State how the veto affects both the immediate verdict and any permission derived from it where the specs require both.
- **Evidence that a check can detect failure.** Distinguish detecting some failure from demonstrating the particular failure claimed. Try a history that satisfies the broad finding while leaving the specific claim unsupported. Prefer the more discriminating requirement when the system gives credit for that specific claim.

For the smallest complete set, stop at the first rule whose loss costs the person no work of their own, or whose decisive histories a few fixtures already hold. Say what was left to tests. Otherwise fill the places as follows.

Take the strongest eligible pick for each serious harm before repeating a kind. Then compare remaining first picks by rank and fill any open places from the rest. If picks exceed `n`, use the same ranking to decide the cutoff. Spread cannot promote a weak candidate over a materially greater loss.

Keep two rules on one mechanism only when each can break while the other holds and the losses differ. Where one rule makes a break of another harmless, prefer that stronger protection. Each place beyond two on one operation needs a loss the others leave fully open. Apply this to the operation, regardless of which packages state its rules.

## Step 6. Challenge the cutoff

Give a fresh reader the pooled inventory, including rejected candidates, with the same read-only scope, exclusions and instructions as the first readers. Withhold your ranking. Ask for an independent selection of `n` rules and any missing obligations. Without subagents, make a separate pass. Reopen the clauses or source evidence behind disagreements and omissions.

Check the following even where the lists agree.

1. Reread the whole items behind the finalists, including secondary citations, or retrace inferred rules through code, assertions and repairs. Did a neighboring requirement disappear into a citation or a second forbidden effect with no fault of its own? Did a single example shrink a broader rule? For each general precondition chosen, compare it with the strongest rule that can still break in a permitted run.
2. Reconsider serious exclusions and low scores. For any rejection based on a shared check, repeated checks or tests that catch their removal, explain what would catch the fault in section 3 that keeps every check. Did a different route, a claim assembled from different observations or a person's intervening action escape notice? Apply the same objections to your favorites.
3. Compare the strongest omission in each kind of harm with the weakest finalist. Assume each proposed fault in turn and let everything else work correctly. What harm remains, who can still prevent it, and what could an ordinary fixture settle? Repeat the comparison without credit for a convenient hook or a defect found today.
4. Reread the fix behind each past defect a finalist claims. Would the old code have reached the forbidden outcome of the rule as stated, where the proposed observation looks? Drop a claim that fails. For each finalist marked `no past defect`, name the strongest omitted rule that has one and the loss that justifies the choice.
5. For each requirement set aside because an existing guard covers its consequence, run its fault in thought through that guard's binding and cases. Name the case or step that fails. If none does, the requirement is open.

**Test the wording for each finalist and alternate.** State the forbidden outcome. Quote the words that forbid it or say they are missing. Check other items governing the same effect. Try both a harmful history the words allow and a legitimate one they forbid. Where two readings differ, find a single history they judge differently. A clear requirement the code appears to break is a possible defect. That alone raises no question about the wording.

Change the list where the answers warrant it. Check that each first pick is present or lost an explicit comparison. Reapply the tests in section 5 for shared mechanisms and operations. Check the wording of any new finalist or alternate too.

## Step 7. Report

State scope, how well the specs cover it, sources used and gaps. Give these sections in order.

- **Already guarded.** Identify the precise requirements and item IDs excluded in section 1. Distinguish uncertain matches.
- **The n rules.** Give one ranked list, naming the harm for each. State one complete promise in plain language with scope, exceptions, source file and symbol, and item IDs where present. Mark inferences. Include the quote or gap from step 6 and any outside promise relied on, with its source and limits. Give a permitted history and a forbidden outcome, loss, test gap, model state and events, real observation, plausible fault and remaining protection. Give each rule's past defects with their fixes and introducing commits, or `none found` or `unknown` as step 4 says, with the mark `no past defect` of step 5. Include the assertion, change and historical evidence described in the guide, how it affected selection and the limits of any estimates.
- **Alternates.** Give the next five eligible rules where available. For each, give its source, the same wording and outside contract evidence, and the comparison that cost it a place.
- **Specs to settle.** For missing, inadequate, ambiguous or contradictory wording, name the affected items or the gap. Give a distinguishing example in the person's terms and propose wording for each reading without ranking them. Keep this section usable on its own. Leave possible defects, implementation histories and faults out of it.
- **The ledger.** Give the defect ledger in the form of the ledger file, with how far the history can be trusted. Write the file only where the person asked for it.
- **Guards to strengthen.** For each existing guard with an open route, writer, stored input or value found in step 1, give the event or value to add and the loss left open. These take none of the `n` places.
- **Needs a direct test.** Give the requirements of step 3 that no test settles, each with the test to write.
- **Set aside.** Give the strongest exclusions with sources and reasons.

A past defect listed here is an estimate until a guard is checked against it. Once a recommended rule has a guard, `guard-history` runs that guard on the commit that introduced each defect. `guard-history` records what it found in the ledger's `Checked` column where the person asks, and the next selection reads it. No row is removed whatever the replays show: a defect the guard does not reach is still a breach of the rule, and a reason to strengthen the guard.

If fewer than `n` qualify, explain the shortfall. Keep possible defects noticed while reading separate from the ranking, with how each was staged or that it was only read. Where today's code can reach a rule's forbidden outcome, say beside the rule that its guard will fail until the code changes. If that depends on an unsettled reading, name the reading. The person decides which rules deserve a guard.

## Customizing

Edit `references/ranking.md` to adjust how project evidence influences close decisions.
