---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state:
\*   derived - the version whose derivation stands at specs/packages/kit.md, or Missing;
\*   kept    - the reader's text that stands there, or Missing;
\*   rec     - the version the placement record last recorded for that path
\*             (the recorded hash is that version's derivation), or Missing.
\* At most one of derived and kept is not Missing; both Missing: no file stands.
Start == [derived |-> Missing, kept |-> Missing, rec |-> Missing]

\* Whether the install `e` would place a derivation, and of which version.
\* environments-41
Places(e) == e.holds # Missing /\ e.providing = TRUE

\* Every event can happen in every state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         IF s.kept # Missing
         \* environments-41, environments-57: a file of the reader's text is edited
         \* (this package's copy by the record or its marker line) or blocks the
         \* placement; either way it stands as it is and the record is left as it was.
         THEN s
         ELSE IF s.derived = Missing
         THEN
           \* environments-41: no file stands; a provided spec is placed and recorded.
           IF Places(e)
           THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
           ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
         ELSE IF Places(e) /\ s.derived = e.holds
         \* environments-41: bytes equal the derivation, recorded as this package's copy.
         THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
         ELSE IF s.rec # Missing /\ s.derived = s.rec
         THEN
           \* environments-41: bytes equal the hash last recorded.
           IF Places(e)
           \* rewritten by the derivation
           THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
           \* the package no longer held, or its release no longer provides the spec: it leaves
           ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
         \* environments-41, environments-57: a copy neither the derivation nor the
         \* recorded bytes (as an older copy in a fresh clone) stands, reported edited.
         ELSE s
    \* The reader writes their text as the whole file.
    [] e.event = "write" -> [derived |-> Missing, kept |-> e.to, rec |-> s.rec]
    \* The placement record goes; the file is left as it is.
    [] e.event = "forget" -> [derived |-> s.derived, kept |-> s.kept, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).derived, kept |-> After(s, e).kept, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at the path whose bytes are neither the derivation an install
\* would place there nor the bytes the placement record last recorded for that path,
While(s, e) ==
  \/ s.kept # Missing
  \/ /\ s.derived # Missing
     /\ ~(Places(e) /\ e.holds = s.derived)
     /\ ~(s.rec # Missing /\ s.rec = s.derived)

\* the package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) ==
  IF s.kept # Missing
  THEN f.kept = s.kept /\ f.derived = Missing /\ f.other = FALSE
  ELSE f.derived = s.derived /\ f.kept = Missing /\ f.other = FALSE
====
