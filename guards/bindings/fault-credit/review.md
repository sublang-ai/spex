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
- runs with `--revise`, which call an agent, without `--full`, or of several guards: the credit is found by the same code.

The probe depends on how the copy's build is laid out, and a refactor there fails the binding rather than showing a difference:

- a module-resolution hook (`node:module` `registerHooks`) swaps `./checks.js` under `dist/guards/verify.js`, so a move of `judgeRecords` or a change of that import breaks it;
- it finds the judgments by the TLC run names `records-<fault>` and `records-<fault>@b`, and skips the module's sequence at index 1, the forbidden case's place in item order;
- it imports the compiled integration-test fixtures `dist/guards/guards-fixture.test.js` and `dist/guards/guards-probes-fixture.test.js`, so a change to those fixtures changes the inner project.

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
