---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

\* Each commit reports the current pair and keeps the Space slot.
LEMMA CommitPreserves == \A s : RuleAt(s)
BY DEF RuleAt, T!When, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY CommitPreserves
<1> QED BY <1>1, PTL DEF KeepsRule

Same(x, y) == x.pending = y.pending /\ x.other = y.pair

\* Each event sets both fields in both representations.
LEMMA SameAfter ==
  \A x, y : \A e \in Events : Same(F!After(x, e), T!After(y, e))
BY DEF Events, Same, F!After, T!After, F!Start, T!Start

LEMMA SameAnswers == \A x, y : Same(x, y) => AgreeAt(x, y)
BY DEF Same, AgreeAt, Events, F!Legal, T!Legal, F!When, T!When,
       F!While, T!While, F!Effect, T!Effect, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY SameAfter DEF AgreeNext
<1>3. Same(first, other) => AgreeAt(first, other) BY SameAnswers
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
