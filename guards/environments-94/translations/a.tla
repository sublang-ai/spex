\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The state: whether a publication waits at its capture's first reading
\* of README.md, and whether a file of the folder was rewritten while it
\* waits. Nothing else is kept: each publication reads the folder afresh
\* (src/commands/publish.ts, preparePublication in
\* src/lib/environment/archive.ts), and which file was rewritten makes no
\* difference to what the code does next.
Start == [waiting |-> FALSE, changed |-> FALSE]

\* A publication begins where none waits; the person may rewrite a file
\* at any time; only a waiting publication goes on.
Legal(s, e) ==
  CASE e.event = "publish" -> s.waiting = FALSE
    [] e.event = "rewrite" -> TRUE
    [] e.event = "finish" -> s.waiting = TRUE
    [] OTHER -> FALSE

\* src/lib/environment/format.ts, readRelease: meta.yaml is read with
\* readFileSync and its manifest parsed before listReleaseFiles reads
\* each file with readFile, in name order, README.md before meta.yaml;
\* a listed meta.yaml digest other than that of the parsed bytes throws
\* "changed while reading the release". So where the publication waits
\* at README.md's first readFile, meta.yaml has been read once and
\* README.md once, and each is read again.
\* src/lib/environment/archive.ts, preparePublication: each listed file
\* is read again with readFileSync, and a digest other than the listed
\* one throws "changed while preparing publication"; the archive packed
\* from these readings is checked and returned, and
\* src/commands/publish.ts uploads it with registry.publish, or sends
\* nothing on the error. Without a change every reading is the folder as
\* the publication began.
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

\* environments-93: "When a publication of a package's folder runs"; it
\* may send a release when it begins or when it goes on.
When(e) == e.event \in {"publish", "finish"}

\* environments-93 states no Where or While clause.
While(s, e) == TRUE

\* environments-93: a release sent holds the bytes the capture read,
\* which, with no explicit org or license, is every file of the folder as
\* the publication began where nothing changed while it captured; and
\* nothing is sent where a reading of a file by the capture returned
\* other bytes than its first reading of that file, as after a rewrite
\* between the capture's readings of README.md or of meta.yaml.
Shall(s, e, f) ==
  IF e.event = "finish" /\ s.changed = TRUE
  THEN ~f.sent
  ELSE f.sent => f.release = "begun"
====
