\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* A state is a record:
\* `waits` - whether a `spex publish` waits, held by the binding;
\* `again` - whether it went on with `proceed` and waits before reading
\*   a file a second time;
\* `differ` - the files whose bytes in the folder are not those the
\*   publication's capture read first (format.ts, readReleaseData, reads
\*   every file once before the person can change one, so a putting back
\*   returns a file to its first reading's bytes).
Start == [waits |-> FALSE, again |-> FALSE, differ |-> {}]

Legal(s, e) ==
  IF e.event \in {"publish", "supply"} THEN ~s.waits
  ELSE IF e.event = "proceed" THEN s.waits /\ ~s.again
  ELSE IF e.event = "finish" THEN s.waits
  ELSE TRUE

\* Whether the uploads go out: archive.ts, preparePublication reads each
\* file again and refuses where its digest is not its first reading's.
Clean(s) == s.differ = {}

Effect(s, e) ==
  IF e.event \in {"publish", "proceed"}
  THEN
    \* publish.ts and archive.ts: the publication reaches the next wait
    \* without sending.
    [held |-> TRUE, sent |-> FALSE, release |-> Missing]
  ELSE IF e.event = "finish"
  THEN
    \* archive.ts: packFiles from the captured bytes, uploaded only
    \* where no reading again differed.
    [sent |-> Clean(s), release |-> IF Clean(s) THEN "begun" ELSE Missing, seen |-> ~Clean(s)]
  ELSE IF e.event = "supply"
  THEN
    \* archive.ts: setPublicationFields changes only the license's value
    \* text in the captured meta.yaml; the host sends that archive.
    [sent |-> TRUE, release |-> "supplied"]
  ELSE <<>>

After(s, e) ==
  IF e.event = "publish" THEN [waits |-> TRUE, again |-> FALSE, differ |-> {}]
  ELSE IF e.event = "proceed" THEN [s EXCEPT !.again = TRUE]
  ELSE IF e.event = "finish" THEN Start
  ELSE IF e.event = "rewrite" /\ s.waits THEN [s EXCEPT !.differ = @ \cup {e.file}]
  ELSE IF e.event = "restore" /\ s.waits THEN [s EXCEPT !.differ = @ \ {e.file}]
  ELSE s

\* environments-93, its When clause: a publication of the folder runs,
\* by `spex publish` or a host supplying its org and license.
When(e) == e.event \in {"publish", "proceed", "finish", "supply"}

\* environments-93 states no precondition.
While(s, e) == TRUE

\* environments-93, its shall clause: what goes up is the checked
\* release as captured, with only a supplied org and license set in its
\* meta.yaml, and nothing goes up where a reading by the capture returned
\* other bytes than its first reading.
Shall(s, e, f) ==
  CASE e.event = "finish" ->
         /\ f.sent => f.release = "begun"
         /\ f.seen => ~f.sent
    [] e.event = "supply" -> f.sent => f.release = "supplied"
    [] OTHER -> f.sent => f.release = "begun"
====
