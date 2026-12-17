---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "install"
  BY <1>1 DEF T!Shall, T!Effect, T!After
<1>2. CASE e.event = "unpair"
  BY <1>2 DEF T!Shall, T!Effect, T!After
<1> QED BY <1>1, <1>2 DEF T!When

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record and c's record hold the same folders, and in c's record the
\* three kinds in each agent folder share no name.
Same(x, y) ==
  /\ y = [cr |-> y.cr, cp |-> y.cp, ce |-> y.ce,
          ar |-> y.ar, ap |-> y.ap, ae |-> y.ae]
  /\ x = [cReader |-> y.cr, cPlaced |-> y.cp, cEdited |-> y.ce,
          aReader |-> y.ar, aPlaced |-> y.ap, aEdited |-> y.ae]
  /\ y.cr \cap y.cp = {} /\ y.cr \cap y.ce = {} /\ y.cp \cap y.ce = {}
  /\ y.ar \cap y.ap = {} /\ y.ar \cap y.ae = {} /\ y.ap \cap y.ae = {}

\* The two Arrival operators give the same set.
LEMMA ArrivalSame ==
  ASSUME NEW e \in Events, e.event = "install"
  PROVE  F!Arrival(e) = T!Arrival(e)
<1>1. e.arriving \in Skill \cup {Missing} BY DEF Events
<1> QED BY <1>1, SkillNotMissing DEF F!Arrival, T!Arrival

\* From two such states, each event legal in both leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y),
         F!Legal(x, e), T!Legal(y, e)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2>1. F!Arrival(e) = T!Arrival(e) BY <1>1, ArrivalSame
  <2> QED BY <1>1, <2>1 DEF Same, F!After, T!After, F!InstallAfter
<1>2. CASE e.event = "unpair"
  BY <1>2 DEF Same, F!After, T!After, F!UnpairAfter
<1>3. CASE e.event = "put"
  <2> DEFINE k == e.skill
  <2>1. e.agents \in BOOLEAN BY <1>3 DEF Events
  <2>2. CASE e.agents
    <3>1. k \notin y.ar \cup y.ap \cup y.ae BY <1>3, <2>2 DEF T!Legal, T!StandsIn
    <3>2. T!After(y, e) = [y EXCEPT !.ar = y.ar \cup {k}] BY <1>3, <2>2 DEF T!After
    <3>3. F!After(x, e) = [x EXCEPT !.aReader = x.aReader \cup {k}]
      BY <1>3, <2>2 DEF F!After, F!PutAfter
    <3> QED BY <3>1, <3>2, <3>3 DEF Same
  <2>3. CASE ~e.agents
    <3>1. k \notin y.cr \cup y.cp \cup y.ce BY <1>3, <2>3 DEF T!Legal, T!StandsIn
    <3>2. T!After(y, e) = [y EXCEPT !.cr = y.cr \cup {k}] BY <1>3, <2>3 DEF T!After
    <3>3. F!After(x, e) = [x EXCEPT !.cReader = x.cReader \cup {k}]
      BY <1>3, <2>3 DEF F!After, F!PutAfter
    <3> QED BY <3>1, <3>2, <3>3 DEF Same
  <2> QED BY <2>1, <2>2, <2>3
