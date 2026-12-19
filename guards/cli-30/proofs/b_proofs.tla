---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

\* The model's effect at a failed record is the one the rule requires,
\* in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!Legal, T!When, T!While, T!Shall, T!Effect, T!StillIssued,
       T!Slot, T!Displaced, T!Issued, T!Pending

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record and b's tuple hold the same slot, pending login, displaced
\* pair and issued pair.
Same(x, y) ==
  /\ y = <<y[1], y[2], y[3], y[4]>>
  /\ y[4] \in BOOLEAN
  /\ x = [slot |-> y[1], waiting |-> y[4], held |-> y[2], issued |-> y[3]]

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y), F!Legal(x, e), T!Legal(y, e)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "outside"
  BY <1>1 DEF Same, F!After, T!After, T!Slot, T!Displaced, T!Issued, T!Pending
<1>2. CASE e.event = "signin"
  BY <1>2 DEF Same, F!After, T!After, T!Slot, T!Displaced, T!Issued, T!Pending
<1>3. CASE e.event = "fail"
  <2>1. e.busy \in BOOLEAN BY <1>3 DEF Events
  <2> QED BY <1>3, <2>1 DEF Same, F!After, T!After, F!Rolls, T!StillIssued, T!Slot, T!Displaced, T!Issued, T!Pending
<1> QED BY <1>1, <1>2, <1>3 DEF Events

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
<1>1. CASE e.event = "outside"
  BY <1>1 DEF Same, F!Legal, T!Legal, F!When, T!When, F!Effect, T!Effect, T!Pending
<1>2. CASE e.event = "signin"
  BY <1>2 DEF Same, F!Legal, T!Legal, F!When, T!When, F!Effect, T!Effect, T!Pending, T!Slot
<1>3. CASE e.event = "fail"
  <2>1. e.busy \in BOOLEAN BY <1>3 DEF Events
  <2> QED BY <1>3, <2>1 DEF Same, F!Legal, T!Legal, F!When, T!When, F!While, T!While, F!Effect, T!Effect,
              F!Shall, T!Shall, F!Rolls, T!StillIssued, T!Slot, T!Displaced, T!Issued, T!Pending
<1> QED BY <1>1, <1>2, <1>3 DEF Events

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
