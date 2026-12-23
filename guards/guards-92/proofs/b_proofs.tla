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

\* a's state x and b's state y hold the same words, and a's set of approved
\* words is empty without a record and else holds just the words b's record holds.
Same(x, y) ==
  /\ x.words = y.words
  /\ y.recorded \in BOOLEAN
  /\ x.approved = IF y.recorded THEN {y.approved} ELSE {}

\* Every event is one of the three.
LEMMA EventKinds ==
  ASSUME NEW e \in Events
  PROVE  e.event \in {"reword", "approve", "verify"}
BY DEF Events

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. F!WordsOnceChanged(x, e) = T!WordsThen(y, e)
  BY DEF Same, F!WordsOnceChanged, T!WordsThen
<1>2. CASE e.event = "reword" BY <1>2 DEF Same, F!After, T!After
<1>3. CASE e.event = "approve" BY <1>1, <1>3 DEF Same, F!After, T!After
<1>4. CASE e.event = "verify" BY <1>1, <1>4 DEF Same, F!After, T!After
<1> QED BY <1>2, <1>3, <1>4, EventKinds

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1> SUFFICES ASSUME NEW e \in Events
             PROVE  /\ F!Legal(x, e) = T!Legal(y, e)
                    /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
                    /\ F!Effect(x, e) = T!Effect(y, e)
                    /\ \A f : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt
<1>1. F!WordsOnceChanged(x, e) = T!WordsThen(y, e)
  BY DEF Same, F!WordsOnceChanged, T!WordsThen
<1>2. (F!WordsOnceChanged(x, e) \in x.approved) = T!ApprovedAs(y, T!WordsThen(y, e))
  BY <1>1 DEF Same, T!ApprovedAs
<1>3. F!Legal(x, e) = T!Legal(y, e) BY EventKinds DEF F!Legal, T!Legal
<1>4. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY DEF F!When, T!When, F!While, T!While
<1>5. F!Effect(x, e) = T!Effect(y, e) BY <1>2 DEF F!Effect, T!Effect
<1>6. \A f : F!Shall(x, e, f) = T!Shall(y, e, f) BY <1>2 DEF F!Shall, T!Shall
<1> QED BY <1>3, <1>4, <1>5, <1>6

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
