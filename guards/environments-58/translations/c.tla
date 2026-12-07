---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state, all of it at specs/packages/kit.md and in the
\* placement record's entry for that path:
\*   fd  - the version whose derivation stands at the path, or Missing;
\*   ft  - the reader's text that stands at the path, or Missing;
\*   rec - the version whose derivation the placement record last
\*         recorded for the path, or Missing where the record holds none.
\* At most one of fd and ft is not Missing; both Missing: no file stands.
Start == [fd |-> Missing, ft |-> Missing, rec |-> Missing]

\* Whether the lock holds acme/kit and its release provides a kit spec,
\* so that an install has a derivation to place at the path.
Provides(e) == e.holds \in Version /\ e.providing

\* Every event can happen in any state.
Legal(s, e) == TRUE

InstallAfter(s, e) ==
  IF Provides(e)
  THEN
    \* environments-41: a file of the reader's text is never the
    \* derivation and never the recorded bytes; an edited copy (by its
    \* marker line or by the record) stands, and a file wholly the
    \* reader's own blocks the placement with nothing written or removed
    \* and the record's entry left as it was.
    IF s.ft # Missing THEN s
    \* environments-41: no file stands, the file is the derivation, or
    \* its bytes equal the hash last recorded: the derivation is placed
    \* (or recognized) and recorded.
    ELSE IF s.fd = Missing \/ s.fd = e.holds \/ s.fd = s.rec
    THEN [fd |-> e.holds, ft |-> Missing, rec |-> e.holds]
    \* environments-41: another version's copy, by its marker line, whose
    \* bytes are not the recorded ones: edited, it stands.
    ELSE s
  ELSE
    \* environments-41: the lock no longer holds the package or its
    \* release no longer provides the spec: a copy the record names
    \* leaves while its bytes equal the hash recorded ...
    IF s.ft = Missing /\ s.fd # Missing /\ s.fd = s.rec
    THEN [fd |-> Missing, ft |-> Missing, rec |-> Missing]
    \* ... and otherwise stands as the project's own.
    ELSE s

After(s, e) ==
  CASE e.event = "install" -> InstallAfter(s, e)
    \* The reader writes the whole file; the record is untouched.
    [] e.event = "write" -> [fd |-> Missing, ft |-> e.to, rec |-> s.rec]
    \* The placement record goes; the file is left as it is.
    [] e.event = "forget" -> [fd |-> s.fd, ft |-> s.ft, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> InstallAfter(s, e).fd,
          kept |-> InstallAfter(s, e).ft,
          other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment ...
When(e) == e.event = "install"

\* ... while a file stands at the path whose bytes are neither the
\* derivation an install would place there nor the bytes the placement
\* record last recorded for that path ...
While(s, e) ==
  LET stands == s.fd # Missing \/ s.ft # Missing
      isDerivation == s.ft = Missing /\ s.fd # Missing /\ Provides(e) /\ s.fd = e.holds
      isRecorded == s.ft = Missing /\ s.fd # Missing /\ s.fd = s.rec
  IN stands /\ ~isDerivation /\ ~isRecorded

\* ... the package manager shall leave that file standing with its bytes
\* as they are.
Shall(s, e, f) ==
  /\ f.derived = s.fd
  /\ f.kept = s.ft
  /\ ~f.other
====
