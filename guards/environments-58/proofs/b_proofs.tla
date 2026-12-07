---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* No file at the path is both a derivation and a reader's text.
OneKind(s) == s.file.d = Missing \/ s.file.t = Missing

InstallEvents == [event : {"install"}, holds : (Version \cup {Missing}), providing : BOOLEAN]
WriteEvents == [event : {"write"}, to : Text]
ForgetEvents == [event : {"forget"}]

LEMMA EventKinds ==
  ASSUME NEW e \in Events
  PROVE  \/ e \in InstallEvents /\ e.event = "install"
         \/ e \in WriteEvents /\ e.event = "write" /\ e.to \in Text
         \/ e \in ForgetEvents /\ e.event = "forget"
BY DEF Events, InstallEvents, WriteEvents, ForgetEvents

\* Each event keeps OneKind in b.
LEMMA OneKindStep ==
  ASSUME NEW s, NEW e \in Events, OneKind(s)
  PROVE  OneKind(T!After(s, e))
<1>1. CASE e.event = "install"
  BY <1>1 DEF OneKind, T!After, T!Derivation, T!NoFile
<1>2. CASE e.event = "write"
  BY <1>2 DEF OneKind, T!After
<1>3. CASE e.event = "forget"
  BY <1>3 DEF OneKind, T!After
<1> QED BY <1>1, <1>2, <1>3, EventKinds

\* Where OneKind holds, the rule holds of b's effect.
LEMMA RuleOneKind ==
  ASSUME NEW s, NEW e \in Events, OneKind(s)
  PROVE  (T!Legal(s, e) /\ T!When(e) /\ T!While(s, e)) => T!Shall(s, e, T!Effect(s, e))
<1> SUFFICES ASSUME T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!Effect(s, e) = [derived |-> T!After(s, e).file.d, kept |-> T!After(s, e).file.t, other |-> FALSE]
  BY <1>1 DEF T!Effect
<1>3. T!After(s, e).file = s.file
  <2>1. CASE T!Derivation(e) # Missing
    BY <1>1, <2>1 DEF T!After, T!While
  <2>2. CASE T!Derivation(e) = Missing
    BY <1>1, <2>2 DEF T!After, T!While
  <2> QED BY <2>1, <2>2
