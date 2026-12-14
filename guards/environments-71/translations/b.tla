\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* The state is a pair: the set of origins at which the home keeps a
\* registry-purpose sign-in (src/commands/environment.ts tokenAt), and
\* whether the home's content store holds the release's files
\* (src/lib/environment/install.ts, ContentStore shared by every install
\* of the run). No install reads a Space grant, so none is kept.
Start == <<{}, FALSE>>

Legal(s, e) == TRUE

\* src/lib/environment/registries.ts installRegistryOrder: the recorded
\* registry first, then the trusted origins, each once. src/commands
\* settle.ts hands environment.ts installRegistries, which passes no
\* trusted origin; a library host passes the one it trusts.
Order(e) ==
  IF e.trusted = Missing \/ e.trusted = e.locked
  THEN <<e.locked>>
  ELSE <<e.locked, e.trusted>>

\* install.ts fetchMissing: an origin is asked only while the files are
\* still missing, and the first that serves ends the loop; each origin
\* serves only to its own registry sign-in.
AskedOf(s, e) ==
  IF s[2] THEN {}
  ELSE IF Len(Order(e)) = 1 \/ Order(e)[1] \in s[1]
       THEN {Order(e)[1]}
       ELSE {Order(e)[1], Order(e)[2]}

HasFiles(s, e) ==
  \/ s[2]
  \/ \E i \in 1..Len(Order(e)) : Order(e)[i] \in s[1]

After(s, e) ==
  CASE e.event = "signin_registry" -> <<s[1] \cup {e.at}, s[2]>>
    [] e.event = "signin_space" -> s
    [] e.event = "install" -> <<s[1], HasFiles(s, e)>>

\* install.ts installedPackages: the package stands installed where the
\* store held or received its files.
Effect(s, e) ==
  CASE e.event = "install" -> [asked |-> AskedOf(s, e), installed |-> HasFiles(s, e)]
    [] OTHER -> <<>>

\* environments-70: when an install runs from a lock,
When(e) == e.event = "install"

\* about each package the lock records from a registry (always so here),
While(s, e) == TRUE

\* only that registry or an origin the host trusts in its place is asked,
\* never another service.
Shall(s, e, f) ==
  \A o \in f.asked : o = e.locked \/ o = e.trusted
====
