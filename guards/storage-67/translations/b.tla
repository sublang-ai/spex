---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* src/lib/git-host.ts: entryOf returns either null or all three fields.
WellFormed(e) ==
  /\ ((e.access = Missing) <=> (e.expiry = Missing))
  /\ ((e.access = Missing) <=> (e.refresh = Missing))

\* src/lib/git-host.ts: entryOf maps accessExpiresAt to the expiry field.
Slot(e) == [access |-> e.access, expiry |-> e.expiry, refresh |-> e.refresh]
EmptySlot == [access |-> Missing, expiry |-> Missing, refresh |-> Missing]

\* src/lib/git-host.ts: before the writer calls credentials.read().
Start == [pending |-> FALSE, expected |-> EmptySlot, current |-> EmptySlot]

Legal(s, e) ==
  \* src/lib/git-host.ts: beginSignIn, runRefresh and signOut read the slot.
  CASE e.event = "read" -> ~s.pending /\ WellFormed(e)
    \* src/lib/git-host.ts: another writer can save while this writer waits.
    [] e.event = "outside" -> s.pending /\ WellFormed(e)
    \* src/lib/git-host.ts: replace accepts any expected pair, including null.
    [] e.event = "commit" -> s.pending

After(s, e) ==
  \* src/lib/git-host.ts: read captures the file entry as expected.
  CASE e.event = "read" ->
         [pending |-> TRUE, expected |-> Slot(e), current |-> Slot(e)]
    \* src/lib/git-host.ts: save changes the file, leaving the earlier read intact.
    [] e.event = "outside" ->
         [pending |-> TRUE, expected |-> s.expected, current |-> Slot(e)]
    \* src/lib/git-host.ts: replace completes the attempt. The next read is independent.
    [] e.event = "commit" -> Start

\* src/lib/git-host.ts: samePair compares all fields. Null has three Missing fields.
SamePair(a, b) ==
  /\ a.access = b.access
  /\ a.expiry = b.expiry
  /\ a.refresh = b.refresh

\* src/lib/git-host.ts: replace returns without calling save.
NoPublication == [wrote |-> FALSE, removed |-> FALSE]

Effect(s, e) ==
  \* src/lib/git-host.ts: read and competing saves publish nothing for this writer.
  IF e.event # "commit" THEN <<>>
  \* src/lib/git-host.ts: replace(null, null) only checks continuity.
  ELSE IF e.remove /\ s.expected.access = Missing THEN NoPublication
  \* src/lib/git-host.ts: replace checks the locked file before calling save.
  ELSE IF ~SamePair(s.current, s.expected) THEN NoPublication
  \* src/lib/git-host.ts: save deletes the slot or unlinks the last pair.
  ELSE IF e.remove THEN [wrote |-> FALSE, removed |-> TRUE]
  \* src/lib/git-host.ts: save publishes the issued pair via writeApplicationBytes.
  ELSE [wrote |-> TRUE, removed |-> FALSE]

\* storage-66: the writer tries to store or remove a pair.
When(e) == e.event = "commit"

\* storage-66: either presence differs or two present pairs differ in a field.
While(s, e) ==
  \/ (s.expected.access = Missing) # (s.current.access = Missing)
  \/ /\ s.expected.access # Missing
     /\ s.current.access # Missing
     /\ \/ s.expected.access # s.current.access
        \/ s.expected.expiry # s.current.expiry
        \/ s.expected.refresh # s.current.refresh

\* storage-66: even a publication undone before return touches the file.
Shall(s, e, f) == ~f.wrote /\ ~f.removed
====
