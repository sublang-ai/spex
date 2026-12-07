---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, FiniteSetTheorems, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect,
       T!Outcome, T!Claimants, T!Fresh

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* A set of packages that has a first member in the declared order.
HasFirst(S) == \E x \in S : \A y \in S : x # y => PackageBefore(x, y)
MinProp(S) == S \subseteq Package => (S = {} \/ HasFirst(S))

\* Every finite set of packages that is not empty has a first member.
LEMMA FirstExists ==
  ASSUME NEW S, IsFiniteSet(S)
  PROVE  MinProp(S)
<1>1. MinProp({}) BY DEF MinProp
<1>2. ASSUME NEW U \in SUBSET S, IsFiniteSet(U), MinProp(U), NEW x \in S \ U
      PROVE  MinProp(U \cup {x})
  <2>1. SUFFICES ASSUME U \cup {x} \subseteq Package PROVE HasFirst(U \cup {x})
    BY DEF MinProp
  <2>2. x \in Package /\ U \subseteq Package BY <2>1
  <2>3. CASE U = {}
    BY <2>3 DEF HasFirst
  <2>4. CASE U # {}
    <3>1. PICK m \in U : \A y \in U : m # y => PackageBefore(m, y)
      BY <1>2, <2>2, <2>4 DEF MinProp, HasFirst
    <3>2. m # x BY <1>2
    <3>3. m \in Package BY <2>2
    <3>4. CASE PackageBefore(m, x)
      BY <3>1, <3>4 DEF HasFirst
    <3>5. CASE ~PackageBefore(m, x)
      <4>1. PackageBefore(x, m) BY <3>2, <3>3, <2>2, <3>5, PackageBeforeTotal
      <4>2. \A y \in U \cup {x} : x # y => PackageBefore(x, y)
        <5> SUFFICES ASSUME NEW y \in U \cup {x}, x # y PROVE PackageBefore(x, y)
          OBVIOUS
        <5>1. y \in U BY <1>2
        <5>2. CASE y = m BY <4>1, <5>2
        <5>3. CASE y # m
          <6>1. PackageBefore(m, y) BY <3>1, <5>1, <5>3
          <6>2. y \in Package BY <5>1, <2>2
          <6> QED BY <4>1, <6>1, <6>2, <3>3, <2>2, PackageBeforeTransitive
        <5> QED BY <5>2, <5>3
      <4> QED BY <4>2 DEF HasFirst
    <3> QED BY <3>4, <3>5
  <2> QED BY <2>3, <2>4
<1> QED BY <1>1, <1>2, FS_Induction

\* The first of a finite nonempty set of packages is one of its members.
LEMMA FirstIn ==
  ASSUME NEW S \in PackageSets, S # {}
  PROVE  PackageFirst(S) \in S
<1>1. IsFiniteSet(S) /\ S \subseteq Package BY DEF PackageSets
<1>2. HasFirst(S) BY <1>1, FirstExists DEF MinProp
<1> QED BY <1>2 DEF HasFirst, PackageFirst

\* The claimants of an install form a finite set of packages.
LEMMA ClaimantsSets ==
  ASSUME NEW e \in Events
  PROVE  /\ F!Claimants(e) \in PackageSets
         /\ T!Claimants(e) = F!Claimants(e)
<1>1. e.selected \in PackageSets BY DEF Events
<1>2. IsFiniteSet(e.selected \cap e.providing)
  BY <1>1, FS_Subset DEF PackageSets
<1> QED BY <1>1, <1>2 DEF PackageSets, F!Claimants, T!Claimants

\* From equal states, each event leads to equal states, with equal effects.
LEMMA StepSame ==
  ASSUME NEW x, NEW e \in Events
  PROVE  /\ F!After(x, e) = T!After(x, e)
         /\ F!Effect(x, e) = T!Effect(x, e)
<1>1. e.event = "install" BY DEF Events
<1>2. /\ F!Claimants(e) \in PackageSets
      /\ T!Claimants(e) = F!Claimants(e)
  BY ClaimantsSets
<1>3. F!Claimants(e) # {} => PackageFirst(F!Claimants(e)) \in F!Claimants(e)
  BY <1>2, FirstIn
<1>4. Missing \notin F!Claimants(e)
  BY <1>2, PackageNotMissing DEF PackageSets
<1>0. /\ F!PackageFirst(F!Claimants(e)) = PackageFirst(F!Claimants(e))
      /\ T!PackageFirst(T!Claimants(e)) = PackageFirst(F!Claimants(e))
  BY <1>2 DEF F!PackageFirst, T!PackageFirst, PackageFirst
<1>5. F!After(x, e) = T!After(x, e)
  BY <1>0, <1>1, <1>2 DEF F!After, T!After, F!Keeps, T!Outcome, T!Fresh
<1>6. F!Effect(x, e) = T!Effect(x, e)
  <2>1. CASE x.standing # Missing /\ x.standing \in F!Claimants(e)
    BY <1>1, <1>2, <2>1 DEF F!Effect, T!Effect, F!After, F!Keeps, T!Outcome
  <2>2. CASE ~(x.standing # Missing /\ x.standing \in F!Claimants(e)) /\ F!Claimants(e) = {}
    BY <1>0, <1>1, <1>2, <2>2 DEF F!Effect, T!Effect, F!After, F!Keeps, T!Outcome, T!Fresh
  <2>3. CASE ~(x.standing # Missing /\ x.standing \in F!Claimants(e)) /\ F!Claimants(e) # {}
    <3>1. PackageFirst(F!Claimants(e)) # Missing BY <1>3, <1>4, <2>3
    <3> QED BY <1>0, <1>1, <1>2, <2>3, <3>1 DEF F!Effect, T!Effect, F!After, F!Keeps, T!Outcome, T!Fresh
  <2> QED BY <2>1, <2>2, <2>3
<1> QED BY <1>5, <1>6

\* At two equal states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x
  PROVE  AgreeAt(x, x)
<1>1. ASSUME NEW e \in Events PROVE F!Effect(x, e) = T!Effect(x, e)
  BY StepSame
<1> QED BY <1>1, ClaimantsSets DEF AgreeAt, Events, F!Legal, T!Legal, F!When, T!When,
                   F!While, T!While, F!Shall, T!Shall, F!Claimants, T!Claimants

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other BY DEF AgreeInit, F!Start, T!Start
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY StepSame DEF AgreeNext
<1>3. first = other => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
