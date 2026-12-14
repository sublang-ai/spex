\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state, as far as the rule depends on it:
\*  - regs:   the origins whose registry-purpose credential the home keeps
\*            (environment.ts registry / tokenAt, read through
\*            credentialsOf(..., "registry")); a Space grant is kept in
\*            another slot that no install reads, so it is not kept here;
\*  - stored: whether the home's store holds team/kit 1.0.0's files by
\*            their digests (install.ts fetchMissing: a file the store
\*            holds is never fetched). Files reach the store only from a
\*            registry that served them, so the store also decides whether
\*            the project's tree can be built.
Start == [regs |-> {}, stored |-> FALSE]

\* Every event can happen in every state.
Legal(s, e) == TRUE

\* The origin a host trusts in the lock's registry's place, other than
\* that registry: registries.ts installRegistryOrder gives the recorded
\* origin, then each trusted origin not already given. `spex install`
\* (trusted missing) hands environment.ts installRegistries, which trusts
\* none.
Beyond(e) ==
  IF e.trusted \in Origin /\ e.trusted # e.locked THEN {e.trusted} ELSE {}

\* install.ts fetchMissing: nothing is missing once the store holds the
\* files, so no registry is asked; else the registries are asked in
\* order until one serves the locked release. Each registry serves only
\* to its own origin's registry credential.
Asked(s, e) ==
  IF s.stored THEN {}
  ELSE IF e.locked \in s.regs THEN {e.locked}
  ELSE {e.locked} \cup Beyond(e)

\* Whether the files are in the store once the install has ended.
Served(s, e) ==
  s.stored \/ e.locked \in s.regs \/ (Beyond(e) \cap s.regs # {})

After(s, e) ==
  CASE e.event = "signin_registry" -> [regs |-> s.regs \cup {e.at}, stored |-> s.stored]
    \* A Space sign-in changes nothing an install reads.
    [] e.event = "signin_space" -> s
    [] e.event = "install" -> [regs |-> s.regs, stored |-> Served(s, e)]

Effect(s, e) ==
  CASE e.event = "signin_registry" -> <<>>
    [] e.event = "signin_space" -> <<>>
    \* install.ts installedPackages: the tree is rebuilt from the store
    \* whenever the store holds the files, its record naming the lock's
    \* source; a refusal leaves the last files, none here.
    [] e.event = "install" -> [asked |-> Asked(s, e), installed |-> Served(s, e)]

\* environments-70, clause by clause.
\* When an install runs from an environment's lock,
When(e) == e.event = "install"

\* for each spec package the lock records from a registry: the lock of
\* every install records team/kit from the registry at `locked`.
While(s, e) == TRUE

\* the package manager shall ask about it only that registry, by its
\* canonical origin, or an origin its host explicitly trusts in that
\* registry's place, and never another service -- the project's own
\* registry and Space and every signed-in registry and Space among
\* them -- even where that registry refuses the release.
Allowed(e) == {e.locked} \cup (IF e.trusted \in Origin THEN {e.trusted} ELSE {})

Shall(s, e, f) == f.asked \subseteq Allowed(e)
====
