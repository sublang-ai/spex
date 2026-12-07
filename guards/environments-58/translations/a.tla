---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* What stands at specs/packages/kit.md, by its bytes: the version whose
\* derivation they are, or the reader's text they are; both Missing where
\* no file stands. The model never makes bytes that are neither.
NoFile == [derived |-> Missing, kept |-> Missing]
Derived(v) == [derived |-> v, kept |-> Missing]
Own(t) == [derived |-> Missing, kept |-> t]

\* Whether this install's lock holds acme/kit and its release provides a
\* kit spec, so that the install has a derivation to place there.
Places(e) == e.holds # Missing /\ e.providing

\* The model's state: the file at the path, and the placement record's
\* entry for that path, as the version whose derivation's hash it
\* recorded, or Missing where the record holds no entry for it.
Start == [file |-> NoFile, rec |-> Missing]

\* Every event can happen in any state.
Legal(s, e) == TRUE

\* Whether the file's bytes are those the placement record last recorded.
AsRecorded(s) == s.rec # Missing /\ s.file = Derived(s.rec)

After(s, e) ==
  CASE e.event = "install" ->
         IF Places(e)
         THEN
           \* environments-41: no file stands, so the derivation is placed and recorded.
           IF s.file = NoFile
           THEN [file |-> Derived(e.holds), rec |-> e.holds]
           \* environments-41: bytes equal to the derivation are recorded as this package's copy.
           ELSE IF s.file = Derived(e.holds)
           THEN [file |-> s.file, rec |-> e.holds]
           \* environments-41: bytes equal to the recorded hash are rewritten by the derivation.
           ELSE IF AsRecorded(s)
           THEN [file |-> Derived(e.holds), rec |-> e.holds]
           \* environments-41, environments-57: an edited copy, or a file that
           \* blocks the placement, stands with its entry kept as it was.
           ELSE s
         ELSE
           \* environments-41: the recorded copy of a package no longer selected,
           \* or whose release no longer provides the spec, leaves while its bytes
           \* equal the recorded hash, and otherwise stands; its entry goes.
           IF s.rec = Missing
           THEN s
           ELSE IF AsRecorded(s)
           THEN [file |-> NoFile, rec |-> Missing]
           ELSE [file |-> s.file, rec |-> Missing]
    \* environments-58: the reader writes the whole file.
    [] e.event = "write" -> [file |-> Own(e.to), rec |-> s.rec]
    \* environments-58: the placement record goes, the file left as it is.
    [] e.event = "forget" -> [file |-> s.file, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).file.derived,
          kept |-> After(s, e).file.kept,
          other |-> FALSE]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57: when an install runs in the project's environment,
When(e) == e.event = "install"

\* environments-57: while a file stands at the path whose bytes are neither
\* the derivation this install would place there nor the bytes the
\* placement record last recorded for that path,
While(s, e) ==
  /\ s.file # NoFile
  /\ ~(Places(e) /\ s.file = Derived(e.holds))
  /\ ~AsRecorded(s)

\* environments-57: the package manager shall leave that file standing with
\* its bytes as they are.
Shall(s, e, f) ==
  /\ f.derived = s.file.derived
  /\ f.kept = s.file.kept
  /\ f.other = FALSE
====
