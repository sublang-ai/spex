---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* Proofs for translation a: its model keeps the rule.
EXTENDS SpexStatements_a, TLAPS

\* Where an edited file stands, an install leaves the state as it is.
LEMMA InstallKeeps ==
  ASSUME NEW s, NEW e \in Events, e.event = "install", T!While(s, e)
  PROVE  T!After(s, e) = s
BY DEF T!After, T!While, T!Stands, T!IsDerivation, T!IsRecorded

\* At any state, at any legal event where the rule applies, a's effect obeys it.
LEMMA RuleAtAny == ASSUME NEW s PROVE RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!After(s, e) = s BY <1>1, InstallKeeps
<1> QED BY <1>1, <1>2 DEF T!Effect, T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAtAny
<1> QED BY <1>1, PTL DEF KeepsRule
====
