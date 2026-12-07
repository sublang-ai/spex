---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or Missing.
Start == [standing |-> Missing]

\* Every install can run in any state.
Legal(s, e) == TRUE

\* The packages both selected (the lock holds them) and whose release provides a kit spec.
Cands(e) == e.selected \cap e.providing

\* environments-41: a standing copy whose package is still selected and still
\* provided stays (environments-55); a copy no longer selected or no longer
\* provided leaves; where no copy stands, the first by order is placed.
Keeps(s, e) == s.standing # Missing /\ s.standing \in Cands(e)

After(s, e) ==
  CASE e.event = "install" ->
         IF Keeps(s, e)
         THEN [standing |-> s.standing]
         ELSE IF Cands(e) = {}
              THEN [standing |-> Missing]
              ELSE [standing |-> PackageFirst(Cands(e))]

\* environments-41, environments-55: every other candidate is reported blocked.
Effect(s, e) ==
  CASE e.event = "install" ->
         [standing |-> After(s, e).standing,
          blocked |-> IF After(s, e).standing = Missing
                      THEN {}
                      ELSE Cands(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
When(e) == e.event = "install"
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = (e.selected \cap e.providing) \ {s.standing}
====
