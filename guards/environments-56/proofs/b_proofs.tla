---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, FiniteSetTheorems, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "install" BY DEF Events
<1>2. T!Kept(s, e) = s.standing BY DEF T!While, T!Kept, T!Claimants
<1>3. T!After(s, e) = [standing |-> s.standing] BY <1>1, <1>2, <1>2 DEF T!While, T!After
<1> QED BY <1>1, <1>3 DEF T!Shall, T!Effect, T!Claimants

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* Some member of a nonempty finite set of packages comes before all others.
HasFirst(S) == \E x \in S : \A y \in S : x # y => PackageBefore(x, y)
FirstOrEmpty(U) == U # {} => HasFirst(U)

LEMMA FirstExists ==
  ASSUME NEW S \in SUBSET Package, IsFiniteSet(S), S # {}
  PROVE  PackageFirst(S) \in S
<1>1. FirstOrEmpty(S)
  <2>1. FirstOrEmpty({}) BY DEF FirstOrEmpty
  <2>2. ASSUME NEW U \in SUBSET S, IsFiniteSet(U), FirstOrEmpty(U), NEW z \in S \ U
        PROVE  FirstOrEmpty(U \cup {z})
    <3>1. CASE U = {} BY <3>1 DEF HasFirst, FirstOrEmpty
    <3>2. CASE U # {}
      <4>1. PICK x \in U : \A y \in U : x # y => PackageBefore(x, y)
        BY <2>2, <3>2 DEF HasFirst, FirstOrEmpty
      <4>2. x # z BY <2>2
      <4>3. x \in Package /\ z \in Package BY <2>2
      <4>4. CASE PackageBefore(x, z) BY <4>1, <4>4 DEF HasFirst, FirstOrEmpty
      <4>5. CASE PackageBefore(z, x)
        <5>1. \A y \in U : z # y => PackageBefore(z, y)
          BY <4>1, <4>3, <4>5, <2>2, PackageBeforeTransitive
        <5> QED BY <5>1 DEF HasFirst, FirstOrEmpty
      <4> QED BY <4>2, <4>3, <4>4, <4>5, PackageBeforeTotal
    <3> QED BY <3>1, <3>2
  <2> QED BY <2>1, <2>2, FS_Induction, IsaM("blast")
<1> QED BY <1>1 DEF HasFirst, FirstOrEmpty, PackageFirst

\* The step of each model, written without its CASE.
LEMMA AfterT ==
  ASSUME NEW s, NEW e \in Events
  PROVE  T!After(s, e) =
           [standing |-> IF T!Kept(s, e) # Missing THEN T!Kept(s, e)
                         ELSE IF T!Claimants(e) = {} THEN Missing
                         ELSE PackageFirst(T!Claimants(e))]
<1>1. e.event = "install" BY DEF Events
<1>2. CASE T!Kept(s, e) # Missing BY <1>1, <1>2 DEF T!After
<1>3. CASE T!Kept(s, e) = Missing /\ T!Claimants(e) = {} BY <1>1, <1>3 DEF T!After
<1>4. CASE T!Kept(s, e) = Missing /\ T!Claimants(e) # {} BY <1>1, <1>4 DEF T!After, PackageFirst, T!PackageFirst
<1> QED BY <1>2, <1>3, <1>4

LEMMA AfterF ==
  ASSUME NEW s, NEW e \in Events
  PROVE  F!After(s, e) =
           [standing |-> IF T!Kept(s, e) # Missing THEN T!Kept(s, e)
                         ELSE IF T!Claimants(e) = {} THEN Missing
                         ELSE PackageFirst(T!Claimants(e))]
<1>1. e.event = "install" BY DEF Events
<1>2. F!Claimants(e) = T!Claimants(e) BY DEF F!Claimants, T!Claimants
<1>3. F!Kept(s, e) = T!Kept(s, e) BY DEF F!Kept, T!Kept, F!Claimants, T!Claimants
<1>4. CASE T!Kept(s, e) # Missing BY <1>1, <1>2, <1>3, <1>4 DEF F!After
<1>5. CASE T!Kept(s, e) = Missing /\ T!Claimants(e) = {} BY <1>1, <1>2, <1>3, <1>5 DEF F!After
<1>6. CASE T!Kept(s, e) = Missing /\ T!Claimants(e) # {} BY <1>1, <1>2, <1>3, <1>6 DEF F!After, PackageFirst, F!PackageFirst
<1> QED BY <1>4, <1>5, <1>6

\* Where b's model leaves no copy standing, no package claims the path.
LEMMA NoneStanding ==
  ASSUME NEW s, NEW e \in Events, T!After(s, e).standing = Missing
  PROVE  T!Claimants(e) = {}
<1>1. e.event = "install" BY DEF Events
<1>2. IsFiniteSet(T!Claimants(e)) /\ T!Claimants(e) \in SUBSET Package
  BY FS_Intersection DEF Events, PackageSets, T!Claimants
<1> SUFFICES ASSUME T!Claimants(e) # {} PROVE FALSE OBVIOUS
<1>3. PackageFirst(T!Claimants(e)) \in Package BY <1>2, FirstExists
<1>4. CASE T!Kept(s, e) # Missing BY <1>4, AfterT
<1>5. CASE T!Kept(s, e) = Missing
  <2>1. T!After(s, e).standing = PackageFirst(T!Claimants(e)) BY <1>5, AfterT
  <2> QED BY <2>1, <1>3, PackageNotMissing
<1> QED BY <1>4, <1>5

\* At any state, the two translations give the same four answers.
LEMMA AgreeSame == \A x : AgreeAt(x, x)
<1> SUFFICES ASSUME NEW x, NEW e \in Events
             PROVE  /\ F!Legal(x, e) = T!Legal(x, e)
                    /\ F!Legal(x, e) =>
                         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(x, e))
                         /\ F!Effect(x, e) = T!Effect(x, e)
                         /\ (F!When(e) /\ F!While(x, e)) =>
                              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(x, e, f)
  BY DEF AgreeAt
<1>1. e.event = "install" BY DEF Events
<1>2. F!Claimants(e) = T!Claimants(e) BY DEF F!Claimants, T!Claimants
<1>3. F!Kept(x, e) = T!Kept(x, e) BY <1>2 DEF F!Kept, T!Kept
<1>4. F!After(x, e) = T!After(x, e) BY AfterF, AfterT
<1>5. F!Effect(x, e).blocked = T!Effect(x, e).blocked
  <2>1. CASE T!After(x, e).standing = Missing
    BY <1>1, <1>2, <1>4, <2>1, NoneStanding DEF F!Effect, T!Effect
  <2>2. CASE T!After(x, e).standing # Missing
    BY <1>1, <1>2, <1>4, <2>2 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2
<1>6. F!Effect(x, e) = T!Effect(x, e)
  BY <1>1, <1>4, <1>5 DEF F!Effect, T!Effect
<1> QED BY <1>1, <1>6 DEF F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                         F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other BY DEF AgreeInit, F!Start, T!Start
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  <2> SUFFICES ASSUME first = other, [AgreeNext]_<<first, other>>
               PROVE  first' = other'
    OBVIOUS
  <2>1. CASE AgreeNext
    <3>1. PICK e \in Events : first' = F!After(first, e) /\ other' = T!After(other, e)
      BY <2>1 DEF AgreeNext
    <3>2. F!After(first, e) = T!After(other, e) BY AfterF, AfterT
    <3> QED BY <3>1, <3>2
  <2>2. CASE UNCHANGED <<first, other>> BY <2>2
  <2> QED BY <2>1, <2>2
<1>3. first = other => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
