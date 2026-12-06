---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, if anyone's.
Start == [standing |-> Missing]

\* The packages that claim the path at an install: those the lock holds
\* whose release provides a `kit` spec. A package listed as providing
\* but not selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* Whether the standing copy keeps its path: it stands, and its package
\* is still selected and its release still provides the spec.
Keeps(s, e) == s.standing # Missing /\ s.standing \in Claimants(e)

\* An install can always run.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-55: a standing copy still selected and provided stays.
         IF Keeps(s, e)
         THEN [standing |-> s.standing]
         \* environments-41: a copy no longer selected or no longer provided
         \* leaves; of the claimants, with no copy of theirs standing, the
         \* first in the declared order is placed.
         ELSE IF Claimants(e) = {}
              THEN [standing |-> Missing]
              ELSE [standing |-> PackageFirst(Claimants(e))]

Effect(s, e) ==
  CASE e.event = "install" ->
         \* environments-55 / environments-41: every claimant but the one
         \* whose copy stands afterwards is reported blocked.
         [standing |-> After(s, e).standing,
          blocked  |-> IF After(s, e).standing = Missing
                       THEN {}
                       ELSE Claimants(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still
\* selected and its release still providing the spec,
While(s, e) == Keeps(s, e)

\* the package manager shall leave that copy in place and report exactly
\* the other selected packages whose releases provide the spec as blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = Claimants(e) \ {s.standing}
====
