---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: the package whose copy stands at specs/packages/kit.md,
\* or Missing where no copy stands there.
Start == [standing |-> Missing]

\* The packages that claim the path at an install: those selected whose
\* release provides a `kit` spec. A package listed as providing but not
\* selected changes nothing.
Claimants(e) == e.selected \cap e.providing

\* An install can run in any state.
Legal(s, e) == TRUE

\* environments-41, environments-55: who stands at the path after an install.
After(s, e) ==
  LET c == Claimants(e) IN
  \* environments-55: a standing copy still selected and provided keeps its path.
  IF s.standing # Missing /\ s.standing \in c
  THEN [standing |-> s.standing]
  \* environments-41: a copy no longer selected or provided leaves.
  ELSE IF c = {}
  THEN [standing |-> Missing]
  \* environments-41: with no copy of theirs standing, the first by <org> is placed.
  ELSE [standing |-> PackageFirst(c)]

\* environments-41, environments-55: every other claimant is reported blocked.
Effect(s, e) ==
  LET c == Claimants(e)
      t == After(s, e).standing
  IN [standing |-> t,
      blocked |-> IF t = Missing THEN {} ELSE c \ {t}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still
\* selected and its release still providing the spec,
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

\* the package manager shall leave that copy in place as that package's and
\* report exactly the other selected packages whose releases provide the
\* spec as blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
