<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# git: Git Workflow

## Intent

This package lets contributors and maintainers create auditable project commits with consistent messages and AI attribution.
It owns commit preparation and message conventions, not branching, review, or release policy.
It is project-local.

## External Behavior

### git-1

When a contributor or maintainer asks the commit workflow to prepare a commit, the commit preparation shall report the configured `user.name` and `user.email` or identify each missing value and create no commit until both are configured.

### git-2

When writing a commit message subject, the commit message shall use `<type>(<scope>)<!>: <subject>` format, where `<scope>` is optional, `!` is included for breaking changes, `<type>` is one of `feat|fix|docs|style|refactor|test|ci|build|perf|chore`, and `<subject>` is imperative, <=50 chars, with no trailing period.

### git-3

Where a commit message includes a body, when writing the body, the commit body shall explain what and why rather than how, wrap at 72 chars, and use bullets if clearer.

### git-4

When AI assists in coding or authoring, the commit message shall include one or more `Co-authored-by` trailers in the final contiguous trailer block recognized by Git, with no blank lines between trailers and each trailer using the format `<model> (<role>) <email>`, where `<role>` is one of `coder|reviewer|maintainer` and `<email>` is `cligent@sublang.ai`:

- Use the actual versioned model name, beginning with an ASCII letter and containing a digit before any bracketed variant suffix, with spaces between words and letters, digits, dots, hyphens or underscores in words.
- For GPT-6, name the specific model, such as `GPT-6.3 Astra`. A bare family name is invalid even with a bracketed suffix.
- Settings and placeholders such as `default` and role-only credits are invalid.

```text
Co-authored-by: GPT-6.3 Astra (coder) <cligent@sublang.ai>
Co-authored-by: Claude Opus 5.5 (reviewer) <cligent@sublang.ai>
```

### git-5

Where a commit realizes a recorded intent, the commit message shall reference the intent record by its bare ID in the `IR-<N>` form, in the subject or body.

### git-7

A commit message shall keep AI attribution exclusively in the credit trailers [[git-4](#git-4)], excluding the following markers:

- `Claude-Session` anywhere and agent, AI, Claude, Codex or Copilot session metadata labels, including their Markdown forms.
- Links with a nonempty session path on `claude.ai` or `claude.com` (`/code/`, `/chat/`, `/share/`), `chatgpt.com` or `chat.openai.com` (`/codex/`, `/c/`, `/share/`), or `codex://threads/`.
- Standalone AI generation or role-credit lines, including Markdown forms and compact or hyphenated tool bylines such as `Made-with: Cursor`.

### git-8

When checking a named GitHub source commit, the artifact policy shall require GitHub's verified signature result and check the message for permitted AI attribution [[git-4](#git-4)] [[git-7](#git-7)], failing on unavailable evidence and identifying the commit and rule on rejection.

### git-10

When the artifact policy receives a local commit-message file, it shall check the supplied message for permitted AI attribution [[git-4](#git-4)] [[git-7](#git-7)] without contacting GitHub, removing Git template comments only at the caller's explicit request.

### git-12

When the artifact policy receives a local base and head, it shall check the stored messages of the commits reachable from the head and not from the base, including merge commits, for permitted AI attribution [[git-4](#git-4)] [[git-7](#git-7)] without contacting GitHub, failing if Git marks the repository shallow.

## Verification

### git-6

When a prepared commit is audited, the audit shall assert the commit follows this package's conventions:

- the commit records the configured `user.name` and `user.email` [[git-1](#git-1)];
- the subject line follows the `<type>(<scope>)<!>: <subject>` format [[git-2](#git-2)];
- any body explains what and why, wrapped at 72 chars [[git-3](#git-3)];
- an AI-assisted commit's required `Co-authored-by` trailer or trailers appear in Git's parsed trailer block and use the prescribed format [[git-4](#git-4)];
- a commit realizing a recorded intent references the intent record's ID [[git-5](#git-5)].

### git-9

When the artifact policy integration suite checks GitHub commit fixtures through the command used by the workflows, it shall verify that Git-accepted exact versioned credits and ordinary text pass [[git-4](#git-4)], a placeholder, misplaced credit, agent-session link or AI footer fails [[git-7](#git-7)], and invalid or unavailable verification fails with diagnostics [[git-8](#git-8)].

### git-11

When the integration suite checks a commit-message file through the local command, it shall verify that exact AI credits and human co-authors pass, trailing comments affect the trailer layout unless stripping is explicitly requested, and retained metadata, a tool-generated footer or a generic model alias fails [[git-10](#git-10)].

### git-13

When the integration suite checks committed history through the local range command, it shall verify that the message Git saved after editing, `-m` or `-F` determines the result, including messages in merged history, and that a shallow history cannot pass [[git-12](#git-12)].
