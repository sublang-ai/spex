---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state:
\*   fv  - the version whose derivation stands at specs/packages/kit.md, or Missing;
\*   ft  - the reader's text that stands there, or Missing;
\*   rec - the version whose derivation's bytes the placement record last
\*         recorded for that path, or Missing where no record stands.
\* At most one of fv and ft is not Missing; both Missing: no file stands.
Start == [fv |-> Missing, ft |-> Missing, rec |-> Missing]

\* Whether the install's release provides a `kit` spec at all.
Provides(e) == e.holds # Missing /\ e.providing

\* Whether a file stands at the path.
Stands(s) == s.fv # Missing \/ s.ft # Missing

\* Whether the file's bytes are the derivation this install would place there.
IsDerivation(s, e) == Provides(e) /\ s.fv # Missing /\ s.fv = e.holds

\* Whether the file's bytes are the bytes the placement record last recorded.
IsRecorded(s) == s.fv # Missing /\ s.rec # Missing /\ s.fv = s.rec

\* Every event can happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-41: no file stands; a provided spec is placed and recorded.
         IF ~Stands(s)
         THEN IF Provides(e)
              THEN [fv |-> e.holds, ft |-> Missing, rec |-> e.holds]
              ELSE s
         \* environments-41: bytes equal the derivation: this package's copy, recorded.
         ELSE IF IsDerivation(s, e)
         THEN [fv |-> s.fv, ft |-> Missing, rec |-> e.holds]
         \* environments-41: bytes equal the recorded hash: rewritten, or the copy leaves.
         ELSE IF IsRecorded(s)
         THEN IF Provides(e)
              THEN [fv |-> e.holds, ft |-> Missing, rec |-> e.holds]
              ELSE [fv |-> Missing, ft |-> Missing, rec |-> Missing]
         \* environments-41, environments-57: any other file is edited or blocks, and stands.
         ELSE s
    \* environments-58: the reader's text is the file's bytes afterwards.
    [] e.event = "write" -> [fv |-> Missing, ft |-> e.to, rec |-> s.rec]
    \* environments-58: the placement record goes; the file is left as it is.
    [] e.event = "forget" -> [fv |-> s.fv, ft |-> s.ft, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).fv, kept |-> After(s, e).ft]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment.
When(e) == e.event = "install"

\* While a file stands at the path whose bytes are neither the derivation an
\* install would place there nor the bytes the placement record last recorded.
While(s, e) == Stands(s) /\ ~IsDerivation(s, e) /\ ~IsRecorded(s)

\* The package manager shall leave that file's bytes as they are: nothing placed
\* over it and it not removed.
Shall(s, e, f) == f.derived = s.fv /\ f.kept = s.ft
====
