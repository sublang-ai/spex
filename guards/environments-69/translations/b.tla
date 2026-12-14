---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* Environment.registry and clientAt cache clients by canonical origin.
\* Environment.tokenAt reads the registry grant afresh for each request.
Start == <<>>

\* RegistryClient.discovery and request can both send without a grant.
Legal(s, e) == TRUE

\* RegistryClient.request and GitHostClient.send use the scoped client.
\* Neither adds a Space credential or any other kind of credential.
Effect(s, e) ==
  [registryFrom |->
     \* RegistryClient.discovery sends only an Accept header.
     IF e.discovery THEN {}
     \* Environment.tokenAt and fileCredentialStore select the registry
     \* slot for this origin. GitHostClient.runRefresh uses the same slot.
     ELSE e.registries \cap {e.to},
   spaceFrom |-> {},
   other |-> FALSE]

\* GitHostClient.signOutRefused and runRefresh change the stored pair.
\* The next call supplies the resulting grants in its own inputs.
After(s, e) == s

\* environments-68: every outbound registry call.
When(e) == e.event = "call"

\* environments-68: no precondition on the accounts or earlier calls.
While(s, e) == TRUE

\* environments-68: every registry credential must come from the
\* receiving origin. No Space grant or unclassified credential may go.
Shall(s, e, f) ==
  /\ f.registryFrom \subseteq {e.to}
  /\ f.spaceFrom = {}
  /\ ~f.other
====
