---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state:
\*   d   - the version whose derivation stands at specs/packages/kit.md, or Missing;
\*   k   - the reader's text that stands there, or Missing;
\*   rec - the version the placement record last recorded for that path
\*         (it records the written bytes, a derivation of that version), or Missing.
\* No file stands where d and k are both Missing.
Start == [d |-> Missing, k |-> Missing, rec |-> Missing]

\* Every event can happen in every state.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE
    [] e.event = "write" -> TRUE
    [] e.event = "forget" -> TRUE

\* Whether the release the lock holds provides a `kit` spec at this install.
Provides(e) == e.holds # Missing /\ e.providing

\* Whether a file stands at the path.
Stands(s) == s.d # Missing \/ s.k # Missing

\* Whether the file's bytes equal those the placement record last recorded.
Recorded(s) == s.d # Missing /\ s.rec # Missing /\ s.d = s.rec

After(s, e) ==
  CASE e.event = "install" ->
         IF Provides(e)
         THEN
           \* environments-41: no file at the path; the spec is placed and recorded.
           IF ~Stands(s)
           THEN [d |-> e.holds, k |-> Missing, rec |-> e.holds]
           \* environments-41: bytes equal the derivation; recorded as this package's copy.
           ELSE IF s.d = e.holds
           THEN [d |-> s.d, k |-> Missing, rec |-> e.holds]
           \* environments-41: bytes equal the hash last recorded; rewritten by the derivation.
           ELSE IF Recorded(s)
           THEN [d |-> e.holds, k |-> Missing, rec |-> e.holds]
           \* environments-41, environments-57: any other file stands as it is
           \* (edited, or blocking the placement), the record left as it was.
           ELSE s
         ELSE
           \* environments-41: a recorded copy whose package the lock no longer holds,
           \* or whose release no longer provides its spec, leaves while its bytes
           \* equal the hash recorded.
           IF Recorded(s)
           THEN [d |-> Missing, k |-> Missing, rec |-> Missing]
           \* environments-41, environments-57: otherwise it stands as the project's own.
           ELSE s
    \* environments-58: the reader writes the whole file; the record is untouched.
    [] e.event = "write" -> [d |-> Missing, k |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes; the file is left as it is.
    [] e.event = "forget" -> [d |-> s.d, k |-> s.k, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).d, kept |-> After(s, e).k, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at the path whose bytes are neither the derivation this
\* install would place there nor the bytes the placement record last recorded,
While(s, e) ==
  /\ Stands(s)
  /\ ~(Provides(e) /\ s.d = e.holds)
  /\ ~Recorded(s)

\* the package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) ==
  /\ f.derived = s.d
  /\ f.kept = s.k
  /\ f.other = FALSE
====
