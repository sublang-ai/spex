---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* No state the model reaches holds both a derivation and a reader's text.
OneOf(s) == s.kept = Missing \/ s.derived = Missing

\* Each event leads from such a state to such a state.
LEMMA StepOneOf ==
  ASSUME NEW s, NEW e \in Events, OneOf(s)
  PROVE  OneOf(T!After(s, e))
<1>1. CASE e.event = "install" BY <1>1 DEF OneOf, T!After, T!Places
<1>2. CASE e.event = "write" BY <1>2 DEF OneOf, T!After
<1>3. CASE e.event = "forget" BY <1>3 DEF OneOf, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

\* The rule holds of the model's effect in every such state.
LEMMA RuleOneOf ==
  ASSUME NEW s, OneOf(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. CASE s.kept # Missing
  <2>1. s.derived = Missing BY <1>2 DEF OneOf
  <2>2. T!After(s, e) = s BY <1>1, <1>2 DEF T!After
  <2> QED BY <1>1, <1>2, <2>1, <2>2 DEF T!Effect, T!Shall
<1>3. CASE s.kept = Missing
  <2>1. /\ s.derived # Missing
        /\ ~(T!Places(e) /\ e.holds = s.derived)
        /\ ~(s.rec # Missing /\ s.rec = s.derived)
    BY <1>3 DEF T!While
  <2>2. T!After(s, e) = s BY <1>1, <1>3, <2>1 DEF T!After
  <2> QED BY <1>1, <1>3, <2>2 DEF T!Effect, T!Shall
<1> QED BY <1>2, <1>3

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => OneOf(state) BY DEF RuleInit, OneOf, T!Start
<1>2. OneOf(state) /\ [RuleNext]_state => OneOf(state)'
  BY StepOneOf DEF RuleNext, OneOf
<1>3. OneOf(state) => RuleAt(state) BY RuleOneOf
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a and b reach the same state, and it holds no derivation beside a reader's text.
Same(x, y) == x = y /\ OneOf(y)

\* From one state, each event leads a and b to the same state.
LEMMA StepEqual ==
  ASSUME NEW s, NEW e \in Events
  PROVE  F!After(s, e) = T!After(s, e)
<1>1. CASE e.event = "install"
  <2>1. F!Placing(e) = T!Places(e) BY <1>1 DEF Events, F!Placing, T!Places
  <2> QED BY <1>1, <2>1 DEF F!After, F!InstallAfter, T!After
<1>2. CASE e.event = "write" BY <1>2 DEF F!After, T!After
<1>3. CASE e.event = "forget" BY <1>3 DEF F!After, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
BY StepEqual, StepOneOf DEF Same

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1> SUFFICES ASSUME NEW e \in Events
             PROVE  /\ F!Legal(x, e) = T!Legal(y, e)
                    /\ F!Legal(x, e) =>
                         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
                         /\ F!Effect(x, e) = T!Effect(y, e)
                         /\ (F!When(e) /\ F!While(x, e)) =>
                              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt
<1>0. x = y /\ OneOf(y) BY DEF Same
<1>1. F!Legal(x, e) = TRUE /\ T!Legal(y, e) = TRUE BY DEF Events, F!Legal, T!Legal
<1>2. F!After(x, e) = T!After(y, e) BY <1>0, StepEqual
<1>3. F!Effect(x, e) = T!Effect(y, e) BY <1>2, <1>0 DEF Events, F!Effect, T!Effect
<1>5. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  <2>1. CASE e.event = "install"
    <3>1. F!Placing(e) = T!Places(e) BY <2>1 DEF Events, F!Placing, T!Places
    <3> QED BY <1>0, <3>1 DEF OneOf, F!When, T!When, F!While, T!While,
                              F!FileStands, F!IsWouldPlace, F!IsRecorded
  <2>2. CASE e.event # "install" BY <2>2 DEF F!When, T!When
  <2> QED BY <2>1, <2>2
<1>6. ASSUME NEW f \in Effects(e)
      PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
  BY <1>0 DEF OneOf, F!Shall, T!Shall
<1> QED BY <1>1, <1>3, <1>5, <1>6

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, OneOf, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
