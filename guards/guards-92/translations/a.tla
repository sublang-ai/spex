---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The state:
\*   words    - the words of the guard's rule, as its spec package holds them now;
\*   approved - the words the approval record holds the digest of, which are the
\*              words the person reviewed: a set of one, or empty where there is
\*              no approval record.
\* The check record is no part of the state: checkGuard and check in
\* code/src/guards/verify.ts use it only to choose which checks run, and compare
\* the inputs with approval.json in every run.

\* The declaration: at first the words are "first", and the guard has no
\* approval record.
Start == [words |-> "first", approved |-> {}]

\* The words once the change someone makes while the command runs, if any, is
\* made. Used for the approve and verify events alone.
WordsOnceChanged(s, e) == IF e.during = Missing THEN s.words ELSE e.during

\* A person can edit the spec package, run spex approve and run spex verify at
\* any time, whatever was approved, recorded or found before.
Legal(s, e) == TRUE

After(s, e) ==
  \* The declaration, reword: the spec package holds other words. The approval
  \* record stays as it was.
  CASE e.event = "reword" ->
         [words |-> e.to, approved |-> s.approved]
    \* commands.ts, approve: loadGuard reads the words, prepareApproval makes the
    \* record's text from them before the review is printed, and record.write
    \* writes that text after it. A change made in between is not recorded.
    [] e.event = "approve" ->
         [words |-> WordsOnceChanged(s, e), approved |-> {s.words}]
    \* verify.ts, checkGuard: a run writes no spec item and no approval record.
    \* Only what someone changes meanwhile stays.
    [] e.event = "verify" ->
         [words |-> WordsOnceChanged(s, e), approved |-> s.approved]
    [] OTHER -> s

Effect(s, e) ==
  \* verify.ts, checkGuard: the guard is loaded when its turn comes, after the
  \* guards before it, and compareApproval (approval.ts) compares the words then
  \* loaded with the approval record; without a record it is not approved.
  \* verify.ts, check and passes: each of these adds a reason, and the guard
  \* passes only without a reason: not approved, the check of cases failed, the
  \* translations differ or were not compared, another result than the passing
  \* one, a kept fault not caught, a forbidden case no kept fault reproduces.
  \* Whether --full is given adds no reason and takes none away.
  CASE e.event = "verify" ->
         [passes |-> /\ WordsOnceChanged(s, e) \in s.approved
                     /\ e.short = {}]
    \* The declaration: reword and approve have no effect field.
    [] OTHER -> <<>>

\* guards-25: "When spex verify has checked a guard".
When(e) == e.event = "verify"

\* guards-25 has no Where clause and no While clause.
While(s, e) == TRUE

\* guards-25: "it shall find that the guard passes only where all of these hold".
Shall(s, e, f) ==
  f.passes =>
    \* guards-25, first condition, with guards-19: its inputs are approved, the
    \* words this run checks being those the person approved.
    /\ WordsOnceChanged(s, e) \in s.approved
    \* guards-25, second to sixth conditions: every case as marked, the
    \* translations in agreement, the result, every kept fault caught, every
    \* forbidden case reproduced. None was found not to hold.
    /\ e.short = {}
====
