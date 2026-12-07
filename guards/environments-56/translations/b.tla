---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or
\* Missing where none stands. No other file of that name stands under
\* specs/ (environments-56), so no file ever blocks the placement.
Start == [standing |-> Missing]

\* The packages that claim the path at an install: those the lock holds
\* whose release provides a `kit` spec. Listing a package that is not
\* selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* environments-41: a standing copy whose package the lock no longer holds,
\* or whose release no longer provides its spec, leaves (its bytes are the
\* ones recorded, as nothing here edits them); otherwise it keeps the path.
Keeps(s, e) == s.standing # Missing /\ s.standing \in Claimants(e)

\* An install can run in any state.
Legal(s, e) == TRUE

After(s, e) ==
  \* environments-55: the standing copy stays as its package's.
  IF Keeps(s, e)
  THEN [standing |-> s.standing]
  \* environments-41: with no copy of theirs standing, the first by <org>
  \* is placed; with none claiming, nothing stands.
  ELSE IF Claimants(e) = {}
       THEN [standing |-> Missing]
       ELSE [standing |-> PackageFirst(Claimants(e))]

Effect(s, e) ==
  \* environments-41, environments-55: every other claimant is reported
  \* blocked; the placed or standing package is not.
  [standing |-> After(s, e).standing,
   blocked  |-> IF After(s, e).standing = Missing
                THEN {}
                ELSE Claimants(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still
\* selected and its release still providing the spec (no file blocks the
\* placement in this binding),
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* the copy stays as that package's, and exactly the other selected
\* packages whose releases provide the spec are reported blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
