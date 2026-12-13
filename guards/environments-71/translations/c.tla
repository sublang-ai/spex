\* Not drafted independently: one agent drafted every translation of this guard.
---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* registry: origins with a registry-purpose sign-in in the home.
\* space:    origins with a Space sign-in; kept, though no install reads
\*           it (environment.ts installRegistries trusts no signed-in
\*           Space).
\* files:    the home's store holds team/kit 1.0.0's files.
Start == [registry |-> {}, space |-> {}, files |-> FALSE]

Legal(s, e) == TRUE

\* registries.ts installRegistryOrder(instance, recorded, signedIn,
\* {trusted}): the recorded origin, then the trusted ones; the instance
\* and the signed-in list are not used.
Tried(e) == {e.locked} \cup {o \in Origin : o = e.trusted}

\* install.ts fetchMissing walks that order while files are missing; the
\* recorded origin, asked first, serves where the home is signed in to
\* its registry, and then nothing further is asked.
Asks(s, e) ==
  IF s.files THEN {}
  ELSE IF e.locked \in s.registry THEN {e.locked}
  ELSE Tried(e)

Gets(s, e) == s.files \/ (Tried(e) \cap s.registry # {})

After(s, e) ==
  CASE e.event = "signin_registry" -> [s EXCEPT !.registry = @ \cup {e.at}]
    [] e.event = "signin_space" -> [s EXCEPT !.space = @ \cup {e.at}]
    [] e.event = "install" -> [s EXCEPT !.files = Gets(s, e)]

Effect(s, e) ==
  IF e.event = "install"
  THEN [asked |-> Asks(s, e), installed |-> Gets(s, e)]
  ELSE <<>>

\* environments-70
When(e) == e.event = "install"
While(s, e) == TRUE
Shall(s, e, f) == f.asked \subseteq Tried(e)
====
