---
name: guard-candidates
description: Recommends up to n of the most valuable unguarded behavior requirements from a project's Spex specifications, ten by default. Use when asked which rules to guard, where to start with guards, or what to prioritize for formal verification. Weighs the cost of a silent failure, gaps in ordinary tests and review, and the feasibility of checking the real code against a small model. Reports the recommended rules, model sketches, faults, alternates and exclusions. Not for drafting a guard, which is the guard skill.
license: Apache-2.0
metadata:
  author: sublang-ai
  version: "1.3.0"
---

<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guard candidates

Choose the `n` behavior requirements most worth a guard. Default to 10. Read the specs, code and tests without changing the project or running its tests.

A **guard** protects one **rule** on every change. It proves the rule on a small model of events and effects and checks the real implementation against the model. A small, plausible defect kept as a **fault** must make the guard fail. Drafting and approving a guard takes work. Look for serious losses that ordinary tests and review can easily miss and a guard can prevent.

## 1. Establish what a guard can check here

Read the spec index, the decisions and specifications defining guards, and an existing guard if available. Find out what the model must expose and what a binding can drive and observe on the real code.

For every existing guard, follow its test item to the behavior requirement and read the cases. Record the item ID and the precise promise protected. Exclude that promise and its restatements. Other clauses of the same item and similar operations on other resources remain eligible. Ordinary tests alone do not establish guard coverage.

## 2. Find the requirements before ranking them

Read every behavior item of every spec package in full, including long packages and the project's own checking and automation tools. Follow cross-references. Use the current specs to establish the requirements and the implementation to locate their effects.

Only the lead assigns readers. With subagents, divide the packages among them, splitting long ones. Give every reader the read-only instructions, the exclusions from section 1 and sections 2 through 5. Without subagents, use separate passes.

Build a **compact inventory before pruning**. Each reader returns one line per consequential requirement, including any scored low or set aside and why, plus scores and evidence for the strongest candidates. Pool these inventories without a per-reader cutoff. Both later readings can miss an entire kind of loss if they see only local favorites.

In the inventory, give the item ID, operation or mode, effect, and condition that must hold for the effect to be allowed. Read bullets and table rows individually. For each consequential operation, follow it from the person's choice to what actually happens. Ask these questions wherever they apply.

- **Who learns what?** Separate where a request may go, what it may carry, and what may be accepted from the reply. Suppose the request has no secret attached, fails, and its reply is discarded. Could the contact alone disclose something? Compare open-ended searches with operations bound by a prior choice. Account for every attempt, including fallbacks.
- **Who may change what?** Distinguish creation, replacement and removal. Inspect each operation that can write over existing work, including maintenance modes. Hold the name fixed and vary who supplied the present contents. Something originally generated can become a person's own work. What evidence still permits replacement?
- **Whose decision takes effect?** Separate permission to begin from permission to finish. Follow delayed successes, refusals and cleanup through their last write. What if someone else changed just one relevant fact while the operation waited? Compare the identity the person chose with the identity acted on.
- **What is now believed?** List the conclusions a system reports, records or acts on and the rule governing each. Trace each claim back to the observations that justify it and forward to whoever relies on it. Separate making the claim from deciding to use it.

**Start with a permitted run.** Wherever the inventory lists a condition for the whole operation to proceed, assume it holds. What can still go wrong with an individual action? In a batch, can two members require different treatment solely because of their histories? For a choice, try two equally eligible targets, only one of which was chosen. Give any clause that distinguishes them its own line alongside the general precondition.

**Split different promises.** Try to break A while keeping B completely, then reverse them. If each leaves a different harm possible, give each its own inventory line, observation and fault. Two such rules take two places if selected, even when one call exposes both. An item cited for one clause can be the primary source for another. Merge restatements across packages and cite only the items defining that rule.

**Keep the whole promise.** Different ways of triggering one prohibition belong together. If any of several changes invalidates a decision, include every specified class of change and what that invalidation means for the result. One fault may exercise just one case. Its scope must not narrow the rule.

## 3. Decide where a model adds value

Apply these tests to the specified effect before excluding a candidate. Describe two histories an ordinary test might treat alike but the rule must distinguish.

**State and order.** Keep a rule if the same final action is legitimate in one history and wrong in another. Vary what happened between a read and a write, who acted last, what an earlier run recorded, or what changed after a successful check. Find the commit point where the decision takes effect.

