---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* Proofs for translation b: it keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* At any state, at any legal event where the rule applies, b's effect obeys it.
LEMMA RuleAtAny == ASSUME NEW s PROVE RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!Kept, T!Providers

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAtAny
<1> QED BY <1>1, PTL DEF KeepsRule

\* Both translations take the same next state and give the same effect.
LEMMA SameAfter == ASSUME NEW s, NEW e \in Events PROVE F!After(s, e) = T!After(s, e)
BY DEF Events, F!After, T!After, F!Keeps, T!Kept, F!Providers, T!Providers,
       F!PackageFirst, T!PackageFirst

LEMMA SameEffect == ASSUME NEW s, NEW e \in Events PROVE F!Effect(s, e) = T!Effect(s, e)
BY DEF Events, F!Effect, T!Effect, F!Keeps, T!Kept, F!Providers, T!Providers,
       F!PackageFirst, T!PackageFirst

\* Where the two states are equal, all four answers agree.
LEMMA AgreeSame == ASSUME NEW x, NEW y, x = y PROVE AgreeAt(x, y)
BY SameEffect DEF AgreeAt, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                  F!Shall, T!Shall

\* The two models' states stay equal along every run.
SameState == first = other

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => SameState BY DEF AgreeInit, SameState, F!Start, T!Start
<1>2. SameState /\ [AgreeNext]_<<first, other>> => SameState'
  BY SameAfter DEF AgreeNext, SameState
<1>3. SameState => AgreeAt(first, other) BY AgreeSame DEF SameState
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
