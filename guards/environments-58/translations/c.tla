---- MODULE c ----
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* SPDX-License-Identifier: Apache-2.0
EXTENDS Declaration

\* environments-58: the two optional fields distinguish release and reader bytes.
FileBytes(v, t) == [derived |-> v, kept |-> t, other |-> FALSE]

\* environments-58: before the first install or write, the path and record are empty.
Start == [file |-> FileBytes(Missing, Missing), recorded |-> Missing]

\* environments-58: each declared event is possible after any prefix.
Legal(s, e) == TRUE

\* environments-41: a derivation is available only for a selected provider.
Provides(e) == e.holds # Missing /\ e.providing

\* environments-41: the saved hash identifies the release bytes last recorded.
MatchesRecord(s) == s.recorded # Missing /\ s.file.derived = s.recorded

InstallState(s, e) ==
  \* environments-41: a selected release provides the spec.
  IF Provides(e)
  THEN
    \* environments-41: place into an empty path, adopt exact bytes, or replace a recorded copy.
    IF s.file = Start.file \/ s.file.derived = e.holds \/ MatchesRecord(s)
    THEN [file |-> FileBytes(e.holds, Missing), recorded |-> e.holds]
    \* environments-41, environments-57: the standing file and previous entry survive.
    ELSE s
  \* environments-41: a removed package or dropped spec takes its untouched copy.
  ELSE IF MatchesRecord(s)
       THEN Start
       \* environments-41, environments-57: remove the entry and leave the file as it stands.
       ELSE [s EXCEPT !.recorded = Missing]

After(s, e) ==
  \* environments-41, environments-57: install into the project.
  CASE e.event = "install" -> InstallState(s, e)
    \* environments-58: writing changes the whole file and leaves the record alone.
    [] e.event = "write" -> [s EXCEPT !.file = FileBytes(Missing, e.to)]
    \* environments-58: losing the record leaves the path alone.
    [] e.event = "forget" -> [s EXCEPT !.recorded = Missing]

Effect(s, e) ==
  \* environments-58: report what stands at the path after an install.
  IF e.event = "install" THEN InstallState(s, e).file
  \* environments-58: neither a write nor a forget has an effect field.
  ELSE <<>>

\* environments-57: an install runs in the project.
When(e) == e.event = "install"

\* environments-57: a file stands and matches neither this derivation nor the recorded hash.
While(s, e) ==
  /\ s.file # Start.file
  /\ ~(Provides(e) /\ s.file.derived = e.holds)
  /\ ~MatchesRecord(s)

\* environments-57: every byte of the same file must still stand at the path.
Shall(s, e, f) == f = s.file
====