**Try a fault that keeps every check.** Before dismissing a shared or repeated comparison, write down what was chosen, what each check saw and what the action finally used or changed. Try one plausible refactor that reads again by name after validation, or saves a decision earlier and reuses it after a wait. If the underlying value can change in between, model that change as an event. The refactor is the only fault. If all checks can pass on one version while the action affects another in violation of the rule, weigh the rule as state and order. A test that fails when a check is removed can still pass here.

**A barrier on every route.** Keep a rule that must hold across independently changeable ways of producing one effect. Trace sources, entry points, transports, previously stored results, retries and redirects. Several routes can converge on one correct check today. Ask whether one route could supply a different value, reuse an earlier result or bypass that check while the others still work. Observe what actually arrives or is used. Several callers that all supply the same kind of input to one unavoidable, history-free decision are weaker evidence.

**Evidence for a conclusion.** A history is still a history when a pure function reads it all at once. Can every observation be true while the conclusion is false? Try two attempts, each missing a different part of the evidence. For example, two laps that missed different checkpoints can cover the course between them without either being a complete lap. If the claim requires one qualifying history, vary which events belong together, their order and where the decisive outcome occurred. Keep the rule when a model can independently establish the claim from events and compare it with the real verdict.

Set aside, with a reason, requirements whose essential difficulty remains one of the following.

- An isolated predicate, solver, sorter, conjunction or small decision table that direct property tests or exhaustive fixtures can check. Show why history, attribution and independently changeable routes add nothing before using this exclusion.
- Parsing, text surgery or filesystem identity where the model would assume away the hard distinctions, such as links, normalization or case. A decision about ownership may be observable using ordinary distinct values even when editing the contents is hard to model.
- An effect under the control of an outside service that a local binding cannot observe. The project's own decision to send something can still qualify.
- Wording, layout or presentation whose failure is immediately apparent.

## 4. Weigh each candidate

Score Loss, Escape, Fit and Fault from 1 to 5 each. Keep a short reason for each score. Use the same standard for code that looks correct and code where you notice a defect today.

**Loss.** What does someone lose if this silently breaks? Use the most serious credible history permitted by the surrounding rules. Assume other checks work. Describe the loss at the effect itself and any established use before repair. A short window for the failure affects how often it can happen. Score the consequences assuming it did happen.

- Give 5 to silent disclosure of private information, unintended publication, destruction of unique work, use of unverified material as trusted, a change of effective authority contrary to the holder's decision, or false assurance that others rely on without independent checking.
- Judge a delayed action as if someone performed it directly. Restoring withdrawn access or displacing a newer grant changes who has authority. The ability to repeat a setup step does not reduce that loss to inconvenience.
- Ask what can restore the **exact** work present at the instant of a destructive write. Version control and a clean state observed earlier give no protection to an edit saved since. Regenerating the original still loses that edit.
- Give 4 to serious but recoverable harm or substantial exposure with a further barrier. Use 1–3 for readily reconstructed state, visible inconvenience and smaller losses. If a replaceable result is temporarily wrong, identify who uses it and what that use costs. Count harm before repair, distinguishing a demonstrated consequence from a possible further mistake.

**Escape.** Why might ordinary tests and review miss the break? Name a test that would still pass and the change of history or route that exposes the fault. Look for stale answers, overtaken operations, waits between validation and use, bookkeeping across runs, partial evidence and unusual paths to an apparent success. Read what fixtures actually assert. Score high when even a straightforward test of the requirement misses the distinction. An absent but decisive one-case fixture adds little reason to invest in a guard.

**Fit.** Sketch the state, the events and one forbidden effect in three lines. Identify how a module, existing fixture or small probe could drive the real decision and observe the effect where it lands. Stand-ins can supply inputs and capture effects. The implementation must make the decision. Score high when a handful of values and events suffice and the observation is faithful.

**Fault.** Name one small change a refactor might make, such as narrowing a comparison, trying one more destination or acting on an earlier snapshot. Say which observation would expose it. Score its plausibility and precision. Without a credible fault or a way to check the real effect, set the rule aside.

**Last barrier.** With the proposed fault present, what independent check can still distinguish the bad history from the good one before the loss? Name it and the routes it covers. A check that would accept either target, or that saw only an earlier version, cannot prevent that substitution. Give priority to the rule where the last opportunity to prevent the loss disappears.

**Reach.** Identify how often the effect occurs and who depends on it. Use reach and the convenience of existing test hooks to settle close comparisons once the consequences and the value added by a guard are comparable. Finding a defect today earns no points.

