---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, FiniteSetTheorems, TLAPS

\* Some member of a nonempty finite set of files comes before all others.
HasFirst(S) == \E x \in S : \A y \in S : x # y => FileBefore(x, y)
FirstOrEmpty(U) == U # {} => HasFirst(U)

LEMMA FirstExists ==
  ASSUME NEW S \in SUBSET File, IsFiniteSet(S), S # {}
  PROVE  FileFirst(S) \in S
<1>1. FirstOrEmpty(S)
  <2>1. FirstOrEmpty({}) BY DEF FirstOrEmpty
  <2>2. ASSUME NEW U \in SUBSET S, IsFiniteSet(U), FirstOrEmpty(U), NEW z \in S \ U
        PROVE  FirstOrEmpty(U \cup {z})
    <3>1. CASE U = {} BY <3>1 DEF HasFirst, FirstOrEmpty
    <3>2. CASE U # {}
      <4>1. PICK x \in U : \A y \in U : x # y => FileBefore(x, y)
        BY <2>2, <3>2 DEF HasFirst, FirstOrEmpty
      <4>2. x # z BY <2>2
      <4>3. x \in File /\ z \in File BY <2>2
      <4>4. CASE FileBefore(x, z) BY <4>1, <4>4 DEF HasFirst, FirstOrEmpty
      <4>5. CASE FileBefore(z, x)
        <5>1. \A y \in U : z # y => FileBefore(z, y)
          BY <4>1, <4>3, <4>5, <2>2, FileBeforeTransitive
        <5> QED BY <5>1 DEF HasFirst, FirstOrEmpty
      <4> QED BY <4>2, <4>3, <4>4, <4>5, FileBeforeTotal
    <3> QED BY <3>1, <3>2
  <2> QED BY <2>1, <2>2, FS_Induction, IsaM("blast")
<1> QED BY <1>1 DEF HasFirst, FirstOrEmpty, FileFirst

\* Of two files, one not before the other comes after it or is it.
LEMMA NotBefore ==
  ASSUME NEW f \in File, NEW r \in File
  PROVE  ~FileBefore(f, r) <=> (f = r \/ FileBefore(r, f))
<1>1. ~(FileBefore(f, r) /\ FileBefore(r, f))
  BY FileBeforeTransitive, FileBeforeIrreflexive
<1> QED BY <1>1, FileBeforeTotal, FileBeforeIrreflexive

AStatus == {"none", "good", "bad"}

\* c's state: two disjoint sets of files, finitely many bad.
InvC(y) ==
  /\ y = [ok |-> y.ok, bad |-> y.bad]
  /\ y.ok \in SUBSET File
  /\ y.bad \in SUBSET File
  /\ y.ok \cap y.bad = {}
  /\ IsFiniteSet(y.bad)

LEMMA AlteredFinite ==
  ASSUME NEW y, NEW e \in Events, e.event = "install"
  PROVE  /\ T!AlteredFetches(y, e) \in SUBSET File
         /\ IsFiniteSet(T!AlteredFetches(y, e))
<1>1. IsFiniteSet(e.altered) /\ e.altered \in SUBSET File BY DEF Events, FileSets
<1>2. T!AlteredFetches(y, e) \subseteq e.altered BY DEF T!AlteredFetches
<1> QED BY <1>1, <1>2, FS_Subset

LEMMA Stops ==
  ASSUME NEW y, InvC(y), NEW e \in Events, e.event = "install"
  PROVE  /\ T!FetchStopped(y, e) =>
              /\ T!FetchStop(y, e) = FileFirst(T!AlteredFetches(y, e))
              /\ T!FetchStop(y, e) \in T!AlteredFetches(y, e)
         /\ y.bad # {} =>
              /\ T!CopyStop(y) = FileFirst(y.bad)
              /\ T!CopyStop(y) \in y.bad
<1>1. T!FetchStopped(y, e) => FileFirst(T!AlteredFetches(y, e)) \in T!AlteredFetches(y, e)
  BY AlteredFinite, FirstExists DEF T!FetchStopped
<1>2. y.bad # {} => FileFirst(y.bad) \in y.bad BY FirstExists DEF InvC
<1> QED BY <1>1, <1>2 DEF T!FetchStop, T!CopyStop, T!FileFirst, FileFirst

LEMMA StepInvC ==
  ASSUME NEW y, NEW e \in Events, InvC(y)
  PROVE  InvC(T!After(y, e))
