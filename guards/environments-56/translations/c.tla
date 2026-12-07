---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, if anyone's.
\* No install has run at the start, so no copy stands.
Start == [standing |-> Missing]

\* The packages an install claims the path for: those the lock holds whose
\* release provides a `kit` spec. A provider not selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* An install can run in any state, with any selection.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE

\* environments-41, environments-55: the copy left standing by an install.
Placed(s, e) ==
  IF s.standing # Missing /\ s.standing \in Claimants(e)
  \* environments-55: a standing copy still selected and provided keeps its path.
  THEN s.standing
  \* environments-41: a copy no longer selected or provided leaves; then, where
  \* no copy of theirs stands, the first claimant by <org> is placed.
  ELSE IF Claimants(e) = {}
       THEN Missing
       ELSE PackageFirst(Claimants(e))

After(s, e) ==
  CASE e.event = "install" -> [standing |-> Placed(s, e)]

\* environments-41, environments-55: every other claimant is reported blocked.
Effect(s, e) ==
  CASE e.event = "install" ->
         [standing |-> Placed(s, e),
          blocked  |-> Claimants(e) \ {Placed(s, e)}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at specs/packages/<pkg>.md, with that package
\* still selected and its release still providing the spec,
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* the package manager shall leave that copy in place as that package's and
\* report exactly the other selected packages whose releases provide a <pkg>
\* spec as blocked at that path.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
