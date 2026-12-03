---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: what stands at specs/packages/kit.md and what the
\* placement record last recorded for that path.
\*   derived: the version whose derivation the file's bytes are, or Missing.
\*   kept:    the reader's text the file holds, or Missing.
\*   record:  the version whose derivation's bytes the placement record
\*            last recorded for the path, or Missing where none stands.
\* No file stands where derived and kept are both Missing.
Start == [derived |-> Missing, kept |-> Missing, record |-> Missing]

\* The version whose derivation an install would place at the path, or
\* Missing where the lock holds no acme/kit or its release provides no
\* kit spec.
\* environments-41
Target(e) == IF e.holds # Missing /\ e.providing THEN e.holds ELSE Missing

\* Whether a file stands at the path.
Stands(s) == s.derived # Missing \/ s.kept # Missing

\* Whether the file's bytes are neither the derivation an install would
\* place nor the bytes the placement record last recorded. No text of the
\* reader's is a derivation of any release.
\* environments-57
Edited(s, e) ==
  \/ s.kept # Missing
  \/ /\ s.derived # Missing
     /\ s.derived # Target(e)
     /\ s.derived # s.record

\* Every event can happen in any state: an install at any lock, the
\* reader writing at any time, the record going at any time.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-57: an edited file stands; the record is left as it is.
         IF Stands(s) /\ Edited(s, e)
         THEN s
         \* environments-41: the provided spec is placed (or a file equal to
         \* the derivation, or one equal to the recorded bytes, becomes the
         \* derivation), and the record names it.
         ELSE IF Target(e) # Missing
         THEN [derived |-> Target(e), kept |-> Missing, record |-> Target(e)]
         \* environments-41: an unedited copy leaves when the lock no longer
         \* holds its package or its release no longer provides its spec.
         ELSE [derived |-> Missing, kept |-> Missing, record |-> Missing]
    [] e.event = "write" ->
         [derived |-> Missing, kept |-> e.to, record |-> s.record]
    [] e.event = "forget" ->
         [derived |-> s.derived, kept |-> s.kept, record |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).derived, kept |-> After(s, e).kept]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at the path whose bytes are neither the derivation
\* an install would place there nor the bytes the record last recorded,
While(s, e) == Stands(s) /\ Edited(s, e)

\* the core shall leave that file's bytes as they are: nothing placed over
\* it and not removed.
Shall(s, e, f) == f.derived = s.derived /\ f.kept = s.kept
====