<1>1. CASE e.event = "install"
  <2>1. T!NewlyStored(y, e) \subseteq T!NotStored(y) BY DEF T!NewlyStored
  <2>2. T!NotStored(y) \cap y.bad = {} /\ T!NotStored(y) \in SUBSET File BY DEF T!NotStored
  <2>3. T!After(y, e) = [ok  |-> y.ok \cup T!NewlyStored(y, e),
                         bad |-> IF T!CopyStopped(y, e) THEN y.bad \ {T!CopyStop(y)} ELSE y.bad]
    BY <1>1 DEF T!After
  <2>4. IsFiniteSet(T!After(y, e).bad) BY <2>3, FS_RemoveElement DEF InvC
  <2> QED BY <2>1, <2>2, <2>3, <2>4 DEF InvC
<1>2. CASE e.event = "alter"
  <2>1. e.at \in File BY <1>2 DEF Events
  <2>2. T!After(y, e) = [ok |-> y.ok \ {e.at}, bad |-> y.bad \cup {e.at}] BY <1>2 DEF T!After
  <2> QED BY <2>1, <2>2, FS_AddElement DEF InvC
<1> QED BY <1>1, <1>2 DEF Events

LEMMA RuleInvC ==
  ASSUME NEW y, InvC(y)
  PROVE  RuleAt(y)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e)
             PROVE  T!Shall(y, e, T!Effect(y, e))
  BY DEF RuleAt
<1>1. e.event = "install" BY DEF T!When
<1>2. T!AlteredFetches(y, e) \cap y.bad = {} BY DEF T!AlteredFetches, T!NotStored
<1>3. CASE T!FetchStopped(y, e)
  <2>1. T!FetchStop(y, e) \in T!AlteredFetches(y, e) BY <1>1, <1>3, Stops
  <2>2. ~T!CopyStopped(y, e) BY <1>3 DEF T!CopyStopped
  <2>3. T!Effect(y, e) = [failed |-> TRUE, named |-> T!FetchStop(y, e), installed |-> {},
                          other |-> {}, kept |-> y.bad]
    BY <1>1, <1>3, <2>2 DEF T!Effect, T!After
  <2> QED BY <2>1, <2>3 DEF T!Shall
<1>4. CASE ~T!FetchStopped(y, e) /\ y.bad # {}
  <2>1. T!CopyStop(y) \in y.bad BY <1>1, <1>4, Stops
  <2>2. T!CopyStopped(y, e) BY <1>4 DEF T!CopyStopped
  <2>3. T!Effect(y, e) = [failed |-> TRUE, named |-> T!CopyStop(y), installed |-> {},
                          other |-> {}, kept |-> y.bad \ {T!CopyStop(y)}]
    BY <1>1, <1>4, <2>2 DEF T!Effect, T!After
  <2> QED BY <2>1, <2>3 DEF T!Shall
<1>5. CASE ~T!FetchStopped(y, e) /\ y.bad = {}
  <2>1. ~T!CopyStopped(y, e) BY <1>5 DEF T!CopyStopped
  <2>2. T!Effect(y, e).other = {} /\ T!Effect(y, e).kept = {}
    BY <1>1, <1>5, <2>1 DEF T!Effect, T!After
  <2> QED BY <1>5, <2>2 DEF T!Shall, T!FetchStopped
<1> QED BY <1>3, <1>4, <1>5

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => InvC(state) BY FS_EmptySet DEF RuleInit, InvC, T!Start
<1>2. InvC(state) /\ [RuleNext]_state => InvC(state)'
  BY StepInvC DEF RuleNext, InvC
<1>3. InvC(state) => RuleAt(state) BY RuleInvC
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a's map and c's two sets name the same store state, file by file.
Same(x, y) ==
  /\ x \in [File -> AStatus]
  /\ InvC(y)
  /\ \A f \in File : /\ x[f] = "good" <=> f \in y.ok
                     /\ x[f] = "bad" <=> f \in y.bad

LEMMA SameSets ==
  ASSUME NEW x, NEW y, Same(x, y), NEW e \in Events, e.event = "install"
  PROVE  /\ F!FetchedAltered(x, e) = T!AlteredFetches(y, e)
         /\ F!Held(x, "bad") = y.bad
<1>1. e.altered \in SUBSET File BY DEF Events, FileSets
<1>2. \A f \in File : x[f] = "none" <=> (f \notin y.ok /\ f \notin y.bad) BY DEF Same, AStatus
<1>3. F!FetchedAltered(x, e) = T!AlteredFetches(y, e)
  BY <1>1, <1>2 DEF F!FetchedAltered, F!Lacks, F!Held, T!AlteredFetches, T!NotStored
