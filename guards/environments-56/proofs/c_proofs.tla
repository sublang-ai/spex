---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS, FiniteSetTheorems

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!Placed, T!Claimants

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* A nonempty set of packages, all of them under the declared order, has a first.
HasFirst(P) == P # {} => \E x \in P : \A y \in P : x # y => PackageBefore(x, y)

LEMMA FirstExists ==
  ASSUME NEW S \in PackageSets
  PROVE  HasFirst(S)
<1>1. IsFiniteSet(S) /\ S \subseteq Package BY DEF PackageSets
<1>2. HasFirst({}) BY DEF HasFirst
<1>3. ASSUME NEW U \in SUBSET S, IsFiniteSet(U), HasFirst(U), NEW x \in S \ U
      PROVE  HasFirst(U \cup {x})
  <2>1. CASE U = {}
    BY <2>1 DEF HasFirst
  <2>2. CASE U # {}
    <3>1. PICK m \in U : \A y \in U : m # y => PackageBefore(m, y)
      BY <1>3, <2>2 DEF HasFirst
    <3>2. m \in Package /\ x \in Package /\ U \subseteq Package BY <1>1, <1>3
    <3>3. m # x BY <1>3
    <3>4. CASE PackageBefore(m, x)
      BY <3>1, <3>4 DEF HasFirst
    <3>5. CASE ~PackageBefore(m, x)
      <4>1. PackageBefore(x, m) BY <3>2, <3>3, <3>5, PackageBeforeTotal
      <4>2. \A y \in U : x # y => PackageBefore(x, y)
        BY <4>1, <3>1, <3>2, PackageBeforeTransitive
      <4> QED BY <4>2 DEF HasFirst
    <3> QED BY <3>4, <3>5
  <2> QED BY <2>1, <2>2
<1> QED BY <1>1, <1>2, <1>3, FS_Induction

\* The first of a nonempty set of packages is one of them.
LEMMA FirstIn ==
  ASSUME NEW S \in PackageSets, S # {}
  PROVE  PackageFirst(S) \in S
<1>1. HasFirst(S) BY FirstExists
<1> QED BY <1>1 DEF HasFirst, PackageFirst

\* The packages c claims the path for form a set of packages.
LEMMA ClaimantsSets ==
  ASSUME NEW e \in Events
  PROVE  T!Claimants(e) \in PackageSets /\ T!Claimants(e) = F!Cands(e)
<1>1. e.selected \in PackageSets BY DEF Events
<1>2. IsFiniteSet(e.selected \cap e.providing) BY <1>1, FS_Intersection DEF PackageSets
<1> QED BY <1>1, <1>2 DEF PackageSets, T!Claimants, F!Cands

\* From one state, each event leads both translations to one state.
LEMMA StepSame ==
  ASSUME NEW x, NEW e \in Events
  PROVE  F!After(x, e) = T!After(x, e)
<1>1. e.event = "install" BY DEF Events
<1>2. F!Cands(e) = T!Claimants(e) BY DEF F!Cands, T!Claimants
<1>3. F!PackageFirst(F!Cands(e)) = T!PackageFirst(T!Claimants(e))
  BY <1>2 DEF F!PackageFirst, T!PackageFirst
<1>4. F!After(x, e) = IF F!Keeps(x, e) THEN [standing |-> x.standing]
                      ELSE IF F!Cands(e) = {} THEN [standing |-> Missing]
                      ELSE [standing |-> F!PackageFirst(F!Cands(e))]
  BY <1>1 DEF F!After
<1>5. T!After(x, e) = [standing |-> T!Placed(x, e)] BY <1>1 DEF T!After
<1> QED BY <1>2, <1>3, <1>4, <1>5 DEF F!Keeps, T!Placed

\* At one state, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x
  PROVE  AgreeAt(x, x)
<1>1. ASSUME NEW e \in Events PROVE F!Effect(x, e) = T!Effect(x, e)
  <2>1. T!Claimants(e) \in PackageSets /\ T!Claimants(e) = F!Cands(e) BY ClaimantsSets
  <2>2. F!After(x, e) = T!After(x, e) BY StepSame
  <2>3. T!After(x, e).standing = T!Placed(x, e) BY DEF Events, T!After
  <2>4. T!Placed(x, e) = Missing => T!Claimants(e) = {}
    <3>1. CASE x.standing # Missing /\ x.standing \in T!Claimants(e)
      BY <3>1 DEF T!Placed
    <3>2. CASE ~(x.standing # Missing /\ x.standing \in T!Claimants(e)) /\ T!Claimants(e) # {}
      <4>1. PackageFirst(T!Claimants(e)) \in T!Claimants(e) BY <2>1, <3>2, FirstIn
      <4>2. T!Claimants(e) \subseteq Package BY <2>1 DEF PackageSets
      <4>3. T!Placed(x, e) = PackageFirst(T!Claimants(e)) BY <3>2 DEF T!Placed, T!PackageFirst, PackageFirst
      <4> QED BY <4>1, <4>2, <4>3, PackageNotMissing
    <3> QED BY <3>1, <3>2
  <2>5. F!Effect(x, e) = [standing |-> T!Placed(x, e),
                          blocked |-> IF T!Placed(x, e) = Missing THEN {}
                                      ELSE T!Claimants(e) \ {T!Placed(x, e)}]
    BY <2>1, <2>2, <2>3 DEF Events, F!Effect
  <2>6. T!Effect(x, e) = [standing |-> T!Placed(x, e),
                          blocked |-> T!Claimants(e) \ {T!Placed(x, e)}]
    BY DEF Events, T!Effect
  <2> QED BY <2>4, <2>5, <2>6
<1>2. ASSUME NEW e \in Events PROVE F!Legal(x, e) = T!Legal(x, e) /\ T!Legal(x, e)
  BY DEF Events, F!Legal, T!Legal
<1> QED BY <1>1, <1>2 DEF AgreeAt, F!When, T!When, F!While, T!While, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other BY DEF AgreeInit, F!Start, T!Start
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY StepSame DEF AgreeNext
<1>3. first = other => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
