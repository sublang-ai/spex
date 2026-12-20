<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-242: Skills Shipped From the Repository, and an Atlas of Them

## Status

Accepted (2026-11-21); revised (2026-12-19).
Amended by [DR-245](245-skills-and-the-atlas-in-the-readers-language.md), [DR-248](248-the-atlas-shows-dependencies-and-differing-versions.md), [DR-249](249-a-skills-version-rises-with-its-content.md), [DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-261](261-a-skill-proposes-the-rules-to-guard.md), [DR-262](262-mining-rules-from-project-evidence.md), [DR-267](267-a-guard-is-checked-against-past-defects.md).

## Context

Coding agents load Agent Skills [[1]] from folders containing `SKILL.md`, so people can use a playbook's procedure without a playbook host.
A list of names and descriptions cannot show the steps of dozens of skills, which call which, where a person must answer or when to use each.
The name `skill-atlas` is meant to avoid the names of existing skill tools and suggest maps at several scales.
Columns give even unlinked skills a place, where a force-directed graph alone would leave a crowd of isolated dots.

## Decision

Ship one folder per skill under `skills/` in the repository, outside the published Spex CLI package.
Each installs separately with `npx skills add` [[2]].
Each skill declares its version ([DR-249](249-a-skills-version-rises-with-its-content.md)) and carries translations ([DR-245](245-skills-and-the-atlas-in-the-readers-language.md)).
Keep each prompt a skill relays and each rule a user may tune under `references/`, linked from `SKILL.md`.
Skills run without Spex, its engine or a package install, except `guard` and `guard-history`, which need the `spex` command and Java ([DR-252](252-a-guard-is-kept-beside-the-code.md), [DR-267](267-a-guard-is-checked-against-past-defects.md)).

### Workflow skills

In `code`, `review` and `decide` the loading agent acts as Captain and uses the playbooks' own prompts.
Run the Coder and Reviewer as subagents where the host allows, else play their roles in turn and say so.
Read each commit's identity from the repository.
`code` and `decide` invoke `review`.
Keep the playbooks' names, but where Spex places a launcher under a playbook id or alias in a Claude Code skill folder, never install the competing skill of that name beside it ([DR-174](174-what-a-package-provides-is-placed.md), [DR-124](124-skills-reach-every-agent.md)).

### Skill Atlas

Ship the atlas as an Agent Skill named `skill-atlas`.
Its scanner needs only Node so a copied folder works without fetching dependencies or building the page.
Scan known agent folders and those named by `--root` for skills, steps, links and tags for inputs, outputs, tools and human involvement.
Use repeatable pattern matching with editable tag rules because model reads on every scan would be slow, costly and variable.
Show the source lines behind matches so readers can spot errors.
A reader or agent can correct false matches and omissions in an annotations file.
Treat skill text as data, display it escaped and never follow its instructions.
Read a skill in depth only when the user asks or confirms interest in a skill with no detected steps.
Group skills by pipeline phase, call depth or source on a page served only on loopback.
Let readers open groups, skills and steps one level at a time, drawing dependencies between the innermost visible ends, and export the page with its data for use without a server ([DR-248](248-the-atlas-shows-dependencies-and-differing-versions.md)).

### Pipelines

A pipeline (流水线) is an ordered list of named phases (阶段) holding skill ids, editable on the served page.
“Workflow” would confuse an arrangement with a skill's own procedure, whose steps the scan can read under `## Workflow`, or with the workflow skills, playbooks or CI.
Keep “workflow” for those uses.
Use “pipeline” consistently so an agent can follow the skill text and references through to the page, catalogs, grouping, `pipelines` command, `/api/pipelines` and `pipeline-presets.json`.
Store all pipelines under `pipelines` in one `pipelines.json` in the state folder outside every skill because updates replace skill folders and one skill can belong to several pipelines.
To preserve saved arrangements, the server and command read `workflows.json` only if `pipelines.json` is absent [[skill-atlas-40](../packages/skill-atlas.md#skill-atlas-40)].
Treat those pipelines as unsaved so the first save writes `pipelines.json`.
Never write `workflows.json`, so an earlier atlas sharing the state folder can still read its file unchanged.
A remembered `workflow` grouping falls back to the page's default.

## Consequences

The workflow skills keep the procedure but lack the engine's compiled state machine, players on different vendors' models and parked runs.
The repository tests verify their steps and links by scanning them, without a live run.
A launcher and a skill in separate folders can share a name, so the atlas notes differing versions and the agent determines which `review` runs.
Callers of `atlas.mjs workflows` or `/api/workflows` must use the pipeline interfaces, and an atlas reading only `workflows.json` cannot see new saves.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
[2]: https://github.com/vercel-labs/skills "The skills CLI"