<1>4. F!Held(x, "bad") = y.bad BY DEF Same, InvC, F!Held
<1> QED BY <1>3, <1>4

LEMMA SameStops ==
  ASSUME NEW x, NEW y, Same(x, y), NEW e \in Events, e.event = "install"
  PROVE  /\ F!FetchFails(x, e) <=> T!FetchStopped(y, e)
         /\ F!FetchFails(x, e) => F!FirstAltered(x, e) = T!FetchStop(y, e)
         /\ F!CopyFails(x, e) <=> T!CopyStopped(y, e)
         /\ F!CopyFails(x, e) => F!FirstBad(x) = T!CopyStop(y)
<1>1. /\ F!FetchedAltered(x, e) = T!AlteredFetches(y, e)
      /\ F!Held(x, "bad") = y.bad
  BY SameSets
<1> QED BY <1>1 DEF F!FetchFails, T!FetchStopped, F!CopyFails, T!CopyStopped,
               F!FirstAltered, T!FetchStop, F!FirstBad, T!CopyStop, F!FileFirst, T!FileFirst

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. InvC(T!After(y, e)) BY StepInvC DEF Same
<1>2. CASE e.event = "install"
  <2>1. /\ F!FetchFails(x, e) <=> T!FetchStopped(y, e)
        /\ F!FetchFails(x, e) => F!FirstAltered(x, e) = T!FetchStop(y, e)
        /\ F!CopyFails(x, e) <=> T!CopyStopped(y, e)
        /\ F!CopyFails(x, e) => F!FirstBad(x) = T!CopyStop(y)
    BY <1>2, SameStops
  <2>2. F!FetchFails(x, e) => T!FetchStop(y, e) \in File
    <3>1. InvC(y) BY DEF Same
    <3> QED BY <1>2, <2>1, <3>1, Stops, AlteredFinite
  <2>3. F!CopyFails(x, e) => F!FirstBad(x) \in y.bad
    <3>1. InvC(y) BY DEF Same
    <3>2. F!CopyFails(x, e) => y.bad # {} BY <2>1 DEF T!CopyStopped
    <3> QED BY <1>2, <2>1, <3>1, <3>2, Stops
  <2>4. T!After(y, e) = [ok  |-> y.ok \cup T!NewlyStored(y, e),
                         bad |-> IF T!CopyStopped(y, e) THEN y.bad \ {T!CopyStop(y)} ELSE y.bad]
    BY <1>2 DEF T!After
  <2>5. F!StoreFetched(x, e) \in [File -> AStatus] BY DEF Same, F!StoreFetched, AStatus
  <2>6. F!CopyFails(x, e) => F!FirstBad(x) \in File BY <2>3 DEF Same, InvC
  <2>7. F!After(x, e) \in [File -> AStatus] BY <1>2, <2>5, <2>6 DEF F!After, AStatus
  <2>8. ASSUME NEW f \in File
        PROVE  /\ F!After(x, e)[f] = "good" <=> f \in T!After(y, e).ok
               /\ F!After(x, e)[f] = "bad" <=> f \in T!After(y, e).bad
    <3>0. InvC(y) BY DEF Same
    <3>1. CASE x[f] = "none"
      <4>1. f \notin y.ok /\ f \notin y.bad BY <3>1 DEF Same
      <4>2. F!CopyFails(x, e) => f # F!FirstBad(x) BY <2>3, <4>1
      <4>3. F!After(x, e)[f] = F!StoreFetched(x, e)[f] BY <1>2, <4>2, <2>5, <2>6 DEF F!After
      <4>4. f \in T!NotStored(y) BY <4>1 DEF T!NotStored
      <4>5. f \in T!NewlyStored(y, e) <=> (~T!FetchStopped(y, e) \/ FileBefore(f, T!FetchStop(y, e)))
        BY <4>4 DEF T!NewlyStored, T!FetchStopped
      <4>6. F!StoreFetched(x, e)[f] = IF F!FetchFails(x, e) /\ ~FileBefore(f, F!FirstAltered(x, e))
                                      THEN "none" ELSE "good"
        BY <3>1 DEF F!StoreFetched
      <4> QED BY <2>1, <2>4, <4>1, <4>3, <4>5, <4>6
    <3>2. CASE x[f] = "good"
      <4>1. f \in y.ok /\ f \notin y.bad BY <3>0, <3>2 DEF Same, InvC
      <4>2. F!CopyFails(x, e) => f # F!FirstBad(x) BY <2>3, <4>1
      <4>3. F!After(x, e)[f] = F!StoreFetched(x, e)[f] BY <1>2, <4>2, <2>5, <2>6 DEF F!After
      <4>4. F!StoreFetched(x, e)[f] = "good" BY <3>2 DEF F!StoreFetched
      <4> QED BY <2>4, <4>1, <4>3, <4>4
    <3>3. CASE x[f] = "bad"
      <4>1. f \in y.bad /\ f \notin y.ok BY <3>0, <3>3 DEF Same, InvC
      <4>2. f \notin T!NewlyStored(y, e) BY <4>1 DEF T!NewlyStored, T!NotStored
      <4>3. F!StoreFetched(x, e)[f] = "bad" BY <3>3 DEF F!StoreFetched
      <4>4. CASE F!CopyFails(x, e)
        <5>1. F!After(x, e)[f] = IF f = F!FirstBad(x) THEN "none" ELSE "bad"
          BY <1>2, <2>5, <2>6, <4>3, <4>4 DEF F!After
        <5> QED BY <2>1, <2>4, <4>1, <4>2, <4>4, <5>1
      <4>5. CASE ~F!CopyFails(x, e)
        <5>1. F!After(x, e)[f] = "bad" BY <1>2, <4>3, <4>5 DEF F!After
        <5> QED BY <2>1, <2>4, <4>1, <4>2, <4>5, <5>1
      <4> QED BY <4>4, <4>5
    <3> QED BY <3>1, <3>2, <3>3 DEF Same, AStatus
  <2> QED BY <1>1, <2>7, <2>8 DEF Same
