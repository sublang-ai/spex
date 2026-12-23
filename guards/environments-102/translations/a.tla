---- MODULE a ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, Naturals

\* ---------------------------------------------------------------------
\* The state.
\*
\* open     - a publication was begun by `begin` and has not been ended by
\*            `finish`.
\* at       - the point `begin` named for it: 0, 1 or 2; 0 where none is open.
\* license  - the folder's meta.yaml still holds its license.
\* manifest, skill, readme
\*          - whether the person changed meta.yaml, SKILL.md or README.md
\*            since the open publication began; FALSE where none is open.
\*            Every change gives bytes the file has not held before, so a
\*            changed file never holds its former bytes again.
\* ---------------------------------------------------------------------

Start ==
  [open |-> FALSE, at |-> 0, license |-> TRUE,
   manifest |-> FALSE, skill |-> FALSE, readme |-> FALSE]

\* The declaration: one publication at a time; `finish` ends the one begun,
\* and gives what it sent even where it ended without coming to its point;
\* the license line is taken out at most once; the person may rewrite a
\* file at any time.
Legal(s, e) ==
  CASE e.event = "publish" -> ~s.open
    [] e.event = "begin" -> ~s.open
    [] e.event = "finish" -> s.open
    [] e.event = "dropLicense" -> s.license
    [] OTHER -> TRUE

\* ---------------------------------------------------------------------
\* The model: what the code does.
\* ---------------------------------------------------------------------

\* The bytes a file holds now, against those it held when the publication
\* began.
BytesNow(changed) == IF changed THEN "after" ELSE "before"

SentNothing ==
  [sent |-> FALSE, manifest |-> Missing, skill |-> Missing,
   readme |-> Missing, whole |-> Missing]

SentRelease(m, k, r) ==
  [sent |-> TRUE, manifest |-> m, skill |-> k, readme |-> r, whole |-> TRUE]

\* What the publication that `begin` started sends in the end.
FinishEffect(s) ==
  \* commands/publish.ts, publicationIssues after the first reading, and
  \* archive.ts, capturePublication, publicationIssues of the packed
  \* release: a manifest without a license is refused before any upload.
  IF ~s.license THEN SentNothing
  \* commands/publish.ts: capturePublication runs after checkPublishOrg has
  \* been answered, so every file is read as it stands now.
  ELSE IF s.at = 0
  THEN SentRelease(BytesNow(s.manifest), BytesNow(s.skill), BytesNow(s.readme))
  \* archive.ts, capturePublication: each file is read again and compared
  \* with its first reading. README.md and meta.yaml were read before the
  \* wait (capture.ts, walk in byPath order), so a change to one is found.
  ELSE IF s.readme \/ s.manifest THEN SentNothing
  \* capture.ts, captureFile: SKILL.md is read only now, as it stands.
  ELSE IF s.at = 1
  THEN SentRelease("before", BytesNow(s.skill), "before")
  \* archive.ts, capturePublication: SKILL.md too was read before the wait.
  ELSE IF s.skill THEN SentNothing
  ELSE SentRelease("before", "before", "before")

Effect(s, e) ==
  \* commands/publish.ts, a run nobody interrupts: refused without a license,
  \* else the captured folder goes up, which nobody changed.
  CASE e.event = "publish" ->
         IF s.license
         THEN SentRelease("before", "before", "before")
         ELSE SentNothing
    \* commands/publish.ts: publicationIssues of the first reading refuses a
    \* manifest without a license before the registry is asked, so the
    \* publication comes to none of the three points.
    [] e.event = "begin" -> [waits |-> s.license]
    [] e.event = "finish" -> FinishEffect(s)
    \* The person's own changes give no effect.
    [] OTHER -> <<>>

After(s, e) ==
  \* commands/publish.ts writes nothing in the folder.
  CASE e.event = "publish" -> s
    [] e.event = "begin" ->
         [open |-> TRUE, at |-> e.at, license |-> s.license,
          manifest |-> FALSE, skill |-> FALSE, readme |-> FALSE]
    [] e.event = "rewriteManifest" ->
         [s EXCEPT !.manifest = s.open]
    [] e.event = "rewriteSkill" ->
         [s EXCEPT !.skill = s.open]
    [] e.event = "rewriteReadme" ->
         [s EXCEPT !.readme = s.open]
    \* Taking the license out changes the bytes of meta.yaml as well.
    [] e.event = "dropLicense" ->
         [s EXCEPT !.license = FALSE, !.manifest = s.open]
    \* The publication has ended.
    [] OTHER ->
         [open |-> FALSE, at |-> 0, license |-> s.license,
          manifest |-> FALSE, skill |-> FALSE, readme |-> FALSE]

\* ---------------------------------------------------------------------
\* The rule: environments-93, clause by clause.
\* ---------------------------------------------------------------------

\* environments-93: "When a publication of a package's folder runs". What a
\* publication uploaded is given where it ends: at `publish` or at `finish`.
When(e) == e.event \in {"publish", "finish"}

\* environments-93 states no Where and no While clause.
While(s, e) == TRUE

\* environments-93, "the release it checked", with environments-59, "a
\* manifest without a description or a license ... is refused ... before any
\* upload": a folder whose meta.yaml lost its license holds no release that
\* passes the check.
PassesCheck(s) == s.license

\* environments-93: "where a file its capture had read holds other bytes ...
\* when the capture, having read them all, reads that file again". At point
\* 0 the capture had read no file, at point 1 README.md and meta.yaml, and at
\* point 2 every file.
ChangedSinceRead(s) ==
  \/ s.at \in {1, 2} /\ (s.manifest \/ s.readme)
  \/ s.at = 2 /\ s.skill

\* environments-93: "each file holding the bytes its capture read from that
\* folder". This is asked only where no file changed after its reading, so
\* the capture read each file as it stands at the end. `whole` says that the
\* release is the folder's, no file missing, added or of another mode.
\* environments-101 plays no part: this command supplies no org or license.
HoldsWhatCaptureRead(s, f) ==
  /\ f.manifest = (IF s.manifest THEN "after" ELSE "before")
  /\ f.skill = (IF s.skill THEN "after" ELSE "before")
  /\ f.readme = (IF s.readme THEN "after" ELSE "before")
  /\ f.whole \in BOOLEAN
  /\ f.whole = TRUE

\* environments-93: "shall upload only the release it checked, each file
\* holding the bytes its capture read ..., and shall upload nothing where a
\* file its capture had read holds other bytes". Uploading nothing breaks
\* neither clause. At `publish` no publication is open, so no file counts as
\* changed and the capture read every file as it was at the beginning.
Shall(s, e, f) ==
  f.sent =>
    /\ PassesCheck(s)
    /\ ~ChangedSinceRead(s)
    /\ HoldsWhatCaptureRead(s, f)
====
