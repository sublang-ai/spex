---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "install"
  BY <1>1 DEF T!Shall, T!Effect, T!After, T!MirrorC, T!MirrorA
<1>2. CASE e.event = "unpair"
  BY <1>2 DEF T!Shall, T!Effect, T!After, T!Arrival
<1> QED BY <1>1, <1>2 DEF T!When

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* The shape of a's state and of b's state.
TypeF(x) == x \in [cReader : SUBSET Skill, cPlaced : SUBSET Skill, cEdited : SUBSET Skill,
                   aReader : SUBSET Skill, aPlaced : SUBSET Skill, aEdited : SUBSET Skill]
TypeT(y) == y \in [cR : SUBSET Skill, cP : SUBSET Skill, cE : SUBSET Skill,
                   aR : SUBSET Skill, aP : SUBSET Skill, aE : SUBSET Skill]

\* No name holds both a reader's folder and a placed one, in b's state.
Apart(y) == /\ y.cR \cap y.cP = {} /\ y.cR \cap y.cE = {}
            /\ y.aR \cap y.aP = {} /\ y.aR \cap y.aE = {}

\* a's record and b's record hold the same folders, field by field.
Same(x, y) == /\ TypeF(x) /\ TypeT(y) /\ Apart(y)
              /\ x.cReader = y.cR /\ x.cPlaced = y.cP /\ x.cEdited = y.cE
              /\ x.aReader = y.aR /\ x.aPlaced = y.aP /\ x.aEdited = y.aE

LEMMA LegalSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  F!Legal(x, e) = T!Legal(y, e)
BY DEF Same, TypeF, TypeT, Events, F!Legal, T!Legal, F!StandsC, F!StandsA,
       T!Stands, T!StandsC, T!StandsA

\* Under Same, both states are the records their fields make.
LEMMA Forms ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  /\ x = [cReader |-> y.cR, cPlaced |-> y.cP, cEdited |-> y.cE,
                 aReader |-> y.aR, aPlaced |-> y.aP, aEdited |-> y.aE]
         /\ y = [cR |-> y.cR, cP |-> y.cP, cE |-> y.cE,
                 aR |-> y.aR, aP |-> y.aP, aE |-> y.aE]
BY DEF Same, TypeF, TypeT

\* From two such states, each event legal in both leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y), F!Legal(x, e), T!Legal(y, e)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  <2>1. e.selected \subseteq Skill /\ e.arriving \in Skill \cup {Missing}
    BY <1>1 DEF Events, SkillSets
  <2>2. F!Arrival(e) = T!Arrival(e) /\ F!Arrival(e) \subseteq Skill
    BY <1>1, <2>1 DEF F!Arrival, T!Arrival
  <2>3. F!After(x, e) = F!InstallAfter(x, e) BY <1>1 DEF F!After
  <2>4. T!After(y, e) = [cR |-> y.cR \cup T!Arrival(e), cP |-> e.selected \ (y.cR \cup T!Arrival(e)),
                         cE |-> {}, aR |-> y.aR, aP |-> e.selected \ y.aR, aE |-> {}]
    BY <1>1 DEF T!After, T!MirrorC, T!MirrorA
  <2>5. F!After(x, e) = [cReader |-> y.cR \cup T!Arrival(e), cPlaced |-> e.selected \ (y.cR \cup T!Arrival(e)),
                         cEdited |-> {}, aReader |-> y.aR, aPlaced |-> e.selected \ y.aR, aEdited |-> {}]
    <3>1. (e.selected \ x.cReader) \ F!Arrival(e) = e.selected \ (y.cR \cup T!Arrival(e))
      BY <2>2 DEF Same
    <3> QED BY <2>2, <2>3, <3>1 DEF Same, F!InstallAfter
  <2>6. Apart(T!After(y, e)) BY <2>4 DEF Same, Apart
  <2>7. TypeT(T!After(y, e)) BY <2>1, <2>2, <2>4 DEF Same, TypeT
  <2>8. TypeF(F!After(x, e)) BY <2>1, <2>2, <2>5 DEF Same, TypeT, TypeF
  <2> QED BY <2>4, <2>5, <2>6, <2>7, <2>8 DEF Same
<1>2. CASE e.event = "unpair"
  BY <1>2 DEF Same, TypeF, TypeT, Apart, Events, F!After, T!After, F!UnpairAfter
