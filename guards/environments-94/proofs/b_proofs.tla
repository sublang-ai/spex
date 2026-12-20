---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees
\* with a, for any values.
EXTENDS SpexStatements_b, TLAPS

\* At each event the rule applies to, the model's effect keeps the rule,
\* whatever the state.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "publish" BY <1>1 DEF T!Shall, T!Effect
<1>2. CASE e.event = "proceed" BY <1>2 DEF T!Shall, T!Effect
<1>3. CASE e.event = "finish"
  <2>1. CASE T!Clean(s) BY <1>3, <2>1 DEF T!Shall, T!Effect
  <2>2. CASE ~T!Clean(s) BY <1>3, <2>2 DEF T!Shall, T!Effect
  <2> QED BY <2>1, <2>2
<1>4. CASE e.event = "supply" BY <1>4 DEF T!Shall, T!Effect
<1> QED BY <1>1, <1>2, <1>3, <1>4 DEF T!When

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* Both states are records of their fields; a's phase and b's two flags
\* say the same wait, and a's changed files are b's differing ones.
Same(x, y) ==
  /\ x = [phase |-> x.phase, changed |-> x.changed]
  /\ y = [waits |-> y.waits, again |-> y.again, differ |-> y.differ]
  /\ x.changed = y.differ
  /\ \/ x.phase = "idle" /\ y.waits = FALSE /\ y.again = FALSE
     \/ x.phase = "captured" /\ y.waits = TRUE /\ y.again = FALSE
     \/ x.phase = "rereading" /\ y.waits = TRUE /\ y.again = TRUE

\* From two such states, each event both take leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y), F!Legal(x, e), T!Legal(y, e)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "publish" BY <1>1 DEF Same, F!After, T!After
<1>2. CASE e.event = "proceed" BY <1>2 DEF Same, F!After, T!After, F!Legal, T!Legal
<1>3. CASE e.event = "finish" BY <1>3 DEF Same, F!After, T!After, T!Start
<1>4. CASE e.event = "supply" BY <1>4 DEF Same, F!After, T!After
<1>5. CASE e.event = "rewrite"
  <2>1. CASE x.phase = "idle" BY <1>5, <2>1 DEF Same, F!After, T!After
  <2>2. CASE x.phase # "idle" BY <1>5, <2>2 DEF Same, F!After, T!After
  <2> QED BY <2>1, <2>2
<1>6. CASE e.event = "restore"
  <2>1. CASE x.phase = "idle" BY <1>6, <2>1 DEF Same, F!After, T!After
  <2>2. CASE x.phase # "idle"
    <3>1. y.waits = TRUE BY <2>2 DEF Same
    <3>2. F!After(x, e) = [x EXCEPT !.changed = x.changed \ {e.file}] BY <1>6, <2>2 DEF F!After
    <3>3. T!After(y, e) = [y EXCEPT !.differ = y.differ \ {e.file}] BY <1>6, <3>1 DEF T!After
    <3> QED BY <2>2, <3>2, <3>3 DEF Same
  <2> QED BY <2>1, <2>2
<1> QED BY <1>1, <1>2, <1>3, <1>4, <1>5, <1>6 DEF Events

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
<1>1. F!Legal(x, e) = T!Legal(y, e) BY DEF Same, Events, F!Legal, T!Legal
<1>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e)) BY DEF F!When, T!When, F!While, T!While
<1>3. F!Effect(x, e) = T!Effect(y, e) BY DEF Same, Events, F!Effect, T!Effect, T!Clean
<1>4. ASSUME NEW f \in Effects(e), F!When(e)
      PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
  <2>1. CASE e.event = "finish" BY <1>4, <2>1 DEF Effects, F!Shall, T!Shall
  <2>2. CASE e.event = "supply" BY <1>4, <2>2 DEF Effects, F!Shall, T!Shall
  <2>3. CASE e.event \in {"publish", "proceed"} BY <1>4, <2>3 DEF Effects, F!Shall, T!Shall
  <2> QED BY <1>4, <2>1, <2>2, <2>3 DEF F!When
<1> QED BY <1>1, <1>2, <1>3, <1>4 DEF F!When, F!While

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
