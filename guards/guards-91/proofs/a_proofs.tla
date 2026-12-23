---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proof of translation a: its model keeps the rule, for any editions.
EXTENDS SpexStatements_a, TLAPS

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
<1>2. CASE T!TakenByCode(s, e)
  BY <1>1, <1>2 DEF RecordedTried, T!Effect, T!Shall, T!TriedWith, T!TakenByCode, T!RecordedByCode
<1>3. CASE ~T!TakenByCode(s, e)
  BY <1>1, <1>3 DEF RecordedTried, T!Effect, T!Shall, T!TriedWith, T!RecordedByCode
<1> QED BY <1>2, <1>3

\* Every event leads from such a state to such a state.
LEMMA RuleStep ==
  ASSUME NEW s, RecordedTried(s), NEW e \in Events
  PROVE  RecordedTried(T!After(s, e))
<1>1. e.found \in 0..2
  BY DEF Events
<1>2. CASE T!TakenByCode(s, e)
  BY <1>2 DEF RecordedTried, T!After, T!TriedWith, T!RecordedByCode
<1>3. CASE ~T!TakenByCode(s, e)
  BY <1>1, <1>3 DEF RecordedTried, T!After, T!TriedWith, T!RecordedByCode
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
====
