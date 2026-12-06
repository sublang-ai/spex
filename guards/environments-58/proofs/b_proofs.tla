---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!After(s, e) = s BY <1>1 DEF T!After, T!While
<1>3. T!Effect(s, e) = [derived |-> s.derived, kept |-> s.kept]
  BY <1>1, <1>2 DEF T!Effect
<1> QED BY <1>3 DEF T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's state and b's state hold the same three fields, no file standing
\* leaves no record, and a file holds a derivation or text, not both.
Same(x, y) ==
  /\ x.derived = y.derived
  /\ x.kept = y.kept
  /\ x.rec = y.rec
  /\ (x.derived = Missing /\ x.kept = Missing) => x.rec = Missing
  /\ (x.derived = Missing \/ x.kept = Missing)

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2>0. e \in [event : {"install"}, holds : (Version \cup {Missing}), providing : BOOLEAN]
    BY <1>1 DEF Events
  <2>1. CASE e.holds # Missing /\ e.providing
    <3>1. F!Placing(e) = e.holds /\ T!Places(e) BY <2>0, <2>1 DEF F!Placing, T!Places
    <3> QED BY <1>1, <2>1, <3>1
         DEF Same, F!After, T!After, T!Stands, T!IsDerivation, T!IsRecorded
  <2>2. CASE ~(e.holds # Missing /\ e.providing)
    <3>1. F!Placing(e) = Missing /\ ~T!Places(e) BY <2>0, <2>2 DEF F!Placing, T!Places
    <3> QED BY <1>1, <2>2, <3>1
         DEF Same, F!After, T!After, T!Stands, T!IsDerivation, T!IsRecorded
  <2> QED BY <2>1, <2>2
<1>2. CASE e.event = "write"
  <2>0. e \in [event : {"write"}, to : Text] BY <1>2 DEF Events
  <2>1. e.to # Missing BY <2>0, TextNotMissing
  <2> QED BY <1>2, <2>1 DEF Same, F!After, T!After
<1>3. CASE e.event = "forget"
  BY <1>3 DEF Same, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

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
<1>1. Same(F!After(x, e), T!After(y, e)) BY StepSame
<1>2. F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "install" BY <1>1, <2>1 DEF Same, F!Effect, T!Effect
  <2>2. CASE e.event = "write" BY <2>2 DEF F!Effect, T!Effect
  <2>3. CASE e.event = "forget" BY <2>3 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>3. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  <2>1. CASE e.event = "install"
    <3>0. e \in [event : {"install"}, holds : (Version \cup {Missing}), providing : BOOLEAN]
      BY <2>1 DEF Events
    <3>1. CASE e.holds # Missing /\ e.providing
      <4>1. F!Placing(e) = e.holds /\ T!Places(e) BY <3>0, <3>1 DEF F!Placing, T!Places
      <4> QED BY <2>1, <3>1, <4>1
           DEF Same, F!When, T!When, F!While, T!While, T!Stands, T!IsDerivation, T!IsRecorded
    <3>2. CASE ~(e.holds # Missing /\ e.providing)
      <4>1. F!Placing(e) = Missing /\ ~T!Places(e) BY <3>0, <3>2 DEF F!Placing, T!Places
      <4> QED BY <2>1, <3>2, <4>1
           DEF Same, F!When, T!When, F!While, T!While, T!Stands, T!IsDerivation, T!IsRecorded
    <3> QED BY <3>1, <3>2
  <2>2. CASE e.event # "install" BY <2>2 DEF F!When, T!When
  <2> QED BY <2>1, <2>2
<1>4. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF Same, F!Shall, T!Shall
<1> QED BY <1>2, <1>3, <1>4 DEF F!Legal, T!Legal

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
