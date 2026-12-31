---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!When, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* The idle slots differ in representation but both models see a match.
Same(x,y) ==
  /\ x.pending = y.pending
  /\ x.pending \in BOOLEAN
  /\ "current" \in DOMAIN x
  /\ "current" \in DOMAIN y
  /\ "pending" \in DOMAIN x /\ "pending" \in DOMAIN y
  /\ "expected" \in DOMAIN x /\ "original" \in DOMAIN y
  /\ IF x.pending THEN
       /\ x.expected = y.original
       /\ x.current = y.current
       /\ (x.expected = F!EmptySlot) = (y.original[1] = Missing)
     ELSE x.current = x.expected /\ y.current = y.original

LEMMA Initial == Same(F!Start,T!Start)
BY DEF Same, F!Start, T!Start

LEMMA Valid == \A e : F!WellFormed(e) = T!ValidSlot(e)
BY DEF F!WellFormed, F!Slot, F!EmptySlot, T!ValidSlot

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x,y), F!Legal(x,e)
  PROVE Same(F!After(x,e), T!After(y,e))
<1>1. CASE e.event = "read"
  <2>1. F!WellFormed(e) BY <1>1 DEF F!Legal
  <2>2. (F!Slot(e) = F!EmptySlot) = (e.access = Missing)
    BY <2>1, AccessNotMissing DEF F!WellFormed, F!Slot, F!EmptySlot
  <2> QED BY <1>1, <2>2 DEF Same, F!After, T!After, F!Slot, T!Slot
<1>2. CASE e.event = "outside"
  BY <1>2 DEF Same, F!Legal, F!After, T!After, F!Slot, T!Slot
<1>3. CASE e.event = "commit"
  BY <1>3, Initial DEF F!After, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x,y)
  PROVE AgreeAt(x,y)
<1>1. ASSUME NEW e \in Events PROVE F!Legal(x,e) = T!Legal(y,e)
  <2>1. F!WellFormed(e) = T!ValidSlot(e) BY Valid
  <2> QED BY <2>1 DEF Same, F!Legal, T!Legal, Events
<1>2. ASSUME NEW e \in Events, F!Legal(x,e) PROVE F!Effect(x,e) = T!Effect(y,e)
  BY <1>2 DEF Same, F!Legal, F!Effect, T!Effect
<1> QED BY <1>1, <1>2 DEF AgreeAt, Same, F!When, T!When, F!While, T!While, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY Initial DEF AgreeInit
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
