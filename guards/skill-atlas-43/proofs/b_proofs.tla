---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

\* The declaration exhausts the interruption choices.
LEMMA ClearCheck ==
  \A e \in Events : (e.interruption # 1 /\ e.interruption # 2) = (e.interruption = 0)
BY SMT DEF Events

LEMMA RuleAnyState == \A s : RuleAt(s)
BY ClearCheck DEF RuleAt, T!Effect, T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* The same document stands and the same callers have attempted a save.
Same(x, y) == x.standing = y.stored /\ x.attempted = y.attempted

LEMMA SameEffect ==
  \A x, y, e : Same(x, y) => F!Effect(x, e) = T!Effect(y, e)
BY DEF Same, F!Effect, T!Effect

LEMMA SameAfter ==
  \A x, y, e : Same(x, y) => Same(F!After(x, e), T!After(y, e))
BY SameEffect DEF Same, F!After, T!After

LEMMA SameAnswers ==
  \A x, y : Same(x, y) => AgreeAt(x, y)
BY ClearCheck, SameEffect DEF Same, AgreeAt, F!Legal, T!Legal, F!When, T!When,
                              F!While, T!While, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY SameAfter DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY SameAnswers
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
