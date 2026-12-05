---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: it keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* Where the rule applies, the standing copy is kept, whatever the state.
LEMMA RuleEverywhere ==
  ASSUME NEW s, NEW e \in Events, T!Legal(s, e), T!When(e), T!While(s, e)
  PROVE  T!Shall(s, e, T!Effect(s, e))
<1>0. e.event = "install" BY DEF Events
<1>1. T!Keeps(s, e) BY DEF T!While, T!Keeps, T!Claimants
<1>2. T!After(s, e) = [standing |-> s.standing] BY <1>0, <1>1 DEF T!After
<1>3. T!After(s, e).standing = s.standing /\ s.standing # Missing BY <1>2 DEF T!While
<1>4. T!Effect(s, e) = [standing |-> s.standing,
                        blocked |-> T!Claimants(e) \ {s.standing}]
  BY <1>0, <1>3 DEF T!Effect
<1> QED BY <1>4 DEF T!Shall, T!Claimants

LEMMA RuleAtEverywhere == \A s : RuleAt(s)
BY RuleEverywhere DEF RuleAt

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAtEverywhere
<1> QED BY <1>1, PTL DEF KeepsRule

\* On one state, a and b take the same next state and give the same effect.
LEMMA SameAfter ==
  ASSUME NEW s, NEW e \in Events
  PROVE  F!After(s, e) = T!After(s, e)
<1>0. e.event = "install" BY DEF Events
<1>1. F!Keeps(s, e) = T!Keeps(s, e) BY DEF F!Keeps, T!Keeps, F!Claimants, T!Claimants
<1>2. F!Claimants(e) = T!Claimants(e) BY DEF F!Claimants, T!Claimants
<1>3. T!After(s, e) = IF T!Keeps(s, e)
                      THEN [standing |-> s.standing]
                      ELSE IF T!Claimants(e) = {}
                           THEN [standing |-> Missing]
                           ELSE [standing |-> PackageFirst(T!Claimants(e))]
  BY <1>0 DEF T!After, T!PackageFirst, PackageFirst
<1>4. F!After(s, e) = IF F!Keeps(s, e)
                      THEN [standing |-> s.standing]
                      ELSE IF F!Claimants(e) = {}
                           THEN [standing |-> Missing]
                           ELSE [standing |-> PackageFirst(F!Claimants(e))]
  BY DEF F!After, F!PackageFirst, PackageFirst
<1> QED BY <1>1, <1>2, <1>3, <1>4

LEMMA SameEffect ==
  ASSUME NEW s, NEW e \in Events
  PROVE  F!Effect(s, e) = T!Effect(s, e)
<1>0. e.event = "install" BY DEF Events
<1>1. F!After(s, e) = T!After(s, e) BY SameAfter
<1> QED BY <1>0, <1>1 DEF F!Effect, T!Effect, F!Claimants, T!Claimants

\* Where the two states are equal, all four answers agree.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, x = y
  PROVE  AgreeAt(x, y)
<1> SUFFICES ASSUME NEW e \in Events
             PROVE  /\ F!Legal(x, e) = T!Legal(y, e)
                    /\ F!Legal(x, e) =>
                         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
                         /\ F!Effect(x, e) = T!Effect(y, e)
                         /\ (F!When(e) /\ F!While(x, e)) =>
                              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt
<1>0. e.event = "install" BY DEF Events
<1>1. F!Effect(x, e) = T!Effect(y, e) BY SameEffect
<1> QED BY <1>0, <1>1 DEF F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                          F!Shall, T!Shall

SameState == first = other

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => SameState BY DEF AgreeInit, SameState, F!Start, T!Start
<1>2. SameState /\ [AgreeNext]_<<first, other>> => SameState'
  BY SameAfter DEF AgreeNext, SameState
<1>3. SameState => AgreeAt(first, other) BY AgreeSame DEF SameState
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
