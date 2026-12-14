---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* src/lib/git-host.ts, fileCredentialStore.entryOf: null or all three fields.
Empty == [access |-> Missing, expiry |-> Missing, refresh |-> Missing]
Slot(e) == [access |-> e.access, expiry |-> e.expiry, refresh |-> e.refresh]

\* src/lib/git-host.ts, fileCredentialStore.entryOf
WellFormed(e) ==
  \/ Slot(e) = Empty
  \/ (e.access # Missing /\ e.expiry # Missing /\ e.refresh # Missing)

\* storage-67: no writer has read the slot yet.
Start == [pending |-> FALSE, original |-> Empty, current |-> Empty]

Legal(s, e) ==
  \* storage-67: one original read per round.
  CASE e.event = "read" -> ~s.pending /\ WellFormed(e)
    \* storage-67: another writer can change the slot repeatedly.
    [] e.event = "outside" -> s.pending /\ WellFormed(e)
    \* src/lib/git-host.ts, fileCredentialStore.replace: even a stale attempt runs.
    [] e.event = "commit" -> s.pending

After(s, e) ==
  \* src/lib/git-host.ts, beginSignIn, runRefresh, signOut and signOutRefused
  CASE e.event = "read" ->
         [pending |-> TRUE, original |-> Slot(e), current |-> Slot(e)]
    \* storage-67: an outside action leaves the original read intact.
    [] e.event = "outside" ->
         [pending |-> TRUE, original |-> s.original, current |-> Slot(e)]
    \* storage-67: the next writer starts with an independent file.
    [] e.event = "commit" -> Start

Effect(s, e) ==
  \* src/lib/git-host.ts, fileCredentialStore.read: no publication by the writer.
  CASE e.event = "read" -> <<>>
    \* storage-67: the outside action has no reported effect.
    [] e.event = "outside" -> <<>>
    \* src/lib/git-host.ts, samePair and replace: record equality includes null.
    [] e.event = "commit" ->
         LET matches == s.current = s.original
         IN
           \* src/lib/git-host.ts, save: a new pair is distinct from the original.
           [wrote |-> matches /\ ~e.remove,
            \* src/lib/git-host.ts, replace(null, null) only reads.
            \* save deletes a present slot by replacement or by unlinking.
            removed |-> matches /\ e.remove /\ s.original # Empty]

\* storage-66: the writer tries to store or remove a pair.
When(e) == e.event = "commit"

\* storage-66: a change in presence changes all three optional fields.
While(s, e) ==
  \/ s.current.access # s.original.access
  \/ s.current.expiry # s.original.expiry
  \/ s.current.refresh # s.original.refresh

\* storage-66: no publication, even one undone before the call returns.
Shall(s, e, f) == ~f.wrote /\ ~f.removed
====
