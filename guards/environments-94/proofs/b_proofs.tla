---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees
\* with a in any pair of states, since neither answer depends on the state.
EXTENDS SpexStatements_b, TLAPS

LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

LEMMA AgreeAny == \A x, y : AgreeAt(x, y)
<1> SUFFICES ASSUME NEW x, NEW y, NEW e \in Events PROVE
      /\ F!Legal(x, e) = T!Legal(y, e)
      /\ F!Legal(x, e) =>
           /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
           /\ F!Effect(x, e) = T!Effect(y, e)
           /\ (F!When(e) /\ F!While(x, e)) =>
                \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt
<1>1. e.event = "publish" /\ e.rewrite \in BOOLEAN BY DEF Events
<1>2. \A f \in Effects(e) : f.sent \in BOOLEAN /\ f.rewritten \in BOOLEAN BY <1>1 DEF Effects
<1> QED BY <1>1, <1>2 DEF F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                         F!Effect, T!Effect, F!Shall, T!Shall

THEOREM AgreementProved == Agrees
<1>1. AgreeAt(first, other) BY AgreeAny
<1> QED BY <1>1, PTL DEF Agrees
====
