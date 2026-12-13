---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state, kept between events:
\*   phase  - where the run stands: "idle" before begin, "begun" after
\*            begin, "loaded" after load (verify.ts checkGuard, events in order)
\*   rec    - the edition named by checked.json's model part, or Missing
\*   proved - the editions some run loaded and found to pass steps 4 to 6
\*            (needed by the rule, guards-79)
\*   skip0  - the decision taken at begin, before loading, to take steps 4 to 6
\*            from the record (verify.ts: stepsOnly before loadGuard)
\*   loaded - the edition loadGuard read for step 1, or Missing
\*   skip   - steps 4 to 6 are taken from the record for the loaded files
Start ==
  [phase |-> "idle", rec |-> Missing, proved |-> {},
   skip0 |-> FALSE, loaded |-> Missing, skip |-> FALSE]

\* Each run has exactly three events in this order: begin, load, finish.
Legal(s, e) ==
  CASE e.event = "begin"  -> s.phase = "idle"
    [] e.event = "load"   -> s.phase = "begun"
    [] e.event = "finish" -> s.phase = "loaded"

\* verify.ts checkGuard: with no --full, no agent and a readable record, the
\* model part is as the record holds it when its spex version is this one
\* (always the same here) and its sha256 is the digest of the files as they
\* stand (modelDigest). The record has no code part, so codeAs holds and
\* the run would take steps 4 to 6 from the record (stepsOnly = true).
BeginSkip(s, e) == ~e.full /\ s.rec # Missing /\ e.files = s.rec

\* verify.ts checkGuard, after loadGuard: "Reuse also requires the model
\* actually loaded to match the record": stepsOnly is set to false where
\* mapDigest(guard.modelFiles) differs from the record's model sha256.
LoadSkip(s, e) == s.skip0 /\ e.files = s.rec

\* verify.ts check: established = !stepsOnly, cases done with none failed,
\* translations in agreement, model checked with the rule applying, and the
\* proofs accepted. Only outcome 2 gives all of these.
Established(s, e) == ~s.skip /\ e.outcome = 2

\* verify.ts keepRecord: the record's model part after the run.
RecordAfter(s, e) ==
  \* keepRecord: "if (taken !== null) part.model = taken": where steps 4 to 6
  \* were taken from the record, its own model part is written unchanged.
  IF s.skip
  THEN s.rec
  \* keepRecord: "else if (report.established ...)": the files' digest is
  \* taken again (modelDigest of loadGuardCore) when the checks end.
  ELSE IF Established(s, e)
       \* keepRecord: the digest at the end equals the one at the load, so the
       \* model part is written for the loaded files.
       THEN IF e.files = s.loaded
            THEN s.loaded
            \* keepRecord: "else if (held?.model !== undefined) part.model =
            \* held.model": the part the record held before is kept, or none.
            ELSE s.rec
       \* keepRecord: not established and not taken, so part.model stays
       \* undefined; with no code part either, writeRecord removes a record
       \* that held a part, so no model part is left.
       ELSE Missing

After(s, e) ==
  CASE e.event = "begin" ->
         [s EXCEPT !.phase = "begun", !.skip0 = BeginSkip(s, e),
                   !.loaded = Missing, !.skip = FALSE]
    [] e.event = "load" ->
         [s EXCEPT !.phase = "loaded", !.loaded = e.files,
                   !.skip = LoadSkip(s, e)]
    [] e.event = "finish" ->
         [phase |-> "idle",
          rec |-> RecordAfter(s, e),
          proved |-> IF Established(s, e) THEN s.proved \cup {s.loaded}
                                          ELSE s.proved,
          skip0 |-> FALSE, loaded |-> Missing, skip |-> FALSE]

Effect(s, e) ==
  CASE e.event = "begin"  -> <<>>
    \* verify.ts check: stepsOnly (plan.notRunAgain) skips the form check,
    \* the cases, the comparison and the proofs.
    [] e.event = "load"   -> [skipped |-> LoadSkip(s, e)]
    [] e.event = "finish" -> [recorded |-> RecordAfter(s, e)]

\* guards-79, clause by clause.

\* guards-79: "When spex verify writes a guard's check record [guards-76]":
\* the record is written, or kept as it is, when the run's checks end.
When(e) == e.event = "finish"

\* guards-79 has no Where or While clause.
While(s, e) == TRUE

\* guards-79, bullet: the model files pass steps 4 to 6 where every case is
\* as marked, the translations agree, the model is checked with the rule kept
\* and applying, and the proofs are accepted. This run found that for the
\* files it loaded for step 1 only where it ran those steps (it did not take
\* them from the record) and the tools gave outcome 2.
ProvedNow(s, e) ==
  IF Established(s, e) THEN {s.loaded} ELSE {}

\* guards-79: the model part holds the digest of model files "only as a run
\* loaded them for step 1 and found them to pass steps 4 to 6": it names no
\* edition, or an edition that this run or an earlier run loaded and proved.
\* This judges any declared effect, including any edition in `recorded`.
Shall(s, e, f) ==
  \/ f.recorded = Missing
  \/ f.recorded \in (s.proved \cup ProvedNow(s, e))
====
