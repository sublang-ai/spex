---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any pairs.
EXTENDS SpexStatements_a, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "fail"
  <2>1. e.busy \in BOOLEAN BY <1>1 DEF Events
  <2> QED BY <1>1, <2>1
          DEF T!Shall, T!ShallAtFail, T!Effect, T!After, T!PutsBack, T!Idle
<1>2. CASE e.event = "answer"
  BY <1>2 DEF T!Shall, T!ShallAtAnswer, T!Effect, T!After, T!Idle
<1> QED BY <1>1, <1>2 DEF T!When

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
