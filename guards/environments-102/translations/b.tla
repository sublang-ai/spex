---- MODULE b ----
\* SPDX-License-Identifier: Apache-2.0
\* SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>
EXTENDS Declaration, Naturals

\* ---------------------------------------------------------------- State
\* unlicensed: the license line is out of meta.yaml, for good.
\* open: a publication begun by `begin` has not had its `finish` yet.
\* at: the point that publication was to wait at.
\* manifest, skill, readme: whether the person changed meta.yaml, SKILL.md
\*   or README.md since that publication began. Every change gives bytes
\*   the file has not held before, so one flag a file is enough.
\* While no publication is open, at is 0 and the three flags are FALSE.
Closed(unlicensed) ==
  [unlicensed |-> unlicensed, open |-> FALSE, at |-> 0,
   manifest |-> FALSE, skill |-> FALSE, readme |-> FALSE]

Start == Closed(FALSE)

\* ---------------------------------------------------------------- Capture
\* capture.ts captureFolder: files are read in byte order of their paths,
\* README.md, then meta.yaml, then skills/<id>/SKILL.md. So at 0 none is
\* read for the capture, at 1 all but SKILL.md are, and at 2 all are.
\* A file changed after the capture read it holds other bytes when the
\* capture reads it again.
ChangedSinceRead(s) ==
  \/ s.at \in {1, 2} /\ (s.readme \/ s.manifest)
  \/ s.at = 2 /\ s.skill

\* The bytes the capture reads of a file, where no change came after that
\* reading: a change made before it is read, else the bytes at the start.
ReadBytes(changed) == IF changed THEN "after" ELSE "before"

\* ---------------------------------------------------------------- Model
Nothing ==
  [sent |-> FALSE, manifest |-> Missing, skill |-> Missing,
   readme |-> Missing, whole |-> Missing]

\* archive.ts capturePublication: the archive holds exactly the captured
\* files, each with its executable bit, or nothing is returned to send.
Uploads(m, k, r) ==
  [sent |-> TRUE, manifest |-> m, skill |-> k, readme |-> r, whole |-> TRUE]

Legal(s, e) ==
  \* A publication runs or begins only while no other one is under way.
  CASE e.event = "publish" -> ~s.open
    [] e.event = "begin" -> ~s.open
    \* The person may rewrite a file at any time.
    [] e.event = "rewriteManifest" -> TRUE
    [] e.event = "rewriteSkill" -> TRUE
    [] e.event = "rewriteReadme" -> TRUE
    \* The license line is taken out at most once.
    [] e.event = "dropLicense" -> ~s.unlicensed
    \* What a begun publication sent is given once, whether or not it came
    \* to the point it was to wait at.
    [] e.event = "finish" -> s.open

Effect(s, e) ==
  \* publish.ts publish: the first reading refuses a manifest without a
  \* license (publicationIssues). Else the capture reads the same folder
  \* twice alike and registry.publish sends its archive.
  CASE e.event = "publish" ->
         IF s.unlicensed
         THEN Nothing
         ELSE Uploads("before", "before", "before")
    \* publish.ts publish: the same refusal comes before the registry is
    \* asked, so such a publication reaches none of the three points.
    [] e.event = "begin" -> [waits |-> ~s.unlicensed]
    [] e.event = "rewriteManifest" -> <<>>
    [] e.event = "rewriteSkill" -> <<>>
    [] e.event = "rewriteReadme" -> <<>>
    [] e.event = "dropLicense" -> <<>>
    [] e.event = "finish" ->
         \* archive.ts capturePublication: a file whose second reading
         \* differs from its first ends the publication.
         IF ChangedSinceRead(s)
         THEN Nothing
         \* publish.ts publish, for a license gone before the publication
         \* began; archive.ts capturePublication, publicationIssues of the
         \* packed manifest, for one gone while the registry answered.
         ELSE IF s.unlicensed
         THEN Nothing
         \* publish.ts publish: registry.publish sends the archive of the
         \* capture made after the answer of the registry.
         ELSE Uploads(ReadBytes(s.manifest), ReadBytes(s.skill), ReadBytes(s.readme))

After(s, e) ==
  \* A publication writes nothing in the folder.
  CASE e.event = "publish" -> s
    [] e.event = "begin" ->
         [unlicensed |-> s.unlicensed, open |-> TRUE, at |-> e.at,
          manifest |-> FALSE, skill |-> FALSE, readme |-> FALSE]
    \* Outside a publication a rewrite only sets what the next one finds
    \* when it begins, which is `before` for that one.
    [] e.event = "rewriteManifest" -> [s EXCEPT !.manifest = s.open]
    [] e.event = "rewriteSkill" -> [s EXCEPT !.skill = s.open]
    [] e.event = "rewriteReadme" -> [s EXCEPT !.readme = s.open]
    \* Taking the license out changes the bytes of meta.yaml as well.
    [] e.event = "dropLicense" ->
         [s EXCEPT !.unlicensed = TRUE, !.manifest = s.open]
    [] e.event = "finish" -> Closed(s.unlicensed)

\* ---------------------------------------------------------------- Rule
\* environments-93: "When a publication of a package's folder runs". What a
\* publication uploads is given by `publish`, or by `finish` for one that
\* `begin` started.
When(e) == e.event \in {"publish", "finish"}

\* environments-93 has no Where or While clause.
While(s, e) == TRUE

\* environments-93: "only the release it checked", which is the whole of
\* the folder's files and no other, "each file holding the bytes its
\* capture read from that folder".
HoldsCapture(f, m, k, r) ==
  /\ f.whole = TRUE
  /\ f.manifest = m
  /\ f.skill = k
  /\ f.readme = r

Shall(s, e, f) ==
  \* environments-93 bounds what is uploaded; to upload nothing keeps it.
  f.sent =>
    \* environments-93, environments-59: a release without a license fails
    \* its check, so it is not a release the publication checked.
    /\ ~s.unlicensed
    /\ CASE e.event = "publish" ->
              \* Nobody changes the folder during it.
              HoldsCapture(f, "before", "before", "before")
         [] e.event = "finish" ->
              \* environments-93: "nothing where a file its capture had
              \* read holds other bytes".
              /\ ~ChangedSinceRead(s)
              /\ HoldsCapture(f, ReadBytes(s.manifest), ReadBytes(s.skill), ReadBytes(s.readme))
         \* The rule is not asked of any other event.
         [] OTHER -> TRUE
====
