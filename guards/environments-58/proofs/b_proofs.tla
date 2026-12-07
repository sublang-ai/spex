---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "install" BY DEF T!When
<1>2. T!After(s, e) = s
  BY <1>1 DEF T!After, T!While, T!Provides, T!Stands, T!Recorded
<1> QED BY <1>1, <1>2 DEF T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record and b's record hold the same file and the same record entry.
SameState(x, y) == x.fd = y.d /\ x.fk = y.k /\ x.rec = y.rec

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, SameState(x, y)
  PROVE  SameState(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2>1. CASE F!Provides(e)
    <3>1. T!Provides(e) BY <2>1 DEF F!Provides, T!Provides
    <3> QED BY <1>1, <2>1, <3>1 DEF SameState, F!After, T!After, F!HasFile, T!Stands,
                                    F!AsRecorded, T!Recorded
  <2>2. CASE ~F!Provides(e)
    <3>1. ~T!Provides(e) BY <2>2 DEF F!Provides, T!Provides
    <3> QED BY <1>1, <2>2, <3>1 DEF SameState, F!After, T!After, F!AsRecorded, T!Recorded
  <2> QED BY <2>1, <2>2
<1>2. CASE e.event = "write" BY <1>2 DEF SameState, F!After, T!After
<1>3. CASE e.event = "forget" BY <1>3 DEF SameState, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, SameState(x, y)
  PROVE  AgreeAt(x, y)
<1> SUFFICES ASSUME NEW e \in Events
             PROVE  /\ F!Legal(x, e) = T!Legal(y, e)
                    /\ F!Legal(x, e) =>
                         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
                         /\ F!Effect(x, e) = T!Effect(y, e)
                         /\ (F!When(e) /\ F!While(x, e)) =>
                              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt
<1>0. SameState(F!After(x, e), T!After(y, e)) BY StepSame
<1>1. F!Legal(x, e) = T!Legal(y, e) BY DEF Events, F!Legal, T!Legal
<1>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY DEF SameState, F!When, T!When, F!While, T!While, F!Provides, T!Provides,
         F!HasFile, T!Stands, F!AsRecorded, T!Recorded
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "install" BY <1>0, <2>1 DEF SameState, F!Effect, T!Effect
  <2>2. CASE e.event = "write" BY <2>2 DEF F!Effect, T!Effect
  <2>3. CASE e.event = "forget" BY <2>3 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>4. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF SameState, F!Shall, T!Shall
<1> QED BY <1>1, <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => SameState(first, other) BY DEF AgreeInit, SameState, F!Start, T!Start
<1>2. SameState(first, other) /\ [AgreeNext]_<<first, other>> => SameState(first, other)'
  BY StepSame DEF AgreeNext, SameState
<1>3. SameState(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
