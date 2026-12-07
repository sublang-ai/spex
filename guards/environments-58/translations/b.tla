---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: what stands at specs/packages/kit.md and what the
\* placement record holds for that path.
\*   derived: the version whose derivation the file's bytes are, or Missing;
\*   kept:    the reader's text the file's bytes are, or Missing;
\*   rec:     the version whose derivation's hash the placement record last
\*            recorded for the path, or Missing where it records none.
\* No file stands where derived and kept are both Missing.
Start == [derived |-> Missing, kept |-> Missing, rec |-> Missing]

\* environments-41: an install places a spec only where the lock holds
\* acme/kit and its release provides a kit spec.
Places(e) == e.holds # Missing /\ e.providing

\* Every event can happen in every state.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE
    [] e.event = "write"   -> TRUE
    [] e.event = "forget"  -> TRUE

\* environments-41: the install's outcome for the file and the record.
InstallAfter(s, e) ==
  IF s.kept # Missing
  \* environments-41, environments-57: the reader's text is never a
  \* derivation nor the recorded bytes; an edited copy (marker line of
  \* acme/kit 1.0.0) is edited and stands, an own file stands, either as
  \* this package's copy by the record or as a file blocking the placement;
  \* without placement the copy stands as the project's own.
  THEN s
  ELSE IF s.derived = Missing
  \* environments-41: no file stands; the provided spec is placed and recorded.
  THEN IF Places(e)
       THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
       ELSE s
  ELSE IF Places(e)
  THEN IF s.derived = e.holds
       \* environments-41: bytes equal the derivation: this package's copy,
       \* recorded with or without an earlier record.
       THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
       ELSE IF s.rec = s.derived
       \* environments-41: bytes equal the hash last recorded: rewritten.
       THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
       \* environments-41: this package's copy by its marker line, neither
       \* derivation nor recorded: edited and stands.
       ELSE s
  ELSE IF s.rec = s.derived
  \* environments-41: lock no longer holds the package or its release no
  \* longer provides the spec: the recorded copy leaves while its bytes
  \* equal the recorded hash.
  THEN [derived |-> Missing, kept |-> Missing, rec |-> Missing]
  \* environments-41: otherwise it stands as the project's own.
  ELSE s

After(s, e) ==
  CASE e.event = "install" -> InstallAfter(s, e)
    \* environments-58: the reader writes the whole file.
    [] e.event = "write" -> [derived |-> Missing, kept |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes; the file is left as it is.
    [] e.event = "forget" -> [derived |-> s.derived, kept |-> s.kept, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).derived, kept |-> After(s, e).kept, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment.
When(e) == e.event = "install"

\* While a file stands at the path whose bytes are neither the derivation an
\* install would place there nor the bytes the placement record last recorded.
While(s, e) ==
  IF s.kept # Missing
  THEN TRUE
  ELSE IF s.derived = Missing
  THEN FALSE
  ELSE /\ ~(Places(e) /\ e.holds = s.derived)
       /\ s.rec # s.derived

\* The package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) ==
  IF s.kept # Missing
  THEN f.kept = s.kept /\ f.derived = Missing /\ f.other = FALSE
  ELSE f.derived = s.derived /\ f.kept = Missing /\ f.other = FALSE
====
