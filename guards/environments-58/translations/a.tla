---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: what stands at specs/packages/kit.md and what the
\* placement record last recorded for that path.
\*   d   : the version whose derivation the file's bytes are, or Missing
\*   k   : the reader's text the file's bytes are, or Missing
\*   rec : the version whose derivation the placement record last recorded
\*         for the path, or Missing where no record stands
\* No file stands where d and k are both Missing.
Start == [d |-> Missing, k |-> Missing, rec |-> Missing]

FileStands(s) == s.d # Missing \/ s.k # Missing

\* The install's release provides a `kit` spec: the lock holds acme/kit and
\* its release provides the spec.
Provides(e) == e.holds # Missing /\ e.providing

\* The file's bytes are the derivation this install would place there.
IsDerivation(s, e) == Provides(e) /\ s.k = Missing /\ s.d # Missing /\ s.d = e.holds

\* The file's bytes are the bytes the placement record last recorded.
IsRecorded(s) == s.k = Missing /\ s.d # Missing /\ s.rec # Missing /\ s.d = s.rec

\* Every event can happen in every state.
Legal(s, e) == TRUE

InstallAfter(s, e) ==
  IF Provides(e)
  THEN
    \* environments-41: no file stands; the spec is placed and recorded.
    IF ~FileStands(s)
    THEN [d |-> e.holds, k |-> Missing, rec |-> e.holds]
    \* environments-41: bytes equal the derivation: this package's copy, recorded.
    ELSE IF IsDerivation(s, e)
    THEN [d |-> e.holds, k |-> Missing, rec |-> e.holds]
    \* environments-41: bytes equal the hash last recorded: rewritten by the derivation.
    ELSE IF IsRecorded(s)
    THEN [d |-> e.holds, k |-> Missing, rec |-> e.holds]
    \* environments-41, environments-57: any other file is edited, or blocks the placement, and stands.
    ELSE s
  ELSE
    \* environments-41: a copy the record names whose package or spec is gone leaves while its bytes equal the hash recorded.
    IF IsRecorded(s)
    THEN [d |-> Missing, k |-> Missing, rec |-> Missing]
    \* environments-41, environments-57: otherwise it stands as the project's own.
    ELSE s

After(s, e) ==
  CASE e.event = "install" -> InstallAfter(s, e)
    [] e.event = "write" -> [d |-> Missing, k |-> e.to, rec |-> s.rec]
    [] e.event = "forget" -> [d |-> s.d, k |-> s.k, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).d, kept |-> After(s, e).k, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at the path whose bytes are neither the derivation an
\* install would place there nor the bytes the placement record last recorded,
While(s, e) == FileStands(s) /\ ~IsDerivation(s, e) /\ ~IsRecorded(s)

\* the package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) ==
  IF s.k # Missing
  THEN f.kept = s.k /\ f.derived = Missing /\ f.other = FALSE
  ELSE f.derived = s.d /\ f.kept = Missing /\ f.other = FALSE
====
