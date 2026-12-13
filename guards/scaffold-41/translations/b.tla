---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* src/scaffold.ts, updateScaffoldTemplates, before refreshPristineSeeds.
Start ==
  [phase |-> "start", contents |-> 0, fromChinese |-> FALSE, toChinese |-> FALSE]

Legal(s, e) ==
  \* src/copy-templates.ts, refreshSeed reads the target once at entry.
  CASE e.event = "inspect" -> s.phase = "start"
    \* scaffold-41, a late edit or arrival after that read.
    [] e.event = "save" -> s.phase = "read"
    \* src/copy-templates.ts, refreshSeed includes skips and refusals.
    [] e.event = "finish" -> s.phase \in {"read", "saved"}

After(s, e) ==
  \* src/scaffold.ts, updateScaffoldTemplates, and refreshSeed in src/copy-templates.ts.
  CASE e.event = "inspect" ->
         [phase |-> "read", contents |-> e.contents,
          fromChinese |-> e.fromChinese, toChinese |-> e.toChinese]
    \* src/lib/files.ts, readVersioned retains the version from the first read.
    [] e.event = "save" -> [s EXCEPT !.phase = "saved"]
    \* src/copy-templates.ts, refreshPristineSeeds visits this seed only once.
    [] e.event = "finish" -> [Start EXCEPT !.phase = "done"]

\* src/scaffold.ts, updateScaffoldTemplates adds the source on a switch.
\* src/copy-templates.ts, getRecognizedFileHistory starts with the base.
InHistory(s) ==
  LET switched == s.fromChinese # s.toChinese
      overlay == s.toChinese \/ (switched /\ s.fromChinese)
  IN s.contents \in {3, 4} \/ (overlay /\ s.contents \in {5, 6})

\* src/copy-templates.ts, getBundledSpecFilePath and canonicalContentHash.
TargetHash(s) == IF s.toChinese THEN 6 ELSE 4

\* src/copy-templates.ts, refreshSeed returns without altering the seed.
Kept == [touched |-> FALSE, standing |-> 1]

\* src/copy-templates.ts, refreshSeed copies or publishes the target bytes.
Written == [touched |-> TRUE, standing |-> 2]

Effect(s, e) ==
  \* src/copy-templates.ts, readVersioned and the outside save give no CLI effect.
  IF e.event # "finish" THEN <<>>
  \* src/copy-templates.ts, COPYFILE_EXCL refuses an intervening creation.
  ELSE IF s.contents = 0 THEN
         IF s.phase = "saved" THEN Kept ELSE Written
  \* src/copy-templates.ts, refreshSeed skips modified and current files.
  ELSE IF ~InHistory(s) \/ s.contents = TargetHash(s) THEN Kept
  \* src/lib/files.ts, publish refuses a different version before renameSync.
  ELSE IF s.phase = "saved" THEN Kept
  \* src/lib/files.ts, publish renames the staged template into place.
  ELSE Written

\* scaffold-40, finish reports the entire update, including temporary writes.
When(e) == e.event = "finish"

While(s, e) ==
  \* scaffold-40 and scaffold-41, a save puts new personal bytes at this path.
  \/ s.phase = "saved"
  \* scaffold-19, scaffold-21, scaffold-22 and scaffold-39, same seed only.
  \/ /\ s.contents # 0
     /\ s.contents \notin {3, 4}
     /\ (s.contents \notin {5, 6} \/ (~s.fromChinese /\ ~s.toChinese))

\* scaffold-40, no temporary write and the exact original file still in place.
Shall(s, e, f) == ~f.touched /\ f.standing = 1
====
