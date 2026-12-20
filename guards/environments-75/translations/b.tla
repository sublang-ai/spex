\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* A function from the folders whose meta.yaml the person rewrote to the
\* package each now names. The folders spex export built name their own
\* package until rewritten.
Start == [p \in {} |-> p]

NamedBy(s, folder) == IF folder \in DOMAIN s THEN s[folder] ELSE folder

Legal(s, e) ==
  CASE e.event = "write" -> TRUE
    [] e.event = "publish" -> TRUE
    [] OTHER -> FALSE

\* src/commands/publish.ts: the folder is read by readRelease before the
\* registry is asked (checkPublishOrg); a meta.yaml naming another
\* package is refused there. A rename lands while checkPublishOrg waits,
\* so preparePublication captures it, and a captured meta.yaml naming
\* another package is refused before registry.publish.
CapturedName(s, e) == IF e.rename = Missing THEN NamedBy(s, e.name) ELSE e.rename

Effect(s, e) ==
  IF e.event = "publish"
  THEN IF NamedBy(s, e.name) = e.name /\ CapturedName(s, e) = e.name
       THEN [uploaded |-> {e.name}]
       ELSE [uploaded |-> {}]
  ELSE <<>>

After(s, e) ==
  IF e.event = "write"
  THEN [x \in DOMAIN s \cup {e.folder} |-> IF x = e.folder THEN e.names ELSE s[x]]
  ELSE IF e.event = "publish" /\ e.rename # Missing
  THEN [x \in DOMAIN s \cup {e.name} |-> IF x = e.name THEN e.rename ELSE s[x]]
  ELSE s

\* environments-74: "When the package manager is given a spec package
\* name ... for publication".
When(e) == e.event = "publish"

While(s, e) == TRUE

\* environments-74: "upload no release whose manifest names another spec
\* package"; the package is `name`, no org being supplied.
Shall(s, e, f) == f.uploaded \subseteq {e.name}
====
