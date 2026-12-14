---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule environments-70,
\* and it agrees with translation a, for any origins.
EXTENDS SpexStatements_c, TLAPS

\* c keeps the rule. The rule holds of c's effect in every state, reached
\* or not, so this proof needs no invariant.

\* At an install, in any state, c asks only origins it tries, which are
\* the ones the rule allows.
LEMMA ShallAtInstall ==
  \A s, e : e.event = "install" => T!Shall(s, e, T!Effect(s, e))
BY DEF T!Shall, T!Effect, T!Asks, T!Tried

\* The rule holds of c's effect in every state, reached or not: every
\* event is legal there, and the rule applies at an install alone.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY ShallAtInstall DEF RuleAt, T!Legal, T!When, T!While

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* c agrees with a. The invariant: both states are records of their own
\* fields, and they keep the same registry sign-ins and the same store.
Same(x, y) ==
  /\ x = [regs |-> x.regs, stored |-> x.stored]
  /\ y = [registry |-> y.registry, space |-> y.space, files |-> y.files]
  /\ x.stored \in BOOLEAN
  /\ x.regs = y.registry
  /\ x.stored = y.files

\* Every event is a sign-in to a registry, a sign-in to a Space or an
\* install, whose locked origin is an origin.
LEMMA EventKinds ==
  \A e \in Events :
    \/ e.event = "signin_registry"
    \/ e.event = "signin_space"
    \/ e.event = "install" /\ e.locked \in Origin
BY DEF Events

\* The origins c tries are the locked one and those a asks beyond it.
LEMMA TriedSame ==
  \A e : e.locked \in Origin => T!Tried(e) = {e.locked} \cup F!Beyond(e)
BY OriginNotMissing DEF T!Tried, F!Beyond

\* The origins c tries are the ones a allows.
LEMMA AllowedSame == \A e : T!Tried(e) = F!Allowed(e)
BY DEF T!Tried, F!Allowed

\* At an install, a and c ask the same origins and end with the same
\* store, in two such states.
LEMMA InstallSame ==
  \A x, y, e :
    e.event = "install" /\ e.locked \in Origin /\ Same(x, y)
    => /\ F!Asked(x, e) = T!Asks(y, e)
       /\ F!Served(x, e) = T!Gets(y, e)
<1> SUFFICES ASSUME NEW x, NEW y, NEW e, e.event = "install",
                    e.locked \in Origin, Same(x, y)
             PROVE /\ F!Asked(x, e) = T!Asks(y, e)
                   /\ F!Served(x, e) = T!Gets(y, e)
  OBVIOUS
<1>1. T!Tried(e) = {e.locked} \cup F!Beyond(e) BY TriedSame
<1> QED BY <1>1 DEF Same, F!Asked, T!Asks, F!Served, T!Gets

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
  <2>1. F!Served(x, e) = T!Gets(y, e) BY <1>3, InstallSame
  <2>2. F!Served(x, e) \in BOOLEAN BY DEF F!Served
  <2> QED BY <1>3, <2>1, <2>2 DEF Same, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3, EventKinds

\* At two such states, each event gives the same effect in a and in c.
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
  BY <1>3, InstallSame DEF F!Effect, T!Effect
<1> QED BY <1>1, <1>2, <1>3, EventKinds

\* a and c judge every effect alike, in any states.
LEMMA ShallSame == \A x, y, e, f : F!Shall(x, e, f) = T!Shall(y, e, f)
BY AllowedSame DEF F!Shall, T!Shall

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
