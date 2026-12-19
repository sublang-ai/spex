\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The state: whether a publication waits after its capture's first
\* reading of README.md, and whether README.md was rewritten while it
\* waits. Nothing else is kept: each publication reads the folder afresh
\* (src/commands/publish.ts, preparePublication in
\* src/lib/environment/archive.ts).
Start == [waiting |-> FALSE, changed |-> FALSE]

\* A publication begins where none waits; the person may rewrite
\* README.md at any time; only a waiting publication goes on.
Legal(s, e) ==
  CASE e.event = "publish" -> s.waiting = FALSE
    [] e.event = "rewrite" -> TRUE
    [] e.event = "finish" -> s.waiting = TRUE
    [] OTHER -> FALSE

\* src/lib/environment/archive.ts, preparePublication: readRelease lists
\* each file and takes its digest (listReleaseFiles reads README.md with
\* readFile), then reads each file again with readFileSync and throws
\* "changed while preparing publication" where the digest differs; the
\* archive packed from the second readings is checked and returned, and
\* src/commands/publish.ts uploads it with registry.publish, or sends
\* nothing on the error. Without a change the second readings are the
\* folder as the publication began.
Effect(s, e) ==
  CASE e.event = "publish" -> [held |-> TRUE, sent |-> FALSE, release |-> Missing]
    [] e.event = "rewrite" -> <<>>
    [] e.event = "finish" ->
         IF s.changed = TRUE
         THEN [sent |-> FALSE, release |-> Missing]
         ELSE [sent |-> TRUE, release |-> "begun"]
    [] OTHER -> <<>>

\* A rewrite while a publication waits is a change during its capture; a
\* rewrite while none waits is part of the folder the next one begins
\* with.
After(s, e) ==
  CASE e.event = "publish" -> [waiting |-> TRUE, changed |-> FALSE]
    [] e.event = "rewrite" -> [waiting |-> s.waiting, changed |-> s.waiting]
    [] e.event = "finish" -> [waiting |-> FALSE, changed |-> FALSE]
    [] OTHER -> s

\* environments-93: when a publication runs; it may send a release when
\* it begins or when it goes on.
When(e) == e.event \in {"publish", "finish"}

\* environments-93 states no Where or While clause.
While(s, e) == TRUE

\* environments-93: a release sent holds the bytes the capture read,
\* which, with no explicit org or license, is every file of the folder as
\* the publication began where nothing changed while it captured; and
\* nothing is sent where README.md changed between the capture's first
\* and last readings of it.
Shall(s, e, f) ==
  IF e.event = "finish" /\ s.changed = TRUE
  THEN ~f.sent
  ELSE f.sent => f.release = "begun"
====
