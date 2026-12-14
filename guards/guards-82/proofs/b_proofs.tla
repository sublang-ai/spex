---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

\* At finish, a change the agent may not make is a revision and a reason
\* not to publish, so the guard neither passes nor is fit to publish.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!When, T!While, T!Shall, T!Effect, T!MayNot, T!RevisedAny,
       T!PassesOf, T!FitOf

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* A state of either translation: a record of the phase and the seven
\* flags, each flag a Boolean.
Rec(x) ==
  /\ x = [phase |-> x.phase, applies |-> x.applies, code |-> x.code,
          fault |-> x.fault, ownItem |-> x.ownItem, otherItem |-> x.otherItem,
          approval |-> x.approval]
  /\ {x.applies, x.code, x.fault, x.ownItem, x.otherItem, x.approval} \subseteq BOOLEAN

\* The two translations name the same phases differently and keep the
\* same flags.
Same(x, y) ==
  /\ Rec(x) /\ Rec(y)
  /\ \/ x.phase = "inspect" /\ y.phase = "start"
     \/ x.phase = "revise" /\ y.phase = "inspected"
     \/ x.phase = "finish" /\ y.phase = "revised"
     \/ x.phase = "done" /\ y.phase = "done"
  /\ x.applies = y.applies /\ x.code = y.code /\ x.fault = y.fault
  /\ x.ownItem = y.ownItem /\ x.otherItem = y.otherItem
  /\ x.approval = y.approval

LEMMA StepSame ==
  \A x, y : \A e \in Events :
    (Same(x, y) /\ F!Legal(x, e)) => Same(F!After(x, e), T!After(y, e))
<1>1. TAKE x, y
<1>2. TAKE e \in Events
<1>3. CASE e.event = "inspect"
  BY <1>3 DEF Same, Rec, Events, F!Legal, F!After, T!After
<1>4. CASE e.event = "revise"
  BY <1>4 DEF Same, Rec, Events, F!Legal, F!After, T!After
<1>5. CASE e.event = "finish"
  BY <1>5 DEF Same, Rec, Events, F!Legal, F!After, T!After
<1> QED BY <1>3, <1>4, <1>5 DEF Events

LEMMA AgreeSame == \A x, y : Same(x, y) => AgreeAt(x, y)
BY DEF Same, Rec, AgreeAt, Events, Effects, F!Legal, T!Legal, F!When, T!When,
       F!While, T!While, F!Shall, T!Shall, F!Effect, T!Effect,
       F!MayNot, F!Revised, T!MayNot, T!RevisedAny, T!PassesOf, T!FitOf

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, Rec, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
