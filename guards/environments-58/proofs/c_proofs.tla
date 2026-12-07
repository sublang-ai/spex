---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* The proofs of translation c: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_c, TLAPS

\* The shape of every state c's model reaches.
CInv(s) ==
  /\ s \in [kind : {"none", "derived", "kept"}, ver : Version \cup {Missing},
            txt : Text \cup {Missing}, rec : Version \cup {Missing}]
  /\ s.kind = "none" => s.ver = Missing /\ s.txt = Missing
  /\ s.kind = "derived" => s.ver \in Version /\ s.txt = Missing
  /\ s.kind = "kept" => s.ver = Missing /\ s.txt \in Text

LEMMA CInvStart == CInv(T!Start)
BY DEF CInv, T!Start, T!NoFile

LEMMA CInvStep ==
  ASSUME NEW s, NEW e \in Events, CInv(s)
  PROVE  CInv(T!After(s, e))
<1>1. CASE e.event = "install"
  BY <1>1, VersionNotMissing, TextNotMissing DEF CInv, T!After, T!Prov, T!NoFile, Events
<1>2. CASE e.event = "write"
  BY <1>2, VersionNotMissing, TextNotMissing DEF CInv, T!After, Events
<1>3. CASE e.event = "forget"
  BY <1>3 DEF CInv, T!After, Events
<1> QED BY <1>1, <1>2, <1>3 DEF Events

\* The rule holds of the model's effect in every state of that shape.
LEMMA RuleInv ==
  ASSUME NEW s, CInv(s)
  PROVE  RuleAt(s)
<1> SUFFICES ASSUME NEW e \in Events, T!When(e), T!While(s, e)
             PROVE  T!Shall(s, e, T!Effect(s, e))
  BY DEF RuleAt, T!Legal
<1>1. e.event = "install" BY DEF T!When
<1>2. T!After(s, e).ver = s.ver /\ T!After(s, e).txt = s.txt
  BY <1>1, VersionNotMissing DEF CInv, T!After, T!While, T!Prov, T!NoFile, Events
<1> QED BY <1>1, <1>2, VersionNotMissing, TextNotMissing
        DEF CInv, T!Shall, T!Effect, T!While

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => CInv(state) BY CInvStart DEF RuleInit
<1>2. CInv(state) /\ [RuleNext]_state => CInv(state)'
  BY CInvStep DEF RuleNext
<1>3. CInv(state) => RuleAt(state) BY RuleInv
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* a's record and c's record say the same of the file, and of whether the
\* placement record names the derivation standing.
Same(x, y) ==
  /\ CInv(y)
  /\ x.derived = y.ver
  /\ x.kept = y.txt
  /\ y.kind = "derived" => ((x.rec = x.derived) <=> (y.rec = y.ver))

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>0. CInv(T!After(y, e)) BY CInvStep DEF Same
<1>1. CASE e.event = "install"
  <2>1. CASE y.kind = "none"
    BY <1>0, <1>1, <2>1, VersionNotMissing, TextNotMissing
       DEF Same, CInv, F!After, F!InstallAfter, F!Placing, T!After, T!Prov, T!NoFile, Events
  <2>2. CASE y.kind = "derived"
    BY <1>0, <1>1, <2>2, VersionNotMissing, TextNotMissing
       DEF Same, CInv, F!After, F!InstallAfter, F!Placing, T!After, T!Prov, T!NoFile, Events
  <2>3. CASE y.kind = "kept"
    BY <1>0, <1>1, <2>3, VersionNotMissing, TextNotMissing
       DEF Same, CInv, F!After, F!InstallAfter, F!Placing, T!After, T!Prov, T!NoFile, Events
  <2> QED BY <2>1, <2>2, <2>3 DEF Same, CInv
<1>2. CASE e.event = "write"
  BY <1>0, <1>2 DEF Same, CInv, F!After, T!After, Events
<1>3. CASE e.event = "forget"
  BY <1>0, <1>3, VersionNotMissing DEF Same, CInv, F!After, T!After, Events
<1> QED BY <1>1, <1>2, <1>3 DEF Events

LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1> SUFFICES ASSUME NEW e \in Events
             PROVE  /\ F!Legal(x, e) = T!Legal(y, e)
                    /\ F!Legal(x, e) =>
                         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
                         /\ F!Effect(x, e) = T!Effect(y, e)
                         /\ (F!When(e) /\ F!While(x, e)) =>
                              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
  BY DEF AgreeAt
<1>1. F!Legal(x, e) = T!Legal(y, e) BY DEF F!Legal, T!Legal, Events
<1>2. Same(F!After(x, e), T!After(y, e)) BY StepSame
<1>3. F!Effect(x, e) = T!Effect(y, e)
  BY <1>2 DEF Same, F!Effect, T!Effect, Events
<1>4. (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
  BY VersionNotMissing, TextNotMissing
     DEF Same, CInv, F!When, T!When, F!While, T!While, F!FileStands, F!IsWouldPlace,
         F!IsRecorded, F!Placing, T!Prov, Events
<1>5. ASSUME F!When(e), F!While(x, e), NEW f \in Effects(e)
      PROVE  F!Shall(x, e, f) = T!Shall(y, e, f)
  <2>1. e.event = "install" BY <1>5 DEF F!When
  <2>2. f.other \in BOOLEAN BY <1>5, <2>1 DEF Effects
  <2>3. y.kind # "none"
    BY <1>4, <1>5 DEF T!While
  <2> QED BY <2>2, <2>3, VersionNotMissing, TextNotMissing DEF Same, CInv, F!Shall, T!Shall
<1> QED BY <1>1, <1>3, <1>4, <1>5

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY DEF AgreeInit, Same, CInv, F!Start, T!Start, T!NoFile
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
