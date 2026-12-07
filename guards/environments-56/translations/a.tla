---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, if anyone's.
Start == [standing |-> Missing]

\* An install can run in any state.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE

\* environments-41: the selected packages whose releases provide a kit spec.
\* A package listed as providing but not selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* environments-41: a standing copy whose package is no longer selected, or
\* whose release no longer provides the spec, leaves (its bytes are taken to
\* equal the recorded hash: no edit is modelled).
Kept(s, e) ==
  IF s.standing # Missing /\ s.standing \in Claimants(e)
  THEN s.standing
  ELSE Missing

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-55: a copy still standing and claimed keeps its path.
         IF Kept(s, e) # Missing
         THEN [standing |-> Kept(s, e)]
         \* environments-41: where no copy stands, the first by <org> is placed.
         ELSE IF Claimants(e) = {}
              THEN [standing |-> Missing]
              ELSE [standing |-> PackageFirst(Claimants(e))]

Effect(s, e) ==
  CASE e.event = "install" ->
         \* environments-41 / environments-55: every other claimant is blocked.
         [standing |-> After(s, e).standing,
          blocked  |-> IF After(s, e).standing = Missing
                       THEN {}
                       ELSE Claimants(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still selected
\* and its release still providing the spec (no other file blocks it, by the
\* guard item's scope),
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* the copy shall be left in place as that package's, and exactly the other
\* selected packages whose releases provide the spec reported blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = {p \in e.selected \cap e.providing : p # s.standing}
====
