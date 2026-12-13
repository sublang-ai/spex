---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any editions.
EXTENDS SpexStatements_a, TLAPS

\* Fields of the model's state.
Fields == {"phase", "rec", "proven", "reuse", "loaded", "skipped"}

\* What every reached state holds: a record of the six fields, its flags
\* Boolean, and the edition the record names one some run proved, or none.
Inv(s) ==
  /\ DOMAIN s = Fields
  /\ s.skipped \in BOOLEAN
  /\ s.reuse \in BOOLEAN
  /\ (s.rec = Missing \/ s.rec \in s.proven)

LEMMA InitInv == Inv(T!Start)
BY DEF Inv, Fields, T!Start

LEMMA StepInv ==
  ASSUME NEW s, NEW e \in Events, Inv(s), T!Legal(s, e)
  PROVE  Inv(T!After(s, e))
<1>1. CASE e.event = "begin"
  BY <1>1 DEF Inv, Fields, T!After, T!Reuse
<1>2. CASE e.event = "load"
  BY <1>2 DEF Inv, Fields, T!After, T!Skip
<1>3. CASE e.event = "finish"
  BY <1>3 DEF Inv, Fields, T!After, T!Recorded, T!Established
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA RuleInv ==
  ASSUME NEW s, Inv(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, e.event = "finish"
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!When
<1>1. T!Effect(s, e) = [recorded |-> T!Recorded(s, e)]
  BY DEF T!Effect
<1>2. T!Recorded(s, e) = Missing \/ T!Recorded(s, e) \in T!Passed(s, e)
  BY DEF Inv, T!Recorded, T!Established, T!Passed
<1> QED BY <1>1, <1>2 DEF T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => Inv(state) BY InitInv DEF RuleInit
<1>2. Inv(state) /\ [RuleNext]_state => Inv(state)'
  BY StepInv DEF RuleNext
<1>3. Inv(state) => RuleAt(state) BY RuleInv
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec
====
