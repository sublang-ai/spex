---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state, all about specs/packages/kit.md and its entry in the
\* placement record:
\*   kind: "none" where no file stands, "derived" where a release's
\*         derivation stands, "kept" where the reader's own text stands;
\*   ver:  the version whose derivation stands, else Missing;
\*   txt:  the reader's text that stands, else Missing;
\*   rec:  the version the placement record last recorded for the path
\*         (its bytes being that version's derivation), else Missing.
NoFile(r) == [kind |-> "none", ver |-> Missing, txt |-> Missing, rec |-> r]

Start == NoFile(Missing)

\* The install places a spec: the lock holds acme/kit and its release
\* provides a `kit` spec.
Prov(e) == e.holds \in Version /\ e.providing

\* Every event can happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         IF Prov(e)
         THEN
           \* environments-41: no file stands, so the derivation is placed;
           \* the file is the derivation, so it is this package's copy and
           \* recorded as such; or its bytes equal the hash last recorded,
           \* so the derivation rewrites it.
           IF s.kind = "none"
              \/ (s.kind = "derived" /\ (s.ver = e.holds \/ (s.rec \in Version /\ s.ver = s.rec)))
           THEN [kind |-> "derived", ver |-> e.holds, txt |-> Missing, rec |-> e.holds]
           \* environments-41: any other file is this package's copy by the
           \* record or its marker line and stands edited, or blocks the
           \* placement; either way it stands as it is, its entry as it was.
           ELSE s
         ELSE
           \* environments-41: a copy the record names whose package the lock
           \* no longer holds, or whose release no longer provides its spec,
           \* leaves while its bytes equal the hash recorded, and otherwise
           \* stands as the project's own.
           IF s.rec \in Version
           THEN IF s.kind = "derived" /\ s.ver = s.rec
                THEN NoFile(Missing)
                ELSE [s EXCEPT !.rec = Missing]
           \* No record names the file: nothing touches it.
           ELSE s
    \* environments-58: the reader writes the whole file.
    [] e.event = "write" ->
         [kind |-> "kept", ver |-> Missing, txt |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes; the file is left as it is.
    [] e.event = "forget" ->
         [s EXCEPT !.rec = Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).ver, kept |-> After(s, e).txt, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment.
When(e) == e.event = "install"

\* While a file stands at the path whose bytes are neither the derivation
\* this install would place there nor the bytes the placement record last
\* recorded for that path.
While(s, e) ==
  /\ s.kind # "none"
  /\ ~(s.kind = "derived" /\ Prov(e) /\ s.ver = e.holds)
  /\ ~(s.kind = "derived" /\ s.rec \in Version /\ s.ver = s.rec)

\* The package manager shall leave that file standing with its bytes as
\* they are.
Shall(s, e, f) ==
  IF s.kind = "derived"
  THEN f.derived = s.ver /\ f.kept = Missing /\ ~f.other
  ELSE IF s.kind = "kept"
       THEN f.kept = s.txt /\ f.derived = Missing /\ ~f.other
       ELSE FALSE
====
