---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with
\* a, for any editions.
EXTENDS SpexStatements_b, TLAPS

\* What every reached state keeps: an edition the record holds was tried.
RecordedTried(s) == s.recorded = Missing \/ s.recorded \in s.tried

\* The effect of a legal event keeps the rule in every such state.
LEMMA RuleHolds ==
  ASSUME NEW s, RecordedTried(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events PROVE T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. /\ e.loaded \in Edition /\ e.found \in 0..2 /\ e.full \in BOOLEAN
      /\ e.loaded # Missing
  BY EditionNotMissing DEF Events
<1>2. CASE T!TakesFaults(s, e)
  BY <1>1, <1>2 DEF RecordedTried, T!Effect, T!Shall, T!TriedWithSuccess, T!Succeeds, T!TakesFaults, T!FaultsPartAfter
<1>3. CASE ~T!TakesFaults(s, e)
  BY <1>1, <1>3 DEF RecordedTried, T!Effect, T!Shall, T!TriedWithSuccess, T!Succeeds, T!FaultsPartAfter
<1> QED BY <1>2, <1>3

\* Every event leads from such a state to such a state.
LEMMA RuleStep ==
  ASSUME NEW s, RecordedTried(s), NEW e \in Events
  PROVE  RecordedTried(T!After(s, e))
<1>1. e.found \in 0..2
  BY DEF Events
<1>2. CASE T!TakesFaults(s, e)
  BY <1>2 DEF RecordedTried, T!After, T!FaultsPartAfter
<1>3. CASE ~T!TakesFaults(s, e)
  BY <1>1, <1>3 DEF RecordedTried, T!After, T!FaultsPartAfter, T!Succeeds
<1> QED BY <1>2, <1>3

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => RecordedTried(state)
  BY DEF RuleInit, RecordedTried, T!Start
<1>2. RecordedTried(state) /\ [RuleNext]_state => RecordedTried(state)'
  <2> SUFFICES ASSUME RecordedTried(state), [RuleNext]_state
               PROVE  RecordedTried(state')
    BY DEF RecordedTried
  <2>1. CASE RuleNext
    BY <2>1, RuleStep DEF RuleNext
  <2>2. CASE UNCHANGED state
    BY <2>2
  <2> QED BY <2>1, <2>2
<1>3. RecordedTried(state) => RuleAt(state)
  BY RuleHolds
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* The two translations hold the same state at every step they reach together,
\* so it is enough to compare their operators at one state.
LEMMA SameParts ==
  ASSUME NEW s, NEW e \in Events
  PROVE  /\ F!TakenByCode(s, e) = T!TakesFaults(s, e)
         /\ F!RecordedByCode(s, e) = T!FaultsPartAfter(s, e)
         /\ (e.found \in {1, 2}) = T!Succeeds(e)
<1>1. e.found \in 0..2
  BY DEF Events
<1>2. F!TakenByCode(s, e) = T!TakesFaults(s, e)
  BY DEF F!TakenByCode, T!TakesFaults
<1>3. F!RecordedByCode(s, e) = T!FaultsPartAfter(s, e)
  BY <1>2 DEF F!RecordedByCode, T!FaultsPartAfter
<1>4. (e.found \in {1, 2}) = T!Succeeds(e)
  BY <1>1 DEF T!Succeeds
<1> QED BY <1>2, <1>3, <1>4

\* From one state, each event leads both to one state.
LEMMA SameAfter ==
  ASSUME NEW s, NEW e \in Events
  PROVE  F!After(s, e) = T!After(s, e)
BY SameParts DEF F!After, T!After, F!TriedWith

\* The rule reads one state and one effect alike in both.
LEMMA SameShall ==
  ASSUME NEW s, NEW e \in Events, NEW f
  PROVE  F!Shall(s, e, f) = T!Shall(s, e, f)
<1>1. F!TriedWith(s, e, f.taken) = T!TriedWithSuccess(s, e, f)
  BY SameParts DEF F!TriedWith, T!TriedWithSuccess
<1> QED BY <1>1 DEF F!Shall, T!Shall

\* At one state, the two give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW s
  PROVE  AgreeAt(s, s)
<1> SUFFICES ASSUME NEW e \in Events
             PROVE  /\ F!Legal(s, e) = T!Legal(s, e)
                    /\ (F!When(e) /\ F!While(s, e)) = (T!When(e) /\ T!While(s, e))
                    /\ F!Effect(s, e) = T!Effect(s, e)
                    /\ \A f \in Effects(e) : F!Shall(s, e, f) = T!Shall(s, e, f)
  BY DEF AgreeAt
<1>1. F!Legal(s, e) = T!Legal(s, e)
  BY DEF F!Legal, T!Legal
<1>2. (F!When(e) /\ F!While(s, e)) = (T!When(e) /\ T!While(s, e))
  BY DEF F!When, T!When, F!While, T!While
<1>3. F!Effect(s, e) = T!Effect(s, e)
  BY SameParts DEF F!Effect, T!Effect
<1>4. \A f \in Effects(e) : F!Shall(s, e, f) = T!Shall(s, e, f)
  BY SameShall
<1> QED BY <1>1, <1>2, <1>3, <1>4

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other
  BY DEF AgreeInit, F!Start, T!Start
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY SameAfter DEF AgreeNext
<1>3. first = other => AgreeAt(first, other)
  BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
