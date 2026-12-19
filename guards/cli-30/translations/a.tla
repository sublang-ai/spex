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
\* and the Space issues it a pair other than the slot's, its secrets
\* being new (binding.yaml); the record fails only for a login waiting
\* for it.
Legal(s, e) ==
  CASE e.event = "outside" -> TRUE
    [] e.event = "signin" -> ~s.waiting /\ e.issued # s.slot
    [] e.event = "fail" -> s.waiting

\* src/commands/login.ts, the rollback after updateHomeFile throws:
\* credentials.replace(issued, held) succeeds only while the slot holds
\* the issued pair in all three fields (src/lib/git-host.ts,
\* fileCredentialStore.replace, samePair) and the store takes the file's
\* lock, else it throws CredentialsBusy with nothing written; only after
\* it succeeded is the issued pair revoked through heldOnly.
Rolls(s, e) == ~e.busy /\ s.slot = s.issued

Effect(s, e) ==
  CASE e.event = "outside" -> <<>>
    \* src/lib/git-host.ts, publish: the issued pair stored in place of
    \* the pair beginSignIn read; nothing writes in between here.
    [] e.event = "signin" -> [slot |-> e.issued]
    [] e.event = "fail" ->
         IF Rolls(s, e)
         THEN [slot |-> s.held, revoked |-> {s.issued}]
         ELSE [slot |-> s.slot, revoked |-> {}]

After(s, e) ==
  CASE e.event = "outside" -> [s EXCEPT !.slot = e.pair]
    \* login.ts: the client's replace wrapper keeps held = expected and
    \* issued = next of the flow's successful write.
    [] e.event = "signin" -> [slot |-> e.issued, waiting |-> TRUE, held |-> s.slot, issued |-> e.issued]
    [] e.event = "fail" ->
         [slot |-> IF Rolls(s, e) THEN s.held ELSE s.slot, waiting |-> FALSE, held |-> Missing, issued |-> Missing]

\* cli-29: when the login cannot record the account,
When(e) == e.event = "fail"
\* while its device sign-in has stored the pair the Space issued it,
While(s, e) == s.waiting
\* put the displaced pair back only by a write in place of the issued
\* pair, made where the slot still holds it and its file's lock is
\* taken, asking revocation of the issued pair alone once it is made:
\* the table's two rows.
Shall(s, e, f) ==
  IF s.slot = s.issued /\ ~e.busy
  THEN f.slot = s.held /\ f.revoked = {s.issued}
  ELSE f.slot = s.slot /\ f.revoked = {}
====
