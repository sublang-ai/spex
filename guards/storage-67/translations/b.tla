---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* A slot of the credential file, or what a writer read there: the three
\* fields of a pair, or all three Missing where no pair is present.
NoPair == [access |-> Missing, expiry |-> Missing, refresh |-> Missing]

PairOf(e) == [access |-> e.access, expiry |-> e.expiry, refresh |-> e.refresh]

Present(p) == p.access # Missing

\* The declaration, event read: a well-formed slot has all three fields or none.
WellFormed(e) ==
  \/ e.access # Missing /\ e.expiry # Missing /\ e.refresh # Missing
  \/ e.access = Missing /\ e.expiry = Missing /\ e.refresh = Missing

\* ---------------------------------------------------------------------
\* The model.

\* open: whether a writer has read and not yet attempted its change.
\* original: what that writer read, the argument `expected` of replace.
\* slot: what stands in the slot of the credential file now.
Start == [open |-> FALSE, original |-> NoPair, slot |-> NoPair]

Legal(s, e) ==
  \* The declaration: no other round starts until this writer finishes.
  CASE e.event = "read" -> ~s.open /\ WellFormed(e)
    \* The declaration: an outside action comes between read and commit.
    [] e.event = "outside" -> s.open /\ WellFormed(e)
    \* The declaration: the writer that read attempts its change, whatever
    \* the slot holds by then and whether a rival comes or not.
    [] OTHER -> s.open

\* code/src/lib/git-host.ts, samePair: no pair equals only no pair, and two
\* pairs are one where all three fields are equal.
SamePair(p, q) ==
  IF ~Present(p) \/ ~Present(q)
  THEN ~Present(p) /\ ~Present(q)
  ELSE p.access = q.access /\ p.expiry = q.expiry /\ p.refresh = q.refresh

\* code/src/lib/git-host.ts, fileCredentialStore, replace, first line: where
\* `expected` and `next` are the same, the slot is only read, under no lock.
\* A newly issued pair is distinct from the original read, so this is only a
\* removal by a writer that read an empty slot.
OnlyReads(s, e) == e.remove /\ ~Present(s.original)

\* code/src/lib/git-host.ts, fileCredentialStore, replace, inside change: the
\* slot is read again under the lock, and saved only where it is the same
\* pair as `expected`.
Changes(s, e) == ~OnlyReads(s, e) /\ SamePair(s.slot, s.original)

Effect(s, e) ==
  CASE e.event = "read" -> <<>>
    [] e.event = "outside" -> <<>>
    [] OTHER ->
         \* code/src/lib/git-host.ts, save: a pair is published by one rename.
         [wrote |-> Changes(s, e) /\ ~e.remove,
          \* code/src/lib/git-host.ts, save: the slot is dropped by one rename,
          \* or by unlinking the file where it was the last.
          removed |-> Changes(s, e) /\ e.remove,
          \* code/src/lib/files.ts, withFileLock and lockEnded: the lock is taken
          \* before the slot is read for the comparison and kept until after the
          \* change, and a running process of this machine keeps it however long
          \* it holds it, so a rival at either moment gives up unchanged. Only
          \* the writer that takes no lock lets a rival in, and it changes
          \* nothing, so it meets one just after its read alone.
          \* A rival comes only where the field holds a moment.
          rivalled |-> OnlyReads(s, e) /\ e.rival \in Moment /\ e.rival = "compared"]

After(s, e) ==
  \* code/src/lib/git-host.ts, beginSignIn, runRefresh, signOutWithResult and
  \* accessCredential: the writer keeps the pair it read.
  CASE e.event = "read" -> [open |-> TRUE, original |-> PairOf(e), slot |-> PairOf(e)]
    \* The declaration, event outside: the slot is left with this content.
    [] e.event = "outside" -> [open |-> TRUE, original |-> s.original, slot |-> PairOf(e)]
    \* The declaration, event commit: the round ends, and the next one has an
    \* independent initial file.
    [] OTHER -> Start

\* ---------------------------------------------------------------------
\* The rule, storage-66.

\* storage-66: the slot differs from the original read of the writer in
\* whether a pair is present or in its access secret, access expiry or
\* refresh secret.
Differs(s) ==
  \/ Present(s.slot) # Present(s.original)
  \/ s.slot.access # s.original.access
  \/ s.slot.expiry # s.original.expiry
  \/ s.slot.refresh # s.original.refresh

\* storage-66: when the writer tries to store or remove a pair.
When(e) == e.event = "commit"

\* storage-66: while the slot differs, whether it changed before the writer
\* compared it or after. Before is seen in the state. After can only be by
\* the sign-in of a rival during the attempt, whose pair differs from the
\* original read in all three fields.
While(s, e) == Differs(s) \/ e.rival # Missing

\* storage-66: the writer leaves the credential file untouched. Where the slot
\* did not differ before the attempt, that is required only if the rival did
\* change the file: storage-67, a rival is kept out, lets the writer go on
\* where the rival changed nothing.
Shall(s, e, f) == (Differs(s) \/ f.rivalled) => (~f.wrote /\ ~f.removed)
====
