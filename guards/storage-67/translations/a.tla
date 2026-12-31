---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* git-host.ts: fileCredentialStore.entryOf, storage-19
Slot(e) == <<e.access, e.expiry, e.refresh>>
EmptySlot == <<Missing, Missing, Missing>>
WellFormed(e) ==
  \/ Slot(e) = EmptySlot
  \/ e.access \in Access /\ e.expiry \in Expiry /\ e.refresh \in Refresh

\* git-host.ts: beginSignIn, runRefresh, signOutWithResult and signOutLocally
\* Each replacement starts with its own expected value.
Start == [pending |-> FALSE, expected |-> EmptySlot, current |-> EmptySlot]

Legal(s, e) ==
  \* storage-19: a round starts with one well-formed read.
  CASE e.event = "read" -> ~s.pending /\ WellFormed(e)
    \* storage-67: arbitrary intervening writers, including restoration.
    [] e.event = "outside" -> s.pending /\ WellFormed(e)
    \* git-host.ts: replace accepts even null to null.
    [] e.event = "commit" -> s.pending

After(s, e) ==
  \* git-host.ts: read and the expected argument of replace
  CASE e.event = "read" ->
         [pending |-> TRUE, expected |-> Slot(e), current |-> Slot(e)]
    \* storage-67: an outside change does not alter the original read.
    [] e.event = "outside" -> [s EXCEPT !.current = Slot(e)]
    \* git-host.ts: replace ends this attempt. The next file is independent.
    [] e.event = "commit" -> Start

Effect(s, e) ==
  \* git-host.ts: fileCredentialStore.replace
  IF e.event = "commit" THEN
    \* git-host.ts: samePair(expected, next) takes the unlocked read path.
    IF e.remove /\ s.expected = EmptySlot THEN
      [wrote |-> FALSE, removed |-> FALSE,
       rivalled |-> e.rival \in Moment /\ e.rival = "compared"]
    ELSE
      \* git-host.ts: change locks before load. files.ts: withFileLock,
      \* lockEnded keep a live local holder even after an hour.
      \* git-host.ts: samePair compares all fields. save publishes once.
      [wrote |-> ~e.remove /\ s.current = s.expected,
       removed |-> e.remove /\ s.current = s.expected,
       rivalled |-> FALSE]
  \* git-host.ts: read and other processes have no writer effect here.
  ELSE <<>>

\* storage-66: the writer tries to store or remove.
When(e) == e.event = "commit"

\* storage-66, storage-67: a prior difference, or a chance of one
\* after comparison. Only the effect reveals whether the rival succeeded.
While(s, e) == s.current # s.expected \/ e.rival \in Moment

\* storage-66: a successful rival leaves a different pair. Neither
\* kind of publication by the original writer is allowed on a mismatch.
Shall(s, e, f) ==
  (s.current # s.expected \/ f.rivalled) => (~f.wrote /\ ~f.removed)
====
