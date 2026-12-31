---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_a, TLAPS

\* A call contacts only its target and either sends its registry
\* credential or sends none, independently of the previous state.
LEMMA RegistryCallSafe == \A s : RuleAt(s)
BY DEF RuleAt, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RegistryCallSafe
<1> QED BY <1>1, PTL DEF KeepsRule
====
