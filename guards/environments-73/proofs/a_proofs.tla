---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation a: its model keeps the rule, for any files.
EXTENDS SpexStatements_a, FiniteSetTheorems, TLAPS

Status == {"none", "good", "bad"}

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

\* a's choices are the declaration's FileFirst.
LEMMA FirstBadIs ==
  ASSUME NEW s
  PROVE  T!FirstBad(s) = FileFirst(T!Held(s, "bad"))
BY DEF T!FirstBad, T!FileFirst, FileFirst

LEMMA FirstAlteredIs ==
  ASSUME NEW s, NEW e
  PROVE  T!FirstAltered(s, e) = FileFirst(T!FetchedAltered(s, e))
BY DEF T!FirstAltered, T!FileFirst, FileFirst

LEMMA HeldFiles ==
  ASSUME NEW s, NEW x
  PROVE  T!Held(s, x) \in SUBSET File
BY DEF T!Held

\* a's state maps every file to a status, and finitely many to "bad".
Inv(s) == s \in [File -> Status] /\ IsFiniteSet(T!Held(s, "bad"))

\* The store after the fetch holds "bad" exactly where it did before.
LEMMA FetchedBad ==
  ASSUME NEW s \in [File -> Status], NEW e \in Events
  PROVE  /\ T!StoreFetched(s, e) \in [File -> Status]
         /\ T!Held(T!StoreFetched(s, e), "bad") = T!Held(s, "bad")
<1>1. T!StoreFetched(s, e) \in [File -> Status] BY DEF T!StoreFetched, Status
<1>2. \A f \in File : (T!StoreFetched(s, e)[f] = "bad") <=> (s[f] = "bad")
  BY DEF T!StoreFetched
<1> QED BY <1>1, <1>2 DEF T!Held

LEMMA FetchedAlteredFinite ==
  ASSUME NEW s, NEW e \in Events, e.event = "install"
  PROVE  /\ T!FetchedAltered(s, e) \in SUBSET File
         /\ IsFiniteSet(T!FetchedAltered(s, e))
<1>1. e.altered \in FileSets BY DEF Events
<1>2. IsFiniteSet(e.altered) /\ e.altered \in SUBSET File BY <1>1 DEF FileSets
<1>3. T!FetchedAltered(s, e) \subseteq e.altered BY DEF T!FetchedAltered
<1> QED BY <1>2, <1>3, FS_Subset

LEMMA StepInv ==
  ASSUME NEW s, NEW e \in Events, Inv(s)
  PROVE  Inv(T!After(s, e))
<1>1. CASE e.event = "install"
  <2>1. T!StoreFetched(s, e) \in [File -> Status]
        /\ T!Held(T!StoreFetched(s, e), "bad") = T!Held(s, "bad")
    BY FetchedBad DEF Inv
  <2>2. CASE T!CopyFails(s, e)
    <3>1. T!Held(s, "bad") # {} BY <2>2 DEF T!CopyFails
    <3>2. T!FirstBad(s) \in File
      <4>1. FileFirst(T!Held(s, "bad")) \in T!Held(s, "bad")
        BY <3>1, HeldFiles, FirstExists DEF Inv
      <4> QED BY <4>1, FirstBadIs, HeldFiles
    <3>3. T!After(s, e) = [T!StoreFetched(s, e) EXCEPT ![T!FirstBad(s)] = "none"]
      BY <1>1, <2>2 DEF T!After
    <3>4. T!After(s, e) \in [File -> Status] BY <2>1, <3>2, <3>3 DEF Status
    <3>5. T!Held(T!After(s, e), "bad") \subseteq T!Held(s, "bad")
      BY <2>1, <3>2, <3>3 DEF T!Held
    <3> QED BY <3>4, <3>5, FS_Subset DEF Inv
  <2>3. CASE ~T!CopyFails(s, e)
    <3>1. T!After(s, e) = T!StoreFetched(s, e) BY <1>1, <2>3 DEF T!After
    <3> QED BY <2>1, <3>1 DEF Inv
  <2> QED BY <2>2, <2>3
<1>2. CASE e.event = "alter"
  <2>1. e.at \in File BY <1>2 DEF Events
  <2>2. T!After(s, e) = [s EXCEPT ![e.at] = "bad"] BY <1>2 DEF T!After
  <2>3. T!After(s, e) \in [File -> Status] BY <2>1, <2>2 DEF Inv, Status
  <2>4. T!Held(T!After(s, e), "bad") = T!Held(s, "bad") \cup {e.at}
    BY <2>1, <2>2 DEF Inv, T!Held
  <2> QED BY <2>3, <2>4, FS_AddElement DEF Inv
