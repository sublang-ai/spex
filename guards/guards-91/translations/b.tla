---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, Naturals, FiniteSets

\* The state between two runs of the command on the one guard:
\*   recorded: the edition whose digest the faults part of the check
\*     record holds, Missing where there is no such part. The code reads
\*     only this. The model and code parts need no field of their own:
\*     keepRecord in src/guards/verify.ts writes a faults part only
\*     together with a code part and a model part of the same edition,
\*     and keeps a faults part only where it keeps those two parts, so
\*     wherever a faults part stands the other two are of its edition.
\*   tried: every edition that one run loaded and copied and on which that
\*     run tried the kept faults with success. The code forgets this. It is
\*     history for the rule alone: no effect of the model reads it.

\* values and events of the declaration: before the first run there is no
\* check record, and no run has tried anything.
Start == [recorded |-> Missing, tried |-> {}]

\* A run can come at any time, whatever the runs before it did, and the
\* files can be edited at any moment of it.
Legal(s, e) == e.event = "verify"

\* guards-24, guards-71: in the run e, every kept fault is caught and every
\* forbidden case is reproduced, if the kept faults are tried.
Succeeds(e) == e.found >= 1

\* src/guards/verify.ts, checkGuard: with --full nothing is taken from the
\* record; without it, the faults digest of the record is a candidate only
\* where it is the digest of the files as they are compared.
\* src/guards/verify.ts, check, faultsTaken: the candidate is used only
\* where the digest of what was loaded and copied is that digest too.
TakesFaults(s, e) ==
  /\ ~e.full
  /\ s.recorded = e.compared
  /\ e.loaded = e.compared

\* src/guards/verify.ts, keepRecord, the faults part.
FaultsPartAfter(s, e) ==
  \* takenFaults: the part of the record is kept as it is, whatever is on
  \* disk when the run ends.
  IF TakesFaults(s, e)
  THEN s.recorded
  \* codeAnew and faultsLoaded: a part is taken anew only where the guard
  \* passes and the digest at the end is the one loaded and copied.
  ELSE IF e.found = 2 /\ e.left = e.loaded
  THEN e.loaded
  \* Otherwise the record holds no faults part.
  ELSE Missing

Effect(s, e) ==
  [taken |-> TakesFaults(s, e), recorded |-> FaultsPartAfter(s, e)]

After(s, e) ==
  [recorded |-> FaultsPartAfter(s, e),
   \* guards-90, history only: a run that takes the kept faults from the
   \* record tries none, so it adds nothing.
   tried |-> IF ~TakesFaults(s, e) /\ Succeeds(e)
             THEN s.tried \cup {e.loaded}
             ELSE s.tried]

\* guards-90: "When spex verify checks a guard".
When(e) == e.event = "verify"

\* guards-90 has no Where clause and no While clause.
While(s, e) == TRUE

\* guards-90: the inputs that one run, an earlier one or this one, loaded
\* and copied and on which it found every kept fault caught and every
\* forbidden case reproduced, where this run has the effect f. This run
\* finds that of its inputs only where it tries the kept faults.
TriedWithSuccess(s, e, f) ==
  IF ~f.taken /\ Succeeds(e)
  THEN s.tried \cup {e.loaded}
  ELSE s.tried

Shall(s, e, f) ==
  \* guards-90, "in taking them from that record": the inputs of this run
  \* count as tried, so an earlier run tried them with success.
  /\ (f.taken => e.loaded \in s.tried)
  \* guards-90, "in the faults part of the check record it leaves": the
  \* inputs recorded, if any, were tried with success by one run.
  /\ (f.recorded # Missing => f.recorded \in TriedWithSuccess(s, e, f))
====
