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
<1>2. CASE T!Places(e)
  <2>1. T!After(s, e) = s BY <1>1, <1>2 DEF T!After, T!While
  <2> QED BY <1>1, <2>1 DEF T!Effect, T!Shall
<1>3. CASE ~T!Places(e)
  <2>1. T!After(s, e) = [fd |-> s.fd, fk |-> s.fk, rec |-> Missing]
    BY <1>1, <1>3 DEF T!After, T!While
  <2> QED BY <1>1, <2>1 DEF T!Effect, T!Shall
<1> QED BY <1>2, <1>3

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record and c's record hold the same file and the same entry, and
\* no file is at once a derivation and the reader's text.
Same(x, y) ==
  /\ x.file = [derived |-> y.fd, kept |-> y.fk]
  /\ x.rec = y.rec
  /\ (y.fd = Missing \/ y.fk = Missing)

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2>1. e.holds \in Version \cup {Missing} /\ e.providing \in BOOLEAN
    BY <1>1 DEF Events
  <2>2. CASE F!Places(e)
    <3>1. e.holds # Missing BY <2>2 DEF F!Places
    <3>2. T!Places(e) BY <2>2 DEF F!Places, T!Places
    <3>3. CASE ~T!Stands(y)
      BY <1>1, <2>2, <3>2, <3>3 DEF Same, F!After, T!After, T!Stands, F!NoFile, F!Derived
    <3>4. CASE T!Stands(y) /\ y.fd = e.holds
      BY <1>1, <2>2, <3>1, <3>2, <3>4 DEF Same, F!After, T!After, T!Stands, F!NoFile, F!Derived
    <3>5. CASE T!Stands(y) /\ y.fd # e.holds /\ T!AsRecorded(y)
      BY <1>1, <2>2, <3>1, <3>2, <3>5 DEF Same, F!After, T!After, T!Stands, F!NoFile, F!Derived,
         F!AsRecorded, T!AsRecorded
    <3>6. CASE T!Stands(y) /\ y.fd # e.holds /\ ~T!AsRecorded(y)
      BY <1>1, <2>2, <3>1, <3>2, <3>6 DEF Same, F!After, T!After, T!Stands, F!NoFile, F!Derived,
         F!AsRecorded, T!AsRecorded
    <3> QED BY <3>3, <3>4, <3>5, <3>6
  <2>3. CASE ~F!Places(e)
    <3>1. ~T!Places(e) BY <2>3 DEF F!Places, T!Places
    <3>2. CASE T!AsRecorded(y)
      BY <1>1, <2>3, <3>1, <3>2 DEF Same, F!After, T!After, F!NoFile, F!Derived,
         F!AsRecorded, T!AsRecorded
    <3>3. CASE ~T!AsRecorded(y) /\ y.rec = Missing
      BY <1>1, <2>3, <3>1, <3>3 DEF Same, F!After, T!After, F!NoFile, F!Derived,
         F!AsRecorded, T!AsRecorded
    <3>4. CASE ~T!AsRecorded(y) /\ y.rec # Missing
      BY <1>1, <2>3, <3>1, <3>4 DEF Same, F!After, T!After, F!NoFile, F!Derived,
         F!AsRecorded, T!AsRecorded
    <3> QED BY <3>2, <3>3, <3>4
  <2> QED BY <2>2, <2>3
<1>2. CASE e.event = "write"
  <2>1. e.to \in Text BY <1>2 DEF Events
  <2>2. e.to # Missing BY <2>1, TextNotMissing
  <2> QED BY <1>2, <2>2 DEF Same, F!After, T!After, F!Own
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
<1>1. F!Legal(x, e) = T!Legal(y, e) BY DEF F!Legal, T!Legal
<1>2. Same(F!After(x, e), T!After(y, e)) BY StepSame
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "install"
    BY <1>2, <2>1 DEF Same, F!Effect, T!Effect
  <2>2. CASE e.event = "write" BY <2>2 DEF F!Effect, T!Effect
  <2>3. CASE e.event = "forget" BY <2>3 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>4. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  <2>1. CASE e.event = "install"
    <3>1. CASE F!Places(e)
      <4>1. e.holds # Missing BY <3>1 DEF F!Places
      <4>2. T!Places(e) BY <3>1 DEF F!Places, T!Places
      <4> QED BY <2>1, <3>1, <4>1, <4>2 DEF Same, F!When, T!When, F!While, T!While,
                 F!NoFile, F!Derived, F!AsRecorded, T!AsRecorded, T!Stands
    <3>2. CASE ~F!Places(e)
      <4>1. ~T!Places(e) BY <3>2 DEF F!Places, T!Places
      <4> QED BY <2>1, <3>2, <4>1 DEF Same, F!When, T!When, F!While, T!While,
                 F!NoFile, F!Derived, F!AsRecorded, T!AsRecorded, T!Stands
    <3> QED BY <3>1, <3>2
  <2>2. CASE e.event # "install" BY <2>2 DEF F!When, T!When
  <2> QED BY <2>1, <2>2
<1>5. (F!When(e) /\ F!While(x, e)) =>
        \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  <2> SUFFICES ASSUME F!When(e), NEW f \in Effects(e)
               PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
    OBVIOUS
  <2>1. e.event = "install" BY DEF F!When
  <2>2. f.other \in BOOLEAN BY <2>1 DEF Effects
  <2> QED BY <2>2 DEF Same, F!Shall, T!Shall
<1> QED BY <1>1, <1>3, <1>4, <1>5

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start, F!NoFile
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
