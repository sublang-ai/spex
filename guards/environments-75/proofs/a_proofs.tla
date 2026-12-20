---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: in any state, a publication uploads at
\* most a release naming the package it was given.
EXTENDS SpexStatements_a, TLAPS

LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "publish" BY DEF T!When
<1> QED BY <1>1 DEF T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
