---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or Missing.
\* No other file of that name stands under specs/ (environments-56), and no
\* event edits a placed copy, so a standing copy's bytes always equal its
\* recorded hash.
Start == [standing |-> Missing]

\* An install can run in any state.
Legal(s, e) == TRUE

\* The packages that take part in an install's claim on the path: those the
\* lock holds whose release provides a `kit` spec. A package listed as
\* providing but not selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* environments-41, environments-55: whose copy stands after the install.
NewStanding(s, e) ==
  \* environments-55: a standing copy still selected and still provided keeps the path.
  IF s.standing # Missing /\ s.standing \in Claimants(e)
  THEN s.standing
  \* environments-41: a copy no longer selected or no longer provided leaves
  \* (its bytes equal the hash recorded); then, with no copy of a claimant
  \* standing, the first claimant by <org> is placed.
  ELSE IF Claimants(e) = {}
       THEN Missing
       ELSE PackageFirst(Claimants(e))

\* environments-41, environments-55: every other claimant is reported blocked.
NewBlocked(s, e) ==
  IF NewStanding(s, e) = Missing
  THEN {}
  ELSE Claimants(e) \ {NewStanding(s, e)}

After(s, e) ==
  CASE e.event = "install" -> [standing |-> NewStanding(s, e)]

Effect(s, e) ==
  CASE e.event = "install" ->
         [standing |-> NewStanding(s, e), blocked |-> NewBlocked(s, e)]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still
\* selected and its release still providing the spec (no file blocks it:
\* none other stands under specs/ in this guard),
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* the copy stays in place as that package's, and exactly the other selected
\* packages whose releases provide the spec are reported blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
