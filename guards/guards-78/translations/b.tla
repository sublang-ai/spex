---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* guards-72: all evidence must come from this one sequence.
Witness(e) ==
  \* guards-10, guards-78: the opening calls and all stated effects.
  \* Ann took the lock and Bob asked, as fixed by the declaration.
  /\ e.bobAlone
  /\ e.cyAsked
  /\ e.granted
  /\ e.stillAnn
  \* guards-55: the first unmatched record is the third request.
  /\ e.matched = 2
  /\ e.forbidden
  \* guards-61: every required judgment agrees on that finding.
  /\ ~e.disputed

\* verify.ts, assess: seen.find starts with no witness on this copy.
Start == FALSE

\* guards-78 and the binding: either event can occur at any time.
Legal(s, e) == TRUE

After(s, e) ==
  \* verify.ts, assess: seen.find retains the first qualifying sequence.
  \* records.ts, caseOpenings and stepFailure: compare through step three.
  CASE e.event = "observe" -> s \/ Witness(e)
    \* verify.ts, check: assess each kept fault on its own copy.
    [] e.event = "decide" -> Start

Effect(s, e) ==
  \* verify.ts, assess: collecting a sequence produces no report.
  CASE e.event = "observe" -> <<>>
    \* verify.ts, check: include this fault in by if assess found a witness.
    [] e.event = "decide" -> [reproduced |-> s]

\* guards-72: check credit when deciding this case for this fault.
When(e) == e.event = "decide"

\* guards-72: the rule applies even when the copy supplied no sequences.
While(s, e) == TRUE

\* guards-72: credit requires a witness on the current copy.
Shall(s, e, f) == f.reproduced => s
====