<1>3. CASE e.event = "put"
  <2>1. e.skill \in Skill /\ e.agents \in BOOLEAN BY <1>3 DEF Events
  <2>2. CASE e.agents
    <3>1. T!After(y, e) = [y EXCEPT !.aR = y.aR \cup {e.skill}]
      BY <1>3, <2>2 DEF T!After
    <3>2. F!After(x, e) = [x EXCEPT !.aReader = y.aR \cup {e.skill}]
      BY <1>3, <2>2 DEF Same, Apart, F!After, F!PutAfter
    <3>3. Apart(T!After(y, e))
      BY <1>3, <2>2, <3>1, Forms DEF Same, Apart, T!Legal, T!Stands, T!StandsA
    <3>4. TypeT(T!After(y, e)) BY <2>1, <3>1 DEF Same, TypeT
    <3>5. TypeF(F!After(x, e)) BY <2>1, <3>2 DEF Same, TypeF
    <3> QED BY <3>1, <3>2, <3>3, <3>4, <3>5, Forms DEF Same
  <2>3. CASE ~e.agents
    <3>1. T!After(y, e) = [y EXCEPT !.cR = y.cR \cup {e.skill}]
      BY <1>3, <2>3 DEF T!After
    <3>2. F!After(x, e) = [x EXCEPT !.cReader = y.cR \cup {e.skill}]
      BY <1>3, <2>3 DEF Same, Apart, F!After, F!PutAfter
    <3>3. Apart(T!After(y, e))
      BY <1>3, <2>3, <3>1, Forms DEF Same, Apart, T!Legal, T!Stands, T!StandsC
    <3>4. TypeT(T!After(y, e)) BY <2>1, <3>1 DEF Same, TypeT
    <3>5. TypeF(F!After(x, e)) BY <2>1, <3>2 DEF Same, TypeF
    <3> QED BY <3>1, <3>2, <3>3, <3>4, <3>5, Forms DEF Same
  <2> QED BY <2>2, <2>3
<1>4. CASE e.event = "edit"
  <2>1. e.skill \in Skill /\ e.agents \in BOOLEAN BY <1>4 DEF Events
  <2>2. CASE e.agents
    <3>1. e.skill \in y.aR \cup y.aP \cup y.aE BY <1>4, <2>2 DEF T!Legal, T!Stands, T!StandsA
    <3>2. CASE e.skill \in y.aR
      <4>1. F!After(x, e) = x BY <1>4, <2>2, <3>2 DEF Same, F!After, F!EditAfter
      <4>2. T!After(y, e) = y BY <1>4, <2>2, <3>2 DEF Same, Apart, T!After
      <4> QED BY <4>1, <4>2
    <3>3. CASE e.skill \in y.aP
      <4>1. T!After(y, e) = [y EXCEPT !.aP = y.aP \ {e.skill}, !.aE = y.aE \cup {e.skill}]
        BY <1>4, <2>2, <3>3 DEF T!After
      <4>2. F!After(x, e) = [x EXCEPT !.aPlaced = y.aP \ {e.skill}, !.aEdited = y.aE \cup {e.skill}]
        BY <1>4, <2>2, <3>3 DEF Same, Apart, F!After, F!EditAfter
      <4>3. Apart(T!After(y, e)) BY <1>4, <2>2, <3>3, <4>1, Forms DEF Same, Apart
      <4>4. TypeT(T!After(y, e)) BY <2>1, <4>1 DEF Same, TypeT
      <4>5. TypeF(F!After(x, e)) BY <2>1, <4>2 DEF Same, TypeF
      <4> QED BY <4>1, <4>2, <4>3, <4>4, <4>5, Forms DEF Same
    <3>4. CASE e.skill \in y.aE /\ e.skill \notin y.aP
      <4>1. y.aP \ {e.skill} = y.aP /\ y.aE \cup {e.skill} = y.aE BY <3>4
      <4>2. e.skill \notin y.aR BY <3>4 DEF Same, Apart
      <4>3. T!After(y, e) = y BY <1>4, <2>2, <3>4 DEF T!After
      <4>4. F!After(x, e) = [x EXCEPT !.aPlaced = y.aP \ {e.skill}, !.aEdited = y.aE \cup {e.skill}]
        BY <1>4, <2>2, <4>2 DEF Same, F!After, F!EditAfter
      <4> QED BY <4>1, <4>3, <4>4, Forms DEF Same
    <3> QED BY <3>1, <3>2, <3>3, <3>4
  <2>3. CASE ~e.agents
    <3>1. e.skill \in y.cR \cup y.cP \cup y.cE BY <1>4, <2>3 DEF T!Legal, T!Stands, T!StandsC
    <3>2. CASE e.skill \in y.cR
      <4>1. F!After(x, e) = x BY <1>4, <2>3, <3>2 DEF Same, F!After, F!EditAfter
      <4>2. T!After(y, e) = y BY <1>4, <2>3, <3>2 DEF Same, Apart, T!After
      <4> QED BY <4>1, <4>2
    <3>3. CASE e.skill \in y.cP
      <4>1. T!After(y, e) = [y EXCEPT !.cP = y.cP \ {e.skill}, !.cE = y.cE \cup {e.skill}]
        BY <1>4, <2>3, <3>3 DEF T!After
      <4>2. F!After(x, e) = [x EXCEPT !.cPlaced = y.cP \ {e.skill}, !.cEdited = y.cE \cup {e.skill}]
        BY <1>4, <2>3, <3>3 DEF Same, Apart, F!After, F!EditAfter
      <4>3. Apart(T!After(y, e)) BY <1>4, <2>3, <3>3, <4>1, Forms DEF Same, Apart
      <4>4. TypeT(T!After(y, e)) BY <2>1, <4>1 DEF Same, TypeT
      <4>5. TypeF(F!After(x, e)) BY <2>1, <4>2 DEF Same, TypeF
      <4> QED BY <4>1, <4>2, <4>3, <4>4, <4>5, Forms DEF Same
    <3>4. CASE e.skill \in y.cE /\ e.skill \notin y.cP
      <4>1. y.cP \ {e.skill} = y.cP /\ y.cE \cup {e.skill} = y.cE BY <3>4
      <4>2. e.skill \notin y.cR BY <3>4 DEF Same, Apart
      <4>3. T!After(y, e) = y BY <1>4, <2>3, <3>4 DEF T!After
      <4>4. F!After(x, e) = [x EXCEPT !.cPlaced = y.cP \ {e.skill}, !.cEdited = y.cE \cup {e.skill}]
        BY <1>4, <2>3, <4>2 DEF Same, F!After, F!EditAfter
      <4> QED BY <4>1, <4>3, <4>4, Forms DEF Same
    <3> QED BY <3>1, <3>2, <3>3, <3>4
  <2> QED BY <2>2, <2>3
