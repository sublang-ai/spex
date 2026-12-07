---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any packages.
EXTENDS SpexStatements_a, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "install" BY DEF T!When
<1>2. s.standing \in T!Claimants(e) BY DEF T!While, T!Claimants
<1>3. T!Kept(s, e) = s.standing BY <1>2 DEF T!While, T!Kept
<1>4. T!After(s, e).standing = s.standing BY <1>1, <1>3, <1>2 DEF T!While, T!After
<1>5. T!Effect(s, e) = [standing |-> s.standing,
                        blocked |-> T!Claimants(e) \ {s.standing}]
  BY <1>1, <1>4 DEF T!While, T!Effect
<1> QED BY <1>5 DEF T!Shall, T!Claimants

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
