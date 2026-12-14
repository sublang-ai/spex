---- MODULE c_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_c, TLAPS

\* Inspection supplies the content code and both language flags.
Valid(s) ==
  s \in [phase : {"start", "read", "saved", "done"},
         contents : 0..6, fromChinese : BOOLEAN, toChinese : BOOLEAN]

LEMMA ValidStart == Valid(T!Start)
BY DEF Valid, T!Start

LEMMA ValidStep ==
  \A s : Valid(s) => \A e \in Events : Valid(T!After(s, e))
BY DEF Valid, Events, T!After, T!Start

\* Both histories include Chinese exactly when either language is Chinese.
LEMMA SameHistory ==
  \A s : Valid(s) => (F!Recognized(s) = (s.contents \in T!History(s)))
BY DEF Valid, F!Recognized, T!History

\* The explicit list in c covers exactly the unrecognized existing files.
LEMMA ContentCodes == \A n \in 0..6 : n \in {0, 1, 2, 3, 4, 5, 6}
BY SMT

LEMMA SameWhile ==
  \A s : Valid(s) => \A e : F!While(s, e) = T!While(s, e)
BY ContentCodes DEF Valid, F!While, T!While

\* A protected seed cannot be the subject of a successful write.
LEMMA NoWrite ==
  \A s : Valid(s) => \A e :
    T!While(s, e) => ~(T!Attempt(s) /\ s.phase = "read")
BY SameWhile, SameHistory DEF F!While, F!Recognized, T!Attempt

LEMMA RuleValid == \A s : Valid(s) => RuleAt(s)
BY NoWrite DEF RuleAt, T!When, T!Effect, T!Shall

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => Valid(state) BY ValidStart DEF RuleInit
<1>2. Valid(state) /\ [RuleNext]_state => Valid(state)'
  BY ValidStep DEF RuleNext
<1>3. Valid(state) => RuleAt(state) BY RuleValid
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* At a legal finish the phase is either read or saved.
LEMMA SameEffect ==
  \A s : Valid(s) => \A e \in Events :
    F!Legal(s, e) => F!Effect(s, e) = T!Effect(s, e)
BY SameHistory DEF Events, F!Legal, F!Effect, T!Effect, T!Attempt,
                   F!Target, T!Template, F!Kept, F!Published

LEMMA AgreeValid == \A s : Valid(s) => AgreeAt(s, s)
BY SameWhile, SameEffect DEF AgreeAt, F!Legal, T!Legal, F!When, T!When,
                            F!Shall, T!Shall

Same(x, y) == x = y /\ Valid(y)

LEMMA SameStep ==
  \A s : \A e \in Events : F!After(s, e) = T!After(s, e)
BY DEF F!After, T!After, F!Start, T!Start

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other)
  BY ValidStart DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY SameStep, ValidStep DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeValid DEF Same
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
