---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: the model keeps the rule, for any packages.
EXTENDS SpexStatements_a, TLAPS

\* At every state whatever, at every legal event where the rule applies,
\* Shall holds of the model's effect (no invariant is needed).
LEMMA RuleEverywhere ==
  ASSUME NEW s, NEW e \in Events, T!Legal(s, e), T!When(e), T!While(s, e)
  PROVE  T!Shall(s, e, T!Effect(s, e))
BY DEF Events, T!When, T!While, T!Shall, T!Effect, T!Keeps, T!Providers

LEMMA RuleAtEverywhere == \A s : RuleAt(s)
BY RuleEverywhere DEF RuleAt

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAtEverywhere
<1> QED BY <1>1, PTL DEF KeepsRule
====
