---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: what stands at specs/packages/kit.md (`derived`: the
\* version whose derivation its bytes are, or Missing; `kept`: the reader's
\* text it holds, or Missing; both Missing where no file stands), and `rec`:
\* the version whose derivation's bytes the placement record last recorded
\* for that path, or Missing where no record stands for it.
Start == [derived |-> Missing, kept |-> Missing, rec |-> Missing]

\* environments-41: the derivation an install would place there, the
\* release the lock holds where it holds `acme/kit` and provides the spec.
Target(e) == IF e.holds # Missing /\ e.providing THEN e.holds ELSE Missing

\* A file stands at the path.
Stands(s) == s.derived # Missing \/ s.kept # Missing

\* environments-57: a file stands whose bytes are neither the derivation an
\* install would place there nor the bytes the placement record last recorded.
Edited(s, e) ==
  /\ Stands(s)
  /\ ~(Target(e) # Missing /\ s.derived = Target(e))
  /\ ~(s.rec # Missing /\ s.derived = s.rec)

\* Every event can happen in any state.
Legal(s, e) == TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-41, environments-57: an edited file stands.
         IF Edited(s, e)
         THEN s
         \* environments-41: placed (or recognised as this package's copy) and recorded.
         ELSE IF Target(e) # Missing
         THEN [derived |-> Target(e), kept |-> Missing, rec |-> Target(e)]
         \* environments-41: a copy whose package the lock no longer holds, or
         \* whose release no longer provides its spec, leaves.
         ELSE [derived |-> Missing, kept |-> Missing, rec |-> Missing]
    \* The reader's text stands at the path; the record is untouched.
    [] e.event = "write" -> [derived |-> Missing, kept |-> e.to, rec |-> s.rec]
    \* The placement record goes; the file stays as it is.
    [] e.event = "forget" -> [derived |-> s.derived, kept |-> s.kept, rec |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         [derived |-> After(s, e).derived, kept |-> After(s, e).kept]
    [] e.event = "write" -> <<>>
    [] e.event = "forget" -> <<>>

\* environments-57, clause by clause.
\* When an install runs in the project's environment.
When(e) == e.event = "install"

\* While a file stands whose bytes are neither the derivation an install
\* would place there nor the bytes the placement record last recorded.
While(s, e) == Edited(s, e)

\* The core shall leave that file's bytes as they are: nothing placed over
\* it and it not removed.
Shall(s, e, f) == f.derived = s.derived /\ f.kept = s.kept
====
