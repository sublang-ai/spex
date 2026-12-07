---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: the package whose copy stands at
\* specs/packages/kit.md, or Missing where none stands.
Start == Missing

\* The packages an install takes into account for the path: those the lock
\* holds whose release provides a `kit` spec. A package listed as providing
\* but not selected changes nothing.
Candidates(e) == e.selected \cap e.providing

\* Every install can happen in any state.
Legal(s, e) == TRUE

\* environments-41: a standing copy whose package the lock no longer holds,
\* or whose release no longer provides its spec, leaves (its bytes are
\* those recorded: no event edits it); a standing copy still selected and
\* provided stays (environments-55); where no copy of theirs stands, the
\* first candidate by <org> is placed.
NewStanding(s, e) ==
  IF s # Missing /\ s \in Candidates(e)
  THEN s
  ELSE IF Candidates(e) = {}
       THEN Missing
       ELSE PackageFirst(Candidates(e))

After(s, e) == NewStanding(s, e)

\* environments-41 and environments-55: every other candidate is reported
\* blocked at the path; with no candidate, none is.
Effect(s, e) ==
  [standing |-> NewStanding(s, e),
   blocked  |-> IF NewStanding(s, e) = Missing
                THEN {}
                ELSE Candidates(e) \ {NewStanding(s, e)}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment.
When(e) == e.event = "install"

\* While a package's copy stands at the path, with that package still
\* selected and its release still providing the spec (no other file of the
\* name stands under specs/, so none blocks the placement).
While(s, e) ==
  /\ s # Missing
  /\ s \in e.selected
  /\ s \in e.providing

\* The copy stays in place as that package's, and exactly the other selected
\* packages whose releases provide a `kit` spec are reported blocked.
Shall(s, e, f) ==
  /\ f.standing = s
  /\ f.blocked = (e.selected \cap e.providing) \ {s}
====
