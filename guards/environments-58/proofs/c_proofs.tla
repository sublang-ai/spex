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
<1>2. T!Effect(s, e) = [derived |-> T!InstallAfter(s, e).fd,
                        kept |-> T!InstallAfter(s, e).ft,
                        other |-> FALSE]
  BY <1>1 DEF T!Effect
<1>3. T!InstallAfter(s, e).fd = s.fd /\ T!InstallAfter(s, e).ft = s.ft
  BY DEF T!InstallAfter, T!While, T!Provides
<1> QED BY <1>2, <1>3 DEF T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's state and c's state hold the same file and record, and in c's
\* state a file of the reader's text is never also a derivation.
Same(x, y) ==
  /\ x.fd = y.fd
  /\ x.fk = y.ft
  /\ x.rec = y.rec
  /\ (y.ft # Missing => y.fd = Missing)

\* The two translations read "the lock provides a kit spec" alike.
LEMMA ProvidesSame ==
  ASSUME NEW e \in Events, e.event = "install"
  PROVE  F!Provides(e) = T!Provides(e)
<1>1. e.holds \in Version \cup {Missing} BY DEF Events
<1> QED BY <1>1, VersionNotMissing DEF F!Provides, T!Provides

\* At an install, from two such states, the two give such states.
LEMMA InstallSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, e.event = "install", Same(x, y)
  PROVE  /\ F!After(x, e).fd = T!InstallAfter(y, e).fd
         /\ F!After(x, e).fk = T!InstallAfter(y, e).ft
         /\ F!After(x, e).rec = T!InstallAfter(y, e).rec
         /\ (T!InstallAfter(y, e).ft # Missing => T!InstallAfter(y, e).fd = Missing)
<1>0. e.holds \in Version \cup {Missing} BY DEF Events
<1>1. F!After(x, e) =
        IF F!Provides(e)
        THEN IF ~F!HasFile(x) \/ x.fd = e.holds \/ F!AsRecorded(x)
             THEN [fd |-> e.holds, fk |-> Missing, rec |-> e.holds]
             ELSE x
        ELSE IF F!AsRecorded(x)
             THEN [fd |-> Missing, fk |-> Missing, rec |-> Missing]
             ELSE x
  BY DEF F!After
<1>2. F!Provides(e) = T!Provides(e) BY ProvidesSame
<1>3. CASE T!Provides(e)
  <2>1. e.holds \in Version BY <1>3 DEF T!Provides
  <2>2. e.holds # Missing BY <2>1, VersionNotMissing
  <2> QED BY <1>1, <1>2, <1>3, <2>2 DEF Same, T!InstallAfter, F!HasFile, F!AsRecorded
<1>4. CASE ~T!Provides(e)
  BY <1>1, <1>2, <1>4 DEF Same, T!InstallAfter, F!HasFile, F!AsRecorded
<1> QED BY <1>3, <1>4

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2>1. T!After(y, e) = T!InstallAfter(y, e) BY <1>1 DEF T!After
  <2> QED BY <1>1, <2>1, InstallSame DEF Same
<1>2. CASE e.event = "write"
  <2>1. e.to \in Text BY <1>2 DEF Events
  <2>2. e.to # Missing BY <2>1, TextNotMissing
  <2> QED BY <1>2, <2>2 DEF Same, F!After, T!After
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
<1>2. F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "install"
    <3>1. T!After(y, e) = T!InstallAfter(y, e) BY <2>1 DEF T!After
    <3> QED BY <2>1, <3>1, InstallSame DEF F!Effect, T!Effect
  <2>2. CASE e.event = "write" BY <2>2 DEF F!Effect, T!Effect
  <2>3. CASE e.event = "forget" BY <2>3 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>3. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  <2>1. CASE e.event = "install"
    <3>1. F!Provides(e) = T!Provides(e) BY <2>1, ProvidesSame
    <3>2. T!Provides(e) => e.holds # Missing BY VersionNotMissing DEF T!Provides
    <3> QED BY <2>1, <3>1, <3>2 DEF Same, F!When, T!When, F!While, T!While,
                                      F!HasFile, F!AsRecorded
  <2>2. CASE e.event # "install" BY <2>2 DEF F!When, T!When
  <2> QED BY <2>1, <2>2
<1>4. (F!When(e) /\ F!While(x, e)) =>
        \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  <2> SUFFICES ASSUME F!When(e), NEW f \in Effects(e)
               PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
    OBVIOUS
  <2>1. e.event = "install" BY DEF F!When
  <2>2. f.other \in BOOLEAN BY <2>1 DEF Effects
  <2> QED BY <2>2 DEF Same, F!Shall, T!Shall
<1> QED BY <1>1, <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
