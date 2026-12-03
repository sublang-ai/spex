---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: what stands at specs/packages/kit.md (`derived`: the
\* version whose derivation the file's bytes are; `kept`: the reader's text
\* the file holds; both Missing where no file stands), and `record`: the
\* version whose derivation's bytes the placement record last recorded for
\* that path, or Missing where the record holds no entry for it.
Start == [derived |-> Missing, kept |-> Missing, record |-> Missing]

\* The version whose derivation an install would place at the path: the
\* version the lock holds, where its release provides a `kit` spec.
Target(e) ==
  IF e.holds # Missing /\ e.providing THEN e.holds ELSE Missing

Stands(s) == s.derived # Missing \/ s.kept # Missing

\* The file's bytes are the derivation an install would place there.
IsDerivation(s, e) ==
  Target(e) # Missing /\ s.derived = Target(e)

\* The file's bytes are the bytes the placement record last recorded.
IsRecorded(s) ==
  s.record # Missing /\ s.derived = s.record

\* Every event can happen in every state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-41: no file stands; the provided spec is placed and recorded.
         IF ~Stands(s)
         THEN IF Target(e) # Missing
              THEN [derived |-> Target(e), kept |-> Missing, record |-> Target(e)]
              ELSE s
         \* environments-41: bytes equal the derivation: this package's copy, recorded as such.
         ELSE IF IsDerivation(s, e)
         THEN [derived |-> Target(e), kept |-> Missing, record |-> Target(e)]
         \* environments-41: bytes equal the hash last recorded: rewritten by the
         \* derivation, or, where nothing is provided any more, the copy leaves.
         ELSE IF IsRecorded(s)
         THEN IF Target(e) # Missing
              THEN [derived |-> Target(e), kept |-> Missing, record |-> Target(e)]
              ELSE [derived |-> Missing, kept |-> Missing, record |-> Missing]
         \* environments-41, environments-57: any other file is edited and stands.
         ELSE s
    \* environments-58: the reader's write leaves the reader's text at the path.
    [] e.event = "write" ->
         [derived |-> Missing, kept |-> e.to, record |-> s.record]
    \* environments-58: the placement record goes; the file is left as it is.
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

\* while a file stands at the path whose bytes are neither the derivation an
\* install would place there nor the bytes the placement record last recorded,
While(s, e) ==
  Stands(s) /\ ~IsDerivation(s, e) /\ ~IsRecorded(s)

\* the core shall leave that file's bytes as they are: nothing placed over it,
\* and it is not removed.
Shall(s, e, f) ==
  f.derived = s.derived /\ f.kept = s.kept
====
