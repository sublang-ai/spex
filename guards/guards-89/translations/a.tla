\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: whether anything stands at <folder>/<guard>, and,
\* where something does, what, as the stand event's params describe it.
Start == [stands |-> FALSE, folderlink |-> FALSE, marklink |-> FALSE, text |-> 0]

\* checks.ts, keptBySpex: a folder and no link, whose spex-verify.txt is
\* a file and no link whose first line is the mark and nothing more.
Marked(s) == s.stands /\ ~s.folderlink /\ ~s.marklink /\ s.text = 3

\* The person may put a thing of theirs there at any time, and a run may
\* start at any time.
Legal(s, e) == TRUE

\* commands.ts, verify: something that stands unmarked refuses the run
\* before any guard is checked, and is left. checks.ts, prepareKeep: a
\* marked folder is removed, and the folder is made again with Spex's
\* own spex-verify.txt, as it is where nothing stood.
After(s, e) ==
  IF e.event = "stand"
  THEN [stands |-> TRUE, folderlink |-> e.folderlink, marklink |-> e.marklink, text |-> e.text]
  ELSE IF ~s.stands \/ Marked(s)
       THEN [stands |-> TRUE, folderlink |-> FALSE, marklink |-> FALSE, text |-> 3]
       ELSE s

Effect(s, e) ==
  IF e.event = "stand" THEN <<>> ELSE [gone |-> Marked(s)]

\* guards-88: when spex verify --output runs, while something stands at
\* <folder>/<guard> other than a folder and no link holding a
\* spex-verify.txt that is a file and no link whose first line is the
\* mark and nothing more, the run removes or changes none of it.
When(e) == e.event = "run"
While(s, e) == s.stands /\ ~(~s.folderlink /\ ~s.marklink /\ s.text = 3)
Shall(s, e, f) == f.gone = FALSE
====
