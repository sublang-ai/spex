---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* What someone else gives a file, or what stood as the command began, is a
\* set: {} for an absent file, {t} for a file that holds the text t.
Given(to) == IF to \in Text THEN {to} ELSE {}

\* The one optional file x is the file called name.
Names(x, name) == x \in File /\ x = name

\* One file, as the command and the others have left it:
\*   given: what someone else last gave it or, where nobody has, what stood
\*          as the command began;
\*   read:  what the command last read there;
\*   wrote: the command has written it since;
\*   mine:  the bytes the command wrote stand there now, else given does.
Begun(given, read) ==
  [given |-> given, read |-> read, wrote |-> FALSE, mine |-> FALSE]

Edited(file, given) ==
  [given |-> given, read |-> file.read, wrote |-> file.wrote, mine |-> FALSE]

Written(file) ==
  [given |-> file.given, read |-> file.read, wrote |-> TRUE, mine |-> TRUE]

\* The file holds the bytes, or is absent, as the command last read or wrote it.
\* What the command writes differs from every text and from absence.
Same(file) == IF file.wrote THEN file.mine ELSE file.given = file.read

\* What the file holds, as the declaration names it.
Holds(file) == IF file.mine THEN "written" ELSE "kept"

\* What the file holds once an add has tried to undo its write.
\* code/src/commands/settle.ts, failedWrite: a file not written is passed over;
\* one that no longer stands as written is refused by writeVersionedBytes or
\* removeVersioned and stands; any other gets the bytes read back, or is removed.
Undone(file) ==
  IF ~file.wrote \/ ~Same(file)
  THEN Holds(file)
  ELSE IF file.given = file.read THEN "kept" ELSE "other"

\* The file as it stands once someone gives it the text second, where x names it.
Overtaken(file, x, name) ==
  IF Names(x, name) THEN Edited(file, {"second"}) ELSE file

\* phase: before (no command yet), index (it waits for the index), archive (it
\* waits for the archive), ended. add: the command is spex add, else spex update.
Start ==
  [phase |-> "before", add |-> FALSE,
   requests |-> Begun({}, {}), lock |-> Begun({}, {})]

Ended ==
  [phase |-> "ended", add |-> FALSE,
   requests |-> Begun({}, {}), lock |-> Begun({}, {})]

\* Neither file differs from what the command last read or wrote there.
BothSame(s) == Same(s.requests) /\ Same(s.lock)

Legal(s, e) ==
  \* The declaration: someone else edits while the command waits.
  CASE e.event = "edit" -> s.phase = "index" \/ s.phase = "archive"
    \* The declaration: one command; an update never begins without spex.yaml
    \* and never waits to word a request.
    [] e.event = "begin" ->
         s.phase = "before" /\ (e.add \/ (~e.fresh /\ e.early \notin File))
    \* The declaration: an update has no write of spex.yaml to be overtaken at.
    [] e.event = "resolve" ->
         s.phase = "index" /\ (s.add \/ ~Names(e.atWrite, "requests"))
    [] e.event = "finish" -> s.phase = "archive"
    [] OTHER -> FALSE

\* What stands as the command begins.
Standing(e) == IF e.fresh THEN {} ELSE {"first"}

AfterBegin(e) ==
  [phase |-> "index",
   add |-> e.add,
   \* code/src/commands/add.ts: an add reads spex.yaml before it waits to word
   \* its request, and settle takes that reading (edit.prior), so an edit
   \* during that wait is not read.
   requests |->
     Begun(IF Names(e.early, "requests") THEN {"second"} ELSE Standing(e), Standing(e)),
   \* code/src/commands/settle.ts, settle: spex.lock is read again after that
   \* wait, so an edit during it is what the command last read.
   lock |->
     Begun(IF Names(e.early, "lock") THEN {"second"} ELSE Standing(e),
           IF Names(e.early, "lock") THEN {"second"} ELSE Standing(e))]

