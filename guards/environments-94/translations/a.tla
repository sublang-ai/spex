\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model keeps where `spex publish` waits and which files of the
\* folder now hold other bytes than its first reading of them:
\* `phase` is "idle" where no publication waits, "captured" where it
\* waits just after its last first reading (publish.ts reads the folder
\* through preparePublication; archive.ts, readReleaseData in format.ts
\* reads each file once), and "rereading" where it waits before its first
\* reading of a file again (archive.ts, the comparison loop of
\* preparePublication, which reads README.md first).
\* `changed` holds each file whose bytes now differ from that first
\* reading: a rewrite gives bytes never held before; a putting back
\* gives the bytes the publication's capture read, since the capture read
\* every file before the person could change one.
Start == [phase |-> "idle", changed |-> {}]

\* publish and supply run only while no publication waits; proceed goes
\* on only from the wait after the capture; finish only where one
\* waits; the person may rewrite or put back a file at any time.
Legal(s, e) ==
  CASE e.event = "publish" -> s.phase = "idle"
    [] e.event = "supply" -> s.phase = "idle"
    [] e.event = "proceed" -> s.phase = "captured"
    [] e.event = "finish" -> s.phase # "idle"
    [] OTHER -> TRUE

\* The effects the code gives.
Effect(s, e) ==
  CASE e.event = "publish" ->
         \* publish.ts: the folder as the export wrote it is a valid
         \* release, so the capture reads every file and waits.
         [held |-> TRUE, sent |-> FALSE, release |-> Missing]
    [] e.event = "proceed" ->
         \* archive.ts: nothing between the capture and the first
         \* reading again sends anything.
         [held |-> TRUE, sent |-> FALSE, release |-> Missing]
    [] e.event = "finish" ->
         \* archive.ts: each file read again is compared by its digest
         \* with its first reading, a difference refused as `changed`;
         \* otherwise the archive is packed from the first readings'
         \* bytes and uploaded.
         IF s.changed = {}
         THEN [sent |-> TRUE, release |-> "begun", seen |-> FALSE]
         ELSE [sent |-> FALSE, release |-> Missing, seen |-> TRUE]
    [] e.event = "supply" ->
         \* archive.ts: preparePublication captures the folder as it is,
         \* setPublicationFields sets the license's text alone, and the
         \* host uploads acme/kit.
         [sent |-> TRUE, release |-> "supplied"]
    [] OTHER -> <<>>

After(s, e) ==
  CASE e.event = "publish" -> [phase |-> "captured", changed |-> {}]
    [] e.event = "proceed" -> [s EXCEPT !.phase = "rereading"]
    [] e.event = "finish" -> [phase |-> "idle", changed |-> {}]
    [] e.event = "rewrite" ->
         IF s.phase = "idle" THEN s ELSE [s EXCEPT !.changed = s.changed \cup {e.file}]
    [] e.event = "restore" ->
         IF s.phase = "idle" THEN s ELSE [s EXCEPT !.changed = s.changed \ {e.file}]
    [] OTHER -> s

\* environments-93: when a publication of the package's folder runs.
When(e) == e.event \in {"publish", "proceed", "finish", "supply"}

\* environments-93 has no Where or While clause.
While(s, e) == TRUE

\* environments-93: the package manager uploads only the release it
\* checked, each file holding the bytes its capture read, but the org
\* and license a host explicitly supplies set in meta.yaml as stated;
\* and nothing where a reading by the capture returned other bytes than
\* its first reading of that file.
Shall(s, e, f) ==
  /\ f.sent = TRUE =>
       f.release = (IF e.event = "supply" THEN "supplied" ELSE "begun")
  /\ e.event = "finish" => (f.seen = TRUE => f.sent = FALSE)
====
