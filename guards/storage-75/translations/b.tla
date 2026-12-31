---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* git-host.ts: no outstanding read before beginSignIn, runRefresh
\* or signOutWithResult. The pair field is unused while idle.
Start == [pending |-> FALSE, pair |-> 0]

Legal(s, e) ==
  \* git-host.ts: the binding starts one caller with credentials.read.
  CASE e.event = "begin" -> ~s.pending
    \* git-host.ts: withRefreshLock leaves the second key independent.
    [] e.event = "change" -> s.pending
    \* git-host.ts: replace or removeMalformed completes that caller.
    [] e.event = "commit" -> s.pending

After(s, e) ==
  \* git-host.ts: entryOf reads only the first registry key. All four
  \* initial reads leave the separate registry at its original pair.
  CASE e.event = "begin" -> [pending |-> TRUE, pair |-> 1]
    \* git-host.ts: save at the second key, including deletion (0).
    [] e.event = "change" -> [pending |-> TRUE, pair |-> e.pair]
    \* git-host.ts: change returns from withFileLock, ending the round.
    [] e.event = "commit" -> Start

Effect(s, e) ==
  \* git-host.ts: replace and removeMalformed load the current hosts
  \* under withFileLock. save sets or deletes only registry:<origin>.
  \* The origin-only entry remains, so save publishes the nonempty map
  \* via files.ts writePrivateLockedBytes. A read-only return also
  \* leaves both entries as observed under the binding.
  IF e.event = "commit"
  THEN [other |-> s.pair, spaceKept |-> TRUE]
  \* git-host.ts: read and the intervening writer have no observations.
  ELSE <<>>

\* storage-74: the pending writer writes or removes its credential.
When(e) == e.event = "commit"

\* storage-74: preservation has no further precondition.
While(s, e) == TRUE

\* storage-74, storage-19: compare the complete second pair or absence
\* at this change, and retain all three fields of the separate Space slot.
Shall(s, e, f) == f.other = s.pair /\ f.spaceKept
====
