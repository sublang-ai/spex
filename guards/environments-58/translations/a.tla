---- MODULE a ----
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* SPDX-License-Identifier: Apache-2.0
EXTENDS Declaration

\* environments-41, environments-58: a path with no file and no saved hash.
Start == [derived |-> Missing, kept |-> Missing, saved |-> Missing]

\* environments-58: the reader may write or forget the record between any installs.
Legal(s, e) == TRUE

\* environments-41: a selected release supplies a derivation only if it provides the spec.
Target(e) == IF e.providing THEN e.holds ELSE Missing

\* environments-41: identify each recorded digest by the derivation that was written.
Matches(s, version) == s.derived # Missing /\ s.derived = version

Install(s, target) ==
  \* environments-41: retire the record if the lock or release omits the spec.
  IF target = Missing
     \* environments-41, environments-57: remove only the unchanged recorded copy.
  THEN IF Matches(s, s.saved) THEN Start ELSE [s EXCEPT !.saved = Missing]
     \* environments-41: place at an empty path, adopt matching bytes, or update a recorded copy.
  ELSE IF (s.derived = Missing /\ s.kept = Missing) \/ Matches(s, target) \/ Matches(s, s.saved)
       THEN [derived |-> target, kept |-> Missing, saved |-> target]
       \* environments-41, environments-57: a differing file stands and keeps any entry.
       ELSE s

After(s, e) ==
  \* environments-41, environments-58
  CASE e.event = "install" -> Install(s, Target(e))
    \* environments-58: the reader writes the whole file without changing the record.
    [] e.event = "write" -> [s EXCEPT !.derived = Missing, !.kept = e.to]
    \* environments-58: losing the record leaves the file alone.
    [] e.event = "forget" -> [s EXCEPT !.saved = Missing]

Effect(s, e) ==
  \* environments-58: report exactly which bytes stand after the install.
  IF e.event = "install"
  THEN LET result == After(s, e)
       IN [derived |-> result.derived, kept |-> result.kept, other |-> FALSE]
  \* environments-58: writes and losses of the record have no reported fields.
  ELSE <<>>

\* environments-57: when an install runs in the project's environment.
When(e) == e.event = "install"

\* environments-57: a file stands, differs from the derivation and lacks a matching saved hash.
While(s, e) ==
  /\ (s.derived # Missing \/ s.kept # Missing)
  /\ ~Matches(s, Target(e))
  /\ ~Matches(s, s.saved)

\* environments-57: the complete effect must describe the very same file.
Shall(s, e, f) ==
  /\ f.derived = s.derived
  /\ f.kept = s.kept
  /\ ~f.other
====
