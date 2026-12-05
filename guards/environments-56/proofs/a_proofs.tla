---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: the model keeps the rule, for any packages.
EXTENDS SpexStatements_a, TLAPS

\* Where the rule applies, the standing copy is kept, whatever the state.
LEMMA RuleEverywhere ==
  ASSUME NEW s, NEW e \in Events, T!Legal(s, e), T!When(e), T!While(s, e)
  PROVE  T!Shall(s, e, T!Effect(s, e))
<1>1. T!Keeps(s, e) BY DEF T!While, T!Keeps, T!Claimants
<1>2. T!After(s, e) = [standing |-> s.standing] BY <1>1 DEF T!After
<1>3. T!After(s, e).standing = s.standing /\ s.standing # Missing BY <1>2 DEF T!While
<1>4. T!Effect(s, e) = [standing |-> s.standing,
                        blocked |-> T!Claimants(e) \ {s.standing}]
  BY <1>3 DEF T!Effect
<1> QED BY <1>4 DEF T!Shall, T!Claimants

LEMMA RuleAtEverywhere == \A s : RuleAt(s)
BY RuleEverywhere DEF RuleAt

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAtEverywhere
<1> QED BY <1>1, PTL DEF KeepsRule
====
