---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state, as far as the items make a later install depend on it:
\*   fd  - the version whose derivation stands at specs/packages/kit.md, or Missing;
\*   ft  - the reader's text that stands there, or Missing;
\*   rec - the version the placement record names for that path (its recorded
\*         hash being that version's derivation), or Missing where no entry stands.
\* At most one of fd and ft is not Missing.
Start == [fd |-> Missing, ft |-> Missing, rec |-> Missing]

\* environments-41: an install places the spec only where the lock holds
\* acme/kit and its release provides a `kit` spec.
Places(e) == e.holds # Missing /\ e.providing

\* Every event can happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         IF Places(e)
         THEN
           \* environments-41: no file at the path; the derivation is placed and recorded.
           IF s.fd = Missing /\ s.ft = Missing
           THEN [fd |-> e.holds, ft |-> Missing, rec |-> e.holds]
           \* environments-41: bytes equal the derivation; recorded as this package's copy.
           ELSE IF s.fd = e.holds
           THEN [fd |-> s.fd, ft |-> Missing, rec |-> e.holds]
           \* environments-41: bytes equal the hash last recorded; rewritten by the derivation.
           ELSE IF s.fd # Missing /\ s.fd = s.rec
           THEN [fd |-> e.holds, ft |-> Missing, rec |-> e.holds]
           \* environments-41, environments-57: any other file stands, edited or
           \* blocking, its entry kept as it was and none made.
           ELSE s
         ELSE
           \* environments-41: a copy no longer provided leaves while its bytes
           \* equal the hash recorded; its entry goes.
           IF s.rec # Missing /\ s.fd = s.rec
           THEN [fd |-> Missing, ft |-> Missing, rec |-> Missing]
           \* environments-41, environments-57: otherwise the file stands and any
           \* entry for the path goes.
           ELSE [fd |-> s.fd, ft |-> s.ft, rec |-> Missing]
    \* environments-58: the reader writes the whole file.
    [] e.event = "write" -> [fd |-> Missing, ft |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes; the file is left as it is.
    [] e.event = "forget" -> [fd |-> s.fd, ft |-> s.ft, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).fd, kept |-> After(s, e).ft, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment.
When(e) == e.event = "install"

\* While a file stands at the path whose bytes are neither the derivation this
\* install would place there nor the bytes the placement record last recorded.
While(s, e) ==
  \/ s.ft # Missing
  \/ /\ s.fd # Missing
     /\ ~(Places(e) /\ s.fd = e.holds)
     /\ s.fd # s.rec

\* The file is left standing with its bytes as they are.
Shall(s, e, f) ==
  /\ f.derived = s.fd
  /\ f.kept = s.ft
  /\ f.other = FALSE
====
