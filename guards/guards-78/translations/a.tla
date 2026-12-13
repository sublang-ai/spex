---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* verify.ts, assess: the search starts with no witness on this copy.
Start == FALSE

\* verify.ts, assess and check: any number of sequences per fault.
Legal(s, e) == TRUE

\* verify.ts, assess: seen.find tests one sequence at a time.
Witness(e) ==
  \* records.ts, caseOpenings: the third call must be from Cy.
  /\ e.cyAsked
  \* records.ts, stepFailure: compare all stated effects, including the last.
  /\ e.bobAlone
  /\ e.granted
  /\ e.stillAnn
  \* verify.ts, assess: the first unmatched record is the third.
  /\ e.matched = 2
  /\ e.forbidden
  \* verify.ts, assess: unsure excludes disagreement and missing judgments.
  /\ ~e.disputed

After(s, e) ==
  \* verify.ts, assess: a witness anywhere in the search suffices.
  IF e.event = "observe"
  THEN s \/ Witness(e)
  \* verify.ts, check: assess each new fault on its own copy.
  ELSE Start

Effect(s, e) ==
  \* verify.ts, check: the forbidden case lists faults that reproduced it.
  IF e.event = "decide"
  THEN [reproduced |-> s]
  \* verify.ts, assess: individual sequences give no report.
  ELSE <<>>

\* guards-72: check credit at the decision for this fault.
When(e) == e.event = "decide"

\* guards-72: no further precondition, even on an empty copy.
While(s, e) == TRUE

\* guards-72, guards-78: credit requires one witness on this copy.
Shall(s, e, f) == f.reproduced => s
====
