---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule.
EXTENDS SpexStatements_a, TLAPS

\* The rule holds of the model's effect in every state, reached or not:
\* a publication uploads nothing or the package it names.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events, T!When(e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "publish" BY DEF T!When
<1>2. T!Effect(s, e) \in {[uploaded |-> {}], [uploaded |-> {e.name}]}
  BY <1>1 DEF T!Effect
<1> QED BY <1>2 DEF T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
