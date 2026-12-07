---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: what stands at specs/packages/kit.md, by its bytes,
\* and the placement record's entry for that path.
\*   derived: the version whose derivation the file's bytes are, or Missing;
\*   kept:    the reader's text the file's bytes are, or Missing;
\*   rec:     the version whose derivation's hash the placement record last
\*            recorded for the path, or Missing where no entry stands.
\* Where no file stands, derived and kept are both Missing.
Start == [derived |-> Missing, kept |-> Missing, rec |-> Missing]

\* Whether this install places a `kit` spec of `acme/kit` at all.
Placing(e) == e.holds # Missing /\ e.providing

\* Every event can happen in any state.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE
    [] e.event = "write" -> TRUE
    [] e.event = "forget" -> TRUE

\* What an install leaves at the path and in the placement record.
InstallAfter(s, e) ==
  \* environments-57, environments-41: a reader's text stands as it is.
  IF s.kept # Missing
  THEN s
  \* environments-41: no file stands; the provided spec is placed and recorded.
  ELSE IF s.derived = Missing
  THEN IF Placing(e)
       THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
       ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
  \* environments-41: a file whose bytes are a release's derivation stands.
  ELSE IF Placing(e)
  THEN
    \* environments-41: bytes equal the derivation: this package's copy, recorded.
    IF s.derived = e.holds
    THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
    \* environments-41: bytes equal the hash last recorded: rewritten by the derivation.
    ELSE IF s.rec = s.derived
    THEN [derived |-> e.holds, kept |-> Missing, rec |-> e.holds]
    \* environments-41, environments-57: this package's copy by its marker line, edited: it stands.
    ELSE s
  ELSE
    \* environments-41: a recorded copy whose package is no longer held, or whose
    \* release no longer provides its spec, leaves while its bytes equal the hash.
    IF s.rec = s.derived
    THEN [derived |-> Missing, kept |-> Missing, rec |-> Missing]
    \* environments-57: otherwise it stands as the project's own.
    ELSE s

After(s, e) ==
  CASE e.event = "install" -> InstallAfter(s, e)
    \* The reader's text becomes the whole file; the record is left as it is.
    [] e.event = "write" -> [derived |-> Missing, kept |-> e.to, rec |-> s.rec]
    \* The placement record goes; the file is left as it is.
    [] e.event = "forget" -> [derived |-> s.derived, kept |-> s.kept, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).derived, kept |-> After(s, e).kept, other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* "when an install runs in the project's environment"
When(e) == e.event = "install"

\* "While a file stands at specs/packages/<pkg>.md whose bytes are neither the
\* derivation an install would place there nor the bytes the placement record
\* last recorded for that path"
FileStands(s) == s.derived # Missing \/ s.kept # Missing
IsWouldPlace(s, e) == Placing(e) /\ s.derived # Missing /\ s.derived = e.holds
IsRecorded(s) == s.derived # Missing /\ s.rec # Missing /\ s.derived = s.rec
While(s, e) == FileStands(s) /\ ~IsWouldPlace(s, e) /\ ~IsRecorded(s)

\* "the package manager shall leave that file standing with its bytes as they are"
Shall(s, e, f) ==
  /\ f.derived = s.derived
  /\ f.kept = s.kept
  /\ f.other = FALSE
====
