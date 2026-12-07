---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any values.
EXTENDS SpexStatements_a, TLAPS

\* At an install, the rule holds of the model's effect in any state.
LEMMA InstallRule ==
  ASSUME NEW s, NEW e \in Events, e.event = "install", T!While(s, e)
  PROVE  T!Shall(s, e, T!Effect(s, e))
<1>1. e \in [event : {"install"}, holds : (Version \cup {Missing}), providing : BOOLEAN]
  BY DEF Events
<1>2. T!After(s, e) = s
  BY <1>1 DEF T!After, T!InstallAfter, T!While, T!FileStands, T!IsWouldPlace,
             T!IsRecorded, T!Placing
<1> QED BY <1>1, <1>2 DEF T!Shall, T!Effect

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "install" BY DEF T!When
<1> QED BY <1>1, InstallRule

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
