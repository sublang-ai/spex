---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_b, TLAPS

\* A stale commit takes one of the two branches that publish nothing.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, T!When, T!While, T!Shall, T!Effect, T!SamePair, T!NoPublication

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* A slot has exactly the three fields, all present or all missing.
Valid(p) == p = F!Slot(p) /\ T!WellFormed(p)

Same(x, y) ==
  /\ x.pending = y.pending
  /\ x.original = y.expected
  /\ x.current = y.current
  /\ Valid(x.original) /\ Valid(x.current)

LEMMA InputsAgree == \A e : F!WellFormed(e) = T!WellFormed(e)
BY DEF F!WellFormed, F!Slot, F!Empty, T!WellFormed

LEMMA StepSame ==
  \A x, y : \A e \in Events :
    Same(x, y) /\ T!Legal(y, e) => Same(F!After(x, e), T!After(y, e))
BY DEF Same, Valid, Events, T!Legal, F!After, T!After, T!WellFormed,
       F!Slot, T!Slot, F!Start, T!Start, F!Empty, T!EmptySlot

\* Equal fields determine a slot. A missing access field identifies an empty one.
LEMMA Comparisons ==
  \A x, y : Same(x, y) =>
    /\ (x.current = x.original) = T!SamePair(y.current, y.expected)
    /\ (x.original = F!Empty) = (y.expected.access = Missing)
BY DEF Same, Valid, F!Slot, T!WellFormed, T!SamePair, F!Empty

LEMMA ConditionsAgree ==
  \A x, y, e : Same(x, y) => F!While(x, e) = T!While(y, e)
BY DEF Same, Valid, T!WellFormed, F!While, T!While

LEMMA EffectsAgree ==
  \A x, y : \A e \in Events : Same(x, y) => F!Effect(x, e) = T!Effect(y, e)
BY Comparisons DEF Events, F!Effect, T!Effect, T!NoPublication

LEMMA AgreeSame == \A x, y : Same(x, y) => AgreeAt(x, y)
BY InputsAgree, ConditionsAgree, EffectsAgree
   DEF AgreeAt, Same, Events, F!Legal, T!Legal, F!When, T!When, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY DEF AgreeInit, Same, Valid, F!Start, T!Start, F!Empty, T!EmptySlot,
         F!Slot, T!WellFormed
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