## 5. Choose n with spread

Name the project's kinds of harm by who loses what. Group different causes of the same harm. Keep distinct interests visible even when the same operation puts them at risk.

**Rank by loss first.** Among rules a guard can check, compare the losses in words even when both scored 5. Prefer a direct, irreversible loss with no further barrier over damage to replaceable state whose lasting cost depends on another action. Then compare what ordinary tests miss, how faithfully a guard can check the effect and the strength of the fault. Use reach to break remaining ties. Do not add the four numbers.

**Choose first picks.** For each serious kind of harm, nominate its strongest rule of state and order and its strongest barrier on every route where they exist. One rule may earn both. Prefer the decision that commits the harm over earlier preparation.

When several operations risk the same kind of harm, compare their conditions explicitly. A decision that depends on how ownership changed over time usually gains more from a guard than one settled by testing for existence. Where independent operations can each destroy different irreplaceable work, bring the strongest protection for each to the comparison even if both depend on state and order.

For a system that checks or approves work, use the inventory of conclusions from section 2. Prefer the conclusions others trust over how their inputs are prepared. Give each of the following its own first pick wherever an ordinary path relies on it without independent verification.

- **A conclusion later work reuses.** Compare the rule for making the assertion with the rule for using it. Suppose the reader follows its rule perfectly. Could it accept an apparently matching assertion about work that never justified it? If so, prefer the rule governing what the writer may attest to. State that rule at the write and show the later reliance in the harm and model. If the assertion is sound and only its use can go wrong, choose the reader.
- **A conclusion automation acts on.** Trace the action back to the decision that authorizes it. Collect all alternative grounds for the same veto, including those outside the example used for the fault. State how the veto affects both the immediate verdict and any permission derived from it where the specs require both.
- **Evidence that a check can detect failure.** Distinguish detecting some failure from demonstrating the particular failure claimed. Try a history that satisfies the broad finding while leaving the specific claim unsupported. Prefer the more discriminating requirement when the system gives credit for that specific claim.

Take the strongest eligible pick for each serious harm before repeating a kind. Then compare remaining first picks by rank and fill any open places from the rest. If picks exceed `n`, use the same ranking to decide the cutoff. Spread cannot promote a weak candidate over a materially greater loss.

Keep two rules on one mechanism only when each can break while the other holds and the losses differ. Where one rule makes a break of another harmless, prefer that stronger protection. Each place beyond two on one operation needs a loss the others leave fully open. Apply this to the operation, regardless of which packages state its rules.

## 6. Challenge the cutoff

Give a fresh reader the pooled inventory, including rejected candidates, with the same read-only scope, exclusions and instructions as the first readers. Withhold your ranking. Ask for an independent selection of `n` rules and any missing obligations. Without subagents, make a separate pass. Reopen the spec clauses behind disagreements and omissions.

Check the following even where the lists agree.

1. Reread the whole items behind the finalists, including secondary citations. Did a neighboring requirement disappear into a citation or a second forbidden effect with no fault of its own? Did a single example shrink a broader rule? For each general precondition chosen, compare it with the strongest rule that can still break in a permitted run.
2. Reconsider serious exclusions and low scores. For any rejection based on a shared check, repeated checks or tests that catch their removal, explain what would catch the fault in section 3 that keeps every check. Did a different route, a claim assembled from different observations or a person's intervening action escape notice? Apply the same objections to your favorites.
3. Compare the strongest omission in each kind of harm with the weakest finalist. Assume each proposed fault in turn and let everything else work correctly. What harm remains, who can still prevent it, and what could an ordinary fixture settle? Repeat the comparison without credit for a convenient hook or a defect found today.

Change the list where the answers warrant it. Check that each first pick is present or lost an explicit comparison. Reapply the tests in section 5 for shared mechanisms and operations.

## 7. Report

Give these in order.

- **Already guarded.** Identify the precise requirements and item IDs excluded in section 1.
- **The n rules.** Group by kind of harm. For each give its item ID or IDs and the complete single requirement in plain language. Explain the loss, why tests might miss the break, the model's state, events and forbidden effect, where to observe it on real code, the fault to keep and what protection remains.
- **Alternates.** Give the next five eligible rules where available, each with its ID and the comparison that cost it a place.
- **Set aside.** Give the strongest exclusions with their IDs and reasons.

If fewer than `n` qualify, explain the shortfall. Keep possible defects noticed while reading separate from the ranking. The recommendations are a judgment. The person decides which rules deserve a guard.
