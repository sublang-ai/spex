\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* `phase`: "idle" where no publication waits, "held" where one waits at
\* its capture's first readFile of README.md. `touched`: the files the
\* person rewrote while it waits.
Start == [phase |-> "idle", touched |-> {}]

Legal(s, e) ==
  CASE e.event = "publish" -> s.phase = "idle"
    [] e.event = "rewrite" -> TRUE
    [] e.event = "finish" -> s.phase = "held"
    [] OTHER -> FALSE

\* src/commands/publish.ts: after checkPublishOrg, preparePublication
\* (src/lib/environment/archive.ts) calls readRelease
\* (src/lib/environment/format.ts), which parses meta.yaml read with
\* readFileSync, then lists every file with readFile and throws where
\* the listed meta.yaml digest is not that of the parsed bytes; then each
\* file is read again with readFileSync and a digest other than the
\* listed one throws. At the hold both README.md and meta.yaml have one
\* reading done and one to come, so a rewrite of either is seen and
\* nothing reaches registry.publish. Otherwise the archive of the second
\* readings, the folder as it was at the publication's start, is sent.
Effect(s, e) ==
  IF e.event = "publish"
  THEN [held |-> TRUE, sent |-> FALSE, release |-> Missing]
  ELSE IF e.event = "finish"
  THEN IF s.touched = {}
       THEN [sent |-> TRUE, release |-> "begun"]
       ELSE [sent |-> FALSE, release |-> Missing]
  ELSE <<>>

After(s, e) ==
  IF e.event = "publish"
  THEN [phase |-> "held", touched |-> {}]
  ELSE IF e.event = "finish"
  THEN [phase |-> "idle", touched |-> {}]
  ELSE IF e.event = "rewrite" /\ s.phase = "held"
  THEN [phase |-> "held", touched |-> s.touched \cup {e.file}]
  ELSE s

\* environments-93: "When a publication of a package's folder runs".
When(e) == e.event = "publish" \/ e.event = "finish"

\* environments-93 has no Where or While clause.
While(s, e) == TRUE

\* environments-93: "upload only the release it checked, each file
\* holding the bytes its capture of the release read", "and nothing
\* where any reading of a file by the capture ... returned other bytes
\* than its first reading of that file": a rewrite while the capture
\* waits between readings forbids any upload; otherwise what goes up is
\* the folder as the capture read it.
Shall(s, e, f) ==
  IF e.event = "finish" /\ s.touched # {}
  THEN f.sent = FALSE
  ELSE f.sent = TRUE => f.release = "begun"
====
