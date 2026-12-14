---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* b's state is a record of its six fields, and its model part names no
\* edition but one some run proved.
BRec(s) ==
  s = [phase |-> s.phase, rec |-> s.rec, proved |-> s.proved,
       skip0 |-> s.skip0, loaded |-> s.loaded, skip |-> s.skip]

Inv(s) == BRec(s) /\ (s.rec = Missing \/ s.rec \in s.proved)

LEMMA InvInit == Inv(T!Start)
BY DEF Inv, BRec, T!Start

LEMMA InvStep ==
  ASSUME NEW s, NEW e \in Events, Inv(s), T!Legal(s, e)
  PROVE  Inv(T!After(s, e))
<1>1. CASE e.event = "begin"
  BY <1>1 DEF Inv, BRec, T!After
<1>2. CASE e.event = "load"
  BY <1>2 DEF Inv, BRec, T!After
<1>3. CASE e.event = "finish"
  BY <1>3 DEF Inv, BRec, T!After, T!RecordAfter, T!Established
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA RuleInv ==
  ASSUME NEW s, Inv(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!Legal(s, e), T!When(e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!While
<1>1. e.event = "finish" BY DEF T!When
<1>2. T!Effect(s, e) = [recorded |-> T!RecordAfter(s, e)]
  BY <1>1 DEF T!Effect
<1> QED BY <1>2 DEF T!Shall, T!RecordAfter, T!ProvedNow, T!Established, Inv

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => Inv(state) BY InvInit DEF RuleInit
<1>2. Inv(state) /\ [RuleNext]_state => Inv(state)'
  BY InvStep DEF RuleNext
<1>3. Inv(state) => RuleAt(state) BY RuleInv
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a's state is a record of its six fields.
ARec(x) ==
  x = [phase |-> x.phase, rec |-> x.rec, proven |-> x.proven,
       reuse |-> x.reuse, loaded |-> x.loaded, skipped |-> x.skipped]

\* a's record and b's record hold the same run: a's reuse is b's skip0 while
\* the run has begun, and an idle run has loaded nothing and skips nothing.
Same(x, y) ==
  /\ ARec(x) /\ BRec(y)
  /\ x.phase = y.phase
  /\ x.rec = y.rec
  /\ x.proven = y.proved
  /\ x.loaded = y.loaded
  /\ x.skipped = y.skip
  /\ (x.phase = "begun" => x.reuse = y.skip0)
  /\ (x.phase = "idle" => x.loaded = Missing /\ x.skipped = FALSE)

LEMMA SameInit == Same(F!Start, T!Start)
BY DEF Same, ARec, BRec, F!Start, T!Start

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y),
         F!Legal(x, e), T!Legal(y, e)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "begin"
  <2>1. x.phase = "idle" BY <1>1 DEF F!Legal
  <2>2. e.files \in Edition BY <1>1 DEF Events
  <2>3. (x.rec = e.files) => y.rec # Missing BY <2>2, EditionNotMissing DEF Same
  <2> QED BY <1>1, <2>1, <2>3 DEF Same, ARec, BRec, F!After, T!After, F!Reuse, T!BeginSkip
<1>2. CASE e.event = "load"
  <2>1. x.phase = "begun" BY <1>2 DEF F!Legal
  <2> QED BY <1>2, <2>1 DEF Same, ARec, BRec, F!After, T!After, F!Skip, T!LoadSkip
<1>3. CASE e.event = "finish"
  BY <1>3 DEF Same, ARec, BRec, F!After, T!After, F!Recorded, T!RecordAfter,
              F!Established, T!Established
<1> QED BY <1>1, <1>2, <1>3 DEF Events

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
<1>1. F!Legal(x, e) = T!Legal(y, e) BY DEF Same, Events, F!Legal, T!Legal
<1>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY DEF F!When, T!When, F!While, T!While
<1>3. ASSUME F!Legal(x, e) PROVE F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "begin" BY <2>1 DEF F!Effect, T!Effect
  <2>2. CASE e.event = "load"
    <3>1. x.phase = "begun" BY <1>3, <2>2 DEF F!Legal
    <3> QED BY <2>2, <3>1 DEF Same, F!Effect, T!Effect, F!Skip, T!LoadSkip
  <2>3. CASE e.event = "finish"
    BY <2>3 DEF Same, F!Effect, T!Effect, F!Recorded, T!RecordAfter,
                F!Established, T!Established
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>4. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF Same, F!Shall, T!Shall, F!Passed, T!ProvedNow, T!Established
<1> QED BY <1>1, <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY SameInit DEF AgreeInit
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
