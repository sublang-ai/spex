<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-266: Spec Package Format 3

## Status

Accepted (2026-12-18); revised (2026-12-24).
Amends [DR-104](104-spec-package-format-and-client-environments.md), [DR-161](161-an-applet-is-a-page-the-ide-serves.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-174](174-what-a-package-provides-is-placed.md) and [DR-251](251-installs-copy-from-the-store.md).

## Context

The proposed format makes a package the unit people request, version, search for and install.
That removes the need to solve a second graph of artifacts within each release.
The author still knows which entries a consumer should see.
One published package exposes a skill and 31 playbooks, with cycles among the playbooks [[1]].
Another exposes one playbook and keeps its supporting skill private to the package's workflow [[2]].
A third cites another package's spec without depending on its installation [[3]] [[4]].

### What the review changed and why

| Proposal | Decision and reason |
| --- | --- |
| Require one spec and put the manifest in its front matter, generating an Intent for a tool with none | Keep `meta.yaml` and allow zero or one spec. Tool-only releases [[1]] [[2]] and the IDE's playbook author need no artificial law. Export can refresh the text and publication can override org and license on a snapshot without either rewriting the other. A supplied spec keeps its full sections [[meta-30](../meta.md#meta-30)]. |
| Read the description from Intent while tools read no prose | Keep `description` in the manifest. Only export needs to suggest one from the author's text. Retain optional `repository` for provenance and `language` to identify an original spec whose filename no longer gives its language. |
| Infer `main` or take a scalar or list | Require a nonempty list of explicit paths. Adding a supporting tool must never withdraw a public spec or expose a new command by accident. |
| Treat a same-id skill and playbook as interchangeable and run whichever the host supports | Keep the shared namespace for skills and playbooks and reject a shared id. A playbook compiles from its own source. A standalone skill and a generated launcher compete for one folder ([DR-242](242-skills-shipped-from-the-repository-and-an-atlas-of-them.md)). The CLI has no engine. Both hosts must expose the same tools regardless of installation order. Applet ids remain independent. |
| Expose one optional callable alias | Map each alias from a public path. One release can export many commands [[1]], and `spec` can have a global skill name. |
| Guarantee that only a package can reach its support, including a skill opening its own applet | Limit discovery and placement to public entries. Installed files confer no isolation or execution authority. An internal applet acquires no public host route. Identify a public applet by package and path so an unrelated package cannot shadow it. |
| Select translations for the whole package and strip translated front matter | Choose only spec text. Native skill translations have their own descriptions, versions and digest pins and agents load the original [[agent-skills-10](../packages/agent-skills.md#agent-skills-10)] [[agent-skills-11](../packages/agent-skills.md#agent-skills-11)] ([DR-245](245-skills-and-the-atlas-in-the-readers-language.md)). Native applets and playbooks keep their own files. |
| Lock one language and a host-selected form for each callable | Lock the public paths and all immutable files. The request digest binds the preference and aliases, the files determine the translation, and each path already names its kind. A live folder keeps using its own bytes. |
| Duplicate contents, languages and public flags in the index and version record so no file is read | Solve versions from the index and verify the small manifest for each winner against the version record. This avoids two competing declarations of placement. Keep package search by text. Kind filters and page layout require a discovery contract outside this change. |
| Convert every old folder mechanically, dropping obsolete material | Write a separate copy. Refuse source folders and translated native folders because removing or combining them would lose content or change execution. Even a successful conversion needs review. A published playbook embeds its old `skills/en/` path [[5]]. Renaming files cannot safely repair a program. |

## Decision

Adopt format 3 for releases [[environments-1](../packages/environments.md#environments-1)].
Keep each spec and its tagged translations under `spec/`, and each native skill, playbook and applet immediately under its kind by id.
Remove the artifact catalog, source folders, derivation and sibling dependency edges, and kind-based provision.
The release provides exactly its `main` entries.
Use the playbook folder name as the native id without running package code.
Accept a source-only draft and look for its compiled module when a host asks to run it [[environments-84](../packages/environments.md#environments-84)].
Install each dependency whole and place its public entries on the same terms as a direct request.
Keep citation rewriting independent of dependency resolution ([DR-174](174-what-a-package-provides-is-placed.md)) and launcher placement independent of engine availability ([DR-124](124-skills-reach-every-agent.md)).

Use format 2 for both `spex.yaml` and `spex.lock` [[environments-2](../packages/environments.md#environments-2)] [[environments-3](../packages/environments.md#environments-3)].
Remove per-artifact requests.
Use install record format 3 so a partial tree cannot pass for a whole one.
Keep the registry API at `/api/v1` for package reads [[environments-12](../packages/environments.md#environments-12)], public search [[environments-81](../packages/environments.md#environments-81)] and uploads [[environments-83](../packages/environments.md#environments-83)].
Keep registry refusals [[environments-89](../packages/environments.md#environments-89)] and the existing origin and grant boundaries ([DR-168](168-independent-package-registry.md), [DR-216](216-registry-and-space-accounts-stay-apart.md)).

## Consequences

Only the offline folder converter [[environments-79](../packages/environments.md#environments-79)] reads format 2 release contents.
Published bytes and checksums stay immutable.
Publish a migrated release at a fresh version.
Review old requests explicitly before re-resolving [[environments-80](../packages/environments.md#environments-80)] because ignoring `select` could silently add commands or adopt a spec as project law.
An environment that requests and locks no package has nothing to review, so it can move to format 2 as it stands [[environments-109](../packages/environments.md#environments-109)].
Hosts write such an environment into each project they set up, and refusing it would have every one of those projects edit a file by hand.
The library offers that conversion as one function, so that every host leaves the same bytes.
No reader or inspection in the library converts by itself, because the result changes two files the project commits and an older host refuses them.
Each host therefore chooses when to ask for it.
On the command line only an explicit `spex update` converts [[cli-5](../packages/cli.md#cli-5)], and other commands point to it.
Raising the request format as well as the lock format lets an older host refuse even a project with no aliases or lock.
The IDE applies the same review to the global environment it created and updates it through the library, since the CLI excludes roots under the Spex home [[cli-1](../packages/cli.md#cli-1)].

A host collecting the store skips collection if any known lock cannot be read, including a format 1 lock.
This retains all selected files during upgrades ([DR-251](251-installs-copy-from-the-store.md)) without a second lock reader.

The registry must accept and serve format 3 before public packages can move.
Coordinate the breaking library beta, a compatible `sublang/playbooks` release and seed, and IDE adoption under [DR-255](255-two-repositories-spex-and-spex-ide.md).
The IDE must use the new paths, requests, lock, applet identities and install record together.
Until a compatible source exists, an environment pinned to an old release needs the earlier client.

### Open question

Where should a translated playbook's compiled module and its companions live?
The compiler derives output names from the source basename, while the host loads a registry module by playbook id.
Adding a language suffix changes that basename without defining how the host should find or prepare the resulting module.
Until Playbook defines that mapping, expose only the native entry under its original id and never infer a second executable from a language suffix.

## References

[1]: https://spex.sublang.ai/api/v1/packages/yangbobo2021/app-delivery-acceptance/0.4.17 "app-delivery-acceptance 0.4.17 release"
[2]: https://spex.sublang.ai/api/v1/packages/merico-ai/extract-specs/0.3.0 "extract-specs 0.3.0 release"
[3]: https://spex.sublang.ai/api/v1/packages/kagami-l/smoke-greeting-ext/0.1.0 "smoke-greeting-ext 0.1.0 release"
[4]: https://spex.sublang.ai/kagami-l/smoke-greeting-ext/0.1.0/specs/en/smoke-greeting-ext.md "Greeting Extensions spec"
[5]: https://spex.sublang.ai/merico-ai/extract-specs/0.3.0/playbooks/en/extract-specs/extract-specs.md "Extract specs playbook"
