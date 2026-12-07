---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* What stands at specs/packages/kit.md: `d` the version whose derivation
\* the bytes are, `t` the reader's text they are; both Missing where no
\* file stands. The placement record for the path: the version whose
\* derivation it last recorded as written, or Missing.
NoFile == [d |-> Missing, t |-> Missing]

Start == [file |-> NoFile, rec |-> Missing]

\* environments-41: the derivation an install would place, from the release
\* the lock holds where that release provides a `kit` spec; else none.
Derivation(e) ==
  IF e.holds # Missing /\ e.providing THEN e.holds ELSE Missing

\* Every event can happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         LET D == Derivation(e)
             F == s.file
             R == s.rec
         IN IF D # Missing
            THEN
              \* environments-41: no file stands; the spec is placed and recorded.
              IF F.d = Missing /\ F.t = Missing
              THEN [file |-> [d |-> D, t |-> Missing], rec |-> D]
              \* environments-41: bytes equal the derivation; recorded as this package's copy.
              ELSE IF F.d = D
              THEN [file |-> F, rec |-> D]
              \* environments-41: bytes equal the hash last recorded; rewritten by the derivation.
              ELSE IF F.d # Missing /\ F.d = R
              THEN [file |-> [d |-> D, t |-> Missing], rec |-> D]
              \* environments-41, environments-57: any other file stands as it is.
              ELSE s
            ELSE
              \* environments-41: a recorded copy whose package or spec is gone leaves
              \* while its bytes equal the hash recorded.
              IF F.d # Missing /\ F.d = R
              THEN [file |-> NoFile, rec |-> Missing]
              \* environments-41, environments-57: otherwise it stands as the project's own.
              ELSE IF F.t # Missing
              THEN [file |-> F, rec |-> Missing]
              ELSE s
    \* environments-58: the reader writes the whole file.
    [] e.event = "write" -> [file |-> [d |-> Missing, t |-> e.to], rec |-> s.rec]
    \* environments-58: the placement record goes; the file is left as it is.
    [] e.event = "forget" -> [file |-> s.file, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).file.d, kept |-> After(s, e).file.t, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment.
When(e) == e.event = "install"

\* While a file stands at the path whose bytes are neither the derivation an
\* install would place there nor the bytes the placement record last recorded.
While(s, e) ==
  LET F == s.file
      D == Derivation(e)
  IN /\ (F.d # Missing \/ F.t # Missing)
     /\ ~(F.d # Missing /\ D # Missing /\ F.d = D)
     /\ ~(F.d # Missing /\ s.rec # Missing /\ F.d = s.rec)

\* The package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) ==
  IF s.file.t # Missing
  THEN f.kept = s.file.t /\ f.derived = Missing /\ f.other = FALSE
  ELSE f.derived = s.file.d /\ f.kept = Missing /\ f.other = FALSE
====
