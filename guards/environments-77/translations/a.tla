---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* environments-77, agent-folders.ts TABLE. Both roots reach these two
\* directories. Only standing marked copies can pass placedHere, so a
\* stale manifest entry for a removed copy needs no state of its own.
EmptyDir == [reader |-> {}, matching |-> {}, edited |-> {}]
Start == [claude |-> EmptyDir, agents |-> EmptyDir]

\* exports.ts standing, placedHere, sameTree.
Occupied(d) == d.reader \cup d.matching \cup d.edited
Target(s, e) == IF e.agents THEN s.agents ELSE s.claude

\* environments-77 and the declared histories.
Legal(s, e) ==
  CASE e.event \in {"legacy", "takeBack"} ->
         Occupied(s.claude) = {} /\ Occupied(s.agents) = {}
    \* environments-77: the name is free now or freed by deselection.
    [] e.event = "install" ->
         \/ e.arriving = Missing
         \/ e.arriving \notin Occupied(s.claude)
         \/ (e.arriving \notin s.claude.reader /\ e.arriving \notin e.selected)
    \* exports.ts removeExports also runs without a manifest.
    [] e.event = "unpair" -> TRUE
    \* environments-77: reader operations.
    [] e.event = "put" -> e.skill \notin Occupied(Target(s, e))
    [] e.event \in {"remove", "edit"} -> e.skill \in Occupied(Target(s, e))

\* environments-77: a reader edit changes the reference bytes of a
\* reader tree. An edit of a placed tree keeps its mark (environments-78).
ReaderAction(d, e) ==
  CASE e.event = "put" -> [d EXCEPT !.reader = @ \cup {e.skill}]
    [] e.event = "edit" ->
         [d EXCEPT !.matching = @ \ {e.skill},
                   !.edited = @ \cup (d.matching \cap {e.skill})]
    [] e.event = "remove" ->
         [reader |-> d.reader \ {e.skill},
          matching |-> d.matching \ {e.skill},
          edited |-> d.edited \ {e.skill}]

\* environments-77: also count a put at return if no copy took place.
Arrival(e) == IF e.arriving \in Skill THEN {e.arriving} ELSE {}

\* exports.ts mirror: skip readers, retain matches, stage new and edited
\* copies. An unmarked arrival fails placedHere after copyTree. Omitted
\* marked names were removed in the loop over previous.names.
Mirror(d, names, arrivals) ==
  LET keep == names \cap d.matching
      stage == names \ (d.reader \cup keep)
  IN [reader |-> d.reader \cup arrivals,
      matching |-> keep \cup (stage \ arrivals),
      edited |-> {}]

\* exports.ts removeExports skips standing unmarked folders.
ClearPlaced(d) == [EmptyDir EXCEPT !.reader = d.reader]

After(s, e) ==
  \* exports.ts publicEntries, mirrorExports and agent-folders.ts TABLE.
  CASE e.event = "install" ->
         [claude |-> Mirror(s.claude, e.selected, Arrival(e)),
          agents |-> Mirror(s.agents, e.selected, {})]
    \* exports.ts removeExports
    [] e.event = "unpair" ->
         [claude |-> ClearPlaced(s.claude), agents |-> ClearPlaced(s.agents)]
    \* environments-77: isolated projects.
    [] e.event \in {"legacy", "takeBack"} -> s
    \* environments-77: only the named directory changes.
    [] OTHER -> IF e.agents
                THEN [s EXCEPT !.agents = ReaderAction(@, e)]
                ELSE [s EXCEPT !.claude = ReaderAction(@, e)]

\* exports.ts placedHere: format 1 lists the name but the tree has no
\* mark. Both removeExports and mirror therefore see a reader tree.
LegacyResult(e) ==
  LET d == [EmptyDir EXCEPT !.reader = {e.skill}]
      result == IF e.removal THEN ClearPlaced(d) ELSE Mirror(d, {e.skill}, {})
  IN e.skill \in result.reader

\* exports.ts mirror: the edited copy needs staging. The rename takes
\* the unmarked replacement to old, where placedHere checks it again.
\* A failed check calls restore and skips the staged copy.
TakeBackResult(e) ==
  LET previous == {e.skill}
      movedMarks == {}
      movedIsPlaced == e.skill \in previous /\ e.skill \in movedMarks
  IN ~movedIsPlaced

Effect(s, e) ==
  \* exports.ts mirror and removeExports, with distinct fixture texts.
  CASE e.event \in {"install", "unpair"} ->
         LET result == After(s, e)
         IN [reader |-> result.claude.reader, placed |-> result.claude.matching,
             agentsReader |-> result.agents.reader, agentsPlaced |-> result.agents.matching]
    \* exports.ts readExportsManifest and placedHere
    [] e.event = "legacy" -> [preserved |-> LegacyResult(e)]
    \* exports.ts mirror: restore after rename
    [] e.event = "takeBack" -> [preserved |-> TakeBackResult(e)]
    \* environments-77: reader operations have no reported effect.
    [] OTHER -> <<>>

\* environments-76: placement or removal, including the isolated histories.
When(e) == e.event \in {"install", "unpair", "legacy", "takeBack"}
While(s, e) == TRUE

\* environments-76: every reader tree must remain as last written.
\* Byte equality of SKILL.md alone says nothing about preservation.
Shall(s, e, f) ==
  CASE e.event \in {"legacy", "takeBack"} -> f.preserved
    \* environments-76, environments-77: include the late arrival.
    [] e.event = "install" ->
         /\ (s.claude.reader \cup Arrival(e)) \subseteq f.reader
         /\ s.agents.reader \subseteq f.agentsReader
    \* environments-76: project removal.
    [] e.event = "unpair" ->
         /\ s.claude.reader \subseteq f.reader
         /\ s.agents.reader \subseteq f.agentsReader
====
