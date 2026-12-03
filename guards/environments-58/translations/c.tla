---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state:
\*   derived - the version whose derivation the file at specs/packages/kit.md holds, or Missing;
\*   kept    - the reader's text the file holds, or Missing;
\*   rec     - the version whose placed bytes the placement record last recorded for the path, or Missing.
\* No file stands at the path where both derived and kept are Missing.
Start == [derived |-> Missing, kept |-> Missing, rec |-> Missing]

\* The version whose derivation an install places at the path: the version the
\* lock holds, where its release provides a `kit` spec; else Missing.
\* environments-41
Target(e) == IF e.holds # Missing /\ e.providing THEN e.holds ELSE Missing

FileStands(s) == s.derived # Missing \/ s.kept # Missing

\* The file's bytes are the derivation of version v (v not Missing).
IsDeriv(s, v) == v # Missing /\ s.derived = v

\* Every event can happen in every state.
Legal(s, e) == TRUE

InstallAfter(s, e) ==
  LET t == Target(e) IN
  IF FileStands(s)
  THEN
    \* environments-41: bytes equal to the derivation are this package's copy, recorded as such
    IF IsDeriv(s, t)
    THEN [derived |-> t, kept |-> Missing, rec |-> t]
    \* environments-41: bytes equal to the hash last recorded are rewritten by the derivation,
    \* or leave where the lock no longer holds the package or its release provides no spec
    ELSE IF IsDeriv(s, s.rec)
    THEN IF t # Missing
         THEN [derived |-> t, kept |-> Missing, rec |-> t]
         ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
    \* environments-41, environments-57: any other file is edited and stands; the record is left as it was
    ELSE s
  ELSE
    \* environments-41: no file stands, so the provided spec is placed and recorded
    IF t # Missing
    THEN [derived |-> t, kept |-> Missing, rec |-> t]
    ELSE s

After(s, e) ==
  CASE e.event = "install" -> InstallAfter(s, e)
    \* environments-58: the reader's write leaves the file holding the reader's text
    [] e.event = "write" -> [derived |-> Missing, kept |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes, as in a fresh clone; the file is left as it is
    [] e.event = "forget" -> [derived |-> s.derived, kept |-> s.kept, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).derived, kept |-> After(s, e).kept]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at the path whose bytes are neither the derivation this install
\* would place there nor the bytes the placement record last recorded for that path,
While(s, e) ==
  FileStands(s) /\ ~IsDeriv(s, Target(e)) /\ ~IsDeriv(s, s.rec)

\* the core shall leave that file's bytes as they are: nothing placed over it, not removed.
Shall(s, e, f) == f.derived = s.derived /\ f.kept = s.kept
====
