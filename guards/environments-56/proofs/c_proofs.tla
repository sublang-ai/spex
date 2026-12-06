---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. s.standing # Missing /\ s.standing \in T!Providers(e)
  BY DEF T!While, T!Providers
<1>2. T!After(s, e).standing = s.standing
  BY <1>1 DEF T!After
<1> QED BY <1>1, <1>2 DEF T!Shall, T!Effect, T!Providers

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* In one and the same state, a and c give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x
  PROVE  AgreeAt(x, x)
<1> SUFFICES ASSUME NEW e \in Events
             PROVE  /\ F!Legal(x, e) = T!Legal(x, e)
                    /\ F!Legal(x, e) =>
                         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(x, e))
                         /\ F!Effect(x, e) = T!Effect(x, e)
                         /\ (F!When(e) /\ F!While(x, e)) =>
                              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(x, e, f)
  BY DEF AgreeAt
<1>0. e.event = "install" BY DEF Events
<1>1. F!Legal(x, e) = T!Legal(x, e) BY <1>0 DEF F!Legal, T!Legal
<1>2. F!While(x, e) = T!While(x, e)
  BY DEF F!While, T!While, F!Keeps, F!Claimants
<1>3. F!After(x, e) = T!After(x, e)
  BY <1>0 DEF F!After, T!After, F!Keeps, F!Claimants, T!Providers, F!PackageFirst, T!PackageFirst
<1>4. F!Effect(x, e) = T!Effect(x, e)
  BY <1>0, <1>3 DEF F!Effect, T!Effect, F!Claimants, T!Providers
<1>5. \A f : F!Shall(x, e, f) = T!Shall(x, e, f)
  BY DEF F!Shall, T!Shall, F!Claimants
<1> QED BY <1>1, <1>2, <1>4, <1>5 DEF F!When, T!When

\* From one and the same state, each event leads to one and the same state.
LEMMA StepSame ==
  ASSUME NEW x, NEW e \in Events
  PROVE  F!After(x, e) = T!After(x, e)
<1>0. e.event = "install" BY DEF Events
<1> QED BY <1>0 DEF F!After, T!After, F!Keeps, F!Claimants, T!Providers, F!PackageFirst, T!PackageFirst

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other BY DEF AgreeInit, F!Start, T!Start
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY StepSame DEF AgreeNext
<1>3. first = other => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
