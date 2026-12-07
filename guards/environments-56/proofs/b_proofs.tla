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
<1>1. T!Keeps(s, e) BY DEF T!While, T!Keeps, T!Claimants
<1>2. T!After(s, e).standing = s.standing BY <1>1 DEF T!After
<1>3. s.standing # Missing BY DEF T!While
<1> QED BY <1>2, <1>3 DEF T!Shall, T!Effect, T!Claimants

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* From any one state, a and b take the same step and give the same answers.
LEMMA SameStep ==
  ASSUME NEW x, NEW e \in Events
  PROVE  /\ F!After(x, e) = T!After(x, e)
         /\ F!Effect(x, e) = T!Effect(x, e)
         /\ F!Legal(x, e) = T!Legal(x, e)
<1>1. e.event = "install" BY DEF Events
<1>2. F!After(x, e) = T!After(x, e)
  BY <1>1 DEF F!After, T!After, F!StillClaimed, T!Keeps, F!Claimants, T!Claimants,
              F!PackageFirst, T!PackageFirst
<1>3. F!Effect(x, e) = T!Effect(x, e)
  BY <1>1, <1>2 DEF F!Effect, T!Effect, F!Claimants, T!Claimants
<1>4. F!Legal(x, e) = T!Legal(x, e) BY <1>1 DEF F!Legal, T!Legal
<1> QED BY <1>2, <1>3, <1>4

LEMMA AgreeSame == \A x : AgreeAt(x, x)
<1> SUFFICES ASSUME NEW x, NEW e \in Events
             PROVE  /\ F!Legal(x, e) = T!Legal(x, e)
                    /\ F!Legal(x, e) =>
                         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(x, e))
                         /\ F!Effect(x, e) = T!Effect(x, e)
                         /\ (F!When(e) /\ F!While(x, e)) =>
                              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(x, e, f)
  BY DEF AgreeAt
<1>1. F!Legal(x, e) = T!Legal(x, e) /\ F!Effect(x, e) = T!Effect(x, e) BY SameStep
<1>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(x, e))
  BY DEF F!When, T!When, F!While, T!While
<1>3. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(x, e, f)
  BY DEF F!Shall, T!Shall
<1> QED BY <1>1, <1>2, <1>3

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other BY DEF AgreeInit, F!Start, T!Start
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY SameStep DEF AgreeNext
<1>3. first = other => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
