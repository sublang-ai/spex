---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* environment.ts Environment.registry and clientAt cache by canonical
\* origin. tokenAt reads the grant anew for each dispatch.
Start == <<>>

\* registry.ts RegistryClient.search and describe are distinct calls.
Legal(s, e) == ~(e.search /\ e.discovery)

\* git-host.ts signOutRefused and runRefresh change the home.
\* The next call supplies the resulting grant sets.
After(s, e) == s

\* environment.ts Environment.registry binds the client URL to the
\* selected origin. RegistryClient.request, RegistryClient.discovery
\* and GitHostClient.send all use manual redirects.
Effect(s, e) ==
  [contacted |-> {e.to},
   registryFrom |->
     \* registry.ts RegistryClient.discovery sends only an accept header.
     IF e.discovery THEN {}
     \* registry.ts search uses request just like package reads.
     \* Environment.tokenAt and GitHostClient.exchange use the pair
     \* from git-host.ts fileCredentialStore at registry:<origin>.
     ELSE IF e.to \in e.registries THEN {e.to} ELSE {},
   spaceFrom |-> {},
   other |-> FALSE]

\* environments-68
When(e) == e.event = "call"

\* environments-68 applies even to anonymous calls and redirects.
While(s, e) == TRUE

\* environments-68, environments-38: the dispatch goes only to the
\* chosen origin and any credential must be its own registry grant.
Shall(s, e, f) ==
  /\ f.contacted = {e.to}
  /\ f.registryFrom \subseteq {e.to}
  /\ f.spaceFrom = {}
  /\ ~f.other
====
