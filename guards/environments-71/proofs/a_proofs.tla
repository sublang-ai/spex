---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule environments-70,
\* for any origins. The rule holds of the model's effect in every state,
\* reached or not, so the proof needs no invariant.
EXTENDS SpexStatements_a, TLAPS

\* At an install, in any state, the model asks only the locked origin and
\* the one trusted in its place.
LEMMA AskedAtInstall ==
  \A s, e : e.event = "install" => T!Asked(s, e) \subseteq T!Allowed(e)
BY DEF T!Asked, T!Allowed, T!Beyond

\* At an install, in any state, the model's effect keeps Shall.
LEMMA ShallAtInstall ==
  \A s, e : e.event = "install" => T!Shall(s, e, T!Effect(s, e))
BY AskedAtInstall DEF T!Shall, T!Effect

\* The rule holds of the model's effect in every state, reached or not:
\* every event is legal there, and the rule applies at an install alone.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY ShallAtInstall DEF RuleAt, T!Legal, T!When, T!While

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