<1>3. CASE e.event = "alter"
  <2>1. e.at \in File BY <1>3 DEF Events
  <2>2. F!After(x, e) = [x EXCEPT ![e.at] = "bad"] BY <1>3 DEF F!After
  <2>3. T!After(y, e) = [ok |-> y.ok \ {e.at}, bad |-> y.bad \cup {e.at}] BY <1>3 DEF T!After
  <2> QED BY <1>1, <2>1, <2>2, <2>3 DEF Same, AStatus
<1> QED BY <1>2, <1>3 DEF Events

LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1>1. ASSUME NEW e \in Events
      PROVE  /\ F!Legal(x, e) = T!Legal(y, e)
             /\ F!Legal(x, e) =>
                  /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
                  /\ F!Effect(x, e) = T!Effect(y, e)
                  /\ (F!When(e) /\ F!While(x, e)) =>
                       \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  <2>1. CASE e.event = "install"
    <3>1. F!Legal(x, e) = T!Legal(y, e) BY <2>1 DEF F!Legal, T!Legal
    <3>2. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
      BY <2>1 DEF F!When, T!When, F!While, T!While
    <3>3. /\ F!FetchedAltered(x, e) = T!AlteredFetches(y, e)
          /\ F!Held(x, "bad") = y.bad
      BY <2>1, SameSets
    <3>4. /\ F!FetchFails(x, e) <=> T!FetchStopped(y, e)
          /\ F!FetchFails(x, e) => F!FirstAltered(x, e) = T!FetchStop(y, e)
          /\ F!CopyFails(x, e) <=> T!CopyStopped(y, e)
          /\ F!CopyFails(x, e) => F!FirstBad(x) = T!CopyStop(y)
      BY <2>1, SameStops
    <3>6. Same(F!After(x, e), T!After(y, e)) BY StepSame
    <3>7. F!Held(F!After(x, e), "bad") = T!After(y, e).bad
      BY <3>6 DEF Same, InvC, F!Held
    <3>8. F!Effect(x, e) = T!Effect(y, e)
      BY <2>1, <3>4, <3>7 DEF F!Effect, T!Effect, F!Fails
    <3>9. ASSUME NEW f \in Effects(e)
          PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
      <4>1. F!FetchedAltered(x, e) \cap F!Held(x, "bad") = {}
        BY DEF F!FetchedAltered, F!Lacks, F!Held
      <4> QED BY <3>3, <4>1 DEF F!Shall, F!Differing, T!Shall
    <3> QED BY <3>1, <3>2, <3>8, <3>9
  <2>2. CASE e.event = "alter"
    BY <2>2 DEF F!Legal, T!Legal, F!When, T!When, F!Effect, T!Effect
  <2> QED BY <2>1, <2>2 DEF Events
<1> QED BY <1>1 DEF AgreeAt

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY FS_EmptySet DEF AgreeInit, Same, InvC, F!Start, T!Start, AStatus
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
