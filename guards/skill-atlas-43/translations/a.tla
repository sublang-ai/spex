---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* atlas.mjs pipelines and server.mjs GET /api/pipelines: both read version 0.
Start == [standing |-> 0, attempted |-> {}]

\* atlas.mjs pipelines and server.mjs PUT /api/pipelines: one attempt each.
Legal(s, e) == e.command \notin s.attempted

\* state.mjs savePipelines, writePipelines: the original tag is required
\* before staging. Only staged writes can be interrupted.
Effect(s, e) ==
  IF s.standing # 0
  THEN [published |-> FALSE, standing |-> s.standing]
  \* state.mjs check: storedVersion differs after an editor writes.
  ELSE IF e.interruption = 1
       THEN [published |-> FALSE, standing |-> 3]
       \* state.mjs check: assertHeld throws on loss of the token.
       ELSE IF e.interruption = 2
            THEN [published |-> FALSE, standing |-> s.standing]
            \* state.mjs writePipelines: rename the staged document.
            ELSE [published |-> TRUE, standing |-> IF e.command THEN 2 ELSE 1]

\* state.mjs withPipelinesLock: no lock carries into the next attempt.
After(s, e) ==
  [standing |-> Effect(s, e).standing, attempted |-> s.attempted \cup {e.command}]

\* skill-atlas-42: both callers supply their original version on every save.
When(e) == e.event = "save"
While(s, e) == TRUE

\* skill-atlas-42, skill-atlas-41: publication requires a matching version
\* under the lock and both version and ownership intact at the final check.
Shall(s, e, f) ==
  IF f.published
  THEN /\ s.standing = 0
       /\ e.interruption # 1
       /\ e.interruption # 2
       /\ f.standing = (IF e.command THEN 2 ELSE 1)
  \* skill-atlas-41, skill-atlas-43: refusal preserves the document,
  \* including an edit between staging and the final check.
  ELSE f.standing = (IF s.standing = 0 /\ e.interruption = 1 THEN 3 ELSE s.standing)
====
