---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "install" BY DEF Events
<1>2. s.standing # Missing /\ s.standing \in T!Contenders(e)
  BY DEF T!While, T!Contenders
<1>3. T!After(s, e) = [standing |-> s.standing] BY <1>1, <1>2 DEF T!After
<1>4. T!Effect(s, e) = [standing |-> s.standing,
                        blocked |-> T!Contenders(e) \ {s.standing}]
  BY <1>1, <1>2, <1>3 DEF T!Effect
<1> QED BY <1>4 DEF T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's state and b's state are the same record.
Same(x, y) == x = y

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. e.event = "install" BY DEF Events
<1> QED BY <1>1 DEF Same, F!After, T!After, F!Keeps, F!Claimants, T!Contenders,
                     F!PackageFirst, T!PackageFirst

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1>1. ASSUME NEW e \in Events PROVE F!Effect(x, e) = T!Effect(y, e)
  <2>1. e.event = "install" BY DEF Events
  <2>2. F!After(x, e) = T!After(y, e) BY StepSame DEF Same
  <2> QED BY <2>1, <2>2 DEF Same, F!Effect, T!Effect, F!Claimants, T!Contenders
<1>2. ASSUME NEW e \in Events PROVE F!Legal(x, e) = T!Legal(y, e)
  BY DEF Events, F!Legal, T!Legal
<1> QED BY <1>1, <1>2 DEF AgreeAt, Same, F!When, T!When, F!While, T!While,
                         F!Shall, T!Shall, T!Contenders

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
