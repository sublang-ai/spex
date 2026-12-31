---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* Environment.registry and clientAt cache by canonical origin.
\* fileCredentialStore.read loads the current home for each dispatch.
Start == <<>>

\* RegistryClient.search and describe initiate distinct requests.
Legal(s, e) == ~(e.search /\ e.discovery)

\* RegistryClient.discovery bypasses token lookup.
\* Environment.tokenAt and GitHostClient.exchange use only the
\* registry slot for this origin, for access and refresh respectively.
SentIssuers(e) ==
  IF e.discovery THEN {} ELSE e.registries \cap {e.to}

\* RegistryClient.request, RegistryClient.discovery and GitHostClient.send
\* all use manual redirects. A response cannot add a second destination.
Effect(s, e) ==
  [contacted |-> {e.to},
   registryFrom |-> SentIssuers(e),
   spaceFrom |-> {},
   other |-> FALSE]

\* GitHostClient.signOutRefused and runRefresh change the home.
\* The next dispatch supplies its own snapshot of the grants.
After(s, e) == s

\* environments-68: every registry call.
When(e) == e.event = "call"

\* environments-68: includes anonymous requests and redirects.
While(s, e) == TRUE

\* environments-68, environments-38: one dispatch to the selected origin.
\* environments-68: anonymous or a registry credential from that origin.
Shall(s, e, f) ==
  /\ f.contacted = {e.to}
  /\ f.registryFrom \subseteq {e.to}
  /\ f.spaceFrom = {}
  /\ ~f.other
====
