---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* Environment.tokenAt reads the grant for each call.
Start == <<>>

\* RegistryClient.discovery and RegistryClient.request can both send
\* without a grant, for any combination of accounts in the home.
Legal(s, e) == TRUE

\* Environment.clientAt and fileCredentialStore select the registry
\* slot by canonical origin. GitHostClient.runRefresh uses that same
\* slot for the refresh secret. Neither path consults a Space slot.
Effect(s, e) ==
  [registryFrom |->
     \* RegistryClient.discovery omits credentials.
     IF e.discovery THEN {}
     \* Environment.tokenAt and RegistryClient.request use the grant
     \* at the requested origin, including for installRegistries.
     ELSE IF e.to \in e.registries THEN {e.to} ELSE {},
   spaceFrom |-> {},
   other |-> FALSE]

\* GitHostClient.signOutRefused and runRefresh change the home.
\* The next call supplies the resulting grants in its own params.
After(s, e) == s

\* environments-68: every package manager call to a registry.
When(e) == e.event = "call"

\* environments-68: there is no condition on the prior state.
While(s, e) == TRUE

\* environments-68: no credential or only registry credentials
\* issued by the receiving origin, with no Space or unknown credential.
Shall(s, e, f) ==
  /\ f.registryFrom \subseteq {e.to}
  /\ f.spaceFrom = {}
  /\ ~f.other
====
