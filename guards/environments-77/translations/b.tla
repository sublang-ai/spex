---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* exports.ts placedHere and sameTree. Both matching and edited copies
\* have marks and manifest entries. Stale entries alone confer no
\* ownership in format 2, so need no state when a copy disappears.
EmptyFolder == [reader |-> {}, matching |-> {}, edited |-> {}]
Occupied(d) == d.reader \cup d.matching \cup d.edited

\* agent-folders.ts TABLE and exports.ts mirrorExports. The project
\* and home coincide. FALSE names Claude and TRUE the shared agents.
Start == [a \in BOOLEAN |-> EmptyFolder]

\* environments-77. Arrival can use a free or newly vacated name.
Legal(s, e) ==
  CASE e.event \in {"legacy", "takeBack"} ->
         Occupied(s[FALSE]) = {} /\ Occupied(s[TRUE]) = {}
    \* environments-77, install
    [] e.event = "install" ->
         e.arriving = Missing \/
         (e.arriving \notin s[FALSE].reader /\
          (e.arriving \notin Occupied(s[FALSE]) \/ e.arriving \notin e.selected))
    \* exports.ts removeExports accepts an empty folder too.
    [] e.event = "unpair" -> TRUE
    \* environments-77, reader actions
    [] e.event = "put" -> e.skill \notin Occupied(s[e.agents])
    [] OTHER -> e.skill \in Occupied(s[e.agents])

\* environments-77 and exports.ts sameTree. An edit to a marked
\* copy leaves its mark. A reader edit updates the protected bytes.
ReaderAction(d, e) ==
  CASE e.event = "put" -> [d EXCEPT !.reader = @ \cup {e.skill}]
    \* environments-77, edit
    [] e.event = "edit" ->
         [d EXCEPT !.matching = @ \ {e.skill},
                   !.edited = @ \cup (d.matching \cap {e.skill})]
    \* environments-77, remove
    [] OTHER -> [reader |-> d.reader \ {e.skill},
                 matching |-> d.matching \ {e.skill},
                 edited |-> d.edited \ {e.skill}]

\* environments-77, late arrival in Claude
Arrival(e) == {e.arriving} \cap Skill

\* exports.ts mirror. Skip existing reader trees. Leave matching
\* copies, stage the rest, then check readers again before rename.
\* A deselected placement goes before staging. If the arriving name
\* is never staged, the reader puts it after the call.
Mirror(d, selected, arriving) ==
  LET keep == d.matching \cap selected
      stage == (selected \ d.reader) \ keep
  IN [reader |-> d.reader \cup arriving,
      matching |-> keep \cup (stage \ arriving),
      edited |-> {}]

After(s, e) ==
  \* exports.ts publicEntries and mirrorExports. Both levels write
  \* both locations and an applet contributes no selected skill.
  CASE e.event = "install" ->
         [a \in BOOLEAN |-> Mirror(s[a], e.selected, IF a THEN {} ELSE Arrival(e))]
    \* exports.ts removeExports skips standing unmarked folders.
    [] e.event = "unpair" ->
         [a \in BOOLEAN |-> [EmptyFolder EXCEPT !.reader = s[a].reader]]
    \* environments-77, disposable histories
    [] e.event \in {"legacy", "takeBack"} -> s
    \* environments-77, reader actions
    [] OTHER -> [s EXCEPT ![e.agents] = ReaderAction(@, e)]

Effect(s, e) ==
  \* exports.ts readExportsManifest and placedHere. Format 1 sets
  \* marked to false, so the listed unmarked folder counts as placed.
  CASE e.event = "legacy" ->
         \* exports.ts removeExports deletes it and mirror swaps it out.
         [preserved |-> FALSE]
    \* exports.ts mirror. After the last readers check, rename moves
    \* the substitute to staging and finally removes it with staging.
    [] e.event = "takeBack" -> [preserved |-> FALSE]
    \* exports.ts mirror and removeExports
    [] e.event \in {"install", "unpair"} ->
         LET result == After(s, e)
         IN [reader |-> result[FALSE].reader, placed |-> result[FALSE].matching,
             agentsReader |-> result[TRUE].reader, agentsPlaced |-> result[TRUE].matching]
    \* environments-77, reader actions
    [] OTHER -> <<>>

\* environments-76, placement or removal
When(e) == e.event \in {"install", "unpair", "legacy", "takeBack"}

\* environments-76, no further preconditions
While(s, e) == TRUE

\* environments-76, environments-77. Preservation is measured by
\* exact reader trees, including any put during placement.
Shall(s, e, f) ==
  CASE e.event \in {"legacy", "takeBack"} -> f.preserved
    \* environments-76 and environments-78, edits to marked copies
    \* do not make those copies reader folders.
    [] OTHER ->
         /\ s[FALSE].reader \subseteq f.reader
         /\ s[TRUE].reader \subseteq f.agentsReader
         /\ IF e.event = "install" THEN Arrival(e) \subseteq f.reader ELSE TRUE
====
