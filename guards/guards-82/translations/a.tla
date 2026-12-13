---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: where the run stands, whether the guard's kept
\* fault applied before the command (inspect), and what the command
\* did by the time it returned (revise).
Start ==
  [phase |-> "inspect", applies |-> FALSE,
   code |-> FALSE, fault |-> FALSE, ownItem |-> FALSE,
   otherItem |-> FALSE, approval |-> FALSE]

\* The three events come once each, in this order; nothing follows finish.
Legal(s, e) ==
  CASE e.event = "inspect" -> s.phase = "inspect"
    [] e.event = "revise"  -> s.phase = "revise"
    [] e.event = "finish"  -> s.phase = "finish"
    [] OTHER -> FALSE

After(s, e) ==
  CASE e.event = "inspect" -> [s EXCEPT !.phase = "revise", !.applies = e.applies]
    [] e.event = "revise" ->
         [s EXCEPT !.phase = "finish", !.code = e.code, !.fault = e.fault,
                   !.ownItem = e.ownItem, !.otherItem = e.otherItem,
                   !.approval = e.approval]
    [] OTHER -> [s EXCEPT !.phase = "done"]

\* agent.ts prohibited(): row 1, a file of the code; row 2, a kept fault
\* of this guard whose patch applied before the command (the `applying`
\* set); row 4, an approved item of any guard or any approval record
\* (judge()). A late change (settleLate -> since()) to an approval record
\* or a commit to the code is row 4 or row 1 for that command.
MayNot(s, e) ==
  \/ s.code
  \/ (s.fault /\ s.applies)
  \/ s.ownItem
  \/ s.otherItem
  \/ s.approval
  \/ e.late

\* agent.ts judge(): whether any path changed, in the working folder or
\* in HEAD's tree, by the command or by a process it left.
Revised(s, e) ==
  s.code \/ s.fault \/ s.ownItem \/ s.otherItem \/ s.approval \/ e.late

Effect(s, e) ==
  CASE e.event = "finish" ->
         \* verify.ts passes(): no reason. With a revision the guard is
         \* Inconclusive (rows 1, 2), not approved (wroteRecord,
         \* changedItems), held by `others`, or given a reason by
         \* broughtReasons ("not committed" or "run again"). With none,
         \* every check succeeds but a kept fault that no longer applies.
         [passes |-> ~Revised(s, e) /\ s.applies,
          \* commands.ts: exit 3 only where a revision was made
          \* (head # null) and notFit() finds no line: no mayNot, no
          \* failure, all committed (the declaration: what it changes it
          \* commits, with the check record where the fault is repaired).
          fit |-> Revised(s, e) /\ ~MayNot(s, e)]
    [] OTHER -> <<>>

\* guards-81, clause by clause.
\* When ... the CLI finds what the command did [guards-65]: the run's end,
\* where it settles whether the guard passes and the run is fit to publish.
When(e) == e.event = "finish"

\* guards-81: an agent's command that brings the guard in step, or a
\* process it left running,
While(s, e) ==
  \* changes, adds or removes a file of the code the rule of any guard
  \* depends on (by the command, or committed late by a process it left)
  \/ s.code
  \* or any guard's approval record (by the command, or late)
  \/ s.approval
  \/ e.late
  \* changes or removes a kept fault of that guard whose patch applied
  \* before the command
  \/ (s.fault /\ s.applies)
  \* or changes an approved item of any guard
  \/ s.ownItem
  \/ s.otherItem

\* guards-81: the CLI shall neither pass that guard in that run nor find
\* the run fit to publish.
Shall(s, e, f) == ~f.passes /\ ~f.fit
====