<1>4. CASE e.event = "edit"
  <2> DEFINE k == e.skill
  <2>1. e.agents \in BOOLEAN BY <1>4 DEF Events
  <2>2. CASE e.agents /\ k \in y.ap
    <3>1. k \notin y.ar BY <2>2 DEF Same
    <3>2. T!After(y, e) = [y EXCEPT !.ap = y.ap \ {k}, !.ae = y.ae \cup {k}]
      BY <1>4, <2>2 DEF T!After
    <3>3. F!After(x, e) = [x EXCEPT !.aPlaced = y.ap \ {k}, !.aEdited = y.ae \cup {k}]
      BY <1>4, <2>2, <3>1 DEF Same, F!After, F!EditAfter
    <3> QED BY <3>1, <3>2, <3>3 DEF Same
  <2>3. CASE e.agents /\ k \in y.ar
    BY <1>4, <2>3 DEF Same, F!After, T!After, F!EditAfter
  <2>4. CASE e.agents /\ k \in y.ae
    <3>1. k \notin y.ap /\ k \notin y.ar BY <2>4 DEF Same
    <3>2. y.ap \ {k} = y.ap /\ y.ae \cup {k} = y.ae BY <2>4, <3>1
    <3>3. T!After(y, e) = y BY <1>4, <2>4, <3>1 DEF T!After
    <3>4. F!After(x, e) = [x EXCEPT !.aPlaced = y.ap \ {k}, !.aEdited = y.ae \cup {k}]
      BY <1>4, <2>4, <3>1 DEF Same, F!After, F!EditAfter
    <3> QED BY <3>2, <3>3, <3>4 DEF Same
  <2>5. CASE ~e.agents /\ k \in y.cp
    <3>1. k \notin y.cr BY <2>5 DEF Same
    <3>2. T!After(y, e) = [y EXCEPT !.cp = y.cp \ {k}, !.ce = y.ce \cup {k}]
      BY <1>4, <2>5 DEF T!After
    <3>3. F!After(x, e) = [x EXCEPT !.cPlaced = y.cp \ {k}, !.cEdited = y.ce \cup {k}]
      BY <1>4, <2>5, <3>1 DEF Same, F!After, F!EditAfter
    <3> QED BY <3>1, <3>2, <3>3 DEF Same
  <2>6. CASE ~e.agents /\ k \in y.cr
    BY <1>4, <2>6 DEF Same, F!After, T!After, F!EditAfter
  <2>7. CASE ~e.agents /\ k \in y.ce
    <3>1. k \notin y.cp /\ k \notin y.cr BY <2>7 DEF Same
    <3>2. y.cp \ {k} = y.cp /\ y.ce \cup {k} = y.ce BY <2>7, <3>1
    <3>3. T!After(y, e) = y BY <1>4, <2>7, <3>1 DEF T!After
    <3>4. F!After(x, e) = [x EXCEPT !.cPlaced = y.cp \ {k}, !.cEdited = y.ce \cup {k}]
      BY <1>4, <2>7, <3>1 DEF Same, F!After, F!EditAfter
    <3> QED BY <3>2, <3>3, <3>4 DEF Same
  <2>8. e.agents => k \in y.ar \cup y.ap \cup y.ae
    BY <1>4 DEF T!Legal, T!StandsIn
  <2>9. ~e.agents => k \in y.cr \cup y.cp \cup y.ce
    BY <1>4 DEF T!Legal, T!StandsIn
  <2>10. CASE e.agents BY <2>10, <2>8, <2>2, <2>3, <2>4
  <2>11. CASE ~e.agents BY <2>11, <2>9, <2>5, <2>6, <2>7
  <2> QED BY <2>10, <2>11
<1>5. CASE e.event = "remove"
  BY <1>5 DEF Same, F!After, T!After, F!RemoveAfter
<1> QED BY <1>1, <1>2, <1>3, <1>4, <1>5 DEF Events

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
<1>1. CASE e.event = "install"
  <2>1. F!Arrival(e) = T!Arrival(e) BY <1>1, ArrivalSame
  <2>2. e.arriving \in Skill \cup {Missing} BY <1>1 DEF Events
  <2>3. F!Legal(x, e) = T!Legal(y, e)
    BY <1>1, <2>1, <2>2, SkillNotMissing
       DEF Same, F!Legal, T!Legal, F!StandsC, F!Arrival, T!Arrival
  <2>4. F!Effect(x, e) = T!Effect(y, e)
    BY <1>1, <2>1 DEF Same, F!Effect, T!Effect, F!After, T!After,
                      F!InstallAfter, F!Report
  <2>5. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
    BY <1>1, <2>1 DEF Same, F!Shall, T!Shall
  <2> QED BY <1>1, <2>3, <2>4, <2>5 DEF F!When, T!When, F!While, T!While
<1>2. CASE e.event = "unpair"
  <2>1. F!Effect(x, e) = T!Effect(y, e)
    BY <1>2 DEF Same, F!Effect, T!Effect, F!After, T!After,
                F!UnpairAfter, F!Report
  <2>2. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
    BY <1>2 DEF Same, F!Shall, T!Shall
  <2> QED BY <1>2, <2>1, <2>2 DEF F!Legal, T!Legal, F!When, T!When, F!While, T!While
<1>3. CASE e.event \in {"put", "edit", "remove"}
  <2>1. F!Legal(x, e) = T!Legal(y, e)
    BY <1>3 DEF Same, F!Legal, T!Legal, F!StandsC, F!StandsA, T!StandsIn
  <2> QED BY <1>3, <2>1 DEF F!Effect, T!Effect, F!When, T!When
<1> QED BY <1>1, <1>2, <1>3 DEF Events

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
