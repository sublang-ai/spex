\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* "idle": no publication waits. "capturing": a publication waits after
\* the capture's first reading of README.md, the folder unchanged since.
\* "edited": it waits, and the person rewrote README.md meanwhile.
Start == "idle"

Legal(s, e) ==
  CASE e.event = "publish" -> s = "idle"
    [] e.event = "rewrite" -> TRUE
    [] e.event = "finish" -> s \in {"capturing", "edited"}
    [] OTHER -> FALSE

\* src/commands/publish.ts runs preparePublication
\* (src/lib/environment/archive.ts), which compares each file's second
\* reading with the digest its listing took and raises a FormatError
\* where they differ, so registry.publish is not reached; else the
\* captured archive, the folder as the publication began, is uploaded.
Effect(s, e) ==
  CASE e.event = "publish" -> [held |-> TRUE, sent |-> FALSE, release |-> Missing]
    [] e.event = "finish" /\ s = "edited" -> [sent |-> FALSE, release |-> Missing]
    [] e.event = "finish" /\ s # "edited" -> [sent |-> TRUE, release |-> "begun"]
    [] OTHER -> <<>>

After(s, e) ==
  CASE e.event = "publish" -> "capturing"
    [] e.event = "rewrite" /\ s = "idle" -> "idle"
    [] e.event = "rewrite" /\ s # "idle" -> "edited"
    [] e.event = "finish" -> "idle"
    [] OTHER -> s

\* environments-93, its trigger: a publication of a package's folder
\* runs, at its beginning and its going on alike.
When(e) == e.event = "publish" \/ e.event = "finish"

\* environments-93 has no Where or While clause.
While(s, e) == TRUE

\* environments-93: where a file held other bytes at the capture's last
\* reading than at its first, nothing goes up; otherwise a release that
\* goes up holds what the capture read, the folder as it began.
Shall(s, e, f) ==
  /\ (e.event = "finish" /\ s = "edited") => f.sent = FALSE
  /\ ~(e.event = "finish" /\ s = "edited") => (f.sent = TRUE => f.release = "begun")
====
