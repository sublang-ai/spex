\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: the Space's slot, whether a login has stored its
\* issued pair and waits for its record, the pair that login displaced
\* and the pair it was issued.
Start == [slot |-> Missing, waiting |-> FALSE, held |-> Missing, issued |-> Missing]

\* An outside writer can act at any time; one login runs at a time
\* (binding.yaml); the record fails only for a login waiting for it.
Legal(s, e) ==
  CASE e.event = "outside" -> TRUE
    [] e.event = "signin" -> ~s.waiting
    [] e.event = "fail" -> s.waiting

\* src/commands/login.ts, the rollback after updateHomeFile throws:
\* credentials.replace(issued, held) succeeds only while the slot holds
\* the issued pair (src/lib/git-host.ts, fileCredentialStore.replace),
\* and only then is the issued pair revoked through heldOnly.
Rolls(s) == s.slot = s.issued

Effect(s, e) ==
  CASE e.event = "outside" -> <<>>
    \* src/lib/git-host.ts, publish: the issued pair stored in place of
    \* the pair beginSignIn read; nothing writes in between here.
    [] e.event = "signin" -> [slot |-> e.issued]
    [] e.event = "fail" ->
         IF Rolls(s)
         THEN [slot |-> s.held, revoked |-> {s.issued}]
         ELSE [slot |-> s.slot, revoked |-> {}]

After(s, e) ==
  CASE e.event = "outside" -> [s EXCEPT !.slot = e.pair]
    \* login.ts: the client's replace wrapper keeps held = expected and
    \* issued = next of the flow's successful write.
    [] e.event = "signin" -> [slot |-> e.issued, waiting |-> TRUE, held |-> s.slot, issued |-> e.issued]
    [] e.event = "fail" ->
         [slot |-> IF Rolls(s) THEN s.held ELSE s.slot, waiting |-> FALSE, held |-> Missing, issued |-> Missing]

\* cli-29: when the login cannot record the account,
When(e) == e.event = "fail"
\* while its device sign-in has stored the pair the Space issued it,
While(s, e) == s.waiting
\* undo that sign-in only while the slot still holds the issued pair,
\* revoking no other pair: the table's two rows.
Shall(s, e, f) ==
  IF s.slot = s.issued
  THEN f.slot = s.held /\ f.revoked = {s.issued}
  ELSE f.slot = s.slot /\ f.revoked = {}
====
