---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

LEMMA LegacySafe == \A e : T!LegacyResult(e)
BY DEF T!LegacyResult, T!ClearPlaced, T!EmptyFolder, T!Mirror

LEMMA RuleAnyState == \A s : RuleAt(s)
BY LegacySafe DEF RuleAt, T!When, T!Shall, T!Effect, T!After, T!TakeBackResult,
                  T!ClearPlaced, T!EmptyFolder, T!Mirror

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

LEMMA SameAfter == \A s, e : F!After(s, e) = T!After(s, e)
BY DEF F!After, T!After, F!ReaderAction, T!ReaderAction, F!Mirror, T!Mirror,
       F!Arrival, T!Arrival, F!ClearPlaced, T!ClearPlaced, F!EmptyDir, T!EmptyFolder

LEMMA SameLegal == \A s : \A e \in Events : F!Legal(s, e) = T!Legal(s, e)
BY DEF Events, F!Legal, T!Legal, F!Occupied, T!Standing, F!Target, T!Target

LEMMA SameEffect == \A s, e : F!Effect(s, e) = T!Effect(s, e)
BY SameAfter, LegacySafe DEF F!Effect, T!Effect, F!TakeBackResult, T!TakeBackResult,
                             F!LegacyResult, F!ClearPlaced, F!EmptyDir, F!Mirror

LEMMA SameRule == \A s, e, f : F!When(e) => F!Shall(s, e, f) = T!Shall(s, e, f)
BY DEF F!When, F!Shall, T!Shall, F!Arrival, T!Arrival

LEMMA AgreementAtEquality == \A s : AgreeAt(s, s)
BY SameEffect, SameLegal, SameRule DEF AgreeAt, F!When, T!When, F!While, T!While

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other BY DEF AgreeInit, F!Start, T!Start, F!EmptyDir, T!EmptyFolder
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY SameAfter DEF AgreeNext
<1>3. first = other => AgreeAt(first, other) BY AgreementAtEquality
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
