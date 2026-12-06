---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or
\* Missing where no copy stands there.
Start == [standing |-> Missing]

\* The selected packages whose release provides a `kit` spec. A package
\* listed as providing but not selected changes nothing.
Providers(e) == e.selected \cap e.providing

\* An install can run in any state.
Legal(s, e) == TRUE

\* environments-41, environments-55
After(s, e) ==
  LET P == Providers(e) IN
  \* environments-55: a standing copy, still selected and still provided, stays.
  IF s.standing # Missing /\ s.standing \in P
  THEN [standing |-> s.standing]
  \* environments-41: a copy no longer selected or provided leaves; where no
  \* copy of theirs stands there, the first provider by order is placed.
  ELSE IF P = {}
       THEN [standing |-> Missing]
       ELSE [standing |-> PackageFirst(P)]

\* environments-41, environments-55
Effect(s, e) ==
  LET P == Providers(e)
      n == After(s, e).standing
  IN [standing |-> n,
      blocked  |-> IF n = Missing THEN {} ELSE P \ {n}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still
\* selected and its release still providing the spec,
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* the package manager shall leave that copy in place and report exactly the
\* other selected packages whose releases provide the spec as blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
