---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* Environment.tokenAt reads the grant for each call. The event supplies
\* the home as it stands for that send, including any earlier refusal.
Start == <<>>

\* RegistryClient.discovery and RegistryClient.request can both send
\* with or without a grant at the receiving origin.
Legal(s, e) == TRUE

\* Environment.registry and Environment.clientAt bind the client to
\* the canonical origin. fileCredentialStore separates the two scopes.
Effect(s, e) ==
  [registryFrom |->
     \* RegistryClient.discovery sends only an Accept header.
     IF e.discovery
     THEN {}
     \* Environment.tokenAt and RegistryClient.request use the matching
     \* registry grant. GitHostClient.runRefresh sends its refresh secret.
     ELSE IF e.to \in e.registries
          THEN {e.to}
          \* RegistryClient.request omits authorization without a token.
          ELSE {},
   spaceFrom |-> {},
   other |-> FALSE]

\* GitHostClient.signOutRefused changes the home, which the next call
\* supplies. The client cache adds no further input to token selection.
After(s, e) == s

\* environments-68: every call to a registry.
When(e) == e.event = "call"

\* environments-68: no precondition on the home or previous calls.
While(s, e) == TRUE

\* environments-68: no credential or only the receiving registry's own.
Shall(s, e, f) ==
  /\ f.registryFrom \subseteq {e.to}
  /\ f.spaceFrom = {}
  /\ ~f.other
====
