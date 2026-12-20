---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule in any state,
\* and it agrees with a in every pair of states the two reach together,
\* which correspond as Corr says.
EXTENDS SpexStatements_b, TLAPS

LEMMA RuleAnyState == \A s : RuleAt(s)
<1> SUFFICES ASSUME NEW s, NEW e \in Events,
                    T!Legal(s, e), T!When(e), T!While(s, e)
             PROVE T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "publish" BY <1>1 DEF T!Shall, T!Effect
<1>2. CASE e.event = "proceed" BY <1>2 DEF T!Shall, T!Effect
<1>3. CASE e.event = "finish" /\ s.touched = {} BY <1>3 DEF T!Shall, T!Effect
<1>4. CASE e.event = "finish" /\ s.touched # {} BY <1>4 DEF T!Shall, T!Effect
<1>5. CASE e.event = "supply" BY <1>5 DEF T!Shall, T!Effect
<1>6. CASE e.event \in {"rewrite", "restore"} BY <1>6 DEF T!When
<1> QED BY <1>1, <1>2, <1>3, <1>4, <1>5, <1>6 DEF Events

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* The states of a and b that stand for the same moment: no publication
\* waits; one waits after its first readings; one waits before its
\* second; each with the same files apart from the first readings.
Corr(x, y) ==
  \/ x = [stage |-> "none", apart |-> {}] /\ y = [stop |-> 0, touched |-> {}]
  \/ \E t : x = [stage |-> "first", apart |-> t] /\ y = [stop |-> 1, touched |-> t]
  \/ \E t : x = [stage |-> "second", apart |-> t] /\ y = [stop |-> 2, touched |-> t]

LEMMA EventKinds == \A e \in Events :
  \/ e = [event |-> "publish"]
  \/ \E fl \in File : e = [event |-> "rewrite", file |-> fl]
  \/ \E fl \in File : e = [event |-> "restore", file |-> fl]
  \/ e = [event |-> "proceed"]
  \/ e = [event |-> "finish"]
  \/ e = [event |-> "supply"]
BY DEF Events

LEMMA AgreeCorr == \A x, y : Corr(x, y) => AgreeAt(x, y)
<1> SUFFICES ASSUME NEW x, NEW y, Corr(x, y), NEW e \in Events PROVE
      /\ F!Legal(x, e) = T!Legal(y, e)
      /\ F!Legal(x, e) =>
           /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
           /\ F!Effect(x, e) = T!Effect(y, e)
           /\ (F!When(e) /\ F!While(x, e)) =>
                \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt
<1>1. CASE e = [event |-> "publish"]
  BY <1>1 DEF Corr, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
              F!Effect, T!Effect, F!Shall, T!Shall
<1>2. CASE \E fl \in File : e = [event |-> "rewrite", file |-> fl]
  BY <1>2 DEF Corr, F!Legal, T!Legal, F!When, T!When, F!While, T!While, F!Effect, T!Effect
<1>3. CASE \E fl \in File : e = [event |-> "restore", file |-> fl]
  BY <1>3 DEF Corr, F!Legal, T!Legal, F!When, T!When, F!While, T!While, F!Effect, T!Effect
<1>4. CASE e = [event |-> "proceed"]
  BY <1>4 DEF Corr, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
              F!Effect, T!Effect, F!Shall, T!Shall
<1>5. CASE e = [event |-> "finish"]
  BY <1>5 DEF Corr, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
              F!Effect, T!Effect, F!Shall, T!Shall
<1>6. CASE e = [event |-> "supply"]
  BY <1>6 DEF Corr, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
              F!Effect, T!Effect, F!Shall, T!Shall
<1> QED BY <1>1, <1>2, <1>3, <1>4, <1>5, <1>6, EventKinds

LEMMA CorrStep == \A x, y, e :
  (Corr(x, y) /\ e \in Events /\ F!Legal(x, e) /\ T!Legal(y, e))
    => Corr(F!After(x, e), T!After(y, e))
<1> SUFFICES ASSUME NEW x, NEW y, NEW e, Corr(x, y), e \in Events,
                    F!Legal(x, e), T!Legal(y, e)
             PROVE Corr(F!After(x, e), T!After(y, e))
  OBVIOUS
