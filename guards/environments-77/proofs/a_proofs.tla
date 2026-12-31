---- MODULE a_proofs ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS SpexStatements_a, TLAPS

LEMMA ReaderPreserved ==
  \A s, e : T!When(e) => T!Shall(s, e, T!Effect(s, e))
<1>1. TAKE s, e
<1>2. CASE e.event = "install"
  BY <1>2 DEF T!Shall, T!Effect, T!After, T!Mirror
<1>3. CASE e.event = "unpair"
  BY <1>3 DEF T!Shall, T!Effect, T!After, T!ClearPlaced, T!EmptyDir
<1>4. CASE e.event = "legacy"
  BY <1>4 DEF T!Shall, T!Effect, T!LegacyResult, T!Mirror, T!ClearPlaced, T!EmptyDir
<1>5. CASE e.event = "takeBack"
  BY <1>5 DEF T!Shall, T!Effect, T!TakeBackResult
<1> QED BY <1>2, <1>3, <1>4, <1>5 DEF T!When

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY ReaderPreserved DEF RuleAt
<1> QED BY <1>1, PTL DEF KeepsRule
====
