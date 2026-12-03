---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or Missing.
Start == Missing

\* The packages that contend for the path at an install: those the lock
\* holds whose release provides a `kit` spec. A package listed as providing
\* but not selected changes nothing.
Contenders(e) == e.selected \cap e.providing

\* An install can run in any state.
Legal(s, e) == e.event = "install"

\* environments-41, environments-55: who stands at the path after the install.
After(s, e) ==
  CASE e.event = "install" ->
         \* environments-55: a standing copy still selected and provided keeps the path.
         IF s # Missing /\ s \in Contenders(e)
         THEN s
         \* environments-41: a copy no longer selected or provided leaves, and
         \* where no copy of the contenders stands, the first by order is placed.
         ELSE IF Contenders(e) = {}
              THEN Missing
              ELSE PackageFirst(Contenders(e))

Effect(s, e) ==
  CASE e.event = "install" ->
         [standing |-> After(s, e),
          \* environments-41, environments-55: every other contender is reported blocked.
          blocked |-> IF After(s, e) = Missing
                      THEN {}
                      ELSE Contenders(e) \ {After(s, e)}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"

\* while a package's copy stands at the path, with that package still
\* selected and its release still providing the spec,
While(s, e) == s # Missing /\ s \in e.selected /\ s \in e.providing

\* the core shall leave that copy in place as that package's and report
\* exactly the other selected packages whose releases provide the spec as blocked.
Shall(s, e, f) ==
  /\ f.standing = s
  /\ f.blocked = (e.selected \cap e.providing) \ {s}
====
