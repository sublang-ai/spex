<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Mining project evidence

Start from each operation whether the specs are complete, partial, limited to existing guards or absent. Apply the same scope and guard exclusions throughout. Code, past or present, can suggest a rule but cannot settle intent on its own.

## Trace the main operations

Identify what people entrust to this system. Trace the ordinary operations that change each primary record from request to durable effect, through correction, undo and reprocessing. Trace shared controls separately, including independent approval, limits, retry recognition and scheduled completion. Whether an otherwise qualified participant may complete their own pending action is a product rule. Compare the code with tests and documentation. Label uncertain intent. For a project without broad specs, seek a pool at least twice the requested size where possible before pruning. Keep shared controls and less active areas visible.

**Vary the starting state.** List the states the object can start in. Use what this and other operations write, including fields this operation never reads. Keep the actor, object and request fixed and try each starting state. If the operation depends on an earlier event, include the case where that event never happened. Which outcomes are allowed and what must stay unchanged in each case? A refusal or exception alone cannot tell you what should happen.

**Compare effects across operations.** Trace one event into each record it changes. Derive expected changes independently from the inputs. Check intermediate results as well as totals. Could every record balance and still attribute a change to the wrong owner? Could every existing record be correct while a required one is missing? Include all writers with the same obligation, even when they use different names. For corrections, trace which dependent effects must change together and which must survive.

For work reported complete, derive the expected set independently. Try a missing member and a repeated member separately. An at-most-once check accepts doing nothing. If both histories break one promised result, state the full obligation and credit repairs in each direction only for the cases they demonstrate.

**Preserve attribution.** When a change is distributed among several records, reconcile the source, the links and the actual changes at each destination. Try exchanging two equal contributions. If the totals still agree, which stored relation reveals the wrong assignment? Keep that relation in the rule when the links say which changes belong to the source. A check of totals alone would be weaker.

## Outside contracts

For each promise the project relies on, identify who must act. An outside party's promise stays out of the ranking even when the project includes its spec. Look for the contract in both places, wherever present.

- **Project specs.** Search `specs/packages/` including subdirectories.
- **Standalone specs.** Follow local links in `specs/map.md` outside that tree. For each package in `spex.lock`, look for `spec/<pkg>.md` in its folder. For a path source use its path relative to the environment root. For Git and registry sources use the installed `.spex/packages/<org>/<pkg>/` under that root.

Read the relevant package in full. Check it against authoritative documentation and actual use. Record the item, other source or lack of one, the version and configuration, preconditions and exclusions. An unconfirmed promise rules out no outcome.

Ask separately whether the project meets the preconditions on every route and whether it keeps its own promise under every outcome still possible. For example, atomic replacement can leave no gap at a name while replacing a rival's intervening write. If the item requires only atomic replacement, ask whether the rival's write must survive or the last writer wins. Carry both readings into the wording check in step 6.

## Review the defect history

Use available version history, issue reports, merged changes and regression tests. With none, continue from code and report historical support as unknown.

Start with the highest official defect priorities regardless of resolution. Search history for the issue key. Screen the next tier for recurrence or serious consequences. Bound large reviews and report the sample. Without priorities, label impact as inferred.

For shared controls and related writers, search beyond recent changes by outcome and symbol, including older names. For each serious repair look for the same failure in another operation. Recent fixes to a response can obscure older repairs to the effect itself.

Read each production diff. Record the trigger and the old, observable wrong result. Find the commit that introduced the defect: take the lines the fix removed or changed and ask who wrote them, with `git blame` on the fix's parent or `git log -S` for the defective expression, following renames and passing over commits that only moved the lines. Note whether the defect came with the commit that first added the behavior. Where the introducing commit cannot be told, record it as unknown. Support a candidate, create one or explain the exclusion. Collapse aliases, backports, follow-ups and the accompanying test into one event. Attribute a defect to the rule that most directly detects it.

A breach found while an earlier guard was drafted, and then repaired, is a past defect like any other. So is a repair a reviewer asked for before release: the defect was committed. Whether the tests of its day passed is a separate fact; claim it only where the history shows it.

