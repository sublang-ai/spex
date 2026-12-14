---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, FiniteSetTheorems, TLAPS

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

BStatus == {"absent", "matching", "changed"}
AStatus == {"none", "good", "bad"}

\* b's state maps every file to what the store holds, finitely many changed.
InvB(y) == y \in [File -> BStatus] /\ IsFiniteSet(T!ChangedFiles(y))

LEMMA ChangedFiles ==
  ASSUME NEW y
  PROVE  T!ChangedFiles(y) \in SUBSET File
BY DEF T!ChangedFiles

LEMMA BadDownloadsFinite ==
  ASSUME NEW y, NEW e \in Events, e.event = "install"
  PROVE  /\ T!BadDownloads(y, e) \in SUBSET File
         /\ IsFiniteSet(T!BadDownloads(y, e))
<1>1. IsFiniteSet(e.altered) /\ e.altered \in SUBSET File BY DEF Events, FileSets
<1>2. T!BadDownloads(y, e) \subseteq e.altered BY DEF T!BadDownloads
<1> QED BY <1>1, <1>2, FS_Subset

\* b's refusal and removal, written with the declaration's FileFirst.
LEMMA RefusedIs ==
  ASSUME NEW y, NEW e \in Events, e.event = "install"
  PROVE  /\ T!BadDownloads(y, e) = {} => T!Refused(y, e) = Missing
         /\ T!BadDownloads(y, e) # {} =>
              /\ T!Refused(y, e) = FileFirst(T!BadDownloads(y, e))
              /\ T!Refused(y, e) \in T!BadDownloads(y, e)
<1>1. T!BadDownloads(y, e) # {} => FileFirst(T!BadDownloads(y, e)) \in T!BadDownloads(y, e)
  BY BadDownloadsFinite, FirstExists
<1> QED BY <1>1 DEF T!Refused, T!FileFirst, FileFirst

