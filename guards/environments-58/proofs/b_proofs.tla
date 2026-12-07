---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* In b's state at most one of fd and ft is not Missing.
OneOf(s) == s.fd = Missing \/ s.ft = Missing

LEMMA OneOfInit == OneOf(T!Start)
BY DEF OneOf, T!Start

LEMMA OneOfStep ==
  ASSUME NEW s, NEW e \in Events, OneOf(s)
  PROVE  OneOf(T!After(s, e))
<1>1. CASE e.event = "install" BY <1>1 DEF OneOf, T!After, T!Places
<1>2. CASE e.event = "write" BY <1>2 DEF OneOf, T!After
<1>3. CASE e.event = "forget" BY <1>3 DEF OneOf, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

\* The rule holds of the model's effect in every state where OneOf holds.
LEMMA RuleOneOf ==
  ASSUME NEW s, OneOf(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!Effect(s, e) = [derived |-> T!After(s, e).fd, kept |-> T!After(s, e).ft, other |-> FALSE]
  BY <1>1 DEF T!Effect
<1>3. T!After(s, e).fd = s.fd /\ T!After(s, e).ft = s.ft
  BY <1>1 DEF OneOf, T!After, T!While, T!Places
<1> QED BY <1>2, <1>3 DEF T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => OneOf(state) BY OneOfInit DEF RuleInit
<1>2. OneOf(state) /\ [RuleNext]_state => OneOf(state)'
  BY OneOfStep DEF RuleNext
<1>3. OneOf(state) => RuleAt(state) BY RuleOneOf
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a's record and b's record describe the same file and the same entry.
Same(x, y) ==
  /\ x.file = [derived |-> y.fd, kept |-> y.ft]
  /\ x.rec = y.rec
  /\ OneOf(y)

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  BY <1>1 DEF Same, OneOf, F!After, T!After, F!Places, T!Places, F!NoFile,
              F!Derived, F!AsRecorded
<1>2. CASE e.event = "write" BY <1>2 DEF Same, OneOf, F!After, T!After, F!Own
<1>3. CASE e.event = "forget" BY <1>3 DEF Same, OneOf, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1> SUFFICES ASSUME NEW e \in Events
             PROVE  /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
                    /\ F!Effect(x, e) = T!Effect(y, e)
                    /\ (F!When(e) /\ F!While(x, e)) =>
                         \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt, F!Legal, T!Legal
<1>1. Same(F!After(x, e), T!After(y, e)) BY StepSame
<1>2. F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "install" BY <1>1, <2>1 DEF Same, F!Effect, T!Effect
  <2>2. CASE e.event = "write" BY <2>2 DEF F!Effect, T!Effect
  <2>3. CASE e.event = "forget" BY <2>3 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>3. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY DEF Same, OneOf, F!When, T!When, F!While, T!While, F!Places, T!Places,
         F!NoFile, F!Derived, F!AsRecorded
<1>4. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF Same, F!Shall, T!Shall
<1> QED BY <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, OneOf, F!Start, T!Start, F!NoFile
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
