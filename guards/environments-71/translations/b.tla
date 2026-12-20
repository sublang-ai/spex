---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state:
\*   regs   - the origins whose registry the home holds a registry-purpose
\*            credential for (the only credential a registry request
\*            presents: Environment.tokenAt reads purpose "registry");
\*   stored - whether the home's store holds every locked file of
\*            team/kit 1.0.0 (ContentStore, shared by every install of
\*            the home, never emptied by an install).
\* A Space sign-in changes nothing any install reads, so no state keeps it.
Start == [regs |-> {}, stored |-> FALSE]

\* Every event can happen in every state.
Legal(s, e) == TRUE

\* The allowed origins of the rule (environments-70): the lock's registry,
\* and the origin the host trusts in its place where it trusts one.
AllowedB(e) ==
  IF e.event = "install"
  THEN (IF e.trusted = Missing THEN {e.locked} ELSE {e.locked, e.trusted})
  ELSE {e.locked}

\* lib/environment/install.ts fetchMissing / fetchFrom: what one install
\* asks and whether team/kit then stands installed.
InstallEffectB(s, e) ==
  \* install.ts install(): treeMatches, or fetchMissing with every locked
  \* file already in the store (adoptFormer / store.has), asks no registry.
  IF s.stored
  THEN [asked |-> {}, installed |-> TRUE]
  ELSE
    IF e.event = "install"
    THEN
      IF e.trusted = Missing
      THEN
        \* commands/environment.ts installRegistries: installRegistryOrder
        \* with no trusted origin gives the lock's registry alone; it
        \* serves only to its own registry sign-in. A refusal is phrased
        \* by registryRefusal, whose loginAt asks only that same origin.
        [asked |-> {e.locked}, installed |-> e.locked \in s.regs]
      ELSE
        \* registries.ts installRegistryOrder(..., {trusted}): the lock's
        \* registry first, then the trusted origin unless it is the same.
        \* install.ts fetchMissing: the first serving one fills the store,
        \* and the loop returns before asking the next.
        IF e.locked \in s.regs
        THEN [asked |-> {e.locked}, installed |-> TRUE]
        ELSE
          IF e.trusted # e.locked
          THEN [asked |-> {e.locked, e.trusted}, installed |-> e.trusted \in s.regs]
          ELSE [asked |-> {e.locked}, installed |-> FALSE]
    ELSE
      \* default_install: install.ts registriesFor with no `registries`
      \* asks the default client only where the lock's registry is the
      \* default's origin (the project's); otherwise none is asked and
      \* the install fails, placing nothing.
      IF e.locked = e.project
      THEN [asked |-> {e.locked}, installed |-> e.locked \in s.regs]
      ELSE [asked |-> {}, installed |-> FALSE]

Effect(s, e) ==
  CASE e.event = "signin_registry" -> <<>>
    [] e.event = "signin_space" -> <<>>
    [] e.event = "install" -> InstallEffectB(s, e)
    [] e.event = "default_install" -> InstallEffectB(s, e)

After(s, e) ==
  \* spex login --registry: the home keeps that origin's registry credential.
  CASE e.event = "signin_registry" -> [regs |-> s.regs \cup {e.at}, stored |-> s.stored]
    \* spex login --space: a Space grant, which no registry request presents.
    [] e.event = "signin_space" -> s
    \* install.ts putVerified: a served release leaves its files in the store.
    [] e.event = "install" -> [regs |-> s.regs, stored |-> InstallEffectB(s, e).installed]
    [] e.event = "default_install" -> [regs |-> s.regs, stored |-> InstallEffectB(s, e).installed]

\* environments-70: "When an install runs from an environment's lock"
When(e) == e.event = "install" \/ e.event = "default_install"

\* environments-70 states no Where or While clause.
While(s, e) == TRUE

\* environments-70: "shall ask about each spec package the lock records
\* from a registry only that registry ... or an origin its host explicitly
\* trusts in that registry's place, and never another service", even where
\* that registry refuses the release.
Shall(s, e, f) == f.asked \subseteq AllowedB(e)
====