Credit a confirmed production fix only when the trigger could reach a violation of this exact rule in a model and a case would very likely distinguish the old effect from the repaired one in the application. Separate opposite directions. Refusing a permitted action provides no evidence of allowing a forbidden one. Separate a change of intent too: read the specs and decisions at the fix's parent, and where they required the old effect, in words or by a mechanism they laid down, the repair is no defect of the rule. Where they were silent or general and the fix first wrote the precise clause, the committed code had a defect, reported or not. A change log that files a repair under fixes does not settle which it was. Exclude fixes confined to an exception outside the proposed scope, test-only changes and nearby symptoms. When joint review is requested, count only agreed matches.

## The ledger file

The ledger is one Markdown file, shared with `guard-history`. Read it where the person names one, and write it only where the person asks, to the path they give.

It opens with what was searched: the commit the search ended at, the sources, the range of history and any sample. Then one table, a row for each repaired defect:

| Column | Holds |
| --- | --- |
| Fix | the commit that repaired it |
| Introduced | the introducing commit, `unknown`, and whether the defect came with the behavior |
| Trigger | the events that reached the wrong effect, in order |
| Old effect | what the code then did |
| Rule | the one rule it is attributed to, with its item ID or source |
| Released | whether it reached released code |
| Checked | `not checked`, or what `guard-history` found: the guard, the commit whose guard, binding and probes were replayed, the outcome and the commits replayed |

A row whose `Checked` holds an outcome needs no new search. Its replay outcome counts only while the guard it names is unchanged: where `git diff <commit>` or `git status` shows a change to the guard's folder, its binding or its probes since the row's commit, treat the row as `not checked`. Leave out what no replay judges by: the guard's `approval.json`, `checked.json` and `faults/`, and the binding's `review.md`. Count among those paths each file a link in them leads to and each file the replay carried, which the replay prints and the row names. An outcome `caught when restored` was shown on the code of the commit the row names and counts for that code alone. A **change of intent** or a defect of the opposite direction is a reading of the specs of its day and stays, so that no later search counts it. Search the history after the recorded commit and whatever the file says was left out or only sampled, add the new rows as `not checked`, and move the recorded commit forward while keeping every gap that remains.

## Compare assertions with recent changes

Make a provisional shortlist by harm, reach, confirmed failures and value of checking a history. Include the closest alternatives in this comparison.

Survey where tests concentrate. Sample distinct workflows in the leading suites. Follow shared helpers to the assertions. Which outcomes do they compare directly, and what wrong result could still pass? Collapse repeated setup, parameter rows and common endings. Check whether tests read committed state, a response or a mock.

Choose a recent window ending at the last active revision. Group production edits by issue or merged change. Discount bulk edits, generated files, renames and formatting. Inspect diffs in frequently changed areas and trace them to the decision that could break the rule. A shared file can contain many unrelated decisions.

Where changes and assertions concentrate, what should connect separately tested views after a correction? Also look for changing decisions with few direct assertions. Check new candidates against history. Revisit quiet paths found while tracing the main operations on harm, reach and what tests leave open. Use whatever evidence exists.

## Shape each rule

State one obligation with its trigger, scope and exceptions across the supported routes and writers. Find a permitted history and a forbidden outcome differing in one decisive fact. Where could a driver or test probe observe the actual result?

Merge routes and examples of the same obligation. For example, missing and repeated records both violate the required multiplicity. Split checks that can fail independently, such as multiplicity and the destination of an existing record. Keep their evidence separate.

## Challenge inferred rules

For each pattern of independent serious fixes, name the shared promise and compare it with the weakest finalist. Try the smallest history combining two conditions that tests exercise separately. What actual loss follows before anyone can repair it? A correct total can conceal a wrong distribution or an obligation that moved in time.

Challenge speculative histories equally. If a patch fixed a local decision and direct fixtures now settle it, what evidence supports a more serious history that those fixtures miss? When the consequences are comparable and the history is strong, favor repeated demonstrated losses across paths over a hypothetical extension of one incident. Keep a quiet rule when a single failure would be materially worse.

## Return the evidence with each rule

Add counts of distinct serious fixes by official priority with issue or commit IDs, each with its introducing commit where known, and a short reason for each match. Separate inferred impact. Show zero for no qualifying match in the reviewed sample and unknown for unavailable evidence. Deduplicate any overall total. Label likely detections as estimates.

For each rule, briefly identify a relevant assertion and a substantive edit where available. State the window and grouping. Explain which choices these signals changed, or why none. Distinguish missing evidence from an observed gap.
