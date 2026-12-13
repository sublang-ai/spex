\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* What the home's store holds at a followed file's store/<sha256>.
Absent == "absent"
Matching == "matching"
Changed == "changed"

\* The state maps each followed file to what the store holds for it.
\* Nothing else carries over: each install is in a fresh clone, its
\* cache/ emptied first.
Start == [f \in File |-> Absent]

\* Any install and any write into the store can happen at any time.
Legal(s, e) == e.event \in {"install", "alter"}

\* The stored files that no longer match their digest.
ChangedFiles(s) == {f \in File : s[f] = Changed}

\* install.ts fetchMissing: only files the store lacks are downloaded.
\* Of these, the downloads named altered carry other bytes.
BadDownloads(s, e) == {f \in e.altered : s[f] = Absent}

\* install.ts putVerified: the first bad download in the lock's order
\* (the archive, altered too, fails its checksum and the raw files are
\* taken in order) is refused, and the install stops there.
Refused(s, e) ==
  IF BadDownloads(s, e) = {} THEN Missing ELSE FileFirst(BadDownloads(s, e))

\* store.ts copy: with every download stored, the first changed stored
\* file in the lock's order is removed and the install stops there.
Removed(s, e) ==
  IF Refused(s, e) # Missing \/ ChangedFiles(s) = {} THEN Missing
  ELSE FileFirst(ChangedFiles(s))

\* What the store holds for `f` after an install.
StoredAfter(s, e, f) ==
  CASE s[f] = Absent ->
         \* Downloaded and stored unless the refusal came at or before it.
         IF Refused(s, e) # Missing /\ (f = Refused(s, e) \/ FileBefore(Refused(s, e), f))
         THEN Absent ELSE Matching
    [] s[f] = Matching -> Matching
    [] s[f] = Changed -> IF f = Removed(s, e) THEN Absent ELSE Changed

After(s, e) ==
  IF e.event = "install"
  THEN [f \in File |-> StoredAfter(s, e, f)]
  \* Other bytes written at the store's file of `at`.
  ELSE [f \in File |-> IF f = e.at THEN Changed ELSE s[f]]

Effect(s, e) ==
  IF e.event = "alter" THEN <<>>
  ELSE
    LET stop == IF Refused(s, e) # Missing THEN Refused(s, e) ELSE Removed(s, e) IN
    \* settle.ts: a refusal carries the InstallError naming the file.
    [failed    |-> stop # Missing,
     named     |-> stop,
     \* Nothing is swapped in on failure; otherwise every copy matches.
     installed |-> IF stop # Missing THEN {} ELSE File,
     other     |-> {},
     kept      |-> ChangedFiles(After(s, e))]

\* environments-72: When an install runs from an environment's lock.
When(e) == e.event = "install"

\* environments-72 has no Where or While clause.
While(s, e) == TRUE

\* environments-72: the package manager shall install no file whose bytes
\* differ from the lock's SHA-256.
NoneDiffering(f) == f.other = {}

\* environments-72, first bullet: it never stores bytes that differ, so a
\* store file not matching after the install was not matching before.
StoresNothingDiffering(s, f) == \A x \in f.kept : s[x] = Changed

\* environments-72, first bullet: a fetched file whose bytes differ fails
\* the install, which names such a file and installs nothing.
FetchedDiffering(s, e, f) ==
  BadDownloads(s, e) # {} =>
    f.failed /\ f.installed = {} /\
    (f.named \in BadDownloads(s, e) \/ f.named \in ChangedFiles(s))

\* environments-72, second bullet: a stored file not matching when copied
\* is removed, and the install fails naming it and installs nothing.
CopiedDiffering(s, e, f) ==
  ChangedFiles(s) # {} =>
    f.failed /\ f.installed = {} /\
    (f.named \in BadDownloads(s, e) \/ (f.named \in ChangedFiles(s) /\ f.named \notin f.kept))

Shall(s, e, f) ==
  /\ NoneDiffering(f)
  /\ StoresNothingDiffering(s, f)
  /\ FetchedDiffering(s, e, f)
  /\ CopiedDiffering(s, e, f)
====
