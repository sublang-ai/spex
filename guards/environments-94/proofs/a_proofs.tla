---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any values.
EXTENDS SpexStatements_a, TLAPS

\* At each event the rule applies to, the model's effect keeps the rule,
\* whatever the state: the publication's effects send nothing or send
\* "begun" with nothing seen, and the host's sends "supplied".
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "publish" BY <1>1 DEF T!Shall, T!Effect
<1>2. CASE e.event = "proceed" BY <1>2 DEF T!Shall, T!Effect
<1>3. CASE e.event = "finish"
  <2>1. CASE s.changed = {} BY <1>3, <2>1 DEF T!Shall, T!Effect
  <2>2. CASE s.changed # {} BY <1>3, <2>2 DEF T!Shall, T!Effect
  <2> QED BY <2>1, <2>2
<1>4. CASE e.event = "supply" BY <1>4 DEF T!Shall, T!Effect
<1> QED BY <1>1, <1>2, <1>3, <1>4 DEF T!When

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
