<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Finding past defects

Use these passes to list the repaired defects one rule could have stopped. Read only. Bound a large history and report the bound.

## Start from the ledger

`guard-candidates` can keep a ledger file of the project's repaired defects: what was searched and up to which commit, then a row for each defect with its fix, introducing commit, trigger, old effect, the rule it is attributed to, whether it was released and a `Checked` column. Where the person names one, take the rows attributed to this guard's rule and the rows of neighbor rules on the same code. A row whose `Checked` holds an outcome for this guard needs no new replay while nothing the replay judged by has changed since the commit it names: check the guard's folder, its binding and its probes with `git diff <commit> -- <paths>` and `git status`, leaving out what no replay judges by, the guard's `approval.json`, `checked.json` and `faults/` and the binding's `review.md`. Count among those paths each file a link in them leads to and each file the replay carried, which the replay prints and the row names. An outcome `caught when restored` holds for the code of the commit the row names. Every other row is an estimate: check its commits, its intent of the day and its attribution yourself. Then search the history after the ledger's commit and whatever it says was left out or only sampled.

## Where to look

Search each source the project has, and say which were missing.

- **The files of the code.** For every file under the binding's `code`, read `git log --follow` and follow each earlier name and folder. A project that moved its sources keeps most of its defects under the old paths. A move that Git shows as an addition ends `--follow`: search the symbols across both, as `git log --all -G<symbol> -- <old path> <new path>`.
- **Commit subjects.** Look for repairs by their words in this project's own style, such as fix, harden, refuse, never, only, stale, overwrite, leak, lost, wrong or race, on those files and on the files that call them.
- **The deciding symbols.** Use `git log -S` and `git log -G` for the comparison, the lookup or the write the rule is about, including older names.
- **Issues and pull requests.** Start with the highest recorded priority and with labels for defects. Search by the outcome a person would report, since a report names the loss and not the rule. Where the host's CLI refuses a search, use its REST interface, as `gh api -X GET search/issues` with `is:issue` or `is:pull-request`.
- **Change logs and release notes.** A line under fixes names a defect that reached users.
- **The same pull request.** List every repair merged with a known fix and read each one. Repairs stacked in one pull request often touch the same lines, and one can keep another's comparison commit from validating.
- **Other branches.** Search with `--all`. Count a repair copied to another branch once, name the copies and replay the one on the main line.
- **The guard's own history.** A breach found while the guard was drafted and then repaired is a past defect. Read the commits around the one that added the rule or the guard.
- **The kept faults.** Each is a plausible defect. A past defect often looks like one of them, and a patch description may name the fix it restores. List the commits that change a kept fault's patch together with the code it patches: a fix on the lines the guard protects has to move the patch. If the guard did not fail before that fix, its defect may be out of reach.

## Find the introducing commit

Take the lines the fix removed or changed and ask who wrote them.

1. Run `git blame` on the fix's parent for those lines, or `git log -S` for the defective expression, following renames.
2. Read the commit found. If it only moved or reformatted the lines, go on to the one before it.
3. Check that its parent did not already have the defect. If the parent lacks the behavior altogether, the defect came with the behavior.
4. Read the intent at that commit too. Where the effect was what the project meant then and became wrong only when a later commit changed the specs, the defect was introduced by that later commit, and the commit before it is no control.

For this guard the introducing commit is the earliest whose tree has the defect in the code the binding drives. A defect written in a library before the command the binding drives existed is introduced, for the guard, where that command first carries it. Where an earlier commit has the defect but cannot be driven, the earliest commit the binding drives is worth a replay as support, named as such. Whether the defect was released is a question about the product: where another shipped program already used that code, record its commit and first release too.

Where a fix repairs several effects, find the introducing commit of each. Where one effect was written by several commits, take the earliest whose tree already does the wrong thing on the recorded trigger. `git blame` on the fix's parent can stop at a rewrite, as a partial repair that kept one of the effects: ask of the lines before it, too, whether they already did it. Where the introducing commit cannot be told, record it as unknown: the defect can still be restored on today's code.

## Decide whether the rule covers it

Read the whole production diff of the fix, with the code it deletes: one fix often repairs more effects than its subject or the ledger names. Write down the trigger as a short history of events, and the old observable result. Where the old effect is only read from the diff or a ledger and a short direct run can show it, run it: such an estimate is often wrong in what it says was lost.

- Match the old result to a forbidden case, or to the rule's own words where no case shows it. Name the case or the clause.
- Separate the directions. Old code that refused what the rule permits did not do what it forbids.
- Read the intent of the day. Open the specs and decisions at the fix's parent. Where commits before the fix already reworded the rule for it, open them at the parent of the first. Where they required the old effect, in words or by a mechanism they laid down, the repair changed the intent and the old code had no defect: record a change of intent. A replay against today's rule would only show that the old intent differs from it. Where they were silent or general and the fix first wrote the precise clause, the old code had a defect. Only specs and decisions state intent: a commit message that declined a repair does not. Words require an effect only where code without it would have broken them.
- Check the observation. Compare the path the defect took with what the binding's review note says it observes and what it leaves out.
- Attribute a defect to the rule that most directly detects it. A neighbor rule's defect is no credit here.

A defect that fits the rule but that the guard's tests cannot reach is worth reporting: it names a history the guard should exercise.

## Order the replays

Replay first the defects with the most serious loss and the clearest trigger. Read the diffs before running anything: a replay costs minutes and a careful reading drops most candidates sooner. Prefer a defect whose introducing commit keeps today's layout and calls, since it needs no adapter. For each commit to replay, note where the sources stood, the options of its command line and the form of the files the binding reads, since those are what a fitting has to bridge.