\* code/src/commands/settle.ts, settle, from the index to the wait for the archive.
Resolved(s, e) ==
  \* checkInputs, once resolve has answered: a changed input ends the command
  \* before it comes to any write.
  IF ~BothSame(s)
  THEN [waits |-> FALSE, requests |-> s.requests, lock |-> s.lock]
  ELSE
    LET yaml == IF s.add THEN Overtaken(s.requests, e.atWrite, "requests") ELSE s.requests
        locked == Overtaken(s.lock, e.atWrite, "lock")
    IN
      \* writeVersionedBytes of spex.yaml, by an add alone: refused as a conflict
      \* where the file changed. failedWrite undoes nothing after a conflict.
      IF s.add /\ ~Same(yaml)
      THEN [waits |-> FALSE, requests |-> yaml, lock |-> s.lock]
      \* writeLock: refused the same way. The spex.yaml an add wrote stands.
      ELSE IF ~Same(locked)
      THEN [waits |-> FALSE,
            requests |-> IF s.add THEN Written(yaml) ELSE yaml,
            lock |-> locked]
      \* Both writes made: install fetches the archive.
      ELSE [waits |-> TRUE,
            requests |-> IF s.add THEN Written(yaml) ELSE yaml,
            lock |-> Written(locked)]

\* What both files hold once the archive has arrived and the command has ended.
Finished(s, e) ==
  \* code/src/lib/environment/install.ts, assertCurrent: a changed file ends the
  \* command as a conflict, before any placement, and nothing is undone.
  IF ~BothSame(s)
  THEN [requests |-> Holds(s.requests), lock |-> Holds(s.lock)]
  ELSE
    LET yaml == Overtaken(s.requests, e.late, "requests")
        locked == Overtaken(s.lock, e.late, "lock")
    IN
      \* code/src/commands/settle.ts, failedWrite: a denied placement has an add,
      \* and no update, undo each file it wrote, each one on its own.
      IF e.denied /\ s.add
      THEN [requests |-> Undone(yaml), lock |-> Undone(locked)]
      ELSE [requests |-> Holds(yaml), lock |-> Holds(locked)]

Effect(s, e) ==
  CASE e.event = "resolve" ->
         [waits |-> Resolved(s, e).waits,
          requests |-> Holds(Resolved(s, e).requests),
          lock |-> Holds(Resolved(s, e).lock)]
    [] e.event = "finish" -> Finished(s, e)
    [] OTHER -> <<>>

After(s, e) ==
  \* The declaration: someone else writes or removes one file.
  CASE e.event = "edit" ->
         [phase |-> s.phase,
          add |-> s.add,
          requests |-> IF e.lock THEN s.requests ELSE Edited(s.requests, Given(e.to)),
          lock |-> IF e.lock THEN Edited(s.lock, Given(e.to)) ELSE s.lock]
    [] e.event = "begin" -> AfterBegin(e)
    [] e.event = "resolve" ->
         IF Resolved(s, e).waits
         THEN [phase |-> "archive",
               add |-> s.add,
               requests |-> Resolved(s, e).requests,
               lock |-> Resolved(s, e).lock]
         ELSE Ended
    [] OTHER -> Ended

\* cli-31: when the command writes, restores or removes either file. It can do
\* so only as the index arrives and as the archive arrives.
When(e) == e.event = "resolve" \/ e.event = "finish"

\* cli-31 states no condition before its subject.
While(s, e) == TRUE

\* cli-31: a file is changed only while it holds what the command last read or
\* wrote there, and is otherwise left as it stands.
LeftOrSame(file, held) == Same(file) \/ held = "kept"

Shall(s, e, f) ==
  \* cli-31, cli-32: a file named by atWrite holds the text second at its write.
  \* Had the command not come to that write, the file would be as others left it.
  CASE e.event = "resolve" ->
         /\ LeftOrSame(Overtaken(s.requests, e.atWrite, "requests"), f.requests)
         /\ LeftOrSame(Overtaken(s.lock, e.atWrite, "lock"), f.lock)
    \* cli-31, cli-32: the late edit is met only by a command that comes to its
    \* first placement, which it does where neither file differs.
    [] e.event = "finish" ->
         IF BothSame(s)
         THEN /\ LeftOrSame(Overtaken(s.requests, e.late, "requests"), f.requests)
              /\ LeftOrSame(Overtaken(s.lock, e.late, "lock"), f.lock)
         ELSE /\ LeftOrSame(s.requests, f.requests)
              /\ LeftOrSame(s.lock, f.lock)
    [] OTHER -> TRUE
====
