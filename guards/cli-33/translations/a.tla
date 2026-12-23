---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state:
\*   phase     - "idle": no login runs; "stored": the login's flow ended and
\*               its pair was stored, the record not yet tried; "asked": the
\*               record failed and the login awaits the answer to the
\*               revocation it asked;
\*   slot      - the pair in the Space's slot of local/credentials.yaml,
\*               Missing where it holds none;
\*   issued    - the pair the Space issued to the running login (login.ts,
\*               `issued`), Missing where none runs;
\*   displaced - the pair the sign-in displaced (login.ts, `held`), Missing
\*               where it displaced none or once it is no longer needed.
Idle(slot) ==
  [phase |-> "idle", slot |-> slot, issued |-> Missing, displaced |-> Missing]

Start == Idle(Missing)

\* login.ts, the catch around updateHomeFile, with git-host.ts,
\* fileCredentialStore.replace: the write that puts `held` back in place of
\* `issued` is made where the lock is taken and the slot holds the issued
\* pair in every field.
PutsBack(s, e) == ~e.busy /\ s.slot = s.issued

Legal(s, e) ==
  CASE \* Another process acts at any time between the login's steps.
       e.event = "outside" -> TRUE
       \* One login runs at a time, and the pair it is issued is new, so it
       \* is never the pair the slot holds as the flow starts.
    [] e.event = "signin" -> s.phase = "idle" /\ e.issued # s.slot
       \* Only a login that stored its pair can then fail to record.
    [] e.event = "fail" -> s.phase = "stored"
       \* The Space answers only a revocation that was asked and is awaited.
    [] e.event = "answer" -> s.phase = "asked"

After(s, e) ==
  CASE \* The other process stores its pair or removes the slot's.
       e.event = "outside" -> [s EXCEPT !.slot = e.pair]
       \* git-host.ts, beginSignIn and publish: the issued pair is stored in
       \* place of the pair read as the flow began; login.ts, the store given
       \* to the client keeps both sides of that write.
    [] e.event = "signin" ->
         [phase |-> "stored", slot |-> e.issued, issued |-> e.issued, displaced |-> s.slot]
    [] e.event = "fail" ->
         IF PutsBack(s, e)
         \* login.ts, credentials.replace(issued, held) gave true; then
         \* signOutWithResult asks the revocation and awaits its answer.
         THEN [phase |-> "asked", slot |-> s.displaced, issued |-> s.issued, displaced |-> Missing]
         \* git-host.ts, replace gave false on another pair or none, or threw
         \* CredentialsBusy: nothing written or asked, and the login ends.
         ELSE Idle(s.slot)
       \* git-host.ts, signOutWithResult: after the answer only the store
       \* held in memory changes (login.ts, heldOnly), and the login ends.
    [] e.event = "answer" -> Idle(s.slot)

Effect(s, e) ==
  CASE e.event = "outside" -> <<>>
       \* git-host.ts, publish: the slot holds the issued pair.
    [] e.event = "signin" -> [slot |-> After(s, e).slot]
       \* login.ts: the revocation of the issued pair is asked only after the
       \* displaced pair, or none, was put back; else none is asked.
    [] e.event = "fail" ->
         [slot |-> After(s, e).slot,
          revoked |-> IF PutsBack(s, e) THEN {s.issued} ELSE {}]
       \* login.ts: nothing further is written or asked after the answer.
    [] e.event = "answer" -> [slot |-> After(s, e).slot, revoked |-> {}]

\* cli-29, "when the login then cannot record the account in home.yaml": the
\* failed record, and the rest of the same undoing once the Space answered,
\* since the login goes on until then.
When(e) == e.event \in {"fail", "answer"}

\* cli-29, "While a Space login's device sign-in has stored the pair the Space
\* issued it in that Space's credential slot, in place of the pair the slot
\* held or of none".
While(s, e) ==
  CASE e.event = "fail" -> s.phase = "stored"
       \* The same login, still undoing that sign-in.
    [] e.event = "answer" -> s.phase = "asked"
    [] OTHER -> FALSE

\* cli-29, its table, as the record fails.
ShallAtFail(s, e, f) ==
  IF e.busy
  \* Third row: the write fails, as the credential file's lock is held past
  \* a writer's wait: the slot as it was, no revocation.
  THEN f.slot = s.slot /\ f.revoked = {}
  ELSE IF s.slot = s.issued
       \* First row: the displaced pair, or none, stands again by the time
       \* the revocation is asked, and it is of the issued pair alone.
       THEN f.slot = s.displaced /\ f.revoked = {s.issued}
       \* Second row, storage-66: another pair, a refreshed one included, or
       \* none: the slot as that process left it, no revocation.
       ELSE f.slot = s.slot /\ f.revoked = {}

\* cli-29, storage-66, after the answer: the slot stays as the write, or another
\* process since, left it, and no pair but the issued one is asked revoked.
ShallAtAnswer(s, f) ==
  f.slot = s.slot /\ f.revoked \subseteq {s.issued}

Shall(s, e, f) ==
  CASE e.event = "fail" -> ShallAtFail(s, e, f)
    [] e.event = "answer" -> ShallAtAnswer(s, f)
    [] OTHER -> TRUE
====
