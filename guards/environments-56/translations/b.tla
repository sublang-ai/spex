---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or Missing.
Start == [standing |-> Missing]

\* The selected packages whose releases provide a `kit` spec.
Claimants(e) == e.selected \cap e.providing

\* environments-41: a copy whose package is no longer selected, or whose
\* release no longer provides the spec, leaves (its bytes are taken to
\* equal the hash recorded); otherwise it stays where it stands.
Kept(s, e) ==
  IF s.standing # Missing /\ s.standing \in Claimants(e)
  THEN s.standing
  ELSE Missing

\* Any install can run in any state.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-55: a standing copy still claimed keeps its path.
         IF Kept(s, e) # Missing
         THEN [standing |-> Kept(s, e)]
         \* environments-41: where no copy stands, the first by order is placed.
         ELSE IF Claimants(e) # {}
              THEN [standing |-> PackageFirst(Claimants(e))]
              ELSE [standing |-> Missing]

Effect(s, e) ==
  CASE e.event = "install" ->
         \* environments-41, environments-55: every other claimant is reported blocked.
         [standing |-> After(s, e).standing,
          blocked  |-> {p \in Claimants(e) : p # After(s, e).standing}]

\* environments-55, clause by clause.
When(e) == e.event = "install"

While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing

Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = {p \in e.selected \cap e.providing : p # s.standing}
====
