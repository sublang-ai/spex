---- MODULE b_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* ---- The rule ----

\* One file: it is a record of four fields, and where the command's own bytes
\* stand, the command wrote them over what it had read there.
File4(f) ==
  /\ f = [given |-> f.given, read |-> f.read, wrote |-> f.wrote, mine |-> f.mine]
  /\ f.wrote \in BOOLEAN
  /\ f.mine \in BOOLEAN
  /\ f.mine => f.wrote /\ f.given = f.read

\* The state: two such files, neither written while the command waits for the index.
Inv(s) ==
  /\ s = [phase |-> s.phase, add |-> s.add, requests |-> s.requests, lock |-> s.lock]
  /\ s.add \in BOOLEAN
  /\ File4(s.requests)
  /\ File4(s.lock)
  /\ s.phase = "index" => ~s.requests.wrote /\ ~s.lock.wrote

LEMMA BegunFile ==
  ASSUME NEW g, NEW r
  PROVE  File4(T!Begun(g, r)) /\ ~T!Begun(g, r).wrote
BY DEF File4, T!Begun

LEMMA EditedFile ==
  ASSUME NEW f, NEW g, File4(f)
  PROVE  File4(T!Edited(f, g)) /\ T!Edited(f, g).wrote = f.wrote
BY DEF File4, T!Edited

LEMMA OvertakenFile ==
  ASSUME NEW f, NEW x, NEW n, File4(f)
  PROVE  File4(T!Overtaken(f, x, n)) /\ T!Overtaken(f, x, n).wrote = f.wrote
BY EditedFile DEF T!Overtaken

\* The command writes only a file that stands as last known.
LEMMA WrittenFile ==
  ASSUME NEW f, File4(f), T!Same(f)
  PROVE  File4(T!Written(f))
BY DEF File4, T!Same, T!Written

LEMMA InvStart == Inv(T!Start)
BY BegunFile DEF Inv, T!Start

LEMMA InvEnded == Inv(T!Ended)
BY BegunFile DEF Inv, T!Ended

\* Where the command goes on to the archive, each file it wrote stood as last known.
LEMMA ResolvedFiles ==
  ASSUME NEW s, NEW e, Inv(s), T!Resolved(s, e).waits
  PROVE  File4(T!Resolved(s, e).requests) /\ File4(T!Resolved(s, e).lock)
<1> DEFINE y == T!Overtaken(s.requests, e.atWrite, "requests")
           l == T!Overtaken(s.lock, e.atWrite, "lock")
<1>1. File4(y) /\ File4(l) BY OvertakenFile DEF Inv
<1>2. /\ T!Same(l)
      /\ T!Resolved(s, e).lock = T!Written(l)
      /\ \/ s.add /\ T!Same(y) /\ T!Resolved(s, e).requests = T!Written(y)
         \/ T!Resolved(s, e).requests = s.requests
  BY DEF T!Resolved, Inv
<1> QED BY <1>1, <1>2, WrittenFile DEF Inv

LEMMA InvStep ==
  ASSUME NEW s, NEW e \in Events, Inv(s)
  PROVE  Inv(T!After(s, e))
<1>1. CASE e.event = "edit"
  BY <1>1, EditedFile DEF Inv, T!After
<1>2. CASE e.event = "begin"
  <2>1. e.add \in BOOLEAN BY <1>2 DEF Events
  <2>2. T!After(s, e) = T!AfterBegin(e) BY <1>2 DEF T!After
  <2> QED BY <2>1, <2>2, BegunFile DEF Inv, T!AfterBegin
<1>3. CASE e.event = "resolve"
  BY <1>3, InvEnded, ResolvedFiles DEF Inv, T!After
<1>4. CASE e.event = "finish"
  BY <1>4, InvEnded DEF T!After
<1> QED BY <1>1, <1>2, <1>3, <1>4 DEF Events

