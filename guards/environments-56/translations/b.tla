---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or Missing.
Start == [standing |-> Missing]

\* The packages that claim the path at an install: those selected whose
\* release provides a `kit` spec. A package listed as providing but not
\* selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* Whether the copy standing before the install keeps its path.
Keeps(s, e) == s.standing # Missing /\ s.standing \in Claimants(e)

\* An install can always run.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-55: a standing copy still selected and provided stays.
         IF Keeps(s, e)
         THEN [standing |-> s.standing]
         \* environments-41: a copy no longer selected or provided leaves;
         \* where no copy of a claimant stands, the first by order is placed.
         ELSE IF Claimants(e) = {}
              THEN [standing |-> Missing]
              ELSE [standing |-> PackageFirst(Claimants(e))]

Effect(s, e) ==
  CASE e.event = "install" ->
         \* environments-41, environments-55: every other claimant is reported blocked.
         IF After(s, e).standing = Missing
         THEN [standing |-> Missing, blocked |-> {}]
         ELSE [standing |-> After(s, e).standing,
               blocked |-> Claimants(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, that package still selected
\* and its release still providing the spec,
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* the core shall leave that copy in place as that package's and report
\* exactly the other selected packages whose releases provide the spec as blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
