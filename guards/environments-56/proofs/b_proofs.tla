---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect,
       T!Placed, T!Kept, T!Blocked, T!Providers

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* From one state, each event leads both translations to one state.
LEMMA StepSame ==
  ASSUME NEW x, NEW e \in Events
  PROVE  F!After(x, e) = T!After(x, e)
<1>1. e.event = "install" BY DEF Events
<1>2. F!Cands(e) = T!Providers(e) BY DEF F!Cands, T!Providers
<1>3. F!After(x, e) = IF F!Keeps(x, e)
                      THEN [standing |-> x.standing]
                      ELSE IF F!Cands(e) = {}
                           THEN [standing |-> Missing]
                           ELSE [standing |-> F!PackageFirst(F!Cands(e))]
  BY <1>1 DEF F!After
<1>4. F!Keeps(x, e) <=> (x.standing # Missing /\ x.standing \in T!Providers(e))
  BY DEF F!Keeps, F!Cands, T!Providers
<1>5. CASE x.standing # Missing /\ x.standing \in T!Providers(e)
  BY <1>3, <1>4, <1>5 DEF T!After, T!Placed, T!Kept
<1>6. CASE ~(x.standing # Missing /\ x.standing \in T!Providers(e))
  <2>1. T!Kept(x, e) = Missing BY <1>6 DEF T!Kept
  <2> QED BY <1>2, <1>3, <1>4, <1>6, <2>1 DEF T!After, T!Placed, F!PackageFirst, T!PackageFirst
<1> QED BY <1>5, <1>6

\* At one state, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x
  PROVE  AgreeAt(x, x)
<1>1. ASSUME NEW e \in Events PROVE F!Effect(x, e) = T!Effect(x, e)
  <2>1. F!After(x, e) = T!After(x, e) BY StepSame
  <2>2. T!After(x, e).standing = T!Placed(x, e) BY DEF T!After
  <2> QED BY <2>1, <2>2 DEF Events, F!Effect, F!Cands, T!Effect, T!Blocked, T!Providers
<1> QED BY <1>1 DEF AgreeAt, Events, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                   F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other BY DEF AgreeInit, F!Start, T!Start
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY StepSame DEF AgreeNext
<1>3. first = other => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
