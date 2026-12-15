<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-249: A Skill's Version Rises With Its Content

## Status

Accepted (2026-11-24); revised (2026-12-14).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md).

## Context

The `skills` CLI [[2]] copies folders, so readers comparing versions in the atlas ([DR-248](248-the-atlas-shows-dependencies-and-differing-versions.md)) need the skill itself to say which is newer.
A date or content digest cannot tell users or callers whether they must adapt.
A common version would mark unchanged skills as changed.
Checking a digest per version without Git would demand a new version on every review edit or allow a new digest to bypass the version check.

## Decision

Give each shipped skill its own semantic version [[3]] in `SKILL.md` frontmatter under `metadata.version` [[1]], identical in every translation of `SKILL.md`.
When any file in an existing skill's folder changes, raise its version above the one at the merge base with `main`.
Raise it once per merged change because several review commits can reach users together.
Raise the major version for removal or incompatible change of anything a user, saved state or calling skill relies on.
Otherwise raise the minor version for added behavior and the patch version for everything else, including fixes, wording and translations.
Renew the digests in translations of `SKILL.md` with the version ([DR-245](245-skills-and-the-atlas-in-the-readers-language.md)).
Repository tests require a higher version for a changed folder compared with the merge base with `origin/main`, skipping comparison for a new skill.

## Consequences

A skill's version rises across a merge that changes it, though installations from different commits on an unmerged branch may share a version.
CI fetches `origin/main` and enough history to find the merge base.
The comparison covers pull requests but misses direct pushes to `main` because a pushed commit is its own merge base once fetched.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
[2]: https://github.com/vercel-labs/skills "The skills CLI"
[3]: https://semver.org/spec/v2.0.0.html "Semantic Versioning 2.0.0"
