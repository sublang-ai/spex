---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any values.
EXTENDS SpexStatements_a, TLAPS

\* A file that holds the command's own bytes is last known to hold them.
Known(held, seen) == held = T!Ours => seen = T!Ours

\* The state is a record of six fields, each file is Known, and while the
\* command waits for the index it has written neither file.
Inv(s) ==
  /\ s = [phase |-> s.phase, add |-> s.add,
          requests |-> s.requests, lock |-> s.lock,
          requestsSeen |-> s.requestsSeen, lockSeen |-> s.lockSeen]
  /\ s.add \in BOOLEAN
  /\ Known(s.requests, s.requestsSeen)
  /\ Known(s.lock, s.lockSeen)
  /\ s.phase = "index" => s.requestsSeen # T!Ours /\ s.lockSeen # T!Ours

\* What someone else leaves in a file is never the command's own bytes.
LEMMA OthersNotOurs ==
  /\ T!Absent # T!Ours
  /\ \A t : T!Given(t) # T!Ours
  /\ \A to : T!FromElse(to) # T!Ours
BY DEF T!Absent, T!Given, T!Ours, T!FromElse

LEMMA EditedKnown ==
  ASSUME NEW held, NEW seen, NEW x, NEW n, Known(held, seen)
  PROVE  Known(T!Edited(held, x, n), seen)
BY OthersNotOurs DEF Known, T!Edited

\* A Known file found as its label says respects the rule, undone or not.
LEMMA LabelRespects ==
  ASSUME NEW held, NEW seen, Known(held, seen)
  PROVE  /\ T!Respects(held, seen, T!Label(held))
         /\ \A undo : T!Respects(held, seen, T!Undone(held, seen, undo))
BY DEF Known, T!Respects, T!Label, T!Undone

LEMMA InvStart == Inv(T!Start)
BY OthersNotOurs DEF Inv, Known, T!Start, T!Blank

LEMMA InvEnded == Inv(T!Blank("ended"))
BY OthersNotOurs DEF Inv, Known, T!Blank

LEMMA InvStep ==
  ASSUME NEW s, NEW e \in Events, Inv(s)
  PROVE  Inv(T!After(s, e))
<1>1. CASE e.event = "edit"
  BY <1>1, OthersNotOurs DEF Inv, Known, T!After
<1>2. CASE e.event = "begin"
  <2>1. e.add \in BOOLEAN BY <1>2 DEF Events
  <2>2. T!AtBegin(e) # T!Ours BY OthersNotOurs DEF T!AtBegin
  <2>3. \A n : T!Edited(T!AtBegin(e), e.early, n) # T!Ours
    BY <2>2, OthersNotOurs DEF T!Edited
  <2> QED BY <1>2, <2>1, <2>2, <2>3 DEF Inv, Known, T!After
<1>3. CASE e.event = "resolve"
  BY <1>3, InvEnded DEF Inv, Known, T!After
<1>4. CASE e.event = "finish"
  BY <1>4, InvEnded DEF T!After
<1> QED BY <1>1, <1>2, <1>3, <1>4 DEF Events

\* As the index arrives, each file holds what someone else left there, now or
\* after the edit at the write, unless it stands at its write as last known.
LEMMA ResolvedCases ==
  ASSUME NEW s, NEW e
  PROVE  /\ \/ T!Resolved(s, e).requests = T!Edited(s.requests, e.atWrite, "requests")
            \/ T!Resolved(s, e).requests = s.requests
            \/ T!Edited(s.requests, e.atWrite, "requests") = s.requestsSeen
         /\ \/ T!Resolved(s, e).lock = T!Edited(s.lock, e.atWrite, "lock")
            \/ T!Resolved(s, e).lock = s.lock
            \/ T!Edited(s.lock, e.atWrite, "lock") = s.lockSeen
BY DEF T!Resolved

LEMMA InvRule ==
  ASSUME NEW s, Inv(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!Legal(s, e), T!When(e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "resolve"
  <2>1. s.phase = "index" BY <1>1 DEF T!Legal
  <2>2. s.requests # T!Ours /\ s.lock # T!Ours BY <2>1 DEF Inv, Known
  <2>3. /\ T!Edited(s.requests, e.atWrite, "requests") # T!Ours
        /\ T!Edited(s.lock, e.atWrite, "lock") # T!Ours
    BY <2>2, OthersNotOurs DEF T!Edited
  <2>4. s.add \/ T!Edited(s.requests, e.atWrite, "requests") = s.requests
    BY <1>1 DEF T!Legal, T!Edited
  <2>5. /\ T!Respects(T!Edited(s.requests, e.atWrite, "requests"), s.requestsSeen,
                      T!Label(T!Resolved(s, e).requests))
        /\ T!Respects(T!Edited(s.lock, e.atWrite, "lock"), s.lockSeen,
                      T!Label(T!Resolved(s, e).lock))
    BY <2>2, <2>3, <2>4, ResolvedCases DEF T!Respects, T!Label
  <2> QED BY <1>1, <2>5 DEF T!Shall, T!Effect
<1>2. CASE e.event = "finish"
  <2>1. /\ Known(T!Edited(s.requests, e.late, "requests"), s.requestsSeen)
        /\ Known(T!Edited(s.lock, e.late, "lock"), s.lockSeen)
    BY EditedKnown DEF Inv
  <2> QED BY <1>2, <2>1, LabelRespects DEF Inv, T!Shall, T!Effect
<1> QED BY <1>1, <1>2 DEF T!When

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => Inv(state) BY InvStart DEF RuleInit
<1>2. Inv(state) /\ [RuleNext]_state => Inv(state)'
  BY InvStep DEF RuleNext, Inv, Known
<1>3. Inv(state) => RuleAt(state) BY InvRule
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec
====