LEMMA RemovedIs ==
  ASSUME NEW y, InvB(y), NEW e \in Events, e.event = "install"
  PROVE  /\ (T!BadDownloads(y, e) # {} \/ T!ChangedFiles(y) = {}) => T!Removed(y, e) = Missing
         /\ (T!BadDownloads(y, e) = {} /\ T!ChangedFiles(y) # {}) =>
              /\ T!Removed(y, e) = FileFirst(T!ChangedFiles(y))
              /\ T!Removed(y, e) \in T!ChangedFiles(y)
<1>1. T!BadDownloads(y, e) # {} => T!Refused(y, e) # Missing
  BY RefusedIs, BadDownloadsFinite, FileNotMissing
<1>2. T!BadDownloads(y, e) = {} => T!Refused(y, e) = Missing BY RefusedIs
<1>3. T!ChangedFiles(y) # {} => FileFirst(T!ChangedFiles(y)) \in T!ChangedFiles(y)
  BY ChangedFiles, FirstExists DEF InvB
<1> QED BY <1>1, <1>2, <1>3 DEF T!Removed, T!FileFirst, FileFirst

LEMMA StepInvB ==
  ASSUME NEW y, NEW e \in Events, InvB(y)
  PROVE  InvB(T!After(y, e))
<1>1. CASE e.event = "install"
  <2>1. T!After(y, e) = [f \in File |-> T!StoredAfter(y, e, f)] BY <1>1 DEF T!After
  <2>2. \A f \in File : T!StoredAfter(y, e, f) \in BStatus
    BY DEF InvB, BStatus, T!StoredAfter, T!Absent, T!Matching, T!Changed
  <2>3. \A f \in File : T!StoredAfter(y, e, f) = "changed" => y[f] = "changed"
    BY DEF InvB, BStatus, T!StoredAfter, T!Absent, T!Matching, T!Changed
  <2>4. T!ChangedFiles(T!After(y, e)) \subseteq T!ChangedFiles(y)
    BY <2>1, <2>3 DEF T!ChangedFiles, T!Changed
  <2> QED BY <2>1, <2>2, <2>4, FS_Subset DEF InvB
<1>2. CASE e.event = "alter"
  <2>1. e.at \in File BY <1>2 DEF Events
  <2>2. T!After(y, e) = [f \in File |-> IF f = e.at THEN "changed" ELSE y[f]]
    BY <1>2 DEF T!After, T!Changed
  <2>3. T!ChangedFiles(T!After(y, e)) = T!ChangedFiles(y) \cup {e.at}
    BY <2>1, <2>2 DEF InvB, T!ChangedFiles, T!Changed
  <2> QED BY <2>2, <2>3, FS_AddElement DEF InvB, BStatus
<1> QED BY <1>1, <1>2 DEF Events

LEMMA RuleInvB ==
  ASSUME NEW y, InvB(y)
  PROVE  RuleAt(y)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e)
             PROVE  T!Shall(y, e, T!Effect(y, e))
  BY DEF RuleAt
<1>1. e.event = "install" BY DEF T!When
<1>2. T!BadDownloads(y, e) \cap T!ChangedFiles(y) = {}
  BY DEF T!BadDownloads, T!ChangedFiles, T!Absent, T!Changed
<1>3. \A f \in File : T!StoredAfter(y, e, f) = "changed" <=> (y[f] = "changed" /\ f # T!Removed(y, e))
  BY DEF InvB, BStatus, T!StoredAfter, T!Absent, T!Matching, T!Changed
<1>4. T!ChangedFiles(T!After(y, e)) = T!ChangedFiles(y) \ {T!Removed(y, e)}
  BY <1>1, <1>3 DEF T!After, T!ChangedFiles, T!Changed
<1>5. CASE T!BadDownloads(y, e) # {}
  <2>1. T!Refused(y, e) \in T!BadDownloads(y, e) BY <1>1, <1>5, RefusedIs
  <2>2. T!Refused(y, e) # Missing BY <1>1, <2>1, BadDownloadsFinite, FileNotMissing
  <2>3. T!Removed(y, e) = Missing BY <1>1, <1>5, RemovedIs
  <2>4. T!ChangedFiles(T!After(y, e)) = T!ChangedFiles(y) BY <1>4, <2>3, ChangedFiles, FileNotMissing
  <2>5. T!Effect(y, e) = [failed |-> TRUE, named |-> T!Refused(y, e), installed |-> {},
                          other |-> {}, kept |-> T!ChangedFiles(y)]
    BY <1>1, <2>2, <2>4 DEF T!Effect
  <2> QED BY <1>2, <2>1, <2>5 DEF T!Shall, T!NoneDiffering, T!StoresNothingDiffering,
                                  T!FetchedDiffering, T!CopiedDiffering, T!ChangedFiles, T!Changed
<1>6. CASE T!BadDownloads(y, e) = {} /\ T!ChangedFiles(y) # {}
  <2>1. T!Refused(y, e) = Missing BY <1>1, <1>6, RefusedIs
  <2>2. T!Removed(y, e) \in T!ChangedFiles(y) BY <1>1, <1>6, RemovedIs
  <2>3. T!Removed(y, e) # Missing BY <2>2, ChangedFiles, FileNotMissing
  <2>4. T!Effect(y, e) = [failed |-> TRUE, named |-> T!Removed(y, e), installed |-> {},
                          other |-> {}, kept |-> T!ChangedFiles(y) \ {T!Removed(y, e)}]
    BY <1>1, <1>4, <2>1, <2>3 DEF T!Effect
  <2> QED BY <1>6, <2>2, <2>4 DEF T!Shall, T!NoneDiffering, T!StoresNothingDiffering,
                                  T!FetchedDiffering, T!CopiedDiffering, T!ChangedFiles, T!Changed
<1>7. CASE T!BadDownloads(y, e) = {} /\ T!ChangedFiles(y) = {}
  <2>1. T!Refused(y, e) = Missing BY <1>1, <1>7, RefusedIs
  <2>2. T!Removed(y, e) = Missing BY <1>1, <1>7, RemovedIs
  <2>3. T!Effect(y, e).other = {} /\ T!Effect(y, e).kept = {}
    BY <1>1, <1>4, <1>7, <2>1, <2>2 DEF T!Effect
  <2> QED BY <1>7, <2>3 DEF T!Shall, T!NoneDiffering, T!StoresNothingDiffering,
                            T!FetchedDiffering, T!CopiedDiffering
<1> QED BY <1>5, <1>6, <1>7

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => InvB(state)
  <2>1. T!ChangedFiles(T!Start) = {} BY DEF T!ChangedFiles, T!Start, T!Absent, T!Changed
  <2> QED BY <2>1, FS_EmptySet DEF RuleInit, InvB, T!Start, T!Absent, BStatus
<1>2. InvB(state) /\ [RuleNext]_state => InvB(state)'
  BY StepInvB DEF RuleNext, InvB
<1>3. InvB(state) => RuleAt(state) BY RuleInvB
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a's map and b's map name the same store state, file by file.
Same(x, y) ==
  /\ x \in [File -> AStatus]
  /\ InvB(y)
  /\ \A f \in File : /\ x[f] = "none" <=> y[f] = "absent"
                     /\ x[f] = "good" <=> y[f] = "matching"
                     /\ x[f] = "bad" <=> y[f] = "changed"

\* The sets both translations compute agree on two such states.
LEMMA SameSets ==
  ASSUME NEW x, NEW y, Same(x, y), NEW e \in Events, e.event = "install"
  PROVE  /\ F!FetchedAltered(x, e) = T!BadDownloads(y, e)
         /\ F!Held(x, "bad") = T!ChangedFiles(y)
<1>1. e.altered \in SUBSET File BY DEF Events, FileSets
<1>2. F!FetchedAltered(x, e) = T!BadDownloads(y, e)
  BY <1>1 DEF Same, F!FetchedAltered, F!Lacks, F!Held, T!BadDownloads, T!Absent
<1>3. F!Held(x, "bad") = T!ChangedFiles(y) BY DEF Same, F!Held, T!ChangedFiles, T!Changed
<1> QED BY <1>2, <1>3

\* a's first altered fetch and first changed store file are b's.
LEMMA SameStops ==
  ASSUME NEW x, NEW y, Same(x, y), NEW e \in Events, e.event = "install"
  PROVE  /\ F!FetchFails(x, e) <=> T!Refused(y, e) # Missing
         /\ F!FetchFails(x, e) => F!FirstAltered(x, e) = T!Refused(y, e)
         /\ F!CopyFails(x, e) <=> T!Removed(y, e) # Missing
         /\ F!CopyFails(x, e) => F!FirstBad(x) = T!Removed(y, e)
<1>1. /\ F!FetchedAltered(x, e) = T!BadDownloads(y, e)
      /\ F!Held(x, "bad") = T!ChangedFiles(y)
  BY SameSets
<1>2. InvB(y) BY DEF Same
<1>3. F!FirstAltered(x, e) = FileFirst(F!FetchedAltered(x, e))
  BY DEF F!FirstAltered, F!FileFirst, FileFirst
<1>4. F!FirstBad(x) = FileFirst(F!Held(x, "bad")) BY DEF F!FirstBad, F!FileFirst, FileFirst
<1>5. T!BadDownloads(y, e) # {} => T!Refused(y, e) # Missing
  BY RefusedIs, BadDownloadsFinite, FileNotMissing
<1>6. (T!BadDownloads(y, e) = {} /\ T!ChangedFiles(y) # {}) => T!Removed(y, e) # Missing
  BY <1>2, RemovedIs, ChangedFiles, FileNotMissing
<1> QED BY <1>1, <1>2, <1>3, <1>4, <1>5, <1>6, RefusedIs, RemovedIs
        DEF F!FetchFails, F!CopyFails

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. InvB(T!After(y, e)) BY StepInvB DEF Same
<1>2. CASE e.event = "install"
  <2>1. /\ F!FetchFails(x, e) <=> T!Refused(y, e) # Missing
        /\ F!FetchFails(x, e) => F!FirstAltered(x, e) = T!Refused(y, e)
        /\ F!CopyFails(x, e) <=> T!Removed(y, e) # Missing
        /\ F!CopyFails(x, e) => F!FirstBad(x) = T!Removed(y, e)
    BY <1>2, SameStops
  <2>2. F!FetchFails(x, e) => T!Refused(y, e) \in File
    BY <1>2, RefusedIs, BadDownloadsFinite, <2>1
  <2>3. F!CopyFails(x, e) => F!FirstBad(x) \in File /\ x[F!FirstBad(x)] = "bad"
    <3>1. F!CopyFails(x, e) => T!Removed(y, e) \in T!ChangedFiles(y)
      <4>1. InvB(y) BY DEF Same
      <4>2. /\ (T!BadDownloads(y, e) # {} \/ T!ChangedFiles(y) = {}) => T!Removed(y, e) = Missing
            /\ (T!BadDownloads(y, e) = {} /\ T!ChangedFiles(y) # {}) =>
                 T!Removed(y, e) \in T!ChangedFiles(y)
        BY <1>2, <4>1, RemovedIs
      <4> QED BY <2>1, <4>2
    <3>2. ASSUME F!CopyFails(x, e)
          PROVE  F!FirstBad(x) \in File /\ x[F!FirstBad(x)] = "bad"
      <4>1. T!Removed(y, e) \in File /\ y[T!Removed(y, e)] = "changed"
        BY <3>1, <3>2 DEF T!ChangedFiles, T!Changed
      <4>2. F!FirstBad(x) = T!Removed(y, e) BY <2>1, <3>2
      <4> QED BY <4>1, <4>2 DEF Same
    <3> QED BY <3>2
  <2>4. T!After(y, e) = [f \in File |-> T!StoredAfter(y, e, f)] BY <1>2 DEF T!After
  <2>5. F!StoreFetched(x, e) \in [File -> AStatus] BY DEF Same, F!StoreFetched, AStatus
  <2>6. F!After(x, e) \in [File -> AStatus]
    BY <1>2, <2>3, <2>5 DEF F!After, AStatus
  <2>7. ASSUME NEW f \in File
        PROVE  /\ F!After(x, e)[f] = "none" <=> T!After(y, e)[f] = "absent"
               /\ F!After(x, e)[f] = "good" <=> T!After(y, e)[f] = "matching"
               /\ F!After(x, e)[f] = "bad" <=> T!After(y, e)[f] = "changed"
    <3>1. CASE x[f] = "none"
      <4>1. F!CopyFails(x, e) => f # F!FirstBad(x) BY <2>3, <3>1
      <4>2. F!After(x, e)[f] = F!StoreFetched(x, e)[f] BY <1>2, <4>1, <2>5 DEF F!After
      <4>3. y[f] = "absent" BY <3>1 DEF Same
      <4>4. F!FetchFails(x, e) => (~FileBefore(f, F!FirstAltered(x, e))
                                   <=> (f = T!Refused(y, e) \/ FileBefore(T!Refused(y, e), f)))
        BY <2>1, <2>2, NotBefore
      <4> QED BY <2>1, <2>4, <3>1, <4>2, <4>3, <4>4
              DEF F!StoreFetched, T!StoredAfter, T!Absent, T!Matching, T!Changed
    <3>2. CASE x[f] = "good"
      <4>1. F!CopyFails(x, e) => f # F!FirstBad(x) BY <2>3, <3>2
      <4>2. F!After(x, e)[f] = F!StoreFetched(x, e)[f] BY <1>2, <4>1, <2>5 DEF F!After
      <4>3. y[f] = "matching" BY <3>2 DEF Same
      <4> QED BY <2>4, <3>2, <4>2, <4>3
              DEF F!StoreFetched, T!StoredAfter, T!Absent, T!Matching, T!Changed
    <3>3. CASE x[f] = "bad"
      <4>1. y[f] = "changed" BY <3>3 DEF Same
      <4>2. F!StoreFetched(x, e)[f] = "bad" BY <3>3 DEF F!StoreFetched
      <4>3. CASE F!CopyFails(x, e)
        <5>1. F!After(x, e)[f] = IF f = F!FirstBad(x) THEN "none" ELSE "bad"
          BY <1>2, <2>3, <2>5, <4>2, <4>3 DEF F!After
        <5> QED BY <2>1, <2>4, <4>1, <4>3, <5>1
                DEF T!StoredAfter, T!Absent, T!Matching, T!Changed
      <4>4. CASE ~F!CopyFails(x, e)
        <5>1. F!After(x, e)[f] = "bad" BY <1>2, <4>2, <4>4 DEF F!After
        <5>2. f # T!Removed(y, e) BY <2>1, <4>4, FileNotMissing
        <5> QED BY <2>4, <4>1, <5>1, <5>2
                DEF T!StoredAfter, T!Absent, T!Matching, T!Changed
      <4> QED BY <4>3, <4>4
    <3> QED BY <3>1, <3>2, <3>3 DEF Same, AStatus
  <2> QED BY <1>1, <2>6, <2>7 DEF Same
<1>3. CASE e.event = "alter"
  <2>1. e.at \in File BY <1>3 DEF Events
  <2>2. F!After(x, e) = [x EXCEPT ![e.at] = "bad"] BY <1>3 DEF F!After
  <2>3. T!After(y, e) = [f \in File |-> IF f = e.at THEN "changed" ELSE y[f]]
    BY <1>3 DEF T!After, T!Changed
  <2> QED BY <1>1, <2>1, <2>2, <2>3 DEF Same, AStatus
<1> QED BY <1>2, <1>3 DEF Events

\* At two such states, the two translations give the same four answers.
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
    <3>3. /\ F!FetchedAltered(x, e) = T!BadDownloads(y, e)
          /\ F!Held(x, "bad") = T!ChangedFiles(y)
      BY <2>1, SameSets
    <3>4. /\ F!FetchFails(x, e) <=> T!Refused(y, e) # Missing
          /\ F!FetchFails(x, e) => F!FirstAltered(x, e) = T!Refused(y, e)
          /\ F!CopyFails(x, e) <=> T!Removed(y, e) # Missing
          /\ F!CopyFails(x, e) => F!FirstBad(x) = T!Removed(y, e)
      BY <2>1, SameStops
    <3>5. F!FetchFails(x, e) => ~F!CopyFails(x, e) BY DEF F!CopyFails
    <3>6. Same(F!After(x, e), T!After(y, e)) BY StepSame
    <3>7. F!Held(F!After(x, e), "bad") = T!ChangedFiles(T!After(y, e))
      BY <3>6 DEF Same, F!Held, T!ChangedFiles, T!Changed
    <3>8. F!Effect(x, e) = T!Effect(y, e)
      BY <2>1, <3>4, <3>5, <3>7 DEF F!Effect, T!Effect, F!Fails
    <3>9. ASSUME NEW f \in Effects(e)
          PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
      <4>1. f.kept \in SUBSET File BY <2>1 DEF Effects, FileSets
      <4>2. (f.kept \subseteq F!Held(x, "bad")) = T!StoresNothingDiffering(y, f)
        BY <3>3, <4>1 DEF T!StoresNothingDiffering, T!ChangedFiles, T!Changed
      <4>3. F!FetchedAltered(x, e) \cap F!Held(x, "bad") = {}
        BY DEF F!FetchedAltered, F!Lacks, F!Held
      <4> QED BY <3>3, <4>2, <4>3 DEF F!Shall, F!Differing, T!Shall, T!NoneDiffering,
                                     T!FetchedDiffering, T!CopiedDiffering
    <3> QED BY <3>1, <3>2, <3>8, <3>9
  <2>2. CASE e.event = "alter"
    BY <2>2 DEF F!Legal, T!Legal, F!When, T!When, F!Effect, T!Effect
  <2> QED BY <2>1, <2>2 DEF Events
<1> QED BY <1>1 DEF AgreeAt

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  <2>1. T!ChangedFiles(T!Start) = {} BY DEF T!ChangedFiles, T!Start, T!Absent, T!Changed
  <2> QED BY <2>1, FS_EmptySet DEF AgreeInit, Same, InvB, F!Start, T!Start, T!Absent,
                                   AStatus, BStatus
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
