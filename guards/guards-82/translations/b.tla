---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: how far the sequence has gone; whether the guard's
\* kept fault applied before the command (agent.ts bringInStep:
\* `applying`); and what the command changed (agent.ts judge), each as
\* the revise event says.
Start ==
  [phase |-> "start", applies |-> FALSE,
   code |-> FALSE, fault |-> FALSE, ownItem |-> FALSE,
   otherItem |-> FALSE, approval |-> FALSE]

\* declaration: inspect, revise and finish come once each, in that order.
Legal(s, e) ==
  CASE e.event = "inspect" -> s.phase = "start"
    [] e.event = "revise"  -> s.phase = "inspected"
    [] e.event = "finish"  -> s.phase = "revised"

\* What the command did that agent.ts prohibited() names, row 1, 2 or 4
\* (brought.mayNot): code; the guard's own kept fault where its patch
\* applied before the command; any approved item or approval record.
MayNot(s) ==
  \/ s.code
  \/ (s.fault /\ s.applies)
  \/ s.ownItem
  \/ s.otherItem
  \/ s.approval

\* agent.ts judge: whether the command changed, added or removed any path.
RevisedAny(s) ==
  s.code \/ s.fault \/ s.ownItem \/ s.otherItem \/ s.approval

After(s, e) ==
  CASE e.event = "inspect" -> [s EXCEPT !.phase = "inspected", !.applies = e.applies]
    [] e.event = "revise" ->
         [s EXCEPT !.phase = "revised",
                   !.code = e.code, !.fault = e.fault, !.ownItem = e.ownItem,
                   !.otherItem = e.otherItem, !.approval = e.approval]
    [] e.event = "finish" -> [s EXCEPT !.phase = "done"]

\* Whether the guard passes (verify.ts passes, checkGuard; commands.ts
\* verify; agent.ts broughtReasons):
\* - verify.ts checkGuard: rows 1 and 2 of mayNot give a cause, so the
\*   guard is Inconclusive; own item or own approval record changed makes
\*   it not approved; another guard's item or record adds a reason;
\* - agent.ts broughtReasons: any path revised, by the command or late
\*   (agent.ts since, settleLate), adds a reason, committed or not;
\* - declaration finish: every other check succeeds but that a kept
\*   fault that no longer applied and was not rewritten is not caught.
PassesOf(s, e) ==
  /\ ~RevisedAny(s)
  /\ ~e.late
  /\ s.applies

\* Whether the run is fit to publish, exit 3 (commands.ts verify,
\* agent.ts notFit): some path was revised (else head is null and the
\* run exits 0 or 1), no command or late change has a mayNot path
\* (agent.ts prohibited, since), the command did not fail (status 0),
\* and what it changed it committed (declaration revise).
FitOf(s, e) ==
  /\ RevisedAny(s) \/ e.late
  /\ ~MayNot(s)
  /\ ~e.late

Effect(s, e) ==
  CASE e.event = "inspect" -> <<>>
    [] e.event = "revise"  -> <<>>
    [] e.event = "finish"  -> [passes |-> PassesOf(s, e), fit |-> FitOf(s, e)]

\* guards-81: the rule judges what the CLI finds when the run ends, where
\* the guard's pass and the run's fitness are told.
When(e) == e.event = "finish"

\* guards-81: an agent's command that brings a guard in step, or a process
\* it left running (e.late, guards-65), changes, adds or removes a file of
\* the code the rule of any guard depends on, or any guard's approval
\* record; or changes a kept fault of that guard whose patch applied
\* before the command; or changes an approved item of any guard.
While(s, e) ==
  \/ s.code
  \/ s.approval
  \/ (s.fault /\ s.applies)
  \/ s.ownItem
  \/ s.otherItem
  \/ e.late

\* guards-81: the CLI shall neither pass that guard in that run nor find
\* the run fit to publish.
Shall(s, e, f) == ~f.passes /\ ~f.fit
====
