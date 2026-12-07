---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS

\* At most one of the derivation and the reader's text stands at the path.
OneFile(s) == s.fv = Missing \/ s.ft = Missing

\* The install events, as the declaration gives them.
InstallEvents == [event : {"install"}, holds : (Version \cup {Missing}), providing : BOOLEAN]

\* In a state with at most one file, each event leads to such a state.
LEMMA OneStep ==
  ASSUME NEW s, NEW e \in Events, OneFile(s)
  PROVE  OneFile(T!After(s, e))
<1>1. CASE e \in InstallEvents
  <2>1. e.event = "install" BY <1>1 DEF InstallEvents
  <2> QED BY <1>1, <2>1 DEF OneFile, T!After, T!Places
<1>2. CASE e \in [event : {"write"}, to : Text]
  <2>1. e.event = "write" BY <1>2
  <2> QED BY <2>1 DEF OneFile, T!After
<1>3. CASE e \in [event : {"forget"}]
  <2>1. e.event = "forget" BY <1>3
  <2> QED BY <2>1 DEF OneFile, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events, InstallEvents

\* In a state with at most one file, the rule holds of the model's effect.
LEMMA RuleStep ==
  ASSUME NEW s, OneFile(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!After(s, e) = s
  <2>1. CASE s.ft # Missing
    <3>1. s.fv = Missing BY <2>1 DEF OneFile
    <3> QED BY <1>1, <2>1, <3>1 DEF T!After, T!Places
  <2>2. CASE s.ft = Missing
    <3>1. /\ s.fv # Missing
          /\ ~(s.rec # Missing /\ s.fv = s.rec)
          /\ ~(T!Places(e) /\ s.fv = e.holds)
      BY <2>2 DEF T!While
    <3> QED BY <1>1, <2>2, <3>1 DEF T!After
  <2> QED BY <2>1, <2>2
<1> QED BY <1>1, <1>2 DEF T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => OneFile(state) BY DEF RuleInit, OneFile, T!Start
<1>2. OneFile(state) /\ [RuleNext]_state => OneFile(state)'
  <2> SUFFICES ASSUME OneFile(state), [RuleNext]_state PROVE OneFile(state)'
    OBVIOUS
  <2>1. CASE RuleNext
    <3>1. PICK e \in Events : state' = T!After(state, e) BY <2>1 DEF RuleNext
    <3>2. OneFile(T!After(state, e)) BY OneStep
    <3> QED BY <3>1, <3>2 DEF OneFile
  <2>2. CASE UNCHANGED state BY <2>2 DEF OneFile
  <2> QED BY <2>1, <2>2
<1>3. OneFile(state) => RuleAt(state) BY RuleStep
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a's record and c's record hold the same file and record, c's holding at
\* most one file and recording a version or nothing.
Same(x, y) ==
  /\ x.derived = y.fv
  /\ x.kept = y.ft
  /\ x.rec = y.rec
  /\ OneFile(y)
  /\ y.rec \in Version \cup {Missing}

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e \in InstallEvents
  <2>1. e.event = "install" BY <1>1 DEF InstallEvents
  <2>2. F!Placing(e) = T!Places(e)
    BY <1>1, VersionNotMissing DEF InstallEvents, F!Placing, T!Places
  <2>3. y.rec # Missing => y.rec \in Version BY DEF Same
  <2>4. F!IsRecorded(x) = (y.rec # Missing /\ y.fv # Missing /\ y.fv = y.rec)
    BY <2>3, VersionNotMissing DEF Same, F!IsRecorded
  <2>5. F!IsDerivation(x, e) = (T!Places(e) /\ y.fv # Missing /\ y.fv = e.holds)
    BY <2>2 DEF Same, F!IsDerivation, T!Places
  <2>6. F!HasFile(x) = ~(y.fv = Missing /\ y.ft = Missing) BY DEF Same, F!HasFile
  <2>7. CASE T!Places(e)
    <3>1. e.holds \in Version BY <1>1, <2>7 DEF InstallEvents, T!Places
    <3> QED BY <2>1, <2>2, <2>4, <2>5, <2>6, <2>7, <3>1
            DEF Same, OneFile, F!After, T!After, F!Placed
  <2>8. CASE ~T!Places(e)
    <3> QED BY <2>1, <2>2, <2>4, <2>8, <2>3
            DEF Same, OneFile, F!After, T!After
  <2> QED BY <2>7, <2>8
<1>2. CASE e \in [event : {"write"}, to : Text]
  <2>1. e.event = "write" BY <1>2
  <2> QED BY <2>1 DEF Same, OneFile, F!After, T!After
<1>3. CASE e \in [event : {"forget"}]
  <2>1. e.event = "forget" BY <1>3
  <2> QED BY <2>1 DEF Same, OneFile, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events, InstallEvents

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
<1>2. F!When(e) = T!When(e) BY DEF F!When, T!When
<1>3. F!When(e) => (F!While(x, e) = T!While(y, e))
  <2> SUFFICES ASSUME F!When(e) PROVE F!While(x, e) = T!While(y, e)
    OBVIOUS
  <2>1. e \in InstallEvents
    <3>1. e.event = "install" BY DEF F!When
    <3> QED BY <3>1 DEF Events, InstallEvents
  <2>2. F!Placing(e) = T!Places(e)
    BY <2>1, VersionNotMissing DEF InstallEvents, F!Placing, T!Places
  <2>3. y.rec # Missing => y.rec \in Version BY DEF Same
  <2>4. F!IsRecorded(x) = (y.rec # Missing /\ y.fv # Missing /\ y.fv = y.rec)
    BY <2>3, VersionNotMissing DEF Same, F!IsRecorded
  <2>5. F!IsDerivation(x, e) = (T!Places(e) /\ y.fv # Missing /\ y.fv = e.holds)
    BY <2>2 DEF Same, F!IsDerivation, T!Places
  <2>6. F!HasFile(x) = ~(y.fv = Missing /\ y.ft = Missing) BY DEF Same, F!HasFile
  <2> QED BY <2>4, <2>5, <2>6 DEF Same, OneFile, F!While, T!While
<1>4. Same(F!After(x, e), T!After(y, e)) BY StepSame
<1>5. F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "install"
    BY <1>4, <2>1 DEF Same, F!Effect, T!Effect
  <2>2. CASE e.event = "write"
    BY <2>2 DEF F!Effect, T!Effect
  <2>3. CASE e.event = "forget"
    BY <2>3 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>6. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF Same, F!Shall, T!Shall
<1> QED BY <1>1, <1>2, <1>3, <1>5, <1>6

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY DEF AgreeInit, Same, OneFile, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  <2> SUFFICES ASSUME Same(first, other), [AgreeNext]_<<first, other>>
               PROVE  Same(first, other)'
    OBVIOUS
  <2>1. CASE AgreeNext
    <3>1. PICK e \in Events : first' = F!After(first, e) /\ other' = T!After(other, e)
      BY <2>1 DEF AgreeNext
    <3>2. Same(F!After(first, e), T!After(other, e)) BY StepSame
    <3> QED BY <3>1, <3>2 DEF Same, OneFile
  <2>2. CASE UNCHANGED <<first, other>> BY <2>2 DEF Same, OneFile
  <2> QED BY <2>1, <2>2
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
