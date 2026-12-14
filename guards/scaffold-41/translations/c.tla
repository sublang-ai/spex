---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* src/scaffold.ts: updateScaffoldTemplates starts one seed update.
Start == [phase |-> "start", contents |-> 0,
          fromChinese |-> FALSE, toChinese |-> FALSE]

Legal(s, e) ==
  \* src/copy-templates.ts: refreshSeed reads the target once at entry.
  CASE e.event = "inspect" -> s.phase = "start"
    \* scaffold-41: a person may save once after any inspection.
    [] e.event = "save" -> s.phase = "read"
    \* scaffold-41: the update can finish even when it declines to write.
    [] e.event = "finish" -> s.phase \in {"read", "saved"}

After(s, e) ==
  \* src/scaffold.ts: updateScaffoldTemplates supplies the two languages.
  \* src/copy-templates.ts: refreshSeed retains the readVersioned snapshot.
  CASE e.event = "inspect" ->
         [phase |-> "read", contents |-> e.contents,
          fromChinese |-> e.fromChinese, toChinese |-> e.toChinese]
    \* src/lib/files.ts: an outside save does not change the expected version.
    [] e.event = "save" -> [s EXCEPT !.phase = "saved"]
    \* src/copy-templates.ts: refreshSeed returns, ending this sequence.
    [] e.event = "finish" -> [Start EXCEPT !.phase = "done"]

\* src/copy-templates.ts: getRecognizedFileHistory starts with English.
\* src/scaffold.ts: updateScaffoldTemplates adds the source on a switch.
History(s) ==
  IF s.toChinese \/ (s.fromChinese # s.toChinese)
  THEN {3, 4, 5, 6}
  ELSE {3, 4}

\* src/copy-templates.ts: getBundledSpecFilePath selects the target template.
Template(s) == IF s.toChinese THEN 6 ELSE 4

\* src/copy-templates.ts: refreshSeed chooses whether to attempt a write.
Attempt(s) ==
  \* refreshSeed: an absent target takes the COPYFILE_EXCL branch.
  \/ s.contents = 0
  \* refreshSeed: matchesHistory and the canonical template comparison.
  \/ /\ s.contents \in History(s)
     /\ s.contents # Template(s)

Effect(s, e) ==
  \* src/copy-templates.ts: refreshSeed has not published at inspection.
  CASE e.event = "inspect" -> <<>>
    \* scaffold-41: save is an outside change, with no CLI effect.
    [] e.event = "save" -> <<>>
    \* src/copy-templates.ts: COPYFILE_EXCL refuses an intervening creation.
    \* src/lib/files.ts: publish refuses a changed version before rename.
    [] e.event = "finish" ->
         IF Attempt(s) /\ s.phase = "read"
         \* src/copy-templates.ts: successful creation or replacement.
         THEN [touched |-> TRUE, standing |-> 2]
         \* src/copy-templates.ts: skip, EEXIST or VersionConflictError.
         ELSE [touched |-> FALSE, standing |-> 1]

\* scaffold-40: finish reports the whole update, including temporary writes.
When(e) == e.event = "finish"

While(s, e) ==
  \* scaffold-40, scaffold-41: a save leaves a new unrecognized file.
  \/ s.phase = "saved"
  \* scaffold-19, scaffold-21, scaffold-22: edits and other paths do not match.
  \/ s.contents \in {1, 2}
  \* scaffold-22, scaffold-39: only an English-only run excludes Chinese.
  \/ /\ s.contents \in {5, 6}
     /\ ~s.fromChinese
     /\ ~s.toChinese

\* scaffold-40: require the same file and bytes throughout the update.
Shall(s, e, f) == ~f.touched /\ f.standing = 1
====
