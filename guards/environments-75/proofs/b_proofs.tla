---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not:
\* a publication uploads nothing or the package it names.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events, T!When(e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "publish" BY DEF T!When
<1>2. T!Effect(s, e) \in {[uploaded |-> {}], [uploaded |-> {e.name}]}
  BY <1>1 DEF T!Effect
<1> QED BY <1>2 DEF T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's and b's rewrites of a folder give the same function.
LEMMA SameRewrite ==
  ASSUME NEW s, NEW p, NEW n
  PROVE  F!Rewrite(s, p, n) = T!Rewrite(s, p, n)
<1>1. CASE n = p
  <2>1. T!Rewrite(s, p, n) = [x \in (DOMAIN s) \ {p} |-> IF x = p THEN n ELSE s[x]]
    BY <1>1 DEF T!Rewrite
  <2>2. F!Rewrite(s, p, n) = [x \in (DOMAIN s) \ {p} |-> s[x]]
    BY <1>1 DEF F!Rewrite
  <2> QED BY <2>1, <2>2
<1>2. CASE n # p
  BY <1>2 DEF F!Rewrite, T!Rewrite
<1> QED BY <1>1, <1>2

\* From one state, each event leads both translations to one state.
LEMMA StepSame ==
  ASSUME NEW x, NEW e \in Events
  PROVE  F!After(x, e) = T!After(x, e)
<1>1. CASE e.event = "write"
  BY <1>1, SameRewrite DEF F!After, T!After
<1>2. CASE e.event = "publish"
  <2>1. e.rename \in Package \cup {Missing} BY <1>2 DEF Events
  <2>2. (e.rename \in Package) = (e.rename # Missing) BY <2>1, PackageNotMissing
  <2> QED BY <1>2, <2>2, SameRewrite DEF F!After, T!After
<1> QED BY <1>1, <1>2 DEF Events

\* At one state, the two translations give the same four answers.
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
<1>1. CASE e.event = "write"
  BY <1>1 DEF F!Legal, T!Legal, F!When, T!When, F!While, T!While, F!Effect, T!Effect
<1>2. CASE e.event = "publish"
  <2>1. e.rename \in Package \cup {Missing} BY <1>2 DEF Events
  <2>2. (e.rename \in Package) = (e.rename # Missing) BY <2>1, PackageNotMissing
  <2>3. F!RenamedTo(x, e) = T!HeldAtCapture(x, e)
    BY <2>2 DEF F!RenamedTo, T!HeldAtCapture, T!HeldAtRead, F!NamedBy, T!NamedBy
  <2>4. F!NamedBy(x, e.name) = T!HeldAtRead(x, e)
    BY DEF F!NamedBy, T!NamedBy, T!HeldAtRead
  <2>5. F!Effect(x, e) = T!Effect(x, e)
    BY <1>2, <2>3, <2>4 DEF F!Effect, T!Effect
  <2>6. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(x, e, f)
    BY DEF F!Shall, T!Shall
  <2> QED BY <1>2, <2>5, <2>6 DEF F!Legal, T!Legal, F!When, T!When, F!While, T!While
<1> QED BY <1>1, <1>2 DEF Events

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other
  <2>1. F!Start = T!Start BY DEF F!Start, T!Start
  <2> QED BY <2>1 DEF AgreeInit
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY StepSame DEF AgreeNext
<1>3. first = other => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
