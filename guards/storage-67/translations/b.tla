---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* git-host.ts entryOf and storage-19
ValidSlot(e) ==
  \/ (e.access = Missing /\ e.expiry = Missing /\ e.refresh = Missing)
  \/ (e.access \in Access /\ e.expiry \in Expiry /\ e.refresh \in Refresh)

\* git-host.ts entryOf, with the absent entry represented by three missing fields
Slot(e) == <<e.access, e.expiry, e.refresh>>

\* git-host.ts beginSignIn, runRefresh and signOutWithResult
Start == [pending |-> FALSE, original |-> <<>>, current |-> <<>>]

Legal(s, e) ==
  \* git-host.ts fileCredentialStore.read
  CASE e.event = "read" -> ~s.pending /\ ValidSlot(e)
    \* storage-19, another writer may change the slot repeatedly
    [] e.event = "outside" -> s.pending /\ ValidSlot(e)
    \* git-host.ts replace, even a failed comparison is an attempt
    [] e.event = "commit" -> s.pending

After(s, e) ==
  \* git-host.ts beginSignIn, runRefresh, signOutWithResult, environment.ts tokenAt
  CASE e.event = "read" ->
         [pending |-> TRUE, original |-> Slot(e), current |-> Slot(e)]
    \* git-host.ts save, only the slot on disk changes
    [] e.event = "outside" -> [s EXCEPT !.current = Slot(e)]
    \* git-host.ts replace ends this attempt
    [] e.event = "commit" -> Start

Effect(s, e) ==
  \* git-host.ts fileCredentialStore.replace and samePair
  IF e.event = "commit"
  THEN
    LET continuity == e.remove /\ s.original[1] = Missing
        \* git-host.ts save, reached only on a match outside the continuity check
        publish == ~continuity /\ s.current = s.original
        \* files.ts withFileLock and lockEnded keep a live local holder.
        \* git-host.ts replace(null, null) reads without locking or changing.
        unblocked == continuity /\ e.rival \in Moment /\ e.rival = "compared"
    IN [wrote |-> publish /\ ~e.remove,
        removed |-> publish /\ e.remove,
        rivalled |-> unblocked]
  \* storage-19, read and outside have no reported effects
  ELSE <<>>

\* storage-66, the original writer tries to store or remove
When(e) == e.event = "commit"

\* storage-66 and storage-67, a difference can arise inside the attempt.
\* Include a scheduled rival here so the rule judges its actual success below.
While(s, e) == s.current # s.original \/ e.rival \in Moment

\* storage-66, storage-67: a successful rival installs a different pair.
\* The original writer must make no publication, even a temporary one.
Shall(s, e, f) ==
  (s.current # s.original \/ f.rivalled) => (~f.wrote /\ ~f.removed)
====
