---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: for each folder whose meta.yaml was rewritten to
\* name a package other than its own, the package it names now. Its
\* domain is those folders only. A folder outside the domain names its
\* own package, as every folder does at the start (declaration, values).
Start == [x \in {} |-> x]

\* The package that the meta.yaml of folder `p` names in state `s`.
NamedBy(s, p) == IF p \in DOMAIN s THEN s[p] ELSE p

\* The state after the meta.yaml of folder `f` is rewritten to name `n`.
\* A folder rewritten back to its own package leaves the domain.
Rewrite(s, f, n) ==
  LET D == IF n = f THEN (DOMAIN s) \ {f} ELSE (DOMAIN s) \cup {f}
  IN [x \in D |-> IF x = f THEN n ELSE s[x]]

\* The person may rewrite any folder at any time. A publication may name
\* any package, because the project has a folder for each.
Legal(s, e) ==
  CASE e.event = "write"   -> TRUE
    [] e.event = "publish" -> TRUE

After(s, e) ==
  CASE e.event = "write" -> Rewrite(s, e.folder, e.names)
    \* declaration, publish.rename: the folder of `name` ends up naming
    \* `rename`, whether the rewrite came while the publication waited or
    \* as it ended.
    [] e.event = "publish" ->
         IF e.rename = Missing THEN s ELSE Rewrite(s, e.name, e.rename)

\* src/commands/publish.ts: readRelease(folder) reads the manifest before
\* the registry is asked. `held` is what it names.
HeldAtRead(s, e) == NamedBy(s, e.name)

\* src/commands/publish.ts: preparePublication(folder) captures the
\* release after checkPublishOrg has answered. A rename made while
\* waiting is in the captured meta.yaml.
HeldAtCapture(s, e) ==
  IF e.rename = Missing THEN HeldAtRead(s, e) ELSE e.rename

Effect(s, e) ==
  CASE e.event = "write" -> <<>>
    [] e.event = "publish" ->
         \* src/commands/publish.ts: `if (held !== name) throw another(held)`
         \* refuses before anything is sent. Every org passes
         \* checkPublishOrg. `if (uploading !== name) throw another(uploading)`
         \* refuses a captured release that names another package. Otherwise
         \* registry.publish sends the captured release, which names `name`.
         IF HeldAtRead(s, e) = e.name /\ HeldAtCapture(s, e) = e.name
         THEN [uploaded |-> {e.name}]
         ELSE [uploaded |-> {}]

\* environments-74, clause by clause.
\* "When the package manager is given a spec package name <org>/<pkg>
\* for publication"
When(e) == e.event = "publish"

\* There is no Where or While clause. "whatever the folder's meta.yaml
\* names as the publication begins or comes to name while it runs"
While(s, e) == TRUE

\* "shall upload no release whose manifest names another spec package":
\* every release sent names the package the publication was given. No
\* explicit org is supplied, so <org> is the org of `name` itself.
Shall(s, e, f) == f.uploaded \subseteq {e.name}
====
