---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state:
\*   regs   - the origins whose registry-purpose credential the home keeps
\*            (spex login --registry); a Space grant is never presented to
\*            a registry, so Space sign-ins are not kept.
\*   stored - whether the home's store of verified files holds every
\*            selected file of team/kit 1.0.0 at the lock's digests.
Start == [regs |-> {}, stored |-> FALSE]

\* Every event can happen in every state.
Legal(s, e) == TRUE

\* lib/environment/install.ts fetchMissing: files the store holds (or a
\* former copy adopts) are not fetched; with none missing no registry is
\* asked and the package installs from the store (install, treeMatches or
\* staging). The release served by a registry is the same everywhere, so
\* the store holds it after any install that installed it.
\*
\* commands/settle.ts settle -> environment.ts installRegistries ->
\* registries.ts installRegistryOrder(instance, recorded, []): the CLI asks
\* only the lock's registry. A library host trusting T hands
\* installRegistryOrder(..., {trusted: [T]}): the lock's registry, then T,
\* deduplicated by origin. install.ts fetchMissing asks them in order and
\* stops at the first that serves; a refusal (RegistryError, 404 to a
\* request without that origin's own registry credential) moves on.
\* install.ts registriesFor: without `registries`, the default client is
\* asked only where its origin is the lock's registry, else none is asked.
\* An install no registry serves throws InstallError: nothing installed.
\* commands/environment.ts registryRefusal: loginAt asks the refused
\* registry's origin only where a registry credential is kept there, which
\* is never so for a refusing registry here, so it sends no request.
Effect(s, e) ==
  CASE e.event = "signin_registry" -> <<>>
    [] e.event = "signin_space" -> <<>>
    [] e.event = "install" ->
         \* install.ts fetchMissing: nothing missing, nothing asked
         IF s.stored
         THEN [asked |-> {}, installed |-> TRUE]
         \* registries.ts installRegistryOrder: the lock's registry first
         ELSE IF e.locked \in s.regs
         THEN [asked |-> {e.locked}, installed |-> TRUE]
         \* commands/settle.ts: the command line trusts no origin
         ELSE IF e.trusted \notin Origin
         THEN [asked |-> {e.locked}, installed |-> FALSE]
         \* a host's trusted origin after the refusing lock's registry
         ELSE [asked |-> {e.locked, e.trusted}, installed |-> e.trusted \in s.regs]
    [] e.event = "default_install" ->
         IF s.stored
         THEN [asked |-> {}, installed |-> TRUE]
         \* install.ts registriesFor: the default client only for its own origin
         ELSE IF e.locked = e.project
         THEN [asked |-> {e.locked}, installed |-> e.locked \in s.regs]
         ELSE [asked |-> {}, installed |-> FALSE]

After(s, e) ==
  CASE e.event = "signin_registry" -> [regs |-> s.regs \cup {e.at}, stored |-> s.stored]
    \* A Space grant is no registry credential (environment.ts tokenAt
    \* reads only the registry-purpose credential).
    [] e.event = "signin_space" -> s
    [] e.event \in {"install", "default_install"} ->
         [regs |-> s.regs, stored |-> s.stored \/ Effect(s, e).installed]

\* The origins environments-70 lets an install ask: the lock's registry,
\* by its canonical origin, or an origin the host explicitly trusts in its
\* place; a host handing no registries and the command line trust none.
Permitted(e) ==
  IF e.event = "install" /\ e.trusted \in Origin
  THEN {e.locked, e.trusted}
  ELSE {e.locked}

\* environments-70: When an install runs from an environment's lock
When(e) == e.event \in {"install", "default_install"}

\* environments-70 has no Where or While clause.
While(s, e) == TRUE

\* environments-70: ask only that registry or a trusted origin, and never
\* another service, signed-in registries and Spaces included, even where
\* that registry refuses the release.
Shall(s, e, f) == f.asked \subseteq Permitted(e)
====
