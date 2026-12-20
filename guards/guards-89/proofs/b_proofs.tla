---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record of what stands, typed, and b's pair of whether something
\* stands and whether it bears the mark.
Shape(x) == x \in [stands : BOOLEAN, folderlink : BOOLEAN, marklink : BOOLEAN, text : 0..3]
Same(x, y) == Shape(x) /\ y = <<x.stands, F!Marked(x)>>

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "stand"
  BY <1>1 DEF Same, Shape, Events, F!After, T!After, F!Marked, T!Bears
<1>2. CASE e.event = "run"
  BY <1>2 DEF Same, Shape, Events, F!After, T!After, F!Marked
<1> QED BY <1>1, <1>2 DEF Events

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
<1>1. CASE e.event = "stand"
  BY <1>1 DEF Same, Shape, Events, F!Legal, T!Legal, F!When, T!When, F!Effect, T!Effect
<1>2. CASE e.event = "run"
  <2>1. Effects(e) = [gone : BOOLEAN] BY <1>2 DEF Effects
  <2> QED BY <1>2, <2>1 DEF Same, Shape, Events, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                            F!Effect, T!Effect, F!Shall, T!Shall, F!Marked
<1> QED BY <1>1, <1>2 DEF Events

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, Shape, F!Start, T!Start, F!Marked
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
