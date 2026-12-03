---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!After(s, e) = s BY <1>1 DEF T!While, T!After, T!InstallAfter
<1> QED BY <1>1, <1>2 DEF T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* What c's reachable states hold: at most one of derived and kept, and no
\* record where no file stands.
Inv(y) ==
  /\ y.derived = Missing \/ y.kept = Missing
  /\ ~T!FileStands(y) => y.rec = Missing

\* a's record and c's record hold the same file and the same placement record.
Same(x, y) ==
  /\ x.derived = y.derived
  /\ x.kept = y.kept
  /\ x.record = y.rec
  /\ Inv(y)

\* At two such states, a's edited file is c's file the rule applies to.
LEMMA WhileSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, e.event = "install", Same(x, y)
  PROVE  (F!Stands(x) /\ F!Edited(x, e)) = T!While(y, e)
<1>1. e.holds \in Version \cup {Missing} /\ e.providing \in BOOLEAN BY DEF Events
<1> QED BY <1>1 DEF Same, Inv, F!Stands, F!Edited, F!Target, T!While, T!FileStands,
                    T!IsDeriv, T!Target

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2>1. (F!Stands(x) /\ F!Edited(x, e)) = T!While(y, e) BY <1>1, WhileSame
  <2>2. F!Target(e) = T!Target(e) BY DEF F!Target, T!Target
  <2>3. CASE T!While(y, e)
    BY <1>1, <2>1, <2>3 DEF F!After, T!After, T!InstallAfter, T!While
  <2>4. CASE ~T!While(y, e) /\ T!FileStands(y)
    BY <1>1, <2>1, <2>2, <2>4 DEF F!After, T!After, T!InstallAfter, T!While, Same, Inv,
       T!FileStands, T!IsDeriv, F!Stands
  <2>5. CASE ~T!FileStands(y)
    BY <1>1, <2>1, <2>2, <2>5 DEF F!After, T!After, T!InstallAfter, T!While, Same, Inv,
       T!FileStands, T!IsDeriv, F!Stands
  <2> QED BY <2>3, <2>4, <2>5
<1>2. CASE e.event = "write"
  <2>1. e.to \in Text BY <1>2 DEF Events
  <2>2. e.to # Missing BY <2>1, TextNotMissing
  <2> QED BY <1>2, <2>2 DEF F!After, T!After, Same, Inv, T!FileStands
<1>3. CASE e.event = "forget"
  BY <1>3 DEF F!After, T!After, Same, Inv, T!FileStands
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
<1>1. F!Legal(x, e) = T!Legal(y, e) BY DEF F!Legal, T!Legal
<1>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  <2>1. CASE e.event = "install"
    BY <2>1, WhileSame DEF F!When, T!When, F!While
  <2>2. CASE e.event # "install"
    BY <2>2 DEF F!When, T!When
  <2> QED BY <2>1, <2>2
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. Same(F!After(x, e), T!After(y, e)) BY StepSame
  <2>2. CASE e.event = "install" BY <2>1, <2>2 DEF Same, F!Effect, T!Effect
  <2>3. CASE e.event = "write" BY <2>3 DEF F!Effect, T!Effect
  <2>4. CASE e.event = "forget" BY <2>4 DEF F!Effect, T!Effect
  <2> QED BY <2>2, <2>3, <2>4 DEF Events
<1>4. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF Same, F!Shall, T!Shall
<1> QED BY <1>1, <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY DEF AgreeInit, Same, Inv, F!Start, T!Start, T!FileStands
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
