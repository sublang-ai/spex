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
<1>1. s # Missing /\ s \in T!Claimants(e) BY DEF T!While, T!Claimants
<1>2. T!After(s, e) = s BY <1>1 DEF T!After
<1> QED BY <1>1, <1>2 DEF T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record holds the package whose copy b's state names.
Same(x, y) == x = [standing |-> y]

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. e.event = "install" BY DEF Events
<1>2. x.standing = y BY DEF Same
<1>3. F!Keeps(x, e) <=> (y # Missing /\ y \in T!Claimants(e))
  BY <1>2 DEF F!Keeps, F!Claimants, T!Claimants
<1>4. F!Claimants(e) = T!Claimants(e) BY DEF F!Claimants, T!Claimants
<1>5. F!PackageFirst(F!Claimants(e)) = T!PackageFirst(T!Claimants(e))
  BY <1>4 DEF F!PackageFirst, T!PackageFirst
<1>6. CASE F!Keeps(x, e)
  BY <1>1, <1>2, <1>3, <1>6 DEF Same, F!After, T!After
<1>7. CASE ~F!Keeps(x, e) /\ F!Claimants(e) = {}
  BY <1>1, <1>3, <1>4, <1>7 DEF Same, F!After, T!After
<1>8. CASE ~F!Keeps(x, e) /\ F!Claimants(e) # {}
  BY <1>1, <1>3, <1>4, <1>5, <1>8 DEF Same, F!After, T!After
<1> QED BY <1>6, <1>7, <1>8

\* At two such states, the two translations give the same four answers.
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
<1>1. e.event = "install" BY DEF Events
<1>2. x.standing = y BY DEF Same
<1>3. Same(F!After(x, e), T!After(y, e)) BY StepSame
<1>4. F!After(x, e).standing = T!After(y, e) BY <1>3 DEF Same
<1>5. F!Claimants(e) = T!Claimants(e) BY DEF F!Claimants, T!Claimants
<1>6. F!Legal(x, e) = T!Legal(y, e) BY <1>1 DEF F!Legal, T!Legal
<1>7. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY <1>2 DEF F!When, T!When, F!While, T!While
<1>8. F!Effect(x, e) = T!Effect(y, e)
  BY <1>1, <1>4, <1>5 DEF F!Effect, T!Effect
<1>9. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY <1>2 DEF F!Shall, T!Shall, T!Claimants
<1> QED BY <1>6, <1>7, <1>8, <1>9

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
