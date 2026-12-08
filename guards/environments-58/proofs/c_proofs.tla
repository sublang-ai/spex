---- MODULE c_proofs ----
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
\* SPDX-License-Identifier: Apache-2.0
EXTENDS SpexStatements_c, TLAPS

\* The record update on a nonproviding install leaves its file field intact.
HasFields(s) == s = [file |-> s.file, recorded |-> s.recorded]

LEMMA RuleStep == \A s, e :
  HasFields(s) /\ T!When(e) /\ T!While(s, e) => T!Shall(s, e, T!Effect(s, e))
BY SMT DEF HasFields, T!When, T!While, T!Shall, T!Effect, T!InstallState

LEMMA RuleStateStep == \A s : \A e \in Events : HasFields(s) => HasFields(T!After(s, e))
BY SMT DEF HasFields, Events, T!After, T!InstallState, T!Start

THEOREM RuleProved == KeepsRule
<1>1. RuleInit => HasFields(state) BY DEF RuleInit, HasFields, T!Start
<1>2. HasFields(state) /\ [RuleNext]_state => HasFields(state)'
  BY RuleStateStep DEF RuleNext
<1>3. HasFields(state) => RuleAt(state) BY RuleStep DEF RuleAt
<1> QED BY <1>1, <1>2, <1>3, PTL DEF KeepsRule, RuleSpec

\* Repack the three fields of a state into the two records used by c.
Flat(v, t, r) == [derived |-> v, kept |-> t, saved |-> r]
Packed(v, t, r) == [file |-> T!FileBytes(v, t), recorded |-> r]
Related(x, y) ==
  /\ x = Flat(x.derived, x.kept, x.saved)
  /\ y = Packed(x.derived, x.kept, x.saved)

LEMMA InstallRelated == \A v, t, r, e :
  Related(F!Install(Flat(v, t, r), F!Target(e)), T!InstallState(Packed(v, t, r), e))
BY SMT DEF Related, Flat, Packed, F!Install, F!Target, F!Matches, F!Start,
           T!InstallState, T!Provides, T!MatchesRecord, T!Start, T!FileBytes

LEMMA RelatedStep == \A x, y : \A e \in Events :
  Related(x, y) => Related(F!After(x, e), T!After(y, e))
<1>1. TAKE x, y
<1>2. TAKE e \in Events
<1>3. CASE e.event = "install"
  BY <1>3, InstallRelated DEF Related, F!After, T!After
<1>4. CASE e.event = "write"
  BY <1>4, SMT DEF Related, Flat, Packed, F!After, T!After, T!FileBytes
<1>5. CASE e.event = "forget"
  BY <1>5, SMT DEF Related, Flat, Packed, F!After, T!After
<1> QED BY <1>3, <1>4, <1>5 DEF Events

LEMMA RuleConditions == \A x, y, e : Related(x, y) =>
  ((F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e)))
BY SMT DEF Related, Packed, F!When, F!While, F!Matches, F!Target,
           T!When, T!While, T!MatchesRecord, T!Provides, T!Start, T!FileBytes

LEMMA ReportedEffects == \A x, y : \A e \in Events :
  Related(x, y) => F!Effect(x, e) = T!Effect(y, e)
<1>1. TAKE x, y
<1>2. TAKE e \in Events
<1>3. CASE e.event = "install"
  BY <1>3, RelatedStep DEF Related, Packed, F!Effect, T!Effect, T!After, T!FileBytes
<1>4. CASE e.event # "install" BY <1>4 DEF F!Effect, T!Effect
<1> QED BY <1>3, <1>4

LEMMA SameJudgment == \A x, y, e : \A f \in Effects(e) :
  Related(x, y) /\ e.event = "install" => F!Shall(x, e, f) = T!Shall(y, e, f)
BY SMT DEF Effects, Related, Packed, T!FileBytes, F!Shall, T!Shall

LEMMA AgreementAtRelated == \A x, y : Related(x, y) => AgreeAt(x, y)
BY RuleConditions, ReportedEffects, SameJudgment
   DEF AgreeAt, F!Legal, T!Legal, F!When

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Related(first, other)
  BY DEF AgreeInit, Related, Flat, Packed, F!Start, T!Start, T!FileBytes
<1>2. Related(first, other) /\ [AgreeNext]_<<first, other>> => Related(first, other)'
  BY RelatedStep DEF AgreeNext, Related
<1>3. Related(first, other) => AgreeAt(first, other) BY AgreementAtRelated
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
