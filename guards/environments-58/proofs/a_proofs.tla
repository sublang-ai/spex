---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any values.
EXTENDS SpexStatements_a, TLAPS

\* At an install where an edited file stands, the model leaves the state as it is.
LEMMA InstallKeeps ==
  ASSUME NEW s, NEW e, T!When(e), T!While(s, e)
  PROVE  T!After(s, e) = s
BY DEF T!When, T!While, T!After

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. T!After(s, e) = s BY InstallKeeps
<1>2. e.event = "install" BY DEF T!When
<1>3. T!Effect(s, e) = [derived |-> s.derived, kept |-> s.kept]
  BY <1>1, <1>2 DEF T!Effect
<1> QED BY <1>3 DEF T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
