\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The state is a pair: whether anything stands at <folder>/<guard>, and
\* whether what stands there is a folder that bears the mark as
\* checks.ts, keptBySpex reads it. The code decides on nothing else.
Start == <<FALSE, FALSE>>

\* The params of a stand that put up a marked folder.
Bears(e) == ~e.folderlink /\ ~e.marklink /\ e.text = 3

Legal(s, e) == e.event \in {"stand", "run"}

\* commands.ts, verify refuses an unmarked <folder>/<guard> and leaves it;
\* checks.ts, prepareKeep removes a marked one and writes its own mark.
After(s, e) ==
  IF e.event = "stand" THEN <<TRUE, Bears(e)>>
  ELSE IF ~s[1] \/ s[2] THEN <<TRUE, TRUE>> ELSE s

Effect(s, e) ==
  IF e.event = "stand" THEN <<>> ELSE [gone |-> s[1] /\ s[2]]

\* guards-88
When(e) == e.event = "run"
While(s, e) == s[1] /\ ~s[2]
Shall(s, e, f) == ~f.gone
====
