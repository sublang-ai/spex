---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_a, TLAPS

\* A difference in any field rules out record equality, so both flags are false.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!When, T!While, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
