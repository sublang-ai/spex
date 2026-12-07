---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or Missing.
\* No other file of that name stands under specs/ (environments-56), so no
\* placement is ever blocked by a foreign file, and no copy is edited.
Start == [standing |-> Missing]

\* An install can always run.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE

\* environments-41: the packages that claim the path are those selected
\* (held by the lock) whose release provides a `kit` spec; a listed
\* provider that is not selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* environments-55: the standing copy keeps the path while its package is
\* still selected and still provides the spec.
Keeps(s, e) == s.standing # Missing /\ s.standing \in Claimants(e)

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-55
         IF Keeps(s, e)
         THEN [standing |-> s.standing]
         \* environments-41: a copy no longer selected or no longer provided
         \* leaves (its bytes equal the hash recorded); of the claimants, where
         \* no copy of theirs stands, the first by <org> is placed.
         ELSE IF Claimants(e) = {}
              THEN [standing |-> Missing]
              ELSE [standing |-> PackageFirst(Claimants(e))]

Effect(s, e) ==
  CASE e.event = "install" ->
         \* environments-41 / environments-55: every other claimant is
         \* reported blocked, and nothing else.
         [standing |-> After(s, e).standing,
          blocked  |-> IF After(s, e).standing = Missing
                       THEN {}
                       ELSE Claimants(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still selected
\* and its release still providing the spec (no file blocks its placement:
\* none other stands under specs/ in this guard),
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* the copy shall stay in place as that package's, and exactly the other
\* selected packages whose releases provide the spec are reported blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
