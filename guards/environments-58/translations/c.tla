---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* What stands at specs/packages/kit.md: the version whose derivation the
\* file's bytes are, or the reader's text it holds; both Missing where no
\* file stands there, and at most one not Missing.
NoFile == [derived |-> Missing, kept |-> Missing]
Placed(v) == [derived |-> v, kept |-> Missing]
Written(t) == [derived |-> Missing, kept |-> t]

\* A file stands at the path.
Stands(file) == file.derived \in Version \/ file.kept \in Text

\* The file's bytes are the derivation of version v's release.
IsDerivationOf(file, v) == v \in Version /\ file.derived = v

\* environments-41: the derivation an install would place at the path, as
\* the version of the release it comes from, or Missing where the lock
\* holds no `acme/kit` or its release provides no `kit` spec.
Derivation(e) ==
  IF e.holds \in Version /\ e.providing THEN e.holds ELSE Missing

\* The model's state: the file at the path, and the version whose derived
\* bytes the placement record last recorded for the path, or Missing.
Start == [file |-> NoFile, record |-> Missing]

\* Every event can happen in every state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         LET d == Derivation(e) IN
         CASE ~Stands(s.file) ->
                \* environments-41: each provided spec is placed and recorded.
                IF d \in Version
                THEN [file |-> Placed(d), record |-> d]
                ELSE s
           \* environments-41: bytes equal to the derivation are this
           \* package's copy, recorded as such with or without a record.
           [] IsDerivationOf(s.file, d) ->
                [file |-> s.file, record |-> d]
           \* environments-41: bytes equal to the hash last recorded are
           \* rewritten by the derivation; with no derivation (package not
           \* held, or its release provides no spec) the untouched copy leaves.
           [] IsDerivationOf(s.file, s.record) ->
                IF d \in Version
                THEN [file |-> Placed(d), record |-> d]
                ELSE [file |-> NoFile, record |-> Missing]
           \* environments-41, environments-57: any other file is edited, or
           \* the reader's own, and stands.
           [] OTHER -> s
    \* The reader's text becomes the file's bytes; the record is untouched.
    [] e.event = "write" -> [file |-> Written(e.to), record |-> s.record]
    \* The placement record goes, as in a fresh clone; the file stays.
    [] e.event = "forget" -> [file |-> s.file, record |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).file.derived, kept |-> After(s, e).file.kept]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment,
When(e) == e.event = "install"

\* while a file stands at the path whose bytes are neither the derivation
\* an install would place there nor the bytes the placement record last
\* recorded for that path,
While(s, e) ==
  /\ Stands(s.file)
  /\ ~IsDerivationOf(s.file, Derivation(e))
  /\ ~IsDerivationOf(s.file, s.record)

\* the core shall leave that file's bytes as they are: nothing placed over
\* it and it not removed.
Shall(s, e, f) == f.derived = s.file.derived /\ f.kept = s.file.kept
====
