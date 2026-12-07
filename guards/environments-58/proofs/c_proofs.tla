---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "install" BY DEF T!When
<1>2. T!Effect(s, e) = [derived |-> T!AfterInstall(s, e).fd,
                        kept |-> T!AfterInstall(s, e).fk, other |-> FALSE]
  BY <1>1 DEF T!Effect
<1>3. T!AfterInstall(s, e) = s
  BY DEF T!While, T!AfterInstall, T!IsDerivation, T!Stands, T!EqualsRecorded
<1> QED BY <1>2, <1>3 DEF T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record and c's record hold the same file and record, and no file is
\* both a derivation and the reader's text.
Same(x, y) ==
  /\ x.d = y.fd /\ x.k = y.fk /\ x.rec = y.rec
  /\ (y.fd = Missing \/ y.fk = Missing)

\* An install event's fields.
LEMMA InstallFields ==
  ASSUME NEW e \in Events, e.event = "install"
  PROVE  /\ e.holds \in Version \cup {Missing}
         /\ e.providing \in BOOLEAN
         /\ F!Provides(e) = T!Provides(e)
<1>1. e \in [event : {"install"}, holds : (Version \cup {Missing}), providing : BOOLEAN]
  BY DEF Events
<1> QED BY <1>1, VersionNotMissing DEF F!Provides, T!Provides

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2>0. /\ e.holds \in Version \cup {Missing}
        /\ F!Provides(e) = T!Provides(e)
    BY <1>1, InstallFields
  <2>a. F!After(x, e) = F!InstallAfter(x, e) BY <1>1 DEF F!After
  <2>b. T!After(y, e) = T!AfterInstall(y, e) BY <1>1 DEF T!After
  <2>1. CASE T!Provides(e)
    <3>h. e.holds \in Version /\ e.holds # Missing BY <2>1, VersionNotMissing DEF T!Provides
    <3>1. CASE ~T!Stands(y)
      BY <2>0, <2>1, <3>1, <2>a, <2>b DEF Same, F!InstallAfter, T!AfterInstall, T!Stands, F!FileStands
    <3>2. CASE T!Stands(y) /\ y.fd = e.holds
      <4>1. y.fk = Missing BY <3>2, <3>h DEF Same
      <4> QED BY <2>0, <2>1, <3>2, <3>h, <4>1, <2>a, <2>b
          DEF Same, F!InstallAfter, T!AfterInstall, T!Stands, F!FileStands, F!IsDerivation
    <3>3. CASE T!Stands(y) /\ y.fd # e.holds /\ T!EqualsRecorded(y)
      <4>1. y.fk = Missing BY <3>3 DEF Same, T!EqualsRecorded
      <4> QED BY <2>0, <2>1, <3>3, <3>h, <4>1, <2>a, <2>b
          DEF Same, F!InstallAfter, T!AfterInstall, T!Stands, F!FileStands, F!IsDerivation,
              F!IsRecorded, T!EqualsRecorded
    <3>4. CASE T!Stands(y) /\ y.fd # e.holds /\ ~T!EqualsRecorded(y)
      BY <2>0, <2>1, <3>4, <3>h, <2>a, <2>b
         DEF Same, F!InstallAfter, T!AfterInstall, T!Stands, F!FileStands, F!IsDerivation,
             F!IsRecorded, T!EqualsRecorded
    <3> QED BY <3>1, <3>2, <3>3, <3>4
  <2>2. CASE ~T!Provides(e)
    <3>1. CASE T!EqualsRecorded(y)
      <4>1. y.fk = Missing BY <3>1 DEF Same, T!EqualsRecorded
      <4> QED BY <2>0, <2>2, <3>1, <4>1, <2>a, <2>b
          DEF Same, F!InstallAfter, T!AfterInstall, F!IsRecorded, T!EqualsRecorded
    <3>2. CASE ~T!EqualsRecorded(y)
      BY <2>0, <2>2, <3>2, <2>a, <2>b
         DEF Same, F!InstallAfter, T!AfterInstall, F!IsRecorded, T!EqualsRecorded
    <3> QED BY <3>1, <3>2
  <2> QED BY <2>1, <2>2
<1>2. CASE e.event = "write" BY <1>2 DEF Same, F!After, T!After
<1>3. CASE e.event = "forget" BY <1>3 DEF Same, F!After, T!After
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
<1>0. Same(F!After(x, e), T!After(y, e)) BY StepSame
<1>1. CASE e.event = "install"
  <2>0. /\ e.holds \in Version \cup {Missing}
        /\ F!Provides(e) = T!Provides(e)
    BY <1>1, InstallFields
  <2>1. F!Effect(x, e) = T!Effect(y, e)
    <3>1. F!Effect(x, e) = [derived |-> F!After(x, e).d, kept |-> F!After(x, e).k, other |-> FALSE]
      BY <1>1 DEF F!Effect
    <3>2. T!Effect(y, e) = [derived |-> T!After(y, e).fd, kept |-> T!After(y, e).fk, other |-> FALSE]
      BY <1>1 DEF T!Effect, T!After
    <3> QED BY <3>1, <3>2, <1>0 DEF Same
  <2>2. F!While(x, e) = T!While(y, e)
    <3>1. F!FileStands(x) = T!Stands(y) BY DEF Same, F!FileStands, T!Stands
    <3>2. F!IsRecorded(x) = T!EqualsRecorded(y) BY DEF Same, F!IsRecorded, T!EqualsRecorded
    <3>3. F!IsDerivation(x, e) = T!IsDerivation(y, e)
      <4>1. CASE T!Provides(e)
        <5>1. e.holds # Missing BY <4>1, VersionNotMissing DEF T!Provides
        <5> QED BY <2>0, <4>1, <5>1 DEF Same, F!IsDerivation, T!IsDerivation
      <4>2. CASE ~T!Provides(e)
        BY <2>0, <4>2 DEF F!IsDerivation, T!IsDerivation
      <4> QED BY <4>1, <4>2
    <3> QED BY <3>1, <3>2, <3>3 DEF F!While, T!While
  <2>3. ASSUME NEW f PROVE F!Shall(x, e, f) = T!Shall(y, e, f)
    BY DEF Same, F!Shall, T!Shall
  <2> QED BY <2>1, <2>2, <2>3 DEF F!Legal, T!Legal, F!When, T!When
<1>2. CASE e.event # "install"
  <2>1. F!Effect(x, e) = T!Effect(y, e) BY <1>2 DEF Events, F!Effect, T!Effect
  <2> QED BY <1>2, <2>1 DEF F!Legal, T!Legal, F!When, T!When
<1> QED BY <1>1, <1>2

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
