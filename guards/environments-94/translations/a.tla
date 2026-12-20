\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* `stage`: "none" where no `spex publish` waits, "first" where one waits
\* once its capture has read every file of the folder, "second" where it
\* waits before reading a file again. `apart`: the files that, while it
\* waits, hold other bytes than the capture first read. A publication
\* reads the folder afresh (src/commands/publish.ts,
\* src/lib/environment/archive.ts), so nothing else is kept.
Start == [stage |-> "none", apart |-> {}]

\* A `spex publish` or a host's publication begins only where none waits;
\* the person may rewrite or put back a file at any time.
Legal(s, e) ==
  CASE e.event \in {"publish", "supply"} -> s.stage = "none"
    [] e.event \in {"rewrite", "restore"} -> TRUE
    [] e.event = "proceed" -> s.stage = "first"
    [] e.event = "finish" -> s.stage # "none"
    [] OTHER -> FALSE

\* src/lib/environment/archive.ts, preparePublication: readReleaseData
\* (src/lib/environment/format.ts) reads each file once with readFile, in
\* name order, and keeps its bytes, from which the manifest is parsed and
\* checkRelease checks every file; each file is then read again with
\* readFile, README.md first, and a digest other than the first reading's
\* throws "changed while preparing publication" before anything is
\* packed. With an org and license supplied, setPublicationFields keeps
\* the line `org: acme` as it is, the value already being "acme", and
\* replaces the text `Apache-2.0` that `spex export` wrote with `"MIT"`,
\* the value written as a JSON string, the line's CR kept; the archive
\* packed from those bytes is compared with the captured files and the
\* host uploads it. So `proceed` reads nothing before its next wait,
\* `finish` uploads the folder as begun unless a file is still apart, and
\* `supply` uploads it as begun but for that one value's text.
Effect(s, e) ==
  CASE e.event = "publish" -> [held |-> TRUE, sent |-> FALSE, release |-> Missing]
    [] e.event = "proceed" -> [held |-> TRUE, sent |-> FALSE, release |-> Missing]
    [] e.event = "finish" ->
         IF s.apart = {}
         THEN [sent |-> TRUE, release |-> "begun", seen |-> FALSE]
         ELSE [sent |-> FALSE, release |-> Missing, seen |-> TRUE]
    [] e.event = "supply" -> [sent |-> TRUE, release |-> "supplied"]
    [] OTHER -> <<>>

\* A rewrite while a publication waits sets the file apart; putting it
\* back as the publication began joins it again; neither matters while
\* none waits, the next publication beginning with the folder as it is.
After(s, e) ==
  CASE e.event = "publish" -> [stage |-> "first", apart |-> {}]
    [] e.event = "proceed" -> [stage |-> "second", apart |-> s.apart]
    [] e.event = "finish" -> [stage |-> "none", apart |-> {}]
    [] e.event = "rewrite" /\ s.stage # "none" -> [stage |-> s.stage, apart |-> s.apart \cup {e.file}]
    [] e.event = "restore" /\ s.stage # "none" -> [stage |-> s.stage, apart |-> s.apart \ {e.file}]
    [] OTHER -> s

\* environments-93: "When a publication of a package's folder runs",
\* `spex publish`'s or a host's.
When(e) == e.event \in {"publish", "proceed", "finish", "supply"}

\* environments-93 states no Where or While clause.
While(s, e) == TRUE

\* environments-93: each file uploaded holds "the bytes its capture of the
\* release read", the folder as the publication began, since the capture
\* reads every file once before any rewrite during it; where the
\* publication "explicitly supplies an org and license", as `supply`
\* does, "the text of each such value is replaced in `meta.yaml` by the
\* value written as a JSON string where that file holds another, or
\* added ...", "nothing else in it changing", which `supplied` names;
\* and nothing goes up "where any reading of a file by the capture ...
\* returned other bytes than its first reading", reported as `seen` at
\* `finish`.
Shall(s, e, f) ==
  f.sent = TRUE =>
    /\ f.release = (IF e.event = "supply" THEN "supplied" ELSE "begun")
    /\ (e.event = "finish" => f.seen = FALSE)
====
