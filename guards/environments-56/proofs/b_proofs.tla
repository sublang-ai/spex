---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!After, T!Claimants

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a and b hold the same state.
Same(x, y) == x = y

\* From two equal states, each event leads to two equal states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. e.event = "install" BY DEF Events
<1>2. F!Claimants(e) = T!Claimants(e) BY DEF F!Claimants, T!Claimants
<1>3. x = y BY DEF Same
<1>4. F!After(x, e) = IF F!Keeps(x, e) THEN [standing |-> x.standing]
                      ELSE IF F!Claimants(e) = {} THEN [standing |-> Missing]
                      ELSE [standing |-> F!PackageFirst(F!Claimants(e))]
  BY <1>1 DEF F!After
<1>5. T!After(y, e) = IF y.standing # Missing /\ y.standing \in T!Claimants(e)
                      THEN [standing |-> y.standing]
                      ELSE IF T!Claimants(e) = {} THEN [standing |-> Missing]
                      ELSE [standing |-> T!PackageFirst(T!Claimants(e))]
  BY DEF T!After
<1> QED BY <1>2, <1>3, <1>4, <1>5 DEF Same, F!Keeps, F!PackageFirst, T!PackageFirst

\* At two equal states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1>1. ASSUME NEW e \in Events PROVE F!Effect(x, e) = T!Effect(y, e)
  <2>1. F!After(x, e) = T!After(y, e) BY StepSame DEF Same
  <2> QED BY <2>1 DEF Same, Events, F!Effect, T!Effect, F!Claimants, T!Claimants
<1> QED BY <1>1 DEF AgreeAt, Same, Events, F!Legal, T!Legal, F!When, T!When,
                   F!While, T!While, F!Keeps, F!Claimants, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
