---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

(* What one of the two files holds, as a record, so that absence, a text   *)
(* someone else gave and the bytes this command wrote never compare equal. *)
Absent == [kind |-> "absent", text |-> ""]
Given(t) == [kind |-> "text", text |-> t]
\* Declaration, text: a command writes other bytes than any text.
Ours == [kind |-> "written", text |-> ""]

\* What a file holds once someone else wrote it, or removed it where `to` is missing.
FromElse(to) == IF to \in Text THEN Given(to) ELSE Absent

\* Whether an optional file param names the file `name`.
Names(param, name) == param \in File /\ param = name

\* What the file `name`, now holding `held`, holds once the edit a param names is made:
\* someone else gives the named file the text "second".
Edited(held, param, name) == IF Names(param, name) THEN Given("second") ELSE held

\* Declaration, content: the bytes this command wrote there, else what someone else last left there.
Label(held) == IF held = Ours THEN "written" ELSE "kept"

(* The state: how far the command is; whether it is an add, else an update; *)
(* what each file holds; and what the command last read or wrote there.     *)
(* phase: "before", then "index", then "archive", then "ended".             *)
Blank(phase) ==
  [phase |-> phase, add |-> FALSE,
   requests |-> Absent, lock |-> Absent,
   requestsSeen |-> Absent, lockSeen |-> Absent]

Start == Blank("before")

\* settle.ts checkInputs, install.ts assertCurrent: both files as last read or written.
Unmoved(s) == s.requests = s.requestsSeen /\ s.lock = s.lockSeen

Legal(s, e) ==
  \* Declaration, edit: someone else edits while the command waits.
  CASE e.event = "edit" -> s.phase \in {"index", "archive"}
    \* Declaration, begin: one command; only an add begins with no files, and only an add
    \* waits to word its request.
    [] e.event = "begin" ->
         /\ s.phase = "before"
         /\ (e.fresh => e.add)
         /\ (e.early \in File => e.add)
    \* Declaration, resolve: an update does not write spex.yaml, so it never comes to that write.
    [] e.event = "resolve" ->
         /\ s.phase = "index"
         /\ (Names(e.atWrite, "requests") => s.add)
    \* Declaration, finish: only a command that waits for an archive gets one.
    [] e.event = "finish" -> s.phase = "archive"

(* begin: what stands as the command begins. *)
AtBegin(e) == IF e.fresh THEN Absent ELSE Given("first")

(* resolve: whether the command then waits for an archive, and what each file holds. *)
Resolved(s, e) ==
  LET requestsAt == Edited(s.requests, e.atWrite, "requests")
      lockAt == Edited(s.lock, e.atWrite, "lock")
  IN
  \* settle.ts settle: the finally of the resolution runs checkInputs; a changed input
  \* ends the command before it comes to any write.
  IF ~Unmoved(s)
  THEN [waits |-> FALSE, requests |-> s.requests, lock |-> s.lock]
  ELSE IF s.add
  THEN
    \* settle.ts settle, files.ts publish: spex.yaml is written first, under the version the
    \* add read; a conflict ends the command.
    IF requestsAt # s.requestsSeen
    THEN [waits |-> FALSE, requests |-> requestsAt, lock |-> s.lock]
    \* settle.ts settle, lock.ts writeLock: spex.lock next, under its version. failedWrite
    \* undoes nothing at a conflict (writeFailure gives null), so spex.yaml stays as written.
    ELSE IF lockAt # s.lockSeen
    THEN [waits |-> FALSE, requests |-> Ours, lock |-> lockAt]
    \* install.ts fetchMissing: on to the archive.
    ELSE [waits |-> TRUE, requests |-> Ours, lock |-> Ours]
  ELSE
    \* settle.ts settle with no edit: an update writes spex.lock alone.
    IF lockAt # s.lockSeen
    THEN [waits |-> FALSE, requests |-> s.requests, lock |-> lockAt]
    ELSE [waits |-> TRUE, requests |-> s.requests, lock |-> Ours]

