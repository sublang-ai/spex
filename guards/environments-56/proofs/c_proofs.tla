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
<1>1. s # Missing /\ s \in T!Candidates(e) BY DEF T!While, T!Candidates
<1>2. T!NewStanding(s, e) = s BY <1>1 DEF T!NewStanding
<1> QED BY <1>1, <1>2 DEF T!Shall, T!Effect, T!Candidates

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record and c's bare value name the same standing package.
Same(x, y) == x = [standing |-> y]

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. e.event = "install" BY DEF Events
<1>2. x.standing = y BY DEF Same
<1>3. F!Claimants(e) = T!Candidates(e) BY DEF F!Claimants, T!Candidates
<1>4. F!After(x, e) = [standing |-> T!NewStanding(y, e)]
  BY <1>1, <1>2, <1>3 DEF F!After, F!Keeps, T!NewStanding, F!PackageFirst, T!PackageFirst, PackageFirst
<1> QED BY <1>4 DEF Same, T!After

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1> SUFFICES ASSUME NEW e \in Events PROVE
    /\ F!Legal(x, e) = T!Legal(y, e)
    /\ F!Legal(x, e) =>
         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
         /\ F!Effect(x, e) = T!Effect(y, e)
         /\ (F!When(e) /\ F!While(x, e)) =>
              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt
<1>1. e.event = "install" BY DEF Events
<1>2. x.standing = y BY DEF Same
<1>3. F!After(x, e) = [standing |-> T!NewStanding(y, e)]
  BY StepSame DEF Same, T!After
<1>4. F!Effect(x, e) = T!Effect(y, e)
  BY <1>1, <1>3 DEF F!Effect, T!Effect, F!Claimants, T!Candidates
<1>5. F!Legal(x, e) = T!Legal(y, e) BY <1>1 DEF F!Legal, T!Legal
<1>6. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY <1>2 DEF F!When, T!When, F!While, T!While
<1>7. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY <1>2 DEF F!Shall, T!Shall
<1> QED BY <1>4, <1>5, <1>6, <1>7

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
