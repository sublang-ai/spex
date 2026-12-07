---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state:
\*   fd  - the version whose derivation the file at specs/packages/kit.md is, or Missing;
\*   fk  - the reader's text the file is, or Missing;
\*   rec - the version of acme/kit whose derivation's hash the placement record
\*         last recorded for that path, or Missing where the record holds no entry.
\* No file stands where fd and fk are both Missing.
Start == [fd |-> Missing, fk |-> Missing, rec |-> Missing]

\* An install that has a derivation to place: the lock holds a version of
\* acme/kit and its release provides a kit spec.
Places(e) == e.holds # Missing /\ e.providing

\* A file stands at the path.
Stands(s) == s.fd # Missing \/ s.fk # Missing

\* The file's bytes are those the placement record last recorded for the path.
AsRecorded(s) == s.rec # Missing /\ s.fd = s.rec

\* Every event can happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         IF Places(e)
         THEN
           \* environments-41: no file at the path; the derivation is placed and recorded.
           IF ~Stands(s)
           THEN [fd |-> e.holds, fk |-> Missing, rec |-> e.holds]
           \* environments-41: bytes equal the derivation; recorded as this package's copy.
           ELSE IF s.fd = e.holds
           THEN [fd |-> s.fd, fk |-> s.fk, rec |-> e.holds]
           \* environments-41: bytes equal the hash last recorded; rewritten by the derivation.
           ELSE IF AsRecorded(s)
           THEN [fd |-> e.holds, fk |-> Missing, rec |-> e.holds]
           \* environments-41, environments-57: an edited copy, or a file that blocks
           \* the placement, stands; its record entry kept as it was, none made.
           ELSE s
         ELSE
           \* environments-41: the package is no longer selected or its release no longer
           \* provides the spec; a recorded copy whose bytes equal the hash leaves.
           IF AsRecorded(s)
           THEN [fd |-> Missing, fk |-> Missing, rec |-> Missing]
           \* environments-41, environments-57: any other file stands; the entry goes.
           ELSE [fd |-> s.fd, fk |-> s.fk, rec |-> Missing]
    \* environments-58: the reader writes the whole file; the record is untouched.
    [] e.event = "write" -> [fd |-> Missing, fk |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes, as in a fresh clone; the file stays.
    [] e.event = "forget" -> [fd |-> s.fd, fk |-> s.fk, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).fd, kept |-> After(s, e).fk, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment.
When(e) == e.event = "install"

\* While a file stands at the path whose bytes are neither the derivation this
\* install would place there nor the bytes the placement record last recorded.
While(s, e) ==
  /\ Stands(s)
  /\ ~(Places(e) /\ s.fd = e.holds)
  /\ ~AsRecorded(s)

\* The package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) ==
  /\ f.derived = s.fd
  /\ f.kept = s.fk
  /\ ~f.other
====
