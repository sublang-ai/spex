---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule in any state,
\* each effect it gives being one the rule allows at its event.
EXTENDS SpexStatements_a, TLAPS

LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "publish" BY <1>1 DEF T!Shall, T!Effect
<1>2. CASE e.event = "proceed" BY <1>2 DEF T!Shall, T!Effect
<1>3. CASE e.event = "finish" /\ s.apart = {} BY <1>3 DEF T!Shall, T!Effect
<1>4. CASE e.event = "finish" /\ s.apart # {} BY <1>4 DEF T!Shall, T!Effect
<1>5. CASE e.event = "supply" BY <1>5 DEF T!Shall, T!Effect
<1>6. CASE e.event \in {"rewrite", "restore"} BY <1>6 DEF T!When
<1> QED BY <1>1, <1>2, <1>3, <1>4, <1>5, <1>6 DEF Events

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
