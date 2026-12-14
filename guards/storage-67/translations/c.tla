---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* git-host.ts, fileCredentialStore.entryOf: absence is null.
EmptySlot == [access |-> Missing, expiry |-> Missing, refresh |-> Missing]

\* git-host.ts, fileCredentialStore.entryOf: expiry is accessExpiresAt.
Slot(e) == [access |-> e.access, expiry |-> e.expiry, refresh |-> e.refresh]

\* git-host.ts, fileCredentialStore.entryOf: a read yields all fields or none.
WellFormed(e) ==
  /\ ((e.access = Missing) <=> (e.expiry = Missing))
  /\ ((e.access = Missing) <=> (e.refresh = Missing))

\* storage-67: no writer has read its slot yet.
Start == [waiting |-> FALSE, original |-> EmptySlot, current |-> EmptySlot]

Legal(s, e) ==
  \* storage-67: one writer begins with its own read.
  CASE e.event = "read" -> ~s.waiting /\ WellFormed(e)
    \* storage-67: the slot can change repeatedly while the writer waits.
    [] e.event = "outside" -> s.waiting /\ WellFormed(e)
    \* git-host.ts, fileCredentialStore.replace: even a stale writer can try.
    [] e.event = "commit" -> s.waiting

After(s, e) ==
  \* git-host.ts, beginSignIn, runRefresh, signOut and signOutLocally:
  \* retain the pair used by this writer, including an empty read.
  CASE e.event = "read" ->
         [waiting |-> TRUE, original |-> Slot(e), current |-> Slot(e)]
    \* storage-67: another writer changes only the current slot.
    [] e.event = "outside" ->
         [waiting |-> TRUE, original |-> s.original, current |-> Slot(e)]
    \* storage-67: this attempt ends the round.
    [] e.event = "commit" -> Start

\* git-host.ts, samePair: all three fields are Missing for a null pair.
Matches(s) ==
  /\ s.current.access = s.original.access
  /\ s.current.expiry = s.original.expiry
  /\ s.current.refresh = s.original.refresh

Effect(s, e) ==
  \* git-host.ts, fileCredentialStore.replace: compare before calling save.
  IF e.event = "commit"
  THEN
    \* git-host.ts, replace and save: storing a distinct pair publishes it.
    \* replace(null, null) only reads. Removing a present pair writes the
    \* remaining hosts through files.ts, writeApplicationBytes, or unlinks.
    [wrote   |-> Matches(s) /\ ~e.remove,
     removed |-> Matches(s) /\ e.remove /\ s.original.access # Missing]
  \* storage-67: read and outside have no effect attributed to this writer.
  ELSE <<>>

\* storage-66: the writer tries to store or remove a pair.
When(e) == e.event = "commit"

While(s, e) ==
  \* storage-66: if either slot is empty, compare presence.
  IF s.original.access = Missing \/ s.current.access = Missing
  THEN (s.original.access = Missing) # (s.current.access = Missing)
  \* storage-66: two present pairs can differ in any one field.
  ELSE
    \/ s.original.access # s.current.access
    \/ s.original.expiry # s.current.expiry
    \/ s.original.refresh # s.current.refresh

\* storage-66: even a publication undone before return touches the file.
Shall(s, e, f) == ~f.wrote /\ ~f.removed
====
