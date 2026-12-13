---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, FiniteSets

\* The model's state: for each agent folder, the skill names under which
\* a folder stands, split by what it is. In .claude/skills/ (c) and in
\* .agents/skills/ (a):
\*   Reader - a folder the reader put there (no .spex-placed mark);
\*   Placed - a folder a mirror placed, marked, holding the package's files;
\*   Edited - a folder a mirror placed, marked, whose SKILL.md the reader
\*            has changed since.
\* A name in none of the three has nothing standing under it. The project
\* is the user's home, so the project's and the global environment's
\* installs write these same two folders. The manifest .spex-exports.json
\* always names every marked folder (each mirror rewrites it as the names
\* it placed), so here it adds nothing to the marks and is not kept.
Start == [cReader |-> {}, cPlaced |-> {}, cEdited |-> {},
          aReader |-> {}, aPlaced |-> {}, aEdited |-> {}]

StandsC(s) == s.cReader \cup s.cPlaced \cup s.cEdited
StandsA(s) == s.aReader \cup s.aPlaced \cup s.aEdited

\* The skill, if any, under whose name the reader puts a folder in
\* .claude/skills/ during an install.
Arrival(e) == IF e.arriving = Missing THEN {} ELSE {e.arriving}

\* The reader puts a folder only where nothing stands, and edits or
\* removes only one that stands. A late arrival happens either while the
\* install copies that skill's files (the install copies only where the
\* name holds no reader's folder and is not already placed unchanged; the
\* target must then be empty for the reader to put a folder there, so
\* nothing stood there before), or, where the install copies nothing for
\* that name, once the install has returned: then nothing must stand
\* there afterwards. That means it was empty before, or it held a placed
\* folder that the install removes because it is no longer selected.
Legal(s, e) ==
  CASE e.event = "install" ->
         \/ e.arriving = Missing
         \/ /\ e.arriving \notin s.cReader
            /\ (e.arriving \notin StandsC(s) \/ e.arriving \notin e.selected)
    [] e.event = "unpair" -> TRUE
    [] e.event = "put" ->
         e.skill \notin (IF e.agents THEN StandsA(s) ELSE StandsC(s))
    [] e.event = "edit" ->
         e.skill \in (IF e.agents THEN StandsA(s) ELSE StandsC(s))
    [] e.event = "remove" ->
         e.skill \in (IF e.agents THEN StandsA(s) ELSE StandsC(s))

\* exports.ts mirror(), run on each of the two folders. A name standing
\* without the mark is readers(name): left out of the removal loop and
\* skipped at placement. A marked folder whose name is no longer selected
\* is removed, edited or not. A selected name not held by the reader is
\* placed: one that is unchanged is left, and an edited or missing one is
\* staged and renamed in. In .claude/skills/ the late arrival is caught by
\* the second readers(name) test after staging, or put after return
\* where the install copied nothing for it. Either way it stands as the
\* reader's, and the mirror's manifest leaves it out.
InstallAfter(s, e) ==
  LET arr == Arrival(e) IN
  [cReader |-> s.cReader \cup arr,
   cPlaced |-> (e.selected \ s.cReader) \ arr,
   cEdited |-> {},
   aReader |-> s.aReader,
   aPlaced |-> e.selected \ s.aReader,
   aEdited |-> {}]

\* exports.ts removeExports(): in each project-level agent folder that has
\* a manifest, every listed name whose folder is placed (marked) is
\* removed, and so is the manifest. A folder of the reader's stays. Here
\* the project is the home, so this clears the global install's skills too.
UnpairAfter(s) ==
  [cReader |-> s.cReader, cPlaced |-> {}, cEdited |-> {},
   aReader |-> s.aReader, aPlaced |-> {}, aEdited |-> {}]

PutAfter(s, k, agents) ==
  IF agents THEN [s EXCEPT !.aReader = @ \cup {k}]
  ELSE [s EXCEPT !.cReader = @ \cup {k}]

\* Editing a reader's folder keeps it the reader's, as they last wrote it.
\* Editing a placed folder keeps its mark, so it stays placed by Spex but
\* no longer holds the package's SKILL.md.
EditAfter(s, k, agents) ==
  IF agents
  THEN IF k \in s.aReader THEN s
       ELSE [s EXCEPT !.aPlaced = @ \ {k}, !.aEdited = @ \cup {k}]
  ELSE IF k \in s.cReader THEN s
       ELSE [s EXCEPT !.cPlaced = @ \ {k}, !.cEdited = @ \cup {k}]

RemoveAfter(s, k, agents) ==
  IF agents
  THEN [s EXCEPT !.aReader = @ \ {k}, !.aPlaced = @ \ {k}, !.aEdited = @ \ {k}]
  ELSE [s EXCEPT !.cReader = @ \ {k}, !.cPlaced = @ \ {k}, !.cEdited = @ \ {k}]

After(s, e) ==
  CASE e.event = "install" -> InstallAfter(s, e)
    [] e.event = "unpair"  -> UnpairAfter(s)
    [] e.event = "put"     -> PutAfter(s, e.skill, e.agents)
    [] e.event = "edit"    -> EditAfter(s, e.skill, e.agents)
    [] e.event = "remove"  -> RemoveAfter(s, e.skill, e.agents)

\* What the folders hold after the install or the removal returns.
\* reader: a folder of the reader's, as they last wrote it. placed: a
\* folder holding the package's SKILL.md.
Report(t) ==
  [reader |-> t.cReader, placed |-> t.cPlaced,
   agentsReader |-> t.aReader, agentsPlaced |-> t.aPlaced]

Effect(s, e) ==
  CASE e.event = "install" -> Report(After(s, e))
    [] e.event = "unpair"  -> Report(After(s, e))
    [] e.event \in {"put", "edit", "remove"} -> <<>>

\* environments-76, clause by clause.
\* When the package manager changes the skills it places in an agent
\* folder, by a placement of an environment's skills or the removal of
\* those it placed:
When(e) == e.event \in {"install", "unpair"}

\* environments-76 has no Where or While clause.
While(s, e) == TRUE

\* environments-76: the package manager changes and removes no skill
\* folder the reader put there, whatever its name. This includes one the
\* reader put in place of a placed skill (any reader's folder standing
\* before the step) and one put while a placement was under way (the
\* late arrival). Each must still stand as the reader last wrote it.
Shall(s, e, f) ==
  LET kept == IF e.event = "install" THEN s.cReader \cup Arrival(e)
              ELSE s.cReader
  IN  /\ kept \subseteq f.reader
      /\ s.aReader \subseteq f.agentsReader
====
