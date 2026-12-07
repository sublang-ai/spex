---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or Missing
\* where none stands.
Start == [standing |-> Missing]

\* An install can always run.
Legal(s, e) == e.event = "install"

\* The selected packages whose release provides a `kit` spec; a package
\* listed as providing that is not selected changes nothing.
Providers(e) == e.selected \cap e.providing

\* environments-41: a standing copy whose package is no longer selected, or
\* whose release no longer provides the spec, leaves (its bytes are taken to
\* equal the recorded hash; nothing here edits it).
Kept(s, e) ==
  IF s.standing # Missing /\ s.standing \in Providers(e)
  THEN s.standing
  ELSE Missing

\* The copy standing after the install.
Placed(s, e) ==
  IF Kept(s, e) # Missing
  \* environments-55: the standing copy stays as its package's.
  THEN Kept(s, e)
  \* environments-41: where no copy of theirs stands, the first by <org> is placed.
  ELSE IF Providers(e) = {}
       THEN Missing
       ELSE PackageFirst(Providers(e))

\* The packages reported blocked at the path.
Blocked(s, e) ==
  IF Placed(s, e) = Missing
  THEN {}
  \* environments-41 and environments-55: every other selected provider is blocked.
  ELSE Providers(e) \ {Placed(s, e)}

\* environments-41, environments-55
After(s, e) == [standing |-> Placed(s, e)]

\* environments-41, environments-55
Effect(s, e) == [standing |-> Placed(s, e), blocked |-> Blocked(s, e)]

\* environments-55, clause by clause.
\* When an install runs in a project's environment
When(e) == e.event = "install"

\* While a package's copy stands, with that package still selected and its
\* release still providing the spec
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* leave that copy in place as that package's, and report exactly the other
\* selected packages whose releases provide a `kit` spec as blocked
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
