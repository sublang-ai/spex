---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model state is one round of one writer to one slot.
\*   active: whether the writer has read the slot and not yet committed.
\*   read:   the pair of its original read (expected in git-host.ts, replace).
\*   slot:   the pair the file holds in this slot now.
\* A pair is the three fields of storage-19; an empty slot has all three missing.
Pair(a, x, r) == [access |-> a, expiry |-> x, refresh |-> r]

NoPair == Pair(Missing, Missing, Missing)

\* storage-19: a well-formed slot has all three fields or none.
WellFormed(p) ==
  \/ p.access = Missing /\ p.expiry = Missing /\ p.refresh = Missing
  \/ p.access # Missing /\ p.expiry # Missing /\ p.refresh # Missing

PairOf(e) == Pair(e.access, e.expiry, e.refresh)

\* git-host.ts, samePair: two pairs are one when every field is equal, and an
\* empty slot is the same only as an empty slot. With all fields or none
\* missing, equality of the three fields says both.
SamePair(p, q) ==
  /\ p.access = q.access
  /\ p.expiry = q.expiry
  /\ p.refresh = q.refresh

\* ---- The model ----

Start == [active |-> FALSE, read |-> NoPair, slot |-> NoPair]

Legal(s, e) ==
  \* A round starts with the original read; no other round is open.
  CASE e.event = "read" -> ~s.active /\ WellFormed(PairOf(e))
    \* Another writer acts between the original read and the commit.
    [] e.event = "outside" -> s.active /\ WellFormed(PairOf(e))
    \* commit: the writer that read now stores or removes, whatever it read.
    \* A sign-out that read an empty slot still calls replace(null, null)
    \* (git-host.ts, signOutWithResult).
    [] OTHER -> s.active

After(s, e) ==
  \* git-host.ts, read: entryOf(load()) gives the pair the file holds.
  CASE e.event = "read" -> [active |-> TRUE, read |-> PairOf(e), slot |-> PairOf(e)]
    \* The slot alone changes; the writer keeps what it read.
    [] e.event = "outside" -> [active |-> TRUE, read |-> s.read, slot |-> PairOf(e)]
    \* commit ends the round, and the next has an independent initial file.
    [] OTHER -> Start

\* git-host.ts, replace, first line: with the expected and the next pair the
\* same, it only reads and takes no lock. A stored pair is newly issued, so
\* this is only a removal by a writer that read an empty slot.
OnlyReads(s, e) == e.remove /\ s.read.access = Missing

Effect(s, e) ==
  CASE e.event = "read" -> <<>>
    [] e.event = "outside" -> <<>>
    [] OTHER ->
         [ \* git-host.ts, replace: inside change, the slot is loaded and compared
           \* under the lock, and save publishes the pair only where it matches.
           wrote |-> ~e.remove /\ SamePair(s.slot, s.read),
           \* git-host.ts, save with no next pair: the entry is deleted, and the
           \* file is published without it, or unlinked with the last pair.
           removed |-> e.remove /\ s.read.access # Missing /\ SamePair(s.slot, s.read),
           \* files.ts, withFileLock and lockEnded: a running process of this
           \* machine keeps its lock however long it holds it, so a rival waits
           \* a second and fails, whether the comparison matches or not.
           \* Only where the writer takes no lock does a rival get in: just after
           \* the read for the comparison. That writer changes nothing, so it
           \* meets no rival at its first change.
           rivalled |-> OnlyReads(s, e) /\ e.rival # Missing /\ e.rival = "compared" ]

\* ---- The rule, storage-66 ----

\* storage-66: the slot differs from the original read of the writer in whether
\* a pair is present or in its access secret, access expiry or refresh secret.
Differs(s) ==
  \/ (s.slot.access = Missing) # (s.read.access = Missing)
  \/ s.slot.access # s.read.access
  \/ s.slot.expiry # s.read.expiry
  \/ s.slot.refresh # s.read.refresh

\* storage-66: when the writer tries to store or remove a pair.
When(e) == e.event = "commit"

\* storage-66: while the slot differs, whether it changed before the writer
\* compared it (it differs already) or after (a rival signs in during the
\* attempt, storing a pair that differs from the original read).
While(s, e) == Differs(s) \/ e.rival # Missing

\* storage-66: leave the credential file untouched. The slot differs where it
\* did before the attempt, or where the sign-in of the rival changed the file.
\* storage-67: a rival that is kept out changes nothing, so the slot still
\* matches the original read and the writer may change the file.
Shall(s, e, f) == (Differs(s) \/ f.rivalled) => (~f.wrote /\ ~f.removed)
====
