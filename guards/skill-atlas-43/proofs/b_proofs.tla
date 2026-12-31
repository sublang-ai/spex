---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

\* Each refusal preserves the file present at the failed check.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* Both models track the same document and the same callers.
Same(x, y) == x.standing = y.file /\ x.attempted = y.attempted

LEMMA SameStep ==
  \A x, y : Same(x, y) => \A e \in Events : Same(F!After(x, e), T!After(y, e))
BY DEF Same, F!After, T!After, F!Effect, T!Effect

LEMMA SameAnswers == \A x, y : Same(x, y) => AgreeAt(x, y)
BY DEF Same, AgreeAt, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
       F!Effect, T!Effect, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY SameStep DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY SameAnswers
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
