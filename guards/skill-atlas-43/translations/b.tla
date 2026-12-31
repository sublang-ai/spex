---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* atlas.mjs pipelines and server.mjs GET /api/pipelines:
\* both callers have the tag of document 0 before either attempts a save.
Start == [attempted |-> {}, stored |-> 0]

\* atlas.mjs pipelines and server.mjs PUT /api/pipelines:
\* each caller has one attempt, including a refused one.
Legal(s, e) == e.command \notin s.attempted

\* state.mjs savePipelines: a stale tag exits before writePipelines.
Effect(s, e) ==
  IF s.stored # 0
  THEN [published |-> FALSE, standing |-> s.stored]
  ELSE
    \* state.mjs writePipelines: after staging, check calls storedVersion.
    IF e.interruption = 1
    THEN [published |-> FALSE, standing |-> 3]
    ELSE
      \* state.mjs withPipelinesLock: assertHeld throws on token mismatch.
      IF e.interruption = 2
      THEN [published |-> FALSE, standing |-> s.stored]
      ELSE
        \* state.mjs writePipelines: renameSync installs the staged bytes.
        [published |-> TRUE, standing |-> IF e.command THEN 2 ELSE 1]

\* state.mjs withPipelinesLock and writePipelines: only the file persists
\* across attempts, with the other owner gone before the next attempt.
After(s, e) ==
  [attempted |-> s.attempted \cup {e.command}, stored |-> Effect(s, e).standing]

\* skill-atlas-42: every declared save supplies a version.
When(e) == e.event = "save"
While(s, e) == TRUE

\* skill-atlas-42, skill-atlas-43: only a current save with matching
\* final version and ownership may publish, and then only its own edit.
Shall(s, e, f) ==
  IF f.published
  THEN /\ s.stored = 0
       /\ e.interruption = 0
       /\ f.standing = (IF e.command THEN 2 ELSE 1)
  ELSE
    \* skill-atlas-41, skill-atlas-42: preserve the intervening edit
    \* if staging was reached, otherwise preserve the document read.
    f.standing = (IF s.stored = 0 /\ e.interruption = 1 THEN 3 ELSE s.stored)
====
