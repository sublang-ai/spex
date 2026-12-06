---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state:
\*   derived - the version whose derivation the file at specs/packages/kit.md
\*             holds, or Missing;
\*   kept    - the reader's text the file holds, or Missing;
\*   rec     - the version whose derivation's bytes the placement record last
\*             recorded for that path, or Missing where no record stands.
\* No file stands where both derived and kept are Missing.
Start == [derived |-> Missing, kept |-> Missing, rec |-> Missing]

\* Whether a file stands at the path in state s.
Stands(s) == s.derived # Missing \/ s.kept # Missing

\* Whether the install e would place a derivation at the path: the lock holds
\* acme/kit and its release provides a kit spec.
Places(e) == e.holds # Missing /\ e.providing = TRUE

\* environments-41: the file's bytes are the derivation the install e places.
IsDerivation(s, e) == Places(e) /\ s.derived # Missing /\ s.derived = e.holds

\* environments-41: the file's bytes are those the placement record last recorded.
IsRecorded(s) == s.rec # Missing /\ s.derived # Missing /\ s.derived = s.rec

\* Every event can happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         IF ~Stands(s)
         THEN
           \* environments-41: a provided spec is placed and recorded.
           IF Places(e)
           THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
           ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
         \* environments-41: a file equal to the derivation is this package's
         \* copy, recorded as such with or without an earlier record.
         ELSE IF IsDerivation(s, e)
         THEN [derived |-> s.derived, kept |-> Missing, rec |-> e.holds]
         \* environments-41: a file equal to the recorded bytes is rewritten
         \* by the derivation, or leaves with its package or its spec.
         ELSE IF IsRecorded(s)
         THEN IF Places(e)
              THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
              ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
         \* environments-57: any other file stands as it is.
         ELSE s
    \* environments-58: the reader's text replaces what the file held.
    [] e.event = "write" -> [derived |-> Missing, kept |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes; the file is left as it is.
    [] e.event = "forget" -> [derived |-> s.derived, kept |-> s.kept, rec |-> Missing]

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

\* the package manager shall leave that file's bytes as they are.
Shall(s, e, f) == f.derived = s.derived /\ f.kept = s.kept
====
