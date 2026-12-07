---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state:
\*   fd  - the version whose derivation stands at specs/packages/kit.md, or Missing;
\*   fk  - the reader's text that stands there, or Missing;
\*   rec - the version the placement record last recorded for that path
\*         (its hash being that version's derivation), or Missing.
\* Where no file stands, fd and fk are both Missing.
Start == [fd |-> Missing, fk |-> Missing, rec |-> Missing]

\* Whether a file stands at the path.
HasFile(s) == s.fd # Missing \/ s.fk # Missing

\* Whether the lock holds acme/kit and its release provides a kit spec.
Provides(e) == e.holds # Missing /\ e.providing

\* Whether the file's bytes are those the placement record last recorded.
AsRecorded(s) == s.rec # Missing /\ s.fd = s.rec

\* Every event can happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         IF Provides(e)
         THEN
           \* environments-41: no file is placed; a file equal to the derivation
           \* is this package's copy and is recorded; one equal to the hash last
           \* recorded is rewritten by the derivation.
           IF ~HasFile(s) \/ s.fd = e.holds \/ AsRecorded(s)
           THEN [fd |-> e.holds, fk |-> Missing, rec |-> e.holds]
           \* environments-41, environments-57: any other file (an edited copy
           \* by record or marker line, an older copy without its record, or a
           \* file of the reader's own that blocks the placement) stands.
           ELSE s
         ELSE
           \* environments-41: a recorded copy whose package the lock no longer
           \* holds, or whose release no longer provides its spec, leaves while
           \* its bytes equal the hash recorded ...
           IF AsRecorded(s)
           THEN [fd |-> Missing, fk |-> Missing, rec |-> Missing]
           \* ... and otherwise stands as the project's own (environments-57).
           ELSE s
    [] e.event = "write" ->
         [fd |-> Missing, fk |-> e.to, rec |-> s.rec]
    [] e.event = "forget" ->
         [fd |-> s.fd, fk |-> s.fk, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).fd, kept |-> After(s, e).fk, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment ...
When(e) == e.event = "install"

\* ... while a file stands at specs/packages/kit.md whose bytes are neither the
\* derivation this install would place there nor the bytes the placement record
\* last recorded for that path (environments-41) ...
While(s, e) ==
  /\ HasFile(s)
  /\ ~(Provides(e) /\ s.fd = e.holds)
  /\ ~AsRecorded(s)

\* ... the package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) ==
  /\ f.derived = s.fd
  /\ f.kept = s.fk
  /\ f.other = FALSE
====