<1> QED BY <1>1, <1>2 DEF Events

LEMMA RuleInv ==
  ASSUME NEW s, Inv(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. e.event = "install" BY DEF T!When
<1>2. T!FetchedAltered(s, e) \in SUBSET File /\ IsFiniteSet(T!FetchedAltered(s, e))
  BY <1>1, FetchedAlteredFinite
<1>3. T!StoreFetched(s, e) \in [File -> Status]
      /\ T!Held(T!StoreFetched(s, e), "bad") = T!Held(s, "bad")
  BY FetchedBad DEF Inv
<1>4. T!Effect(s, e).other = {} BY <1>1 DEF T!Effect
<1>5. CASE T!FetchFails(s, e)
  <2>1. T!FirstAltered(s, e) \in T!FetchedAltered(s, e)
    <3>1. FileFirst(T!FetchedAltered(s, e)) \in T!FetchedAltered(s, e)
      BY <1>2, <1>5, FirstExists DEF T!FetchFails
    <3> QED BY <3>1, FirstAlteredIs
  <2>2. s[T!FirstAltered(s, e)] = "none"
    BY <2>1 DEF T!FetchedAltered, T!Lacks, T!Held
  <2>3. ~T!CopyFails(s, e) BY <1>5 DEF T!CopyFails
  <2>4. T!After(s, e) = T!StoreFetched(s, e) BY <1>1, <2>3 DEF T!After
  <2>5. T!Effect(s, e) = [failed |-> TRUE, named |-> T!FirstAltered(s, e),
                          installed |-> {}, other |-> {},
                          kept |-> T!Held(s, "bad")]
    BY <1>1, <1>3, <1>5, <2>4 DEF T!Effect, T!Fails
  <2>6. T!FirstAltered(s, e) \notin T!Held(s, "bad") BY <2>2 DEF T!Held
  <2> QED BY <2>1, <2>5, <2>6 DEF T!Shall, T!Differing
<1>6. CASE ~T!FetchFails(s, e) /\ T!Held(s, "bad") # {}
  <2>1. T!CopyFails(s, e) BY <1>6 DEF T!CopyFails
  <2>2. T!FirstBad(s) \in T!Held(s, "bad")
    <3>1. FileFirst(T!Held(s, "bad")) \in T!Held(s, "bad")
      BY <1>6, HeldFiles, FirstExists DEF Inv
    <3> QED BY <3>1, FirstBadIs
  <2>3. T!After(s, e) = [T!StoreFetched(s, e) EXCEPT ![T!FirstBad(s)] = "none"]
    BY <1>1, <2>1 DEF T!After
  <2>4. T!Held(T!After(s, e), "bad") = T!Held(s, "bad") \ {T!FirstBad(s)}
    BY <1>3, <2>2, <2>3 DEF T!Held
  <2>5. T!Effect(s, e) = [failed |-> TRUE, named |-> T!FirstBad(s),
                          installed |-> {}, other |-> {},
                          kept |-> T!Held(s, "bad") \ {T!FirstBad(s)}]
    BY <1>1, <1>6, <2>1, <2>4 DEF T!Effect, T!Fails
  <2> QED BY <2>2, <2>5 DEF T!Shall, T!Differing
<1>7. CASE ~T!FetchFails(s, e) /\ T!Held(s, "bad") = {}
  <2>1. ~T!CopyFails(s, e) BY <1>7 DEF T!CopyFails
  <2>2. T!After(s, e) = T!StoreFetched(s, e) BY <1>1, <2>1 DEF T!After
  <2>3. T!Effect(s, e).kept = {} BY <1>1, <1>3, <1>7, <2>2 DEF T!Effect
  <2>4. T!Differing(s, e) = {} BY <1>7 DEF T!Differing, T!FetchFails
  <2> QED BY <1>4, <2>3, <2>4 DEF T!Shall
<1> QED BY <1>5, <1>6, <1>7

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => Inv(state)
  <2>1. T!Held(T!Start, "bad") = {} BY DEF T!Held, T!Start
  <2> QED BY <2>1, FS_EmptySet DEF RuleInit, Inv, T!Start, Status
<1>2. Inv(state) /\ [RuleNext]_state => Inv(state)'
  BY StepInv DEF RuleNext, Inv
<1>3. Inv(state) => RuleAt(state) BY RuleInv
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec
====
