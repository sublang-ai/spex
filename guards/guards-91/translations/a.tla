---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, Naturals, FiniteSets

\* The state between two runs of the one guard:
\*   recorded: the edition whose digest the faults part of the check record
\*             holds, or Missing where there is no such part;
\*   tried:    every edition that some run so far loaded and copied and on
\*             which that run found every kept fault caught and every
\*             forbidden case reproduced. The code keeps no such history: it
\*             is here only to judge the rule (guards-90).
\* The model and code parts of the record are not kept. Whenever keepRecord
\* (verify.ts) leaves a faults part, the model and code parts it leaves are
\* those of the same edition, so the comparison of these parts in checkGuard
\* never stops a faults part from being taken that would else be taken.

\* guards-91: the first run starts with no check record.
Start == [recorded |-> Missing, tried |-> {}]

\* A run can be started whatever the record holds, and an editor may change
\* the files at any time.
Legal(s, e) == e.event = "verify"

\* verify.ts, checkGuard: without --full, faultsAs is the digest of the faults
\* part where that is the digest of the inputs as compared (faultsDigestNow).
\* verify.ts, check: faultsTaken holds where the digest of the inputs as
\* loaded and copied (faultsLoaded) is that same digest.
\* What the trials would have found takes no part in it.
TakenByCode(s, e) ==
  /\ ~e.full
  /\ s.recorded = e.compared
  /\ e.loaded = e.compared

\* verify.ts, keepRecord: the faults part the run leaves.
RecordedByCode(s, e) ==
  \* takenFaults: the faults part of the record is kept as it was, whether or
  \* not the guard passes and whatever stands on disk at the end.
  IF TakenByCode(s, e)
  THEN s.recorded
  \* codeAnew and faultsDigestOf: written anew only where the run has no reason
  \* not to pass, and the inputs at its end are those loaded and copied.
  ELSE IF e.found = 2 /\ e.left = e.loaded
  THEN e.loaded
  \* Otherwise no faults part is written, and one held before is dropped.
  ELSE Missing

Effect(s, e) == [taken |-> TakenByCode(s, e), recorded |-> RecordedByCode(s, e)]

\* guards-90, guards-24, guards-71: the editions tried with success once the run
\* e has ended, where taken says whether it took the kept faults from the
\* record. A run that took them tried none, and so adds nothing.
TriedWith(s, e, taken) ==
  IF ~taken /\ e.found \in {1, 2}
  THEN s.tried \cup {e.loaded}
  ELSE s.tried

After(s, e) ==
  [recorded |-> RecordedByCode(s, e),
   tried    |-> TriedWith(s, e, TakenByCode(s, e))]

\* guards-90: "When spex verify checks a guard".
When(e) == e.event = "verify"

\* guards-90 has no Where and no While clause.
While(s, e) == TRUE

\* guards-90: the kept faults count as tried only for inputs that one run
\* loaded and copied and on which that run found every kept fault caught and
\* every forbidden case reproduced.
Shall(s, e, f) ==
  \* "in taking them from that record": the inputs this run loaded were tried
  \* with success by an earlier run.
  /\ (f.taken => e.loaded \in s.tried)
  \* "in the faults part of the check record it leaves": the inputs recorded
  \* were tried with success by an earlier run, or by this one if it tried the
  \* kept faults.
  /\ (f.recorded = Missing \/ f.recorded \in TriedWith(s, e, f.taken))
====
