---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any bytes.
EXTENDS SpexStatements_a, TLAPS

\* The type of the state, and what holds of it where no publication is open:
\* the point is 0 and no file counts as changed.
StateType ==
  [open : BOOLEAN, at : 0..2, license : BOOLEAN,
   manifest : BOOLEAN, skill : BOOLEAN, readme : BOOLEAN]
Inv(s) ==
  /\ s \in StateType
  /\ ~s.open => s.at = 0 /\ ~s.manifest /\ ~s.skill /\ ~s.readme

\* What an event is: one of seven names, and `begin` carries a point.
LEMMA EventNames ==
  ASSUME NEW e \in Events
  PROVE  /\ e.event \in {"publish", "begin", "rewriteManifest", "rewriteSkill",
                         "rewriteReadme", "dropLicense", "finish"}
         /\ e.event = "begin" => e.at \in 0..2
BY DEF Events

\* From a state of the invariant, each event leads to one.
LEMMA StepInv ==
  ASSUME NEW s, NEW e \in Events, Inv(s)
  PROVE  Inv(T!After(s, e))
<1>1. CASE e.event = "publish" BY <1>1 DEF Inv, T!After
<1>2. CASE e.event = "begin" BY <1>2, EventNames DEF Inv, StateType, T!After
<1>3. CASE e.event = "rewriteManifest" BY <1>3 DEF Inv, StateType, T!After
<1>4. CASE e.event = "rewriteSkill" BY <1>4 DEF Inv, StateType, T!After
<1>5. CASE e.event = "rewriteReadme" BY <1>5 DEF Inv, StateType, T!After
<1>6. CASE e.event = "dropLicense" BY <1>6 DEF Inv, StateType, T!After
<1>7. CASE e.event = "finish" BY <1>7 DEF Inv, StateType, T!After
<1> QED BY <1>1, <1>2, <1>3, <1>4, <1>5, <1>6, <1>7, EventNames

\* The rule holds of the model's effect in every state of the invariant.
LEMMA RuleInv ==
  ASSUME NEW s, Inv(s)
  PROVE  RuleAt(s)
<1>1. ASSUME NEW e \in Events, T!Legal(s, e), T!When(e)
      PROVE  T!Shall(s, e, T!Effect(s, e))
  <2>1. CASE e.event = "publish"
    BY <1>1, <2>1 DEF Inv, StateType, T!Legal, T!Shall, T!Effect, T!SentNothing,
       T!SentRelease, T!PassesCheck, T!ChangedSinceRead, T!HoldsWhatCaptureRead
  <2>2. CASE e.event = "finish"
    <3>1. T!Effect(s, e) = T!FinishEffect(s) BY <2>2 DEF T!Effect
    <3>2. s.at = 0 \/ s.at = 1 \/ s.at = 2 BY DEF Inv, StateType
    <3> QED BY <3>1, <3>2 DEF Inv, StateType, T!Shall, T!FinishEffect, T!SentNothing,
         T!SentRelease, T!BytesNow, T!PassesCheck, T!ChangedSinceRead, T!HoldsWhatCaptureRead
  <2> QED BY <1>1, <2>1, <2>2 DEF T!When
<1> QED BY <1>1 DEF RuleAt

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => Inv(state) BY DEF RuleInit, Inv, StateType, T!Start
<1>2. Inv(state) /\ [RuleNext]_state => Inv(state)' BY StepInv DEF RuleNext, Inv
<1>3. Inv(state) => RuleAt(state) BY RuleInv
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec
====
