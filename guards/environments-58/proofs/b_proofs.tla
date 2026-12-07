---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The states both models reach: a record of the three fields in their types,
\* with no reader's text and derivation standing at once.
St == [derived : (Version \cup {Missing}), kept : (Text \cup {Missing}),
       rec : (Version \cup {Missing})]
Good(s) == s \in St /\ (s.derived = Missing \/ s.kept = Missing)

LEMMA GoodStart == Good(T!Start)
BY DEF Good, St, T!Start

\* Each event leads from a good state to a good state in b.
LEMMA GoodStep ==
  ASSUME NEW s, NEW e \in Events, Good(s)
  PROVE  Good(T!After(s, e))
<1>1. CASE e.event = "install"
  BY <1>1 DEF Good, St, T!After, T!InstallAfter, T!Places, Events
<1>2. CASE e.event = "write"
  BY <1>2 DEF Good, St, T!After, Events
<1>3. CASE e.event = "forget"
  BY <1>3 DEF Good, St, T!After, Events
<1> QED BY <1>1, <1>2, <1>3 DEF Events

\* The rule holds of b's effect in every good state.
LEMMA RuleGood ==
  ASSUME NEW s, Good(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!After(s, e) = s
  BY <1>1 DEF T!While, T!After, T!InstallAfter, Good, St
<1> QED BY <1>1, <1>2 DEF T!Shall, T!Effect, Good, St

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => Good(state) BY GoodStart DEF RuleInit
<1>2. Good(state) /\ [RuleNext]_state => Good(state)'
  BY GoodStep DEF RuleNext, T!Legal
<1>3. Good(state) => RuleAt(state) BY RuleGood
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a's state and b's state are the same good state.
Same(x, y) == x = y /\ Good(y)

\* From one good state, a and b reach the same state by each event.
LEMMA AfterSame ==
  ASSUME NEW s, NEW e \in Events, Good(s)
  PROVE  F!After(s, e) = T!After(s, e)
<1>1. CASE e.event = "install"
  <2>0. e.holds \in Version \cup {Missing} /\ e.providing \in BOOLEAN
    BY <1>1 DEF Events
  <2>1. F!Placing(e) = T!Places(e)
    BY <2>0, VersionNotMissing DEF F!Placing, T!Places
  <2>2. CASE s.kept # Missing
    <3>1. s.derived = Missing BY <2>2 DEF Good
    <3>2. s.kept \in Text BY <2>2 DEF Good, St
    <3>3. ~F!IsDerivation(s, e) /\ ~F!IsRecorded(s) /\ F!HasFile(s)
      BY <3>1, <2>2, <2>0, VersionNotMissing DEF F!IsDerivation, F!IsRecorded, F!HasFile, F!Placing
    <3> QED BY <1>1, <2>2, <3>3 DEF F!After, T!After, T!InstallAfter
  <2>3. CASE s.kept = Missing /\ s.derived = Missing
    <3>1. ~F!HasFile(s) BY <2>3 DEF F!HasFile
    <3>2. ~F!IsRecorded(s) BY <2>3, VersionNotMissing DEF F!IsRecorded
    <3> QED BY <1>1, <2>1, <2>3, <3>1, <3>2 DEF F!After, T!After, T!InstallAfter, F!Placed, T!Places
  <2>4. CASE s.kept = Missing /\ s.derived # Missing
    <3>0. s.derived \in Version /\ s.rec \in Version \cup {Missing} BY <2>4 DEF Good, St
    <3>1. F!HasFile(s) BY <2>4 DEF F!HasFile
    <3>2. F!IsRecorded(s) = (s.rec = s.derived) BY <3>0, VersionNotMissing DEF F!IsRecorded
    <3>3. F!IsDerivation(s, e) = (T!Places(e) /\ s.derived = e.holds) BY <2>1 DEF F!IsDerivation
    <3> QED BY <1>1, <2>1, <2>4, <3>1, <3>2, <3>3 DEF F!After, T!After, T!InstallAfter, F!Placed
  <2> QED BY <2>2, <2>3, <2>4
<1>2. CASE e.event = "write"
  BY <1>2 DEF F!After, T!After, Events
<1>3. CASE e.event = "forget"
  BY <1>3 DEF F!After, T!After, Events
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
BY AfterSame, GoodStep DEF Same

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
<1>0. x = y /\ Good(y) BY DEF Same
<1>1. F!Legal(x, e) = T!Legal(y, e) BY DEF F!Legal, T!Legal, Events
<1>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  <2>1. CASE e.event = "install"
    <3>0. e.holds \in Version \cup {Missing} /\ e.providing \in BOOLEAN
      BY <2>1 DEF Events
    <3>1. F!Placing(e) = T!Places(e)
      BY <3>0, VersionNotMissing DEF F!Placing, T!Places
    <3>9. F!While(x, e) = F!While(y, e) BY <1>0
    <3>2. CASE y.kept # Missing
      <4>1. y.derived = Missing BY <3>2, <1>0 DEF Good
      <4>2. F!HasFile(y) BY <3>2 DEF F!HasFile
      <4>3. ~F!IsDerivation(y, e) BY <4>1, <3>0, VersionNotMissing DEF F!IsDerivation, F!Placing
      <4>4. ~F!IsRecorded(y) BY <4>1, VersionNotMissing DEF F!IsRecorded
      <4>5. T!While(y, e) BY <3>2 DEF T!While
      <4> QED BY <2>1, <3>9, <4>2, <4>3, <4>4, <4>5 DEF F!While, F!When, T!When
    <3>3. CASE y.kept = Missing /\ y.derived = Missing
      BY <3>9, <3>3 DEF F!While, T!While, F!HasFile
    <3>4. CASE y.kept = Missing /\ y.derived # Missing
      <4>0. y.derived \in Version /\ y.rec \in Version \cup {Missing} BY <3>4, <1>0 DEF Good, St
      <4>1. F!HasFile(y) BY <3>4 DEF F!HasFile
      <4>2. F!IsRecorded(y) = (y.rec = y.derived) BY <4>0, VersionNotMissing DEF F!IsRecorded
      <4>3. F!IsDerivation(y, e) = (T!Places(e) /\ e.holds = y.derived) BY <3>1 DEF F!IsDerivation
      <4>4. T!While(y, e) = (~(T!Places(e) /\ e.holds = y.derived) /\ y.rec # y.derived)
        BY <3>4 DEF T!While
      <4> QED BY <2>1, <3>9, <4>1, <4>2, <4>3, <4>4 DEF F!While, F!When, T!When
    <3> QED BY <3>2, <3>3, <3>4
  <2>2. CASE e.event # "install"
    BY <2>2 DEF F!When, T!When
  <2> QED BY <2>1, <2>2
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. F!After(x, e) = T!After(y, e) BY <1>0, AfterSame
  <2> QED BY <2>1 DEF F!Effect, T!Effect
<1>4. ASSUME F!When(e), F!While(x, e), NEW f \in Effects(e)
      PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
  BY <1>0 DEF F!Shall, T!Shall, Good, St
<1> QED BY <1>1, <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start, Good, St
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
