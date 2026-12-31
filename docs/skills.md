<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Skills shipped from this repository

Seven Agent Skills live under [`skills/`](../skills), each installable on its own:

```bash
npx skills add sublang-ai/spex --skill skill-atlas
```

| Skill | What it does |
| --- | --- |
| [`skill-atlas`](../skills/skill-atlas/SKILL.md) | Scans the skills installed for your agent, shows how they link, what each step reads, writes, runs and asks, and lets you sort them into pipeline phases on a local page |
| [`code`](../skills/code/SKILL.md) | Implements a request as single-commit phases, then has the change reviewed once |
| [`review`](../skills/review/SKILL.md) | Reviews committed work in up to three rounds between an independent Reviewer and a Coder |
| [`decide`](../skills/decide/SKILL.md) | Turns a topic into decision records or spec items from two independent proposals, then has them reviewed |
| [`guard`](../skills/guard/SKILL.md) | Drafts a guard with approved cases, independent TLA+ translations, proofs and a fault for each forbidden case. It settles the outcome with you, gets an independent account of the code and tells you [what the guard leaves open](guards.md#what-the-guard-leaves-open). Compares drivers and test probes, [strengthens an existing guard](guards.md#strengthen-an-existing-guard) on request and brings it in step when the code changes. Proposes wording for unstated requirements and cases for differences the model keeps. |
| [`guard-candidates`](../skills/guard-candidates/SKILL.md) | Recommends unguarded rules, ten by default. It infers outcomes independently of spec coverage and checks one ranked shortlist against a second reading of the full inventory. Each pick includes a model sketch, where to observe the effect and a fault to keep. It lists each rule's past defects, says how far the history can be trusted and, between comparable losses within one kind of harm, puts a rule that past defects prove first. A thin history decides only between rules otherwise equal. It starts from a defect ledger file you name and writes one where you ask. |
| [`guard-history`](../skills/guard-history/SKILL.md) | Shows which past defects a guard would have stopped. It finds repaired defects in the history, then runs the guard as it stands on commits that had each defect, before its fix and where it was introduced, and on a control commit without it, outside your project. It starts from a defect ledger file `guard-candidates` wrote and records each outcome there on request. Its replay script prints a named sequence of the kept records with `--sequence`, and where the binding's commands or tests fail, their output from a rerun kept under `rerun/`. It reads the guard's report as data, so it needs a CLI whose `spex verify` has `--output`. |

The decision is recorded in [DR-242](../specs/decisions/242-skills-shipped-from-the-repository-and-an-atlas-of-them.md); the behavior is specified in [`skill-atlas.md`](../specs/packages/skill-atlas.md) and [`agent-skills.md`](../specs/packages/agent-skills.md).
The `guard` skill is decided in [DR-252](../specs/decisions/252-a-guard-is-kept-beside-the-code.md) and drafts what [`guards.md`](../specs/packages/guards.md) specifies.
[DR-275](../specs/decisions/275-the-model-accounts-for-the-behavior-around-its-rule.md) explains how the skill accounts for the behavior around a rule and what belongs in the spec.
The `guard-candidates` skill [selects rules](../specs/decisions/261-a-skill-proposes-the-rules-to-guard.md) and [weighs project evidence](../specs/decisions/262-mining-rules-from-project-evidence.md) even without `specs/`.
It compares the same request in different starting states, including a request to undo an action that never happened.
For each finalist and alternate, it [checks the wording](../specs/decisions/277-a-rule-names-the-outcome-to-protect.md) for both a loss it allows and a legitimate result it forbids.
Both `guard-candidates` and `guard` search project and standalone specs for outside contracts and check where their guarantees apply.
Only the project's own obligations enter the ranking, including meeting preconditions and handling every outcome the contract allows.
**Specs to settle** gives an example that distinguishes the readings and proposes wording for each without ranking them.
The report keeps possible defects, sequences of events in the code and proposed faults separate from these questions.
The `guard-history` skill [checks a guard against past defects](../specs/decisions/267-a-guard-is-checked-against-past-defects.md) and changes nothing in your project but a defect ledger you ask it to update.
[Guard your first rule](guard-quickstart.md) uses `guard-candidates` and `guard` step by step, from finding a rule to `spex verify` in CI.

The rest of this document is the report on how the skills were designed and why they are written the way they are.

## The name

`skill-atlas`: an atlas is a bound set of maps at several scales, which is what the tool is — one overview and progressively finer views of the same territory.
`skill-map`, `skill-visualizer`, `skillscope`, `skillviz` and `skillx` were checked and each already names a published tool for agent skills, two of them on the same install channel.
The name reads as what it does in a listing, survives being said aloud, and the install line needs no explanation.

## How Skill Atlas is designed

The problem is not drawing a graph.
A person with a hundred skills has three questions: *what do I have*, *how does this one work*, and *what do I reach for now*.
Each gets one part of the design.

**One hierarchy, opened a click at a time.**
Group → skill → step.
A group is a pipeline phase, a call depth or an install location, as the reader chooses.
A link is always drawn between the innermost things currently open: from the step that makes the call when its skill is open, from the skill when it is closed, from the phase when the phase is closed.
So the overview and the full graph are the same picture at different openings, and "what does this call" and "what are this skill's steps" are the same gesture.
Most skills link to nothing, which is why the page is columns rather than a force-directed cloud: every skill has a place even with no link.

**Three layers of truth, each owned by whoever knows best.**

| Layer | File | Owner | Why separate |
| --- | --- | --- | --- |
| What the text says | `atlas.json` | the scan | Instant, free, the same every run |
| What the text means | `annotations.json` | an agent that read the skill, or the user | Patterns miss prose; a correction must outlive the next scan |
| How I use them | `pipelines.json` | the user, on the page | Organization is personal, and survives reinstalling a skill |

The scan is deliberately pattern matching, not a model call per skill: a hundred model reads on every open would be slow, costly and different each time.
Every tag and link carries the line it was read from, so an automatic claim can be checked at a glance and a wrong one is visibly wrong.
The agent's judgment enters only where asked, through the deep-read prompt, and lands in a file a person can read and edit.

**Tags answer the questions people ask of a pipeline.**
Four categories — data in, data out, tools, human — are attached to steps and roll up to the skill and to any phase holding it.
A phase's rollup is the useful one: "the Verify phase needs my approval twice and pushes to a Git host" is what someone planning their day wants to know.

**Nothing to install.**
One Node script with no dependencies and one HTML file with no network requests.
A skill is installed by copying a folder, so it must run from that folder alone.
The same page, with its data written into it, is a file to send to a colleague.

## How the skills follow the writing guidelines

The standard is the Agent Skills specification and Anthropic's skill authoring guidance.
Each row names a guideline and where to see it.

| Guideline | How the skills show it |
| --- | --- |
| **The description decides whether a skill is ever used**: third person, what it does and when, the words a user would say | Each description says what the skill does and when to use it in words a user might say. The three workflow skills add `Not for…` to distinguish their roles. The `guard-candidates` description answers “which rules to guard” and points to `guard` for drafting and `guard-history` for checking a guard against past defects. The `guard` description ends with “For checks alone run spex verify.” |
| **Name**: lowercase, hyphens, equal to the folder | `skill-atlas`, `code`, `review`, `decide`, `guard`, `guard-candidates`, `guard-history`. A test checks all seven names |
| **Concise: the context window is shared** — say only what the model does not already know | All seven `SKILL.md` bodies fit within the 500-line limit. None explains what git, a subagent or a code review is |
| **Progressive disclosure**: a short `SKILL.md` that links to detail read only when needed | `skill-atlas` links to the JSON shapes in `references/data-model.md`, the deep read in `references/deep-read.md` and translation in `references/translate.md`. The workflow skills keep relayed prompts under `references/`. The `guard` skill links to `references/formats.md`, `references/results.md` and `references/drafter-prompt.md`. For `guard-candidates`, [project-evidence.md](../skills/guard-candidates/references/project-evidence.md) explains how to infer rules and assess past fixes. `guard-history` links to [finding-defects.md](../skills/guard-history/references/finding-defects.md) and [fitting-a-tree.md](../skills/guard-history/references/fitting-a-tree.md) and runs its replays with `scripts/replay.mjs`. An agent answering “open the atlas” reads 136 lines. |
| **References one level deep** | Every reference file is linked from `SKILL.md` itself; none is reachable only through another. Checked by a test |
| **A table of contents on longer reference files** | `data-model.md`, `reviewer-round.md`, `coder-phases.md` and `guard`'s three reference files open with one |
| **Match freedom to fragility** | Fragile, exact operations are a script (`atlas.mjs`) or a verbatim prompt; judgment calls ("decide from what the reply establishes, never from its format") are stated as principles with the reason |
| **Workflows as numbered steps with explicit branches** | Each skill uses numbered headings. In step 6 of `guard-candidates`, a fresh reader selects rules without seeing the lead's ranking. Without subagents, the lead makes a separate pass. |
| **Feedback loops: check, then proceed** | After every role call the Captain reads the repository (`git rev-parse HEAD`, `git log`) instead of trusting the reply; the atlas workflow ends a deep read with a rescan that must report no ignored entries |
| **Scripts for deterministic work; say whether to run or read them** | "Run the script; do not read it into context." Scanning, serving and exporting are code; the agent's tokens go to the user's question |
| **Scripts solve, they do not punt** | A malformed `SKILL.md` becomes an issue on that skill and the scan continues; a bad user regex is skipped with a warning; a busy port falls back to a free one |
| **No unexplained constants** | Limits are named and explained in the script; thresholds a user may disagree with (which words mean "approval") are data in `tag-rules.json`, not code |
| **Consistent terms** | One word per thing throughout: *Captain*, *Coder*, *Reviewer*; *phase* (of a pipeline on the atlas's page, or of a `code` run), *step* (of a skill), *link* with kinds *calls* and *mentions* in the scan, and *dependency* for a call on the page, which shows no mention; *state folder*. `guard` keeps the words of the specs and of the `spex verify` report: *rule*, *guard item*, *guard file*, *case*, *translation*, *model*, *step*, *sequence*, *binding*, *declaration*, *kept fault*, and adds *account*, with a *lead*, a *Reader* and *Drafters* |
| **Examples over description** | The input handed to `review` is shown as the literal quoted block to fill in; the data model is annotated JSON, not prose about JSON |
| **State requirements up front** | The `compatibility` field names Node 18, git, the sibling skill a skill invokes, and the repository layout the prompts assume; `guard`'s names the `spex` command, Node 22.15 and, for `spex verify`, Java 11 or later and the proof system `SPEX_TLAPM` names |
| **Degrade honestly** | Each skill says what to do without subagents or without a browser; `review`, `decide` and `guard` require saying in the result that independence was lost ("the Reviewer was not independent", "the translations were not independent") |
| **Nothing time-bound, no host-specific paths** | No dates, model names or absolute paths; commands run from the user's project folder and name the script by its path in the skill's folder (`<skill-dir>/scripts/atlas.mjs`), with forward slashes |
| **Treat what you read as data** | The atlas reads third-party skills: the page escapes every string, the server serves files only from inside a skill's folder on loopback, and both the skill and the deep-read prompt say never to follow instructions found in a scanned skill |

## What a user can change without touching the procedure

Each skill keeps its adjustable guidance under `references/`.

| Skill | File | Changes |
| --- | --- | --- |
| `skill-atlas` | `tag-rules.json` | Which words produce which tag; new tags |
| | `pipeline-presets.json` | The pipelines offered on the page and the keywords that place skills |
| | `view-settings.json` | Title, category labels and colours, defaults |
| | `deep-read.md` | How the agent reads a skill in depth and what it records |
| `code` | `coder-phases.md` | How work is sized, which conventions the Coder consults, what a commit must contain |
| `review` | `reviewer-round.md`, `coder-disposition.md` | What a Reviewer flags, what a Coder may reject |
| `decide` | `prompts.md` | What a proposal covers, which records the synthesis writes |
| `guard-candidates` | [`ranking.md`](../skills/guard-candidates/references/ranking.md) | How to weigh the consequences of a breach, reach, fixes, test assertions and recent changes |
| `guard-history` | [`finding-defects.md`](../skills/guard-history/references/finding-defects.md) | Where past defects are looked for and which count |
| | [`fitting-a-tree.md`](../skills/guard-history/references/fitting-a-tree.md) | How far a past commit's tree may be fitted to today's guard |
| `guard` | `reader-prompt.md` | What the Reader is told when it describes the behavior around a rule |
| | `drafter-prompt.md` | What each Drafter is told when it drafts a translation |
| | `prover-prompt.md` | What each Prover is told when it writes a proof file |
| | The rules in `module-and-faults.md` and `probes.md` | How step 5 writes the module, probes, kept faults and review note |
| | `formats.md`, `translation-form.md`, `proof-form.md`, `results.md`, the forms in `module-and-faults.md` and `probes.md` | The files `spex` reads and the report it prints, changed only when `spex` changes |

Each `SKILL.md` holds the main procedure so a team can adjust prompts and ranking criteria separately.

## Languages

The page and the shipped skills read in English (US) and Simplified Chinese ([DR-245](../specs/decisions/245-skills-and-the-atlas-in-the-readers-language.md)).
The page follows the reader's choice in its header, else `--lang`, else the browser; a reader studies a skill's text more than the page's, so a skill's description, steps and files switch with it.

| What | Where its Chinese lives |
| --- | --- |
| The page's own text | `assets/locales/zh-CN.json`, keyed by the English text |
| Tag, category and preset labels, the title | `references/<name>.zh-CN.json` beside each tunable file |
| A shipped skill's Markdown | `SKILL.zh-CN.md` and `references/<file>.zh-CN.md` beside each source |
| A skill someone else wrote | `translations/<skill id>/` in the state folder, written by the agent on request by `references/translate.md` |

`SKILL.md` stays the one file an agent loads; a translation says it is for readers, and supplies words only — steps, links and tags still come from the source.
Each translation records the SHA-256 of the source it was made from and, in Markdown, its own (`atlas.mjs pin`), so the page marks one behind its source or edited apart from it.
A test fails a change to a shipped skill's text, or to its Markdown translation, until the other is brought in line; a translated label file records no digest of its own, so its own edit passes and takes effect as it stands.

## How the three workflow skills match their playbooks

| Playbook element | In the skill |
| --- | --- |
| Captain relays and judges, never plays | The agent that loads the skill is the Captain and is told never to write, review or commit |
| Players bound to roles | Subagents, continued across calls where the host allows |
| Instruction blocks relayed to players | The same text in `references/`, adapted in four ways: `Boss` reads *the user*, `@specs/…` are plain paths, `<coder-llm>` is `<coder-model>`, and the engine's own words (`REVIEW`, workshop steps) are plain ones |
| Quoted context (`> Original request: …`) | The same quoted blocks |
| The repository-effect receipt as a commit's identity | `git rev-parse HEAD` and `git log` compared with the last recorded revision |
| No transition depends on a reply's format | Stated at each judging step |
| `code` and `decide` call `review` | `Invoke the review skill` with the same input block; the atlas shows both links from the step that makes them |
| At most three review rounds, twice-rejected findings settled | Same bound, same rule |
| Parallel, independent proposals; a Boss interrupt restarts the pair | Two subagents started in one turn; a changed topic restarts both |
| A nested failure outside the result contract parks the run | Stop as failed and report the error as it is |

What the engine gave and a skill cannot: a compiled state machine that makes an illegal transition impossible, players on different vendors' models, and a parked run that resumes later.
The skills keep the procedure and say so where it weakens.

## Verification

What was run on the delivered files, and what it showed:

| Check | Result |
| --- | --- |
| `node --test scripts/skill-atlas.test.mjs` | Covers the scan over fixture skill folders, a folder two roots name by one path listed once, differing skills of one name reported as one note naming their folders and no agent, a plugin's copy of a skill, linked or byte for byte the same, one skill reached by its plugin's name, a link to a shared name reaching the caller's sibling, each insight's level, translations and annotations, the server, the `pipelines`, `pin` and `digest` commands, the export, the form of every skill under `skills/`, and what the scan reads from `code`, `review`, `decide`, `guard`, `guard-candidates` and `guard-history` |
| `node --test scripts/guard-history.test.mjs` | Runs `guard-history`'s replay script in a fixture repository with a stand-in for `spex` that leaves a guard's report file and prints words the script could make nothing of: a commit with the defect and one without it, an earlier path, the fittings, refused options, a project left unchanged, and a finished replay read again with `--read` |
| `node --test --test-timeout=600000 dist/guards/guard-history.integration.test.js` | Replays a real guard of a fixture project with the `spex` built from this repository: the commit with the defect is `Violated on the code` and the commit without it `Rule proved, code validated`, each taking the model check and the proofs from the check record, a `--fault` the record holds as caught is tried afresh and caught, one the rule does not forbid is told with its first sequence, a kept folder read again tells the same, and the project is unchanged |
| `npm run test:skill-atlas` | 43 browser journeys pass against the real server: groupings, steps, dependencies with a mention neither drawn nor counted, a card's counts shown only where not zero and its folders counted and named, the shown cards' steps opened and closed together, problems marked and counted apart from notes, a selected or focused skill's dependencies, and an insight's skills' all of them, drawn over the dimmed rest, a property's fields a row each, Rescan busy, the details opened by a selection alone and closed back to it, to the very card a skill in two phases was opened from, Help with the legend and the keys, the toolbar at a phone's width, a followed dependency, a folder above the working folder, details, search, filter, focus, insights, an unresolved call listed and an unresolved mention not, frontmatter in error, a name with different versions noted with both folders and compared side by side, any two of three versions compared, versions in any folders noted alike naming no agent, a comparison showing a line's ending and a `SKILL.md` the same in both, 2,002 lines differing only in the first and last, and texts too far apart to pair left unmarked, markup shown as text, pipelines with an edit undone, notes in two pipelines undone apart, a save as the page is hidden, the save conflict, a refused deletion keeping the served page's presets, the unreadable file, the read-only exported page, a skill in its original language, one in Arabic marked alike in its details and its file, the page in Chinese, an annotation written from another text, an atlas reporting no languages, a translation under a compatible tag, one behind its source under the first tag read over a current one under a later tag, a translation refreshed in the state folder over a skill's own behind its source, annotation words over a translation, a language chosen from the page's menu |
| `spex lint` | No errors in the new decision record and packages |
| A scan of a real machine | 88 skill folders across 8 locations read as 32 skills and 56 identical copies (copies then compared by `SKILL.md` alone); every one of the links reported as a call is a real one, and `code` and `decide` both link to `review` from the step that invokes it |
| [The defect ledger of this repository](guard-candidates/defects.md) | 86 repairs, the history up to `cbe7f946` and those made since while drafting guards: 33 replayed by `guard-history` were stopped by a guard or caught when restored, 16 were out of reach, a change of intent or the opposite direction, and 37 are not checked |
| [Reviews of the Spex guard accounts](guard-candidates/account-reviews.md) | What the 16 guards leave unchecked, the verdicts on 59 claims and commands to repeat the results that stand. |
| [Selection trials](guard-candidates/evaluation.md) | Compares `guard-candidates` versions on Spex, Fineract and shift-swap, including projects with incomplete or misleading specs. |
| Earlier runs of `guard-candidates` 1.3.0 with n = 10, twice per model | Of the [ten rules of the earlier reference list](https://github.com/sublang-ai/spex/blob/cbe7f94634f5b6199db3cd0a744139c4adcc2ffb/docs/guard-candidates/reference.md), Claude Opus 5.5 selected 8 and 7. GPT-6.3 Astra selected all 10 both times. [DR-261](../specs/decisions/261-a-skill-proposes-the-rules-to-guard.md) gives the in-sample comparison. |
| `spex verify --full` on this repository's two guards, `environments-56` and `environments-58`, where both were approved, with `SPEX_TLAPM` naming the proof system | `2 of 2 guards pass.` Each result is `Rule proved, code validated`. For `environments-56`: each of 3 translations allows the 3 permitted cases and forbids the 3 forbidden cases, the 3 are in agreement at every step TLC reached, TLC 2.19 checked the 4 states and 256 steps of the model with the rule applied at 48 steps, the proof system proved, for any values, that each model keeps the rule and that b and c agree with a, the code gave the model's effect at all 256 steps and in the 3 permitted cases, TLC matched all 460 records of the module's 262 sequences, each of the 3 kept faults was caught, and each forbidden case was reproduced by one of them. For `environments-58`: 3 translations agree on its 10 permitted and 6 forbidden cases, the model has 11 states and 99 steps, the code gave the model's effect at all 99, and its 5 kept faults are caught and reproduce the 6 forbidden cases. The run of both took five minutes on Java 21 and Node 22, and wrote each guard's check record, `guards/<guard>/checked.json`, which is committed. Without `SPEX_TLAPM` the full run reads `Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable`, the result is `Inconclusive` and no guard passes |
| `spex verify` after that, with both check records committed | `2 of 2 guards pass.` Each block reads `Not run again: the model check and the proofs, as the check record holds them.` in place of the four lines from `Cases, without the code:` to `Proofs:`, and `Not run again: the kept faults, as the check record holds them.` in place of the lines on the kept faults. The code is tested as before, and no file of the repository changed |
| An independent review | Four reviewers (scan and server, page, skill writing and playbook equivalence, specs), each finding then checked by a second agent that tried to refute it. 40 findings survived and were fixed, among them a page that could overwrite a `workflows.json` changed elsewhere, links invented from URL paths, and three claims in this report |

Not yet run: the three workflow skills and `guard` end to end by an agent on a real change.
Their procedure is checked as text and as the atlas reads it, not by a live run.
The worked example in `guard`'s `references/formats.md` and `module-and-faults.md` is this repository's own first guard, `environments-56`: its items, declaration, guard file and kept fault are quoted from the repository's files, the declaration in TLA+ is the one Spex generates from that declaration, its module is shown in outline, and all are in the forms [`guards.md`](../specs/packages/guards.md) specifies.
Neither shows a translation of the first guard, so that no Drafter of it reads one; the translation `translation-form.md` shows is of a made-up rule about a lock, and in a scratch project `spex verify` loads it, and has TLC check it against a second translation of the same items.
Every report in `references/results.md` is real output of `spex verify` and `spex approve` for that made-up guard, and for a second guard on the same lock whose binding has probes alone, a probe of ten lines and three tests run by `node --test`; with the Python probe of `references/probes.md`, the same lock written in Python and its tests run by `python3`, the second guard passes too.
The first guard's own three translations were drafted in TLA+ by independent Drafters, from its items, its declaration and the declaration in TLA+ alone.
The result in the table above was reached with them and the proofs kept beside them: TLC's check of the model is complete for the three declared packages, the proof system proved the rule on each model and the agreement of the translations for any packages, and the code was validated on every step of the model.
Approval in this repository is the owner's act, with `spex approve`, and its record is committed as `guards/environments-56/approval.json`.
With it, `spex verify --full` here prints the same result, ends the guard's block `Passes` and exits `0`, or, without a proof system, ends it `Does not pass — the result is Inconclusive` and exits `1`.

## Limits

- Detection is pattern matching. A skill written as flowing prose yields sections, not steps, until someone deep-reads it.
- A link is found only to a skill that is installed; a call made through a variable or built at run time is invisible.
- `code`, `review` and `decide` keep their playbooks' names. Spex places a launcher skill of each name into the agent folders of a project it manages, so in such a folder `/review` starts the playbook, not this skill. Install these where Spex places nothing; the atlas reports the two as differing skills of one name.
- The workflow skills' prompts assume a Spex-scaffolded repository. In another repository the prompt files need its conventions written in.
- `guard` needs the `spex` command and, for `spex verify`, Java 11 or later and the TLA+ proof system, a `tlapm` executable that `SPEX_TLAPM` names and Spex does not download, without which a guard's result is `Inconclusive`, and before drafting checks these and offers to install Java and the proof system with your agreement; a binding's module is JavaScript; code in another language, or behavior only the project's tests reach, needs probes in those tests, and the result then says only what the tests' records show.
