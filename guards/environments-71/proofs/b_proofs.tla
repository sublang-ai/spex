---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule environments-70,
\* and it agrees with translation a, for any origins.
EXTENDS SpexStatements_b, TLAPS

\* b keeps the rule. The rule holds of b's effect in every state, reached
\* or not, so this proof needs no invariant.

\* At an install, in any state, b asks only the locked origin and the one
\* trusted in its place.
LEMMA ShallAtInstall ==
  \A s, e : e.event = "install" => T!Shall(s, e, T!Effect(s, e))
<1> SUFFICES ASSUME NEW s, NEW e, e.event = "install"
             PROVE T!Shall(s, e, T!Effect(s, e))
  OBVIOUS
<1>1. CASE e.trusted = Missing \/ e.trusted = e.locked
  <2>1. T!Order(e) = <<e.locked>> BY <1>1 DEF T!Order
  <2> QED BY <2>1 DEF T!Shall, T!Effect, T!AskedOf
<1>2. CASE ~(e.trusted = Missing \/ e.trusted = e.locked)
  <2>1. T!Order(e) = <<e.locked, e.trusted>> BY <1>2 DEF T!Order
  <2> QED BY <2>1 DEF T!Shall, T!Effect, T!AskedOf
<1> QED BY <1>1, <1>2

\* The rule holds of b's effect in every state, reached or not: every
\* event is legal there, and the rule applies at an install alone.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY ShallAtInstall DEF RuleAt, T!Legal, T!When, T!While

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* b agrees with a. The invariant: a's state is a record of its two
\* fields, b's a pair, and they keep the same registry sign-ins and the
\* same store.
Same(x, y) ==
  /\ x = [regs |-> x.regs, stored |-> x.stored]
  /\ y = <<y[1], y[2]>>
  /\ x.stored \in BOOLEAN
  /\ x.regs = y[1]
  /\ x.stored = y[2]

\* Every event is a sign-in to a registry, a sign-in to a Space or an
\* install, whose locked origin is an origin and whose trusted origin is
\* an origin or missing.
LEMMA EventKinds ==
  \A e \in Events :
    \/ e.event = "signin_registry"
    \/ e.event = "signin_space"
    \/ /\ e.event = "install"
       /\ e.locked \in Origin
       /\ e.trusted \in Origin \cup {Missing}
       /\ e.event # "signin_registry"
       /\ e.event # "signin_space"
BY DEF Events

\* At an install, a and b ask the same origins and end with the same
\* store, in two such states.
LEMMA InstallSame ==
  \A x, y, e :
    /\ e.event = "install" /\ e.locked \in Origin
    /\ e.trusted \in Origin \cup {Missing}
    /\ Same(x, y)
    => /\ F!Asked(x, e) = T!AskedOf(y, e)
       /\ F!Served(x, e) = T!HasFiles(y, e)
<1> SUFFICES ASSUME NEW x, NEW y, NEW e, e.event = "install",
                    e.locked \in Origin, e.trusted \in Origin \cup {Missing},
                    Same(x, y)
             PROVE /\ F!Asked(x, e) = T!AskedOf(y, e)
                   /\ F!Served(x, e) = T!HasFiles(y, e)
  OBVIOUS
<1>1. CASE e.trusted = Missing \/ e.trusted = e.locked
  <2>1. T!Order(e) = <<e.locked>> BY <1>1 DEF T!Order
  <2>2. F!Beyond(e) = {} BY <1>1, OriginNotMissing DEF F!Beyond
  <2>3. \A i \in 1..1 : i = 1 OBVIOUS
  <2> QED BY <2>1, <2>2, <2>3 DEF Same, F!Asked, T!AskedOf, F!Served, T!HasFiles
<1>2. CASE ~(e.trusted = Missing \/ e.trusted = e.locked)
  <2>1. T!Order(e) = <<e.locked, e.trusted>> BY <1>2 DEF T!Order
  <2>2. F!Beyond(e) = {e.trusted} BY <1>2 DEF F!Beyond
  <2>3. \A i \in 1..2 : i = 1 \/ i = 2 OBVIOUS
  <2> QED BY <2>1, <2>2, <2>3 DEF Same, F!Asked, T!AskedOf, F!Served, T!HasFiles
<1> QED BY <1>1, <1>2

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  \A x, y : \A e \in Events :
    Same(x, y) => Same(F!After(x, e), T!After(y, e))
<1> SUFFICES ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
             PROVE Same(F!After(x, e), T!After(y, e))
  OBVIOUS
<1>1. CASE e.event = "signin_registry"
  BY <1>1 DEF Same, F!After, T!After
<1>2. CASE e.event = "signin_space"
  BY <1>2 DEF Same, F!After, T!After
<1>3. CASE e.event = "install" /\ e.locked \in Origin
              /\ e.trusted \in Origin \cup {Missing}
  <2>1. F!Served(x, e) = T!HasFiles(y, e) BY <1>3, InstallSame
  <2>2. F!Served(x, e) \in BOOLEAN BY DEF F!Served
  <2> QED BY <1>3, <2>1, <2>2 DEF Same, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3, EventKinds

\* At two such states, each event gives the same effect in a and in b.
LEMMA EffectSame ==
  \A x, y : \A e \in Events :
    Same(x, y) => F!Effect(x, e) = T!Effect(y, e)
<1> SUFFICES ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
             PROVE F!Effect(x, e) = T!Effect(y, e)
  OBVIOUS
<1>1. CASE e.event = "signin_registry"
  BY <1>1 DEF F!Effect, T!Effect
<1>2. CASE e.event = "signin_space"
  BY <1>2 DEF F!Effect, T!Effect
<1>3. CASE e.event = "install" /\ e.locked \in Origin
              /\ e.trusted \in Origin \cup {Missing}
  BY <1>3, InstallSame DEF F!Effect, T!Effect
<1> QED BY <1>1, <1>2, <1>3, EventKinds

\* a and b judge every declared effect of an install alike, in any states.
LEMMA ShallSame ==
  \A x, y : \A e \in Events : e.event = "install" =>
    \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
<1> SUFFICES ASSUME NEW x, NEW y, NEW e \in Events, e.event = "install",
                    NEW f \in Effects(e)
             PROVE F!Shall(x, e, f) = T!Shall(y, e, f)
  OBVIOUS
<1>1. e.trusted \in Origin \cup {Missing} BY EventKinds
<1>2. f.asked \subseteq Origin BY DEF Effects, OriginSets
<1> QED BY <1>1, <1>2, OriginNotMissing DEF F!Shall, T!Shall, F!Allowed

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame == \A x, y : Same(x, y) => AgreeAt(x, y)
BY EffectSame, ShallSame
   DEF AgreeAt, F!Legal, T!Legal, F!When, T!When, F!While, T!While

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>>
        => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other)
  BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