<1> QED BY <1>2, <1>3 DEF T!Shall, OneKind

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => OneKind(state) BY DEF RuleInit, OneKind, T!Start, T!NoFile
<1>2. OneKind(state) /\ [RuleNext]_state => OneKind(state)'
  <2> SUFFICES ASSUME OneKind(state), [RuleNext]_state PROVE OneKind(state')
    BY DEF OneKind
  <2>1. CASE RuleNext BY <2>1, OneKindStep DEF RuleNext
  <2>2. CASE UNCHANGED state BY <2>2
  <2> QED BY <2>1, <2>2
<1>3. OneKind(state) => RuleAt(state) BY RuleOneKind DEF RuleAt
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a's record and b's state hold the same file, the same record while no
\* reader's text stands, and no file is both kinds.
Same(x, y) ==
  /\ x.d = y.file.d
  /\ x.k = y.file.t
  /\ (x.k = Missing => x.rec = y.rec)
  /\ (x.d = Missing \/ x.k = Missing)

LEMMA ProvidesDerivation ==
  ASSUME NEW e \in InstallEvents
  PROVE  /\ F!Provides(e) <=> T!Derivation(e) # Missing
         /\ F!Provides(e) => T!Derivation(e) = e.holds
BY DEF InstallEvents, F!Provides, T!Derivation

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e \in InstallEvents /\ e.event = "install"
  <2>1. CASE F!Provides(e)
    <3>1. T!Derivation(e) = e.holds /\ e.holds # Missing
      BY <1>1, <2>1, ProvidesDerivation DEF F!Provides
    <3>2. CASE x.d = Missing /\ x.k = Missing
      BY <1>1, <2>1, <3>1, <3>2 DEF Same, F!After, T!After, F!InstallAfter,
         F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
    <3>3. CASE x.d # Missing /\ x.d = e.holds
      BY <1>1, <2>1, <3>1, <3>3 DEF Same, F!After, T!After, F!InstallAfter,
         F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
    <3>4. CASE x.d # Missing /\ x.d # e.holds /\ x.d = x.rec
      BY <1>1, <2>1, <3>1, <3>4 DEF Same, F!After, T!After, F!InstallAfter,
         F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
    <3>5. CASE x.d # Missing /\ x.d # e.holds /\ x.d # x.rec
      BY <1>1, <2>1, <3>1, <3>5 DEF Same, F!After, T!After, F!InstallAfter,
         F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
    <3>6. CASE x.d = Missing /\ x.k # Missing
      BY <1>1, <2>1, <3>1, <3>6 DEF Same, F!After, T!After, F!InstallAfter,
         F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
    <3> QED BY <3>2, <3>3, <3>4, <3>5, <3>6
  <2>2. CASE ~F!Provides(e)
    <3>1. T!Derivation(e) = Missing
      BY <1>1, <2>2, ProvidesDerivation
    <3>2. CASE x.d # Missing /\ x.d = x.rec
      BY <1>1, <2>2, <3>1, <3>2 DEF Same, F!After, T!After, F!InstallAfter,
         F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
    <3>3. CASE x.d # Missing /\ x.d # x.rec
      BY <1>1, <2>2, <3>1, <3>3 DEF Same, F!After, T!After, F!InstallAfter,
         F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
    <3>4. CASE x.d = Missing /\ x.k # Missing
      BY <1>1, <2>2, <3>1, <3>4 DEF Same, F!After, T!After, F!InstallAfter,
         F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
    <3>5. CASE x.d = Missing /\ x.k = Missing
      BY <1>1, <2>2, <3>1, <3>5 DEF Same, F!After, T!After, F!InstallAfter,
         F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
    <3> QED BY <3>2, <3>3, <3>4, <3>5
  <2> QED BY <2>1, <2>2
<1>2. CASE e \in WriteEvents /\ e.event = "write" /\ e.to \in Text
  BY <1>2, TextNotMissing DEF Same, F!After, T!After
<1>3. CASE e \in ForgetEvents /\ e.event = "forget"
  BY <1>3 DEF Same, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3, EventKinds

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
  <2>1. CASE e \in InstallEvents /\ e.event = "install"
    <3>1. CASE F!Provides(e)
      <4>1. T!Derivation(e) = e.holds /\ e.holds # Missing
        BY <2>1, <3>1, ProvidesDerivation DEF F!Provides
      <4>2. CASE x.k = Missing
        BY <2>1, <3>1, <4>1, <4>2 DEF Same, F!When, T!When, F!While, T!While,
           F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
      <4>3. CASE x.k # Missing
        BY <2>1, <3>1, <4>1, <4>3 DEF Same, F!When, T!When, F!While, T!While,
           F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
      <4> QED BY <4>2, <4>3
    <3>2. CASE ~F!Provides(e)
      <4>1. T!Derivation(e) = Missing
        BY <2>1, <3>2, ProvidesDerivation
      <4>2. CASE x.k = Missing
        BY <2>1, <3>2, <4>1, <4>2 DEF Same, F!When, T!When, F!While, T!While,
           F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
      <4>3. CASE x.k # Missing
        BY <2>1, <3>2, <4>1, <4>3 DEF Same, F!When, T!When, F!While, T!While,
           F!FileStands, F!IsDerivation, F!IsRecorded, T!NoFile
      <4> QED BY <4>2, <4>3
    <3> QED BY <3>1, <3>2
  <2>2. CASE e.event # "install"
    BY <2>2 DEF F!When, T!When
  <2> QED BY <2>1, <2>2, EventKinds
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. Same(F!After(x, e), T!After(y, e)) BY StepSame
  <2> QED BY <2>1 DEF Same, F!Effect, T!Effect
<1>4. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF Same, F!Shall, T!Shall
<1> QED BY <1>1, <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY DEF AgreeInit, Same, F!Start, T!Start, T!NoFile
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  <2> SUFFICES ASSUME Same(first, other), [AgreeNext]_<<first, other>>
               PROVE  Same(first', other')
    BY DEF Same
  <2>1. CASE AgreeNext BY <2>1, StepSame DEF AgreeNext
  <2>2. CASE UNCHANGED <<first, other>> BY <2>2
  <2> QED BY <2>1, <2>2
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
