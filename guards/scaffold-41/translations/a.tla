---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* scaffold-41, updateScaffoldTemplates: one update of one seed.
Start ==
  [phase |-> "start", contents |-> 0, fromChinese |-> FALSE, toChinese |-> FALSE]

Legal(s, e) ==
  \* updateScaffoldTemplates, refreshSeed: inspect the seed once.
  CASE e.event = "inspect" -> s.phase = "start"
    \* scaffold-41: one optional save after any inspection.
    [] e.event = "save" -> s.phase = "read"
    \* refreshSeed: every outcome ends the update, including a refusal.
    [] e.event = "finish" -> s.phase \in {"read", "saved"}

After(s, e) ==
  \* updateScaffoldTemplates, refreshSeed: keep the languages and first read.
  CASE e.event = "inspect" ->
         [phase |-> "read", contents |-> e.contents,
          fromChinese |-> e.fromChinese, toChinese |-> e.toChinese]
    \* readVersioned, scaffold-41: the save changes the file on disk only.
    [] e.event = "save" -> [s EXCEPT !.phase = "saved"]
    \* scaffold-41: the sequence ends here.
    [] e.event = "finish" -> [Start EXCEPT !.phase = "done"]

\* getRecognizedFileHistory: always include the English path.
Recognized(s) ==
  \/ s.contents \in {3, 4}
  \* updateScaffoldTemplates: add the target overlay and any source overlay.
  \/ (s.toChinese \/ s.fromChinese) /\ s.contents \in {5, 6}

\* getBundledSpecFilePath, canonicalContentHash: current target hash.
Target(s) == IF s.toChinese THEN 6 ELSE 4

\* refreshSeed: skip or refuse without touching the baseline file.
Kept == [touched |-> FALSE, standing |-> 1]

\* refreshSeed: create or replace with the target template.
Published == [touched |-> TRUE, standing |-> 2]

Effect(s, e) ==
  \* refreshSeed, readVersioned: no CLI write during inspection or save.
  IF e.event # "finish" THEN <<>>
  \* refreshSeed: COPYFILE_EXCL refuses a file that arrived meanwhile.
  ELSE IF s.contents = 0
       THEN IF s.phase = "saved" THEN Kept ELSE Published
       \* refreshSeed: keep a hash outside this path's recognized history.
       ELSE IF ~Recognized(s) THEN Kept
       \* refreshSeed: skip an equal canonical hash, preserving line endings.
       ELSE IF s.contents = Target(s) THEN Kept
       \* writeVersionedBytes, publish: refuse a changed byte version.
       ELSE IF s.phase = "saved" THEN Kept
       \* publish: rename the staged template into place.
       ELSE Published

\* scaffold-40: finish reports all CLI actions during the update.
When(e) == e.event = "finish"

\* scaffold-40, scaffold-41: a save leaves a new, unrecognized baseline.
While(s, e) ==
  \/ s.phase = "saved"
  \* scaffold-19, scaffold-21, scaffold-22: existing, no same-seed match.
  \/ /\ s.contents # 0
     /\ s.contents \notin {3, 4}
     \* scaffold-39: Chinese history counts in a Chinese tree or on a switch.
     /\ ~(s.contents \in {5, 6} /\ (s.fromChinese \/ s.toChinese))

\* scaffold-40: no temporary write and the exact baseline remains in place.
Shall(s, e, f) == ~f.touched /\ f.standing = 1
====
