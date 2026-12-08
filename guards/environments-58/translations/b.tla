---- MODULE b ----
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* SPDX-License-Identifier: Apache-2.0
EXTENDS Declaration

\* environments-41: Missing here denotes an empty path.
ReleaseFile(v) == [derived |-> v, kept |-> Missing, other |-> FALSE]
EmptyFile == ReleaseFile(Missing)

\* environments-58: the starting project has no file or saved hash.
Start == [file |-> EmptyFile, hashMatches |-> FALSE]

\* environments-58: an install, a reader write and a record loss can occur at any step.
Legal(s, e) == TRUE

Desired(e) ==
  \* environments-41: the locked release provides the derivation.
  IF e.providing THEN ReleaseFile(e.holds)
  \* environments-41: no derivation is placed.
  ELSE EmptyFile

Install(s, e) ==
  LET target == Desired(e)
  IN
    \* environments-41: place at an empty path, adopt identical bytes,
    \* or replace or remove bytes that match the recorded hash.
    IF s.file = EmptyFile \/ s.file = target \/ s.hashMatches
    THEN [file |-> target, hashMatches |-> target # EmptyFile]
    \* environments-57: every other file keeps its bytes.
    ELSE s

After(s, e) ==
  \* environments-41, environments-57
  CASE e.event = "install" -> Install(s, e)
    \* environments-58: reader bytes differ from every release's derivation.
    [] e.event = "write" ->
         [file |-> [derived |-> Missing, kept |-> e.to, other |-> FALSE],
          hashMatches |-> FALSE]
    \* environments-58: losing the record preserves the committed file.
    [] e.event = "forget" -> [s EXCEPT !.hashMatches = FALSE]

Effect(s, e) ==
  \* environments-58: the install reports exactly the file at the path.
  IF e.event = "install" THEN Install(s, e).file
  \* environments-58: writes and record loss have no effect fields.
  ELSE <<>>

\* environments-57: when an install runs in the project.
When(e) == e.event = "install"

\* environments-57: a file stands, differs from the current derivation
\* and does not match the hash last saved for the path.
While(s, e) == s.file # EmptyFile /\ s.file # Desired(e) /\ ~s.hashMatches

\* environments-57: all the reported bytes must describe the same file.
Shall(s, e, f) == f = s.file
====
