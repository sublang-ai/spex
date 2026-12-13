---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

\* A save or an existing file outside the recognized history prevents a write.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!When, T!While, T!InHistory, T!Effect, T!Kept, T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* Both translations count Chinese versions when either language is Chinese.
LEMMA SameHistory == \A s : F!Recognized(s) = T!InHistory(s)
BY DEF F!Recognized, T!InHistory

\* Combining the two reasons for skipping a refresh preserves its effect.
LEMMA SameEffect == \A s, e : F!Effect(s, e) = T!Effect(s, e)
BY SameHistory DEF F!Effect, T!Effect, F!Target, T!TargetHash,
                   F!Kept, T!Kept, F!Published, T!Written

LEMMA AgreeSame == \A s : AgreeAt(s, s)
BY SameEffect DEF AgreeAt, F!Legal, T!Legal, F!When, T!When,
                  F!While, T!While, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other
  BY DEF AgreeInit, F!Start, T!Start
<1>2. (first = other) /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY DEF AgreeNext, F!After, T!After, F!Start, T!Start
<1>3. (first = other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
