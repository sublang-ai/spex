---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, if anyone's.
Start == [standing |-> Missing]

\* The packages that claim the path at an install: selected by the lock and
\* providing a `kit` spec. A package listed as providing but not selected
\* changes nothing.
Claimants(e) == e.selected \cap e.providing

\* environments-41: a standing copy keeps its place only while its package is
\* still selected and its release still provides the spec.
Keeps(s, e) == s.standing # Missing /\ s.standing \in Claimants(e)

\* Any install can happen in any state.
Legal(s, e) == e.event = "install"

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-55: the standing copy stays as that package's.
         IF Keeps(s, e)
         THEN [standing |-> s.standing]
         \* environments-41: a copy no longer selected or provided leaves (its
         \* bytes are taken to equal the recorded hash); with no copy standing,
         \* the first claimant by <org> is placed.
         ELSE IF Claimants(e) = {}
              THEN [standing |-> Missing]
              ELSE [standing |-> PackageFirst(Claimants(e))]

Effect(s, e) ==
  CASE e.event = "install" ->
         \* environments-55 and environments-41: every claimant other than the
         \* one whose copy stands afterwards is reported blocked.
         [standing |-> After(s, e).standing,
          blocked  |-> IF After(s, e).standing = Missing
                       THEN {}
                       ELSE Claimants(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
\* "when an install runs in a project's environment"
When(e) == e.event = "install"

\* "While a package's copy stands at specs/packages/<pkg>.md, with that package
\* still selected, its release still providing the spec and no file blocking its
\* placement" (no other file of that name stands, per environments-56).
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* "leave that copy in place as that package's and report exactly the other
\* selected packages whose releases provide a <pkg> spec as blocked at that path"
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
