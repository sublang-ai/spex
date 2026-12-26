<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# How Spex credits a kept fault

The [tests](credit.test.mjs) call the copy's [checkGuard](../../../src/guards/verify.ts) on temporary projects built from the integration suite's [lock](../../../src/guards/guards-fixture.test.ts) and [probe fixture](../../../src/guards/guards-probes-fixture.test.ts). One case asks whether Ann got the lock, Bob asked and stood alone in the queue, then Cy got the lock while Ann remained the holder. Each inner patch changes the lock or its callers. The recorder always reads the running lock.

| Event | Actor and observation |
| --- | --- |
| `observe` | For each fault Spex makes a fresh copy, runs the module where present and runs the lock tests. The [probe](probe.mjs) watches the real [judgeRecords](../../../src/guards/checks.ts) call in the verifier and snapshots its inputs and returned judgments. It reads the second queue, third requester, grant and holder from the [record book](../../../src/guards/records.ts). The first two callers, first grant and three operations are checked directly. TLC supplies the matched count and finding. The probe compares the answers when both readings run. |
| `decide` | At return the probe reads the fault names in the forbidden case's `by` list. It records membership for each copy, in order. It never infers reproduction from a caught fault, a test failure or the guard's result. |

## guards-78

[The rule](../../../specs/packages/guards.md#guards-72) requires all the evidence on one sequence of one copy. Recording only the sequence Spex chose would hide a missed match. The probe includes the module's run of this case and **all** three-request test sequences, even one with the wrong caller. It excludes shorter tests, the module's permitted case and the module's exploration of other steps. Each assessment starts fresh. Consecutive decisions for `grant` and `transfer` share a trace to expose credit carried between copies.

The first test uses probes alone in the lock project. In `split`, a grant to Bob stops judging early on one sequence. The other ends in a forbidden grant with a different holder. Neither sequence suffices. In `disputed`, a separate request introduces a fourth user. The fixture omits proof files, and no run takes proofs from a check record. Its two readings differ outside the declared users, so Spex asks TLC to judge the records twice. The second test combines a module and probes, including a copy where only the probes see the required grant.

For the case `an unforbidden result counts`, both readings of the inner lock rule allow a grant of a held lock while `zed`, a user outside the declared ones, waits. At the declared values they are the fixture's readings, so the inner cases still hold without the code. In `unforbidden`, Cy's grant puts `zed` in the queue: every stated field matches, the third record is the first unmatched one, and both readings say `"differs"` there. The kept fault `said-unchecked` removes only the check that TLC said `"forbidden"`, and Spex then credits that copy.

The outer tests and hook import only the copy's build. The inner module and test command import the lock and recorder from their own copies. Node, the filesystem, Git for revision reporting, Java and TLC run normally. The hook forwards the original arguments and result. The observation trusts the loaded case, record decoding and TLC's answers.

Not driven, and so not observed:

- the printed report: the probe reads the `by` list `checkGuard` returns, never the lines [report.ts](../../../src/guards/report.ts) prints for each forbidden case, so a fault in printing credit would go unseen;
- cases of other lengths than three steps, and a case that states no field at its last step: the inner forbidden case is fixed;
- broken record streams, a sequence that is not whole, and a check stopped by its time limit;
- a third translation of the inner guard: both disagreement and agreement are seen with two;
- runs without `--full`, or of several guards: the credit is found by the same code.

The probe depends on how the copy's build is laid out, and a refactor there fails the binding rather than showing a difference:

- a module-resolution hook (`node:module` `registerHooks`) swaps `./checks.js` under `dist/guards/verify.js`, so a move of `judgeRecords` or a change of that import breaks it;
- it finds the judgments by the TLC run names `records-<fault>` and `records-<fault>@b`, and skips the module's sequence at index 1, the forbidden case's place in item order;
- it imports the compiled integration-test fixtures `dist/guards/guards-fixture.test.js` and `dist/guards/guards-probes-fixture.test.js`, so a change to those fixtures changes the inner project.

### Reading the [account](account.md)

This revision changes nothing the guard checks. For one forbidden case, each `observe` supplies one sequence. All three translations remember whether any one sequence qualifies, then `decide` checks credit and starts the next copy empty. The rule requires a witness for credit. The model also predicts credit when this fixture has a witness.

#### Outstanding

- **Which case and which calls.** With one label and three takes the guard cannot check credit moved between cases with a shared opening, other lengths, a different event, wrong earlier callers or the full set of named parameters.
- **Every stated field.** Ann's grant and the choice of fields are fixed. The guard misses a wrong first grant, other field names, omission versus a stated missing value, and equality of larger sets. Even a last step stating no fields still needs a forbidden result there.
- **Which source.** The guard cannot tell whether credit came from this case's own module run or a test opening, or was borrowed from another module case or a model step. Missing module reports can shift the positions the probe reads.
- **How far the sequence goes.** A bad start, gap, duplicate, refused line or early end can cut off a required record. A later gap, missing end or longer tail can leave the opening intact. The guard cannot check which records survive or catch credit for a violation in the tail instead of at the last step.
- **Whose answer, at which record.** A stopped batch can leave earlier answers intact and this one absent. The guard cannot check for a missing first answer or one assigned from another sequence or batch.
- **Which translations must agree.** The guard cannot tell a legitimate lone judgment from a required check never requested. The choice depends on translation count, proof reuse and new values anywhere on the copy, even beyond a gap in another sequence.
- **Which copy.** A stopped check can prevent all trials. Changed inputs, a failed copy, an ineffective patch or failed preparation can leave one fault without evidence beside a successful trial. Reusing all faults gives no individual trials. The guard misses credit attributed to a fault without a sequence of its own on these paths.
- **What the project already did.** The model misses suppression of an already reproduced label and exclusion of a repeated violation even under another name. These change credit under guards-71 and guards-24. A fault can still have the witness guards-72 requires.

#### Gaps in the evidence

- **Bob's queue is never decisive on its own.** In `missing`, TLC already stops at Bob (`matched: 1`). The kept fault `forbidden-prefix` changes both the position and the field comparison. No binding test or approved case has only the queue wrong while both earlier records match the model and every judge forbids Cy's grant.
- The probe reads only the first answer and `@b`. No binding test or approved case isolates a stopped second judge, a third or later judge, disagreement on position alone, a first-record nonmatch, an illegal third call, a missing holder or an extra waiter at Bob's step.
- The inner runs use `full: true` with tests alone or with the module. Module alone, ordinary verification, several guards and surviving observations after a producer fails lack evidence here. The probe trusts the loaded case, decoded records and assignment of TLC answers. It reads returned membership, leaving printing and saved reports unchecked.
- `empty` and `valid-many` exercise a decision without an observation and a match followed by failures. Neither has its own approved case. The approved later match does not specify the change of source in `fallback`.
- Two details for reading the descriptions above and in the test. The probe **keeps** module index 1 and skips the others (`probe.mjs:59–66`). Both `disputed` and `unforbidden` introduce `zed` (`credit.test.mjs:91–101`).

#### Where the entries belong

The tables follow the account. The outstanding histories have no approved cases of their own. “In the model” gives what the rule needs and says what this guard keeps today. Missing differences above remain outstanding. No entry or shared path is left open. TypeScript references below are under `src/guards/` unless given from the project root.

| In the model | What matters for credit |
| --- | --- |
| H1, O6, I1 | The loaded case, kind, label, ordered calls and stated fields. Today one forbidden case is fixed. After loading, discovery, prose and format add nothing to the comparison (`files.ts:727–740`, `verify.ts:1195–1201`). |
| H2 | Event types, sources, translations and separate faults. Today the calls and effects reduce to four comparisons, the judgments to a count and two flags (`binding.yaml:12–33`). Patch and proof text matter through the code run and reuse decisions. |
| H3, O9–O12 | Whether each copy can run, what survives preparation and collection, and whether tests can follow the module. Today even an empty search assumes assessment ran (`verify.ts:543–594,1792–1811`). |
| H4, I3 | Copy, module position or stream and sequence ID, ordered record references and usable prefix. Today each observation starts after assembly (`records.ts:376–405,445–457`). |
| H5, I5 | Each sequence's own answer or absence, agreement and full violation prefix. Today only the first count, forbidden verdict and dispute survive. Application counts and displayed model effects do not decide agreement (`verify.ts:900–918`). |
| H6, O21, O22, I6 | Credit per label and fault, including no pair or no trial. Today the probe reads one label's `by` list. Catch reasons, result rank and versions do not select pairs (`verify.ts:1814–1822,1895–1908`). |
| O1–O3 | The selected guard and mode. CI and direct calls with the same inputs reach the same check regardless of argument spelling or eventual exit status (`commands.ts:156–157,252–265`). Today the probe calls it directly in full mode. |
| O5, O18 | Fresh checks, fresh faults with reused proofs, or reuse of all faults. Only the first is exercised (`verify.ts:1386–1398,1428–1431,1781–1798`). |
| O7, O8 | Whether assessment proceeds and the plan of cases then model steps. A completed case failure can still proceed. A state without a step record is skipped, an unreadable step record can stop the check (`checks.ts:690–697`, `verify.ts:1708–1759`). Today the plan is fixed. |
| O13 | Reports by request index, missing reports and stops. Today the probe takes only the second assembled module sequence (`verify.ts:613–625,835–850`, `probe.mjs:59–60`). |
| O14, T3 | Lines available after concurrent writes or interruption, accepted values and consecutive positions per stream and ID. Today the probe sees only assembled records. The reader groups what it finds without locking writers (`records.ts:376–457`). |
| O15 | Copy-wide values, sequence order, batch boundaries and answer positions. Today the probe takes the resulting answers. Each sequence stays in one batch even when incomplete (`records.ts:474–517`, `checks.ts:854–867,886–925`). |
| O16 | Which other translations judge the first one's answered sequences and which answers are absent or disagree. Today only `disputed` remains (`verify.ts:884–918`). |
| O17, I4 | Eligible source, exact opening calls, all stated comparisons and settled violations. Today only the fixed opening varies at the third caller. Coverage and failure diagnostics do not enter the search (`records.ts:540–605`, `verify.ts:1195–1215`). |
| O19, O20 | Separate project and fault searches, with two exclusions on the fault. Today only the fault's search for one witness remains (`verify.ts:1192–1216,1772–1776`). |
| T1 | Project first, then fresh assessments sharing its findings. Today consecutive decisions check the reset alone (`credit.test.mjs:119–129`). |
| T4, T5 | Keep the inputs actually loaded, copied, refused or reused. Today the fixture supplies a fresh project. Concurrent invocations can share files but allocate separate findings (`verify.ts:543–562,1745–1746`). |
| R1 | Reported calls, sources and effects. The fixture relies on fresh starts and truthful reports. It establishes neither general test reach nor isolation of outside state (`verify.ts:1298–1322`). |
| R2 | Real TLC answers, stops and which translations are required. The fixture uses two readings and assumes the tools and translations give the intended judgments (`verify.ts:1730`, `probe.mjs:39–49`). |
| R3 | Process failures matter through surviving records and unanswered sequences. The fixture exercises completed collection and judgment. A timer alone says nothing about which lines survived (`processes.ts:193–246`, `verify.ts:609–675`). |
| R4 | Copy identity, input comparisons and reuse. Today copies are fresh. Linked dependencies and separate reads give no common snapshot (`copy.ts:318–370`, `verify.ts:557–562,1784–1787`). |

| Left out | What shows it |
| --- | --- |
| O4 | Output preparation can prevent a report but supplies no sequence, judgment or credit (`commands.ts:159–195,228–235`). |
| O23 | The record is written after the decision and saves no individual winner. Its effect on later checks belongs to O5 and O18 (`verify.ts:1468–1485`, `record.ts:108–130`). |
| O24, O25 | Printing and publication consume the returned finding. Retained lines and summaries supply no input to the search (`commands.ts:252–265`, `verify.ts:672,1195–1215`). |
| O26 | Cleanup can end the invocation but adds no pair. Surviving child output belongs to O13–O16 (`commands.ts:210–219,269–277`). |
| O27–O30, T6 | Inspection and bundles produce no trial answers. Approval affects pass reasons only, using the approval already read (`src/lib/guards.ts:215–288`, `bundle.ts:314–368`, `verify.ts:1434–1439,1876–1903`). |
| I2 | Once the patch, plan and resulting observations are fixed, the search consults neither patch location nor choice of shortest path (`verify.ts:1195–1215`). |
| T2 | Concurrent preliminary checks settle before copies run. Judgment runs are awaited in turn. Only their results reach the decision (`verify.ts:1574–1578,1645–1658,857–890`). |

#### Paths that share a step

- **Ordinary and full checks (O1–O8, O18, T4, T5, R4).** Both can reach the same fresh trial. An ordinary check can also match the loaded model but miss the fault digest and try faults with only the first judge. A matching combined digest skips trials altogether. Copy comparisons can refuse changed inputs between reads. These differences precede `observe` and remain outstanding.
- **Module and tests (O13, O14, O17, O20, R1, R3).** Both feed `observe` in order. Only the module's own case qualifies by identity. Tests qualify by calls and can open several cases. In `fallback` a test succeeds after the module misses. A later module stop can preserve earlier reports and prevent tests altogether (`verify.ts:609–644,977–995,1198–1202`). The order and outcomes survive, the source and stop do not.
- **Repeated records (I3, I4, T1).** Equal records share a number within a copy (`records.ts:112–118`). Separate observations keep sequences apart and `decide` clears the match even if numbers recur on the next copy. The probe cannot check how positions were assigned before it read them.
- **Whole and interrupted streams (O14–O16, T3).** Equal usable prefixes give the same opening. An accepted value beyond a gap can still extend the domain for every sequence before prefixes are settled (`records.ts:326–332,445–446,474–488`). The model sees the resulting answers through the count and flags.
- **First and later judges (O15, O16, I5, R2).** Earlier batches survive a halt. Another judge can stop in a different batch. A missing later answer and a different position or verdict all bar the sequence through `disputed`. A missing first answer has no observation here. If the entire second run is absent the probe reports no dispute (`probe.mjs:55–75`).
- **Project and fault (O17, O19, O20).** Both search one sequence at a time. A project match bars that label even for a different violation. Independently, identical calls and effects through the violation bar a fault sequence across sources, names and later tails (`verify.ts:776–784,1113–1120,1195–1204`). Neither exclusion reaches `decide`.
- **Several candidates and copies (O20–O22, T1).** For membership, any first success suffices. Later misses cannot undo it. Fields from one sequence cannot complete another's judgment. The search starts over per fault. A caught fault alone supplies no pair (`verify.ts:1202–1215,1814–1822`).

#### Other evidence

The [candidate study](../../../docs/guard-candidates/reference.md#L86-L96) names credit for a case never reproduced. The fixed case checks that loss including split evidence and carry-over. The [defect ledger](../../../docs/guard-candidates/defects.md#L45) assigns the repair `48384910` of `c989a246` to guards-71. A violation already present on the project can still have a complete witness on the fault. The study claims no historical detection for guards-78. The seven patches below are constructed faults.

Separate integration tests cover model-step catches and final fields (`guards-pass.integration.test.ts:257–294`), mixed sources and absent or fault-only openings (`guards-probes.integration.test.ts:244–300`), a violation before a gap (`guards-probes-findings.integration.test.ts:98–118`), disagreement versus application counts (`guards-probes-values.integration.test.ts:131–188`) and project violations with changed names, set order or prefixes (`guards-breaches.integration.test.ts:62–138`). The binding runs only `credit.test.mjs` (`binding.yaml:51`). Those integration sequences supply no observations here.

## The code the rule depends on

The declaration's `code` names two files of `src/guards/`; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`verify.ts`](../../../src/guards/verify.ts) | `assess()` finds, on a kept fault's copy, each forbidden case the fault reproduced from TLC's answers for each sequence seen for the case and the fields its steps state; `check()` gathers each fault's reproductions on its own copy. Every kept fault but `event-only` patches it. |
| [`records.ts`](../../../src/guards/records.ts) | `caseOpenings()` finds the test sequences that open with a case, and `stepFailure()` compares a case's stated fields with a sequence's records, every step of a forbidden case's reproduction included. |

## Kept faults

| Fault | Forbidden cases it reproduces in a full run |
| --- | --- |
| `skip-final-fields` | a different holder counts, a refusal counts, two sequences count as one, credit carries over |
| `event-only` | another requester counts |
| `forbidden-prefix` | an earlier breach counts, a missing waiter counts, and the four `skip-final-fields` reproduces: one defect, judging a violation anywhere in the case, needs both of its lines, the looser count and the comparison up to the violation; with the first alone a missing waiter is still refused |
| `said-unchecked` | an unforbidden result counts |
| `first-answer` | a disputed result counts |
| `split-evidence` | two sequences count as one |
| `cumulative-credit` | credit carries over |

## Translations

The three translations came from the other branch's drafting; the files do not show whether separate agents drafted them, and none carries the first-line mark of one agent drafting them all. The case `an unforbidden result counts` was added after they were drafted; each already forbids it, since each credits only a sequence at which TLC said `"forbidden"`.

## Sinks

`sinks` names `reproduced.push(`, the one place in [`verify.ts`](../../../src/guards/verify.ts) where a copy is credited with a forbidden case.
No file of `src` outside the code above holds it, so nothing is held apart.
