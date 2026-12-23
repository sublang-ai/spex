---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a,
\* for any values.
EXTENDS SpexStatements_b, TLAPS

\* A pair has all three fields or none.
Whole(p) ==
  \/ p.access = Missing /\ p.expiry = Missing /\ p.refresh = Missing
  \/ p.access # Missing /\ p.expiry # Missing /\ p.refresh # Missing

\* The state of b holds two whole pairs.
WholeState(s) == Whole(s.slot) /\ Whole(s.original)

\* A commit is the third kind of event, and its fields have their types.
LEMMA CommitTyped ==
  ASSUME NEW e \in Events, e.event = "commit"
  PROVE  e.remove \in BOOLEAN /\ e.rival \in Moment \cup {Missing}
BY DEF Events

LEMMA EventKinds ==
  ASSUME NEW e \in Events
  PROVE  e.event = "read" \/ e.event = "outside" \/ e.event = "commit"
BY DEF Events

\* The effect of a commit in b, field by field.
LEMMA CommitEffect ==
  ASSUME NEW s, NEW e, e.event = "commit"
  PROVE  T!Effect(s, e) =
           [wrote |-> T!Changes(s, e) /\ ~e.remove,
            removed |-> T!Changes(s, e) /\ e.remove,
            rivalled |-> T!OnlyReads(s, e) /\ e.rival \in Moment /\ e.rival = "compared"]
BY DEF T!Effect

\* Of whole pairs, b finds the same just where the three fields are equal.
LEMMA SameWhole ==
  ASSUME NEW p, NEW q, Whole(p), Whole(q)
  PROVE  T!SamePair(p, q) =
           (p.access = q.access /\ p.expiry = q.expiry /\ p.refresh = q.refresh)
BY DEF Whole, T!SamePair, T!Present

\* The rule holds of the model's effect in every state of whole pairs.
LEMMA RuleWhole ==
  ASSUME NEW s, WholeState(s)
  PROVE  RuleAt(s)
<1>1. ASSUME NEW e \in Events, T!When(e)
      PROVE  T!Shall(s, e, T!Effect(s, e))
  <2>1. e.event = "commit" BY <1>1 DEF T!When
  <2>2. /\ T!Effect(s, e).wrote = (T!Changes(s, e) /\ ~e.remove)
        /\ T!Effect(s, e).removed = (T!Changes(s, e) /\ e.remove)
        /\ T!Effect(s, e).rivalled =
             (T!OnlyReads(s, e) /\ e.rival \in Moment /\ e.rival = "compared")
    BY <2>1, CommitEffect
  <2>3. T!Differs(s) => ~T!SamePair(s.slot, s.original)
    BY SameWhole DEF WholeState, T!Differs, T!Present
  <2> QED BY <2>2, <2>3 DEF T!Shall, T!Changes
<1> QED BY <1>1 DEF RuleAt

LEMMA StartWhole == WholeState(T!Start)
BY DEF WholeState, Whole, T!Start, T!NoPair

\* Each legal event leads from whole pairs to whole pairs.
LEMMA StepWhole ==
  ASSUME NEW s, NEW e \in Events, WholeState(s), T!Legal(s, e)
  PROVE  WholeState(T!After(s, e))
<1>1. CASE e.event = "read"
  <2>1. T!WellFormed(e) BY <1>1 DEF T!Legal
  <2>2. T!After(s, e) = [open |-> TRUE, original |-> T!PairOf(e), slot |-> T!PairOf(e)]
    BY <1>1 DEF T!After
  <2> QED BY <2>1, <2>2 DEF T!WellFormed, T!PairOf, WholeState, Whole
<1>2. CASE e.event = "outside"
  <2>1. T!WellFormed(e) BY <1>2 DEF T!Legal
  <2>2. T!After(s, e) = [open |-> TRUE, original |-> s.original, slot |-> T!PairOf(e)]
    BY <1>2 DEF T!After
  <2> QED BY <2>1, <2>2 DEF T!WellFormed, T!PairOf, WholeState, Whole
<1>3. CASE e.event = "commit"
  <2>1. T!After(s, e) = T!Start BY <1>3 DEF T!After
  <2> QED BY <2>1, StartWhole
<1> QED BY <1>1, <1>2, <1>3, EventKinds

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => WholeState(state) BY StartWhole DEF RuleInit
<1>2. WholeState(state) /\ [RuleNext]_state => WholeState(state)'
  BY StepWhole DEF RuleNext, WholeState
