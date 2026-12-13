\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The state: which followed files the home's store holds with the bytes
\* the lock records (`ok`), and which with other bytes (`bad`); a file
\* in neither is not stored. Installs run in fresh clones with cache/
\* emptied, so only the store carries over.
Start == [ok |-> {}, bad |-> {}]

\* Neither event depends on what came before.
Legal(s, e) == TRUE

\* store.ts has, install.ts fetchMissing: a file is fetched only where
\* nothing stands at its stored path.
NotStored(s) == {f \in File : f \notin s.ok /\ f \notin s.bad}

\* The fetched files that arrive with other bytes.
AlteredFetches(s, e) == {f \in NotStored(s) : f \in e.altered}

\* install.ts fetchFrom, putVerified: the archive carrying an altered
\* file fails its checksum; the raw files are put in the lock's order,
\* each verified (store.ts put), until the first altered one throws.
FetchStop(s, e) == FileFirst(AlteredFetches(s, e))

\* The fetched files stored before the install stops, or all of them.
NewlyStored(s, e) ==
  IF AlteredFetches(s, e) = {} THEN NotStored(s)
  ELSE {f \in NotStored(s) : FileBefore(f, FetchStop(s, e))}

\* install.ts install, staging; store.ts copy: with the fetch done, the
\* files are copied in the lock's order; the first stored with other
\* bytes is removed and throws, which fails the install naming it.
CopyStop(s) == FileFirst(s.bad)

FetchStopped(s, e) == AlteredFetches(s, e) # {}
CopyStopped(s, e) == ~FetchStopped(s, e) /\ s.bad # {}

After(s, e) ==
  IF e.event = "alter"
  THEN [ok |-> s.ok \ {e.at}, bad |-> s.bad \cup {e.at}]
  ELSE [ok  |-> s.ok \cup NewlyStored(s, e),
        bad |-> IF CopyStopped(s, e) THEN s.bad \ {CopyStop(s)} ELSE s.bad]

Effect(s, e) ==
  IF e.event = "alter" THEN <<>>
  ELSE [failed    |-> FetchStopped(s, e) \/ CopyStopped(s, e),
        named     |-> IF FetchStopped(s, e) THEN FetchStop(s, e)
                      ELSE IF CopyStopped(s, e) THEN CopyStop(s)
                      ELSE Missing,
        installed |-> IF FetchStopped(s, e) \/ CopyStopped(s, e) THEN {} ELSE File,
        other     |-> {},
        kept      |-> After(s, e).bad]

\* environments-72: When an install runs from an environment's lock ...
When(e) == e.event = "install"

\* ... with no further condition.
While(s, e) == TRUE

\* environments-72: ... the package manager shall install no file whose
\* bytes differ from the SHA-256 the lock records for it:
\* - it never stores bytes that differ: a fetched file that differs
\*   fails the install, naming it, installing nothing;
\* - a stored file that differs when copied is removed, and the install
\*   fails naming it, installing nothing.
Shall(s, e, f) ==
  /\ f.other = {}
  /\ f.kept \subseteq s.bad
  /\ AlteredFetches(s, e) # {} \/ s.bad # {} =>
       /\ f.failed
       /\ f.installed = {}
       /\ \/ f.named \in AlteredFetches(s, e)
          \/ f.named \in s.bad /\ f.named \notin f.kept
====
