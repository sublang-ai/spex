<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-124: Skills Reach Every Agent

## Status

Accepted (2026-10-19); revised (2026-12-14).
Amends [DR-104](104-spec-package-format-and-client-environments.md).
Amended by [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).

## Context

Agents discover persistent skills in their own folders and leave installation to the host [[1]].
Their search rules differ.
Codex searches up to the repository root [[2]], Kimi Code reads the root [[3]], Gemini CLI requires a trusted working directory [[4]] and OpenCode also reads Claude Code’s folder [[5]].
Placing a skill does not authorize activation, which can depend on the runtime’s approval mode [[6]] [[7]].

A playbook launcher is meant for a person’s agent.
A player could follow it during a playbook, and a runtime such as Codex can invoke a matching skill unasked [[2]].

## Decision

Spex delivers skills through native folders, with no per-run list.
Keep a table in the library of each supported agent’s home, project and user folders and whether to place playbook launchers there.
Review the folders against Cligent’s published `NATIVE_SKILL_SUPPORT` [[8]] at adoption so they track runtime discovery without adding Cligent or agent SDKs to the CLI.

- Place ordinary skills in `.claude/skills` for Claude Code and `.agents/skills` for Codex, Gemini CLI, Kimi Code and OpenCode.
- In a project, populate both under the working folder regardless of which agents this device has. A shared lock must give every checkout the same tools. Exclude placements locally in `.git/info/exclude`.
- For global skills, use the corresponding folders under the user’s home only where a reader’s home folder exists. Never create an agent’s home to install skills.
- Place generated playbook launchers only in Claude Code’s folders. Where links make two folders one, write it once, including launchers if either takes them.

Leave a matching skill alone.
Replace a changed folder with a complete copy and restore the old folder if the rename fails.
Write generated or rewritten names as YAML strings so agents read the intended name.

## Consequences

A reader can miss the skill between renames, but cannot see half a copy.
If a user links Claude Code’s folder to the other runtimes’ folder, those runtimes can also see the launchers.

## References

[1]: https://github.com/sublang-ai/cligent/blob/v0.34.0/specs/decisions/036-cross-agent-skill-installation.md "Cligent DR-036: Cross-agent skill installation"
[2]: https://learn.chatgpt.com/docs/build-skills "Codex skills"
[3]: https://www.kimi.com/code/docs/en/kimi-code-cli/customization/skills "Kimi Code Agent Skills"
[4]: https://geminicli.com/docs/cli/skills/ "Gemini CLI Agent Skills"
[5]: https://opencode.ai/docs/skills/ "OpenCode Agent Skills"
[6]: https://github.com/google-gemini/gemini-cli/blob/v0.61.0/packages/core/src/policy/policies/write.toml#L96-L108 "Gemini CLI 0.61.0 headless activate_skill denial"
[7]: https://github.com/google-gemini/gemini-cli/blob/v0.61.0/packages/core/src/policy/policies/yolo.toml "Gemini CLI 0.61.0 yolo allow"
[8]: https://github.com/sublang-ai/cligent/blob/v0.36.0/specs/decisions/037-per-run-native-skill-switch.md "Cligent DR-037: Per-Run Native Skill Switch"