<1>5. CASE e.event = "remove"
  <2>1. e.skill \in Skill /\ e.agents \in BOOLEAN BY <1>5 DEF Events
  <2>2. CASE e.agents
    <3>1. T!After(y, e) = [y EXCEPT !.aR = y.aR \ {e.skill}, !.aP = y.aP \ {e.skill}, !.aE = y.aE \ {e.skill}]
      BY <1>5, <2>2 DEF T!After
    <3>2. F!After(x, e) = [x EXCEPT !.aReader = y.aR \ {e.skill}, !.aPlaced = y.aP \ {e.skill}, !.aEdited = y.aE \ {e.skill}]
      BY <1>5, <2>2 DEF Same, Apart, F!After, F!RemoveAfter
    <3>3. Apart(T!After(y, e)) BY <1>5, <2>2, <3>1, Forms DEF Same, Apart
    <3>4. TypeT(T!After(y, e)) BY <2>1, <3>1 DEF Same, TypeT
    <3>5. TypeF(F!After(x, e)) BY <2>1, <3>2 DEF Same, TypeF
    <3> QED BY <3>1, <3>2, <3>3, <3>4, <3>5, Forms DEF Same
  <2>3. CASE ~e.agents
    <3>1. T!After(y, e) = [y EXCEPT !.cR = y.cR \ {e.skill}, !.cP = y.cP \ {e.skill}, !.cE = y.cE \ {e.skill}]
      BY <1>5, <2>3 DEF T!After
    <3>2. F!After(x, e) = [x EXCEPT !.cReader = y.cR \ {e.skill}, !.cPlaced = y.cP \ {e.skill}, !.cEdited = y.cE \ {e.skill}]
      BY <1>5, <2>3 DEF Same, Apart, F!After, F!RemoveAfter
    <3>3. Apart(T!After(y, e)) BY <1>5, <2>3, <3>1, Forms DEF Same, Apart
    <3>4. TypeT(T!After(y, e)) BY <2>1, <3>1 DEF Same, TypeT
    <3>5. TypeF(F!After(x, e)) BY <2>1, <3>2 DEF Same, TypeF
    <3> QED BY <3>1, <3>2, <3>3, <3>4, <3>5, Forms DEF Same
  <2> QED BY <2>2, <2>3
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
<1>1. F!Legal(x, e) = T!Legal(y, e) BY LegalSame
<1>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY DEF F!When, T!When, F!While, T!While
<1>3. F!Effect(x, e) = T!Effect(y, e)
  <2>1. CASE e.event = "install"
    BY <2>1 DEF Same, TypeF, TypeT, Events, F!Effect, T!Effect, F!Report, F!After, T!After,
               F!InstallAfter, T!MirrorC, T!MirrorA, F!Arrival, T!Arrival
  <2>2. CASE e.event = "unpair"
    BY <2>2 DEF Same, TypeF, TypeT, Events, F!Effect, T!Effect, F!Report, F!After, T!After,
               F!UnpairAfter
  <2>3. CASE e.event \in {"put", "edit", "remove"}
    BY <2>3 DEF F!Effect, T!Effect
  <2> QED BY <2>1, <2>2, <2>3 DEF Events
<1>4. \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF Same, Events, F!Shall, T!Shall, F!Arrival, T!Arrival
<1> QED BY <1>1, <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY DEF AgreeInit, Same, TypeF, TypeT, Apart, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
