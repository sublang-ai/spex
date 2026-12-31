---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* Environment.registry and clientAt key both caches by canonical origin.
\* fileCredentialStore.read loads the home supplied for each dispatch.
Start == <<>>

\* RegistryClient.search and describe are distinct requests.
Legal(s, e) == ~(e.search /\ e.discovery)

\* RegistryClient.discovery, request and GitHostClient.send all fetch
\* at the client URL with manual redirect handling, even for search.
\* Environment.installRegistries passes the locked origin to registryAt.
Effect(s, e) ==
  [contacted |-> {e.to},
   registryFrom |->
     \* RegistryClient.discovery supplies only an Accept header.
     IF e.discovery THEN {}
     \* RegistryClient.search uses json and request. Environment.tokenAt
     \* reads the same registry slot as GitHostClient.exchange for refresh.
     ELSE e.registries \cap {e.to},
   \* git-host.ts fileCredentialStore reads only the registry-prefixed slot.
   spaceFrom |-> {},
   other |-> FALSE]

\* GitHostClient.signOutRefused changes the home seen in the next input.
After(s, e) == s

\* environments-68 applies to every registry call.
When(e) == e.event = "call"
While(s, e) == TRUE

\* environments-68, environments-38: one dispatch includes its initial
\* send and may reach only the origin selected for this operation.
Shall(s, e, f) ==
  /\ f.contacted = {e.to}
  \* environments-68: anonymous or registry credentials from that origin.
  /\ f.registryFrom \subseteq {e.to}
  /\ f.spaceFrom = {}
  /\ ~f.other
====
