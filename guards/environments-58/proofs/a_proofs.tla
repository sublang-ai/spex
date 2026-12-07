---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any values.
EXTENDS SpexStatements_a, TLAPS

\* No reached state holds both a derivation and a reader's text.
OneKind(s) == s.d = Missing \/ s.k = Missing

LEMMA InitOneKind == RuleInit => OneKind(state)
BY DEF RuleInit, OneKind, T!Start

LEMMA StepOneKind ==
  ASSUME NEW s, NEW e \in Events, OneKind(s)
  PROVE  OneKind(T!After(s, e))
<1>1. CASE e.event = "install"
  BY <1>1 DEF OneKind, T!After, T!InstallAfter
<1>2. CASE e.event = "write"
  BY <1>2 DEF OneKind, T!After
<1>3. CASE e.event = "forget"
  BY <1>3 DEF OneKind, T!After
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA NextOneKind == OneKind(state) /\ [RuleNext]_state => OneKind(state')
BY StepOneKind DEF RuleNext

\* The rule holds of the model's effect in every state holding one kind.
LEMMA RuleOneKind ==
  ASSUME NEW s, OneKind(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!After(s, e) = s
  <2>1. T!InstallAfter(s, e) = s
    BY DEF T!While, T!InstallAfter, T!FileStands
  <2> QED BY <1>1, <2>1 DEF T!After
<1>3. T!Effect(s, e) = [derived |-> s.d, kept |-> s.k, other |-> FALSE]
  BY <1>1, <1>2 DEF T!Effect
<1> QED BY <1>3 DEF T!Shall, OneKind

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => OneKind(state) BY InitOneKind
<1>2. OneKind(state) /\ [RuleNext]_state => OneKind(state)' BY NextOneKind
<1>3. OneKind(state) => RuleAt(state) BY RuleOneKind
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec
====
