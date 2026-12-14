---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* verify.ts, assess: each copy starts with no reproducing sequence.
Start == FALSE

\* guards-78 and the binding: both events are always possible.
Legal(s, e) == TRUE

\* records.ts, caseOpenings and stepFailure: all three calls and
\* every stated effect field, including those of the last request.
MatchesCase(e) ==
  /\ e.cyAsked
  /\ e.bobAlone
  /\ e.granted
  /\ e.stillAnn

\* verify.ts, assess: seen.find checks the answer and unsure at
\* the same sequence index as the opening and stated fields.
Reproduces(e) ==
  /\ MatchesCase(e)
  /\ e.forbidden
  /\ e.matched = 2
  /\ ~e.disputed

After(s, e) ==
  \* verify.ts, assess: retain the first successful match on this copy.
  CASE e.event = "observe" -> s \/ Reproduces(e)
    \* verify.ts, check: assess the next fault on its own copy.
    [] e.event = "decide" -> Start

Effect(s, e) ==
  \* verify.ts, assess: collecting a sequence gives no report.
  CASE e.event = "observe" -> <<>>
    \* verify.ts, check: list the fault if it reproduced this case.
    [] e.event = "decide" -> [reproduced |-> s]

\* guards-72: check whether to credit this fault for the case.
When(e) == e.event = "decide"

\* guards-72: the check applies even with no observations.
While(s, e) == TRUE

\* guards-72, guards-10, guards-55, guards-61: credit requires one
\* matching sequence with the third result unanimously forbidden.
Shall(s, e, f) == f.reproduced => s
====
