---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_a, TLAPS

\* A stale save exits before any interruption. Only a staged save can
\* leave the editor's version standing or publish the caller's edit.
LEMMA SaveRule == \A s : RuleAt(s)
BY DEF RuleAt, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY SaveRule
<1> QED BY <1>1, PTL DEF KeepsRule
====
