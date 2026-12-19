\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* State: the number of publications is not needed by the rule or the
\* code's choice, so the state is a constant record.
Start == [phase |-> "idle"]

Legal(s, e) ==
  CASE e.event = "publish" -> TRUE
    [] OTHER -> FALSE

\* src/lib/environment/archive.ts preparePublication: a file read again
\* with another digest raises FormatError, which publish.ts reports as a
\* refusal, so registry.publish is not reached.
\* src/commands/publish.ts: otherwise captured.archive is uploaded; the
\* person rewrote nothing, so the release holds no rewrite.
Effect(s, e) ==
  [sent |-> ~e.rewrite, rewritten |-> FALSE]

After(s, e) == Start

\* environments-93, its trigger: a publication of a package's folder runs.
When(e) == e.event = "publish"

\* environments-93 has no Where or While clause.
While(s, e) == TRUE

\* environments-93: a file changed during the capture leaves nothing to
\* upload; otherwise what goes up is what was captured, which holds no
\* rewrite.
Shall(s, e, f) ==
  /\ e.rewrite => f.sent = FALSE
  /\ ~e.rewrite => f.rewritten = FALSE
====
