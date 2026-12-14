---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state. The project is the user's home, so an install of
\* either environment and the removal all write the same two agent
\* folders: .claude/skills/ (c) and .agents/skills/ (a). In each, by
\* skill name:
\*   R: a folder the reader put stands there as they last wrote it;
\*   P: a folder the mirror placed stands there, with its mark, as placed;
\*   E: a folder the mirror placed stands there, with its mark, its
\*      SKILL.md changed by the reader since.
\* The manifest .spex-exports.json is left out of the state. Every marked
\* folder is named in it, and a name it holds with no marked folder
\* standing has no effect on any later step (exports.ts, mirror and
\* removeExports: placedHere requires the mark).
Start == [cR |-> {}, cP |-> {}, cE |-> {}, aR |-> {}, aP |-> {}, aE |-> {}]

\* Whether a folder stands under skill k in the chosen agent folder.
StandsC(s, k) == k \in s.cR \cup s.cP \cup s.cE
StandsA(s, k) == k \in s.aR \cup s.aP \cup s.aE
Stands(s, k, ag) == IF ag THEN StandsA(s, k) ELSE StandsC(s, k)

\* The late arrival as a set: the skill the reader puts in .claude/skills/
\* during an install, or none.
Arrival(e) ==
  IF e.event = "install"
  THEN IF e.arriving = Missing THEN {} ELSE {e.arriving}
  ELSE {}

\* The reader can put a folder only where nothing stands. While the
\* install is placing a skill that stands under that name (a placed folder
\* it leaves or swaps), something stands there the whole time, so the
\* reader cannot put one. Where the install removes a placed folder it no
\* longer selects, it copies nothing for that folder, and the reader puts
\* theirs once the install has returned.
Legal(s, e) ==
  CASE e.event = "install" ->
         e.arriving = Missing
         \/ (e.arriving \notin s.cR
             /\ (e.arriving \notin (s.cP \cup s.cE) \/ e.arriving \notin e.selected))
    [] e.event = "unpair" -> TRUE
    [] e.event = "put"    -> ~Stands(s, e.skill, e.agents)
    [] e.event = "edit"   -> Stands(s, e.skill, e.agents)
    [] e.event = "remove" -> Stands(s, e.skill, e.agents)

\* exports.ts mirror, for one agent folder. A folder the reader put is
\* standing but not placedHere, so it is skipped and never removed. Every
\* other selected name is left as it is when it matches, or staged and
\* swapped in, so it ends up placed. A placed name no longer selected is
\* removed. The late arrival is caught when the mirror tests readers(name)
\* again just before it moves anything aside.
MirrorC(s, e) ==
  LET r == s.cR \cup Arrival(e)
  IN [R |-> r, P |-> e.selected \ r, E |-> {}]
MirrorA(s, e) ==
  [R |-> s.aR, P |-> e.selected \ s.aR, E |-> {}]

After(s, e) ==
  \* exports.ts mirrorExports: both levels resolve to the same two folders.
  CASE e.event = "install" ->
         LET c == MirrorC(s, e)
             a == MirrorA(s, e)
         IN [cR |-> c.R, cP |-> c.P, cE |-> c.E, aR |-> a.R, aP |-> a.P, aE |-> a.E]
    \* exports.ts removeExports: each placed name goes; the reader's stay.
    [] e.event = "unpair" ->
         [cR |-> s.cR, cP |-> {}, cE |-> {}, aR |-> s.aR, aP |-> {}, aE |-> {}]
    [] e.event = "put" ->
         IF e.agents THEN [s EXCEPT !.aR = @ \cup {e.skill}]
         ELSE [s EXCEPT !.cR = @ \cup {e.skill}]
    \* An edit to the reader's folder keeps it as they last wrote it. An
    \* edit to a placed folder leaves it changed, its mark still in it.
    [] e.event = "edit" ->
         IF e.agents
         THEN IF e.skill \in s.aP
              THEN [s EXCEPT !.aP = @ \ {e.skill}, !.aE = @ \cup {e.skill}]
              ELSE s
         ELSE IF e.skill \in s.cP
              THEN [s EXCEPT !.cP = @ \ {e.skill}, !.cE = @ \cup {e.skill}]
              ELSE s
    [] e.event = "remove" ->
         IF e.agents
         THEN [s EXCEPT !.aR = @ \ {e.skill}, !.aP = @ \ {e.skill}, !.aE = @ \ {e.skill}]
         ELSE [s EXCEPT !.cR = @ \ {e.skill}, !.cP = @ \ {e.skill}, !.cE = @ \ {e.skill}]

\* Read once the install or the removal has returned.
Effect(s, e) ==
  CASE e.event \in {"install", "unpair"} ->
         LET t == After(s, e)
         IN [reader |-> t.cR, placed |-> t.cP, agentsReader |-> t.aR, agentsPlaced |-> t.aP]
    [] e.event \in {"put", "edit", "remove"} -> <<>>

\* environments-76: when the package manager changes the skills it places
\* in an agent folder, by a placement of an environment's skills or the
\* removal of those it placed.
When(e) == e.event \in {"install", "unpair"}

\* environments-76 has no Where or While clause.
While(s, e) == TRUE

\* environments-76: the package manager changes and removes no skill
\* folder the reader put there, whatever its name. That covers one put in
\* place of a placed skill (in R by then) and one put while a placement
\* was under way (the late arrival). Each such folder still stands as the
\* reader last wrote it, in .claude/skills/ and in .agents/skills/.
Shall(s, e, f) ==
  /\ (s.cR \cup Arrival(e)) \subseteq f.reader
  /\ s.aR \subseteq f.agentsReader
====
