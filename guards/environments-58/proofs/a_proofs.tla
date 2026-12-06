---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any values.
EXTENDS SpexStatements_a, TLAPS

\* In every reached state, the file holds a derivation or the reader's text, not both.
Inv(s) == s.derived = Missing \/ s.kept = Missing

LEMMA InvInit == Inv(T!Start)
BY DEF Inv, T!Start

LEMMA InvStep ==
  ASSUME NEW s, NEW e \in Events, Inv(s)
  PROVE  Inv(T!After(s, e))
<1>1. CASE e.event = "install"
  BY <1>1 DEF Inv, T!After, T!Placing
<1>2. CASE e.event = "write"
  BY <1>2 DEF Inv, T!After
<1>3. CASE e.event = "forget"
  BY <1>3 DEF Inv, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA RuleInv ==
  ASSUME NEW s, Inv(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. e \in [event : {"install"}, holds : (Version \cup {Missing}), providing : BOOLEAN]
  BY <1>1 DEF Events
<1>3. T!Placing(e) # Missing => T!Placing(e) \in Version
  BY <1>2 DEF T!Placing
<1> QED BY <1>1, <1>3, VersionNotMissing
        DEF Inv, T!Shall, T!Effect, T!After, T!While

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => Inv(state) BY InvInit DEF RuleInit
<1>2. Inv(state) /\ [RuleNext]_state => Inv(state)'
  BY InvStep DEF RuleNext, T!Legal
<1>3. Inv(state) => RuleAt(state) BY RuleInv
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec
====
