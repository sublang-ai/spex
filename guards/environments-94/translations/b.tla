\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* `stop`: 0 while no `spex publish` waits, 1 while it waits after its
\* first readings, 2 while it waits before its second. `touched`: the
\* files rewritten and not put back while it waits.
Start == [stop |-> 0, touched |-> {}]

Legal(s, e) ==
  IF e.event = "publish" \/ e.event = "supply" THEN s.stop = 0
  ELSE IF e.event = "proceed" THEN s.stop = 1
  ELSE IF e.event = "finish" THEN s.stop > 0
  ELSE e.event = "rewrite" \/ e.event = "restore"

\* src/commands/publish.ts asks the registry, then preparePublication
\* (src/lib/environment/archive.ts) reads each file once, checks the
\* release from those bytes, reads each file again and refuses one whose
\* digest changed, and packs the first readings, checked against them,
\* for registry.publish. A host's publication with org `acme` and license
\* `MIT` takes the same capture; setPublicationFields leaves the org's
\* line, already `acme`, and writes `"MIT"` in place of the license's
\* value text alone, every other byte of meta.yaml kept.
Effect(s, e) ==
  IF e.event = "publish" \/ e.event = "proceed"
  THEN [held |-> TRUE, sent |-> FALSE, release |-> Missing]
  ELSE IF e.event = "finish" /\ s.touched = {}
  THEN [sent |-> TRUE, release |-> "begun", seen |-> FALSE]
  ELSE IF e.event = "finish"
  THEN [sent |-> FALSE, release |-> Missing, seen |-> TRUE]
  ELSE IF e.event = "supply"
  THEN [sent |-> TRUE, release |-> "supplied"]
  ELSE <<>>

After(s, e) ==
  IF e.event = "publish" THEN [stop |-> 1, touched |-> {}]
  ELSE IF e.event = "proceed" THEN [stop |-> 2, touched |-> s.touched]
  ELSE IF e.event = "finish" THEN [stop |-> 0, touched |-> {}]
  ELSE IF s.stop = 0 THEN s
  ELSE IF e.event = "rewrite" THEN [stop |-> s.stop, touched |-> s.touched \cup {e.file}]
  ELSE IF e.event = "restore" THEN [stop |-> s.stop, touched |-> s.touched \ {e.file}]
  ELSE s

\* environments-93: "When a publication of a package's folder runs".
When(e) == e.event \in {"publish", "proceed", "finish", "supply"}

\* environments-93 has no Where or While clause.
While(s, e) == TRUE

\* environments-93: what goes up is the capture's bytes, the folder as
\* the publication began, but for "an org and license" the publication
\* "explicitly supplies", each value's text replaced "by the value
\* written as a JSON string" where `meta.yaml` holds another, "nothing
\* else in it changing", which is `supplied`; and nothing goes up where
\* "any reading of a file by the capture ... returned other bytes than
\* its first reading", which `finish` reports as `seen`.
Shall(s, e, f) ==
  /\ (f.sent = TRUE /\ e.event = "supply") => f.release = "supplied"
  /\ (f.sent = TRUE /\ e.event # "supply") => f.release = "begun"
  /\ (f.sent = TRUE /\ e.event = "finish") => f.seen = FALSE
====
