---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: it keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS

\* c's next state, its CASE unfolded.
LEMMA AfterC ==
  ASSUME NEW s, NEW e \in Events
  PROVE  T!After(s, e) = IF s # Missing /\ s \in T!Contenders(e)
                         THEN s
                         ELSE IF T!Contenders(e) = {}
                              THEN Missing
                              ELSE PackageFirst(T!Contenders(e))
<1>0. e.event = "install" BY DEF Events
<1> QED BY <1>0 DEF T!After, T!PackageFirst, PackageFirst

\* c's effect, its CASE unfolded.
LEMMA EffectC ==
  ASSUME NEW s, NEW e \in Events
  PROVE  T!Effect(s, e) = [standing |-> T!After(s, e),
                           blocked |-> IF T!After(s, e) = Missing
                                       THEN {}
                                       ELSE T!Contenders(e) \ {T!After(s, e)}]
<1>0. e.event = "install" BY DEF Events
<1> QED BY <1>0 DEF T!Effect

\* Where the rule applies, the standing copy is kept, whatever the state.
LEMMA RuleEverywhere ==
  ASSUME NEW s, NEW e \in Events, T!Legal(s, e), T!When(e), T!While(s, e)
  PROVE  T!Shall(s, e, T!Effect(s, e))
<1>1. s # Missing /\ s \in T!Contenders(e) BY DEF T!While, T!Contenders
<1>2. T!After(s, e) = s BY <1>1, AfterC
<1>3. T!Effect(s, e) = [standing |-> s, blocked |-> T!Contenders(e) \ {s}]
  BY <1>1, <1>2, EffectC
<1> QED BY <1>3 DEF T!Shall, T!Contenders

LEMMA RuleAtEverywhere == \A s : RuleAt(s)
BY RuleEverywhere DEF RuleAt

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAtEverywhere
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record holds in its one field what c's state is.
Same(x, y) == x = [standing |-> y]

\* a's next state and effect, unfolded.
LEMMA AfterA ==
  ASSUME NEW s, NEW e \in Events
  PROVE  F!After(s, e) = IF F!Keeps(s, e)
                         THEN [standing |-> s.standing]
                         ELSE IF F!Claimants(e) = {}
                              THEN [standing |-> Missing]
                              ELSE [standing |-> PackageFirst(F!Claimants(e))]
BY DEF F!After, F!PackageFirst, PackageFirst

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  F!After(x, e) = [standing |-> T!After(y, e)]
<1>1. F!Claimants(e) = T!Contenders(e) BY DEF F!Claimants, T!Contenders
<1>2. x.standing = y BY DEF Same
<1>3. F!Keeps(x, e) <=> (y # Missing /\ y \in T!Contenders(e)) BY <1>1, <1>2 DEF F!Keeps
<1> QED BY <1>1, <1>2, <1>3, AfterA, AfterC

\* At two such states, the effects are the same.
LEMMA EffectSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  F!Effect(x, e) = T!Effect(y, e)
<1>1. F!Claimants(e) = T!Contenders(e) BY DEF F!Claimants, T!Contenders
<1>2. F!After(x, e).standing = T!After(y, e) BY StepSame
<1>3. F!Effect(x, e) = IF T!After(y, e) = Missing
                       THEN [standing |-> Missing, blocked |-> {}]
                       ELSE [standing |-> T!After(y, e),
                             blocked |-> T!Contenders(e) \ {T!After(y, e)}]
  BY <1>1, <1>2 DEF F!Effect
<1> QED BY <1>3, EffectC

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
<1>0. e.event = "install" BY DEF Events
<1>1. F!Effect(x, e) = T!Effect(y, e) BY EffectSame
<1>2. x.standing = y BY DEF Same
<1> QED BY <1>0, <1>1, <1>2 DEF F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                                F!Shall, T!Shall

SameState == Same(first, other)

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => SameState BY DEF AgreeInit, SameState, Same, F!Start, T!Start
<1>2. SameState /\ [AgreeNext]_<<first, other>> => SameState'
  BY StepSame DEF AgreeNext, SameState, Same
<1>3. SameState => AgreeAt(first, other) BY AgreeSame DEF SameState
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
