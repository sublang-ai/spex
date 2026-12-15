<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-248: The Atlas Shows Dependencies and Differing Versions

## Status

Accepted (2026-11-22); revised (2026-12-14).
Amends [DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md), [DR-245](245-skills-and-the-atlas-in-the-readers-language.md).

## Context

An export must work for readers who cannot run a server and whose edits would never reach the state folder.
Mentions matter to authors checking text, but a toggle and another link style would complicate a map of dependencies.
The scanner needs the distinction because “do not use `/lint`” names a skill without calling it.
Agents differ in which folders they read, whether they use declared or folder names and how they choose among versions.
Predicting their choices needs an open-ended set of rules based on incomplete, changing documentation and risks warning about absent agents.
Treating intended overrides or long files as problems would teach readers to ignore warnings.

## Decision

Export a read-only atlas with its pipelines and no controls to edit them.
The scanner distinguishes calls from mentions and reports both, even when unresolved.
Show calls as dependencies on the page.
Never draw, list or count mentions there, even unresolved ones.
The page settings and their labels omit any control for mentions.

### Names and links

Count paths to the same folder and identical copies of one declared name as one skill, including plugin copies [[skill-atlas-1](../packages/skill-atlas.md#skill-atlas-1)].
For notes about shared names use `<plugin>:<name>` in a plugin folder and the declared name elsewhere.
In those notes, installations in different plugins or in a plugin and a non-plugin folder never share a name.
List the other versions for each skill and give one note per shared name with each version's folders.
Say that an agent reading several such folders chooses by its own rules, naming no agent and ranking no version.
Give no cleanup advice because deleting a folder that other folders link to removes every version reached through those links.
On the served page alone let readers compare any two versions' `SKILL.md` texts side by side, never marking a line alike in both as different.
Links can use declared names in all folders or `<plugin>:<name>` to reach a particular plugin.
From the caller's first scanned folder prefer a target in that folder, including a copy, else take the first match in scan order.

### Insights

The scan sets each insight's level so the digest and page agree on what needs action.
Problems require action, as with an unresolved call or a translation behind its source.
Keep informational findings as notes, including unresolved mentions because they run nothing [[skill-atlas-5](../packages/skill-atlas.md#skill-atlas-5)].
The digest counts and lists each level separately, but only problems mark cards and count on Insights.
List problems first, then notes under a quiet heading, and include a skill's notes in its details.
After filtering mentions, treat each insight without a level as a problem.

### Page controls

Use a menu matching the other controls, listing each language in its own name so additional catalogs need no code change.
Show a globe and the catalog's short name, falling back to the tag's language code in capitals.
Start the accessible name with that visible text for voice control.
One control opens or closes the visible cards' steps, never groups, which have their own controls.
On skill cards omit zero counts, name the category for each tag count and show multiple installations as “{n} places” with the folders in the tooltip and accessible name.
Keep Rescan secondary to Insights with a named icon that signals when busy.
Show frontmatter as properties with one row per field at the first level of a structured value.
Emphasize dependencies on selection or focus by dimming all others, never on hover because pointer movement would cause flicker.
Open details only on selection and close them when it clears, avoiding a duplicate button.
Put the legend and keys in Help because they apply beyond the selection.

## Consequences

Readers edit pipelines on the served page.
Readers judge differing versions, so adding a new agent requires no model of its loading order.
