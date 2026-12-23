---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a,
\* for any pairs.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "fail"
  <2>1. e.busy \in BOOLEAN BY <1>1 DEF Events
  <2> QED BY <1>1, <2>1 DEF T!Shall, T!Effect, T!After, T!RollsBack, T!Ended
<1>2. CASE e.event = "answer"
  BY <1>2 DEF T!Shall, T!Effect, T!After, T!Ended
<1> QED BY <1>1, <1>2 DEF T!When

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* The state each translation keeps is a record of its four fields.
Whole(s) == s = [phase |-> s.phase, slot |-> s.slot,
                 issued |-> s.issued, displaced |-> s.displaced]

\* The two phases name the same point of the login.
SamePhase(p, q) ==
  \/ p = "idle" /\ q = "ended"
  \/ p = "stored" /\ q = "recording"
  \/ p = "asked" /\ q = "asked"

\* The two states hold the same pairs at the same point of the login.
Same(x, y) ==
  /\ Whole(x) /\ Whole(y)
  /\ SamePhase(x.phase, y.phase)
  /\ x.slot = y.slot
  /\ x.issued = y.issued
  /\ x.displaced = y.displaced

\* A login that ended leaves the same state in both.
LEMMA EndSame == ASSUME NEW v PROVE Same(F!Idle(v), T!Ended(v))
BY DEF Same, Whole, SamePhase, F!Idle, T!Ended

LEMMA EventNames ==
  ASSUME NEW e \in Events
  PROVE  e.event \in {"outside", "signin", "fail", "answer"}
BY DEF Events

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "outside"
  <2>1. F!After(x, e) = [x EXCEPT !.slot = e.pair] BY <1>1 DEF F!After
  <2>2. T!After(y, e) = [y EXCEPT !.slot = e.pair] BY <1>1 DEF T!After
  <2>3. [x EXCEPT !.slot = e.pair] =
          [phase |-> x.phase, slot |-> e.pair,
           issued |-> x.issued, displaced |-> x.displaced]
    BY DEF Same, Whole
  <2>4. [y EXCEPT !.slot = e.pair] =
          [phase |-> y.phase, slot |-> e.pair,
           issued |-> y.issued, displaced |-> y.displaced]
    BY DEF Same, Whole
  <2> QED BY <2>1, <2>2, <2>3, <2>4 DEF Same, Whole
<1>2. CASE e.event = "signin"
  BY <1>2 DEF Same, Whole, SamePhase, F!After, T!After
<1>3. CASE e.event = "fail"
  <2>1. F!PutsBack(x, e) = T!RollsBack(y, e)
    BY DEF Same, F!PutsBack, T!RollsBack
  <2>2. CASE F!PutsBack(x, e)
    BY <1>3, <2>1, <2>2 DEF Same, Whole, SamePhase, F!After, T!After
  <2>3. CASE ~F!PutsBack(x, e)
    <3>1. F!After(x, e) = F!Idle(x.slot) BY <1>3, <2>3 DEF F!After
    <3>2. T!After(y, e) = T!Ended(y.slot) BY <1>3, <2>1, <2>3 DEF T!After
    <3> QED BY <3>1, <3>2, EndSame DEF Same
  <2> QED BY <2>2, <2>3
<1>4. CASE e.event = "answer"
  <2>1. F!After(x, e) = F!Idle(x.slot) BY <1>4 DEF F!After
  <2>2. T!After(y, e) = T!Ended(y.slot) BY <1>4 DEF T!After
  <2> QED BY <2>1, <2>2, EndSame DEF Same
<1> QED BY <1>1, <1>2, <1>3, <1>4, EventNames

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1> SUFFICES ASSUME NEW e \in Events
    PROVE /\ F!Legal(x, e) = T!Legal(y, e)
          /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
          /\ F!Effect(x, e) = T!Effect(y, e)
          /\ \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt
<1>1. F!Legal(x, e) = T!Legal(y, e)
  BY EventNames DEF Same, SamePhase, F!Legal, T!Legal
<1>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY EventNames DEF Same, SamePhase, F!When, T!When, F!While, T!While
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. F!After(x, e).slot = T!After(y, e).slot BY StepSame DEF Same
  <2>2. F!PutsBack(x, e) = T!RollsBack(y, e)
    BY DEF Same, F!PutsBack, T!RollsBack
  <2>3. x.issued = y.issued BY DEF Same
  <2> QED BY <2>1, <2>2, <2>3, EventNames DEF F!Effect, T!Effect
<1>4. ASSUME NEW f \in Effects(e) PROVE F!Shall(x, e, f) = T!Shall(y, e, f)
  <2>1. CASE e.event = "fail"
    <3>1. e.busy \in BOOLEAN BY <2>1 DEF Events
    <3> QED BY <2>1, <3>1 DEF Same, F!Shall, F!ShallAtFail, T!Shall
  <2>2. CASE e.event = "answer"
    BY <2>2 DEF Same, F!Shall, F!ShallAtAnswer, T!Shall
  <2>3. CASE e.event \in {"outside", "signin"}
    BY <2>3 DEF F!Shall, T!Shall
  <2> QED BY <2>1, <2>2, <2>3, EventNames
<1> QED BY <1>1, <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY EndSame DEF AgreeInit, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  <2> SUFFICES ASSUME Same(first, other), [AgreeNext]_<<first, other>>
               PROVE  Same(first', other')
    BY DEF Same, Whole
  <2>1. CASE AgreeNext BY <2>1, StepSame DEF AgreeNext
  <2>2. CASE UNCHANGED <<first, other>> BY <2>2
  <2> QED BY <2>1, <2>2
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
