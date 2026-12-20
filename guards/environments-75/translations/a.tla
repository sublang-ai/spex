\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The state: for each folder the person has rewritten, the package its
\* meta.yaml now names; a folder never rewritten names its own package.
Start == [p \in {} |-> p]

\* The package the meta.yaml of the folder of `p` names in state `s`.
Names(s, p) == IF p \in DOMAIN s THEN s[p] ELSE p

\* `s` with the meta.yaml of the folder of `p` naming `q`.
Rewritten(s, p, q) == [x \in DOMAIN s \cup {p} |-> IF x = p THEN q ELSE s[x]]

\* Either event can happen in every state.
Legal(s, e) == e.event \in {"write", "publish"}

\* src/commands/publish.ts, publish: readRelease(folder) reads the
\* folder of `name` and `held !== name` throws `another(held)` before
\* checkPublishOrg, so nothing is sent. Otherwise checkPublishOrg asks the
\* registry, which lets the account publish to every org; a `rename` is
\* made while it waits. preparePublication(folder) then captures the
\* folder afresh and `uploading !== name` throws, so nothing is sent;
\* otherwise registry.publish(name, ...) sends the captured archive,
\* whose meta.yaml names `name`. Every folder was built with a
\* description and license, so publishIssues finds nothing missing.
Effect(s, e) ==
  CASE e.event = "write" -> <<>>
    [] e.event = "publish" ->
         IF Names(s, e.name) # e.name
         THEN [uploaded |-> {}]
         ELSE IF e.rename # Missing /\ e.rename # e.name
         THEN [uploaded |-> {}]
         ELSE [uploaded |-> {e.name}]
    [] OTHER -> <<>>

\* A write rewrites its folder's meta.yaml; a rename during a publication
\* rewrites the meta.yaml of the folder of `name`, whether the
\* publication was refused before its wait or not.
After(s, e) ==
  CASE e.event = "write" -> Rewritten(s, e.folder, e.names)
    [] e.event = "publish" ->
         IF e.rename = Missing THEN s ELSE Rewritten(s, e.name, e.rename)
    [] OTHER -> s

\* environments-74: "When the package manager is given a spec package
\* name <org>/<pkg> for publication".
When(e) == e.event = "publish"

\* environments-74 has no Where or While clause.
While(s, e) == TRUE

\* environments-74: it "shall upload no release whose manifest names
\* another spec package"; `spex publish` supplies no org, so <org>/<pkg>
\* is `name` itself.
Shall(s, e, f) == \A p \in f.uploaded : p = e.name
====
