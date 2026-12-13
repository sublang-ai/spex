---
name: rule-miner
description: Mines code, tests, change history and issue reports for the most valuable unguarded rules to protect with Spex guards. Use when deciding what to guard first from project evidence or estimating which defects a guard could catch. Works without specs/ or history. Gives recommendations only.
license: Apache-2.0
metadata:
  author: sublang-ai
  version: "1.2.0"
---

<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Rule miner

Work read-only at the project root. Take the requested scope and positive count N, defaulting to the whole project and 10. A Spex guard protects one behavior with permitted and forbidden cases, a proof on a model and observations of the real code through a module or test probes. Here you only recommend rules of product correctness.

### Step 1: Check existing coverage

Read project guidance, purpose and documented limits. Start even when `specs/` is absent. Inspect each direct folder under `guards/` except `bindings`. Its name identifies a Verification item. Its single citation to behavior in the same file identifies the protected rule. Exclude equivalent obligations regardless of approval or check status. Where the relationship is missing or ambiguous, inspect cases, translations and bindings, then set likely matches aside as uncertain. Ordinary tests and spec text alone do not establish guard coverage.

### Step 2: Trace the main operations

Identify what people entrust to this system. Trace the ordinary operations that change each primary record from request to durable effect, through correction, undo and reprocessing. Trace shared controls separately, including independent approval, limits, retry recognition and scheduled completion. Whether an otherwise qualified participant may complete their own pending action is a product rule. Compare the code with tests and documentation. Label uncertain intent. Before examining history gather about twice N candidates with the adjustable [ranking criteria](references/ranking.md).

### Step 3: Review the defect history

Use available version history, issue reports, merged changes and regression tests. With none, continue from code and report historical support as unknown.

Start with the highest official defect priorities regardless of resolution. Search history for the issue key. Screen the next tier for recurrence or serious consequences. Bound large reviews and report the sample. Without priorities, label impact as inferred.

For shared controls, search beyond recent changes by outcome and symbol, including older names. Recent fixes to a response can obscure older repairs to the effect itself.

Read each production diff. Record the trigger and the old, observable wrong result. Support a candidate, create one or explain the exclusion. Collapse aliases, backports, follow-ups and the accompanying test into one event. Attribute a defect to the rule that most directly detects it.

Credit a confirmed production fix only when the trigger could reach a violation of this exact rule in a model and a case would very likely distinguish the old effect from the repaired one in the application. Separate opposite directions. Refusing a permitted action provides no evidence of allowing a forbidden one. Exclude fixes confined to an exception outside the proposed scope, test-only changes and nearby symptoms. When joint review is requested, count only agreed matches.

### Step 4: Compare assertions with recent changes

Make a provisional shortlist by harm, reach, confirmed failures and value of checking a history. Include the closest alternatives in this comparison.

Survey where tests concentrate. Sample distinct workflows in the leading suites. Follow shared helpers to the assertions. Which outcomes do they compare directly, and what wrong result could still pass? Collapse repeated setup, parameter rows and common endings. Check whether tests read committed state, a response or a mock.

Choose a recent window ending at the last active revision. Group production edits by issue or merged change. Discount bulk edits, generated files, renames and formatting. Inspect diffs in frequently changed areas and trace them to the decision that could break the rule. A shared file can contain many unrelated decisions.

Where changes and assertions concentrate, what should connect separately tested views after a correction? Also look for changing decisions with few direct assertions. Check new candidates against history. Revisit quiet paths from Step 2 on harm, reach and what tests leave open. Use whatever evidence exists.

### Step 5: Shape each rule

State one obligation with its trigger, scope and exceptions across the supported routes and writers. Find a permitted history and a forbidden outcome differing in one decisive fact. Where could a driver or test probe observe the actual result?

Merge routes and examples of the same obligation. For example, missing and repeated records both violate the required multiplicity. Split checks that can fail independently, such as multiplicity and the destination of an existing record. Keep their evidence separate.

### Step 6: Report the shortlist

Give up to N distinct rules in priority order. For each, give scope and exceptions, source file and symbol, harm and value of verification, permitted and forbidden examples and what to observe.

Add counts of distinct serious fixes by official priority with issue or commit IDs and a short reason for each match. Separate inferred impact. Show zero for no qualifying match in the reviewed sample and unknown for unavailable evidence. Deduplicate any overall total. Label likely detections as estimates.

For each rule, briefly identify a relevant assertion and a substantive edit where available. State the window and grouping. Explain which choices these signals changed, or why none. Distinguish missing evidence from an observed gap.

Summarize guard coverage, the sample and gaps, significant exclusions and any shortfall. A person still settles cases. Leave files untouched and run no approval or verification commands.

## Customizing

Edit `references/ranking.md` to change which tradeoffs matter most.
