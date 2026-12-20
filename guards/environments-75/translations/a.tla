---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* environments-75: each exported folder initially names its own package.
\* Keep only the folders whose manifests currently name another package.
Start == {}

\* environments-75: a person can rewrite any folder or try any named publish.
Legal(s, e) == TRUE

\* environments-75: a rewrite replaces the org and name in one folder.
Rewrite(s, folder, names) ==
  IF names = folder THEN s \ {folder} ELSE s \cup {folder}

Effect(s, e) ==
  \* environments-75: a write alone sends nothing and has no effect fields.
  IF e.event = "write" THEN <<>>
  \* publish.ts: readReleaseFolder and the held check precede checkPublishOrg.
  ELSE IF e.name \in s THEN [uploaded |-> {}]
  ELSE
    \* publish.ts and archive.ts: preparePublication captures the folder
    \* after checkPublishOrg and returns the manifest from the packed bytes.
    LET uploading == IF e.rename = Missing THEN e.name ELSE e.rename
    \* publish.ts: check uploading against name before calling registry.publish.
    IN IF uploading # e.name THEN [uploaded |-> {}]
       ELSE [uploaded |-> {uploading}]

After(s, e) ==
  \* environments-75: a standalone edit changes only the specified folder.
  IF e.event = "write" THEN Rewrite(s, e.folder, e.names)
  \* archive.ts: preparePublication writes no source files.
  ELSE IF e.rename = Missing THEN s
  \* environments-75: the edit persists even if made at the end of a refusal.
  ELSE Rewrite(s, e.name, e.rename)

\* environments-74 and environments-59: the command supplies the full name.
When(e) == e.event = "publish"

\* environments-74: the initial manifest and any rewrite leave the rule in force.
While(s, e) == TRUE

\* environments-74: no uploaded manifest may name a different package.
Shall(s, e, f) == f.uploaded \subseteq {e.name}
====
