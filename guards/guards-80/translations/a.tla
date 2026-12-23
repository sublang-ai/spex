---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state:
\*   phase   - where the current run is: "idle", "begun" or "loaded";
\*   rec     - the edition that checked.json's model part names, or Missing
\*             (record.ts writeRecord; with no code part, a record exists
\*             only while it holds a model part);
\*   reuse   - the comparison at the run's start found the record's model
\*             as the files stand (checkGuard: modelAs, then stepsOnly);
\*   loaded  - the edition loadGuard read in this run (checkGuard: loadGuard(root, name));
\*   skipped - steps 4, 5 and 9 are taken from the record (checkGuard: stepsOnly after loadGuard);
\*   proven  - the editions some run loaded and found to pass steps 4, 5 and 9.
\*             The code does not keep this. The rule's history needs it.
Start ==
  [phase |-> "idle", rec |-> Missing, proven |-> {}, reuse |-> FALSE,
   loaded |-> Missing, skipped |-> FALSE]

\* Each run has exactly three events: begin, load, finish, in that order.
Legal(s, e) ==
  CASE e.event = "begin"  -> s.phase = "idle"
    [] e.event = "load"   -> s.phase = "begun"
    [] e.event = "finish" -> s.phase = "loaded"
    [] OTHER              -> FALSE

\* checkGuard, before loadGuard: without --full and with a readable record, the
\* model part's digest is compared with the model files as they stand;
\* the code part is absent, so codeAs holds and a matching model sets
\* stepsOnly. (e.files in Edition already excludes rec = Missing.)
Reuse(s, e) == ~e.full /\ s.rec = e.files

\* checkGuard, after loadGuard: reuse also requires the model actually loaded to match
\* the recorded digest.
Skip(s, e) == s.reuse /\ s.rec = e.files

\* check, `established`: established only where steps 4, 5 and 9 ran and found
\* the cases, agreement, model and proofs all as required (outcome 2).
Established(s, e) == ~s.skipped /\ e.outcome = 2

\* keepRecord, with no code part.
Recorded(s, e) ==
  \* keepRecord, `if (taken !== null)`: steps taken from the record keep its model part.
  IF s.skipped THEN s.rec
  \* keepRecord, `else if (report.established ...)`: established in this run.
  ELSE IF Established(s, e)
       THEN \* keepRecord, `sha256 === loaded.model`: the files at the end are the ones loaded.
            IF e.files = s.loaded THEN s.loaded
            \* keepRecord, `held?.model`: else the part the record held before the run,
            \* or none where it held none.
            ELSE s.rec
  \* that branch not taken, writeRecord: neither part, so a
  \* record that held a part is removed.
  ELSE Missing

After(s, e) ==
  CASE e.event = "begin" ->
         [s EXCEPT !.phase = "begun", !.reuse = Reuse(s, e)]
    [] e.event = "load" ->
         [s EXCEPT !.phase = "loaded", !.loaded = e.files,
                   !.skipped = Skip(s, e), !.reuse = FALSE]
    [] e.event = "finish" ->
         [phase |-> "idle",
          rec |-> Recorded(s, e),
          proven |-> IF Established(s, e) THEN s.proven \cup {s.loaded}
                                          ELSE s.proven,
          reuse |-> FALSE, loaded |-> Missing, skipped |-> FALSE]
    [] OTHER -> s

Effect(s, e) ==
  CASE e.event = "begin"  -> <<>>
    [] e.event = "load"   -> [skipped |-> Skip(s, e)]
    [] e.event = "finish" -> [recorded |-> Recorded(s, e)]
    [] OTHER              -> <<>>

\* guards-79, clause by clause.

\* guards-79: "When spex verify writes a guard's check record" - the
\* record is settled when the run's checks end (guards-76).
When(e) == e.event = "finish"

\* guards-79 has no While clause.
While(s, e) == TRUE

\* guards-79 / guards-17: model files that a run loaded for step 1 and found
\* to pass steps 4, 5 and 9 (every case as marked, agreement, the model checked
\* with the rule applying, and the proofs accepted). This run adds the
\* edition it loaded only where it ran those steps itself and they passed.
Passed(s, e) ==
  s.proven \cup (IF ~s.skipped /\ e.outcome = 2 THEN {s.loaded} ELSE {})

\* guards-79: the model part holds the digest of model files only as a
\* run loaded them and found them to pass steps 4, 5 and 9; no model part at
\* all is always allowed.
Shall(s, e, f) ==
  f.recorded = Missing \/ f.recorded \in Passed(s, e)
====
