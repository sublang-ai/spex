---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

\* Discovery sends no token. Every other issuer belongs to the selected singleton.
LEMMA IssuersBound == \A e : T!SentIssuers(e) \subseteq {e.to}
BY DEF T!SentIssuers

LEMMA RuleAnyState == \A s : RuleAt(s)
BY IssuersBound DEF RuleAt, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* Each answer depends only on the inputs to this call.
LEMMA AgreementAnyStates == \A x, y : AgreeAt(x, y)
BY DEF AgreeAt, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
       F!Effect, T!Effect, T!SentIssuers, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeAt(first, other) BY AgreementAnyStates
<1> QED BY <1>1, PTL DEF Agrees
====
