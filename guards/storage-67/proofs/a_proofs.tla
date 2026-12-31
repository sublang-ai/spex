---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_a, TLAPS

\* The unlocked check never publishes. A locked change requires a match
\* and excludes the rival, independently of how the state was reached.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!When, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