(* finish: what a file is found to hold, where `held` is what stands at the  *)
(* first placed write and `seen` what the command last read or wrote there.  *)
\* settle.ts failedWrite, files.ts writeVersionedBytes and removeVersioned: an undo gives a file
\* back its prior bytes, or its absence, only where it still holds what the command wrote.
\* The command wrote it only while it held those prior bytes, so they are what someone else
\* last gave it or what stood as the command began: "kept".
Undone(held, seen, undo) == IF undo /\ held = seen THEN "kept" ELSE Label(held)

Effect(s, e) ==
  CASE e.event = "edit" -> <<>>
    [] e.event = "begin" -> <<>>
    [] e.event = "resolve" ->
         [waits |-> Resolved(s, e).waits,
          requests |-> Label(Resolved(s, e).requests),
          lock |-> Label(Resolved(s, e).lock)]
    [] e.event = "finish" ->
         \* install.ts assertCurrent: a changed file ends the command before its placement,
         \* so nobody edits at that write, and failedWrite undoes nothing at a conflict.
         IF ~Unmoved(s)
         THEN [requests |-> Label(s.requests), lock |-> Label(s.lock)]
         \* settle.ts failedWrite: a denied placement is undone for an add only, each file apart;
         \* an update carries no edit and undoes nothing.
         ELSE [requests |-> Undone(Edited(s.requests, e.late, "requests"), s.requestsSeen, e.denied /\ s.add),
               lock |-> Undone(Edited(s.lock, e.late, "lock"), s.lockSeen, e.denied /\ s.add)]

After(s, e) ==
  \* Declaration, edit.
  CASE e.event = "edit" ->
         IF e.lock
         THEN [s EXCEPT !.lock = FromElse(e.to)]
         ELSE [s EXCEPT !.requests = FromElse(e.to)]
    \* add.ts add: spex.yaml is read once, before the wait that words the request, and settle.ts
    \* settle takes that reading; spex.lock is read again in settle, after that wait.
    [] e.event = "begin" ->
         [phase |-> "index", add |-> e.add,
          requests |-> Edited(AtBegin(e), e.early, "requests"),
          lock |-> Edited(AtBegin(e), e.early, "lock"),
          requestsSeen |-> AtBegin(e),
          lockSeen |-> Edited(AtBegin(e), e.early, "lock")]
    \* settle.ts settle: where the command goes on, each file it wrote is last known as written.
    [] e.event = "resolve" ->
         IF Resolved(s, e).waits
         THEN [phase |-> "archive", add |-> s.add,
               requests |-> Resolved(s, e).requests,
               lock |-> Resolved(s, e).lock,
               requestsSeen |-> Resolved(s, e).requests,
               lockSeen |-> Resolved(s, e).lock]
         ELSE Blank("ended")
    \* Declaration, begin: nothing follows the end of the command.
    [] e.event = "finish" -> Blank("ended")

\* cli-31: when the command writes, restores or removes spex.yaml or spex.lock. It can do so
\* only as it goes on, once the index or the archive has arrived.
When(e) == e.event \in {"resolve", "finish"}

\* cli-31 has no Where or While clause.
While(s, e) == TRUE

\* cli-31: the command changes a file only while it still holds, or still lacks, what the command
\* last read or wrote there; otherwise the file is left as it stands, which is as someone else
\* last left it.
Respects(held, seen, found) == held = seen \/ found = "kept"

Shall(s, e, f) ==
  \* cli-31 at the write of a file: any content but "kept" says that the command came to that
  \* write, and so after the edit just before it.
  CASE e.event = "resolve" ->
         /\ Respects(Edited(s.requests, e.atWrite, "requests"), s.requestsSeen, f.requests)
         /\ Respects(Edited(s.lock, e.atWrite, "lock"), s.lockSeen, f.lock)
    \* cli-31 after the archive: the edit at the placement is made only where the command comes
    \* so far, which is where neither file differs (declaration, finish).
    [] e.event = "finish" ->
         IF Unmoved(s)
         THEN /\ Respects(Edited(s.requests, e.late, "requests"), s.requestsSeen, f.requests)
              /\ Respects(Edited(s.lock, e.late, "lock"), s.lockSeen, f.lock)
         ELSE /\ Respects(s.requests, s.requestsSeen, f.requests)
              /\ Respects(s.lock, s.lockSeen, f.lock)
    [] OTHER -> TRUE
====
