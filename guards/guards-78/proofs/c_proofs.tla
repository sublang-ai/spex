---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_c, TLAPS

\* A decision reports exactly the witness flag of the current copy.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!Legal, T!When, T!While, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* Expanding MatchesCase gives the same conditions on one sequence as a.
LEMMA SameWitness == \A e \in Events : F!Witness(e) = T!Reproduces(e)
BY DEF F!Witness, T!Reproduces, T!MatchesCase

\* Both translations retain a witness on observation and reset on decision.
LEMMA SameStep == \A s : \A e \in Events : F!After(s, e) = T!After(s, e)
BY SameWitness DEF Events, F!After, T!After, F!Start, T!Start

\* Equal flags give the same four answers at every declared event.
LEMMA SameAnswers == \A s : AgreeAt(s, s)
BY DEF AgreeAt, Events, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
       F!Effect, T!Effect, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => (first = other) BY DEF AgreeInit, F!Start, T!Start
<1>2. (first = other) /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY SameStep DEF AgreeNext
<1>3. (first = other) => AgreeAt(first, other) BY SameAnswers
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
