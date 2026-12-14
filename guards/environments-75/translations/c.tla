---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: for each folder whose meta.yaml names some other
\* package than the folder's own, the package it names. A folder not in
\* the domain names its own package, as every folder does at the start
\* (`spex export` built each for its own package).
Start == [p \in {} |-> Missing]

\* The package the meta.yaml of the folder of `p` names in state `s`.
NamedBy(s, p) == IF p \in DOMAIN s THEN s[p] ELSE p

\* The state after the meta.yaml of `folder`'s folder is rewritten to
\* name `pkg`. A folder that names its own package again drops out of
\* the domain, so that equal folders give equal states.
Rewritten(s, folder, pkg) ==
  LET d == IF pkg = folder THEN (DOMAIN s) \ {folder}
                           ELSE (DOMAIN s) \cup {folder}
  IN [p \in d |-> IF p = folder THEN pkg ELSE s[p]]

\* The package the folder of `e.name` names when the release is captured
\* for upload: the rename made while the publication waits for the
\* registry's answer about orgs, else what the folder named before.
CapturedName(s, e) ==
  IF e.rename = Missing THEN NamedBy(s, e.name) ELSE e.rename

\* A person may rewrite any folder's meta.yaml at any time, and
\* `spex publish <name>` may run for any package: each folder exists.
Legal(s, e) ==
  CASE e.event = "write"   -> TRUE
    [] e.event = "publish" -> TRUE

After(s, e) ==
  CASE e.event = "write" -> Rewritten(s, e.folder, e.names)
    \* publish.ts: the rewrite made during the publication stays in the
    \* folder whatever the publication did; it changes no other folder.
    [] e.event = "publish" ->
         IF e.rename = Missing THEN s ELSE Rewritten(s, e.name, e.rename)

Effect(s, e) ==
  CASE e.event = "write" -> <<>>
    [] e.event = "publish" ->
         \* publish.ts: the folder is spex-packages/<name>/ (spex.yaml
         \* requests none). readRelease reads meta.yaml before the
         \* registry is asked; `held !== name` refuses, nothing sent.
         IF NamedBy(s, e.name) # e.name
         THEN [uploaded |-> {}]
         \* publish.ts: after checkPublishOrg (the registry wait, where
         \* the rename happens) preparePublication captures meta.yaml
         \* again; `uploading !== name` refuses, nothing sent.
         ELSE IF CapturedName(s, e) # e.name
         THEN [uploaded |-> {}]
         \* publish.ts: registry.publish(name, ...) sends the captured
         \* archive, whose meta.yaml names `name`.
         ELSE [uploaded |-> {e.name}]

\* environments-74, clause by clause.
\* When the package manager is given a spec package name <org>/<pkg> for
\* publication (`spex publish` supplies no org of its own, so <org> is
\* the name's).
When(e) == e.event = "publish"

\* No Where or While clause: whatever any folder's meta.yaml names as
\* the publication begins or comes to name while it runs.
While(s, e) == TRUE

\* environments-74: it shall upload no release whose manifest names
\* another spec package than the one it was given.
Shall(s, e, f) == f.uploaded \subseteq {e.name}
====
