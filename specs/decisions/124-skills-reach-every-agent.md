<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-124: Skills Reach Every Agent

## Status

Accepted (2026-10-19).
Amends [DR-104](104-spec-package-format-and-client-environments.md).
Amended by [DR-130](130-playbook-17-11-0-cligent-0-36-0-slc-0-19-0-adoption.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-246](246-remove-groups-and-team-servers-from-the-clients.md).

## Context

- The owner directed that skills reach agents through the spec packages environments install.
- Spex exports an environment's skills, playbook skills and specs into `.claude/skills` and `~/.claude/skills` alone, the one agent its table names until Cligent says where each agent reads skills.
- Cligent's DR-036 names the folders each agent reads and leaves persistent installation to the host, which copies a skill into `.claude/skills` for Claude Code or `.agents/skills` for Codex, Gemini CLI, Kimi Code and OpenCode [[1]].
- Each of the four reads `.agents/skills` in the user's home as well as in the project: Codex from the working directory up to its repository's root, Kimi Code at its repository's root, Gemini CLI in a trusted working directory, and OpenCode up to its worktree's root, OpenCode reading `.claude/skills` too [[2]] [[3]] [[4]] [[5]].
- Gemini CLI denies a headless run's skill activation unless the run's approval mode is yolo, which Cligent maps from `auto` and `bypass`, the only modes Spex admits [[6]] [[7]].
- A player of the 2026-10-11 workshop followed a playbook skill written for a person's own agent, and Codex invokes a skill whose description matches without being asked [[2]].
- An export deletes and rewrites each mirrored skill folder, so a run starting meanwhile can find a skill missing or half-written.
- The table drops an agent whose home folder is absent, and with it the project-level export.

## Decision

The app checks the installed library’s native skill folder table against the host runtime contract at adoption.

## Consequences

- Captain control and compiler calls turn native skill discovery off where their agent offers the switch ([DR-130](130-playbook-17-11-0-cligent-0-36-0-slc-0-19-0-adoption.md)), so of those only calls on Kimi Code, which offers no switch, read the exports.
- Kimi Code reads a working folder's `.agents/skills` only where the folder is its repository's root.
- A changed skill is absent from an agent folder for the moment between two renames, since Node's file system API offers no atomic exchange of two folders.
- Where a person links `.agents/skills` to `.claude/skills`, the playbook skills stand where all five agents read, since Claude Code's folder takes them; the link is the person's choice, and Spex keeps Claude Code's skills whole.

## References

[1]: https://github.com/sublang-ai/cligent/blob/v0.34.0/specs/decisions/036-cross-agent-skill-installation.md "Cligent DR-036: Cross-agent skill installation"
[2]: https://learn.chatgpt.com/docs/build-skills "Codex skills"
[3]: https://www.kimi.com/code/docs/en/kimi-code-cli/customization/skills "Kimi Code Agent Skills"
[4]: https://geminicli.com/docs/cli/skills/ "Gemini CLI Agent Skills"
[5]: https://opencode.ai/docs/skills/ "OpenCode Agent Skills"
[6]: https://github.com/google-gemini/gemini-cli/blob/v0.61.0/packages/core/src/policy/policies/write.toml#L96-L108 "Gemini CLI 0.61.0 headless activate_skill denial"
[7]: https://github.com/google-gemini/gemini-cli/blob/v0.61.0/packages/core/src/policy/policies/yolo.toml "Gemini CLI 0.61.0 yolo allow"
