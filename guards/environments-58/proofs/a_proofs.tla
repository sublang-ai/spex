---- MODULE a_proofs ----
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* SPDX-License-Identifier: Apache-2.0
EXTENDS SpexStatements_a, TLAPS

\* The three record fields exist throughout a run. Clearing the saved hash
\* then leaves both fields that describe the bytes at the path unchanged.
HasFields(s) == DOMAIN s = {"derived", "kept", "saved"}

LEMMA FieldsAfter ==
  \A s : HasFields(s) => \A e \in Events : HasFields(T!After(s, e))
BY SMT DEF HasFields, Events, T!After, T!Install, T!Start

LEMMA StandingFile ==
  \A s : HasFields(s) => RuleAt(s)
BY SMT DEF HasFields, RuleAt, T!Legal, T!When, T!While, T!Shall,
           T!Effect, T!After, T!Install, T!Matches

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => HasFields(state) BY DEF RuleInit, HasFields, T!Start
<1>2. HasFields(state) /\ [RuleNext]_state => HasFields(state)'
  BY FieldsAfter DEF RuleNext, HasFields
<1>3. HasFields(state) => RuleAt(state) BY StandingFile
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec
====
