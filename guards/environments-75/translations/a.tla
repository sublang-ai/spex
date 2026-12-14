---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: for each folder whose meta.yaml has been rewritten
\* to name a package other than its own, the package it now names. A
\* function whose domain holds just those folders; every other folder's
\* meta.yaml names that folder's own package (declaration: "At the start
\* each folder's meta.yaml names that folder's own package").
Start == [p \in {} |-> Missing]

\* The package the meta.yaml of the folder of `p` names in state `s`.
NamedBy(s, p) == IF p \in DOMAIN s THEN s[p] ELSE p

\* The state after the meta.yaml of the folder of `p` is rewritten to
\* name `n`; a folder named back to its own package leaves the domain,
\* so one folder's contents has one state.
Rewrite(s, p, n) ==
  IF n = p
  THEN [x \in (DOMAIN s) \ {p} |-> s[x]]
  ELSE [x \in (DOMAIN s) \cup {p} |-> IF x = p THEN n ELSE s[x]]

\* The package the folder of `e.name` names once the publication's own
\* rename, if any, is done.
RenamedTo(s, e) ==
  IF e.rename \in Package THEN e.rename ELSE NamedBy(s, e.name)

\* Anyone may rewrite any folder's meta.yaml at any time, and
\* `spex publish` may run with any name and any rename.
Legal(s, e) ==
  CASE e.event = "write"   -> TRUE
    [] e.event = "publish" -> TRUE

After(s, e) ==
  CASE e.event = "write" -> Rewrite(s, e.folder, e.names)
    \* The rename while the publication waits for the registry's
    \* answer to checkPublishOrg is done to the folder of `name`.
    [] e.event = "publish" ->
         IF e.rename \in Package THEN Rewrite(s, e.name, e.rename) ELSE s

Effect(s, e) ==
  CASE e.event = "write" -> <<>>
    [] e.event = "publish" ->
         \* src/commands/publish.ts: readRelease(folder), then
         \* `if (held !== name) throw another(held)` -- nothing is sent.
         IF NamedBy(s, e.name) # e.name
         THEN [uploaded |-> {}]
         \* src/commands/publish.ts: after checkPublishOrg (the wait,
         \* where the rename lands), preparePublication(folder) captures
         \* the meta.yaml again and `if (uploading !== name) throw
         \* another(uploading)` -- nothing is sent.
         ELSE IF RenamedTo(s, e) # e.name
         THEN [uploaded |-> {}]
         \* src/commands/publish.ts: registry.publish(name, version,
         \* captured.archive), the archive's meta.yaml naming `name`.
         ELSE [uploaded |-> {e.name}]

\* environments-74, clause by clause.
\* When the package manager is given a spec package name for publication:
When(e) == e.event = "publish"

\* No Where or While clause: whatever the folder's meta.yaml names as the
\* publication begins or comes to name while it runs.
While(s, e) == TRUE

\* environments-74: it shall upload no release whose manifest names
\* another spec package than the one given.
Shall(s, e, f) == \A p \in f.uploaded : p = e.name
====
