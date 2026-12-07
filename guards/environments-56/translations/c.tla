---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, if anyone's.
\* No other file of that name stands under specs/ (environments-56), and every
\* copy placed is the derivation, so no copy is edited and none blocks.
Start == [standing |-> Missing]

\* environments-41: the selected packages whose releases provide a `kit` spec.
\* A package that provides it but is not selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* environments-41: a standing copy stays where its package is still selected
\* and its release still provides the spec; otherwise it leaves (its bytes
\* equal the hash recorded, since it was never edited).
Stays(s, e) == s.standing # Missing /\ s.standing \in Claimants(e)

\* An install can run in any state.
Legal(s, e) == e.event = "install"

\* environments-41, environments-55: the standing copy that stays keeps the
\* path; where none stays, the first claimant by order is placed; where no
\* package claims the path, nothing stands.
After(s, e) ==
  CASE Stays(s, e) -> [standing |-> s.standing]
    [] ~Stays(s, e) /\ Claimants(e) # {} -> [standing |-> PackageFirst(Claimants(e))]
    [] ~Stays(s, e) /\ Claimants(e) = {} -> [standing |-> Missing]

\* environments-41, environments-55: every claimant other than the one whose
\* copy stands afterwards is reported blocked, and nothing else.
Effect(s, e) ==
  [standing |-> After(s, e).standing,
   blocked  |-> IF After(s, e).standing = Missing
                THEN {}
                ELSE Claimants(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still selected
\* and its release still providing the spec (no file blocks, per environments-56),
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* the copy is left in place as that package's, and exactly the other selected
\* packages whose releases provide the spec are reported blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = {p \in e.selected \cap e.providing : p # s.standing}
====