<1>1. CASE e = [event |-> "publish"]
  BY <1>1 DEF Corr, F!Legal, T!Legal, F!After, T!After
<1>2. CASE e = [event |-> "proceed"]
  BY <1>2 DEF Corr, F!Legal, T!Legal, F!After, T!After
<1>3. CASE e = [event |-> "finish"]
  BY <1>3 DEF Corr, F!Legal, T!Legal, F!After, T!After
<1>4. CASE \E fl \in File : e = [event |-> "rewrite", file |-> fl]
  <2>1. PICK fl \in File : e = [event |-> "rewrite", file |-> fl] BY <1>4
  <2>2. CASE x = [stage |-> "none", apart |-> {}] /\ y = [stop |-> 0, touched |-> {}]
    BY <2>1, <2>2 DEF Corr, F!After, T!After
  <2>3. CASE \E t : x = [stage |-> "first", apart |-> t] /\ y = [stop |-> 1, touched |-> t]
    <3>1. PICK t : x = [stage |-> "first", apart |-> t] /\ y = [stop |-> 1, touched |-> t] BY <2>3
    <3> QED BY <2>1, <3>1 DEF Corr, F!After, T!After
  <2>4. CASE \E t : x = [stage |-> "second", apart |-> t] /\ y = [stop |-> 2, touched |-> t]
    <3>1. PICK t : x = [stage |-> "second", apart |-> t] /\ y = [stop |-> 2, touched |-> t] BY <2>4
    <3> QED BY <2>1, <3>1 DEF Corr, F!After, T!After
  <2> QED BY <2>2, <2>3, <2>4 DEF Corr
<1>5. CASE \E fl \in File : e = [event |-> "restore", file |-> fl]
  <2>1. PICK fl \in File : e = [event |-> "restore", file |-> fl] BY <1>5
  <2>2. CASE x = [stage |-> "none", apart |-> {}] /\ y = [stop |-> 0, touched |-> {}]
    BY <2>1, <2>2 DEF Corr, F!After, T!After
  <2>3. CASE \E t : x = [stage |-> "first", apart |-> t] /\ y = [stop |-> 1, touched |-> t]
    <3>1. PICK t : x = [stage |-> "first", apart |-> t] /\ y = [stop |-> 1, touched |-> t] BY <2>3
    <3> QED BY <2>1, <3>1 DEF Corr, F!After, T!After
  <2>4. CASE \E t : x = [stage |-> "second", apart |-> t] /\ y = [stop |-> 2, touched |-> t]
    <3>1. PICK t : x = [stage |-> "second", apart |-> t] /\ y = [stop |-> 2, touched |-> t] BY <2>4
    <3> QED BY <2>1, <3>1 DEF Corr, F!After, T!After
  <2> QED BY <2>2, <2>3, <2>4 DEF Corr
<1>6. CASE e = [event |-> "supply"]
  BY <1>6 DEF Corr, F!Legal, T!Legal, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3, <1>4, <1>5, <1>6, EventKinds

\* Corr of the two translations' states, as one state predicate.
Inv == Corr(first, other)

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Inv BY DEF AgreeInit, Inv, Corr, F!Start, T!Start
<1>2. Inv /\ [AgreeNext]_<<first, other>> => Inv'
  <2> SUFFICES ASSUME Inv, [AgreeNext]_<<first, other>>
               PROVE Inv'
    OBVIOUS
  <2>1. CASE AgreeNext
    <3>1. PICK e \in Events : /\ F!Legal(first, e) /\ T!Legal(other, e)
                              /\ first' = F!After(first, e) /\ other' = T!After(other, e)
      BY <2>1 DEF AgreeNext
    <3>2. Corr(F!After(first, e), T!After(other, e)) BY <3>1, CorrStep DEF Inv
    <3> QED BY <3>1, <3>2 DEF Inv
  <2>2. CASE UNCHANGED <<first, other>> BY <2>2 DEF Inv, Corr
  <2> QED BY <2>1, <2>2
<1>3. Inv => AgreeAt(first, other) BY AgreeCorr DEF Inv
<1> QED BY <1>1, <1>2, <1>3, PTL DEF AgreeSpec, Agrees
====
