---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: whose copy stands at specs/packages/kit.md, or Missing.
\* No event edits a placed file, so every standing copy keeps the bytes last
\* recorded, and no other file of that name stands under specs/.
Start == [standing |-> Missing]

\* The packages an install would place at the path: those the lock holds
\* whose release provides a `kit` spec.
Contenders(e) == e.selected \cap e.providing

\* environments-41: any install can run in any state.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE

After(s, e) ==
  CASE e.event = "install" ->
         \* environments-55: the standing copy, still selected and provided, keeps the path.
         IF s.standing # Missing /\ s.standing \in Contenders(e)
         THEN [standing |-> s.standing]
         \* environments-41: a copy no longer selected or provided leaves while its
         \* bytes equal the hash recorded; of the contenders the first by <org> is placed.
         ELSE IF Contenders(e) = {}
              THEN [standing |-> Missing]
              ELSE [standing |-> PackageFirst(Contenders(e))]

Effect(s, e) ==
  CASE e.event = "install" ->
         [standing |-> After(s, e).standing,
          \* environments-55 and environments-41: every other contender is reported blocked.
          blocked |-> IF After(s, e).standing = Missing
                      THEN {}
                      ELSE Contenders(e) \ {After(s, e).standing}]

\* environments-55, clause by clause.
\* When an install runs in a project's environment,
When(e) == e.event = "install"
\* while a package's copy stands at the path, with that package still selected
\* and its release still providing the spec (no file blocks it: no other file
\* of that name stands under specs/ in this guard),
While(s, e) ==
  /\ s.standing # Missing
  /\ s.standing \in e.selected
  /\ s.standing \in e.providing
\* the copy stays as that package's, and exactly the other selected packages
\* whose releases provide a `kit` spec are reported blocked.
Shall(s, e, f) ==
  /\ f.standing = s.standing
  /\ f.blocked = Contenders(e) \ {s.standing}
====
