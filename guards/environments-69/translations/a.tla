---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* Environment.registry and clientAt cache clients by full canonical origin.
\* A cached client has the same destination and credential store as a new one.
Start == <<>>

\* RegistryClient.search and describe dispatch separate HTTP requests.
Legal(s, e) == ~(e.search /\ e.discovery)

\* Environment.tokenAt reads the store anew. GitHostClient.signOutRefused
\* and runRefresh change the grants supplied in the next call.
After(s, e) == s

\* RegistryClient.discovery, RegistryClient.request and GitHostClient.send
\* all use manual redirects at the URL of the selected client.
Effect(s, e) ==
  [contacted |-> {e.to},
   registryFrom |->
     \* RegistryClient.discovery supplies only an Accept header.
     IF e.discovery THEN {}
     \* RegistryClient.search goes through request. Environment.tokenAt
     \* and GitHostClient.exchange use the same registry slot for a bearer
     \* and for a refresh secret, respectively.
     ELSE e.registries \cap {e.to},
   \* fileCredentialStore reads only the registry-prefixed origin key.
   spaceFrom |-> {},
   other |-> FALSE]

\* environments-68: every registry dispatch.
When(e) == e.event = "call"

\* environments-68: no precondition, including on anonymous redirects.
While(s, e) == TRUE

\* environments-68, environments-38: the selected origin alone receives
\* the request. A credential is optional and must have that registry issuer.
Shall(s, e, f) ==
  /\ f.contacted = {e.to}
  /\ f.registryFrom \subseteq {e.to}
  /\ f.spaceFrom = {}
  /\ ~f.other
====
