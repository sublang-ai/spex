---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: the package whose copy stands at
\* specs/packages/kit.md, or Missing where none stands.
Start == [standing |-> Missing]

\* The selected packages whose releases provide a `kit` spec.
\* A package listed as providing but not selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* environments-41: where no copy stands, the first claimant by order is
\* placed and each other reported blocked; no claimant places nothing.
Fresh(e) ==
  IF Claimants(e) = {}
  THEN [standing |-> Missing, blocked |-> {}]
  ELSE [standing |-> PackageFirst(Claimants(e)),
        blocked |-> Claimants(e) \ {PackageFirst(Claimants(e))}]

\* An install can run in any state.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE

Outcome(s, e) ==
  \* environments-55: a standing copy still selected and provided keeps
  \* its path; the other claimants are reported blocked.
  IF s.standing # Missing /\ s.standing \in Claimants(e)
  THEN [standing |-> s.standing, blocked |-> Claimants(e) \ {s.standing}]
  \* environments-41: a copy no longer selected or no longer provided
  \* leaves (its bytes are unedited), and placement starts afresh.
  ELSE Fresh(e)

Effect(s, e) ==
  CASE e.event = "install" -> Outcome(s, e)

After(s, e) ==
  CASE e.event = "install" -> [standing |-> Outcome(s, e).standing]

\* environments-55, clause by clause.
\* When an install runs in a project's environment.
When(e) == e.event = "install"

\* While a package's copy stands at the path, that package still selected
\* and its release still providing the spec; no blocking file stands, as
\* environments-56 sets the project up.
While(s, e) ==
  s.standing # Missing /\ s.standing \in e.selected /\ s.standing \in e.providing

\* Leave that copy in place as that package's, and report exactly the other
\* selected packages whose releases provide the spec as blocked.
Shall(s, e, f) ==
  f.standing = s.standing /\ f.blocked = Claimants(e) \ {s.standing}
====
