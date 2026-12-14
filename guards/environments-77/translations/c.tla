---- MODULE c ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: for each of the two agent folders, which skill
\* names have something standing under them, and of what kind.
\*   cr, ar: a folder the reader put stands there, as the reader last wrote it
\*   cp, ap: a folder a mirror placed stands there, holding the PLACED_MARK
\*           and the package's files as placed
\*   ce, ae: a folder a mirror placed stands there, holding the PLACED_MARK,
\*           whose SKILL.md the reader has changed since
\* The c-fields are .claude/skills/ and the a-fields are .agents/skills/.
\* The project is the user's home, so project-level and user-level folders
\* are the same two folders, and the two share one .spex-exports.json.
\* Every marked folder is named by that manifest, because mirror() writes
\* the manifest as exactly the names it wrote. So placedHere() is true
\* exactly for the marked folders, and the state does not need to keep
\* the manifest.
Start == [cr |-> {}, cp |-> {}, ce |-> {}, ar |-> {}, ap |-> {}, ae |-> {}]

\* The skill the reader puts in .claude/skills/ during an install, if any.
Arrival(e) == IF e.arriving \in Skill THEN {e.arriving} ELSE {}

\* Whether anything stands under skill k in the chosen agent folder.
StandsIn(s, k, ag) ==
  IF ag THEN k \in s.ar \cup s.ap \cup s.ae
        ELSE k \in s.cr \cup s.cp \cup s.ce

\* The reader puts a folder only where nothing stands under its name, and
\* edits or removes only where something stands. For an install, the
\* reader puts the arriving folder where nothing stands under its name at
\* that moment:
\* - if the install copies the skill into .claude/skills/ (it is selected
\*   and nothing stands there yet), the reader puts it during the copy;
\* - if the install copies nothing for that name, the reader puts it once
\*   the install has returned. That needs the name empty afterwards: it
\*   must not be the reader's own folder, and it must not be a placed
\*   folder the install keeps.
\* A selected name holding an edited placed folder is copied over while
\*   that folder still stands, so the reader cannot put a folder there.
Legal(s, e) ==
  CASE e.event = "install" ->
         \A a \in Arrival(e) :
           /\ a \notin s.cr
           /\ (a \in e.selected => a \notin s.cp \cup s.ce)
    [] e.event = "unpair" -> TRUE
    [] e.event = "put"    -> ~StandsIn(s, e.skill, e.agents)
    [] e.event = "edit"   -> StandsIn(s, e.skill, e.agents)
    [] e.event = "remove" -> StandsIn(s, e.skill, e.agents)

After(s, e) ==
  \* exports.ts mirror(), once per agent folder. A placed name no longer
  \* selected is removed unless readers(name) holds. A selected name with
  \* the reader's folder under it is skipped. A selected name whose placed
  \* folder still matches is left as it is. Any other selected name is
  \* staged and renamed into place, so an edited placed folder is placed
  \* again. The readers(name) test is made again after staging, so a
  \* folder the reader put during the copy is kept and the skill is not
  \* placed there.
  CASE e.event = "install" ->
         [cr |-> s.cr \cup Arrival(e),
          cp |-> (e.selected \ s.cr) \ Arrival(e),
          ce |-> {},
          ar |-> s.ar,
          ap |-> e.selected \ s.ar,
          ae |-> {}]
    \* exports.ts removeExports(): in each project-level agent folder,
    \* every name in the manifest goes unless the reader's folder stands there.
    [] e.event = "unpair" ->
         [cr |-> s.cr, cp |-> {}, ce |-> {}, ar |-> s.ar, ap |-> {}, ae |-> {}]
    \* The reader puts a folder of their own, with no PLACED_MARK in it.
    [] e.event = "put" ->
         IF e.agents
         THEN [s EXCEPT !.ar = s.ar \cup {e.skill}]
         ELSE [s EXCEPT !.cr = s.cr \cup {e.skill}]
    \* An edit leaves the reader's own folder theirs, as they last wrote it.
    \* An edited placed folder keeps its mark, but its SKILL.md is no longer
    \* the package's.
    [] e.event = "edit" ->
         IF e.agents
         THEN IF e.skill \in s.ap
              THEN [s EXCEPT !.ap = s.ap \ {e.skill}, !.ae = s.ae \cup {e.skill}]
              ELSE s
         ELSE IF e.skill \in s.cp
              THEN [s EXCEPT !.cp = s.cp \ {e.skill}, !.ce = s.ce \cup {e.skill}]
              ELSE s
    [] e.event = "remove" ->
         IF e.agents
         THEN [s EXCEPT !.ar = s.ar \ {e.skill}, !.ap = s.ap \ {e.skill}, !.ae = s.ae \ {e.skill}]
         ELSE [s EXCEPT !.cr = s.cr \ {e.skill}, !.cp = s.cp \ {e.skill}, !.ce = s.ce \ {e.skill}]

\* The effect is read once the install or the removal has returned.
Effect(s, e) ==
  CASE e.event = "install" ->
         LET t == After(s, e) IN
           [reader |-> t.cr, placed |-> t.cp, agentsReader |-> t.ar, agentsPlaced |-> t.ap]
    [] e.event = "unpair" ->
         LET t == After(s, e) IN
           [reader |-> t.cr, placed |-> t.cp, agentsReader |-> t.ar, agentsPlaced |-> t.ap]
    [] e.event = "put"    -> <<>>
    [] e.event = "edit"   -> <<>>
    [] e.event = "remove" -> <<>>

\* environments-76, clause by clause.
\* When: the package manager changes the skills it places in an agent
\* folder, by a placement of an environment's skills (an install, whether
\* it selects some skills or none) or the removal of those it placed (the
\* removal at unpairing).
When(e) == e.event \in {"install", "unpair"}

\* environments-76 has no Where or While clause.
While(s, e) == TRUE

\* environments-76: change and remove no skill folder the reader put
\* there, whatever its name. That includes one put in place of a placed
\* skill, and, for an install, one put while the placement was under way
\* (the arriving folder in .claude/skills/). Each such folder still stands
\* as the reader last wrote it, in both agent folders.
Shall(s, e, f) ==
  IF e.event = "install"
  THEN /\ s.cr \cup Arrival(e) \subseteq f.reader
       /\ s.ar \subseteq f.agentsReader
  ELSE /\ s.cr \subseteq f.reader
       /\ s.ar \subseteq f.agentsReader
====
