---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: what stands at specs/packages/kit.md and what the
\* placement record last recorded for that path.
\*   derived: the version whose derivation the file's bytes are, or Missing;
\*   kept:    the reader's text the file holds, or Missing;
\*            both Missing where no file stands, at most one not Missing;
\*   rec:     the version whose derivation's bytes the placement record last
\*            recorded for the path, or Missing where no record stands.
Start == [derived |-> Missing, kept |-> Missing, rec |-> Missing]

\* Whether a file stands at the path in state s.
Stands(s) == s.derived # Missing \/ s.kept # Missing

\* environments-41: the version whose derivation an install would place at
\* the path: the version the lock holds, where its release provides a `kit`
\* spec; Missing where the lock holds no such package or its release
\* provides none.
Target(e) == IF e.holds # Missing /\ e.providing THEN e.holds ELSE Missing

\* environments-41: the file is this package's copy, either the derivation
\* the install would place or the bytes the record last recorded.
IsDerivation(s, e) == s.derived # Missing /\ s.derived = Target(e)
IsRecorded(s) == s.derived # Missing /\ s.derived = s.rec

\* Every event can happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-41: no file stands: the provided spec is placed and
         \* recorded; with none provided, nothing is placed.
         IF ~Stands(s)
         THEN IF Target(e) # Missing
              THEN [derived |-> Target(e), kept |-> Missing, rec |-> Target(e)]
              ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
         \* environments-41: bytes equal to the derivation are this
         \* package's copy, recorded as such with or without an earlier record.
         ELSE IF IsDerivation(s, e)
         THEN [derived |-> s.derived, kept |-> Missing, rec |-> Target(e)]
         \* environments-41: bytes equal to the recorded hash are rewritten by
         \* the derivation, or leave where the lock no longer holds the package
         \* or its release no longer provides the spec.
         ELSE IF IsRecorded(s)
         THEN IF Target(e) # Missing
              THEN [derived |-> Target(e), kept |-> Missing, rec |-> Target(e)]
              ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
         \* environments-41, environments-57: any other file is edited and
         \* stands; the record is left as it was.
         ELSE s
    \* The reader writes their own text at the path.
    [] e.event = "write" ->
         [derived |-> Missing, kept |-> e.to, rec |-> s.rec]
    \* The placement record goes; the file is left as it is.
    [] e.event = "forget" ->
         [derived |-> s.derived, kept |-> s.kept, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).derived, kept |-> After(s, e).kept]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at the path whose bytes are neither the derivation an
\* install would place there nor the bytes the placement record last recorded,
While(s, e) == Stands(s) /\ ~IsDerivation(s, e) /\ ~IsRecorded(s)

\* the core shall leave that file's bytes as they are: nothing placed over
\* it, and not removed.
Shall(s, e, f) == f.derived = s.derived /\ f.kept = s.kept
====
