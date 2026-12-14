---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_a, TLAPS

\* At finish, a change the agent may not make is a revision and a reason
\* not to publish, so the guard neither passes nor is fit to publish.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!When, T!While, T!Shall, T!Effect, T!MayNot, T!Revised

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