<1>3. WholeState(state) => RuleAt(state) BY RuleWhole
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a and b are both in a round or both out of one, and hold the same whole pairs.
Same(x, y) ==
  /\ x.active = y.open
  /\ y.open \in BOOLEAN
  /\ x.read = y.original
  /\ x.slot = y.slot
  /\ WholeState(y)

LEMMA StartSame == Same(F!Start, T!Start)
BY StartWhole DEF Same, F!Start, T!Start, F!NoPair, F!Pair, T!NoPair

\* The two accept the same events.
LEMMA SameLegal ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  F!Legal(x, e) = T!Legal(y, e)
<1>1. F!WellFormed(F!PairOf(e)) = T!WellFormed(e)
  BY DEF F!WellFormed, F!PairOf, F!Pair, T!WellFormed
<1> QED BY <1>1, EventKinds DEF Same, F!Legal, T!Legal

\* From two such states, each legal event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y), T!Legal(y, e)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. WholeState(T!After(y, e)) BY StepWhole DEF Same
<1>2. F!PairOf(e) = T!PairOf(e) BY DEF F!PairOf, F!Pair, T!PairOf
<1>3. CASE e.event = "read" BY <1>1, <1>2, <1>3 DEF Same, F!After, T!After
<1>4. CASE e.event = "outside" BY <1>1, <1>2, <1>4 DEF Same, F!After, T!After
<1>5. CASE e.event = "commit"
  <2>1. F!After(x, e) = F!Start /\ T!After(y, e) = T!Start BY <1>5 DEF F!After, T!After
  <2> QED BY <2>1, StartSame
<1> QED BY <1>3, <1>4, <1>5, EventKinds

\* From two such states, each event has the same effect in both.
LEMMA SameEffect ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  F!Effect(x, e) = T!Effect(y, e)
<1>1. CASE e.event = "read" BY <1>1 DEF F!Effect, T!Effect
<1>2. CASE e.event = "outside" BY <1>2 DEF F!Effect, T!Effect
<1>3. CASE e.event = "commit"
  <2>1. e.remove \in BOOLEAN /\ e.rival \in Moment \cup {Missing} BY <1>3, CommitTyped
  <2>2. F!SamePair(x.slot, x.read) = T!SamePair(y.slot, y.original)
    BY SameWhole DEF Same, WholeState, F!SamePair
  <2>3. F!OnlyReads(x, e) = T!OnlyReads(y, e)
    BY <2>1 DEF Same, F!OnlyReads, T!OnlyReads, T!Present
  <2>4. (~e.remove /\ F!SamePair(x.slot, x.read)) = (T!Changes(y, e) /\ ~e.remove)
    BY <2>1, <2>2 DEF T!Changes, T!OnlyReads
  <2>5. (e.remove /\ x.read.access # Missing /\ F!SamePair(x.slot, x.read))
          = (T!Changes(y, e) /\ e.remove)
    BY <2>1, <2>2 DEF Same, T!Changes, T!OnlyReads, T!Present
  <2>6. (F!OnlyReads(x, e) /\ e.rival # Missing /\ e.rival = "compared")
          = (T!OnlyReads(y, e) /\ e.rival \in Moment /\ e.rival = "compared")
    BY <2>1, <2>3, MomentNotMissing
  <2>7. F!Effect(x, e) =
          [wrote |-> ~e.remove /\ F!SamePair(x.slot, x.read),
           removed |-> e.remove /\ x.read.access # Missing /\ F!SamePair(x.slot, x.read),
           rivalled |-> F!OnlyReads(x, e) /\ e.rival # Missing /\ e.rival = "compared"]
    BY <1>3 DEF F!Effect
  <2> QED BY <1>3, <2>4, <2>5, <2>6, <2>7, CommitEffect
<1> QED BY <1>1, <1>2, <1>3, EventKinds

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1>1. F!Differs(x) = T!Differs(y) BY DEF Same, F!Differs, T!Differs, T!Present
<1>2. ASSUME NEW e \in Events
      PROVE  (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY <1>1 DEF F!When, T!When, F!While, T!While
<1>3. ASSUME NEW e \in Events, NEW f
      PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
  BY <1>1 DEF F!Shall, T!Shall
<1> QED BY <1>2, <1>3, SameLegal, SameEffect DEF AgreeAt

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY StartSame DEF AgreeInit
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same, WholeState
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