\* As the index arrives, each file holds what someone else left there, now or
\* after the edit at the write, unless it stands at its write as last known.
LEMMA ResolvedCases ==
  ASSUME NEW s, NEW e, s.add \/ T!Overtaken(s.requests, e.atWrite, "requests") = s.requests
  PROVE  /\ \/ T!Resolved(s, e).requests = T!Overtaken(s.requests, e.atWrite, "requests")
            \/ T!Resolved(s, e).requests = s.requests
            \/ T!Same(T!Overtaken(s.requests, e.atWrite, "requests"))
         /\ \/ T!Resolved(s, e).lock = T!Overtaken(s.lock, e.atWrite, "lock")
            \/ T!Resolved(s, e).lock = s.lock
            \/ T!Same(T!Overtaken(s.lock, e.atWrite, "lock"))
BY DEF T!Resolved

LEMMA InvRule ==
  ASSUME NEW s, Inv(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!Legal(s, e), T!When(e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt
<1>1. CASE e.event = "resolve"
  <2>1. s.phase = "index" BY <1>1 DEF T!Legal
  <2>2. ~s.requests.mine /\ ~s.lock.mine BY <2>1 DEF Inv, File4
  <2>3. /\ ~T!Overtaken(s.requests, e.atWrite, "requests").mine
        /\ ~T!Overtaken(s.lock, e.atWrite, "lock").mine
    BY <2>2 DEF T!Overtaken, T!Edited
  <2>4. s.add \/ T!Overtaken(s.requests, e.atWrite, "requests") = s.requests
    BY <1>1 DEF T!Legal, T!Overtaken
  <2>5. /\ T!LeftOrSame(T!Overtaken(s.requests, e.atWrite, "requests"),
                        T!Holds(T!Resolved(s, e).requests))
        /\ T!LeftOrSame(T!Overtaken(s.lock, e.atWrite, "lock"),
                        T!Holds(T!Resolved(s, e).lock))
    BY <2>2, <2>3, <2>4, ResolvedCases DEF T!LeftOrSame, T!Holds
  <2> QED BY <1>1, <2>5 DEF T!Shall, T!Effect
<1>2. CASE e.event = "finish"
  <2>1. ASSUME NEW f, File4(f)
        PROVE  T!LeftOrSame(f, T!Holds(f)) /\ T!LeftOrSame(f, T!Undone(f))
    BY <2>1 DEF File4, T!LeftOrSame, T!Holds, T!Undone, T!Same
  <2>2. /\ File4(T!Overtaken(s.requests, e.late, "requests"))
        /\ File4(T!Overtaken(s.lock, e.late, "lock"))
    BY OvertakenFile DEF Inv
  <2> QED BY <1>2, <2>1, <2>2 DEF Inv, T!Shall, T!Effect, T!Finished
<1> QED BY <1>1, <1>2 DEF T!When

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => Inv(state) BY InvStart DEF RuleInit
<1>2. Inv(state) /\ [RuleNext]_state => Inv(state)'
  BY InvStep DEF RuleNext, Inv, File4
<1>3. Inv(state) => RuleAt(state) BY InvRule
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* ---- The agreement ----

\* a's record h and b's set g name the same text, or the same absence.
SameText(h, g) ==
  \/ h = F!Absent /\ g = {}
  \/ \E t : h = F!Given(t) /\ g = {t}

\* a's pair, what a file holds and what was last known there, and b's file.
Link(held, seen, f) ==
  /\ f.wrote \in BOOLEAN
  /\ f.mine \in BOOLEAN
  /\ f.mine => f.wrote /\ f.given = f.read
  /\ IF f.mine THEN held = F!Ours ELSE SameText(held, f.given)
  /\ IF f.wrote THEN seen = F!Ours ELSE SameText(seen, f.read)

\* The two states: the same phase and command, and each file linked.
Both(x, y) ==
  /\ x = [phase |-> x.phase, add |-> x.add,
          requests |-> x.requests, lock |-> x.lock,
          requestsSeen |-> x.requestsSeen, lockSeen |-> x.lockSeen]
  /\ y = [phase |-> y.phase, add |-> y.add, requests |-> y.requests, lock |-> y.lock]
  /\ x.phase = y.phase
  /\ x.add = y.add
  /\ x.add \in BOOLEAN
  /\ Link(x.requests, x.requestsSeen, y.requests)
  /\ Link(x.lock, x.lockSeen, y.lock)

LEMMA TextNotOurs == ASSUME NEW h, NEW g, SameText(h, g) PROVE h # F!Ours
BY DEF SameText, F!Absent, F!Given, F!Ours

LEMMA TextEqual ==
  ASSUME NEW h, NEW g, NEW k, NEW m, SameText(h, g), SameText(k, m)
  PROVE  (h = k) = (g = m)
<1>1. \A t : F!Given(t) # F!Absent /\ {t} # {} BY DEF F!Given, F!Absent
<1>2. ASSUME NEW t, NEW u PROVE (F!Given(t) = F!Given(u)) = ({t} = {u})
  <2>1. F!Given(t).text = t /\ F!Given(u).text = u BY DEF F!Given
  <2>2. {t} = {u} => t = u OBVIOUS
  <2> QED BY <2>1, <2>2
<1> QED BY <1>1, <1>2 DEF SameText

LEMMA TextGiven ==
  /\ SameText(F!Absent, {})
  /\ \A t : SameText(F!Given(t), {t})
  /\ \A to : SameText(F!FromElse(to), T!Given(to))
BY DEF SameText, F!FromElse, T!Given

\* Linked files: the same answer to whether the file stands as last known.
LEMMA LinkSame ==
  ASSUME NEW h, NEW k, NEW f, Link(h, k, f)
  PROVE  /\ (h = k) = T!Same(f)
         /\ F!Label(h) = T!Holds(f)
<1>1. (h = F!Ours) = f.mine BY TextNotOurs DEF Link
<1>2. (h = k) = T!Same(f)
  <2>1. CASE f.wrote BY <1>1, <2>1 DEF Link, T!Same
  <2>2. CASE ~f.wrote BY <2>2, TextEqual DEF Link, T!Same
  <2> QED BY <2>1, <2>2 DEF Link
<1> QED BY <1>1, <1>2 DEF F!Label, T!Holds

LEMMA LinkBegun ==
  ASSUME NEW h, NEW g, NEW k, NEW m, SameText(h, g), SameText(k, m)
  PROVE  Link(h, k, T!Begun(g, m))
BY DEF Link, T!Begun

LEMMA LinkEdit ==
  ASSUME NEW h, NEW k, NEW f, NEW j, NEW g, Link(h, k, f), SameText(j, g)
  PROVE  Link(j, k, T!Edited(f, g))
BY DEF Link, T!Edited

LEMMA LinkOvertaken ==
  ASSUME NEW h, NEW k, NEW f, NEW x, NEW n, Link(h, k, f)
  PROVE  Link(F!Edited(h, x, n), k, T!Overtaken(f, x, n))
BY LinkEdit, TextGiven DEF F!Edited, F!Names, T!Overtaken, T!Names

\* A file the command writes stood as last known, and is linked as written.
LEMMA LinkWritten ==
  ASSUME NEW h, NEW k, NEW f, Link(h, k, f), T!Same(f)
  PROVE  Link(F!Ours, F!Ours, T!Written(f))
BY DEF Link, T!Same, T!Written

LEMMA LinkUndone ==
  ASSUME NEW h, NEW k, NEW f, Link(h, k, f)
  PROVE  F!Undone(h, k, TRUE) = T!Undone(f) /\ F!Undone(h, k, FALSE) = T!Holds(f)
BY LinkSame DEF Link, F!Undone, T!Undone, T!Same, T!Holds

LEMMA LinkRespects ==
  ASSUME NEW h, NEW k, NEW f, NEW c, Link(h, k, f)
  PROVE  F!Respects(h, k, c) = T!LeftOrSame(f, c)
BY LinkSame DEF F!Respects, T!LeftOrSame

LEMMA BothUnmoved ==
  ASSUME NEW x, NEW y, Both(x, y)
  PROVE  F!Unmoved(x) = T!BothSame(y)
BY LinkSame DEF Both, F!Unmoved, T!BothSame

\* As the index arrives, both go on or both end, with the files linked: to what
\* is known once the command goes on, or to what was known.
LEMMA BothResolved ==
  ASSUME NEW x, NEW y, NEW e, Both(x, y),
         x.add \/ ~T!Names(e.atWrite, "requests")
  PROVE  LET p == F!Resolved(x, e)
             q == T!Resolved(y, e)
         IN  /\ p.waits = q.waits
             /\ F!Label(p.requests) = T!Holds(q.requests)
             /\ F!Label(p.lock) = T!Holds(q.lock)
             /\ q.waits => /\ Link(p.requests, p.requests, q.requests)
                           /\ Link(p.lock, p.lock, q.lock)
<1>1. PICK r, l, u, w :
        /\ r = F!Edited(x.requests, e.atWrite, "requests")
        /\ l = F!Edited(x.lock, e.atWrite, "lock")
        /\ u = T!Overtaken(y.requests, e.atWrite, "requests")
        /\ w = T!Overtaken(y.lock, e.atWrite, "lock")
  OBVIOUS
<1>2. Link(r, x.requestsSeen, u) /\ Link(l, x.lockSeen, w)
  BY <1>1, LinkOvertaken DEF Both
<1>3. /\ (r = x.requestsSeen) = T!Same(u) /\ F!Label(r) = T!Holds(u)
      /\ (l = x.lockSeen) = T!Same(w) /\ F!Label(l) = T!Holds(w)
  BY <1>2, LinkSame
<1>4. /\ F!Label(x.requests) = T!Holds(y.requests)
      /\ F!Label(x.lock) = T!Holds(y.lock)
      /\ (x.requests = x.requestsSeen) = T!Same(y.requests)
  BY LinkSame DEF Both
<1>5. /\ T!Same(u) => Link(F!Ours, F!Ours, T!Written(u))
      /\ T!Same(w) => Link(F!Ours, F!Ours, T!Written(w))
  BY <1>2, LinkWritten
<1>6. F!Label(F!Ours) = T!Holds(T!Written(u))
  BY DEF F!Label, T!Holds, T!Written
<1>7. F!Label(F!Ours) = T!Holds(T!Written(w))
  BY DEF F!Label, T!Holds, T!Written
<1>8. CASE ~F!Unmoved(x)
  <2>1. ~T!BothSame(y) BY <1>8, BothUnmoved
  <2>2. F!Resolved(x, e) = [waits |-> FALSE, requests |-> x.requests, lock |-> x.lock]
    BY <1>8 DEF F!Resolved
  <2>3. T!Resolved(y, e) = [waits |-> FALSE, requests |-> y.requests, lock |-> y.lock]
    BY <2>1 DEF T!Resolved
  <2> QED BY <2>2, <2>3, <1>4
<1>9. CASE F!Unmoved(x) /\ x.add
  <2>1. T!BothSame(y) /\ y.add BY <1>9, BothUnmoved DEF Both
  <2>2. F!Resolved(x, e) =
          IF r # x.requestsSeen THEN [waits |-> FALSE, requests |-> r, lock |-> x.lock]
          ELSE IF l # x.lockSeen THEN [waits |-> FALSE, requests |-> F!Ours, lock |-> l]
          ELSE [waits |-> TRUE, requests |-> F!Ours, lock |-> F!Ours]
    BY <1>1, <1>9 DEF F!Resolved
  <2>3. T!Resolved(y, e) =
          IF ~T!Same(u) THEN [waits |-> FALSE, requests |-> u, lock |-> y.lock]
          ELSE IF ~T!Same(w) THEN [waits |-> FALSE, requests |-> T!Written(u), lock |-> w]
          ELSE [waits |-> TRUE, requests |-> T!Written(u), lock |-> T!Written(w)]
    BY <1>1, <2>1 DEF T!Resolved
  <2> QED BY <2>2, <2>3, <1>3, <1>4, <1>5, <1>6, <1>7
<1>10. CASE F!Unmoved(x) /\ ~x.add
  <2>1. T!BothSame(y) /\ ~y.add BY <1>10, BothUnmoved DEF Both
  <2>2. F!Resolved(x, e) =
          IF l # x.lockSeen THEN [waits |-> FALSE, requests |-> x.requests, lock |-> l]
          ELSE [waits |-> TRUE, requests |-> x.requests, lock |-> F!Ours]
    BY <1>1, <1>10 DEF F!Resolved
  <2>3. T!Resolved(y, e) =
          IF ~T!Same(w) THEN [waits |-> FALSE, requests |-> y.requests, lock |-> w]
          ELSE [waits |-> TRUE, requests |-> y.requests, lock |-> T!Written(w)]
    BY <1>1, <2>1 DEF T!Resolved
  <2>4. Link(x.requests, x.requests, y.requests)
    BY <1>10 DEF Both, F!Unmoved
  <2> QED BY <2>2, <2>3, <2>4, <1>3, <1>4, <1>5, <1>7
<1> QED BY <1>8, <1>9, <1>10

LEMMA BothStart == Both(F!Start, T!Start)
BY LinkBegun, TextGiven DEF Both, F!Start, T!Start, F!Blank

LEMMA BothEnded == Both(F!Blank("ended"), T!Ended)
BY LinkBegun, TextGiven DEF Both, F!Blank, T!Ended

LEMMA BothStep ==
  ASSUME NEW x, NEW y, NEW e \in Events, Both(x, y), T!Legal(y, e)
  PROVE  Both(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "edit"
  <2>1. e.lock \in BOOLEAN BY <1>1 DEF Events
  <2>2. SameText(F!FromElse(e.to), T!Given(e.to)) BY TextGiven
  <2>3. /\ Link(F!FromElse(e.to), x.requestsSeen, T!Edited(y.requests, T!Given(e.to)))
        /\ Link(F!FromElse(e.to), x.lockSeen, T!Edited(y.lock, T!Given(e.to)))
    BY <2>2, LinkEdit DEF Both
  <2>4. F!After(x, e) =
          [phase |-> x.phase, add |-> x.add,
           requests |-> IF e.lock THEN x.requests ELSE F!FromElse(e.to),
           lock |-> IF e.lock THEN F!FromElse(e.to) ELSE x.lock,
           requestsSeen |-> x.requestsSeen, lockSeen |-> x.lockSeen]
    BY <1>1, <2>1 DEF Both, F!After
  <2>5. T!After(y, e) =
          [phase |-> y.phase, add |-> y.add,
           requests |-> IF e.lock THEN y.requests ELSE T!Edited(y.requests, T!Given(e.to)),
           lock |-> IF e.lock THEN T!Edited(y.lock, T!Given(e.to)) ELSE y.lock]
    BY <1>1 DEF T!After
  <2> QED BY <2>1, <2>3, <2>4, <2>5 DEF Both
<1>2. CASE e.event = "begin"
  <2>1. e.add \in BOOLEAN BY <1>2 DEF Events
  <2>2. SameText(F!AtBegin(e), T!Standing(e))
    BY TextGiven DEF F!AtBegin, T!Standing
  <2>3. ASSUME NEW n
        PROVE  SameText(F!Edited(F!AtBegin(e), e.early, n),
                        IF T!Names(e.early, n) THEN {"second"} ELSE T!Standing(e))
    BY <2>2, TextGiven DEF F!Edited, F!Names, T!Names
  <2>4. /\ Link(F!Edited(F!AtBegin(e), e.early, "requests"), F!AtBegin(e),
                T!AfterBegin(e).requests)
        /\ Link(F!Edited(F!AtBegin(e), e.early, "lock"),
                F!Edited(F!AtBegin(e), e.early, "lock"),
                T!AfterBegin(e).lock)
    BY <2>2, <2>3, LinkBegun DEF T!AfterBegin
  <2>5. T!After(y, e) = T!AfterBegin(e) BY <1>2 DEF T!After
  <2>6. /\ T!AfterBegin(e) = [phase |-> T!AfterBegin(e).phase, add |-> T!AfterBegin(e).add,
                              requests |-> T!AfterBegin(e).requests,
                              lock |-> T!AfterBegin(e).lock]
        /\ T!AfterBegin(e).phase = "index"
        /\ T!AfterBegin(e).add = e.add
    BY DEF T!AfterBegin
  <2>7. F!After(x, e) =
          [phase |-> "index", add |-> e.add,
           requests |-> F!Edited(F!AtBegin(e), e.early, "requests"),
           lock |-> F!Edited(F!AtBegin(e), e.early, "lock"),
           requestsSeen |-> F!AtBegin(e),
           lockSeen |-> F!Edited(F!AtBegin(e), e.early, "lock")]
    BY <1>2 DEF F!After
  <2> QED BY <2>1, <2>4, <2>5, <2>6, <2>7 DEF Both
<1>3. CASE e.event = "resolve"
  <2>1. x.add \/ ~T!Names(e.atWrite, "requests") BY <1>3 DEF T!Legal, Both
  <2> QED BY <1>3, <2>1, BothResolved, BothEnded DEF Both, F!After, T!After
<1>4. CASE e.event = "finish"
  BY <1>4, BothEnded DEF F!After, T!After
<1> QED BY <1>1, <1>2, <1>3, <1>4 DEF Events

LEMMA LegalSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Both(x, y)
  PROVE  F!Legal(x, e) = T!Legal(y, e)
<1>1. CASE e.event = "edit" BY <1>1 DEF Both, F!Legal, T!Legal
<1>2. CASE e.event = "begin"
  <2>1. e.add \in BOOLEAN /\ e.fresh \in BOOLEAN BY <1>2 DEF Events
  <2> QED BY <1>2, <2>1 DEF Both, F!Legal, T!Legal
<1>3. CASE e.event = "resolve"
  BY <1>3 DEF Both, F!Legal, T!Legal, F!Names, T!Names
<1>4. CASE e.event = "finish" BY <1>4 DEF Both, F!Legal, T!Legal
<1> QED BY <1>1, <1>2, <1>3, <1>4 DEF Events

LEMMA EffectSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Both(x, y), T!Legal(y, e)
  PROVE  F!Effect(x, e) = T!Effect(y, e)
<1>1. CASE e.event = "edit" \/ e.event = "begin" BY <1>1 DEF F!Effect, T!Effect
<1>2. CASE e.event = "resolve"
  <2>1. x.add \/ ~T!Names(e.atWrite, "requests") BY <1>2 DEF T!Legal, Both
  <2> QED BY <1>2, <2>1, BothResolved DEF F!Effect, T!Effect
<1>3. CASE e.event = "finish"
  <2>1. e.denied \in BOOLEAN BY <1>3 DEF Events
  <2>2. /\ Link(F!Edited(x.requests, e.late, "requests"), x.requestsSeen,
                T!Overtaken(y.requests, e.late, "requests"))
        /\ Link(F!Edited(x.lock, e.late, "lock"), x.lockSeen,
                T!Overtaken(y.lock, e.late, "lock"))
    BY LinkOvertaken DEF Both
  <2>3. CASE ~F!Unmoved(x)
    BY <1>3, <2>3, BothUnmoved, LinkSame DEF Both, F!Effect, T!Effect, T!Finished
  <2>4. CASE F!Unmoved(x) /\ e.denied /\ x.add
    <3>1. (e.denied /\ x.add) = TRUE BY <2>1, <2>4 DEF Both
    <3> QED BY <1>3, <2>2, <2>4, <3>1, BothUnmoved, LinkUndone
            DEF Both, F!Effect, T!Effect, T!Finished
  <2>5. CASE F!Unmoved(x) /\ ~(e.denied /\ x.add)
    <3>1. (e.denied /\ x.add) = FALSE BY <2>1, <2>5 DEF Both
    <3> QED BY <1>3, <2>2, <2>5, <3>1, BothUnmoved, LinkUndone
            DEF Both, F!Effect, T!Effect, T!Finished
  <2> QED BY <2>3, <2>4, <2>5
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA ShallSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, NEW f, Both(x, y), T!When(e)
  PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
<1>1. ASSUME NEW z
      PROVE  /\ F!Respects(F!Edited(x.requests, z, "requests"), x.requestsSeen, f.requests)
                = T!LeftOrSame(T!Overtaken(y.requests, z, "requests"), f.requests)
             /\ F!Respects(F!Edited(x.lock, z, "lock"), x.lockSeen, f.lock)
                = T!LeftOrSame(T!Overtaken(y.lock, z, "lock"), f.lock)
  <2>1. Link(x.requests, x.requestsSeen, y.requests) /\ Link(x.lock, x.lockSeen, y.lock)
    BY DEF Both
  <2>2. /\ Link(F!Edited(x.requests, z, "requests"), x.requestsSeen,
                T!Overtaken(y.requests, z, "requests"))
        /\ Link(F!Edited(x.lock, z, "lock"), x.lockSeen, T!Overtaken(y.lock, z, "lock"))
    BY <2>1, LinkOvertaken
  <2>3. F!Respects(F!Edited(x.requests, z, "requests"), x.requestsSeen, f.requests)
          = T!LeftOrSame(T!Overtaken(y.requests, z, "requests"), f.requests)
    BY <2>2, LinkRespects
  <2>4. F!Respects(F!Edited(x.lock, z, "lock"), x.lockSeen, f.lock)
          = T!LeftOrSame(T!Overtaken(y.lock, z, "lock"), f.lock)
    BY <2>2, LinkRespects
  <2> QED BY <2>3, <2>4
<1>2. /\ F!Respects(x.requests, x.requestsSeen, f.requests) = T!LeftOrSame(y.requests, f.requests)
      /\ F!Respects(x.lock, x.lockSeen, f.lock) = T!LeftOrSame(y.lock, f.lock)
  BY LinkRespects DEF Both
<1>3. CASE e.event = "resolve" BY <1>1, <1>3 DEF F!Shall, T!Shall
<1>4. CASE e.event = "finish"
  BY <1>1, <1>2, <1>4, BothUnmoved DEF F!Shall, T!Shall
<1> QED BY <1>3, <1>4 DEF T!When

LEMMA BothAgree == ASSUME NEW x, NEW y, Both(x, y) PROVE AgreeAt(x, y)
<1>1. ASSUME NEW e \in Events PROVE (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY DEF F!When, F!While, T!When, T!While
<1>2. ASSUME NEW e \in Events, F!When(e) PROVE T!When(e)
  BY <1>2 DEF F!When, T!When
<1> QED BY <1>1, <1>2, LegalSame, EffectSame, ShallSame DEF AgreeAt

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Both(first, other) BY BothStart DEF AgreeInit
<1>2. Both(first, other) /\ [AgreeNext]_<<first, other>> => Both(first, other)'
  <2>1. ASSUME Both(first, other), AgreeNext PROVE Both(first', other')
    BY <2>1, BothStep DEF AgreeNext
  <2>2. ASSUME Both(first, other), UNCHANGED <<first, other>> PROVE Both(first', other')
    BY <2>2
  <2>3. Both(first, other)' = Both(first', other') BY DEF Both, Link, SameText
  <2> QED BY <2>1, <2>2, <2>3
<1>3. Both(first, other) => AgreeAt(first, other) BY BothAgree
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
