---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule environments-70,
\* and it agrees with translation a, for any origins.
EXTENDS SpexStatements_b, TLAPS

\* b keeps the rule. The rule holds of b's effect in every state, reached
\* or not, so this proof needs no invariant.
LEMMA ShallAtInstalls ==
  \A s, e : e.event \in {"install", "default_install"} =>
    T!Shall(s, e, T!Effect(s, e))
<1> SUFFICES ASSUME NEW s, NEW e, e.event \in {"install", "default_install"}
             PROVE T!Shall(s, e, T!Effect(s, e))
  OBVIOUS
<1>1. CASE e.event = "install"
  BY <1>1 DEF T!Shall, T!Effect, T!InstallEffectB, T!AllowedB
<1>2. CASE e.event = "default_install"
  BY <1>2 DEF T!Shall, T!Effect, T!InstallEffectB, T!AllowedB
<1> QED BY <1>1, <1>2

LEMMA RuleAnyState == \A s : RuleAt(s)
BY ShallAtInstalls DEF RuleAt, T!Legal, T!When, T!While

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* b agrees with a. The invariant: the two states are equal.

\* Every event is a sign-in or one of the two installs, with its params
\* of their declared kinds.
LEMMA EventKinds ==
  \A e \in Events :
    \/ e.event = "signin_registry"
    \/ e.event = "signin_space"
    \/ /\ e.event = "install"
       /\ e.trusted \in Origin \cup {Missing}
    \/ e.event = "default_install"
BY DEF Events

\* At an install, a and b give the same effect, in the same state.
LEMMA InstallSame ==
  \A x, e :
    /\ e.event = "install" /\ e.trusted \in Origin \cup {Missing}
    => F!Effect(x, e) = T!Effect(x, e)
<1> SUFFICES ASSUME NEW x, NEW e, e.event = "install",
                    e.trusted \in Origin \cup {Missing}
             PROVE F!Effect(x, e) = T!Effect(x, e)
  OBVIOUS
<1>1. CASE e.trusted = Missing
  BY <1>1, OriginNotMissing DEF F!Effect, T!Effect, T!InstallEffectB
<1>2. CASE e.trusted \in Origin
  BY <1>2, OriginNotMissing DEF F!Effect, T!Effect, T!InstallEffectB
<1> QED BY <1>1, <1>2

\* At an install handed no registries, a and b give the same effect.
LEMMA DefaultSame ==
  \A x, e : e.event = "default_install" => F!Effect(x, e) = T!Effect(x, e)
BY DEF F!Effect, T!Effect, T!InstallEffectB

\* In the same state, each event gives the same effect in a and in b.
LEMMA EffectSame ==
  \A x : \A e \in Events : F!Effect(x, e) = T!Effect(x, e)
<1> SUFFICES ASSUME NEW x, NEW e \in Events
             PROVE F!Effect(x, e) = T!Effect(x, e)
  OBVIOUS
<1>1. CASE e.event = "signin_registry"
  BY <1>1 DEF F!Effect, T!Effect
<1>2. CASE e.event = "signin_space"
  BY <1>2 DEF F!Effect, T!Effect
<1>3. CASE e.event = "install" /\ e.trusted \in Origin \cup {Missing}
  BY <1>3, InstallSame
<1>4. CASE e.event = "default_install"
  BY <1>4, DefaultSame
<1> QED BY <1>1, <1>2, <1>3, <1>4, EventKinds

\* From the same state, each event leads to the same state.
LEMMA StepSame ==
  \A x : \A e \in Events : F!After(x, e) = T!After(x, e)
<1> SUFFICES ASSUME NEW x, NEW e \in Events
             PROVE F!After(x, e) = T!After(x, e)
  OBVIOUS
<1>1. CASE e.event = "signin_registry"
  BY <1>1 DEF F!After, T!After
<1>2. CASE e.event = "signin_space"
  BY <1>2 DEF F!After, T!After
<1>3. CASE e.event \in {"install", "default_install"}
  <2>1. F!Effect(x, e) = T!InstallEffectB(x, e)
    BY <1>3, EffectSame DEF T!Effect
  <2>2. x.stored => T!InstallEffectB(x, e).installed
    BY DEF T!InstallEffectB
  <2>3. T!InstallEffectB(x, e).installed \in BOOLEAN
    BY DEF T!InstallEffectB
  <2>4. (x.stored \/ F!Effect(x, e).installed) = T!InstallEffectB(x, e).installed
    BY <2>1, <2>2, <2>3
  <2> QED BY <1>3, <2>4 DEF F!After, T!After
<1> QED BY <1>1, <1>2, <1>3, EventKinds

\* a and b judge every declared effect of an install alike.
LEMMA ShallSame ==
  \A x, y : \A e \in Events : (F!When(e) /\ F!While(x, e)) =>
    \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
<1> SUFFICES ASSUME NEW x, NEW y, NEW e \in Events, F!When(e),
                    NEW f \in Effects(e)
             PROVE F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF F!While
<1>1. CASE e.event = "install" /\ e.trusted \in Origin \cup {Missing}
  BY <1>1, OriginNotMissing DEF F!Shall, T!Shall, F!Permitted, T!AllowedB
<1>2. CASE e.event = "default_install"
  BY <1>2 DEF F!Shall, T!Shall, F!Permitted, T!AllowedB
<1> QED BY <1>1, <1>2, EventKinds DEF F!When

\* In the same state, the two translations give the same four answers.
LEMMA AgreeSame == \A x, y : x = y => AgreeAt(x, y)
BY EffectSame, ShallSame
   DEF AgreeAt, F!Legal, T!Legal, F!When, T!When, F!While, T!While

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => first = other
  BY DEF AgreeInit, F!Start, T!Start
<1>2. first = other /\ [AgreeNext]_<<first, other>> => (first = other)'
  BY StepSame DEF AgreeNext
<1>3. first = other => AgreeAt(first, other)
  BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
