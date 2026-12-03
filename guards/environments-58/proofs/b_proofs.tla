---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* Proofs for translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* Where an edited file stands, an install leaves the state as it is.
LEMMA InstallKeeps ==
  ASSUME NEW s, NEW e \in Events, e.event = "install", T!While(s, e)
  PROVE  T!After(s, e) = s
BY DEF T!After, T!While

\* At any state, at any legal event where the rule applies, b's effect obeys it.
LEMMA RuleAtAny == ASSUME NEW s PROVE RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!After(s, e) = s BY <1>1, InstallKeeps
<1> QED BY <1>1, <1>2 DEF T!Effect, T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAtAny
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's state and b's hold the same file, and the same record wherever a
\* derived copy stands; where none stands the record is never read.
Same(x, y) ==
  /\ x.derived = y.derived
  /\ x.kept = y.kept
  /\ (x.derived # Missing => x.record = y.rec)

\* From two such states, the two translations find the same edited file.
LEMMA SameEdited ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  F!While(x, e) = T!Edited(y, e)
BY DEF Same, F!While, T!Edited, F!Stands, T!Stands, F!IsDerivation, F!IsRecorded,
       F!Target, T!Target

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>0. F!While(x, e) = T!Edited(y, e) BY SameEdited
<1>1. CASE e.event = "install"
  <2>1. CASE T!Edited(y, e)
    <3>1. F!After(x, e) = x BY <1>0, <1>1, <2>1
            DEF F!After, F!While, F!Stands, F!IsDerivation, F!IsRecorded
    <3>2. T!After(y, e) = y BY <1>1, <2>1 DEF T!After
    <3> QED BY <3>1, <3>2
  <2>2. CASE ~T!Edited(y, e) /\ T!Target(e) # Missing
    <3>1. F!After(x, e) = [derived |-> F!Target(e), kept |-> Missing, record |-> F!Target(e)]
      BY <1>0, <1>1, <2>2 DEF F!After, F!While, F!Stands, F!IsDerivation, F!IsRecorded,
                             F!Target, T!Target
    <3>2. T!After(y, e) = [derived |-> T!Target(e), kept |-> Missing, rec |-> T!Target(e)]
      BY <1>1, <2>2 DEF T!After
    <3> QED BY <3>1, <3>2 DEF Same, F!Target, T!Target
  <2>3. CASE ~T!Edited(y, e) /\ T!Target(e) = Missing
    <3>1. F!After(x, e).derived = Missing /\ F!After(x, e).kept = Missing
      BY <1>0, <1>1, <2>3 DEF F!After, F!While, F!Stands, F!IsDerivation, F!IsRecorded,
                             F!Target, T!Target
    <3>2. T!After(y, e) = [derived |-> Missing, kept |-> Missing, rec |-> Missing]
      BY <1>1, <2>3 DEF T!After
    <3> QED BY <3>1, <3>2 DEF Same
  <2> QED BY <2>1, <2>2, <2>3
<1>2. CASE e.event = "write" BY <1>2 DEF Same, F!After, T!After
<1>3. CASE e.event = "forget" BY <1>3 DEF Same, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1> SUFFICES ASSUME NEW e \in Events
             PROVE  /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
                    /\ F!Effect(x, e) = T!Effect(y, e)
                    /\ (F!When(e) /\ F!While(x, e)) =>
                         \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt, F!Legal, T!Legal
<1>1. F!While(x, e) = T!While(y, e) BY SameEdited DEF T!While
<1>2. Same(F!After(x, e), T!After(y, e)) BY StepSame
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "install" BY <1>2, <2>1 DEF F!Effect, T!Effect, Same
  <2>2. CASE e.event = "write" BY <2>2 DEF F!Effect, T!Effect
  <2>3. CASE e.event = "forget" BY <2>3 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>4. \A f : F!Shall(x, e, f) = T!Shall(y, e, f) BY DEF Same, F!Shall, T!Shall
<1> QED BY <1>1, <1>3, <1>4 DEF F!When, T!When

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
