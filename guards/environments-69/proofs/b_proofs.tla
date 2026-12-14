---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

\* The intersection can contain only the receiving origin.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* Intersecting the grants with the destination gives the same result
\* as testing for the destination's grant. Both skip it for discovery.
LEMMA AgreeAnyStates == \A x, y : AgreeAt(x, y)
BY Zenon DEF AgreeAt, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
       F!Effect, T!Effect, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeAt(first, other) BY AgreeAnyStates
<1> QED BY <1>1, PTL DEF Agrees
====
