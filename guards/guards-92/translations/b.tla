---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The state of the model:
\*   words: the words of the rule as its spec package holds them now;
\*   recorded: whether the guard has an approval record;
\*   approved: the words whose digest that record holds, which are the
\*     words the last review printed. Read only where recorded is TRUE;
\*     until then it only repeats the starting words.
\* The check record is not kept: by the declaration, what a run takes
\* from it is no part of the events and changes nothing of when a guard
\* passes (record.ts, readRecord; verify.ts, checkGuard, reads the
\* approval record on every run whatever the check record holds).

\* declaration, reword: at first the words are "first", and the guard has
\* no approval record.
Start == [words |-> "first", recorded |-> FALSE, approved |-> "first"]

\* A person can change the words, run spex approve and run spex verify at
\* any time, with a record or without one. Only an event that is none of
\* the three cannot happen.
Legal(s, e) == e.event \in {"reword", "approve", "verify"}

\* The words that stand once a change made during the event, if any, is
\* done: the words the change gives, else the words as they were.
WordsThen(s, e) == IF e.during = Missing THEN s.words ELSE e.during

\* approval.ts, compareApproval; guards-19: the inputs stand approved only
\* where there is a record and it holds the digest of these words.
ApprovedAs(s, w) == s.recorded /\ s.approved = w

After(s, e) ==
  CASE e.event = "reword" ->
         \* The person edits the item. No record is written.
         [words |-> e.to, recorded |-> s.recorded, approved |-> s.approved]
    [] e.event = "approve" ->
         \* commands.ts, approve: the guard is loaded once, the review
         \* prints it, and prepareApproval has already made the text of the
         \* record from the inputs loaded. So the record holds the words
         \* printed, not those a change during the review leaves. Where the
         \* file holds the same bytes already it stays, which is the same.
         [words |-> WordsThen(s, e), recorded |-> TRUE, approved |-> s.words]
    [] OTHER ->
         \* commands.ts, verify; verify.ts, checkGuard: a run writes the
         \* check record alone, never the approval record. A change of the
         \* words while it checks another guard stays.
         [words |-> WordsThen(s, e), recorded |-> s.recorded, approved |-> s.approved]

Effect(s, e) ==
  CASE e.event = "verify" ->
         \* verify.ts, checkGuard: loadGuard reads the items when the turn of
         \* this guard comes, so after a change made while another guard was
         \* checked, and compareApproval compares those with the record.
         \* verify.ts, check and passes: the guard passes only with no reason
         \* against it. Not approved is one, and each condition found short
         \* gives one: failed cases, translations that differ or were not
         \* compared, another result, a kept fault not caught, a forbidden
         \* case reproduced by no kept fault. --full decides only which
         \* checks run.
         [passes |-> ApprovedAs(s, WordsThen(s, e)) /\ e.short = {}]
    [] OTHER ->
         \* reword and approve declare no effect field.
         <<>>

\* guards-25: when spex verify has checked a guard.
When(e) == e.event = "verify"

\* guards-25 has no Where and no While clause.
While(s, e) == TRUE

\* guards-25: it shall find that the guard passes only where all of these
\* hold. A finding that it does not pass is never what this forbids.
Shall(s, e, f) ==
  f.passes =>
    \* its inputs are approved, guards-19: the words this run checks are
    \* the words the last review printed and its record holds
    /\ ApprovedAs(s, WordsThen(s, e))
    \* every other condition: the cases, the agreement of the translations,
    \* the result, every kept fault caught, every forbidden case reproduced;
    \* those the declaration leaves out hold in every run
    /\ e.short = {}
====
