---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* git-host.ts: fileCredentialStore.read. No operation has begun.
Start == [pending |-> FALSE, other |-> 0]

\* git-host.ts: read precedes replace or removeMalformed.
\* Other writers can change their own slots throughout the wait.
Legal(s, e) ==
  IF e.event = "begin" THEN ~s.pending ELSE s.pending

After(s, e) ==
  \* git-host.ts: entryOf(load()) reads only the target in the fresh home.
  CASE e.event = "begin" -> [pending |-> TRUE, other |-> 1]
    \* git-host.ts: save sets or deletes the second registry key.
    [] e.event = "change" -> [pending |-> TRUE, other |-> e.pair]
    \* git-host.ts: change returns and files.ts: withFileLock releases.
    [] e.event = "commit" -> Start

Effect(s, e) ==
  \* git-host.ts: replace and removeMalformed load the latest hosts under
  \* the lock. save edits only the first registry key. The unprefixed
  \* Space key remains, so save publishes once via files.ts: publish.
  IF e.event = "commit"
  THEN [other |-> s.other, spaceKept |-> TRUE]
  \* git-host.ts: read and the intervening writer have no observed fields.
  ELSE <<>>

\* storage-74: the pending writer writes or removes its credential.
When(e) == e.event = "commit"

\* storage-74: no additional conditions.
While(s, e) == TRUE

\* storage-74, storage-75: compare both slots with their contents at
\* the change, including absence and all three fields of a present pair.
Shall(s, e, f) == f.other = s.other /\ f.spaceKept
====
