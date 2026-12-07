---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* A translation of environments-57 (the rule) and environments-58 (the guard
\* item), with the model drawn from environments-41.
EXTENDS Declaration

\* The model's state, for the one path specs/packages/kit.md:
\* `derived`: the version whose derivation the file's bytes are, or Missing;
\* `kept`: the reader's text the file's bytes are, or Missing;
\* (both Missing where no file stands there)
\* `rec`: the version the placement record last recorded for the path, whose
\* derivation's SHA-256 it holds, or Missing where it records nothing.
\* environments-41: nothing is placed and nothing recorded before an install.
Start == [derived |-> Missing, kept |-> Missing, rec |-> Missing]

\* Whether a file stands at the path.
HasFile(s) == s.derived # Missing \/ s.kept # Missing

\* environments-41: the install places a `kit` spec only where the lock holds
\* `acme/kit` and the release it holds provides the spec.
Placing(e) == e.holds \in Version /\ e.providing

\* environments-41: the file's bytes equal the derivation this install would place.
IsDerivation(s, e) == Placing(e) /\ s.derived = e.holds

\* environments-41: the file's bytes equal the hash the placement record last
\* recorded, which is that of the recorded version's derivation.
IsRecorded(s) == s.rec \in Version /\ s.derived = s.rec

\* The file the install places from the version the lock holds, now recorded.
Placed(e) == [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]

\* Installs, writes and forgetting the record can each happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         IF Placing(e)
         THEN
           \* environments-41: no file stands, so the derivation is placed and recorded.
           IF ~HasFile(s) THEN Placed(e)
           \* environments-41: bytes equal to the derivation are this package's
           \* copy, recorded as such with or without an earlier record.
           ELSE IF IsDerivation(s, e) THEN Placed(e)
           \* environments-41: bytes equal to the hash last recorded are rewritten
           \* by the derivation.
           ELSE IF IsRecorded(s) THEN Placed(e)
           \* environments-41, environments-57: any other file stands, edited
           \* (a copy by the record or its marker line) or blocking (the
           \* reader's own); the record is kept as it was.
           ELSE s
         ELSE
           \* environments-41: a recorded copy whose package the lock no longer
           \* holds, or whose release no longer provides its spec, leaves while
           \* its bytes equal the hash recorded.
           IF IsRecorded(s) THEN [derived |-> Missing, kept |-> Missing, rec |-> Missing]
           \* environments-41, environments-57: otherwise it stands as the
           \* project's own; with no file, nothing happens.
           ELSE s
    \* environments-58: the reader writes the whole file; the record stays.
    [] e.event = "write" -> [derived |-> Missing, kept |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes; the file is left as it is.
    [] e.event = "forget" -> [derived |-> s.derived, kept |-> s.kept, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).derived, kept |-> After(s, e).kept, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at specs/packages/kit.md whose bytes are neither the
\* derivation this install would place there nor the bytes the placement record
\* last recorded for that path,
While(s, e) ==
  /\ HasFile(s)
  /\ ~IsDerivation(s, e)
  /\ ~IsRecorded(s)

\* the package manager shall leave that file standing with its bytes as they are.
Shall(s, e, f) ==
  /\ f.derived = s.derived
  /\ f.kept = s.kept
  /\ f.other = FALSE
====
