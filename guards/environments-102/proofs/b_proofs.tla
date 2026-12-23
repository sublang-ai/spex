---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with
\* a, for any bytes.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1>1. ASSUME NEW s, NEW e \in Events, T!When(e)
      PROVE  T!Shall(s, e, T!Effect(s, e))
  <2>1. CASE e.event = "publish"
    BY <2>1 DEF T!Shall, T!Effect, T!Nothing, T!Uploads, T!HoldsCapture
  <2>2. CASE e.event = "finish"
    BY <2>2 DEF T!Shall, T!Effect, T!Nothing, T!Uploads, T!HoldsCapture
  <2> QED BY <1>1, <2>1, <2>2 DEF T!When
<1> QED BY <1>1 DEF RuleAt

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* The types of a's state and of b's.
FirstType ==
  [open : BOOLEAN, at : 0..2, license : BOOLEAN,
   manifest : BOOLEAN, skill : BOOLEAN, readme : BOOLEAN]
OtherType ==
  [unlicensed : BOOLEAN, open : BOOLEAN, at : 0..2,
   manifest : BOOLEAN, skill : BOOLEAN, readme : BOOLEAN]

\* The two states tell the same: b's `unlicensed` is the contrary of a's
\* `license`, and every other field is alike. Where no publication is open,
\* the point is 0 and no file counts as changed.
Same(x, y) ==
  /\ x \in FirstType
  /\ y \in OtherType
  /\ y.unlicensed = ~x.license
  /\ y.open = x.open
  /\ y.at = x.at
  /\ y.manifest = x.manifest
  /\ y.skill = x.skill
  /\ y.readme = x.readme
  /\ ~x.open => x.at = 0 /\ ~x.manifest /\ ~x.skill /\ ~x.readme

\* What an event is: one of seven names, and `begin` carries a point.
LEMMA EventNames ==
  ASSUME NEW e \in Events
  PROVE  /\ e.event \in {"publish", "begin", "rewriteManifest", "rewriteSkill",
                         "rewriteReadme", "dropLicense", "finish"}
         /\ e.event = "begin" => e.at \in 0..2
BY DEF Events

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "publish" BY <1>1 DEF Same, F!After, T!After
<1>2. CASE e.event = "begin"
  BY <1>2, EventNames DEF Same, FirstType, OtherType, F!After, T!After
<1>3. CASE e.event = "rewriteManifest"
  BY <1>3 DEF Same, FirstType, OtherType, F!After, T!After
<1>4. CASE e.event = "rewriteSkill"
  BY <1>4 DEF Same, FirstType, OtherType, F!After, T!After
<1>5. CASE e.event = "rewriteReadme"
  BY <1>5 DEF Same, FirstType, OtherType, F!After, T!After
<1>6. CASE e.event = "dropLicense"
  BY <1>6 DEF Same, FirstType, OtherType, F!After, T!After
<1>7. CASE e.event = "finish"
  BY <1>7 DEF Same, FirstType, OtherType, F!After, T!After, T!Closed
<1> QED BY <1>1, <1>2, <1>3, <1>4, <1>5, <1>6, <1>7, EventNames

\* At two such states, the same events are legal.
LEMMA LegalSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  F!Legal(x, e) = T!Legal(y, e)
BY EventNames DEF Same, FirstType, OtherType, F!Legal, T!Legal

\* At two such states, the two models give the same effect.
LEMMA EffectSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  F!Effect(x, e) = T!Effect(y, e)
<1>1. CASE e.event = "publish"
  BY <1>1 DEF Same, FirstType, OtherType, F!Effect, T!Effect, F!SentNothing, T!Nothing,
     F!SentRelease, T!Uploads
<1>2. CASE e.event = "begin"
  BY <1>2 DEF Same, FirstType, OtherType, F!Effect, T!Effect
<1>3. CASE e.event \in {"rewriteManifest", "rewriteSkill", "rewriteReadme", "dropLicense"}
  BY <1>3 DEF F!Effect, T!Effect
<1>4. CASE e.event = "finish"
  <2>1. x.at = 0 \/ x.at = 1 \/ x.at = 2 BY DEF Same, FirstType
  <2> QED BY <1>4, <2>1 DEF Same, FirstType, OtherType, F!Effect, T!Effect, F!FinishEffect,
       F!SentNothing, T!Nothing, F!SentRelease, T!Uploads, F!BytesNow, T!ReadBytes,
       T!ChangedSinceRead
<1> QED BY <1>1, <1>2, <1>3, <1>4, EventNames

\* At two such states, the two rules allow the same effects.
LEMMA ShallSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, NEW f, Same(x, y), F!Legal(x, e), F!When(e)
  PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
<1>1. CASE e.event = "publish"
  BY <1>1 DEF Same, FirstType, OtherType, F!Legal, F!Shall, T!Shall, F!PassesCheck,
     F!ChangedSinceRead, F!HoldsWhatCaptureRead, T!HoldsCapture
<1>2. CASE e.event = "finish"
  BY <1>2 DEF Same, FirstType, OtherType, F!Shall, T!Shall, F!PassesCheck,
     F!ChangedSinceRead, T!ChangedSinceRead, F!HoldsWhatCaptureRead, T!HoldsCapture,
     T!ReadBytes
<1> QED BY <1>1, <1>2 DEF F!When

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1>1. ASSUME NEW e \in Events
      PROVE  (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY DEF F!When, T!When, F!While, T!While
<1> QED BY <1>1, LegalSame, EffectSame, ShallSame DEF AgreeAt

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY DEF AgreeInit, Same, FirstType, OtherType, F!Start, T!Start, T!Closed
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
