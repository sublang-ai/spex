---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* environments-75, declaration.yaml (write). Initially no folder
\* names a package other than its own.
Start == {}

\* environments-75, src/commands/publish.ts. A mismatch can cause
\* refusal but never prevents a write or a publication attempt.
Legal(s, e) == TRUE

\* environments-75, src/commands/publish.ts (held comparison).
\* Only the match with the folder name matters on a later read.
Rewrite(s, folder, names) ==
  IF names = folder THEN s \ {folder} ELSE s \cup {folder}

After(s, e) ==
  \* environments-75, declaration.yaml (write).
  IF e.event = "write" THEN Rewrite(s, e.folder, e.names)
  \* src/lib/environment/archive.ts (preparePublication writes no files).
  ELSE IF e.rename = Missing THEN s
  \* environments-75, declaration.yaml (publish). The rewrite persists
  \* even if it happens at the end because no org check was reached.
  ELSE Rewrite(s, e.name, e.rename)

Effect(s, e) ==
  \* environments-75, Declaration.tla (write).
  IF e.event = "write" THEN <<>>
  \* src/commands/publish.ts (readReleaseFolder, held). Refuse before
  \* checkPublishOrg, even if a later rewrite repairs the mismatch.
  ELSE IF e.name \in s THEN [uploaded |-> {}]
  \* src/lib/environment/archive.ts (preparePublication, unpackRelease).
  \* Capture after checkPublishOrg, with no publication field overrides.
  ELSE LET captured == IF e.rename = Missing THEN e.name ELSE e.rename
       \* src/commands/publish.ts (uploading comparison, registry.publish).
       IN IF captured # e.name THEN [uploaded |-> {}]
          ELSE [uploaded |-> {captured}]

\* environments-74, environments-59. The command supplies the full name.
When(e) == e.event = "publish"

\* environments-74. Neither the initial nor any later manifest limits scope.
While(s, e) == TRUE

\* environments-74. Every release sent must name the requested package.
Shall(s, e, f) == f.uploaded \subseteq {e.name}
====
