\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model keeps nothing between publications: each publication reads
\* the folder afresh (src/commands/publish.ts, preparePublication in
\* src/lib/environment/archive.ts), and the rewrite of a publication is
\* judged within that publication alone.
Start == "ready"

\* A publication can run in any state.
Legal(s, e) == e.event = "publish"

\* src/lib/environment/archive.ts, preparePublication: readRelease hashes
\* each file (listReleaseFiles), then each file is read again and a file
\* whose digest differs throws "changed while preparing publication";
\* src/commands/publish.ts turns the error into a refusal before
\* registry.publish. Without a rewrite the captured archive is sent.
Effect(s, e) ==
  IF e.rewrite
  THEN [sent |-> FALSE, rewritten |-> FALSE]
  ELSE [sent |-> TRUE, rewritten |-> FALSE]

After(s, e) == s

\* environments-93: when a publication runs.
When(e) == e.event = "publish"

\* environments-93 states no further condition.
While(s, e) == TRUE

\* environments-93: upload only the bytes captured and validated, and
\* nothing where a file of the folder changed while they were captured.
Shall(s, e, f) ==
  IF e.rewrite
  THEN ~f.sent
  ELSE ~f.rewritten
====
