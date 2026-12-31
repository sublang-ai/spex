---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* server.mjs GET /api/pipelines and atlas.mjs pipelines read the same version.
Start == [file |-> 0, attempted |-> {}]

\* skill-atlas-43: the two callers each get one attempt in this binding.
Legal(s, e) == e.command \notin s.attempted

Effect(s, e) ==
  \* state.mjs savePipelines: the original If-Match fails before staging.
  IF s.file # 0 THEN [published |-> FALSE, standing |-> s.file]
  \* state.mjs writePipelines, check: storedVersion sees the editor copy.
  ELSE IF e.interruption = 1 THEN [published |-> FALSE, standing |-> 3]
  \* state.mjs withPipelinesLock: assertHeld throws before rename.
  ELSE IF e.interruption = 2 THEN [published |-> FALSE, standing |-> s.file]
  \* state.mjs writePipelines: renameSync publishes the staged bytes.
  ELSE [published |-> TRUE, standing |-> IF e.command THEN 2 ELSE 1]

\* state.mjs withPipelinesLock: no lock carries over to the other caller.
After(s, e) ==
  [file |-> Effect(s, e).standing, attempted |-> s.attempted \cup {e.command}]

\* skill-atlas-42: both callers save with their original version.
When(e) == e.event = "save"

\* skill-atlas-42: no separate precondition on a save.
While(s, e) == TRUE

Shall(s, e, f) ==
  \* skill-atlas-42: stale version, no staging or interruption.
  IF s.file # 0 THEN ~f.published /\ f.standing = s.file
  \* skill-atlas-41, skill-atlas-43: preserve the intervening edit.
  ELSE IF e.interruption = 1 THEN ~f.published /\ f.standing = 3
  \* skill-atlas-41, skill-atlas-43: preserve the file on lost ownership.
  ELSE IF e.interruption = 2 THEN ~f.published /\ f.standing = s.file
  \* skill-atlas-42: this refusal rule imposes no duty on a current save.
  ELSE TRUE
====
