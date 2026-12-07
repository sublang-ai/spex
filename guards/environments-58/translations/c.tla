---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: what stands at specs/packages/kit.md and what the
\* placement record last recorded for that path.
\*   fd:  the version whose derivation the file's bytes are, or Missing.
\*   fk:  the reader's text the file's bytes are, or Missing.
\*   rec: the version whose derivation's bytes the placement record last
\*        recorded for the path, or Missing where it records none.
\* No file stands where fd and fk are both Missing.
Start == [fd |-> Missing, fk |-> Missing, rec |-> Missing]

\* Whether the install's lock holds acme/kit at a release providing a kit spec.
Provides(e) == e.holds \in Version /\ e.providing

\* Whether a file stands at the path.
Stands(s) == s.fd # Missing \/ s.fk # Missing

\* Whether the file's bytes equal the bytes the placement record last recorded.
EqualsRecorded(s) == s.fd # Missing /\ s.rec # Missing /\ s.fd = s.rec

\* Whether the file's bytes are the derivation this install would place there.
IsDerivation(s, e) == Provides(e) /\ s.fd = e.holds

\* Every event can happen in any state.
Legal(s, e) == TRUE

AfterInstall(s, e) ==
  IF Provides(e)
  THEN
    \* environments-41: no file stands, so the derivation is placed and recorded.
    IF ~Stands(s)
    THEN [fd |-> e.holds, fk |-> Missing, rec |-> e.holds]
    \* environments-41: bytes equal the derivation: this package's copy, recorded as such.
    ELSE IF s.fd = e.holds
    THEN [fd |-> s.fd, fk |-> s.fk, rec |-> e.holds]
    \* environments-41: bytes equal the hash last recorded: rewritten by the derivation.
    ELSE IF EqualsRecorded(s)
    THEN [fd |-> e.holds, fk |-> Missing, rec |-> e.holds]
    \* environments-41, environments-57: an edited copy stands; another file blocks
    \* the placement and stands.
    ELSE s
  ELSE
    \* environments-41: a copy the record names whose package the lock no longer
    \* holds, or whose release no longer provides its spec, leaves while its bytes
    \* equal the hash recorded.
    IF EqualsRecorded(s)
    THEN [fd |-> Missing, fk |-> Missing, rec |-> Missing]
    \* environments-41, environments-57: otherwise it stands as the project's own.
    ELSE s

After(s, e) ==
  CASE e.event = "install" -> AfterInstall(s, e)
    \* environments-58: the reader writes the whole file.
    [] e.event = "write" -> [fd |-> Missing, fk |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes; the file is left as it is.
    [] e.event = "forget" -> [fd |-> s.fd, fk |-> s.fk, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> AfterInstall(s, e).fd, kept |-> AfterInstall(s, e).fk, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at the path whose bytes are neither the derivation an
\* install would place there nor the bytes the placement record last recorded,
While(s, e) == Stands(s) /\ ~IsDerivation(s, e) /\ ~EqualsRecorded(s)

\* the package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) == f.derived = s.fd /\ f.kept = s.fk /\ f.other = FALSE
====
