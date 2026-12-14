<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-245: Skills and the Atlas in the Reader's Language

## Status

Accepted (2026-11-21); revised (2026-12-14).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md).
Amended by [DR-248](248-the-atlas-shows-dependencies-and-differing-versions.md).

## Context

Translating the atlas controls alone leaves a Chinese reader studying English skill text.
Agents discover skills by `SKILL.md` [[1]], so another file of that name can register a second skill.
Loading different texts by request language would let their instructions drift apart.
The loading agent can translate a skill it reads, keeping the page free of network dependencies.

## Decision

Keep `SKILL.md` as the sole entry point for agents and say in its translations that agents load the original.
The atlas sends a reader's skills nowhere, so the page uses no translation service.
Name each translation with its tag before the extension, as in `SKILL.en-US.md` for a Chinese original.
Ship a `zh-CN` translation beside each Markdown file in each repository skill and each file of reader labels under its `references/`.
Record the source digest in each translation and the translation's own digest in Markdown translations.
In a Markdown translation the two digests show whether the translation is behind its source, edited separately or both.
Readers may edit either text.
On request the agent carries the edit across and renews the digests only when the texts agree again.

### Choosing a translation

On request the agent translates others' skills under `translations/<skill id>/` in the state folder, never in the installed skill.
For each file the scan, page and file server choose the tag before the folder so they agree even when several tags match.
Take the requested tag, else the first in tag order with the same language and script.
Under that tag prefer the skill's own translation, using the state copy if the skill has none.
If the installed translation is behind and the state copy records the current source digest, use the state copy instead so the refresh is visible.
An unpinned state copy never displaces an installed translation.

### Scan and page

Derive steps, links and tags from `SKILL.md` alone because matching English rules on translated text could change the tags.
For `SKILL.md` report each translation's description, whether it is behind or separately edited, and its step titles and text when the step counts match.
Quote original lines as tag evidence, even for a Chinese skill where the English rules may match little.
Keep command output in English for the agent.

Offer `en-US`, the page's source language, and each language with a catalog, including the shipped `zh-CN`.
For the page, labels and skill text use the first language offered among the reader's menu choice ([DR-248](248-the-atlas-shows-dependencies-and-differing-versions.md)), command, browser and `en-US`.
Keep catalogs keyed by English text and label files beside the tunable files so readers can correct wording or add languages without editing page code.
Use catalog and label edits as they stand.
Never translate pipeline or phase names readers enter.
Where no translation matches, show the original and mark it on opening if the scan reports another language or script or cannot identify the language.
Show and mark translations behind their source or edited separately, explaining that agents do not follow separate edits.

## Consequences

Of two fallback tags the earlier wins even if its translation is behind and the other's is current.
Repository tests catch stale source digests and separate Markdown edits, while edits to label translations take effect directly.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
