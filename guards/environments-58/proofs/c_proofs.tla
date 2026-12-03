---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* Proofs for translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS

\* Where an edited file stands, an install leaves the state as it is.
LEMMA InstallKeeps ==
  ASSUME NEW s, NEW e \in Events, e.event = "install", T!While(s, e)
  PROVE  T!After(s, e) = s
BY DEF T!After, T!While

\* At any state, at any legal event where the rule applies, c's effect obeys it.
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

\* a's state holds a version or Missing, a text or Missing, never both a
\* version and a text; c's file is a record of the same two, and c holds
\* the same record wherever a derived copy stands.
Same(x, y) ==
  /\ x.derived \in Version \cup {Missing}
  /\ x.kept \in Text \cup {Missing}
  /\ (x.derived = Missing \/ x.kept = Missing)
  /\ y.file = [derived |-> x.derived, kept |-> x.kept]
  /\ (x.derived # Missing => x.record = y.record)

\* The derivation an install would place is the same version in both.
LEMMA SameTarget ==
  ASSUME NEW e \in Events, e.event = "install"
  PROVE  /\ F!Target(e) = T!Derivation(e)
         /\ F!Target(e) \in Version \cup {Missing}
BY VersionNotMissing DEF Events, F!Target, T!Derivation

\* From two such states the conditions of an install read alike.
LEMMA SameConditions ==
  ASSUME NEW x, NEW y, NEW e \in Events, e.event = "install", Same(x, y)
  PROVE  /\ F!Stands(x) = T!Stands(y.file)
         /\ F!IsDerivation(x, e) = T!IsDerivationOf(y.file, T!Derivation(e))
         /\ F!IsRecorded(x) = T!IsDerivationOf(y.file, y.record)
<1>1. F!Target(e) = T!Derivation(e) /\ F!Target(e) \in Version \cup {Missing}
  BY SameTarget
<1> QED BY <1>1, VersionNotMissing, TextNotMissing
  DEF Same, F!Stands, T!Stands, F!IsDerivation, T!IsDerivationOf, F!IsRecorded

LEMMA SameWhile ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
<1>1. CASE e.event = "install"
  BY <1>1, SameConditions DEF F!When, T!When, F!While, T!While
<1> QED BY <1>1 DEF F!When, T!When

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2> DEFINE d == T!Derivation(e)
  <2>0. /\ F!Target(e) = d /\ d \in Version \cup {Missing}
        /\ F!Stands(x) = T!Stands(y.file)
        /\ F!IsDerivation(x, e) = T!IsDerivationOf(y.file, d)
        /\ F!IsRecorded(x) = T!IsDerivationOf(y.file, y.record)
    BY <1>1, SameTarget, SameConditions
  <2>1. CASE ~F!Stands(x) /\ d \in Version
    <3>1. F!After(x, e) = [derived |-> d, kept |-> Missing, record |-> d]
      BY <1>1, <2>0, <2>1, VersionNotMissing DEF F!After
    <3>2. T!After(y, e) = [file |-> T!Placed(d), record |-> d]
      BY <1>1, <2>0, <2>1 DEF T!After, T!Stands, T!IsDerivationOf
    <3> QED BY <3>1, <3>2, <2>1, VersionNotMissing DEF Same, T!Placed
  <2>2. CASE ~F!Stands(x) /\ d = Missing
    <3>1. F!After(x, e) = x BY <1>1, <2>0, <2>2 DEF F!After
    <3>2. T!After(y, e) = y BY <1>1, <2>0, <2>2, VersionNotMissing
      DEF T!After, T!Stands, T!IsDerivationOf
    <3> QED BY <3>1, <3>2
  <2>3. CASE F!Stands(x) /\ F!IsDerivation(x, e)
    <3>1. F!After(x, e) = [derived |-> d, kept |-> Missing, record |-> d]
      BY <1>1, <2>0, <2>3 DEF F!After
    <3>2. y.file = T!Placed(d) /\ d \in Version
      BY <2>0, <2>3, VersionNotMissing DEF Same, T!IsDerivationOf, T!Placed
    <3>3. T!After(y, e).file = T!Placed(d) /\ T!After(y, e).record = d
      <4>1. T!Stands(y.file) /\ T!IsDerivationOf(y.file, d)
        BY <2>0, <2>3
      <4>2. [file |-> y.file, record |-> d] = [file |-> T!Placed(d), record |-> d]
        BY <3>2
      <4>3. T!After(y, e) = [file |-> T!Placed(d), record |-> d]
        BY <1>1, <3>2, <4>1, <4>2 DEF T!After
      <4> QED BY <4>3
    <3> QED BY <3>1, <3>2, <3>3, VersionNotMissing DEF Same, T!Placed
  <2>4. CASE F!Stands(x) /\ ~F!IsDerivation(x, e) /\ F!IsRecorded(x) /\ d \in Version
    <3>1. F!After(x, e) = [derived |-> d, kept |-> Missing, record |-> d]
      BY <1>1, <2>0, <2>4, VersionNotMissing DEF F!After
    <3>2. T!After(y, e) = [file |-> T!Placed(d), record |-> d]
      BY <1>1, <2>0, <2>4 DEF T!After
    <3> QED BY <3>1, <3>2, <2>4, VersionNotMissing DEF Same, T!Placed
  <2>5. CASE F!Stands(x) /\ ~F!IsDerivation(x, e) /\ F!IsRecorded(x) /\ d = Missing
    <3>1. F!After(x, e) = [derived |-> Missing, kept |-> Missing, record |-> Missing]
      BY <1>1, <2>0, <2>5 DEF F!After
    <3>2. T!After(y, e) = [file |-> T!NoFile, record |-> Missing]
      BY <1>1, <2>0, <2>5, VersionNotMissing DEF T!After
    <3> QED BY <3>1, <3>2 DEF Same, T!NoFile
  <2>6. CASE F!Stands(x) /\ ~F!IsDerivation(x, e) /\ ~F!IsRecorded(x)
    <3>1. F!After(x, e) = x BY <1>1, <2>0, <2>6 DEF F!After
    <3>2. T!After(y, e) = y BY <1>1, <2>0, <2>6 DEF T!After
    <3> QED BY <3>1, <3>2
  <2> QED BY <2>0, <2>1, <2>2, <2>3, <2>4, <2>5, <2>6
<1>2. CASE e.event = "write"
  <2>1. e.to \in Text BY <1>2 DEF Events
  <2> QED BY <1>2, <2>1 DEF Same, F!After, T!After, T!Written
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
<1>1. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e)) BY SameWhile
<1>2. Same(F!After(x, e), T!After(y, e)) BY StepSame
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "install" BY <1>2, <2>1 DEF F!Effect, T!Effect, Same
  <2>2. CASE e.event = "write" BY <2>2 DEF F!Effect, T!Effect
  <2>3. CASE e.event = "forget" BY <2>3 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>4. \A f : F!Shall(x, e, f) = T!Shall(y, e, f) BY DEF Same, F!Shall, T!Shall
<1> QED BY <1>1, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY DEF AgreeInit, Same, F!Start, T!Start, T!NoFile
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
