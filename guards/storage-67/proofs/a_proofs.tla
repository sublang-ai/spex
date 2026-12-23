---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any values.
EXTENDS SpexStatements_a, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
<1>1. ASSUME NEW s, NEW e \in Events, T!When(e)
      PROVE  T!Shall(s, e, T!Effect(s, e))
  <2>1. e.event = "commit" BY <1>1 DEF T!When
  <2>2. /\ T!Effect(s, e).wrote = (~e.remove /\ T!SamePair(s.slot, s.read))
        /\ T!Effect(s, e).removed =
             (e.remove /\ s.read.access # Missing /\ T!SamePair(s.slot, s.read))
        /\ T!Effect(s, e).rivalled =
             (T!OnlyReads(s, e) /\ e.rival # Missing /\ e.rival = "compared")
    BY <2>1 DEF T!Effect
  <2>3. T!Differs(s) => ~T!SamePair(s.slot, s.read)
    BY DEF T!Differs, T!SamePair
  <2> QED BY <2>2, <2>3 DEF T!Shall, T!OnlyReads
<1> QED BY <1>1 DEF RuleAt

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
