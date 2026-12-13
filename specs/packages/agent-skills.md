<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# agent-skills: Skills Shipped From the Repository

## Intent

This package defines the Agent Skills the repository ships from `skills/` and the three workflow skills among them, per [DR-242](../decisions/242-skills-shipped-from-the-repository-and-an-atlas-of-them.md), their `zh-CN` translations per [DR-245](../decisions/245-skills-and-the-atlas-in-the-readers-language.md), their versions per [DR-249](../decisions/249-a-skills-version-rises-with-its-content.md), the `guard` skill, which drafts a guard with a person and brings it in step with the code, per [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-257](../decisions/257-the-model-follows-the-code.md) and [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md), and the `guard-candidates` skill, which proposes the rules of a project's specs most worth a guard, per [DR-261](../decisions/261-a-skill-proposes-the-rules-to-guard.md).
It also defines how `rule-miner` discovers behaviors worth guarding from project evidence, per [DR-262](../decisions/262-mining-rules-from-project-evidence.md).
It owns their form and procedure, not the atlas that reads them and not the guard a draft becomes [[guards-1](guards.md#guards-1)].

## External Behavior

### Form

#### agent-skills-1

Each folder under `skills/` shall be one Agent Skill [[1]] a person installs on its own:

- its `SKILL.md` opens with frontmatter whose `name` equals the folder's name and whose `description`, of at most 1024 characters, says what the skill does and when to use it;
- the body of `SKILL.md` is at most 500 lines;
- every relative link in `SKILL.md` names a file in the skill's folder, and every file under `references/` that is no `zh-CN` translation is linked from `SKILL.md`.

#### agent-skills-2

Where a skill relays a prompt to a role or applies a rule a user may tune, the skill shall keep that text in a file under its `references/` that `SKILL.md` links.

#### agent-skills-10

Each Markdown file of a skill under `skills/`, and each file under its `references/` holding labels a reader sees, shall have beside it a `zh-CN` translation, named with the tag before the extension, recording its source's digest and, where Markdown, its own:

- a `zh-CN` translation of `SKILL.md` keeps the `name`, translates the `description`, holds as many steps as its source, links the `zh-CN` translations of the files its source links, and opens with a quoted note saying that agents load `SKILL.md`;
- a `zh-CN` translation keeps every code span, command, file name, identifier and placeholder of its source unchanged.

#### agent-skills-11

Each skill under `skills/` shall declare a semantic version [[2]] as the string `metadata.version` in the frontmatter of its `SKILL.md` and the same string in that of each `zh-CN` translation of `SKILL.md`.

#### agent-skills-12

When a change alters any file of a skill's folder, the change shall raise that skill's version [[agent-skills-11](#agent-skills-11)] above the version the folder has at the change's merge base with `main`, by the part the change calls for:

| Change | Part raised |
| --- | --- |
| something a user, their saved state or a calling skill relied on removed or changed incompatibly | major |
| behavior added, with what was relied on still holding | minor |
| anything else, such as a fix, a wording or a `zh-CN` translation | patch |

- A folder absent at the merge base is new, and its first version is not compared.

### Workflow skills

#### agent-skills-9

While the `code`, `review` or `decide` skill runs, the loading agent shall act as the Captain, who relays prompts and judges replies and neither edits nor commits, and run the Coder and the Reviewer each as a subagent where the host allows, else play each in turn and say so in its result.

#### agent-skills-3

When the `code` skill is given a coding request, the loading agent shall have a Coder complete it in phases of one new commit each and then invoke the `review` skill once over every commit of the run:

| Phase result | Next |
| --- | --- |
| the change complete in one commit | review |
| an intent record written, no task of it implemented | the record's next task |
| a task done, another unfinished | the record's next task |
| the record's last task done | review |
| a question for the user | the user's answer, then the same phase, which commits only then |

#### agent-skills-4

When the `review` skill is given an intent and a scope of committed work, the loading agent shall run at most three Reviewer rounds, each further round following a Coder's disposition of the round's findings in at most one new commit, and return the evaluated revision with whether a finding is left unsettled:

- a scope that is missing, names nothing committed, or does not end at the checked-out revision of the checked-out branch is asked of the user first;
- the checked-out branch and revision are recorded at the start and read again after each role's turn, and a branch changed, or a revision moved other than by a Coder's one commit, ends the run as failed;
- a Reviewer edits nothing;
- a Coder accepts or rejects each finding, and commits nothing where it rejects all;
- findings raised or kept in the third round are returned unsettled.

#### agent-skills-5

When the `decide` skill is given a topic, the loading agent shall take a proposal from a Coder and a Reviewer, at the same time and neither seeing the other's where the host runs two subagents at once, else in turn with that said in its result, have the Coder commit their synthesis as decision records or spec items in one commit, and invoke the `review` skill over that commit.

#### agent-skills-6

While the `code`, `review` or `decide` skill runs, the loading agent shall read each new commit's identity and the evaluated revision from the repository, and end the run as failed where a step left no commit it required, several, or a rewritten one.

### The guard skill

#### agent-skills-13

When the `guard` skill is asked to protect a behavior, the loading agent shall draft a guard with the person in these six steps ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-256](../decisions/256-what-a-guard-models-and-observes.md), [DR-257](../decisions/257-the-model-follows-the-code.md)):

1. with the person, from the specs, write the rule as a behavior item, splitting a broader item where needed, and the guard item with its cases in plain words [[guards-2](guards.md#guards-2)] [[guards-37](guards.md#guards-37)].
   - Before splitting or editing an item or changing a shared file, use `readGuards(root)` [[guards-73](guards.md#guards-73)] from the project root when importable to find its ID among every guard's item, rule and directly cited items. Keep needed citations regardless of their effect on approval [[guards-14](guards.md#guards-14)]. Before editing shared files, identify affected guards from their bindings and declarations.
   - After edits and before verification can rewrite check records [[guards-76](guards.md#guards-76)], read all guards again. Tell the person which guards need attention and why, including approval changes, model and code digest comparisons, recorded versions, unreadable records and problems. A missing part offers no comparison. Matching digests establish no pass and reusing a model check also requires the same Spex version [[guards-62](guards.md#guards-62)].
   - If the project cannot import `@sublang/spex/guards`, do both inspections by hand. Read every guard file, binding, guard item, rule, direct citations and records. Report the fallback, possible dependencies and any approval or digest comparisons that remain unknown.
   - Resolve any input conflicts first, then verify the affected guards by name in the working folder. Never splice check records together.
2. read the code and write from it the binding's declaration and the guard file. Model the steps the code takes that the rule depends on, each place where it reads or changes what the rule speaks of or what decides what it does next, as events: a call that takes several such steps is several events, each naming its call where calls can overlap, a way a step can end that the code does not choose is a param of the event, and what the model takes from a party the code calls is written as that party's behavior. Make an event at which the rule can apply legal wherever the rule's Where and While clauses can hold, whatever the code decided, or left out, before it, its effect saying whether the code acted, so that `Legal` says what cannot happen at all and never what the code declines to do [[guards-7](guards.md#guards-7)] [[guards-20](guards.md#guards-20)]. Write each `values` set as a mapping of its declared values and, where the set is ordered, its order, and declare the files a run copies and, under `code`, the code the rule depends on [[guards-3](guards.md#guards-3)]. Write the guard file with its time limit and each case's steps [[guards-10](guards.md#guards-10)].
   - For a rule about every call, trace distinct paths through wrappers and all relevant writers. Identify where paths converge before the protected effect. Check whether the same instance can take a second call while the first is pending, and what enforces serialization if it cannot.
   - Preserve distinctions that can change the outcome, including exceptions. Identify the source and time of each event input. Model an external reply as an actual input and a later attempt separately. Derive the relevant history in `After` [[guards-7](guards.md#guards-7)].
3. have independent agents, two at the least as a guard needs to pass [[guards-25](guards.md#guards-25)] and three as the skill starts them, each draft a translation, saved as `<name>.tla`, from the items, that declaration, the declaration in TLA+ [[guards-8](guards.md#guards-8)] as `spex verify --keep` leaves it for a guard with no translation yet [[guards-41](guards.md#guards-41)], the form of a translation [[guards-6](guards.md#guards-6)] and the declared code alone, none seeing another's.
   - Before moving files for any full redraft, compare the facts the drafters would receive with those they last received for this guard. After the first draft or a draft from changed inputs, allow at most one redraft of all translations while those inputs stay the same, whatever the reason. Count the declared code itself and the words of cases in the items, excluding case steps in the guard file [[guards-10](guards.md#guards-10)]. If another redraft would be needed, keep the drafts and stop drafting. Tell the person what the loading agent found, including any sequence and unresolved question, and what it read in the code or item. For each redraft use fresh agents. Correcting form, working on proofs and rerunning checks neither use nor renew the one redraft.
   - Before `--keep` for a full redraft, move all of this guard's existing translations and proof files to a separate folder outside the project, out of the drafters' inputs. This includes a retry with one translation left, changed approval inputs [[guards-14](guards.md#guards-14)] and changes to the declaration's sets or events [[guards-3](guards.md#guards-3)]. Adding declared values alone or working on proofs alone does not require a redraft.
   - Supply the same complete inputs in a read-only bundle outside the project where supported, otherwise inline. Include every file of the declared code under its path [[guards-3](guards.md#guards-3)]. Never substitute summaries or excerpts or narrow `code` to fit.
   - For `CASE`, instruct each drafter to cover every input with exactly one arm, using `OTHER` for a fallback and nested `IF` for priority. Overlapping arms with different results can pass TLC yet defeat a proof that relies on one result.
4. run `spex verify <guard>` [[guards-17](guards.md#guards-17)]. For failures of cases without the code [[guards-20](guards.md#guards-20)], move the named translations and their proof files outside the project, out of the drafters' inputs, and run again before addressing a difference printed alongside them.
   - Read the one question printed with the distinguishing sequence [[guards-39](guards.md#guards-39)] as the table below says. The person settles different readings of the item. The code settles a difference in the model or one in the rule's answers where the rule operators read the item alike and the answers differ through the state an earlier step left.
   - Where the code settles the question, return to step 2. Correct missing events, inputs or declared files [[guards-3](guards.md#guards-3)]. If the issue is where to look, point to the decisive branch in a `values` or `events` comment. Name only where to read, never what the code does there or which answer is right. Keep the disputed behavior and answer out of every declaration comment, including field definitions. Adjust the case steps as needed [[guards-10](guards.md#guards-10)] without changing what a case means.
   - After either settlement, return to step 3. On a redraft regenerate the declaration in TLA+ [[guards-8](guards.md#guards-8)]. Give them no answer from the loading agent, no earlier translations and no account of how those translations answered. Run the comparison again.
   - For a Rule broken on the model [[guards-38](guards.md#guards-38)], read the sequence against the code and the item. Where the code breaks the rule, stop drafting for that rule. Never change the rule or a case to settle the breach.
   - Before redrafting for a misreading, name the code lines the model contradicts and what they do at that step, or the words of the unchanged item that `When`, `While` or `Shall` contradicts and how the operator differs. Keep that reading out of the drafters' inputs. For a model misreading review the declaration in step 2 as for a difference settled by the code. Correct any gaps and leave a complete declaration alone. For either misreading return to step 3.
5. take the statements Spex generates for every translation [[guards-44](guards.md#guards-44)] from the `statements/` folder of one `spex verify --keep <folder> <guard>` run that reaches the proof check [[guards-41](guards.md#guards-41)]. Have agents write the missing proof files [[guards-45](guards.md#guards-45)] in any order without placeholders, even without a proof system [[guards-47](guards.md#guards-47)].
   - Tell each Prover whether its translation is first in name order. Ask the first for `RuleProved` alone and each later one for `RuleProved` and `AgreementProved` against the named first translation [[guards-45](guards.md#guards-45)].
   - Use the kept run's verdict until a proof is added or changed, then run `spex verify <guard>` again. Spex checks the proofs in name order and stops at the first failure [[guards-46](guards.md#guards-46)].
   - Where a fresh proof check reports no proof system, report unchecked drafts and stop after the remaining checks in step 6. Where Spex takes accepted proofs from the check record [[guards-63](guards.md#guards-63)], proceed to step 6 even without a proof system.
   - At a failed obligation, check for overlapping `CASE` arms with different results. If a translation relies on arm priority, report the input and arms, then follow step 4 for a misreading of the code or item. Otherwise declare more values so that TLC searches further or have the proof completed. Change no statement, assumption or translation to make a proof pass.
6. choose evidence that can reveal a breach when the rule applies, then run `spex verify <guard>` [[guards-17](guards.md#guards-17)] and tell the person what it found, a guard whose rule is proved and whose code is validated reading `Rule proved, code validated` [[guards-23](guards.md#guards-23)], and commit the check record `guards/<guard>/checked.json` it leaves with the guard [[guards-76](guards.md#guards-76)] unless drafting is blocked as below.
   - Accept the `Not run again:` line for the cases, comparison, model and proofs [[guards-63](guards.md#guards-63)], telling the person which results came from the check record. Still check the current result, kept faults and forbidden cases.
   - A draft is ready only when the guard passes or lacks only approval [[guards-25](guards.md#guards-25)].
   - For `Code differs from the model` or `Case failed` [[guards-23](guards.md#guards-23)], check the module or the probe and test first. Show the person any confirmed difference between a case and the code. For a model misreading require the evidence in step 4 and apply the limit in step 3, even if all translations agreed. For a failed case give the case steps and the differing field with its stated and observed values.
   - Use a module [[guards-5](guards.md#guards-5)] when it can set up the relevant state, call a real interface with representative inputs, and read the protected result after the call. For a prepared input, use its real producer or check the fields the operation uses against that producer. Use test-only probes [[guards-50](guards.md#guards-50)] where the code chooses an action or order that matters to the rule, or ordinary tests reach histories the module cannot drive faithfully. Use both when those tests contribute relevant histories of the same events and effects.
   - Exercise each bypass or explain why it cannot matter. Vary each field the rule names and each other field that changes the outcome, one at a time with the others equal, including absence where relevant. Try both sides of an explicit exception and include a permitted case with the person where the exception matters. For overlapping calls whose order matters, exercise two distinct calls outstanding on the same instance.
   - Record an absence only for an actual bounded attempt observed throughout. Sequence numbers establish continuity of the records alone [[guards-52](guards.md#guards-52)]. A probe never infers a decision from expected behavior.
   - Declare the commands, probes and tests [[guards-3](guards.md#guards-3)]. Name every file that writes a record or works out what it holds as a probe [[guards-50](guards.md#guards-50)] when recording the project's tests. The probes write nothing where `SPEX_RECORDS` is not set. Where probes alone provide the records, include a test for each permitted case whose sequence opens with the case's steps [[guards-56](guards.md#guards-56)], and for each forbidden case a test whose sequence on a kept fault's copy opens with them [[guards-71](guards.md#guards-71)].
   - Before the first driver run declare the build in the copy [[guards-12](guards.md#guards-12)]. Use `commands` only to build from the copy's sources and `tests` to run the project's tests with probes. Neither the commands nor the binding's module may rewrite copied project inputs or undo a kept fault. For a shared build or import failure on the unmodified copy, correct only the binding's declaration (`files`, `commands` or `tests`) or its module, then check again before investigating individual faults. Report a failure in the project's own code or build configuration to the person. Fix it only on the person's request under the drafting rule below. Never substitute previous output or rewrite a fault to fix a shared failure. Report each fault's actual outcome [[guards-24](guards.md#guards-24)].
   - Write or reuse `guards/bindings/<name>/review.md`. For each declared event, identify who performs it, the code or outside action involved, and what the test measures and when or what state the event prepares. Name each party the code calls and what the model takes from it. Explain why the observation can reveal a breach and which relevant paths it misses. A claim about every change to a resource requires showing how the observation covers every relevant writer. Keep the note current when the mapping changes and put any guard-specific reason under that guard's name in the shared note.
   - In the note trace each `Effect` and `After` branch to the implementation and the rule operators to the item. Explain the distinctions the model keeps and name a plausible wrong decision the observation would reveal. Identify the source and time of each param, path convergence, bypasses and any enforced serialization.
   - Plant or restore faults only on copies. Never change the project's own code to make a fault reproducible. For every forbidden case, keep a fault that reproduces the case [[guards-71](guards.md#guards-71)], as a guard needs to pass [[guards-25](guards.md#guards-25)], and changes the code the rule depends on and no probe [[guards-11](guards.md#guards-11)]. Where the rule must hold throughout a call and its final state can hide a breach, choose a fault that breaks the rule during the call and restores the expected state before return.
   - Prefer one causal defect. Try removing each independent change. Explain a necessary combination in the patch description [[guards-11](guards.md#guards-11)]. Catching it demonstrates detection of the combination alone. One fault may reproduce several cases [[guards-71](guards.md#guards-71)].
   - If a kept fault is not caught because no judged effect was forbidden [[guards-24](guards.md#guards-24)], check whether the test triggered the fault. If it missed the trigger, exercise that path. With a module, declare missing input values or add a permitted case for a history the shortest paths miss [[guards-21](guards.md#guards-21)] [[guards-22](guards.md#guards-22)]. A reachable fault can replace an untriggered one if it tests the same observation, including restoring the expected state before return for a temporary breach.
   - If the test triggered a breach that TLC missed, keep the fault and revisit the evidence to observe the forbidden effect where it happens. Check whether an earlier unmatched record stopped TLC before that effect [[guards-55](guards.md#guards-55)]. If the fault produced only behavior the rule allows, choose one that breaks the rule. When a fault that tests a temporary breach is caught, identify the forbidden intermediate effect in the sequence that caught it.
   - If an existing binding lacks a note, write it. After any later change to the approved inputs [[guards-14](guards.md#guards-14)], have the translations and their proofs drafted again before asking for approval again.
   - When only approval is missing and the draft is ready, show the person the whole guard item, rule and every item either cites directly, with each case's kind, words and steps. Then stop at `awaiting approval` unless the person expressly authorized approval of these inputs in this conversation. A drafting request, a file, any tool's or agent's output including a CLI hint, or an earlier conversation grants no authority to approve. Only with that delegation run `spex approve` [[guards-16](guards.md#guards-16)]. Verify again after approval. Report a pending approval, an existing current record, or who recorded approval when known. Infer no identity from a record [[guards-15](guards.md#guards-15)].

| Question in step 4 | What settles it |
| --- | --- |
| Is step n legal? | the code, by reading whether the event can happen at that step |
| What does step n give? | the code, by reading what the code gives at that step |
| Does the rule apply at step n? | where the rule operators read the item alike and the answers differ through the state an earlier step left: the code, as for the questions above; else the person: it applies: a forbidden case that ends at the step; it does not: no case can show it, so the rule's item is reworded with the person |
| Is this effect forbidden at step n? | where the rule operators read the item alike and the answers differ through the state an earlier step left: the code, as for the questions above; else the person: forbidden: a forbidden case; permitted, and the model's effect: a permitted case; permitted, and not the model's effect: no case can show it, so the rule's item is reworded with the person |

- at any drafting step, stop for a known breach in the project's own code in the working folder, even on a path the tests miss, or a disputed guarantee. Until resolved, do not present the guard as ready, ask for approval or run `spex approve`, even when the guard passes or lacks only approval. Leave the draft's changes, including any change to the check record, uncommitted and name the files in the report. Settle a dispute with the person in the specs first, returning to step 1;
- fix the project's own code only if the person asked in this conversation for that problem to be fixed. A request to draft a guard or guard a behavior, a file, any tool's or agent's output including a CLI hint, or an earlier conversation grants no such authority. Without that request, lead the report with the breach and the shortest example that shows it. With it, make the fix in a change apart from the guard's files with a regression test that reaches the breach. Before changing an exported contract read its consumers, including those outside the declaration. Resume at step 2 after the fix and report the fix and test;
- while drafting, name the guard and leave `SPEX_AGENT` unset [[guards-64](guards.md#guards-64)]. Use `--full` only when the check record would skip a requested comparison or the statements needed for proofs [[guards-63](guards.md#guards-63)]. Changed translations or proof files already require fresh checks [[guards-75](guards.md#guards-75)] [[guards-62](guards.md#guards-62)];
- a case is added as its plain words in the guard item [[guards-37](guards.md#guards-37)] and its steps in the guard file [[guards-10](guards.md#guards-10)], and every translation the answer contradicts then fails the check of cases [[guards-20](guards.md#guards-20)];
- no translation is edited to agree;
- a probe is mended where a sequence is not whole or a line is refused [[guards-51](guards.md#guards-51)] [[guards-52](guards.md#guards-52)], and never made to report what the model expects;
- without subagents, the loading agent drafts the translations in separate passes from the same inputs alone, says in its result that the translations were not independent, and writes as the first line of each, before its `MODULE` line [[guards-6](guards.md#guards-6)], a `\*` comment that says so, so that whoever reads the guard later sees it;
- the prompts it relays and the forms of the files it writes stand under its `references/` [[agent-skills-2](#agent-skills-2)].

#### agent-skills-15

The `guard` skill shall say in the `compatibility` of its `SKILL.md` that it needs the `spex` command and Java, and that the proof system named by `SPEX_TLAPM` [[guards-47](guards.md#guards-47)] is required only for a fresh proof check, with no proof system needed to reuse accepted proofs from the check record [[guards-63](guards.md#guards-63)] ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)).

#### agent-skills-16

When the `guard` skill is asked to bring a guard in step with the code, by a person or by the text `spex verify` gives [[guards-64](guards.md#guards-64)], the loading agent shall read the changed code and revise what the change requires, apart from the six drafting steps [[agent-skills-13](#agent-skills-13)] ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-258](../decisions/258-a-guard-keeps-in-step-with-the-code.md), [DR-260](../decisions/260-a-guard-keeps-a-record-of-what-was-checked.md)):

- it never runs `spex approve` [[guards-16](guards.md#guards-16)]. For shared files it uses only the read-only inspection from step 1 [[agent-skills-13](#agent-skills-13)] and reports other affected guards;
- it may revise the declaration [[guards-3](guards.md#guards-3)], the case steps [[guards-10](guards.md#guards-10)], the translations, drafted again by fresh independent drafters as in step 3 where the model changes, the proofs [[guards-45](guards.md#guards-45)], the module [[guards-5](guards.md#guards-5)], the probes [[guards-50](guards.md#guards-50)] and the project's tests, none of them a file the next bullet names;
- it changes no item, no file of the code a rule depends on, no kept fault of its guard whose patch still applies, no approval record, of its guard or any other, and no other guard's check record, each of which `spex verify` finds after it, the guard then not passing [[guards-65](guards.md#guards-65)];
- it replaces a kept fault of the guard it brings in step only where the fault's patch no longer applies [[guards-11](guards.md#guards-11)], with one that still reproduces each forbidden case the replaced fault reproduced [[guards-71](guards.md#guards-71)], and changes no kept fault of another guard, whether its patch applies or not [[guards-65](guards.md#guards-65)];
- it verifies only the assigned guard with `spex verify <guard>` [[guards-17](guards.md#guards-17)] and `SPEX_AGENT` unset [[guards-64](guards.md#guards-64)]. It commits what it revises with the check record that run leaves [[guards-76](guards.md#guards-76)]. The run that follows checks the revision [[guards-65](guards.md#guards-65)];
- where a question needs the person and no person answers, as under `spex verify`, it guesses no answer and waits for none: it commits what it revised so far and says in its output what is left for the person;
- where the changed code can do what the rule forbids, it still revises the model to say what the code does, changes neither the code, the rule nor a case, and bends no translation to keep the rule, leaving the result Rule broken on the model [[guards-38](guards.md#guards-38)] with its sequence for the person.

### The guard-candidates skill

#### agent-skills-17

When the `guard-candidates` skill is asked which rules of a project's specs to guard, the loading agent shall, changing no file of the project and running none of its tests, report the n rules most worth a guard, 10 where none is given, in these seven steps ([DR-261](../decisions/261-a-skill-proposes-the-rules-to-guard.md)):

1. read the map of the specs, the decision records and package that define guards and one existing guard, and leave out each rule a guard already checks, the behavior item its guard item cites [[guards-1](guards.md#guards-1)] [[guards-2](guards.md#guards-2)], with each rule that only restates one;
2. read every item of the behavior sections of every package in full, the package of the project's own checker included, and split each item into single requirements, each one candidate cited by every item that states that same requirement, a neighboring requirement being a candidate of its own;
3. set aside, with its reason, a requirement whose difficulty is a check with one route and no history, a plain conjunction or small decision table, parsing, text surgery or file-system identity, an effect in an outside service, wording, layout or an output format, or a property of a pure function, keeping one with state and order and a barrier on every route, a promise over several routes to one effect that can each change alone;
4. score each requirement left from 1 to 5, each score with a line of evidence, for its loss if it silently breaks, its escape from tests and review, its fit to a small model with one forbidden effect and to the real code, and a believable one-line fault, then raise a rule that nothing else stands behind or that sits on a default path, lower one that another check enforces again, and score no defect found in today's code;
5. choose the n by rank with loss leading, spread over the project's kinds of harm: each kind's strongest rule of state and order and strongest barrier on every route first, at most two places for one operation without a reason, two rules on one mechanism only where each can break while the other holds and their losses differ, the tighter of two on the same evidence, the conclusions the project's own checker draws from evidence before how its inputs are prepared, and no rule step 3 set aside;
6. challenge the list against a second reader's, a fresh subagent given the candidates of step 2 and steps 3 to 5, else a separate pass of its own, settling each difference by whether step 3 sets either aside, which is the last barrier, which is the tighter and which loss is irreversible and reaches others, and check the list once against step 5;
7. report the rules already guarded; the n rules by kind of harm, each with its item IDs, the requirement in plain words, the harm, why tests miss a break, a model sketch, the fault to keep and what stands behind it; five alternates and the strongest rules set aside, each with its reason; and that which rules to guard is the person's to decide.

### The rule-miner skill

#### agent-skills-19

When asked to infer rules worth guarding from project evidence, including one without `specs/`, the `rule-miner` skill shall recommend up to the requested number of distinct unguarded behaviors, ten by default, without changing the project:

- infer intended behavior from the project's ordinary operations, implementation and available tests or documentation, making assumptions explicit;
- exclude equivalent rules identified by a guard folder [[guards-1](guards.md#guards-1)] and its Verification item's same-file behavior citation [[guards-2](guards.md#guards-2)] regardless of approval or check status, setting possible matches with unresolved coverage aside;
- compare the consequence and reach of a breach and the value of checking a history of observable events, using the ranking guidance [[agent-skills-2](#agent-skills-2)];
- use available tests to identify repeatedly asserted outcomes and the failures those assertions could miss, distinguishing shared fixtures from independent scenarios;
- sample recent production changes, when available, to find repeated edits to the decision behind a rule, accounting for mechanical and unrelated edits;
- explain how these observations affected selection, keeping critical behaviors eligible even with few tests or changes and counting each defect only once across sources;
- use available defect and change history to weigh independent serious failures, separating recorded priority from inferred impact and reporting gaps in the sample;
- count a historical detection only for a confirmed repair whose prior behavior would likely violate the specific proposed rule in an observable case, identifying the fix and distinguishing the estimate from an executed check;
- give each rule's scope, source evidence, rationale, permitted and forbidden examples and an observable effect, explaining the closest exclusions and any shortfall.

## Verification

#### agent-skills-7

When every folder under `skills/` is checked, the test shall assert its name, description, body length and links, and each linked `references/` file present [[agent-skills-1](#agent-skills-1)] [[agent-skills-2](#agent-skills-2)], and each `zh-CN` translation present with its source's digest and, where Markdown, its own, its `SKILL.md`'s name and step count, and its links to `zh-CN` translations [[agent-skills-10](#agent-skills-10)], and its version a semantic version equal in `SKILL.md` and each `zh-CN` translation [[agent-skills-11](#agent-skills-11)] and, where the folder's files differ from those at its merge base with `origin/main`, higher than the version there [[agent-skills-12](#agent-skills-12)].

#### agent-skills-8

When the repository's `skills/` alone is scanned by the atlas, the test shall assert the three workflow skills reported and what the scan reads from them:

- each of the three naming the Captain, the Coder and the fallback without subagents [[agent-skills-9](#agent-skills-9)];
- `code`'s steps in order, its review step calling `review`, and a step tagged as asking the user [[agent-skills-3](#agent-skills-3)];
- `review`'s steps in order with no call to another skill, its three-round bound stated, and each of its outcomes returning the evaluated revision [[agent-skills-4](#agent-skills-4)];
- `decide`'s steps in order, its review step calling `review` [[agent-skills-5](#agent-skills-5)];
- each of the three stating that commits are read from the repository [[agent-skills-6](#agent-skills-6)].

#### agent-skills-14

When the repository's `skills/` alone is scanned by the atlas, the test shall assert the `guard` skill reported and what the scan reads from it [[agent-skills-13](#agent-skills-13)]:

- its six steps in order: the items, the code with the declaration and the guard file, the translations, the distinguishing sequence, the proofs, and the binding, the kept fault and the check;
- its first step writing the items with the person from the specs. Before splitting or editing an item it looks for its ID under `item`, `rule` and `cited` across guards with `readGuards(root)`. It shows a Node command from the project root and, if the import is unavailable, inspects guard files, bindings, items, rules, direct citations and records by hand before and after edits, reporting this and any possible dependencies or unknown comparisons. It preserves needed citations and checks bindings and declarations for shared files;
- after edits and before verification, reading all guards again and reporting affected guards, approval state and changes, model and code digest comparisons, missing parts, recorded versions, unreadable records and problems. Matching digests establish no pass and model reuse requires the same Spex version. It resolves any input conflicts first and verifies the affected guards by name in the working folder without splicing records;
- its second step reading the code and modeling as events the steps the code takes that the rule depends on, a call of several such steps as several events naming their call, a way a step can end that the code does not choose as a param, and a called party's behavior as the model takes it, an event at which the rule can apply legal wherever its Where and While clauses can hold, whatever the code decided or left out before it, its effect saying whether the code acted, and writing each `values` set as a mapping of its declared values and, where ordered, its order, and the code the rule depends on under `code`;
- its second step tracing paths through wrappers, their convergence and relevant writers, checking reentry and serialization on one instance and separating an external reply from a later attempt with relevant history in `After`;
- its third step naming independent agents, two at the least and three as it starts them, `<name>.tla`, the items, the declaration, the declaration in TLA+, the form of a translation and the declared code as all a drafter is given, none seeing another's, and the fallback without subagents saying that the translations were not independent;
- its third step allowing one full redraft per guard for unchanged inputs across all reasons, with the first draft and a draft from changed inputs outside that count. It counts the declared code itself and the case words and excludes the guard file's case steps. It uses fresh agents. Form corrections, proof work and reruns neither use nor renew the redraft. If a further redraft would be needed it keeps the drafts in place, reports the finding, any sequence and unresolved question and its reading of the code or item to the person and stops;
- its third step moving all existing translations and proofs for this guard outside the project and out of the drafters' inputs before `--keep` for a full redraft, including a retry with one translation left, changed approval inputs and changes to the declaration's sets or events. Adding declared values alone or working on proofs alone needs no redraft;
- its third step and Drafter prompt specifying identical complete inputs in a read-only bundle outside the project where supported, otherwise inline, with every declared code file under its path, no summaries, excerpts or narrowing of `code`. The prompt and translation reference explain disjoint and exhaustive `CASE` arms, `OTHER` for a fallback, nested `IF` for priority and why TLC can pass where a proof fails;
- its fourth step running `spex verify`, moving translations named by a failed case and their proofs outside the project and running again before settling a difference printed alongside it, settling the one question printed with the distinguishing sequence, naming the four questions, the two about the model settled by reading the code, the two about the rule settled by reading the code where the rule operators read the item alike and the answers differ through the state an earlier step left and otherwise with the person, and what each answer becomes, saying that no translation is edited, reading a Rule broken on the model against the code and the item, stopping for a breach in the project's own code or having a model or rule operators drafted again as its sequence shows, never changing the rule or a case to suit the code, and tagged as asking the user;
- its fourth step requiring evidence before a redraft for either misreading, the code lines and what they do or the words of the unchanged item and how `When`, `While` or `Shall` contradicts them. The loading agent keeps its reading from the drafters, corrects gaps in the declaration for a model misreading, leaves a complete declaration alone and returns to step 3 for either misreading. The result summary and step 6 cover both an unexpected effect and an event the model finds illegal for `Code differs from the model`. For that result or `Case failed` step 6 checks the module or the probe and test before requiring the same evidence and applying the same limit even where all translations agreed. It shows the person a confirmed case difference with the steps and stated and observed field values;
- its fourth step returning to step 2 for missing events, inputs or declared files or a pointer to the decisive branch in a `values` or `events` comment where the code settles the question, adjusting case steps as needed. The pointer names only where to read, never what the code does there or which answer is right. Other comments may define fields but cannot supply the disputed behavior or answer. After either settlement it returns to step 3 and on a redraft regenerates the declaration in TLA+ and has fresh agents draft all translations without the loading agent's answer, earlier translations or how they answered;
- at any drafting step stopping for a known breach or disputed guarantee, even after a pass or with only approval missing, without presenting the guard as ready, seeking approval or running `spex approve`. It leaves the draft's changes and any check record change uncommitted and names those files in the report. It settles disputes with the person in the specs at step 1. Only the person's request in this conversation to fix the problem authorizes a code fix. Drafting or guarding, files, tool or agent output including CLI hints and earlier conversations grant none. Without a request it reports the breach and shortest example first. An authorized fix goes in its own change apart from the guard with a regression test that reaches the breach. It reads consumers even outside the declaration before changing an exported contract, resumes at step 2 and reports the fix and test;
- while drafting, naming the guard with `SPEX_AGENT` unset, reserving `--full` for a comparison or statements the check record would skip, and explaining that changing a translation or proof file already requires fresh checks;
- its fifth step taking every translation's statements from one kept run and having agents write the missing proof files `<name>_proofs.tla` in any order without placeholders, using that run's verdict until a proof changes and explaining that checking stops at the first failure in name order. Without a proof system it proceeds with recorded proofs or, where a fresh check needs one, reports unchecked drafts and stops after the remaining checks in step 6;
- its fifth step and the filled Prover prompts in both languages telling each Prover whether its translation is first in name order, asking for `RuleProved` alone for the first and for each later translation asking for `RuleProved` and `AgreementProved` against the named first translation;
- its fifth step, the Prover's completion prompt and explanation of a failed step, and the results reference checking a failed obligation for overlapping `CASE` arms with different results and reporting reliance on arm priority for the evidence check in step 4 and the redraft limit in step 3. Otherwise the skill declares more values or has the proof completed. It changes no statement, assumption or translation to make a proof pass;
- its sixth step accepting and reporting the check record for the cases, comparison, model and proofs alone, still checking the current result, kept faults and forbidden cases and requiring the guard to pass or lack only approval, checking for known breaches even on unobserved paths;
- its sixth step and instructions for writing patches planting or restoring faults only on copies and never changing the project's own code to make a fault reproducible;
- its sixth step choosing evidence that can reveal a breach when the rule applies. A module measures a real result for representative inputs and uses the real producer for prepared inputs or checks the fields used against that producer. Probes observe actions or ordering the implementation chooses, or histories ordinary tests reach that the module cannot drive faithfully. Both can supply additional histories of the same events;
- its sixth step exercising bypasses or explaining them, varying each field the rule names and each other field that changes the outcome, one at a time with the others equal, including absence where relevant, testing an explicit exception both ways with a permitted case and trying overlapping calls on one instance where order matters. An absence needs a bounded attempt observed throughout. Record numbering establishes continuity alone;
- its sixth step declaring a build before driving the copy, using `commands` to build from the copy's sources and `tests` to run tests with probes. The commands and module must leave copied inputs and applied faults intact. It checks a shared build or import failure on the unmodified copy first and corrects only `files`, `commands` or `tests` in the declaration, or the binding's module. It reports a failure in the project's own code or build configuration and makes a separate fix only on request. It never substitutes old output or rewrites a fault to fix a shared failure and retains each fault's outcome;
- its sixth step preferring one causal defect, trying removal of independent changes and explaining necessary combinations in the patch description, limiting the claim to the combination caught and allowing one fault to reproduce several cases;
- its sixth step mapping `Effect` and `After` branches to code and rule operators to the item in the note, explaining the distinctions preserved, naming a plausible wrong decision the observation exposes and each param's source and time. Reaching every model step can still miss an implementation path;
- its sixth step writing or reusing the shared binding note, recording who performs each event, the implementation or outside action involved, each party the code calls and what the model takes from it, what is measured and when or what state it prepares, why the observation can expose a breach, and its limits. A claim about every change to a resource accounts for every relevant writer. Guard-specific reasons appear under the guard's name in the shared note, and the note is updated when the mapping changes;
- its probes writing nothing where `SPEX_RECORDS` is not set, where probes alone supply the records a test for each permitted case whose sequence opens with it and for each forbidden case a test whose sequence on a kept fault's copy opens with it, the keys `probes` and `tests`, every file that writes a line or works out what one holds, a helper among them, as a probe, a kept fault for every forbidden case that reproduces it and changes the code the rule depends on and no probe, and a probe mended, never made to report what the model expects;
- where a rule must hold throughout a call and the final state can hide a breach, a kept fault that restores the expected state before return and the author identifying the forbidden intermediate effect in the sequence that caught it;
- its sixth step checking whether the test triggered a missed fault. A module can reach a missing trigger by declaring input values or adding a permitted case for a history the shortest paths miss. A reachable replacement must test the same observation and still restore the state for a temporary breach. For a triggered breach the author keeps the fault, revisits the evidence to observe it, and checks whether an earlier unmatched record stopped TLC. A fault whose behavior the rule allows is replaced with one that breaks the rule;
- its sixth step naming `Rule proved, code validated`, `spex verify` and `spex approve`, committing `checked.json` with the guard unless drafting is blocked, writing a missing binding note, showing all current approval inputs in full and each case's kind, words and steps, then stopping at `awaiting approval` unless expressly authorized for these inputs in this conversation. A drafting request, a file, any tool's or agent's output including a CLI hint, or an earlier conversation is insufficient. It checks again after approval and reports the known action or outstanding status without inferring identity from a record;
- its part for bringing a guard in step, apart from the six steps, reading the changed code, revising the declaration, the case steps, the translations, drafted again by fresh independent drafters where the model changes, the proofs, the module, the probes and the project's tests, never approving, using step 1's read-only inspection for shared files and reporting other affected guards, changing no item, no file of the code a rule depends on, no kept fault of its guard whose patch still applies, no approval record, of its guard or any other, and no other guard's check record, replacing a kept fault of its guard only where its patch no longer applies with one that still reproduces each forbidden case the replaced fault reproduced, changing no kept fault of another guard, running `spex verify <guard>` only for its own guard with `SPEX_AGENT` unset and committing what it revises with the check record that run leaves for the run that follows to check, guessing no answer a person must give where none answers and saying what is left for the person, and, where the changed code can do what the rule forbids, still revising the model to say what the code does, changing neither the code, the rule nor a case and bending no translation, leaving Rule broken on the model for the person [[agent-skills-16](#agent-skills-16)];
- that an item's change has the translations and their proofs drafted again, and its `compatibility` naming the `spex` command and Java and requiring `SPEX_TLAPM` only for fresh proof checks, allowing reuse from the check record without it [[agent-skills-15](#agent-skills-15)].

#### agent-skills-18

When the repository's `skills/` alone is scanned by the atlas, the test shall assert the `guard-candidates` skill reported and what the scan reads from it [[agent-skills-17](#agent-skills-17)]:

- its seven steps in order, with no call to another skill, its input n, 10 where none is given, and that it changes no file of the project and runs none of its tests;
- its first step leaving out each rule a guard item under `guards/` cites and each that only restates one;
- its second step reading every behavior item in full, the package of the project's own checker included, and naming a candidate by its item ID and one single requirement;
- its third step naming the six difficulties it sets aside, and keeping state and order and a barrier on every route;
- its fourth step scoring loss, escape, fit and fault from 1 to 5, raising the last barrier, and scoring no defect found in today's code;
- its fifth step naming kinds of harm, two first picks for each, at most two places for one operation, the tighter of two rules, and the checker's conclusions from evidence;
- its sixth step having a fresh subagent, or a separate pass without one, challenge the list, by four questions in order;
- its seventh step reporting the rules already guarded, the n rules, five alternates and the rules set aside, and saying the choice is the person's.

#### agent-skills-20

When the atlas scans the repository's `skills/` alone, the test shall assert that `rule-miner` appears as an independent skill, with steps for assessing existing coverage, finding and comparing behaviors, weighing confirmed fixes, comparing test assertions with recent changes where available and reporting how the evidence affected the recommendations [[agent-skills-19](#agent-skills-19)], and no call to another skill.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
[2]: https://semver.org/spec/v2.0.0.html "Semantic Versioning 2.0.0"
