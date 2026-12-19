\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* State: <<what the slot of local/credentials.yaml holds, the pending
\* login's displaced pair and issued pair, or Missing for both where no
\* login waits for its record, and whether one waits>>.
Slot(s) == s[1]
Displaced(s) == s[2]
Issued(s) == s[3]
Pending(s) == s[4]

Start == <<Missing, Missing, Missing, FALSE>>

\* Another process writes whenever it likes; src/commands/login.ts runs
\* one login, whose record fails after its flow ended.
Legal(s, e) ==
  CASE e.event = "outside" -> TRUE
    [] e.event = "signin" -> Pending(s) = FALSE
    [] e.event = "fail" -> Pending(s) = TRUE

\* login.ts: `if (issued && credentials.replace(issued, held))`; the
\* store's replace compares the slot with `issued` in one step
\* (git-host.ts, fileCredentialStore), and signOut through heldOnly
\* revokes `issued` alone.
StillIssued(s) == Slot(s) = Issued(s)

Effect(s, e) ==
  CASE e.event = "outside" -> <<>>
    [] e.event = "signin" -> [slot |-> e.issued]
    [] e.event = "fail" ->
         [slot |-> IF StillIssued(s) THEN Displaced(s) ELSE Slot(s),
          revoked |-> IF StillIssued(s) THEN {Issued(s)} ELSE {}]

After(s, e) ==
  CASE e.event = "outside" -> <<e.pair, Displaced(s), Issued(s), Pending(s)>>
    \* git-host.ts publish: replace(expected, issued); the wrapper in
    \* login.ts keeps expected as held and next as issued.
    [] e.event = "signin" -> <<e.issued, Slot(s), e.issued, TRUE>>
    [] e.event = "fail" ->
         <<IF StillIssued(s) THEN Displaced(s) ELSE Slot(s), Missing, Missing, FALSE>>

\* cli-29.
When(e) == e.event = "fail"
While(s, e) == Pending(s) = TRUE
Shall(s, e, f) ==
  /\ f.slot = (IF Slot(s) = Issued(s) THEN Displaced(s) ELSE Slot(s))
  /\ f.revoked = (IF Slot(s) = Issued(s) THEN {Issued(s)} ELSE {})
====
