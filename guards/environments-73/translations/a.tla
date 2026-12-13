\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The model's state: for each followed file, what the run's home stores
\* at store/<sha256> for it: nothing ("none"), the bytes the lock records
\* ("good"), or other bytes ("bad"). Every install runs in a fresh clone
\* with `cache/` emptied, so no installed tree and no cached download
\* carries over; the store is all a later install depends on.
Start == [f \in File |-> "none"]

\* Both events can happen in any state.
Legal(s, e) ==
  CASE e.event = "install" -> TRUE
    [] e.event = "alter"   -> TRUE

\* The followed files whose store entry is `x`.
Held(s, x) == {f \in File : s[f] = x}

\* install.ts fetchMissing: the files the store lacks are fetched; a file
\* standing in the store, whatever its bytes, is not (store.ts has).
Lacks(s) == Held(s, "none")

\* The lacking files whose downloads arrive altered.
FetchedAltered(s, e) == e.altered \cap Lacks(s)

\* install.ts fetchFrom / putVerified, store.ts put: an altered download
\* fails the archive's checksum, so each lacking file is fetched raw, in
\* the lock's order, and stored where its digest matches; the first
\* altered one throws an InstallError naming it, and none after it is
\* fetched.
FetchFails(s, e) == FetchedAltered(s, e) # {}
FirstAltered(s, e) == FileFirst(FetchedAltered(s, e))

StoreFetched(s, e) ==
  [f \in File |->
     IF s[f] # "none" THEN s[f]
     ELSE IF FetchFails(s, e) /\ ~FileBefore(f, FirstAltered(s, e)) THEN "none"
     ELSE "good"]

\* install.ts install, staging: store.copy reads each file in the lock's
\* order; the first stored file no longer matching is removed and throws
\* a DigestError, rethrown as an InstallError naming it.
CopyFails(s, e) == ~FetchFails(s, e) /\ Held(s, "bad") # {}
FirstBad(s) == FileFirst(Held(s, "bad"))

After(s, e) ==
  CASE e.event = "install" ->
         IF CopyFails(s, e)
         THEN [StoreFetched(s, e) EXCEPT ![FirstBad(s)] = "none"]
         ELSE StoreFetched(s, e)
    \* alter: other bytes stand at the file's stored path, held before or not.
    [] e.event = "alter" -> [s EXCEPT ![e.at] = "bad"]

Fails(s, e) == FetchFails(s, e) \/ CopyFails(s, e)

Effect(s, e) ==
  CASE e.event = "install" ->
         [failed    |-> Fails(s, e),
          \* settle.ts refusalOf keeps the InstallError's message, which
          \* names the file's path.
          named     |-> IF FetchFails(s, e) THEN FirstAltered(s, e)
                        ELSE IF CopyFails(s, e) THEN FirstBad(s)
                        ELSE Missing,
          \* A fresh clone: a failure swaps nothing in; a success installs
          \* every file, each copy checked against its digest.
          installed |-> IF Fails(s, e) THEN {} ELSE File,
          other     |-> {},
          kept      |-> Held(After(s, e), "bad")]
    [] e.event = "alter" -> <<>>

\* environments-72: when an install runs from an environment's lock.
When(e) == e.event = "install"

\* environments-72: every install here runs from the project's lock.
While(s, e) == TRUE

\* environments-72: the files whose bytes differ from the lock's digest
\* that the install meets: fetched ones (first bullet) and stored ones it
\* copies (second bullet).
Differing(s, e) == FetchedAltered(s, e) \cup Held(s, "bad")

Shall(s, e, f) ==
  \* environments-72: no file whose bytes differ is installed.
  /\ f.other = {}
  \* environments-72, first bullet: no differing bytes are ever stored;
  \* only bytes already stored differing may still stand.
  /\ f.kept \subseteq Held(s, "bad")
  \* environments-72, both bullets: meeting a differing file fails the
  \* install, which names such a file and installs nothing; a stored
  \* file it names, which it copied, is removed from the store.
  /\ Differing(s, e) # {} =>
       /\ f.failed
       /\ f.named \in Differing(s, e)
       /\ f.installed = {}
       /\ (f.named \in Held(s, "bad") => f.named \notin f.kept)
====
