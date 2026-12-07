---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state, about the one path specs/packages/kit.md:
\*   fv:  the version whose derivation stands at the path, or Missing;
\*   ft:  the reader's text that stands at the path, or Missing;
\*   rec: the version the placement record last recorded for the path
\*        (its hash is that version's derivation), or Missing.
\* At most one of fv and ft is not Missing; both Missing: no file.
Start == [fv |-> Missing, ft |-> Missing, rec |-> Missing]

\* Every event can happen in every state.
Legal(s, e) == TRUE

\* environments-41: an install places a spec where the lock holds the
\* package and its release provides the spec.
Places(e) == e.holds # Missing /\ e.providing

After(s, e) ==
  CASE e.event = "install" ->
         IF Places(e)
         THEN
           \* environments-41: no file at the path: the derivation is placed and recorded.
           IF s.fv = Missing /\ s.ft = Missing
           THEN [fv |-> e.holds, ft |-> Missing, rec |-> e.holds]
           \* environments-41: bytes equal the derivation: this package's copy, recorded.
           ELSE IF s.fv # Missing /\ s.fv = e.holds
           THEN [fv |-> e.holds, ft |-> Missing, rec |-> e.holds]
           \* environments-41: bytes equal the hash last recorded: rewritten by the derivation.
           ELSE IF s.fv # Missing /\ s.rec # Missing /\ s.fv = s.rec
           THEN [fv |-> e.holds, ft |-> Missing, rec |-> e.holds]
           \* environments-41, environments-57: any other file is an edited copy
           \* or blocks the placement; it stands and the record stays as it was.
           ELSE s
         ELSE
           \* environments-41: a recorded copy whose package the lock no longer holds,
           \* or whose release no longer provides its spec, leaves while its bytes
           \* equal the hash recorded.
           IF s.rec # Missing /\ s.fv # Missing /\ s.fv = s.rec
           THEN [fv |-> Missing, ft |-> Missing, rec |-> Missing]
           \* environments-41, environments-57: otherwise it stands as the project's own.
           ELSE s
    \* environments-58: the reader writes the whole file; the record is untouched.
    [] e.event = "write" -> [fv |-> Missing, ft |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes; the file stays as it is.
    [] e.event = "forget" -> [fv |-> s.fv, ft |-> s.ft, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).fv, kept |-> After(s, e).ft, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at the path whose bytes are neither the derivation
\* this install would place there nor the bytes the record last recorded.
\* The reader's texts are never a derivation, and the recorded bytes are
\* always a derivation.
While(s, e) ==
  \/ s.ft # Missing
  \/ /\ s.fv # Missing
     /\ ~(s.rec # Missing /\ s.fv = s.rec)
     /\ ~(Places(e) /\ s.fv = e.holds)

\* the package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) ==
  /\ f.derived = s.fv
  /\ f.kept = s.ft
  /\ f.other = FALSE
====
