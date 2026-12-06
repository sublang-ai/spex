<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-086: Tests in Tiers

## Status

Accepted (2026-09-28).
Amended by [DR-145](145-merge-on-green.md), [DR-199](199-release-gated-full-validation.md).

## Context

- The owner asked for smoke coverage of the three most basic fresh-user scenarios, a systematic selection of test sets for smoke, acceptance and regression, and the removal of redundant or low-return tests.
- The owner named three scenarios every fresh user meets: compile a new simple playbook and run it, by chatting or by pasting its source; start from a new project and develop through a few typical cycles with the existing playbooks; install in a brand-new environment and see that everything works.
- Today's coverage of them: the hermetic journeys author, compile with a stub compiler, register and offer a playbook, but nothing anywhere runs a freshly compiled playbook; the journeys walk sessions and the ledger on the seeded example with a scripted Captain, and the two live smokes each dispatch one `/code` and abort at its first output, so no automated run completes a development cycle, none starts from a project the user made, and none reaches a second cycle; the CLI's tarball is installed into an isolated prefix and walked, but the app — released as source — is never cloned, installed and launched the way its README says.
- The hermetic smoke spends about fifteen of its twenty minutes re-running the unit, integration and journey suites that CI has already run on the same commit — a run the release rules do not even count as verification — and its desktop stage flips the developer tree's native ABI to render once, which is why it carries a warning against running it mid-development.
- The live journey that compiles a two-role playbook for real is specified and gates nothing; the release rules never name it.
- The manual checklist still lists steps the journeys have since automated: the first launch, the palette, the Specs tab, the Playbooks surface, Settings, the CLI-written session's deletion, Retry and Discard, and both themes' legibility.
- On the current compiler a minimal workflow compiles in three to seven minutes; a real `/code` cycle with reviewing takes twenty to forty-five minutes; the owner accepts hours-long runs before a regular release and asks that a beta release skip them.
- To spare the Claude budget, the owner allows compiles made for testing to run on Codex's `gpt-6-astra` at effort `xhigh`; every player and Captain binding stays on `claude`.
- The suites themselves are not the gate's cost: 734 interface tests run in ten seconds, 337 core tests in two minutes, 62 journeys in eight minutes on one worker.

## Decision

Run hermetic checks on pull requests, validate the published user journey against a packed CLI and record real-agent migration smoke for a release.

## Consequences

- `npm run smoke` drops to about ten minutes, installs and launches the candidate exactly as a user would, and never touches the developer tree's native module.
