<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Choosing and strengthening evidence

## Check that the model can show a breach

Check these before you hand the declaration to the Drafters.

- Give every event, param and effect field a case of this guard item that needs it. One that serves none belongs to another rule. Where [an entry of the account](account.md#place-every-entry) calls for one that no case needs yet, keep it and [propose the case to the person](account.md#validate-each-difference-kept).
- Give every clause of the rule a forbidden case that breaks it, or name in `review.md` the ordinary test that fails when it is broken. The person approves the whole rule, so say of each clause what holds it.
- Give each permitted case in which someone else's change stands its forbidden twin, the same steps with that change undone or overwritten. Only a forbidden case asks for a kept fault that shows the loss.
- Declare as one field what can hold only one of several answers, such as whether a file holds the old bytes, the new ones or others. Two fields that contradict each other make effects that cannot happen, and the translations then differ over them.
- For each effect field, name two permitted steps at which the code gives different values. A field that never varies cannot show a value taken from the wrong source. A field that reports a check of the driver's own properly stays the same, such as whether an upload is whole or a rival got in. Where the code reads the same thing twice, give the model a state in which the two readings differ.
- For each check in the code that protects the rule, find a sequence at which only that check stands between the event and the breach. An earlier check often stops every sequence first: then removing the later one changes no step, and the guard would pass without it. Add a moment past the earlier check, such as an outside change just before the write itself.
- Before drafting, estimate the model's steps: the reachable states times the events legal in each. `spex verify` drives a module through every one, each after a fresh start. Keep that count within what the time limit allows for a real call. Give the starting state as a param rather than by free setup events, and end the sequence after one call unless the rule speaks of several or a distinction you must keep needs them. Where that is too much, [propose another way](account.md#when-it-is-too-large-to-run-on-every-change).
- Let a call first be interruptible at its longest wait, such as a request to a service, not only inside the function that holds the check. Then list each reading the call keeps and later writes or decides from. Every wait between such a reading and that write is a moment for an outside change. The driver must be able to hold the call at each of them.
- Where the rule rests on a comparison made in one step with the write, as under a lock, bring the other writer just after the call's own reading for that comparison, and again just before the write takes effect. The second moment alone shows that the lock holds, not that the comparison is made under it.

## Resume a guard

“Guard rule lock-3 again. Keep the driver and require probes in the queue tests.” For a new guard, carry any such request for probes through Steps 2 and 5.

1. Follow Step 1's inspection before editing. Match the guard ID, the rule it guards or the described behavior. A citation alone does not identify the protected rule. Resolve ambiguous matches with the person. For a new rule start at Step 1. For a partial draft resume at the first unfinished step. Keep a request to bring changed code in step on its separate path.
2. Read the existing declaration, account, driver, probes, tests, review note and faults. Trace the paths the rule covers, including writers the review excludes and operations that delete or expire state the rule relies on. A limit in the note cannot narrow the rule. Settle a disputed guarantee first. What Spex finds [stops none of this work](../SKILL.md#when-spex-finds-the-rule-broken). Check for missing or stale inputs and resolve conflicts before verification can update a check record. Identify every guard sharing the files. Check the baseline by name, using the retained evidence below for existing probes. Preserve any failure.
3. Compare the request with what ran. If the requested tests already supply the evidence, report it with the verification result and stop. Do not add another guard, recorder or copy of a test.
4. Check the boundary first, against [the account](account.md), and have a Reader write one where there is none. Place each entry the review note does not. Keep the code the rule depends on explicit under `code` when expanding `files` for tests. If the rule depends on additional code, such as a second writer, or if events, params, effects or value sets must change, return to Step 2. Have fresh independent Drafters translate the new inputs, check the code, then obtain proofs. Adding values to an existing set alone needs no redraft. If the items must change, return to Step 1 and follow the usual approval rules. Reuse an event only if the test satisfies the declaration and its comments, including the starting state, the meaning of each field and when the effect is observed. A queued write cannot stand for a committed row. If the event needs to change, return to Step 2.
5. For evidence alone, resume at Step 5. Keep the guard ID, driver, existing probes, cases, faults, translations, proofs and current approval. Add or extend only what is missing. Leave `approval.json` alone. Reentry does not reset the redraft limit.
6. Check `SPEX_TLAPM` before changing `binding.yaml`. Even adding only `probes` and `tests` there requires fresh checks of the model and proofs for every guard using it. This alone requires no redraft. Repeat Step 1's inspection after edits, before verification. Verify each affected guard by name and compare with the baseline.

## Compare the sources

Read the relevant unit and integration tests, including their setup and assertions. Follow the calls to the effect. Compare them with the driver's cases, shortest paths, substitutes and observation points. Identify a concrete failure one source could miss.

- Use both when the driver covers controlled cases and the tests add a meaningful history, implementation path or observation. A retry after two refusals can expose a failure even at full model step coverage. A real transaction can reveal a lost write hidden by a fake store even on the same inputs.
- Prefer one source when the other just repeats the same calls and observations. Keep probes alone where the module cannot drive the behavior faithfully and the tests cover the cases as Step 5 requires.
- If the person requires probes, keep a working driver and probe the requested tests. If necessary, add a focused test that observes real behavior. Respect any restriction to existing tests. A driver replay relabeled as a test adds no evidence.
- Choose the narrowest faithful test command. It runs on the clean copy and again for each kept fault. Check that the test loads that copy, including any service it starts. A prebuilt server running other code cannot validate the copy.

In `review.md`, name the tests considered or where you looked, the risk each source can expose and why you chose one or both. Point to the production path, history or observable effect the driver misses. Check any ordering or identity assumption against the rule and its implementation. If a verdict needs a guarantee the item leaves open, settle it in Step 1 first. Distinguish tests you rely on from those you ruled out. Record any remaining gap and its cause, each supported configuration not run among them. Keep the note concise.

## Check the contribution

Follow Step 5 and [the probe format](module-probes-faults.md#the-probes). When `SPEX_RECORDS` is set, fail a test that promises observations if its sequence contains no event. Preserve ordinary assertions and behavior when recording is off.

Run `spex verify --output <folder> <guard>` with a fresh folder outside the project. Where the report says `Not run again: the kept faults, …`, no kept fault's copy ran: add `--full` to try them afresh. Under `<folder>/<guard>/` check the following.

1. On the clean copy, find each requested test and each test the review note relies on in `lines/*.jsonl`. Match it to a whole, nonempty sequence in `sequences.txt`. Check actual inputs and effects, the number handed to TLC and the test command's exit status. Confirm TLC judged the relevant record. A start and an end alone, a passing driver or combined record counts cannot establish this. Check for skipped or filtered tests.
   A probe may use other members of a declared set. Explain what they exercise. Report matches beyond the declared values separately. They do not add steps to the model search.
2. For each new observation point, look for a kept fault that the probe itself exposes. Match `lines-<fault>/` and `sequences-<fault>.txt` to the verdict. If the report names the driver, use the run and sequence number to find the test's result in that run's `SpexRecords.user`. Credit detection only if TLC found the effect forbidden under every translation judging that record. Otherwise say detection was not shown for that probe. A failing assertion alone gives no such credit.
3. In the note and report, name the test, the relevant observed effect and what it adds beyond the baseline. Distinguish the driver's results from those of the tests. Keep and investigate any difference or breach under Step 5. Never drop a failing probe to recover a pass.

If required probes are missing, cannot run faithfully or fail to supply the requested observations, report the request as **unmet** even if Spex says `Passes`. Give the specific reason and the smallest change needed. Do not claim stronger coverage.
