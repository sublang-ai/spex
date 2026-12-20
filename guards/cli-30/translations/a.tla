\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: the Space's slot, whether a login has stored its
\* issued pair and waits for its record, the pair that login displaced,
\* the pair it was issued, and whether a login awaits the Space's answer
\* to the revocation it asked.
Start == [slot |-> Missing, waiting |-> FALSE, held |-> Missing, issued |-> Missing, asking |-> FALSE]

\* An outside writer can act at any time; one login runs at a time, to
\* its end, and the Space issues it a pair other than the slot's, its
\* secrets being new (binding.yaml); the record fails only for a login
\* waiting for it; the Space answers only a revocation a login awaits.
Legal(s, e) ==
  CASE e.event = "outside" -> TRUE
    [] e.event = "signin" -> ~s.waiting /\ ~s.asking /\ e.issued # s.slot
    [] e.event = "fail" -> s.waiting
    [] e.event = "answer" -> s.asking

\* src/commands/login.ts, the catch after updateHomeFile throws:
\* credentials.replace(issued, held) writes the displaced pair only
\* while the slot holds the issued pair in all three fields and the
\* store takes the file's lock (src/lib/git-host.ts, fileCredentialStore
\* .replace, samePair), else it throws CredentialsBusy with nothing
\* written; only once it returned true does signOut through heldOnly
\* send the revoke request for the issued pair, its access secret far
\* from expiry here.
Rolls(s, e) == ~e.busy /\ s.slot = s.issued

Effect(s, e) ==
  CASE e.event = "outside" -> <<>>
    \* git-host.ts, publish: the issued pair stored in place of the pair
    \* beginSignIn read; nothing writes in between here.
    [] e.event = "signin" -> [slot |-> e.issued]
    \* The event ends at the revoke request, the displaced pair already
    \* written, or at the login's end.
    [] e.event = "fail" ->
         IF Rolls(s, e)
         THEN [slot |-> s.held, revoked |-> {s.issued}]
         ELSE [slot |-> s.slot, revoked |-> {}]
    \* signOut, answered, removes the pair from heldOnly's memory alone;
    \* the login throws its refusal and ends.
    [] e.event = "answer" -> [slot |-> s.slot, revoked |-> {}]

After(s, e) ==
  CASE e.event = "outside" -> [s EXCEPT !.slot = e.pair]
    \* login.ts: the client's replace wrapper keeps held = expected and
    \* issued = next of the flow's successful write.
    [] e.event = "signin" ->
         [slot |-> e.issued, waiting |-> TRUE, held |-> s.slot, issued |-> e.issued, asking |-> FALSE]
    [] e.event = "fail" ->
         [slot |-> IF Rolls(s, e) THEN s.held ELSE s.slot, waiting |-> FALSE,
          held |-> Missing, issued |-> Missing, asking |-> Rolls(s, e)]
    [] e.event = "answer" -> [s EXCEPT !.asking = FALSE]

\* cli-29: when the login then cannot record the account,
When(e) == e.event = "fail"
\* while its device sign-in has stored the pair the Space issued it,
While(s, e) == s.waiting
\* the displaced pair is put back only by a write in place of the
\* issued pair, made where the slot holds it and its file's lock is
\* taken, and the revocation of the issued pair alone is asked only once
\* that write is made, so the slot holds the displaced pair when it is
\* asked; otherwise the slot stays and nothing is asked.
Shall(s, e, f) ==
  IF s.slot = s.issued /\ ~e.busy
  THEN f.slot = s.held /\ f.revoked = {s.issued}
  ELSE f.slot = s.slot /\ f.revoked = {}
====
