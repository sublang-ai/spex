\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* State: <<the pair in the slot of local/credentials.yaml, the pending
\* login's displaced pair, its issued pair, its phase>>. The phase is
\* "idle" where no login runs, "recording" where a login's flow stored
\* its pair and its record is pending, and "revoking" where a login
\* awaits the Space's answer to a revoke request.
Slot(s) == s[1]
Displaced(s) == s[2]
Issued(s) == s[3]
Phase(s) == s[4]

Start == <<Missing, Missing, Missing, "idle">>

\* Other processes write whenever they like; login.ts runs one login at
\* a time, the Space never issuing the pair already stored; a record
\* fails only while one is pending; an answer comes only to a request.
Legal(s, e) ==
  CASE e.event = "outside" -> TRUE
    [] e.event = "signin" -> Phase(s) = "idle" /\ Slot(s) # e.issued
    [] e.event = "fail" -> Phase(s) = "recording"
    [] e.event = "answer" -> Phase(s) = "revoking"

\* login.ts: `if (issued && credentials.replace(issued, held))` then
\* `await clientOf(origin, heldOnly(issued)).signOut()`: the store's
\* replace compares every field in one step under the file's lock
\* (git-host.ts), throwing with nothing written on a held lock; the
\* revoke request follows the write.
Undoes(s, e) == e.busy = FALSE /\ Slot(s) = Issued(s)

Effect(s, e) ==
  CASE e.event = "outside" -> <<>>
    [] e.event = "signin" -> [slot |-> e.issued]
    [] e.event = "fail" ->
         [slot |-> IF Undoes(s, e) THEN Displaced(s) ELSE Slot(s),
          revoked |-> IF Undoes(s, e) THEN {Issued(s)} ELSE {}]
    [] e.event = "answer" -> [slot |-> Slot(s), revoked |-> {}]

After(s, e) ==
  CASE e.event = "outside" -> <<e.pair, Displaced(s), Issued(s), Phase(s)>>
    \* git-host.ts publish: replace(expected, issued); login.ts keeps
    \* expected as held and next as issued.
    [] e.event = "signin" -> <<e.issued, Slot(s), e.issued, "recording">>
    [] e.event = "fail" ->
         IF Undoes(s, e)
         THEN <<Displaced(s), Missing, Missing, "revoking">>
         ELSE <<Slot(s), Missing, Missing, "idle">>
    [] e.event = "answer" -> <<Slot(s), Displaced(s), Issued(s), "idle">>

\* cli-29.
When(e) == e.event = "fail"
While(s, e) == Phase(s) = "recording"
Shall(s, e, f) ==
  LET undone == Slot(s) = Issued(s) /\ e.busy = FALSE
  IN /\ f.slot = (IF undone THEN Displaced(s) ELSE Slot(s))
     /\ f.revoked = (IF undone THEN {Issued(s)} ELSE {})
====
