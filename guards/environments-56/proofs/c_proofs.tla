---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* Proofs for translation c: it keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS

\* The rule holds of c's effect at every state, so no invariant is needed.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect,
       T!After, T!Candidates

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* Both states stay one record of one field, `standing`, equal in the two.
SameState(x, y) == x = y /\ x = [standing |-> x.standing]

\* On one state, a's next state and effect are c's, and a's next state is a record.
LEMMA StepSame ==
  ASSUME NEW s, NEW e \in Events, s = [standing |-> s.standing]
  PROVE  /\ F!After(s, e) = T!After(s, e)
         /\ F!Effect(s, e) = T!Effect(s, e)
         /\ F!After(s, e) = [standing |-> F!After(s, e).standing]
<1> DEFINE C == e.selected \cap e.providing
<1>1. e.event = "install" /\ F!Providers(e) = C /\ T!Candidates(e) = C
  BY DEF Events, F!Providers, T!Candidates
<1>2. F!Keeps(s, e) <=> s.standing \in C
  BY <1>1, PackageNotMissing DEF Events, PackageSets, F!Keeps
<1>3. CASE s.standing \in C
  <2>1. F!After(s, e) = s /\ T!After(s, e) = s BY <1>1, <1>2, <1>3 DEF F!After, T!After
  <2> QED BY <1>1, <1>2, <1>3, <2>1 DEF F!Effect, T!Effect
<1>4. CASE s.standing \notin C /\ C = {}
  <2>1. F!After(s, e) = [standing |-> Missing] /\ T!After(s, e) = [standing |-> Missing]
    BY <1>1, <1>2, <1>4 DEF F!After, T!After
  <2> QED BY <1>1, <1>2, <1>4, <2>1 DEF F!Effect, T!Effect
<1>5. CASE s.standing \notin C /\ C # {}
  <2> DEFINE P == PackageFirst(C)
  <2>1. F!PackageFirst(F!Providers(e)) = P /\ T!PackageFirst(T!Candidates(e)) = P
    BY <1>1 DEF F!PackageFirst, T!PackageFirst, PackageFirst
  <2>2. F!After(s, e) = [standing |-> P] /\ T!After(s, e) = [standing |-> P]
    BY <1>1, <1>2, <1>5, <2>1 DEF F!After, T!After
  <2> QED BY <1>1, <1>2, <1>5, <2>1, <2>2 DEF F!Effect, T!Effect
<1> QED BY <1>3, <1>4, <1>5

LEMMA AgreeSame ==
  ASSUME NEW s, s = [standing |-> s.standing]
  PROVE  AgreeAt(s, s)
BY StepSame DEF AgreeAt, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => SameState(first, other)
  BY DEF AgreeInit, SameState, F!Start, T!Start
<1>2. SameState(first, other) /\ [AgreeNext]_<<first, other>>
        => SameState(first, other)'
  BY StepSame DEF SameState, AgreeNext
<1>3. SameState(first, other) => AgreeAt(first, other)
  BY AgreeSame DEF SameState
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
