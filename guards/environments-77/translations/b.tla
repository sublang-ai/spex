---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* exports.ts placedHere and sameTree. A mark here always has a manifest
\* entry. Stale names without a mark have no bearing on either check.
EmptyFolder == [reader |-> {}, matching |-> {}, edited |-> {}]
Standing(d) == d.reader \cup d.matching \cup d.edited

\* agent-folders.ts TABLE and exports.ts mirrorExports. Both levels
\* resolve to these same two locations in environments-77.
Start == [claude |-> EmptyFolder, agents |-> EmptyFolder]

\* environments-77 and exports.ts standing
Target(s, e) == IF e.agents THEN s.agents ELSE s.claude

Legal(s, e) ==
  \* environments-77: independent legacy and takeBack histories
  CASE e.event \in {"legacy", "takeBack"} ->
         Standing(s.claude) = {} /\ Standing(s.agents) = {}
    \* exports.ts mirror removes deselected placements before copying.
    [] e.event = "install" ->
         e.arriving = Missing \/
         (e.arriving \notin s.claude.reader /\
          (e.arriving \notin Standing(s.claude) \/ e.arriving \notin e.selected))
    \* exports.ts removeExports also handles a missing manifest.
    [] e.event = "unpair" -> TRUE
    \* environments-77: reader actions
    [] e.event = "put" -> e.skill \notin Standing(Target(s, e))
    [] e.event \in {"edit", "remove"} -> e.skill \in Standing(Target(s, e))

\* environments-77: the reader changes only SKILL.md on edit.
\* exports.ts placedHere still finds the mark, sameTree now fails.
ReaderAction(d, e) ==
  CASE e.event = "put" -> [d EXCEPT !.reader = @ \cup {e.skill}]
    \* exports.ts sameTree
    [] e.event = "edit" ->
         [d EXCEPT !.matching = @ \ {e.skill},
                   !.edited = @ \cup (d.matching \cap {e.skill})]
    \* exports.ts standing
    [] e.event = "remove" ->
         [reader |-> d.reader \ {e.skill}, matching |-> d.matching \ {e.skill},
          edited |-> d.edited \ {e.skill}]

\* exports.ts mirror: skip reader trees, retain matches, stage the rest.
\* A late unmarked target fails placedHere after copyTree. At a name
\* with no copy the reader arrives after the removal loop and return.
Mirror(d, names, late) ==
  LET keep == names \cap d.matching
      staged == names \ (d.reader \cup keep)
  IN [reader |-> d.reader \cup late,
      matching |-> keep \cup (staged \ late),
      edited |-> {}]

\* exports.ts removeExports: unmarked trees survive even if listed.
ClearPlaced(d) == [EmptyFolder EXCEPT !.reader = d.reader]

\* environments-77: optional arrival in Claude only
Arrival(e) == IF e.arriving \in Skill THEN {e.arriving} ELSE {}

After(s, e) ==
  \* exports.ts publicEntries, mirrorExports: only main skills, both paths.
  CASE e.event = "install" ->
         [claude |-> Mirror(s.claude, e.selected, Arrival(e)),
          agents |-> Mirror(s.agents, e.selected, {})]
    \* exports.ts removeExports
    [] e.event = "unpair" ->
         [claude |-> ClearPlaced(s.claude), agents |-> ClearPlaced(s.agents)]
    \* environments-77: disposable histories
    [] e.event \in {"legacy", "takeBack"} -> s
    \* environments-77: one reader action in one folder
    [] OTHER -> IF e.agents
                THEN [s EXCEPT !.agents = ReaderAction(@, e)]
                ELSE [s EXCEPT !.claude = ReaderAction(@, e)]

\* exports.ts readExportsManifest, placedHere: format 1 lists the
\* name but the standing reader folder has no mark.
LegacyResult(e) ==
  LET d == [EmptyFolder EXCEPT !.reader = {e.skill}]
      result == IF e.removal THEN ClearPlaced(d) ELSE Mirror(d, {e.skill}, {})
  IN e.skill \in result.reader

\* exports.ts mirror: after rename(target, replaced), placedHere on old
\* finds no mark on the moved reader tree. restore succeeds and skips
\* the staged copy, leaving the entire reader tree at target.
TakeBackResult == [preserved |-> TRUE]

Effect(s, e) ==
  \* exports.ts mirror and removeExports
  CASE e.event = "legacy" -> [preserved |-> LegacyResult(e)]
    \* exports.ts mirror, restore
    [] e.event = "takeBack" -> TakeBackResult
    \* exports.ts copyTree and sameTree, with distinct fixture texts
    [] e.event \in {"install", "unpair"} ->
         LET t == After(s, e)
         IN [reader |-> t.claude.reader, placed |-> t.claude.matching,
             agentsReader |-> t.agents.reader, agentsPlaced |-> t.agents.matching]
    \* environments-77: reader actions report no fields
    [] OTHER -> <<>>

\* environments-76: every placement or removal, including both histories.
When(e) == e.event \in {"install", "unpair", "legacy", "takeBack"}
\* environments-76 has no further condition.
While(s, e) == TRUE

\* environments-76: require every reader tree intact. A match on the
\* single SKILL.md file alone says nothing about a change to that tree.
Shall(s, e, f) ==
  CASE e.event \in {"legacy", "takeBack"} -> f.preserved
    \* environments-76, environments-77: include a folder put during install.
    [] OTHER ->
         /\ s.claude.reader \subseteq f.reader
         /\ s.agents.reader \subseteq f.agentsReader
         /\ IF e.event = "install" THEN Arrival(e) \subseteq f.reader ELSE TRUE
====
