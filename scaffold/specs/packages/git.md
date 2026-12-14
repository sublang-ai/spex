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

When AI assists in coding, writing, or reviewing, the commit message shall use a `Co-authored-by: <model> (<role>) <email>` trailer in Git's final contiguous trailer block for each AI contributor whose actual model is known:

- Use the actual versioned model, one role from `coder`, `reviewer`, and `maintainer`, and the project's designated AI attribution address.
- If a credit is required and the project has no designated AI attribution address, ask the maintainer to designate one before creating the commit. Use the example address only to illustrate the format, and do not infer an attribution address from unrelated configuration.
- Omit the contributor's AI credit if the model cannot be confirmed, without substituting a guess, a setting, or a placeholder such as `default` or `unknown`.
- Ordinary human co-author trailers may appear in the same block.

```text
Co-authored-by: GPT-6.2 Sol (coder) <ai-attribution@example.org>
```

### git-5

Where a commit realizes a recorded intent, the commit message shall reference the intent record by its bare ID in the `IR-<N>` form, in the subject or body.

### git-7

A commit message shall record AI attribution exclusively through its AI co-author trailers [[git-4](#git-4)], omitting generated tool bylines.

### git-8

A commit message shall omit private agent session identifiers and links to agent sessions.

## Verification

### git-6

When a prepared commit is audited, the audit shall assert the commit follows this package's conventions:

- the commit records the configured `user.name` and `user.email` [[git-1](#git-1)];
- the subject line follows the `<type>(<scope>)<!>: <subject>` format [[git-2](#git-2)];
- any body explains what and why, wrapped at 72 chars [[git-3](#git-3)];
- Git's parsed final trailer block contains the required credit for each AI contributor with a confirmed model, using that version, the contributor's role, and the project-designated address [[git-4](#git-4)].
- An AI contributor whose model cannot be confirmed has no AI co-author trailer [[git-4](#git-4)].
- AI attribution appears solely in those trailers, with no generated tool byline [[git-7](#git-7)];
- the message omits private agent session identifiers and links to agent sessions [[git-8](#git-8)];
- a commit realizing a recorded intent references the intent record's ID [[git-5](#git-5)].
