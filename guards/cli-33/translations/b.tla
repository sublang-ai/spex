---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state:
\*   slot      - the pair the Space's slot of local/credentials.yaml holds,
\*               Missing where it holds none;
\*   phase     - "ended": no login runs;
\*               "recording": the login's flow stored its pair, and the
\*               login waits for the display name before it records;
\*               "asked": the record failed, and the login awaits the
\*               Space's answer to the revocation it asked;
\*   issued    - login.ts `issued`: the pair the Space issued the running
\*               login, Missing where none runs;
\*   displaced - login.ts `held` once the flow stored its pair: the pair
\*               the slot held before, Missing where it held none or
\*               where the login no longer needs it.
Ended(slot) ==
  [slot |-> slot, phase |-> "ended", issued |-> Missing, displaced |-> Missing]

Start == Ended(Missing)

\* What can happen at all.
Legal(s, e) ==
  \* storage-19: another process writes the slot whenever it likes,
  \* whatever the slot holds.
  CASE e.event = "outside" -> TRUE
    \* One login runs at a time, and the Space issues a new pair.
    [] e.event = "signin" -> s.phase = "ended" /\ e.issued # s.slot
    \* The record can fail only once the flow stored the issued pair.
    [] e.event = "fail" -> s.phase = "recording"
    \* The Space answers only a revocation the login asked.
    [] e.event = "answer" -> s.phase = "asked"
    [] OTHER -> FALSE

\* login.ts, the catch around updateHomeFile, with git-host.ts
\* fileCredentialStore.replace: the write takes the file's lock first and
\* throws CredentialsBusy where it cannot, then compares the slot with the
\* issued pair in every field. Only where both hold is the displaced pair
\* written and the issued pair's revocation asked.
RollsBack(s, e) == ~e.busy /\ s.slot = s.issued

After(s, e) ==
  \* storage-19: a sign-in, refresh or sign-out of another process.
  CASE e.event = "outside" -> [s EXCEPT !.slot = e.pair]
    \* git-host.ts beginSignIn reads the slot, publish stores the issued
    \* pair in its place; login.ts replace keeps both sides of that write.
    [] e.event = "signin" ->
         [slot |-> e.issued, phase |-> "recording",
          issued |-> e.issued, displaced |-> s.slot]
    [] e.event = "fail" ->
         IF RollsBack(s, e)
         \* login.ts: credentials.replace(issued, held) gave true, and
         \* signOutWithResult asks the revocation with the issued pair.
         THEN [slot |-> s.displaced, phase |-> "asked",
               issued |-> s.issued, displaced |-> Missing]
         \* login.ts: replace gave false or threw; the login ends.
         ELSE Ended(s.slot)
    \* git-host.ts signOutWithResult: the pair removed then is the one
    \* heldOnly keeps in memory; login.ts then ends with its refusal.
    [] e.event = "answer" -> Ended(s.slot)
    [] OTHER -> s

Effect(s, e) ==
  CASE e.event = "outside" -> <<>>
    \* git-host.ts publish.
    [] e.event = "signin" -> [slot |-> After(s, e).slot]
    \* login.ts, the catch around updateHomeFile.
    [] e.event = "fail" ->
         [slot |-> After(s, e).slot,
          revoked |-> IF RollsBack(s, e) THEN {s.issued} ELSE {}]
    \* login.ts: nothing more is asked once the revocation is answered.
    [] e.event = "answer" -> [slot |-> After(s, e).slot, revoked |-> {}]
    [] OTHER -> <<>>

\* cli-29, "when the login then cannot record the account in home.yaml":
\* the failure, and the rest of the same undoing once the Space answered.
When(e) == e.event \in {"fail", "answer"}

\* cli-29, "While a Space login's device sign-in has stored the pair the
\* Space issued it in that Space's credential slot, in place of the pair
\* the slot held or of none".
While(s, e) ==
  IF e.event = "fail" THEN s.phase = "recording"
  ELSE IF e.event = "answer" THEN s.phase = "asked"
  ELSE FALSE

Shall(s, e, f) ==
  CASE e.event = "fail" ->
         IF s.slot = s.issued /\ ~e.busy
         \* cli-29, first row: the slot holds the issued pair in every
         \* field and the login takes the lock. The displaced pair, or
         \* none, stands as the revocation of the issued pair alone is
         \* asked.
         THEN f.slot = s.displaced /\ f.revoked = {s.issued}
         \* cli-29, second row, storage-66: another pair or none stands as
         \* its writer left it; third row, storage-19: a busy file keeps
         \* the slot as it was. No revocation is asked in either.
         ELSE f.slot = s.slot /\ f.revoked = {}
    \* cli-29, first row, to the end of the login: the slot stays as the
    \* rollback, or another process since, left it, and no pair but the
    \* issued one is ever asked to be revoked.
    [] e.event = "answer" ->
         f.slot = s.slot /\ f.revoked \subseteq {s.issued}
    [] OTHER -> TRUE
====
