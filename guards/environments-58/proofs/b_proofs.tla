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
<1>2. T!After(s, e) = s
  BY <1>1 DEF T!After, T!While
<1> QED BY <1>1, <1>2 DEF T!Effect, T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record and b's record hold the same file and the same placement
\* record, and no file holds both a derivation and the reader's text.
Same(x, y) ==
  /\ x.derived = y.derived
  /\ x.kept = y.kept
  /\ x.record = y.rec
  /\ (x.kept = Missing \/ x.derived = Missing)

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2>1. F!While(x, e) = T!While(y, e)
    BY DEF Same, F!While, T!While, F!Stands, T!Stands, F!Edited,
           T!IsDerivation, T!IsRecorded, F!Target, T!Target
  <2>2. CASE T!While(y, e)
    <3>1. F!After(x, e) = x BY <1>1, <2>1, <2>2 DEF F!After, F!While
    <3>2. T!After(y, e) = y BY <1>1, <2>2 DEF T!After, T!While
    <3> QED BY <3>1, <3>2
  <2>3. CASE ~T!While(y, e)
    <3>1. F!After(x, e) =
            IF F!Target(e) # Missing
            THEN [derived |-> F!Target(e), kept |-> Missing, record |-> F!Target(e)]
            ELSE [derived |-> Missing, kept |-> Missing, record |-> Missing]
      BY <1>1, <2>1, <2>3 DEF F!After, F!While
    <3>2. T!After(y, e) =
            IF T!Target(e) # Missing
            THEN [derived |-> T!Target(e), kept |-> Missing, rec |-> T!Target(e)]
            ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
      BY <1>1, <2>3 DEF T!After, T!While, T!IsDerivation, T!IsRecorded, T!Stands
    <3>3. F!Target(e) = T!Target(e) BY DEF F!Target, T!Target
    <3> QED BY <3>1, <3>2, <3>3 DEF Same
  <2> QED BY <2>2, <2>3
<1>2. CASE e.event = "write"
  BY <1>2 DEF Same, F!After, T!After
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
<1>1. F!When(e) = T!When(e) BY DEF F!When, T!When
<1>2. e.event = "install" => F!While(x, e) = T!While(y, e)
  BY DEF Same, F!While, T!While, F!Stands, T!Stands, F!Edited,
         T!IsDerivation, T!IsRecorded, F!Target, T!Target
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. Same(F!After(x, e), T!After(y, e)) BY StepSame
  <2> QED BY <2>1 DEF Same, Events, F!Effect, T!Effect
<1>4. \A f : F!Shall(x, e, f) = T!Shall(y, e, f) BY DEF Same, F!Shall, T!Shall
<1> QED BY <1>1, <1>2, <1>3, <1>4 DEF F!Legal, T!Legal, F!When, T!When

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
