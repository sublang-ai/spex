<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-001: Scaffold Localization

## Status

Accepted (2026-06-18); revised (2026-12-14).

## Context

Teams need to write specs in their own language without maintaining a fork.
A team working only in Chinese also needs to read the rules, use the Git and licensing packages and adapt the starter intent.
Translations must track the English requirements without burdening readers with the hashes maintainers use for review.

## Decision

### Authoring language

`spex scaffold` supports `en` and `zh`, with `zh` denoting Simplified Chinese (`zh-Hans` [[2]]).
The CLI rejects an unsupported code with a nonzero exit and lists the supported codes.
On creation `--lang` selects the language, defaulting to `en`.
On creation, where `specs/meta.md` already exists, its declaration governs, with `en` assumed in the absence of a declaration.
On creation a conflicting explicit `--lang` causes a nonzero exit before writing [[scaffold-29](../packages/scaffold.md#scaffold-29)] because skipping the existing file [[scaffold-4](../packages/scaffold.md#scaffold-4)] would silently leave a different authoring language in force.

Authors, including agents, read `meta.md` and write new project specs in the language declared by [[meta-27](../meta.md#meta-27)].
Before overwriting framework files, `spex scaffold --update` reads that declaration to select templates without separate configuration.
Without `--lang`, an undeclared `meta.md` matching a bundled English version means `en` silently.
An unrecognized file without a declaration stops the update before it can overwrite a localized tree, while a missing file prompts a warning and repair in English [[scaffold-53](../packages/scaffold.md#scaffold-53)].

### Coverage

English under `scaffold/specs/` is complete and canonical.
To translate templates into a new language, add overlay files under `scaffold/i18n/<lang>/` and never edit the English base.
Use whole files at the same relative paths under `specs/` to avoid inserting translated regions.
Resolution is per file, falling back to English at any missing path [[scaffold-31](../packages/scaffold.md#scaffold-31)].

Translate the human-readable content of the full bundled spec tree.
For Chinese this includes the meta rules, structure decision, index, Git and licensing packages and starter intent [[scaffold-28](../packages/scaffold.md#scaffold-28)].
Keep the meanings, filenames, item and record IDs, machine-readable markers, code syntax and citation targets.
In `map.md` and the other files outside `meta.md` preserve the Markdown link targets.
The Chinese `meta.md` links to the Chinese GEARS reference.
The root `LICENSE`, managed agent-instruction marker and body, and tool prompts stay outside the translation.

[DR-000](000-spec-structure-format.md) defers record headings, GEARS forms and the Given-When-Then mapping to the active `meta.md` so the localized framework documents cannot disagree.
The Chinese forms of [[meta-6](../meta.md#meta-6)] and [[meta-7](../meta.md#meta-7)] follow the published GEARS reference [[1]] for the clauses (静态前置条件、状态前置条件、触发条件、所要求的行为) and mapping.
The localized `meta.md` fixes the wording without a separate glossary.

### Translation review

Keep English source pins only in `scaffold/i18n/<lang>/source-pins.json`, never in the translated Markdown [[scaffold-32](../packages/scaffold.md#scaffold-32)].
Scaffolding and updating deliver the translated Markdown without the manifest.
Key pins by the English path relative to `scaffold/`.
For `meta.md` include every item, pin the whole file for translated non-item content and pin each changed item body separately under `specs/meta.md#<item-id>`.
For every other translated file use one whole-file pin.
A title change alone needs no pin.
The drift checks flag missing items and stale pins so an English change calls for translation review.

### Updating a project

`scaffold/.file-history.json` records English and localized files separately under their bundled paths, including `i18n/<lang>/specs/`.
Keep released hashes in order, including those of translations with inline pins, so an older untouched file still counts as pristine.
After a release, the next change adds one working entry for the current file and further edits replace only that entry until release [[scaffold-21](../packages/scaffold.md#scaffold-21)].
Intermediate edits need no entries because users receive released templates.

An update recognizes pristine copies from English and the active language [[scaffold-22](../packages/scaffold.md#scaffold-22)].
Only `spex scaffold --update --lang <code>` switches languages [[scaffold-39](../packages/scaffold.md#scaffold-39)].
A matching code gives an ordinary update.
A different code makes both languages count for pristine detection so untouched seeds convert.
An explicit choice when the source is unknown switches without the stop or warning and recognizes all bundled languages.
Updates replace framework files, warning on customizations, and keep customized seeds.
A switch reports the change and prints a prompt for translating the project’s own specs, which calls for the author’s judgment.

## Consequences

A Chinese-only team can read and adapt the entire scaffolded spec tree.
The requirements and their relationships remain those of the English source.

## References

[1]: https://sublang.ai/zh/ref/gears-ai-ready-spec-syntax "GEARS：面向 AI 的规约语法（中文）"
[2]: https://www.w3.org/International/articles/language-tags/ "W3C — Language tags in HTML and XML"
