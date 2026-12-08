---- MODULE b_proofs ----
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* SPDX-License-Identifier: Apache-2.0
EXTENDS SpexStatements_b, TLAPS

LEMMA RuleAnyState == \A s : RuleAt(s)
BY SMT DEF RuleAt, T!Legal, T!When, T!While, T!Shall, T!Effect, T!Install

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* Only one of the two fields identifies the contents of a standing file.
FileOf(x) == [derived |-> x.derived, kept |-> x.kept, other |-> FALSE]

\* Each state uses the declared record shape. The saved version in the
\* first state determines the current hash match in the second.
Same(x, y) ==
  /\ x = [derived |-> x.derived, kept |-> x.kept, saved |-> x.saved]
  /\ x.derived = Missing \/ x.kept = Missing
  /\ y = [file |-> FileOf(x), hashMatches |-> F!Matches(x, x.saved)]

LEMMA TargetBytes == \A e : T!Desired(e) = T!ReleaseFile(F!Target(e))
BY SMT DEF T!Desired, T!ReleaseFile, F!Target, T!EmptyFile

LEMMA InstallSame ==
  ASSUME NEW x, NEW y, NEW e, Same(x, y)
  PROVE Same(F!Install(x, F!Target(e)), T!Install(y, e))
<1>1. T!Desired(e) = T!ReleaseFile(F!Target(e)) BY TargetBytes
<1>2. CASE F!Target(e) = Missing
  BY <1>1, <1>2, SMT DEF Same, FileOf, F!Install, F!Start, F!Matches,
                            T!Install, T!EmptyFile, T!ReleaseFile
<1>3. CASE F!Target(e) # Missing
  BY <1>1, <1>3, SMT DEF Same, FileOf, F!Install, F!Matches,
                            T!Install, T!EmptyFile, T!ReleaseFile
<1> QED BY <1>2, <1>3

LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE Same(F!After(x, e), T!After(y, e))
<1>1. CASE e.event = "install"
  BY <1>1, InstallSame, SMT DEF F!After, T!After
<1>2. CASE e.event = "write"
  BY <1>2, SMT DEF Same, FileOf, F!Matches, F!After, T!After
<1>3. CASE e.event = "forget"
  BY <1>3, SMT DEF Same, FileOf, F!Matches, F!After, T!After
<1> QED BY <1>1, <1>2, <1>3, SMT DEF Events

LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE AgreeAt(x, y)
<1>1. ASSUME NEW e \in Events PROVE F!Effect(x, e) = T!Effect(y, e)
  <2>1. Same(F!After(x, e), T!After(y, e)) BY StepSame
  <2> QED BY <2>1, SMT DEF Same, FileOf, F!Effect, T!Effect, T!After
<1>2. ASSUME NEW e \in Events, e.event = "install"
      PROVE F!While(x, e) = T!While(y, e)
  BY TargetBytes, SMT DEF Same, FileOf, F!Matches, F!While, T!While, T!EmptyFile, T!ReleaseFile
<1>3. ASSUME NEW e \in Events, e.event = "install", NEW f \in Effects(e)
      PROVE F!Shall(x, e, f) = T!Shall(y, e, f)
  <2>1. f \in [derived : Version \cup {Missing}, kept : Text \cup {Missing}, other : BOOLEAN]
    BY <1>3, SMT DEF Effects
  <2>2. f = [derived |-> f.derived, kept |-> f.kept, other |-> f.other]
    BY <2>1, SMT
  <2>3. f.other \in BOOLEAN BY <2>1, SMT
  <2> QED BY <2>2, <2>3, SMT DEF Same, FileOf, F!Shall, T!Shall
<1> QED BY <1>1, <1>2, <1>3, SMT DEF AgreeAt, F!When, T!When, F!Legal, T!Legal

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY SMT DEF AgreeInit, Same, FileOf, F!Matches, F!Start, T!Start, T!EmptyFile, T!ReleaseFile
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
