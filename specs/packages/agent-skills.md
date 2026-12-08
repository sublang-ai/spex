<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# agent-skills: Skills Shipped From the Repository

## Intent

This package defines the Agent Skills the repository ships from `skills/` and the three workflow skills among them, per [DR-242](../decisions/242-skills-shipped-from-the-repository-and-an-atlas-of-them.md), their `zh-CN` translations per [DR-245](../decisions/245-skills-and-the-atlas-in-the-readers-language.md), their versions per [DR-249](../decisions/249-a-skills-version-rises-with-its-content.md), and the `guard` skill, which drafts a guard with a person, per [DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md).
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

When the `guard` skill is asked to protect a behavior, the loading agent shall draft a guard with the person in these six steps ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md), [DR-256](../decisions/256-what-a-guard-models-and-observes.md)):

1. with the person, write the rule as a behavior item, splitting a broader item where needed, and the guard item with its cases in plain words [[guards-2](guards.md#guards-2)] [[guards-37](guards.md#guards-37)]. Model the operations and state needed to tell whether the rule holds when it applies, including outside actions that affect what the code should do next. From those items write the binding's declaration, each `values` set a mapping of its declared values and, where the set is ordered, its order [[guards-3](guards.md#guards-3)], and the guard file with its time limit and each case's steps [[guards-10](guards.md#guards-10)];
2. have independent agents, two at the least as a guard needs to pass [[guards-25](guards.md#guards-25)], each draft a translation, saved as `<name>.tla`, from the items, that declaration, the declaration in TLA+ [[guards-8](guards.md#guards-8)] as `spex verify --keep` leaves it for a guard with no translation yet [[guards-41](guards.md#guards-41)], and the form of a translation [[guards-6](guards.md#guards-6)] alone, before any agent reads the code;
3. run `spex verify` [[guards-17](guards.md#guards-17)] and, where translations differ [[guards-39](guards.md#guards-39)], have the person answer the one question printed with the distinguishing sequence, add a case where a case can show the answer and reword the item where none can, as the table below says, have fresh agents draft all the translations again as in step 2, and repeat until TLC finds them to agree, settling a Conflict in the items [[guards-38](guards.md#guards-38)] with the person in this step too;
4. have an agent write each translation's proof file [[guards-45](guards.md#guards-45)], proving the statements Spex generates for it [[guards-44](guards.md#guards-44)], and where a proof is not accepted [[guards-46](guards.md#guards-46)], declare more values so that TLC searches further or have the proof completed, changing no statement, assumption or translation to make a proof pass;
5. read the code only then and choose evidence that can reveal a breach when the rule applies.
   - Use a module [[guards-5](guards.md#guards-5)] when it can set up the relevant state, call a real interface with representative inputs, and read the protected result after the call. For a prepared input, use its real producer or check the fields the operation uses against that producer. Use test-only probes [[guards-50](guards.md#guards-50)] where the code chooses an action or order that matters to the rule, or ordinary tests reach histories the module cannot drive faithfully. Use both when those tests contribute relevant histories of the same events and effects.
   - Declare the files, commands, probes and tests [[guards-3](guards.md#guards-3)]. Name every file that writes a record or works out what it holds as a probe [[guards-50](guards.md#guards-50)] when recording the project's tests. The probes write nothing where `SPEX_RECORDS` is not set. Where probes alone provide the records, include a test for each permitted case whose sequence opens with the case's steps [[guards-56](guards.md#guards-56)].
   - Write or reuse `guards/bindings/<name>/review.md`. For each declared event, identify who performs it, the code or outside action involved, and what the test measures and when or what state the event prepares. Explain why the observation can reveal a breach and which relevant paths it misses. A claim about every change to a resource requires showing how the observation covers every relevant writer. Keep the note current when the mapping changes and put any guard-specific reason under that guard's name in the shared note.
   - Plant a defect or restore a past one as a kept fault that changes the code and no probe [[guards-11](guards.md#guards-11)]. Where the rule must hold throughout a call and its final state can hide a breach, choose a fault that breaks the rule during the call and restores the expected state before return.
6. run `spex verify` [[guards-17](guards.md#guards-17)] and tell the person what it found, a guard whose model is proved and whose code is tested reading `Model proved, code tested` [[guards-23](guards.md#guards-23)].
   - If a kept fault is not caught because no judged effect was forbidden [[guards-24](guards.md#guards-24)], check whether the test triggered the fault. If it missed the trigger, exercise that path. With a module, declare missing input values or add a permitted case for a history the shortest paths miss [[guards-21](guards.md#guards-21)] [[guards-22](guards.md#guards-22)]. A reachable fault can replace an untriggered one if it tests the same observation, including restoring the expected state before return for a temporary breach.
   - If the test triggered a breach that TLC missed, keep the fault and revisit step 5 to observe the forbidden effect where it happens. Check whether an earlier unmatched record stopped TLC before that effect [[guards-55](guards.md#guards-55)]. If the fault produced only behavior the rule allows, choose one that breaks the rule. When a fault that tests a temporary breach is caught, identify the forbidden intermediate effect in the sequence that caught it.
   - If an existing binding lacks a note, prepare it before the next approval of any guard that uses the binding. Run `spex approve` [[guards-16](guards.md#guards-16)] only when the person says so. After any later change to an item of the guard, have the translations and their proofs drafted again before asking for approval.

| Question in step 3 | What the person's answer becomes |
| --- | --- |
| Is step n legal? | legal: a permitted case that holds the step; not legal: no case can show it, so the item is reworded with the person |
| What must step n give? | a permitted case that states the effect; where no item says it, the item is reworded with the person too |
| Does the rule apply at step n? | it applies: a forbidden case that ends at the step; it does not: no case can show it, so the rule's item is reworded with the person |
| Is this effect forbidden at step n? | forbidden: a forbidden case; permitted, and the model's effect: a permitted case; permitted, and not the model's effect: no case can show it, so the rule's item is reworded with the person |

- a case is added as its plain words in the guard item [[guards-37](guards.md#guards-37)] and its steps in the guard file [[guards-10](guards.md#guards-10)], and every translation the answer contradicts then fails the check of cases [[guards-20](guards.md#guards-20)];
- no translation is edited to agree;
- a probe is mended where a sequence is not whole or a line is refused [[guards-51](guards.md#guards-51)] [[guards-52](guards.md#guards-52)], and never made to report what the model expects;
- without subagents, the loading agent drafts the translations in separate passes from the same inputs alone, says in its result that the translations were not independent, and writes as the first line of each, before its `MODULE` line [[guards-6](guards.md#guards-6)], a `\*` comment that says so and, where it had read the code, that their drafter had, so that the note is approved with the guard [[guards-14](guards.md#guards-14)];
- the prompts it relays and the forms of the files it writes stand under its `references/` [[agent-skills-2](#agent-skills-2)].

#### agent-skills-15

The `guard` skill shall say in the `compatibility` of its `SKILL.md` that it needs the `spex` command and Java, and for a passing result the proof system that `SPEX_TLAPM` names [[guards-47](guards.md#guards-47)] ([DR-252](../decisions/252-a-guard-is-kept-beside-the-code.md)).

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

- its six steps in order: the items, the declaration and the guard file, the translations, the distinguishing sequence, the proofs, the binding and the kept fault, and the check;
- its first step choosing modeled operations and state from the rule, including relevant outside actions, and writing each `values` set as a mapping of its declared values and, where ordered, its order;
- its second step naming independent agents, `<name>.tla`, the items, the declaration, the declaration in TLA+ and the form of a translation as all a drafter is given and "before any agent reads the code", and the fallback without subagents saying that the translations were not independent;
- its third step running `spex verify`, asking the one question printed with the distinguishing sequence, naming the four questions and what each answer becomes, saying that no translation is edited, settling a Conflict in the items, and tagged as asking the user;
- its fourth step having an agent write the proof files `<name>_proofs.tla`, naming `RuleProved` and `AgreementProved`, declaring more values or completing a proof where one is not accepted, and changing no statement, assumption or translation to make a proof pass;
- its fifth step reading the code only then and choosing evidence that can reveal a breach when the rule applies. A module measures a real result for representative inputs and uses the real producer for prepared inputs or checks the fields used against that producer. Probes observe actions or ordering the implementation chooses, or histories ordinary tests reach that the module cannot drive faithfully. Both can supply additional histories of the same events;
- its fifth step writing or reusing the shared binding note, recording who performs each event, the implementation or outside action involved, what is measured and when or what state it prepares, why the observation can expose a breach, and its limits. A claim about every change to a resource accounts for every relevant writer. Guard-specific reasons appear under the guard's name in the shared note, and the note is updated when the mapping changes;
- its probes writing nothing where `SPEX_RECORDS` is not set, a test for each permitted case whose sequence opens with it where probes alone supply the records, the keys `probes` and `tests`, every file that writes a line or works out what one holds, a helper among them, as a probe, a kept fault that changes no probe, and a probe mended, never made to report what the model expects;
- where a rule must hold throughout a call and the final state can hide a breach, a kept fault that restores the expected state before return and the author identifying the forbidden intermediate effect in the sequence that caught it;
- its sixth step checking whether the test triggered a missed fault. A module can reach a missing trigger by declaring input values or adding a permitted case for a history the shortest paths miss. A reachable replacement must test the same observation and still restore the state for a temporary breach. For a triggered breach the author keeps the fault, returns to step 5 to observe it, and checks whether an earlier unmatched record stopped TLC. A fault whose behavior the rule allows is replaced with one that breaks the rule;
- its sixth step naming `Model proved, code tested`, `spex verify` and `spex approve`, supplying a missing binding note before the next approval of any guard that uses it, and running `spex approve` only when the person says so;
- that an item's change has the translations and their proofs drafted again, and its `compatibility` naming the `spex` command, Java and `SPEX_TLAPM` [[agent-skills-15](#agent-skills-15)].

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
[2]: https://semver.org/spec/v2.0.0.html "Semantic Versioning 2.0.0"
