\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* `phase`: "idle" where no publication waits, "read" where one waits
\* after its capture's first reading of every file, "rereading" where it
\* waits before its first second reading. `touched`: the files whose
\* bytes differ, while it waits, from those the capture first read.
Start == [phase |-> "idle", touched |-> {}]

Legal(s, e) ==
  IF e.event = "publish" THEN s.phase = "idle"
  ELSE IF e.event = "proceed" THEN s.phase = "read"
  ELSE IF e.event = "finish" THEN s.phase # "idle"
  ELSE e.event \in {"rewrite", "restore"}

\* src/commands/publish.ts: after checkPublishOrg, preparePublication
\* (src/lib/environment/archive.ts) calls readReleaseData
\* (src/lib/environment/format.ts), whose listReleaseFiles reads each file
\* once with readFile and keeps the bytes, from which the manifest is
\* parsed and checkRelease checks every file; nothing of the folder is
\* read again until preparePublication's loop reads each listed file a
\* second time and throws on a digest other than the listed one, before
\* anything is packed. The archive packed from the kept bytes, checked
\* by unpackRelease, is what reaches registry.publish.
Effect(s, e) ==
  IF e.event = "publish"
  THEN [held |-> TRUE, sent |-> FALSE, release |-> Missing]
  ELSE IF e.event = "proceed"
  THEN [held |-> TRUE, sent |-> FALSE, release |-> Missing]
  ELSE IF e.event = "finish"
  THEN IF s.touched = {}
       THEN [sent |-> TRUE, release |-> "begun", seen |-> FALSE]
       ELSE [sent |-> FALSE, release |-> Missing, seen |-> TRUE]
  ELSE <<>>

After(s, e) ==
  IF e.event = "publish" THEN [phase |-> "read", touched |-> {}]
  ELSE IF e.event = "proceed" THEN [phase |-> "rereading", touched |-> s.touched]
  ELSE IF e.event = "finish" THEN [phase |-> "idle", touched |-> {}]
  ELSE IF s.phase = "idle" THEN s
  ELSE IF e.event = "rewrite" THEN [phase |-> s.phase, touched |-> s.touched \cup {e.file}]
  ELSE IF e.event = "restore" THEN [phase |-> s.phase, touched |-> s.touched \ {e.file}]
  ELSE s

\* environments-93: "When a publication of a package's folder runs".
When(e) == e.event = "publish" \/ e.event = "proceed" \/ e.event = "finish"

\* environments-93 has no Where or While clause.
While(s, e) == TRUE

\* environments-93: "upload only the release it checked, each file
\* holding the bytes its capture of the release read", the folder as it
\* began, "and nothing where any reading of a file by the capture ...
\* returned other bytes than its first reading of that file", reported as
\* `seen` when the publication ends after waiting.
Shall(s, e, f) ==
  /\ f.sent = TRUE => f.release = "begun"
  /\ (e.event = "finish" /\ f.sent = TRUE) => f.seen = FALSE
====
