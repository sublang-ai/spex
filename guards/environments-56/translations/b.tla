---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or Missing
\* where none does. The guard item says no other file of that name stands
\* under specs/, so no file ever blocks a placement.
Start == Missing

\* Every install can run in any state.
Legal(s, e) == TRUE

\* The selected packages whose releases provide a `kit` spec.
\* A package provided but not selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* environments-41: whose copy stands at the path after the install.
\* A standing copy still selected and provided stays (environments-55);
\* one no longer selected or no longer provided leaves, its bytes equal to
\* the hash recorded since nothing here edits it; where no copy stands,
\* the first claimant by <org> is placed.
After(s, e) ==
  IF s # Missing /\ s \in Claimants(e)
  THEN s
  ELSE IF Claimants(e) = {}
       THEN Missing
       ELSE PackageFirst(Claimants(e))

\* environments-41, environments-55: every other claimant is reported blocked.
Effect(s, e) ==
  [standing |-> After(s, e),
   blocked  |-> IF After(s, e) = Missing
                THEN {}
                ELSE Claimants(e) \ {After(s, e)}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment.
When(e) == e.event = "install"

\* While a package's copy stands at the path, with that package still
\* selected and its release still providing the spec; no file blocks its
\* placement, as the guard item's setting holds.
While(s, e) ==
  s # Missing /\ s \in e.selected /\ s \in e.providing

\* Leave that copy in place as that package's, and report exactly the other
\* selected packages whose releases provide the spec as blocked.
Shall(s, e, f) ==
  f.standing = s /\ f.blocked = Claimants(e) \ {s}
====
