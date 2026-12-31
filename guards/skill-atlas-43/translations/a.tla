---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* state.mjs readPipelinesState: both callers read the original bytes.
Start == [standing |-> 0, attempted |-> {}]

\* atlas.mjs pipelines and server.mjs PUT: one attempt per caller.
Legal(s, e) == e.command \notin s.attempted

Effect(s, e) ==
  \* state.mjs savePipelines returns changed before writing the temp file.
  IF s.standing # 0 THEN [published |-> FALSE, standing |-> s.standing]
  \* state.mjs check: storedVersion differs after the editor writes.
  ELSE IF e.interruption = 1 THEN [published |-> FALSE, standing |-> 3]
  \* state.mjs withPipelinesLock: assertHeld throws before rename.
  ELSE IF e.interruption = 2 THEN [published |-> FALSE, standing |-> s.standing]
  \* state.mjs writePipelines: renameSync installs the staged bytes.
  ELSE [published |-> TRUE, standing |-> IF e.command THEN 2 ELSE 1]

\* state.mjs savePipelines and dropLock: only the document persists.
After(s, e) ==
  [standing |-> Effect(s, e).standing, attempted |-> s.attempted \cup {e.command}]

\* skill-atlas-42: both callers save with the original version.
When(e) == e.event = "save"
\* skill-atlas-42: no separate precondition on a save.
While(s, e) == TRUE

Shall(s, e, f) ==
  \* skill-atlas-42, skill-atlas-43: stale before staging.
  IF s.standing # 0 THEN ~f.published /\ f.standing = s.standing
  \* skill-atlas-41, skill-atlas-43: preserve the intervening edit.
  ELSE IF e.interruption = 1 THEN ~f.published /\ f.standing = 3
  \* skill-atlas-41, skill-atlas-43: former holder must leave the file alone.
  ELSE IF e.interruption = 2 THEN ~f.published /\ f.standing = s.standing
  \* skill-atlas-42 imposes refusal only when a check fails.
  ELSE TRUE
====
