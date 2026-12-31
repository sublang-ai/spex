---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

LEMMA SelectedGrant ==
  \A grants, origin :
    (IF origin \in grants THEN {origin} ELSE {}) = grants \cap {origin}
BY Zenon

LEMMA SameDispatch ==
  \A x, y, e : F!Effect(x, e) = T!Effect(y, e)
BY SelectedGrant DEF F!Effect, T!Effect

LEMMA AgreeAnyStates == \A x, y : AgreeAt(x, y)
BY SameDispatch DEF AgreeAt, F!Legal, T!Legal, F!When, T!When,
                    F!While, T!While, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeAt(first, other) BY AgreeAnyStates
<1> QED BY <1>1, PTL DEF Agrees
====
