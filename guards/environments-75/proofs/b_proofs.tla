---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule in any state,
\* and it agrees with a, the two keeping the same state at every step.
EXTENDS SpexStatements_b, TLAPS

LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "publish" BY DEF T!When
<1> QED BY <1>1 DEF T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

LEMMA EventKinds == \A e \in Events : e.event = "write" \/ e.event = "publish"
BY DEF Events

LEMMA AgreeSame == \A x : AgreeAt(x, x)
<1> SUFFICES ASSUME NEW x, NEW e \in Events PROVE
      /\ F!Legal(x, e) = T!Legal(x, e)
      /\ F!Legal(x, e) =>
           /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(x, e))
           /\ F!Effect(x, e) = T!Effect(x, e)
           /\ (F!When(e) /\ F!While(x, e)) =>
                \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(x, e, f)
  BY DEF AgreeAt
<1>1. CASE e.event = "write"
  BY <1>1 DEF F!Legal, T!Legal, F!When, T!When, F!While, T!While, F!Effect, T!Effect
<1>2. CASE e.event = "publish"
  <2>1. F!Legal(x, e) = T!Legal(x, e) BY <1>2 DEF F!Legal, T!Legal
  <2>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(x, e))
    BY DEF F!When, T!When, F!While, T!While
  <2>3. F!Effect(x, e) = T!Effect(x, e)
    <3>1. F!Names(x, e.name) = T!NamedBy(x, e.name) BY DEF F!Names, T!NamedBy
    <3> QED BY <1>2, <3>1 DEF F!Effect, T!Effect, T!CapturedName
  <2>4. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(x, e, f)
    BY DEF F!Shall, T!Shall
  <2> QED BY <2>1, <2>2, <2>3, <2>4
<1> QED BY <1>1, <1>2, EventKinds

LEMMA SameStep == \A x, e : e \in Events => F!After(x, e) = T!After(x, e)
<1> SUFFICES ASSUME NEW x, NEW e \in Events PROVE F!After(x, e) = T!After(x, e)
  OBVIOUS
<1>1. CASE e.event = "write" BY <1>1 DEF F!After, T!After, F!Rewritten
<1>2. CASE e.event = "publish" BY <1>2 DEF F!After, T!After, F!Rewritten
<1> QED BY <1>1, <1>2, EventKinds

\* The two translations keep the same state.
Inv == first = other

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Inv BY DEF AgreeInit, Inv, F!Start, T!Start
<1>2. Inv /\ [AgreeNext]_<<first, other>> => Inv'
  <2> SUFFICES ASSUME Inv, [AgreeNext]_<<first, other>>
               PROVE Inv'
    OBVIOUS
  <2>1. CASE AgreeNext
    <3>1. PICK e \in Events : /\ F!Legal(first, e) /\ T!Legal(other, e)
                              /\ first' = F!After(first, e) /\ other' = T!After(other, e)
      BY <2>1 DEF AgreeNext
    <3> QED BY <3>1, SameStep DEF Inv
  <2>2. CASE UNCHANGED <<first, other>> BY <2>2 DEF Inv
  <2> QED BY <2>1, <2>2
<1>3. Inv => AgreeAt(first, other) BY AgreeSame DEF Inv
<1> QED BY <1>1, <1>2, <1>3, PTL DEF AgreeSpec, Agrees
====
