---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration

\* environments-77, environments-78: a marked copy may match or be edited.
EmptyFolder == [reader |-> {}, matching |-> {}, edited |-> {}]
Start == [claude |-> EmptyFolder, agents |-> EmptyFolder]
Standing(d) == d.reader \cup d.matching \cup d.edited
Target(s, e) == IF e.agents THEN s.agents ELSE s.claude

Legal(s, e) ==
  \* environments-77: the two disposable histories require empty folders.
  CASE e.event \in {"legacy", "takeBack"} ->
         Standing(s.claude) = {} /\ Standing(s.agents) = {}
    \* environments-77: an arrival may follow removal of a deselected copy.
    [] e.event = "install" ->
         e.arriving = Missing \/ e.arriving \notin Standing(s.claude)
         \/ (e.arriving \notin s.claude.reader /\ e.arriving \notin e.selected)
    \* exports.ts removeExports also runs with no manifest.
    [] e.event = "unpair" -> TRUE
    \* environments-77: put needs a free name, edit and remove a standing one.
    [] e.event = "put" -> e.skill \notin Standing(Target(s, e))
    [] e.event \in {"edit", "remove"} -> e.skill \in Standing(Target(s, e))

ReaderStep(d, e) ==
  \* environments-77: the reader puts an unmarked folder.
  CASE e.event = "put" -> [d EXCEPT !.reader = @ \cup {e.skill}]
    \* environments-78: a file edit leaves the placement mark intact.
    [] e.event = "edit" ->
         [d EXCEPT !.matching = @ \ {e.skill},
                   !.edited = @ \cup (d.matching \cap {e.skill})]
    \* exports.ts placedHere: a stale format 2 name without a mark is inert.
    [] e.event = "remove" ->
         [reader |-> d.reader \ {e.skill}, matching |-> d.matching \ {e.skill},
          edited |-> d.edited \ {e.skill}]

\* exports.ts mirror: remove deselected marked copies. Skip existing readers
\* and check again after copyTree. Matching copies stay, edited ones swap.
Mirror(d, selected, arrival) ==
  LET skipped == d.reader \cup arrival
      kept == d.matching \cap selected
      staged == selected \ (kept \cup d.reader)
  IN [reader |-> skipped, matching |-> kept \cup (staged \ arrival), edited |-> {}]

\* exports.ts removeExports: only marked copies in the ordinary histories.
Unpaired(d) == [EmptyFolder EXCEPT !.reader = d.reader]

After(s, e) ==
  \* environments-77: the two disposable projects leave this one alone.
  CASE e.event \in {"legacy", "takeBack"} -> s
    \* agent-folders.ts TABLE and exports.ts mirrorExports: shared paths.
    [] e.event = "install" ->
         [claude |-> Mirror(s.claude, e.selected,
                            IF e.arriving = Missing THEN {} ELSE {e.arriving}),
          agents |-> Mirror(s.agents, e.selected, {})]
    \* exports.ts removeExports
    [] e.event = "unpair" ->
         [claude |-> Unpaired(s.claude), agents |-> Unpaired(s.agents)]
    \* environments-77: the reader acts in just one folder.
    [] OTHER -> IF e.agents THEN [s EXCEPT !.agents = ReaderStep(@, e)]
                ELSE [s EXCEPT !.claude = ReaderStep(@, e)]

Effect(s, e) ==
  \* exports.ts placedHere accepts a format 1 name alone. Both mirror
  \* and removeExports therefore take the unmarked tree away.
  CASE e.event = "legacy" -> [preserved |-> FALSE]
    \* exports.ts mirror: rename moves the replacement after the last
    \* readers check. The staging cleanup deletes the moved folder.
    [] e.event = "takeBack" -> [preserved |-> FALSE]
    \* environments-77: observe the files after placement or removal.
    [] e.event \in {"install", "unpair"} ->
         LET t == After(s, e)
         IN [reader |-> t.claude.reader, placed |-> t.claude.matching,
             agentsReader |-> t.agents.reader, agentsPlaced |-> t.agents.matching]
    \* environments-77: no observations at reader operations.
    [] OTHER -> <<>>

\* environments-76: every placement or removal, with no other condition.
When(e) == e.event \in {"install", "unpair", "legacy", "takeBack"}
While(s, e) == TRUE

Shall(s, e, f) ==
  \* environments-76: protect the unmarked legacy tree and the late replacement.
  IF e.event \in {"legacy", "takeBack"} THEN f.preserved
  \* environments-76: every reader tree must survive in its own folder,
  \* including any that arrived during placement.
  ELSE /\ s.claude.reader \subseteq f.reader
       /\ s.agents.reader \subseteq f.agentsReader
       /\ IF e.event = "install"
          THEN e.arriving = Missing \/ e.arriving \in f.reader
          ELSE TRUE
====
