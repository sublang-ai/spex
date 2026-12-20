\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The state: whether a publication waits, whether it waits again before
\* reading a file a second time, and which files of the folder hold other
\* bytes than the capture's first reading of them. Nothing else is kept:
\* each publication reads the folder afresh (src/commands/publish.ts,
\* preparePublication in src/lib/environment/archive.ts), and the bytes a
\* rewrite writes make no difference to what the code does next.
Start == [waiting |-> FALSE, again |-> FALSE, apart |-> {}]

\* A publication begins where none waits; the person may rewrite or put
\* back a file at any time; a publication waiting after its first readings
\* may go on to its next, and any waiting publication may finish.
Legal(s, e) ==
  CASE e.event = "publish" -> s.waiting = FALSE
    [] e.event = "rewrite" -> TRUE
    [] e.event = "restore" -> TRUE
    [] e.event = "proceed" -> s.waiting = TRUE /\ s.again = FALSE
    [] e.event = "finish" -> s.waiting = TRUE
    [] OTHER -> FALSE

\* src/lib/environment/format.ts, readReleaseData: listReleaseFiles reads
\* every file once with readFile and keeps its bytes; the manifest is
\* parsed from the kept meta.yaml, and checkRelease takes every file it
\* checks, SKILL.md and spec files among them, from the kept bytes, so the
\* publication waits after its last first reading with nothing left to
\* read from the folder but its second readings. src/lib/environment/
\* archive.ts, preparePublication: each listed file is read again with
\* readFile, in name order, LICENSE first, and a digest other than the
\* listed one throws "changed while preparing publication", before which
\* nothing is packed; otherwise the archive is packed from the kept bytes,
\* checked, and src/commands/publish.ts uploads it with registry.publish.
\* So `proceed` reads nothing before it waits at LICENSE's second reading,
\* and `finish` reads each file a second time: a file still apart is seen
\* and nothing sent, and with none apart the folder as it began is sent.
Effect(s, e) ==
  CASE e.event = "publish" -> [held |-> TRUE, sent |-> FALSE, release |-> Missing]
    [] e.event = "proceed" -> [held |-> TRUE, sent |-> FALSE, release |-> Missing]
    [] e.event = "finish" ->
         IF s.apart = {}
         THEN [sent |-> TRUE, release |-> "begun", seen |-> FALSE]
         ELSE [sent |-> FALSE, release |-> Missing, seen |-> TRUE]
    [] OTHER -> <<>>

\* A rewrite while a publication waits sets that file apart from its
\* first reading; putting it back as it was when the publication began
\* joins it again. Neither changes anything while no publication waits.
After(s, e) ==
  CASE e.event = "publish" -> [waiting |-> TRUE, again |-> FALSE, apart |-> {}]
    [] e.event = "rewrite" ->
         IF s.waiting THEN [s EXCEPT !.apart = s.apart \cup {e.file}] ELSE s
    [] e.event = "restore" ->
         IF s.waiting THEN [s EXCEPT !.apart = s.apart \ {e.file}] ELSE s
    [] e.event = "proceed" -> [s EXCEPT !.again = TRUE]
    [] e.event = "finish" -> [waiting |-> FALSE, again |-> FALSE, apart |-> {}]
    [] OTHER -> s

\* environments-93: "When a publication of a package's folder runs"; it
\* may send a release when it begins, goes on or ends.
When(e) == e.event \in {"publish", "proceed", "finish"}

\* environments-93 states no Where or While clause.
While(s, e) == TRUE

\* environments-93: a release sent holds the bytes the capture read,
\* which, with no explicit org or license, is every file of the folder as
\* the publication began, the capture's first readings coming before any
\* rewrite during it; and nothing is sent where "any reading of a file by
\* the capture ... returned other bytes than its first reading of that
\* file", which `finish` reports, over the whole publication, as `seen`.
Shall(s, e, f) ==
  f.sent = TRUE =>
    /\ f.release = "begun"
    /\ (e.event = "finish" => f.seen = FALSE)
====
