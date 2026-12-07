---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, if anyone's.
\* The guard item's project has no other file of that name under specs/,
\* and no copy in it is edited, so nothing else blocks or keeps a path.
Start == [standing |-> Missing]

\* The selected packages whose releases provide a `kit` spec.
Claimants(e) == e.selected \cap e.providing

\* Whether the copy standing in s is still selected and still provided.
StillClaimed(s, e) ==
  s.standing # Missing /\ s.standing \in Claimants(e)

\* An install can run in any state.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-55: a standing copy still selected and provided stays.
         IF StillClaimed(s, e)
         THEN [standing |-> s.standing]
         \* environments-41: a copy whose package the lock no longer holds, or
         \* whose release no longer provides its spec, leaves (its bytes equal
         \* the recorded hash); then, with no copy standing, the first claimant
         \* by order is placed.
         ELSE IF Claimants(e) = {}
              THEN [standing |-> Missing]
              ELSE [standing |-> PackageFirst(Claimants(e))]

Effect(s, e) ==
  CASE e.event = "install" ->
         \* environments-55 and environments-41: every other claimant is
         \* reported blocked, and nothing else is.
         [standing |-> After(s, e).standing,
          blocked  |-> IF After(s, e).standing = Missing
                       THEN {}
                       ELSE Claimants(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still selected,
\* its release still providing the spec (and, in the guard's project, no file
\* blocking its placement),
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
