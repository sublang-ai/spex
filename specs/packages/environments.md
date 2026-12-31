<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# environments: Spec Packages and Environments

## Intent

The package manager defines the release format, migration, environment files, resolution, installation, registry operations and placement of public entries for both hosts.
The CLI runs it on the selected environment [[cli-1](cli.md#cli-1)] or on the two folders named for migration [[cli-24](cli.md#cli-24)].

## External Behavior

### The Format

#### environments-1

When reading a release from a folder, Git, the registry or a built-in seed, the package manager shall accept only the following format 3 layout, naming each invalid field or path on refusal ([DR-266](../decisions/266-spec-package-format-3.md)):

| Path | Contents |
| --- | --- |
| `meta.yaml` | the sole manifest, a YAML mapping encoded in UTF-8 |
| `README.md`, `LICENSE` | optional files |
| `spec/<pkg>.md` | the optional spec with the package basename, the sections of [[meta-30](../meta.md#meta-30)], its item ids and release citations [[environments-42](#environments-42)] |
| `spec/<pkg>.<tag>.md` | a translation with the original's item ids and release citation forms, permitting localized titles and sections, one per BCP 47 tag [[3]] distinct from the original's declared language, comparing tags without regard to case. Report missing and extra item IDs relative to the original. |
| `skills/<id>/` | a regular `SKILL.md` at the folder root whose valid YAML front matter declares an Agent Skills `name` [[1]] equal to `<id>`, and its companions. A missing or blank skill `description` does not invalidate the release. |
| `playbooks/<id>/` | a regular `<id>.md` source at the folder root or a regular registry module at a lookup path [[environments-84](#environments-84)] or both, and their companions |
| `applets/<id>/` | a static application with a regular `index.html` at its root, refused by id if absent ([DR-161](../decisions/161-an-applet-is-a-page-the-ide-serves.md)) |

| Manifest field | Value |
| --- | --- |
| `format` | integer `3` |
| `org`, `name` | lowercase kebab-case names of at most 64 characters each, with `name` equal to `<pkg>` |
| `version` | Semantic Versioning 2.0.0 version [[2]] |
| `description`, `license` | nonempty text, both required for publication [[environments-59](#environments-59)] and optional otherwise |
| `repository` | optional repository URL |
| `language` | optional BCP 47 tag [[3]] of the original spec, allowed only with that spec |
| `dependencies` | optional map of `<org>/<pkg>` to a version requirement [[environments-4](#environments-4)], empty by default |
| `main` | nonempty list of distinct entries present in this release, each exactly `spec` for the original spec, `skills/<id>`, `playbooks/<id>` or `applets/<id>` |

- The release provides exactly the entries in `main`. Every file belongs to the layout above. Ignore manifest extension fields beginning with `x-` and refuse other unknown fields.
- Reading, installation and migration retain item ID checks without requiring translated titles or sections to match the linter's catalog, or same-file item citation targets to exist.
- A leading UTF-8 byte order mark is outside the spec text used for validation and placement [[environments-41](#environments-41)]. Preserve the captured release bytes.
- Distinguish a missing manifest or field from a wrong format or version. For an empty or null `format`, say it has no value and show `format: 3`. Preserve the spelling of a numeric version in a YAML diagnostic. For a translation, distinguish a malformed tag, reuse of the original language and a duplicate translation, naming the other file for a duplicate.
- For an invalid `main` path, list the four allowed forms. For a dependency carrying the retired `mode` field, name the field and show the direct version requirement, retaining the supplied version requirement when valid [[environments-4](#environments-4)].
- Each id is one portable folder name, unique within its kind. Skill and playbook ids are Agent Skills names [[1]]. The folder name gives the playbook id. Read no id from executable code. No skill shares a playbook id. An applet may share either id.
- Keep each file's relative path, bytes and owner-execute bit. Refuse links, special files and paths colliding after NFC and case folding. Each component has at most 255 bytes, no control characters or `/ \ : * ? " < > |`, no trailing dot or space, no Windows device name [[4]] and is neither `.` nor `..`.
- For folder capture, including a Git tree at resolution, skip real `.git/` and `node_modules/` directories at any depth without inspecting their contents, regular `.git` and `.DS_Store` files, and the compiler output below under each playbook root ([DR-269](../decisions/269-a-release-holds-nothing-of-the-compiling-machine.md)). An excluded directory name matches only a real directory and an excluded file name only a regular file. Reject any link or special file encountered, including at an excluded name.
- Apply no capture exclusions to a published archive or to files already listed in a lock.

| Omitted path | Purpose |
| --- | --- |
| `.slc/` and `.slc-verify/` at any depth | build history and verifier support |
| `<id>.fsm.bundle.mjs` at the playbook root | compile-time machine introspection |
| `<id>.playbook/<id>.<check>.test.ts`, where `<check>` is `fsm.coverage`, `fsm.introspect`, `gears-fsm` or `prompt-contract` | generated verification tests |
| `<id>.playbook/build-manifest.json` | the compiler's record of its build, with the absolute paths of its inputs and engine |
| `<id>.playbook/package.json` holding a JSON object with a `sublangArtifactEnvironment` member, any other `package.json` there being kept | the playbook engine's record of its installation on the compiling machine, by absolute path |
| `<id>.playbook/build-manifest.json.<suffix>.tmp` and `<id>.playbook/package.json.<suffix>.tmp`, `<suffix>` of one character or more | either record as an interrupted write left it |

#### environments-79

When asked to migrate a format 2 release folder to a new destination, the library shall produce a complete format 3 copy [[environments-1](#environments-1)] offline, leaving the source, environment and existing destinations unchanged ([DR-266](../decisions/266-spec-package-format-3.md)):

1. Refuse a non-directory source before looking for its manifest. For a source link, even with a trailing separator, identify the link and require the real format 2 release folder. Check `meta.yaml` before reading siblings. For a link, directory or special file, identify its kind and require a regular format 2 manifest. Read a regular manifest once. A missing or unreadable manifest yields only its manifest diagnosis. A format other than integer 2 yields only its format diagnosis, skipping layout checks: format 3 needs no migration, format 1 requires a format 2 release, a missing, empty or null format requests `format: 2`, quoted `"2"` requests that number without quotes, an integer above 3 requires an updated Spex, and any other value requires a format 2 release. Read a `format: 2` `meta.yaml` with the package fields of [[environments-1](#environments-1)] except for `format`, `main` and `language`, optional `provides` and a nonempty `artifacts` map from id to `{kind, language?, from?, requires?, generated-by?}`. An empty legacy `dependencies:` means an empty mapping. Each entry has an original BCP 47 `language` [[3]] except an applet, which has none. The optional fields name a source id, a list of required ids and provenance `{agent, model}`, respectively. Require all referenced ids to name other entries of that release and the folders below to match the catalog and include each declared original. Use the folder capture exclusions and path checks [[environments-1](#environments-1)] before comparing the catalog with the tree, treating `playbooks/<language>/<id>/` as the playbook root.
2. Before removing the catalog, compute the entries it provides. Take the kinds listed by `provides` (a nonempty list of `source`, `spec`, `skill`, `playbook` or `applet`), or all kinds if absent. Exclude an id named by a sibling's `from` or by a sibling of another kind in `requires`. Same-kind requirements, including cycles, hide nothing. Write the resulting paths as `main` in ascending UTF-8 order.
3. Copy the original `specs/<language>/<pkg>.md` to `spec/<pkg>.md`, recording its original language, and other spec languages to `spec/<pkg>.<tag>.md`. Flatten `skills/<language>/<id>/` and `playbooks/<language>/<id>/` to their native format 3 folders. Keep `applets/<id>/`, `README.md` and `LICENSE`. Preserve release file bytes and executable flags except for the rewritten manifest. Preserve package identity, version, description, license, repository, dependencies and top-level extensions.
4. Refuse an existing destination or one inside the source, unaccounted files, a `source` artifact or `sources/`, multiple language folders for a skill or playbook, an empty public list, path collisions or invalid output. Name every affected entry. Use ordinary directory permissions for the completed copy. Never overwrite a destination created during conversion or leave a partial destination, even on interruption. On Windows the guarantee covers a destination present at the last check before the copy is put in place; a file created after that check may be replaced.
5. Report the package, output path, public entries, removed artifact metadata and each old-to-new path mapping. Warn that embedded references need review, including in compiled code, and that republishing requires a new version. If the original `meta.yaml` contains YAML comments, warn once that the rewrite drops them and advise copying any needed comments from the source. Rewrite no embedded paths and run no release code.

### Requests and the Lock

#### environments-26

The package manager shall keep an environment at its root as `spex.yaml` and `spex.lock` at the root and the installed files, the generated skills, the install record and the placement record under `<root>/.spex/`, reading them at each use and writing them there, never staging, committing or ignoring the two files or a spec an install placed [[environments-41](#environments-41)] in a working folder's Git ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- `.spex/` holds a `.gitignore` of one line, `*`, written with the folder, so Git ignores the installed tree, and nothing under it is the reader's to edit;
- a project's environment is committed with its code by the reader, the specs an install places under `specs/packages/` with it [[environments-41](#environments-41)], so it follows the code's branches and history, and a working folder cloned with them holds its environment before Spex writes anything, `spex install` or a use materializing `.spex/` from the lock [[environments-7](#environments-7)];
- a project's environment is this device's alone while the code's `HEAD` lacks either file, read from the folder's Git at each use, so a file added but not committed counts as not committed, as does a folder that is no repository or has no commit;
- each use reads the current files at the supplied root, so a branch switch, a pull, a hand edit or the other host's write shows at the next use;
- an environment needs no pairing and no registration: either host finds it by the `spex.yaml` at its root.

#### environments-49

When the package manager writes an environment's `spex.yaml`, `spex.lock` or placement record, it shall write it as an ordinary file of its folder wherever the root stands, checking no permission of the root, the folder or the file ([DR-223](../decisions/223-windows-storage-checks-what-macos-checks.md)):

- a new file takes the folder's inherited permissions, with mode `0644` on POSIX;
- an existing file keeps its mode.

#### environments-2

The package manager shall read `spex.yaml` at the environment root [[environments-26](#environments-26)] as `{format: 2, language?, space?, registry?, packages}`, rejecting unknown fields and invalid values ([DR-266](../decisions/266-spec-package-format-3.md), [DR-273](../decisions/273-accounts-are-registry-accounts.md)):

- `language` is the preferred BCP 47 tag [[3]] for spec text. `registry` is the package origin [[environments-38](#environments-38)] and must be canonical.
- `space` may hold any value, as earlier versions wrote a Space's origin there. It is ignored, never written or required, and an edit of the file leaves it where it stands.
- `packages` maps each requested `<org>/<pkg>` to exactly one source from the table and an optional `alias` map. Each key of `alias` is a public `spec`, `skills/<id>` or `playbooks/<id>` path [[environments-1](#environments-1)] and its value an Agent Skills name [[1]] for placement [[environments-6](#environments-6)]. No request selects a subset of the release.
- A direct request fixes the source for all dependents. Other packages come from the registry. To alias a transitive dependency, request it directly with its source and alias. The environment root is the path root, including for development folders [[environments-59](#environments-59)].
- Identify the package and accepted forms for an invalid version or alias key. For a scalar request show a mapping with a `version` field, retaining the given requirement if valid [[environments-4](#environments-4)].

| Source | Fields | Meaning |
| --- | --- | --- |
| registry | `version` | a version requirement [[environments-4](#environments-4)] |
| path | `path` | a relative folder used in place inside the environment root. Both its path and its resolved destination must stay outside the root’s managed `.spex/` tree [[environments-26](#environments-26)], including on reuse of a lock [[environments-7](#environments-7)] |
| Git | `git`, `rev`, optional `path` | a repository at a branch, tag or commit with an optional relative folder confined to that repository |

#### environments-3

The package manager shall read and write an environment's exact resolution in `spex.lock` [[environments-26](#environments-26)] as `{format: 2, requests, packages}`, where `requests` is the lowercase hexadecimal SHA-256 of the resolved `spex.yaml` bytes and `packages` maps each `<org>/<pkg>` to exactly these fields ([DR-266](../decisions/266-spec-package-format-3.md)):

| Field | Content |
| --- | --- |
| `source` | `{registry, version, checksum}` with the canonical registry origin and archive SHA-256 [[environments-5](#environments-5)], `{git, commit, path?}` with the exact commit [[environments-13](#environments-13)], or `{path, version, dependencies}` with the live folder's relative path, version and dependency requirements |
| `required-by` | sorted distinct package names directly depending on it, empty if none |
| `main` | the release's public paths in manifest order [[environments-1](#environments-1)] |
| `files` | every release file, including support and translations, once as `{path, sha256, executable}` with a portable path, lowercase hexadecimal SHA-256 and boolean owner-execute flag, empty for a path source |

- Write packages by name and files by path in ascending byte order of their UTF-8 spellings. Read no partial resolution or other schema [[environments-80](#environments-80)].
- Installing a current lock preserves its bytes and resolves nothing [[environments-7](#environments-7)].

#### environments-80

When reading package inputs for use outside the converter [[environments-79](#environments-79)], the package manager shall apply the following boundary before modifying the environment ([DR-266](../decisions/266-spec-package-format-3.md)):

| Input | Outcome |
| --- | --- |
| Registry versions in another format | Skip them in resolution, default version selection and search. If an exact request names such a release or only incompatible versions otherwise fit, name the package and incompatible format and require a compatible release. Never reinterpret a published version. |
| Format 2 folder used directly, for export or for publication | Refuse the folder [[environments-1](#environments-1)]. Direct its author to convert it to a separate destination [[environments-79](#environments-79)], review the copy and replace the original folder or point the request at the copy. Republish at a new version. |
| Format 2 Git revision | Require a revision containing a migrated folder. |
| Format 2 built-in seed | When the host calls `seedBuiltinPackage(store, cacheDir, pkg)` with that release, refuse before writing to the store or cache and request a format 3 seed. For a current lock passed to `install` with that seed, treat it as unavailable and follow the registry fallback and omission rule [[environments-7](#environments-7)]. |
| Format 1 requests or any `select` field | Refuse use of the package requests without ignoring or dropping any selection. Registry selection for search and accounts needs no package requests [[environments-38](#environments-38)]. Without resolving versions or fetching metadata, direct the reader to review `main` in the chosen format 3 release's `meta.yaml` in the folder, at the Git revision or via the registry package page. For each request under review, compare any `select` with `main` before removing it and convert any obsolete alias keys to public paths. Require compatible sources and request format 2 [[environments-2](#environments-2)]. An environment that requests and locks no package needs no review and can be brought to format 2 as it stands [[environments-109](#environments-109)]. |
| Format 1 lock | Never install or edit requests against it. Only an explicit update with valid format 2 requests may replace it after a successful resolution [[environments-5](#environments-5)], or the conversion of an environment that requests and locks no package [[environments-109](#environments-109)]. Preserve it on failure to resolve. |
| Any other unsupported request or lock format | Refuse it by filename and format, preserving both files and the last installation. |
| Inspection [[environments-64](#environments-64)] or host startup with incompatible inputs | Apply these refusals to projects and to the IDE's global environment, including files it created. For the latter, direct the IDE to request review and an explicit library update. Return the file or package, the incompatible input and the required recovery to the caller. Do not use the old tree as a current installation, regenerate requests, upgrade the seed selection or rewrite the lock automatically. Neither inspection nor the preparation of an environment converts even one that requests and locks no package. A host asks for that conversion itself [[environments-109](#environments-109)]. |

#### environments-109

When a host or an explicit update asks to convert an environment that requests and locks no package while `spex.yaml` or `spex.lock` is in format 1 and neither is in a later format than 2, the package manager shall bring both files to format 2 together under the versions it read ([DR-266](../decisions/266-spec-package-format-3.md), [DR-111](../decisions/111-the-core-coordinates-as-git-does.md)):

- `spex.yaml` must exist and `spex.lock` may be absent. Each must be a file, not a link, in valid UTF-8 that parses as a mapping with an empty `packages` mapping and the number 1 or 2 as `format`. Once its format reads 2, `spex.yaml` must hold valid requests [[environments-2](#environments-2)]. Check nothing else in the lock, since none of it is kept.
- In `spex.yaml` replace only the format's value and keep every other byte, including comments, a byte-order mark and CRLF line ends. Write as `spex.lock` the lock those requests resolve to, which holds no package [[environments-3](#environments-3)].
- Write `spex.yaml` first. If `spex.lock` then cannot be written, restore the bytes of `spex.yaml` unless another writer changed it, and report the failure along with any failure to restore.
- Report which files were written. Where a file cannot be read, fail and change neither. Leave any other environment as written and report none, so that its use is refused as before [[environments-80](#environments-80)].

#### environments-4

When the package manager matches a version requirement, it shall accept exactly the three forms below and no other, ignoring build metadata and admitting a prerelease only where the requirement itself names a prerelease of the same `major.minor.patch` [[2]]:

| Form | Example | Satisfied by |
| --- | --- | --- |
| exact | `1.2.3` | that version only |
| caret | `^1.2.3` | that version up to the next major; for major zero, the next minor; for major and minor zero, the next patch |
| tilde | `~1.2.3` | that version up to the next minor |

### Resolution

#### environments-5

When asked to resolve an environment's requests, the package manager shall resolve the requested spec packages and everything they require at any depth into one solution — one format 3 release per package satisfying all version requirements [[environments-80](#environments-80)] — and write the lock [[environments-3](#environments-3)] ([DR-104](../decisions/104-spec-package-format-and-client-environments.md)):

- a cycle in the dependency graph is allowed and adds nothing;
- caret and tilde never pick a version its publisher yanked; an exact requirement, or installing from the lock, may; nothing picks a version the registry's operator suppressed;
- among solutions the package manager takes the highest, comparing the requested spec packages' versions first, then the rest, each in name order;
- Search without a default trial limit. Reuse conflicts between requirements, skip choices independent of the cause and periodically yield control during long searches, even with cached indexes. If a library caller supplies `maxSteps`, stop before exceeding that many candidate trials and report `bound` without writing a lock or claiming the requirements conflict.
- the environment's registry is asked as [[environments-12](#environments-12)] states, and each spec package resolved from it records it in its resolution, keeping instead the registry the lock records, by its canonical origin, where that names an origin and it resolves to the version and checksum recorded there ([DR-168](../decisions/168-independent-package-registry.md));
- Resolve a path source from its folder and a Git source from its resolved commit [[environments-13](#environments-13)]. Require a valid release of the requested name [[environments-1](#environments-1)], respecting direct source choices for dependencies [[environments-2](#environments-2)]. On rejection of an invalid release, retain its individual issues alongside the combined cause.
- For a package required only as a dependency, an index refusal of `404 not_found` [[environments-89](#environments-89)] rules out releases requiring it. Continue within the requests. On success report each otherwise eligible higher release skipped for this reason once, with the dependency, requirement and original registry answer. For an indirect dependency identify the higher release that would otherwise satisfy the selected parents, and the release that requires the unavailable package.
- All other index failures, including any failure for a directly requested package, and failed reads of chosen releases stop resolution [[environments-12](#environments-12)] without changing the lock. For a dependency index returning `403 forbidden` [[environments-89](#environments-89)], return the denial with the dependency and each requiring release and requirement, even if a lower release would avoid that dependency.
- When no solution exists, refuse before installing or running anything. Report the conflicting version requirements and any package for which only incompatible releases matched on another branch [[environments-80](#environments-80)]. For an unavailable dependency return the registry's answer naming it. Retain each distinct requiring release's name, version and requirement, including folder releases, alternatives ruled out by the conflict and other required branches that independently exclude the selected version. For an indirect requirement retain the chain from a direct request.
- When one registry requirement has no eligible match, include the format 3 versions and their yank and suppression status from the index used to resolve it [[environments-12](#environments-12)], keeping the distinct refusal for incompatible matches [[environments-80](#environments-80)]. Identify an individually unmet direct request even when a requiring release was resolved first.
- the lock is written only while `spex.yaml` still holds the bytes resolved and `spex.lock` the bytes read before resolving, each checked at the instant of the write; a resolution overtaken meanwhile writes nothing, the caller receives a conflict naming the changed file and can retry ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md));
- a resolution that fails, or finds no solution, once either file no longer holds the bytes it read is overtaken in the same way, leaving the current files untouched.

#### environments-6

When resolution finds a solution [[environments-5](#environments-5)], the package manager shall derive placements for every package, direct or transitive, from its `main` [[environments-1](#environments-1)] and the environment's requests [[environments-2](#environments-2)] before committing a new lock ([DR-266](../decisions/266-spec-package-format-3.md)):

| Entry | Placement identity |
| --- | --- |
| `spec` | the unchanged project basename [[environments-41](#environments-41)], or in the global environment the generated skill [[environments-8](#environments-8)] named `<org>-<pkg>`, shortened to `<pkg>` if over 64 characters |
| `skills/<id>` | the skill under `<id>` |
| `playbooks/<id>` | the playbook and its generated launcher under the same `<id>`, retaining its native id for module lookup |
| `applets/<id>` | the installed or live folder identified to the host by package name and entry path together |

- A skill alias renames the placed skill. A playbook alias renames both the exported playbook and its launcher. A `spec` alias applies only to the global spec skill. No alias changes a native id or project spec path.
- Refuse an alias for an absent or ineligible entry, naming the package and path. For an alias outside `main`, include the chosen release's eligible alias paths. Refuse a collision of exported skill names with the placed name and every providing package and path. Distinguish both from version conflicts without selecting a different version.
- An entry outside `main` is installed with the rest and has no placement, public module or applet listing. The host's engine changes no placement decision [[environments-8](#environments-8)].

#### environments-82

When placing a release [[environments-8](#environments-8)], the package manager shall choose text from the installed or live files [[environments-1](#environments-1)] using the environment preference [[environments-2](#environments-2)] as follows ([DR-266](../decisions/266-spec-package-format-3.md)):

- For a spec use the sibling whose entire language tag matches the preference case-insensitively, otherwise the untagged original, including when no preference is given. Return the tag as spelled in the chosen filename or `original` to the calling host in the package's placement result. If the preference matches neither a translation nor the original's declared language, also return the unmet preference and the sorted tags of the original and translations, omitting an untagged original.
- For a native entry retain the entire folder. An agent reads `SKILL.md` with its native front matter and any placement name rewrite [[environments-8](#environments-8)]. Keep translated companions unchanged. Infer no runnable module or applet entry from a language suffix.

#### environments-84

When a host asks for runnable playbooks or public applets, the library shall identify only present entries provided by the current installation or live path source [[environments-6](#environments-6)] [[environments-64](#environments-64)]:

- Refuse incompatible inputs [[environments-80](#environments-80)] and report a stale lock [[environments-7](#environments-7)] with a distinct error carrying its reasons and requiring resolution.
- Return a playbook by exported name with its package, native id and registry module under `playbooks/<id>/`, taking the first present of `<id>.playbook/<id>.registry.js`, `<id>.playbook/<id>.registry.mjs`, `<id>.registry.mjs` and `<id>.registry.js`. If only source is present, return no runnable location and report the missing module by package and native id. Never compile or import a module to discover it.
- Where the lock provides a playbook of a package whose files are missing, return no runnable location and report the missing module by package and native id.
- Take each playbook a project's session launches from the project's environment where its lock provides one of that name, missing files included, and only otherwise from the global environment [[environments-8](#environments-8)].
- Return an applet's folder and regular `index.html` by package and path [[environments-1](#environments-1)]. Never substitute an entry from a different package with the same id.

#### environments-91

When a host asks the library to prepare installed playbooks or link live ones, the library shall apply the same input and stale-lock refusals as lookup [[environments-84](#environments-84)] before calling the host's engine.

### Installing

#### environments-7

When asked to install an environment, the package manager shall atomically install every locked file at its release path under `<root>/.spex/packages/<org>/<pkg>/` as a copy from the store under the home ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-251](../decisions/251-installs-copy-from-the-store.md)):

- the store is a cache of verified bytes [[environments-72](#environments-72)]: it keeps each distinct file once under `store/<sha256>`, written once and read-only, and keeps a file while a lock of an environment the home knows [[environments-26](#environments-26)] selects it; an install fetches only the locked files the store lacks, a file's former copy under `store/x/<sha256>`, where an earlier release kept an executable file's bytes, taken first as the stored file where the store lacks it and the copy matches its digest, and copies each selected file out of the store, verified again [[environments-72](#environments-72)], as an ordinary writable file of mode `0755` where the lock marks it executable and `0644` otherwise, sharing nothing with the store or another environment, so a file leaving the store, or an edit in one environment, breaks no other installed tree; `cache/` holds fetched archives and metadata and may be deleted at any time;
- Fetch a registry package only from its locked registry or one trusted in its place [[environments-70](#environments-70)], at the locked version and checksum, with that registry's credential or anonymously [[environments-68](#environments-68)]. A missing address or unavailable release refuses the install except for the built-in package ([DR-168](../decisions/168-independent-package-registry.md)).
- For the registry package `sublang/playbooks`, try the device's compatible seed [[environments-80](#environments-80)] first. Require the locked version and every locked file digest, ignoring the seed archive's checksum. If no seed matches, try the registry. If neither serves it, report the package as not installed and install the rest ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).
- Fetch the archive or raw files from the registry [[environments-12](#environments-12)] or take them from the locked Git commit. Verify the bytes [[environments-72](#environments-72)] and the complete release [[environments-1](#environments-1)] against the locked package, inventory and public paths [[environments-3](#environments-3)] before replacement. Run no release code.
- Before accepting a current lock or replacing installed files, check the requests and each verified release's dependencies against the locked packages [[environments-3](#environments-3)], using the locked dependencies for a path source. Require every referenced package at a version satisfying each requirement [[environments-4](#environments-4)] and the corresponding `required-by` entries. On disagreement identify the package, the requirement and its source, leaving the lock, installed files and placements intact. Check without resolving again.
- a path source stays where its path resolves [[environments-2](#environments-2)], with no package copy under `.spex/packages/`. Each working folder uses its own source. In the global records repository, each device uses the copy its clone syncs. Placement copies the provided skills from that source [[environments-8](#environments-8)]. A device lacking the folder reports it missing, and the environment stays otherwise installed;
- the new installed files are complete, prepared privately, before they replace the old ones; a failure before that replacement commits leaves the last files in place and reports its cause;
- removing a staged, obsolete or installed tree, a clone's former tree, or a file from the store, removes the read-only files it holds on every platform, Windows included, where a read-only file is made writable before it is removed, and follows no link: a link or Windows junction it holds, a playbook artifact's engine links among them, is removed itself, what it points to left as it stands; a staged tree's removal failing after a failed install records a diagnostic, the install's own cause reported;
- the replacement commits when the complete new tree stands at `.spex/packages/`; removing the obsolete tree afterward, its install record read or not, is garbage collection, whose failure leaves the new files installed, does not prevent their placement, and records a diagnostic naming the retained tree and cause;
- the install record holds `format: 3` and identifies the source, `main` and files of each installed package [[environments-3](#environments-3)]. A record in an earlier format cannot establish a current install [[environments-64](#environments-64)]. The next successful install replaces that tree whole.
- Serialize each installed-tree swap and each placement under `.spex/packages.lock`, recording host, process id and creation time. After one second waiting, throw `InstalledTreeBusyError` with code `installed_tree_busy` and the installed tree's path in `file`. Reclaim a dead local writer or an unheld lock naming this process immediately. Otherwise allow ten minutes from last modification for an identified writer and thirty seconds for an incomplete record. Never reclaim this process's active lock. Remove only an unchanged stale lock on takeover and only the writer's own lock on release.
- the replacement happens only while the root stands, the environment's `spex.lock` [[environments-26](#environments-26)] still holds the bytes installed, and the lock still matches `spex.yaml` and its path sources, checked at the instant before the swap; an install overtaken meanwhile publishes nothing, the last files staying, the caller receives a conflict identifying the changed file, and a root gone meanwhile is never made again ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md));
- the placements of an install are written only while the lock and the installed files still stand as it left them, so no placement mixes two locks; where either changed after the swap, the placements standing are not rewritten, the swapped-in files stay, and the install is overtaken as above;
- concurrent installs in one environment preserve the winning package tree and its placements, including the records of which skills Spex placed [[environments-78](#environments-78)]. An install overtaken at either step reports the changed file or folder;
- a stale lock — its `requests` digest no longer matching `spex.yaml`, or a present path source no longer matching the locked package, version, dependencies or `main`, or lacking an entry named there — installs and places nothing new: the last files stay, and the package manager reports that resolving again is needed.

#### environments-70

When an install runs from an environment's lock, the package manager shall ask about each spec package the lock records from a registry only that registry, by its canonical origin, or an origin its host explicitly trusts in that registry's place, and never another service, the environment's own registry and Space and every registry and Space the home is signed in to among them, even where that registry refuses the release ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md), [DR-168](../decisions/168-independent-package-registry.md)).

#### environments-72

When an install runs from an environment's lock, the package manager shall install no file whose bytes differ from the SHA-256 the lock records for it [[environments-3](#environments-3)] ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-251](../decisions/251-installs-copy-from-the-store.md)):

- it never stores, under a file's SHA-256, bytes that differ from it: a file whose fetched bytes differ fails the install, which names the file and installs nothing;
- a stored file whose bytes no longer match its SHA-256 when the install copies it is removed from the store, and the install fails naming the file and installs nothing, for the next install to fetch it again;
- the rule covers the files the package manager copies out of the store into the tree it installs; a host's preparation of that tree for its engine before it is installed, which may add files and replace a playbook's module with one bundled again for that engine ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)), is the host's own and outside the rule.

### Placement

#### environments-8

When an environment is installed, the package manager shall place the skills, playbooks and specs its releases provide [[environments-6](#environments-6)], so that each installation of the same project lock provides the same tools ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

| Placed | Where |
| --- | --- |
| each provided skill, copied with its `name` rewritten, as a YAML string, where aliased [[1]] | `<root>/.spex/skills/<name>/`, then, for a project, into the agent folders of its root, listed in that folder's `.git/info/exclude` so Git ignores them |
| a generated skill per provided playbook, under the playbook's id or alias, that runs the playbook in the working folder of the session and names the exact spec package and version it came from | `<root>/.spex/skills/<name>/`, then Claude Code's agent folders of the places each selected skill goes [[environments-16](#environments-16)] |
| the provided spec, in a project's environment | `specs/packages/<pkg>.md` under a root holding `specs/`, derived from the release's file, and nowhere under one holding none [[environments-41](#environments-41)] |
| the provided spec, in the global environment, whose root holds no `specs/`, as a generated skill under its placement name [[environments-6](#environments-6)] that holds the spec file in its chosen language copied byte for byte as `<pkg>.md` and names the spec package's org, name, version and description | the places each selected skill goes |
| the global skills | your agents' user-level folders on this device as well, so they reach every session run here |

- the agent folders are the folders where each agent Spex drives reads project-level and user-level skills, as the package manager's agent table states them [[environments-16](#environments-16)];
- a placed skill, playbook or spec is bound to the environment whose lock placed it: it runs or holds that environment's installed files, or a path source's files where its path resolves for that environment [[environments-2](#environments-2)], never another environment's copy of the same name;
- when a project and the global environment place one skill name, both keep it, one in the project's agent folder and one in the agent's user-level folder;
- a placement leaves nothing it did not write: a folder the agent table names holds only the placed skills of that environment beside the reader's own folders [[environments-76](#environments-76)];
- where the reader's own folder [[environments-76](#environments-76)] stands in an agent folder under a placed name, that skill is left out of that agent folder alone, and a provided artifact whose files the placement does not find, as a path source the working folder lacks [[environments-7](#environments-7)], is placed nowhere.

#### environments-92

When placement [[environments-8](#environments-8)] succeeds, the package manager shall report to its caller:

- each skill copy written or removed, by its placed name and the agent folders that address it [[environments-16](#environments-16)], excluding matching copies, absent folders and the reader's own skills [[environments-76](#environments-76)];
- the paths of project spec copies it wrote and whether it changed any files, including the placement records [[environments-41](#environments-41)] [[environments-78](#environments-78)], Git exclusions [[environments-26](#environments-26)] and line-ending rules [[environments-44](#environments-44)];
- each link leading out of the project that kept a skill from being placed or removed in an agent folder, or a line-ending rule from being added, by its path relative to the root [[environments-99](#environments-99)];
- for a blocked spec, the blocking path relative to the root (including `specs/packages` itself), whether it is a link leading out of the project [[environments-99](#environments-99)], and the package claiming that path, if any [[environments-41](#environments-41)].

#### environments-76

When the package manager changes the skills it places in an agent folder, by a placement of an environment's skills [[environments-8](#environments-8)] or the removal of those it placed, it shall change and remove no skill folder the reader put there, whatever its name, even one the reader put in place of a placed skill or while a placement was under way, including an unmarked folder named in a legacy placement manifest [[environments-78](#environments-78)] ([DR-124](../decisions/124-skills-reach-every-agent.md), [DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

#### environments-99

When an environment is installed or its placed skills are removed, the package manager shall write, replace and remove only what the environment holds in its root and its agent folders, whatever records and links stood there before, since a clone can carry ones no install wrote ([DR-124](../decisions/124-skills-reach-every-agent.md), [DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

- a name in an agent folder's `.spex-exports.json` [[environments-78](#environments-78)] counts only where it is an Agent Skills name [[1]], so it names a folder directly in that agent folder and never a path;
- an entry of the placement record counts only where its path is the one its package's spec is placed at [[environments-41](#environments-41)], and a record holding any other entry counts as no record;
- where `<root>/.spex` is a link, whatever it leads to, the install fails naming it before it writes or removes anything under it, saying to replace it with a folder or remove it;
- where anything but a folder or a link stands at `<root>/.spex`, or anything but a file at the lock `.spex/packages.lock`, an install that meets it fails leaving it as it is;
- where anything but a file or a link stands at `.spex/.gitignore`, an agent folder's `.spex-exports.json`, the placement record, the root's `.gitattributes` or the work tree's `info/exclude`, an install that meets it fails leaving it as it is, for `.spex-exports.json` before it places a skill in that folder;
- a link at the placement record or `info/exclude` that leads to itself, under a file or to a folder or other entry that is no file fails an install in the same way, as does one at `.gitattributes` leading below the root that leads there or into a missing folder;
- the library's error for such an entry in the place of that folder or of one of these files, a link at `.spex` itself apart, is, or carries as its cause, one with the fields and code of a failed file write [[storage-73](storage.md#storage-73)], saying for `.spex` that a folder belongs there;
- where an install replaces the installed files, a link at `.spex/packages` is itself replaced, what it points to left as it stands;
- where an agent folder of the project, `specs/packages/` or the root's `.gitattributes` is, or lies beyond, a link leading to any place but one below the root, what stands there stays as it is: no skill is placed or removed there, no spec is placed or removed there [[environments-41](#environments-41)] and no line-ending rule is added [[environments-44](#environments-44)], while the rest of the install goes on. A broken link at `specs/packages` itself, one leading to itself included, fails placement instead [[environments-97](#environments-97)];
- a broken link's text is followed one name at a time, so a `..` after another link leaves the folder that link leads to. On Windows a broken link whose text, read by its names alone, leads outside the root counts as leading outside too;
- a link leading to a place below the root is followed there, and one in the user's home is followed to a user-level agent folder [[environments-16](#environments-16)] wherever it leads;
- a link at `.spex/.gitignore` or at an agent folder's `.spex-exports.json` is itself replaced or removed, what it points to left as it stands.

#### environments-103

When the package manager writes or removes the entries it keeps in a working folder's `.git/info/exclude` [[environments-8](#environments-8)], it shall keep every line of the reader's in that file, in its order ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

- its own entries stand between an opening and a closing marker line, both also its own, with nothing of the reader's between them;
- where the closing marker is missing, only these lines after the opening one are its own: an entry it is about to write, and, up to the last line naming an agent folder's `.spex-exports.json` or a staging folder, a line naming that file, a staging folder or a folder directly in an agent folder [[environments-16](#environments-16)].

#### environments-104

When an install, or a preparation of an environment for a host's engine, is about to have that engine link the playbook folders of path sources, the package manager shall list the compiler's history under those sources in the `.git/info/exclude` of the working folder holding them [[environments-103](#environments-103)], so that Git ignores exactly what a release omits of it [[environments-1](#environments-1)] ([DR-269](../decisions/269-a-release-holds-nothing-of-the-compiling-machine.md)):

- for each such path source, at `<source>` below the working folder, the entries, anchored at that folder, are `/<source>/playbooks/*/**/.slc/` and `/<source>/playbooks/*/**/.slc-verify/`, with `\`, `*`, `?` and `[` in `<source>` escaped by a backslash, and placed for a working folder below its work tree's top as that folder's other entries are [[environments-106](#environments-106)];
- the entries stand in a block of their own, apart from the engine links' entry `**/playbooks/*/node_modules/`, so that a write of either block leaves the other;
- a failure to write them is logged, and the folders are linked all the same.

#### environments-106

Where a working folder lies below the top of its Git work tree, the package manager shall write the entries it keeps for that folder in the work tree's `.git/info/exclude` [[environments-8](#environments-8)] [[environments-104](#environments-104)] so that they match under that folder alone ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

- an entry anchored at the folder stands under the folder's path below the top, with `\`, `*`, `?` and `[` in that path escaped by a backslash;
- the folder's entries stand in blocks of its own, their marker lines naming that path as it is spelled, so that another folder of the work tree keeps its blocks;
- where a block's closing marker is missing, a line under the unescaped path, as an earlier version wrote it, is the package manager's own as one under the escaped path is [[environments-103](#environments-103)].

#### environments-107

While the `.git` file of a work tree, or the `commondir` file of the Git folder it names, stands and cannot be read, when the package manager is about to write or remove the entries of placed skills in that work tree's `info/exclude` [[environments-8](#environments-8)], it shall fail the placement or removal naming that file by its path from the working folder.

#### environments-41

When an install runs in a project's environment, the package manager shall place each provided spec as `specs/packages/<pkg>.md` under a root holding `specs/` — one comment line `<!-- Placed by Spex from <org>/<pkg> <version>; an edit makes this file yours. -->`, a blank line, then the release's spec file in its chosen language, written with LF line endings, with its citations rewritten for the tree — recording in the placement record, `<root>/.spex/placed.json` beside the install record, the path written, the release's `<org>/<pkg>` and version and the written bytes' SHA-256, and leave the file the reader's to commit with the code [[environments-26](#environments-26)] ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

- an address `spex:<org>/<pkg>#<id>` [[environments-42](#environments-42)] whose package's spec stands in this `specs/` becomes the relative link to that file's anchor; one whose package's spec does not is removed with its brackets, the phrase it annotated kept, and the install reports each such package with the count of links waiting for it; a same-file citation and a relative link to `meta.md` stay; the placed files are derived again whenever the set of placed specs changes, so a package added later makes its links appear;
- the file at that path is this package's copy where its marker line names this package, and also where the placement record names this package for it and its marker line names no other selected package whose release provides this spec; a file of that basename elsewhere under `specs/` whose marker line names this package neither stands nor blocks; a folder or a link at that path, a file where that path needs a folder, or a link leading out of the project on the way to that path [[environments-99](#environments-99)], is no copy and blocks the placement, and a folder or a link elsewhere under `specs/` neither stands nor blocks;
- a file at that path whose bytes equal the derivation is recorded as this package's copy with or without an earlier record, so a fresh clone installs to no diff; one whose bytes equal the hash the placement record last recorded for this package there is rewritten by the derivation; any other that is this package's copy is edited and stands [[environments-57](#environments-57)], its entry in the placement record kept as it was and none made where it has none, reported edited, with the release's version reported waiting under `.spex/` where its marker line, if that names this package, else the record, names another version;
- a file at a path the placement record names that is still the copy of the package named there, where that package is no longer selected or its release no longer provides the spec, leaves while its bytes equal the hash recorded, and otherwise stands [[environments-57](#environments-57)], reported edited, its entry going from the placement record; an entry whose path no longer holds that package's copy goes, no edit reported for it;
- a file at that path that is not this package's copy, or a file of that basename elsewhere under `specs/` whose marker line does not name this package, blocks the placement, judged once the copies leaving in this install have left, the package reported blocked and nothing else, naming the file, and this package's copy standing at the path is then neither rewritten nor removed and keeps its entry in the placement record as it was; of the selected packages whose releases provide a `<pkg>` spec, where no copy of theirs stands there, the first by `<org>` is placed and each other reported blocked, and where one's copy stands there and no such file blocks it the standing copy's rule decides [[environments-55](#environments-55)];
- a root holding no `specs/` places no spec, reported naming `spex scaffold`;
- `specs/` holds no address: a placed file's links are relative or absent, as the project's own files' are.

#### environments-97

When a broken symbolic link at `specs/packages` prevents creating the folder needed to place a project spec [[environments-41](#environments-41)], the package manager shall fail placement and leave the link intact.

#### environments-55

While a package's copy stands at `specs/packages/<pkg>.md` [[environments-41](#environments-41)], with that package still selected, its release still providing the spec and no file blocking its placement [[environments-41](#environments-41)], when an install runs in a project's environment, the package manager shall leave that copy in place as that package's and report exactly the other selected packages whose releases provide a `<pkg>` spec as blocked at that path ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

#### environments-57

While the bytes of a file at `specs/packages/<pkg>.md` do not match the derivation this install would place there and its SHA-256 does not match the hash last saved for that path in the placement record [[environments-41](#environments-41)], when an install runs in the project's environment, the package manager shall leave the file in place and unchanged, whether or not the lock includes the package, its release provides the spec, or a placement record exists ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

#### environments-67

While the placement record, a file at a path a provided spec takes, a selected package whose files are not here would take [[environments-8](#environments-8)] or the placement record names, a file of a provided spec's basename under `specs/`, or `specs/` or a folder under it searched for one [[environments-41](#environments-41)] stands and cannot be read, when an install runs in the project's environment under a root holding `specs/`, the package manager shall fail the install naming such a file or folder, placing and reporting no spec whatever else is required of an install [[environments-41](#environments-41)] [[environments-55](#environments-55)], before it writes or removes any placed spec or the placement record, so the next install that can read it places as though the failed one had not run ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

#### environments-42

When the library builds a release's `spec/<pkg>.md` from a project's spec file [[cli-23](cli.md#cli-23)], it shall write the file with LF line endings and each citation rewritten for the release, where an address `spex:<org>/<pkg>#<id>` cites another release's spec item and stands only inside a release — `spex-packages/`, the registry, `.spex/` ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

- Omit a leading UTF-8 byte order mark and each leading placement marker [[environments-41](#environments-41)] with its separating blank line from the release copy.
- An enclosed link in a release is an item citation if its label has the form `<pkg>-<N>`, with a lowercase kebab-case package name and a positive integer. Preserve same-file section links with other labels, such as `[[Verification](#verification)]`, as written.
- a relative citation into the same file becomes a same-file citation, `[[<id>](#<id>)]`;
- a relative citation whose target file is `<pkg>.md` of exactly one package under development with `spec/<pkg>.md` under `spex-packages/`, or the placed spec of a package installed by this environment by the placement record [[environments-41](#environments-41)], becomes `[[<id>](spex:<org>/<pkg>#<id>)]`, that package's; one `<pkg>.md` two packages under development claim is removed as below, the warning naming both;
- For a citation rewritten to a package address, warn with the citing item and target if the placed or development spec is available and lacks the cited item. Keep the address without fetching the package or adding a dependency. The link waits for placement of the cited spec [[environments-41](#environments-41)].
- a relative citation whose target is a spec of no package is removed with its brackets, the phrase kept, and reported as a warning naming the citing item and the target;
- a relative citation whose target is `meta.md` at the specs root is kept, written as the link from `specs/packages/`, where the placed spec stands [[environments-41](#environments-41)], since the scaffold puts that file in every tree;
- a decision record's link keeps its text and loses its link, reported as a warning naming the citing item and the record;
- nothing else in the file changes, and the project's own file is not written.

#### environments-44

When an install runs in a project's environment, the package manager shall keep `spex.yaml`, `spex.lock` and `specs/packages/*.md` at LF line endings on every checkout by appending to the root's `.gitattributes` each of the lines `spex.yaml text eol=lf`, `spex.lock text eol=lf` and `specs/packages/*.md text eol=lf` it lacks, the rest of the file kept and the file left the reader's to commit [[environments-26](#environments-26)] ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

- a checkout whose Git converts line endings — Git for Windows by default — then holds the bytes the lock's `requests` digest [[environments-3](#environments-3)] and the placement record [[environments-41](#environments-41)] were taken over, so a fresh clone installs to no diff;
- a `.gitattributes` that is a link leading out of the project takes none [[environments-99](#environments-99)];
- the global environment, whose spex repository carries its own rules, writes none.

### Authoring and Publishing

#### environments-94

When validating a release for initial export, export refresh [[cli-23](cli.md#cli-23)], preview or publication [[environments-59](#environments-59)], the package manager shall enforce spec authoring validity in every original and translation before writing or uploading:

- Check each spec's title and sections with the localized headings accepted by the linter [[lint-5](lint.md#lint-5)], in addition to release item identity and citation forms [[environments-1](#environments-1)].
- For an item citation [[environments-42](#environments-42)] pointing to the same file or a release address naming this package, require an item defined in that file. Refuse a missing item by file and id.

#### environments-95

When validating a release for preview or upload [[environments-59](#environments-59)], the package manager shall require YAML 1.2 core tags throughout `meta.yaml` and skill front matter, including extension values, identifying the file and offending tag on refusal.

#### environments-96

When validating a release for preview or upload [[environments-59](#environments-59)], the package manager shall limit the release version to 256 ASCII bytes, reporting that limit separately from version syntax [[environments-4](#environments-4)].

#### environments-59

When given a package name for preview or publication, the package manager shall capture the named release from the environment's development folder and validate the bytes before upload ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- a publish names a spec package `<org>/<pkg>` and uploads the declared release files of its folder — the folder of the environment's path request for that name where it has one, else `spex-packages/<org>/<pkg>/` — only, after the same checks the library makes on a release [[environments-1](#environments-1)], to the selected registry [[environments-38](#environments-38)] as the account holding a registry-scoped grant at that unchanged origin [[environments-68](#environments-68)] ([DR-127](../decisions/127-a-home-signed-in-to-several-instances.md)); a folder whose manifest names another spec package is refused naming both [[environments-74](#environments-74)];
- publication may explicitly supply an org and a nonempty trimmed single-line license for a release snapshot, its preview naming both; the snapshot changes only its captured `meta.yaml`, leaving the source package, its folder, environment requests and lock unchanged;
- a publication uploads only the release bytes it captured and validated [[environments-93](#environments-93)]; a preview returns the archive checksum, uploads nothing and writes no source or environment file;
- a manifest without a `description` or a `license` after any explicit publication fields, which the registry requires, is refused naming each missing field before any upload, its preview included;
- a root may hold any number of spec packages under development, two orgs' packages of one name apart.

#### environments-83

When uploading a validated snapshot [[environments-59](#environments-59)], the package manager shall send one `PUT /api/v1/packages/<org>/<pkg>/<version>` at the chosen registry [[environments-38](#environments-38)] with type `application/gzip` and the captured tar archive rooted at `<pkg>/`, accepting only a `201` JSON receipt matching `org`, `name`, `version` and archive `checksum` [[environments-12](#environments-12)] and reporting refusals to the caller [[environments-89](#environments-89)].

#### environments-74

When the package manager is given a spec package name `<org>/<pkg>` for publication, `<org>` being the org that publication explicitly supplies where it supplies one [[environments-59](#environments-59)], the package manager shall upload no release whose manifest names another spec package, whatever the folder's `meta.yaml` names as the publication begins or comes to name while it runs ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).

#### environments-93

When a publication of a package's folder [[environments-59](#environments-59)] runs, the package manager shall upload only the release it checked, each file holding the bytes its capture read from that folder, but for the org and license a publication supplies [[environments-101](#environments-101)], and shall upload nothing where a file its capture had read holds other bytes or is gone when the capture, having read them all, reads that file again ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).

#### environments-101

Where a publication explicitly supplies an org and license [[environments-59](#environments-59)], the package manager shall change nothing in the uploaded `meta.yaml` but the text of each such value, and upload nothing where that cannot be done with the manifest then reading as captured but for them:

- a value the file holds otherwise is replaced by the supplied one written as a JSON string, and one it already holds stays as written;
- a field it lacks is added as a line of the field's key, `: ` and the value so written, indented as the mapping's first key and ending in the file's first line ending, right before that key's indent where nothing but a byte-order mark precedes that indent on its line, the org's line before the license's.

#### environments-47

When a publication or its preview is requested, the package manager shall establish the org's publishing status before offering a checked preview or uploading, using the selected registry's current authorized namespaces [[environments-27](#environments-27)] and its registry grant [[environments-38](#environments-38)] ([DR-200](../decisions/200-publishing-names-need-registry-authority.md)):

| Registry grant and answer | Outcome |
| --- | --- |
| signed in, the publication's org is a listed `name` | checked preview reports `orgVerified: true`; an upload proceeds to the registry's final authorization |
| signed in, the org is absent, including a valid empty list | refuse with `<origin>/account/orgs?scope=registry` as the claim destination, uploading nothing ([DR-200](../decisions/200-publishing-names-need-registry-authority.md)) |
| signed in, the registry rejects an expired or revoked grant | refuse with the existing sign-in failure and grant-refusal handling [[environments-89](#environments-89)], uploading nothing |
| signed in, authorization cannot be read or is malformed | refuse as unable to check, never as an empty authorization list, uploading nothing |
| signed out, preview requested | validate the local release [[environments-59](#environments-59)] and report `orgVerified: false`, uploading nothing |
| signed out, upload requested | refuse as needing registry sign-in, uploading nothing |

- Every signed-in preview and upload reads authorization afresh, so a prior successful preview grants no right to a later upload.
- A namespace's `path` or provider name grants no permission to an org absent from the listed `name` values.

#### environments-27

While the home holds the selected registry credential, when the package manager asks the registry for the orgs its account may publish to, it shall send one `GET /api/v1/account/orgs` to that registry presenting its registry-purpose app token [[environments-68](#environments-68)], and take a `200` whose `orgs` lists each org's `name`, its provider namespace `path`, the account's `role` and optional identity `provider`, sorted by name, as the answer ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md), [DR-200](../decisions/200-publishing-names-need-registry-authority.md)):

- the library’s org lookup defaults to a two-second timeout, accepts a caller-supplied timeout, and returns no answer on failure or timeout, distinct from an empty list returned by the registry;
- publishing-rights checks [[environments-47](#environments-47)] wait up to thirty seconds and refuse with a readable error when the registry grant is missing or the registry gives no valid answer, preserving a valid empty `orgs` list as a successful empty answer.

### Sources

#### environments-12

When reading package metadata or files from the registry, the package manager shall use the following `/api/v1` contract with the receiving registry's credential when held [[environments-68](#environments-68)] and otherwise anonymously ([DR-266](../decisions/266-spec-package-format-3.md)):

| Request | `200` answer |
| --- | --- |
| `GET /api/v1/packages/<org>/<pkg>` | `{org, name, versions}` for the requested package, with one entry per version. Each format 3 entry has `{version, format, checksum, dependencies, yanked, suppressed}`. |
| `GET /api/v1/packages/<org>/<pkg>/<version>` | For an available release, the index entry's fields plus `org`, `name`, `files` and `dist`. Each release file appears once as `{path, size, sha256, executable}`, where size counts bytes and the other fields have the lock's meanings [[environments-3](#environments-3)]. The inventory includes `meta.yaml` and all support and translation files. |
| `GET /api/v1/packages/<org>/<pkg>/<version>/download` | the published gzip-compressed tar archive rooted at `<pkg>/`. The version's `dist` is `{tarball, sha256}` with this origin-relative path and the archive checksum. Accept both a literal `+` and its percent-encoded spelling in a version with build metadata. |
| `GET /<org>/<pkg>/<version>/<path>` | the raw file bytes, with each path component encoded separately |

- The index lists yanked and suppressed versions. Unless suppressed, a yanked version keeps its files and download, with `yank_reason` when recorded. A suppressed version record has `org`, `name`, the index fields with `suppressed: true` and any recorded `suppress_reason`, without `files` or `dist`. On that `200` record, report the package and version as suppressed and stop before fetching content. A refusal to serve file or archive bytes uses `410 suppressed` [[environments-89](#environments-89)].
- Metadata is JSON. Each index entry must identify its version and integer format. Versions follow [[environments-1](#environments-1)], `checksum` is the lowercase hexadecimal SHA-256 of the compressed archive, `dependencies` maps package names to requirements [[environments-4](#environments-4)] or is `{}`, and `yanked` and `suppressed` are booleans. Ignore extra response fields. Skip incompatible entries by format [[environments-80](#environments-80)] before reading format-specific fields.
- Solve the graph from indexes alone [[environments-5](#environments-5)]. During resolution read version records only for the chosen releases. Obtain `main` from each release’s raw `meta.yaml` after checking its SHA-256 against the file inventory. Require the index, version and verified manifest to agree on identity, format and dependencies, the index and version on checksum and eligibility, and the manifest's public paths to exist in the inventory [[environments-1](#environments-1)]. No artifact catalog or duplicate declaration of `main` is needed.
- Installing a lock requires no index lookup. Fetch missing bytes from the recorded or explicitly trusted registry [[environments-70](#environments-70)] only for a matching version, checksum and file inventory, subject to the seed rule [[environments-7](#environments-7)]. Accept an archive only at its checksum and verify file digests whichever transport supplies them [[environments-72](#environments-72)].
- When rebuilding entirely from stored files, compare the locked inventory with the recorded registry's cached version record if it matches the locked release and checksum. Report disagreement before replacement without contacting the registry [[environments-7](#environments-7)]. Without such a record, check the staged release against the lock without requiring a fresh record.
- Report malformed or inconsistent answers, suppression or a failed file check before committing a resolution or installation. Distinguish bytes that differ from a matching version record from a disagreement between that record and the lock. Name any missing or inaccessible package. Git access grants no registry access. Keep the registry access secret current [[git-host-31](git-host.md#git-host-31)] and fail on an expired grant [[environments-89](#environments-89)].

#### environments-81

When asked to search, the package manager shall send `GET /api/v1/search?q=<encoded query>` without a limit to the selected registry [[environments-38](#environments-38)] with its credential when held [[environments-68](#environments-68)] and return the compatible public packages in registry order:

- Expect `200` and `{results: [{org, name, description}]}`. A nonempty query matches a case-insensitive substring of `<org>/<name>` or the latest active description. Empty or absent queries give no results. Private packages never appear, even for authorized readers.
- The description comes from the highest active stable version, falling back to the highest active prerelease, or is `null` if none is active. Active versions exclude yanked and suppressed releases.
- Expect at most 20 matches when no limit is sent, one entry per package.
- Fetch indexes only for the returned packages [[environments-12](#environments-12)]. List the name, description and active format 3 versions in descending semantic version order, dropping packages with no such version without fetching more matches [[environments-80](#environments-80)]. Fail on an unreadable answer or registry error [[environments-89](#environments-89)].

#### environments-89

When the registry refuses a package read [[environments-12](#environments-12)], search [[environments-81](#environments-81)] or publication [[environments-83](#environments-83)], the package manager shall report that request's failure to the caller with the HTTP status and JSON error `{error: {code, message, details?}}`, with a nonempty message and details only for a list of issues:

| Status and code | Meaning |
| --- | --- |
| `404 not_found` | Missing package, version or raw file, or publication to an unclaimed org. A private read without access gives the same answer. Authorized readers get the ordinary resource. |
| `410 suppressed` | Suppressed archive or raw file, with no release bytes |
| `401 unauthenticated`, `invalid_token`, `token_revoked` or `token_expired` | Missing required credential or failed authentication, checked before package lookup |
| `403 forbidden` or `reauth_required` | Denied operation or sign-in required again |
| `409 version_exists` | Already published, even for identical bytes or a yanked or suppressed release |
| `413 payload_too_large` | Upload exceeds the archive limit. For `the archive exceeds <n> bytes`, expose a positive safe integer `n` as `RegistryError.archiveLimitBytes`. Otherwise leave it absent. |
| `422 invalid_artifact` | Invalid publication, with every reported `{code, message, path?}` issue in `details` |
| `429 rate_limited`, `500 internal_error` or `502 provider_unavailable` | Throttling, registry failure or provider failure |

- Fail the operation except where resolution can continue after a `404 not_found` for a dependency index [[environments-5](#environments-5)]. Preserve that refusal in the report of a skipped release.
- A namespace-scoped credential failing its live check can receive `403 forbidden`, `403 reauth_required`, `429` or `502` on a private read. Do not treat these failures as absence.
- Only `invalid_token`, `token_revoked` and `reauth_required` invalidate a grant. Remove only the credential used for that origin and purpose [[git-host-31](git-host.md#git-host-31)] if still the stored pair [[storage-66](storage.md#storage-66)].
- Request an uncompressed publication reply with `Accept-Encoding: identity`. Read and validate a refusal even when the registry answers before consuming the upload. Do not repeat the publication [[environments-83](#environments-83)].
- Report an unexpected status, malformed envelope or mismatched code as a protocol failure with the status. Infer no package state or grant revocation from it.

#### environments-68

When the package manager calls a registry, it shall send each request only to the registry origin selected for that operation [[environments-38](#environments-38)] even on an anonymous redirect, with either no credential or only a registry-purpose credential issued by that origin, never a Space grant even at the same origin or a token from another origin ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)).

#### environments-13

When the package manager resolves or installs a Git source, it shall fetch the repository at the named `rev` with the credential the caller supplies for that repository, using this device's Git credentials where none is supplied, record the commit, read the manifest at the optional `path`, digest every release file after folder capture [[environments-1](#environments-1)] at resolution and install the locked files from that commit ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- a `rev` naming a branch or tag resolves to its commit at resolution and the lock holds the commit alone;
- where no credential is supplied, a public repository still installs and a private one reports Git's refusal;
- A repository is mirrored once under `cache/`, cloned beside its mirror and renamed into place, a fetch of the same process finding the mirror made meanwhile keeping that one; a clone so staged and left over, or a mirror without `HEAD` it replaces, is removed on every platform, Windows included, Git's read-only objects among its files, a staged clone's removal failing recording a diagnostic, the fetch's own outcome reported.
- On Windows, Git-source commands select Git's `core.longpaths=true` for that command only, so the mirror's pack and reference files remain usable below long cache roots without changing system, user or repository configuration ([DR-180](../decisions/180-windows-git-source-long-paths.md)).
- A Git-source archive disables ambient automatic line-ending conversion for that command only, so a device's checkout preference does not rewrite the release bytes ([DR-180](../decisions/180-windows-git-source-long-paths.md)).
- A commit's files exported under `cache/` are used again only while they are exactly those Git exports from the mirror for that commit. Where one was altered, added or removed, the commit is exported again and replaces them.

#### environments-45

When the package manager reads a Git source's files at resolution or install, it shall read them as the repository's own content and attributes alone determine them, with no line-ending conversion this device's Git is set to apply, so a lock resolved on one device installs on every other ([DR-104](../decisions/104-spec-package-format-and-client-environments.md)).

### Listing

#### environments-64

When inspecting an environment for a caller, the package manager shall derive its requests, exact locked sources and selected versions, placements, missing path sources, and lock staleness from the root as it currently stands [[environments-26](#environments-26)]:

- Incompatible requests or locks return the refusal for that input [[environments-80](#environments-80)] before any installed or placed state is inferred.
- For a stale lock due to an invalid path release, retain the folder and individual issues with the corresponding reason.
- Check current requests, locked path requirements and locally verifiable manifests from the installation or supplied store [[environments-7](#environments-7)]. Report a missing package, an unsatisfied requirement or a missing or incorrect `required-by` entry. Withhold installed status from the affected package and its direct and indirect dependents. Inspect without resolving again.
- a registry or Git package reads installed only when the current install record matches its locked source, files and `main` and each locked file exists [[environments-7](#environments-7)];
- a provided spec reads placed, edited with the release awaiting placement where known, blocked with the same path and competing package if any as on install [[environments-92](#environments-92)], pending placement or waiting for `specs/`, with the counts of links waiting for other packages [[environments-41](#environments-41)], and the language choice and any fallback [[environments-82](#environments-82)] only where the placed copy matches the current choice. The inspection fails naming the path where an install would [[environments-67](#environments-67)];
- report a copy that installation would create at an empty destination as pending, without a language or waiting links. Before the release is installed, use the lock's public `spec` entry to identify an absent copy, without inferring the contents of a committed file. Leave unavailable folder sources and an unavailable built-in to their own diagnostics;
- a read of a missing manifest or installed tree creates neither.

#### environments-65

When adding or removing a package request, the package manager shall edit the environment's `spex.yaml` [[environments-2](#environments-2)] under the revision it read, preserving other keys, their order and comments, and refusing a changed file before replacing it ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)):

- Remove the request's own comments, including the comment block directly above its key at the same indentation.
- After removing the last request, write `packages: {}` on one line.

#### environments-38

The package manager shall select the package service by the canonical `registry` origin in `spex.yaml`, else `https://spex.sublang.ai`, using it for resolution, search, default publishing and account context, with credentials scoped to that registry [[environments-68](#environments-68)] for private reads, publishing and authorized namespaces ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)):

- new manifests explicitly name the public registry as `registry`; existing manifests without that field select it without being rewritten by a read;
- for search and account selection, accept a `spex.yaml` mapping in format 1 or 2 and validate only its `registry` setting. Refuse unreadable YAML, unknown formats and invalid registry addresses before contacting a service [[environments-80](#environments-80)];
- `space`, the instances `home.yaml` lists, account names and project keys select no registry or publishing namespace;
- exact installs ask only the lock's recorded registry, or one trusted in its place [[environments-70](#environments-70)], verifying the locked version, checksum and file digests without rewriting source origins;
- changing the registry choice preserves existing lock provenance, and package resolution retains exact source identity as [[environments-5](#environments-5)] states;
- a credential an earlier version stored for a Space is never promoted or copied to a registry [[git-host-31](git-host.md#git-host-31)];
- selecting a registry does not change the credential used to fetch a Git source: the package manager uses the credential its caller supplies for that repository or falls back to this device’s Git [[environments-13](#environments-13)].

#### environments-39

When a host discovers package services, the shared registry client shall read the public registry descriptor from `GET /api/v1/registry` as `{origin, display_name, providers}`, validating the canonical origin and the string list and presenting no credential ([DR-168](../decisions/168-independent-package-registry.md)).

## Internal Behavior

#### environments-16

The library shall keep the agent folder table that placements read [[environments-8](#environments-8)] as one data file naming, per agent Spex drives, the home folder that shows the device has it, whether playbook skills go there, and that agent's project-level folder relative to a working folder and user-level folder relative to the user's home as Cligent's published native-skill support states them [[5]] ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-124](../decisions/124-skills-reach-every-agent.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

| Agent | Home folder | Project-level | User-level | Playbook skills |
| --- | --- | --- | --- | --- |
| `claude` | `~/.claude` | `.claude/skills` | `~/.claude/skills` | yes |
| `codex` | `~/.codex` | `.agents/skills` | `~/.agents/skills` | no |
| `gemini` | `~/.gemini` | `.agents/skills` | `~/.agents/skills` | no |
| `kimi` | `~/.kimi-code` | `.agents/skills` | `~/.agents/skills` | no |
| `opencode` | `~/.config/opencode` or `~/.local/share/opencode` | `.agents/skills` | `~/.agents/skills` | no |

- create an agent folder only for skills placed there [[environments-8](#environments-8)]. Each project-level folder receives its skills whatever agents the device has. Two folders a link makes one are written once, taking playbook skills where either does;
- a user-level folder is written only where the home folder of an agent reading it exists on this device, so Spex never creates an agent's own home folder, and the global user-level placement runs only for the default home or one the shell names as the person's, never for a scratch home;
- the generated skill for a playbook is a `SKILL.md` whose `name` is a YAML string and whose `description`, within the Agent Skills limit of 1024 characters [[1]], says that it starts the playbook, naming its id and spec package, through Spex in the working folder and that it is not for an agent already playing a role in a playbook, and whose body tells the agent to run the playbook's command through Spex in the working folder, naming the spec package, version and playbook id, then tells an agent already inside a Spex session as a player of a playbook, given a role and a step, that the skill does not apply and to do that step, and nothing else;
- the generated skill for a spec is a `SKILL.md` whose `name` is a YAML string and whose `description`, within the Agent Skills limit of 1024 characters [[1]], names the spec package, its version and the manifest's `description` where it has one, and whose body names the org, name, version and that description and tells the agent the spec is the `<pkg>.md` beside it, and nothing else.

#### environments-30

When a placement mirrors a skill into an agent folder [[environments-8](#environments-8)], the package manager shall leave a folder whose files already match as it is and replace a changed one whole, renaming a complete copy staged beside the agent folder into place and restoring the replaced one where that rename fails, so a run reading the folder meanwhile never finds a skill half-written, a changed one being absent only between two renames ([DR-124](../decisions/124-skills-reach-every-agent.md)).

#### environments-78

When a placement writes a skill folder into an agent folder [[environments-8](#environments-8)], the package manager shall write in it, beside the skill's files, a file `.spex-placed` saying that Spex placed it, and take a folder there as one it placed only where that file stands in it and the agent folder's `.spex-exports.json` names it, so a folder the reader put where a skill was placed stays the reader's [[environments-76](#environments-76)] ([DR-124](../decisions/124-skills-reach-every-agent.md)):

- each placement records in `.spex-exports.json`, with `format: 2`, the names it wrote there. An empty list leaves no manifest, even if an earlier placement wrote an empty one;
- a placed folder whose other files the reader changed is still one it placed, written again whole [[environments-30](#environments-30)] where the skill is still placed there, and removed where it no longer is;
- a name in a `.spex-exports.json` of `format: 1` alone establishes no ownership. Leave an unmarked folder at that name in place on both placement and removal.

#### environments-18

The library shall supply in its public testing export an in-process HTTP registry backed by release folders that serves the same indexes, versions, raw files and downloads [[environments-12](#environments-12)], search [[environments-81](#environments-81)] and publication protocol [[environments-83](#environments-83)] used by the client, including the error responses [[environments-89](#environments-89)]:

- For search [[environments-81](#environments-81)], order matching packages by `org` then `name`, both in ascending UTF-8 byte order, before taking the first 20.
- Require publishing authority, reject a repeated version and keep a new archive only when its name and version match the request and it passes format and publication checks [[environments-1](#environments-1)] [[environments-59](#environments-59)].
- Support relays from several stand-in instances, mixed-format indexes, yank and suppression, private namespaces readable with authorized registry grants but absent from search, and delayed authorized org lists [[environments-27](#environments-27)] with `401` for absent or invalid grants.
- Allow tests to script errors for individual grants and malformed or inconsistent answers, including receipts.

## Verification

#### environments-19

When an integration suite reads release folders, it shall verify the following format 3 cases [[environments-1](#environments-1)]:

- Reject invalid UTF-8 in `meta.yaml` by file and encoding, but accept a correctly encoded U+FFFD in a description [[environments-1](#environments-1)].
- Read localized translated titles and sections beyond the linter's catalog, including French headings, and dangling same-file item citations in originals and translations without authoring checks, preserving all release bytes [[environments-1](#environments-1)].
- Read a same-file section link whose label differs in case from its anchor and verify its bytes are unchanged [[environments-1](#environments-1)] [[environments-42](#environments-42)].
- Replace an item ID in one translation and check the refusal lists the old ID as missing and the replacement as extra [[environments-1](#environments-1)].
- Check distinct causes for absent `meta.yaml`, missing or null `format`, quoted `"3"`, formats 1, 2 and 4, and missing or numeric `version: 1.0`. Check the spelling of the number and distinguish malformed, original and repeated translation tags, including case-only differences in an inventory [[environments-1](#environments-1)].
- Supply a spec filename in `main` and a dependency with `version` and `mode`. Check the allowed entry forms and the dependency's requirement without the wrapper [[environments-1](#environments-1)].
- Accept a tool-only release, a playbook with only its matching source, one with only a recognized registry module and a release with all kinds, a translated spec, supporting entries omitted from `main`, native skill metadata and an applet sharing a skill id. Omit the listed compiler output while retaining source, module, rebuild inputs, editable intermediates and unrelated test and bundle files, among them a `package.json` in `<id>.playbook/` without the engine's mark, with it under another playbook's id, and both records' names anywhere else. The engine's mark omits the file whatever its value, an interrupted write of either record is omitted, and the synchronous reader omits the same files [[environments-1](#environments-1)].
- A folder whose compiler output names the folder's own absolute path, as a real compile's does, reads, previews, publishes, resolves from Git and installs with no file holding that path [[environments-1](#environments-1)].
- An `x-` manifest extension leaves the interpreted release unchanged. Refuse a manifest `name` differing from the requested package basename, a spec named for another package, `language` without a spec, and a translation tagged with the original language, including a case-only variant. Identify each offending field or path [[environments-1](#environments-1)].
- In working folders and Git sources, omit nested `.git/`, `node_modules/` containing engine links, a worktree’s `.git` file and `.DS_Store`. Keep a skill's and an applet's bundled dependencies outside the skipped directories. Reject a link standing in for a skipped directory or a special file at a skipped name. Retain files at excluded paths in immutable release inventories [[environments-1](#environments-1)].
- Refuse a wrong format, unknown non-extension field, stray file or legacy language folder, missing, empty, scalar, duplicate or nonexistent `main` entry, bare id, missing `SKILL.md`, mismatched skill name, shared skill and playbook id, a playbook with neither its named source nor a recognized module, orphan translation, translation with different item ids or duplicate tag, applet without its root `index.html`, non-portable path and link, each by cause.

#### environments-20

When an integration suite resolves fixture requests against the stand-in registry [[environments-18](#environments-18)], it shall assert:

- Reject unknown request fields, an invalid language or noncanonical origin, malformed package names or version requirements, missing or conflicting sources, a Git source without a revision, an absolute or escaping path in a folder or Git source, `select`, a non-map alias, a bare alias key or an invalid placement name [[environments-2](#environments-2)]. Preserve the previous lock in every case. Check that an invalid version and a scalar request name the package and show a valid form, retaining a valid scalar version in the suggested mapping [[environments-2](#environments-2)].
- Accept a canonical, an invalid, an empty and a non-text `space` alike, with the same requests as without it and a fresh lock, and keep it in place through an edit [[environments-2](#environments-2)].
- Check the boundaries for exact, caret and tilde requirements, including prereleases admitted only for the named version [[environments-4](#environments-4)].
- A two-level graph resolves to the highest solution from indexes alone. An exact request can take a yanked version, caret and tilde skip it, and no request takes a suppressed version. A cycle resolves. Check each conflicting requirement against the release stating it and check the requiring release and registry answer for an absent or forbidden dependency before installation [[environments-5](#environments-5)].
- Give a request two dependencies that independently exclude a directly requested version. Check both requiring releases and the path from the request even when the first exclusion ends the search. Check the same path information for a missing transitive dependency [[environments-5](#environments-5)].
- Request a release requiring `n1` through `n6` and `w`, each at `^1.0.0` in the same org. Each of the six offers `1.0.0` through `1.5.0` in minor steps. All but their lowest releases require `z ^1.0.0`. Only `w 1.0.0` is available and requires `z ^2.0.0`. Offer `z` at `1.0.0` and `2.0.0`. Check all six at `1.0.0` and `z` at `2.0.0`. In a second fixture make the six lowest releases require `z ^1.0.0` too. Check the conflict on `z`, both ranges, all requiring releases and an unchanged lock [[environments-5](#environments-5)].
- Repeat both graphs with the shared dependency first in name order. Check the same results with a trial budget smaller than the number of combinations. With an explicit library limit too small to finish, check `bound` and unchanged files, then the highest solution with the limit omitted [[environments-5](#environments-5)].
- Add two more six-version parents and replace the edge from `w` with `w 1.0.0` requiring `v ^1.0.0` and `v 1.0.0` requiring `z ^2.0.0`. Check the solution and the conflict with all 49 requiring releases within 256 trials [[environments-5](#environments-5)].
- Require a yanked release by a range and by an exact dependency discovered later. Check that the pin admits the release, including when it closes a cycle, and that ranges alone still skip it [[environments-5](#environments-5)].
- With cached indexes, force more than 128 trials before a conflict. Check that an event loop callback runs during the search [[environments-5](#environments-5)].
- Give only `1.1.0` of two matching releases a dependency whose index returns `404 not_found`. Check selection of `1.0.0` with the skipped release, requirement and original answer reported once, including after adding an unrelated request. Require `1.1.0` alone and check the refusal [[environments-5](#environments-5)].
- Let `x 1.2.0` require `b ^2.0.0`, `x 1.1.0` require `b ^1.0.0` and only `b 2.0.0` require an unlisted package. Check that the skip names `x 1.2.0` and traces the unlisted dependency through `b 2.0.0`. The selected parent excludes `b 2.0.0` from the skipped releases [[environments-5](#environments-5)].
- Restore the range admitting both releases and return `403 forbidden` for that dependency index. Check the denial, requiring release and requirement, with no fallback or lock change. Check that a direct index `404 not_found`, `403 reauth_required`, `410 suppressed`, a provider failure and a failed chosen release read each stop resolution without changing the lock [[environments-5](#environments-5)] [[environments-89](#environments-89)].
- For a single unmet requirement, check the returned versions and eligibility flags against the one index read, including when another branch fails on format [[environments-5](#environments-5)]. Check that an impossible direct request retains its cause in either order with a dependent [[environments-5](#environments-5)].
- Break a locked path manifest and check that the stale reason identifies the folder and preserves the individual issues [[environments-64](#environments-64)]. Check that resolution also returns those issues with its cause [[environments-5](#environments-5)].
- A dependency contributes its whole release and its own public entries. A direct request for that dependency fixes its source for all dependents [[environments-2](#environments-2)] and can resolve a collision by aliasing a public path [[environments-6](#environments-6)].
- Refuse aliases for absent entries, support and applets. Check that an alias outside `main` returns only eligible paths from the chosen release. A name collision involving an alias, launcher or global spec skill names both packages and paths. Neither failure replaces the lock or falls back to an older version [[environments-6](#environments-6)].
- Apply the same alias and collision checks to the initial built-in lock. A refusal leaves the requests untouched and writes no lock [[environments-6](#environments-6)].
- A global spec skill takes its default, shortened or aliased name. The same alias leaves the project spec path unchanged. Aliasing a skill rewrites only the placed name and aliasing a playbook renames both export and launcher, leaving verified release files intact [[environments-6](#environments-6)] [[environments-8](#environments-8)].
- Resolving again keeps the canonical form of the locked origin when it reproduces the version and checksum. No download uses an invalid registry origin [[environments-5](#environments-5)] [[environments-3](#environments-3)].
- Check the request digest, source fields, sorted distinct parents, manifest order of `main`, UTF-8 byte order of packages and files including non-ASCII paths, complete immutable inventories and empty path inventories. Reject incomplete or malformed locks [[environments-3](#environments-3)]. A second scratch home installs from the lock without resolving or rewriting it and yields byte-identical `.spex/packages/` [[environments-7](#environments-7)].

#### environments-21

When an integration suite installs locked environments on a scratch home, it shall assert:

- With a matching request digest, omit a required package, substitute a valid release outside its required range or omit a parent from `required-by`. Check rejection before replacement with both cold and warm stores, the named disagreement, no index lookup and unchanged lock, installed files and placements [[environments-7](#environments-7)]. With the manifests locally available, check inspection reports the same disagreement and withholds installed status along the affected dependency chain even when the individual files and install records match [[environments-64](#environments-64)].
- Repeat with an omitted direct request, a wrong parent and a dependency of a missing path source. Check a valid cycle and an unrelated installed package retain their status [[environments-7](#environments-7)] [[environments-64](#environments-64)].
- With an empty store and with the files and matching version record cached, reject a changed digest, executable flag, extra locked file or omitted release file before replacing the installed tree. Check that a fully stored release needs no registry request [[environments-12](#environments-12)] [[environments-7](#environments-7)].
- every selected file lands under the root's `.spex/packages/` with its bytes and executable flag, `.spex/.gitignore` holding `*`, the store holds each distinct file once, read-only, whichever paths and executable flags select it, each installed file an ordinary writable file sharing nothing with the store, a wrong digest installs nothing and is reported, a file of the release archive at the locked checksum among them [[environments-72](#environments-72)], `cache/` deleted mid-way is rebuilt, and an installed tree reads whole after its store files are removed [[environments-7](#environments-7)] [[environments-26](#environments-26)];
- two environments installing one file hold independent copies: an edit of one's, and its tree's removal, leave the other's file and the stored file as they were [[environments-7](#environments-7)]; a stored file changed behind the store installs nothing, is removed and reported, and the next install fetches it again [[environments-72](#environments-72)]; a lock updated to a newer release fetches only the files the store lacks [[environments-7](#environments-7)];
- the replacement is atomic: a failure between fetch and replace leaves the previous files whole and retains its primary cause; where a readable but nonwritable old tree prevents its removal after replacement, the new files stay installed and are placed in the working folder, the obsolete tree retained with its cause reported [[environments-7](#environments-7)];
- an install overtaken while preparing a replacement leaves the winning tree in place, and overlapping placements leave the same files and ownership records as one install [[environments-7](#environments-7)] [[environments-78](#environments-78)];
- Check that a second writer reports a busy tree without disturbing a live writer, including a nested placement. Catch the public error on install and placement, check its code and path and retry after release. Recover dead, orphaned self, expired and incomplete records, and preserve a replacement lock on release [[environments-7](#environments-7)].
- a changed `spex.yaml`, a change of path-source name, version, dependencies or `main` and removal of a public entry each mark the lock stale, install nothing new and report resolving again [[environments-7](#environments-7)];
- Check that a folder request into the managed tree [[environments-2](#environments-2)] fails on resolution [[environments-5](#environments-5)] and that redirecting a current source there through a link fails before installation replaces any files [[environments-7](#environments-7)].
- a path source is used in place, a second working folder of the same project runs its own copy and places the skills from that folder [[environments-8](#environments-8)], and a device whose working folder lacks it reports it missing [[environments-7](#environments-7)];
- a Git source at a branch resolves to its commit, installs from that commit through the stand-in host's credential, and the lock holds the commit alone [[environments-13](#environments-13)];
- an existing Git lock selecting compiler-owned files installs those files at their locked digests without changing the lock, and a registry archive holding them is read and installed whole [[environments-3](#environments-3)] [[environments-7](#environments-7)];
- a Git source resolved with this device's Git set to convert line endings to CRLF locks each file at the digest of the bytes the repository holds, and a second home installs that lock from the repository with those bytes [[environments-45](#environments-45)];
- a Git source whose exported files in `cache/` have one altered, removed, added, made executable or replaced by a link is read again as the repository holds it, its attributes applied, and an unaltered export is kept [[environments-13](#environments-13)]; a resolution beside an altered file locks the repository's digests [[environments-45](#environments-45)], and an install beside one succeeds from the commit [[environments-13](#environments-13)];
- a private namespace at the stand-in registry installs with its registry-purpose app token and refuses without one, including where only a Space token is held [[environments-68](#environments-68)], naming the spec package, a resolution with no token ending in the registry's answer, not a conflict [[environments-12](#environments-12)] [[environments-5](#environments-5)].

#### environments-85

When the integration suite migrates format 2 folders and installs the resulting packages, it shall verify the conversion matrix [[environments-79](#environments-79)]:

- A playbook-only release needs no generated spec. Check absent, empty and explicitly mapped dependencies and ordinary destination permissions. A spec, its translation, a supporting skill, mutually requiring playbooks and an applet move with file contents and modes intact. Check the preserved package fields and extensions, original language, flattened paths and sorted `main` with and without `provides`, `from` and cross-kind `requires` [[environments-79](#environments-79)].
- A folder with `.git/`, `.DS_Store`, linked engines inside a real `node_modules/` directory, compiler history and the compiler's two records of its machine converts without copying those entries or touching link targets. A link in place of `node_modules/` is refused [[environments-79](#environments-79)].
- The report names the package, destination, exact public entries, discarded metadata and each path change, warns to review embedded paths and requires a fresh version to republish [[environments-79](#environments-79)]. A literal old path in playbook text survives with a review warning.
- Migrate a localized translation with headings outside the linter's catalog and dangling same-file citations in either language, preserving every spec byte [[environments-79](#environments-79)].
- Check the comment warning for leading, inline, nested and trailing manifest comments. A `#` inside a quoted or block scalar remains part of the value and alone triggers no warning [[environments-79](#environments-79)].
- A file yields one folder issue. A source link, including with a trailing separator, yields one link issue with recovery to the real format 2 release folder. Missing, malformed, permission-denied and nonregular manifests (link, directory or special file) yield only their actual manifest diagnosis. A nonregular manifest requests a regular format 2 manifest. Missing, empty, null, quoted and unsupported format values, including formats 1, 3 and 4, yield only their format diagnosis and applicable recovery guidance, even with paths outside the legacy layout. Check `FormatError` and a single issue, preserve the source and environment, and where permissions allow, deny sibling reads to check manifest and format priority [[environments-79](#environments-79)].
- A source artifact or `sources/`, translated native folder, unresolved reference, stray file, missing original, empty public set, collision, invalid output, destination within the source or destination created before or during conversion causes a refusal naming every affected entry [[environments-79](#environments-79)]. No conversion runs release code, contacts a service, changes the environment, source or an existing destination, or leaves a partial release.

#### environments-86

When the integration suite runs the library against a registry with mixed release formats [[environments-18](#environments-18)], it shall verify the following exchanges:

- Check case-insensitive substring matches on `<org>/<name>` and description, stable then prerelease description choice, a null description without active versions, empty and missing queries, and private packages absent even with read access [[environments-81](#environments-81)].
- Insert 21 matches out of order with only the last by org and name compatible [[environments-18](#environments-18)]. The client sends no limit, reads only the first 20 indexes and returns no matches without another search. Check that a mixed result keeps registry order, lists compatible versions newest first, excludes yanked and suppressed versions and fails on a malformed answer [[environments-81](#environments-81)].
- Mixed indexes skip older formats before interpreting their fields. Exact, ranged and default requests with only incompatible matches identify the package and format and require a compatible publication [[environments-80](#environments-80)]. When one branch fails on format and another on version requirements, both causes survive in either search order [[environments-5](#environments-5)].
- A yanked release retains its files and download for an exact request. Suppression between index and version reads yields a `200` record with the flag and any recorded reason but no files or distribution. The client identifies the suppressed package and version, requests no content and leaves the lock intact [[environments-12](#environments-12)].
- Resolution reads indexes and only the winners' version records and verified manifests, with no artifact map, while a second install from the same lock uses no indexes [[environments-12](#environments-12)]. Both raw files and a whole archive reproduce the locked inventory [[environments-3](#environments-3)].
- Resolve and install a version carrying build metadata twice, once with a literal plus and once with an encoded plus in the download path [[environments-12](#environments-12)].
- A mismatched package, version, format, dependency map, archive checksum, manifest digest or public path, or duplicate file path, stops resolution before lock replacement [[environments-12](#environments-12)]. A malformed release discovered during installation leaves the prior tree intact [[environments-7](#environments-7)].

#### environments-90

When the integration suite exercises registry failures over HTTP against the stand-in [[environments-18](#environments-18)], it shall verify the refusal matrix [[environments-89](#environments-89)]:

- A missing package, version or file and a private resource read anonymously or with an unauthorized app grant give indistinguishable `404 not_found` answers for the same route. An authorized read succeeds. Suppressed downloads and raw files yield `410 suppressed` without release bytes.
- For each status and code, including failed live checks, return the status, code and message to the caller. Reject missing messages, malformed details and mismatched codes as protocol errors. A read failure that stops resolution or installation replaces neither the lock nor the installed tree [[environments-5](#environments-5)] [[environments-7](#environments-7)].
- Check authentication before lookup. Only `invalid_token`, `token_revoked` and `reauth_required` clear the presented grant, leaving a concurrent replacement and other origins' grants intact [[environments-89](#environments-89)].
- Denied, duplicate, oversized and invalid uploads create no version. An unclaimed org yields `404`, an invalid name `422`. An identical repeat and a repeat after yank or suppression still yield `409`. A `422` exposes every issue with its code, message and any offending path [[environments-89](#environments-89)].
- Answer a large upload with `413` before reading its body. Check the declared length and requested encoding, a valid refusal with a byte limit and malformed replies, preserving the status and sending one request per attempt. Accept a large archive and check its bytes on download [[environments-89](#environments-89)] [[environments-83](#environments-83)].

#### environments-87

When the integration suite opens project and host-created global environments with earlier or unsupported inputs, it shall verify the following upgrade cases:

- Inspection and startup report the offending input and recovery without returning the old installation as current [[environments-64](#environments-64)], seeding over it or changing requests, lock, tree or placements [[environments-80](#environments-80)].
- Incompatible inputs or stale locks stop host preparation before any engine call for installed or live playbooks [[environments-91](#environments-91)]. Preparation and both lookups distinguish stale locks by error type and return the reasons inspection found, even when the global environment has a runnable playbook of the same name [[environments-84](#environments-84)].
- Refuse format 1 requests, surviving `select` fields and unknown request and lock formats. Check that review points to `main` in the folder, at the Git revision or via the registry package page without resolving or fetching metadata, and calls for selection and alias edits only where needed. Global recovery calls for review and explicit update through the IDE [[environments-80](#environments-80)]. Inspection and startup preparation refuse an empty format 1 pair too and leave it unchanged [[environments-80](#environments-80)]. A format 1 lock blocks both request edits and ordinary installation. A failed explicit update preserves it and a successful update from reviewed format 2 requests replaces it [[environments-80](#environments-80)].
- A legacy folder, Git revision, export target or publication input is refused by source with recovery guidance [[environments-80](#environments-80)]. The old install record reads as not installed [[environments-64](#environments-64)] until a successful install replaces the whole tree [[environments-7](#environments-7)].
- Calling `seedBuiltinPackage` with a format 2 release fails with compatible-seed guidance and leaves the store, cache and environment untouched [[environments-80](#environments-80)]. With a current lock and empty store, `install` skips that seed and takes the built-in package from the registry if available. Otherwise, including when the registry requires sign-in or denies access, it alone reads as not installed and the rest installs [[environments-7](#environments-7)].

#### environments-110

When the integration suite asks the library to convert environments that hold earlier inputs, it shall verify the files left and the report in each case [[environments-109](#environments-109)]:

- Format 1 requests naming no package, beside an empty format 1 or format 2 lock or none, and format 2 requests beside an empty format 1 lock each become a format 2 pair whose lock is current for its requests. Compare every byte of `spex.yaml` with comments, a byte-order mark, CRLF line ends, flow style or no final newline. A second call writes nothing.
- A requested or locked package, a newer or unknown format, unreadable YAML, bytes that are not UTF-8, an invalid field, a missing or valueless `packages`, a missing `spex.yaml` and a pair already in format 2 each leave both files byte for byte and report no file. A link at either file stays one with its target unchanged.
- An edit of either file made while the other is written stands, and no lock is written for requests changed meanwhile. A file that cannot be read fails the call and changes neither. If `spex.lock` cannot be written, `spex.yaml` holds its original bytes, and if restoring it fails too, the error carries both causes.

#### environments-88

When the integration suite installs the same multilingual release with and without a host engine and from a live path, it shall verify the placements and host lookups in each case:

- A full language-tag match, including with different tag case, places the translation and returns its filename tag to the calling host. No preference or a partial match places the original and returns `original` [[environments-82](#environments-82)]. Check the unmet preference and available tags on a miss and the same choice on inspection [[environments-64](#environments-64)]. Native skill entry text and translated companions stay intact [[environments-82](#environments-82)].
- A playbook alias leads to the native id and first available module in lookup order, testing each candidate and several together. A source-only playbook installs, but lookup reports its package and native id with no runnable location. Neither operation compiles or imports release code [[environments-84](#environments-84)].
- With the same release in the global environment, remove a project's installed tree, then a live source. Launching the playbook runs nothing and names the project's environment, the package and the native id. A playbook the project's lock does not provide comes from the global environment [[environments-84](#environments-84)].
- Two packages' same-id applets lead to their own folders and root pages. Support entries and suffixed companions have no public lookup [[environments-84](#environments-84)] [[environments-82](#environments-82)]. Each installation exposes the same public entries [[environments-6](#environments-6)].

#### environments-105

When the integration suite installs, with and without a host engine, a Git working folder's environment whose path source holds a playbook and what a compile leaves there, it shall verify the Git exclude entries for the compiler's history [[environments-104](#environments-104)]:

- Without an engine nothing is listed and Git reports the history with the folder's other files.
- With an engine the entries stand in their own block, anchored to the path source, with a glob character in its path escaped, and under a working folder below its work tree's top match that folder alone [[environments-106](#environments-106)]. Git then reports nothing under a playbook's `.slc/` or `.slc-verify/` at either depth, and still reports the folder's other files, a `.slc/` elsewhere in the path source and one under a `playbooks/` folder outside it.
- A write and a removal of the engine links' block leave the history's entries, and a preparation writes them again once removed.
- An install of two path sources into a folder treated as the global records repository lists both sources' entries in one block and refuses neither for a `.slc/` file its release holds outside a playbook root.
- Where `.git/info` is a file, the install logs the failure and links the folder.

#### environments-54

When the CLI integration suite fetches one real Git source twice concurrently into a scratch cache on Linux, macOS and Windows, it shall verify that both fetches resolve the same commit and leave one mirror with Git’s read-only objects and no staged clone [[environments-13](#environments-13)].

#### environments-22

When an integration suite places an installed environment's skills into a working folder with the library's agent table, it shall assert:

- the first placement and a repair report changes, and a repeat with matching files reports none. Check the reported spec paths and skill changes against the copies written or removed in each folder [[environments-92](#environments-92)];
- a playbook alone creates no `.agents/` folder [[environments-16](#environments-16)]. A skipped skill alone creates no manifest [[environments-78](#environments-78)]. Removing an earlier empty manifest counts as a change once [[environments-92](#environments-92)];
- each selected skill stands in the root's `.spex/skills/<name>/` and in the folder's `.claude/skills/<name>/` and `.agents/skills/<name>/`, an aliased one with its `name` rewritten as a YAML string even where YAML would read the alias as another type, the folder's `.git/info/exclude` listing them, and the global skills in the scratch user home's `.claude/skills/` and, once an agent reading it has a home folder there, `.agents/skills/` [[environments-8](#environments-8)] [[environments-16](#environments-16)];
- a working folder below its work tree's top, its path one Git reads as a pattern, has its placed skills ignored and a sibling folder's that the pattern would match reported, beside the block of the folder above, and its block left open, under the escaped path or the unescaped one of an earlier version, is replaced with the reader's line kept [[environments-106](#environments-106)];
- where the closing marker is gone from `.git/info/exclude`, a placement of another skill, and the removal of the placed skills, take away the previous entries alone, leaving the reader's lines, one naming a skill folder of their own among them, and the engine links' entry before or after them [[environments-103](#environments-103)];
- with a folder in the place of the `commondir` that a `.git` file in the working folder or above it leads to, and with that `.git` file denied reading where the account can be denied it, a placement and the removal of the placed skills each fail naming that file, and the placement succeeds once it reads [[environments-107](#environments-107)];
- where the working folder's `.agents/skills` links to its `.claude/skills` before that folder exists, a placement, and a second one, leaves every skill and the playbook's generated skill standing there [[environments-16](#environments-16)];
- a generated skill per playbook stands in `.claude/skills/` and not in `.agents/skills/`, and a generated playbook's or spec's `name` stays the string it is placed under even where YAML would read it as another type [[environments-16](#environments-16)]; it names the spec package, version and id and runs that playbook in the working folder [[environments-8](#environments-8)] [[environments-16](#environments-16)], its `description` within 1024 characters and saying it is not for an agent already playing a role in a playbook, and its body ending by sending such a player back to the step it was given [[environments-16](#environments-16)]; the project's and the global skill of one name both stand [[environments-8](#environments-8)] [[environments-16](#environments-16)];
- a path source's spec requested in the global environment stands as a generated skill under `<org>-<pkg>` in the scratch user home's `.claude/skills/`, its `<pkg>.md` byte-equal to the clone's spec file and its `SKILL.md` naming the org, name, version and description [[environments-8](#environments-8)] [[environments-16](#environments-16)];
- a folder the reader put under a placed name in the working folder's `.agents/skills/`, and one in the user home's `.agents/skills/`, stands byte for byte while the skill stands in each other agent folder, and a placement into a working folder whose `.agents/skills` links to its `.claude/skills` leaves such a folder there as it is [[environments-8](#environments-8)];
- each folder a placement writes into an agent folder holds `.spex-placed` [[environments-78](#environments-78)]; a folder the reader put where a skill was placed stands byte for byte through a later placement of that skill, reported left out of that agent folder alone, through one that no longer selects it and through the removal of the placed skills, and one the reader puts under a free name while a placement copies that skill stands byte for byte, reported left out of that agent folder alone [[environments-76](#environments-76)]; a marked placed folder the reader edited is written again, and an unmarked one named by a manifest of `format: 1` stays byte for byte through placement and removal [[environments-78](#environments-78)];
- a later placement removes a skill the lock no longer selects and leaves a reader-placed skill beside it [[environments-8](#environments-8)], leaves an unchanged skill's files as they were, stands a changed skill whole with no staging copy left behind, and, where the changed skill cannot be moved or renaming its new copy in fails, leaves the previous one standing whole [[environments-30](#environments-30)];

#### environments-100

When an integration suite runs `spex install` in a cloned project whose folder holds records or links no install wrote, beside folders and files outside it, it shall assert each of these alone, everything outside the project left byte for byte [[environments-99](#environments-99)]:

- an agent folder's `.spex-exports.json` naming a path to a folder outside the project, with `format: 1` and with `format: 2` where that folder holds `.spex-placed`: nothing reported removed;
- a placement record whose entry names a file outside the project with that file's SHA-256: the install succeeds;
- `.spex` a link to a folder that holds a `skills` folder: the install fails naming `.spex`, and writes nothing into that folder;
- `.spex` a link to a file, to a folder, to itself or to nothing: a host's call of the library's install fails naming `.spex`, and leaves the link and what it leads to as they were;
- `.spex` a file, then `.spex/.gitignore` and `.spex/packages.lock` each a folder: a host's call of the library's install fails naming it and what stands there, and leaves it as it was;
- an agent folder's `.spex-exports.json`, the placement record, `.gitattributes` and `info/exclude` each a folder, the placement record a link to a folder and `.gitattributes` a pipe: a host's call of the library's placement fails naming it and what stands there and leaves it as it was, no skill placed beside such a `.spex-exports.json`, and succeeds once it is gone;
- `.spex/packages` a link to a folder, to itself and to nothing: a host's call of the library's install replaces the link and leaves the folder as it was;
- `.spex/.gitignore` and an agent folder's `.spex-exports.json` each a link to a file outside the project, or to a pipe, with another pipe at the install record, a skill being placed: each stands afterward as Spex's own file;
- the placement record and `.gitattributes` each a link to nothing: the install succeeds, the line-ending rules [[environments-44](#environments-44)] written where the link leads;
- after an install that placed a skill, a playbook's skill and a spec, each folder and file it made or changed replaced in turn by a link to a copy of it outside the project, before an install of a changed release, an install selecting nothing, with the agent folders' `.spex-exports.json` of `format: 2` and of `format: 1`, an install finding that copy empty or absent, and a removal of the placed skills: nothing made there even for a moment. Where the link is an agent folder, a folder above it or `.gitattributes`, the rest is placed and the link reported, and where it is `specs` or `specs/packages` it is reported blocking the spec [[environments-92](#environments-92)], the inspection agreeing;
- `.gitattributes`, an agent folder or a folder above it a link whose text leaves the project only through another link of it, to a place not made yet, and on Windows, where the account may make links, one whose text leaves it by a junction's name alone: nothing made there, the link reported and the rest placed;
- an agent folder a link to the project's root: no skill placed there;
- an agent folder, a folder above it, `specs` or `specs/packages` a link to another folder of the project: a changed skill and spec are written there and removed once not selected;
- a user-level agent folder reached by a link in the user's home: the global environment's skills are placed there.

#### environments-28

When the CLI integration suite requests authorized orgs from the stand-in registry [[environments-18](#environments-18)], it shall verify that the library makes one request, returns a valid list sorted by name, and returns no answer for an absent or refused grant, an unavailable registry or a response delayed beyond the default two-second timeout [[environments-27](#environments-27)].

#### environments-40

When a real package-library integration uses an HTTP fixture with separate grants, it shall verify explicit and missing-registry manifests selecting the independent registry, public reads without a grant, private reads with a registry grant alone [[environments-68](#environments-68)], no package request to an unrelated default registry or a Space the home lists during an exact install [[environments-70](#environments-70)], preservation of the exact registry origin of an existing current-format lock, no fallback to a credential stored for a Space [[environments-38](#environments-38)], and an unauthenticated descriptor read [[environments-39](#environments-39)].

#### environments-43

When an integration suite installs, into a scratch project holding a scaffolded `specs/`, a stand-in registry package providing a spec whose release cites a second package's spec and a third's by address, it shall assert: the spec placed at `specs/packages/<pkg>.md` with the second's citation as a relative link once the second is installed too, and the third's removed with the install reporting the third and one link waiting [[environments-41](#environments-41)]; a hand-edited copy left standing [[environments-57](#environments-57)] and reported edited across an update to a newer release, whose file stands under `.spex/` [[environments-41](#environments-41)]; a project file of the same basename blocking the placement, its actual path reported on install [[environments-92](#environments-92)] and inspection [[environments-64](#environments-64)], the links of other placed specs to an untouched copy standing through such a block kept, and that copy following its release once that file is gone [[environments-41](#environments-41)]; a copy whose marker line names one selected package and whose record another read as the copy of the package its marker line names, the links to it resolving and the other reported blocked [[environments-41](#environments-41)]; a file whose marker line names a selected package standing where the record names a package the lock no longer holds read as the selected package's alone, nothing reported edited [[environments-41](#environments-41)]; one standing where the record names a selected package whose files are not here read as the copy of the package its marker line names, the path not held for the other and the links to the other waiting [[environments-41](#environments-41)]; one whose marker line names a selected package whose files are not here and whose locked `main` omits the spec read as the copy of the package the record names, its entry kept [[environments-41](#environments-41)]; an install and an inspection going on where a file at the path of such a package's skill cannot be read [[environments-67](#environments-67)] [[environments-64](#environments-64)]; a folder or a link standing where a recorded copy stood read as no copy, the links to it waiting, its entry gone and nothing reported edited once its package leaves, one at a provided spec's path blocking its placement and one of its basename elsewhere not [[environments-41](#environments-41)]; an install [[environments-67](#environments-67)] and an inspection [[environments-64](#environments-64)] each failing naming the path where a placed copy, a file of its basename, a folder under `specs/` or the placement record cannot be read, no file and no record changed, a copy that would have left still standing, and the untouched copy following its release once it can be read [[environments-67](#environments-67)]; a removal taking an unedited copy and keeping an edited one [[environments-57](#environments-57)], reported [[environments-41](#environments-41)]; a root without `specs/` reporting `spex scaffold` and placing no spec [[environments-41](#environments-41)]; an absent copy reported pending before placement, including in a fresh clone, without language or link claims [[environments-64](#environments-64)]; two selected packages of one `<pkg>`, neither's copy standing there, the first by `<org>` placed and the second reported blocked by the first at the shared path [[environments-41](#environments-41)] [[environments-92](#environments-92)]; the placed file opening with the marker line naming the package and version [[environments-41](#environments-41)]; the project's `.gitattributes` holding the three LF rules [[environments-44](#environments-44)]; a second scratch clone holding the committed copy, `spex.yaml` and `spex.lock`, whose first install rewrites nothing and records the copy as the package's, and a copy committed at a newer release's version read as the package's, not edited, on a device whose record held the older hash [[environments-41](#environments-41)]; a citation of `meta.md` kept as it is in both directions [[environments-41](#environments-41)] [[environments-42](#environments-42)]; a release listing only `skills/kit` in `main`, and one listing only a playbook, placing no supporting spec or skill [[environments-1](#environments-1)] [[environments-6](#environments-6)]; the global environment writing the generated skill instead [[environments-8](#environments-8)]; and a project's spec file built into a release with its leading placement marker and separator removed, its same-file citation kept, an installed package's spec cited by address, a local spec's citation removed and a decision record's link reduced to its text, each reported, the project's file unchanged [[environments-42](#environments-42)].

#### environments-98

When the packed CLI installs a folder package providing a spec in a project with a broken link at `specs/packages`, the integration suite shall verify that placement fails with the link intact [[environments-97](#environments-97)] and succeeds after the link is moved aside [[environments-41](#environments-41)].

#### environments-46

When the Windows integration suite fetches and reuses a real Git source below a cache root whose mirror pack paths exceed the legacy Windows path bound, it shall assert the expected commit and exported file bytes, with the source repository's configuration unchanged [[environments-13](#environments-13)].

#### environments-50

When the command line adds and installs a stand-in registry package in a project folder that grants another principal access, the integration suite shall assert that `spex.yaml`, `spex.lock`, the installed files and the placement record are written [[environments-49](#environments-49)]:

- on Windows, a root granting built-in Users read and execute access, inherited by what it holds, and the new files carrying that inherited grant [[environments-49](#environments-49)];
- on POSIX, a root of mode `0755`, a new `spex.lock` and placement record of mode `0644`, and an existing `spex.yaml` of mode `0664` keeping it across the add [[environments-49](#environments-49)].

#### environments-63

When the integration suite uses the packed library to add, inspect and publish a project package against the stand-in registry [[environments-18](#environments-18)], it shall verify the following flow:

- Request edits preserve comments and unrelated keys and refuse stale revisions. Remove the first and last of two annotated requests. Check that only their own comments leave with them, that the other keys stay in order and that the empty mapping reads `packages: {}` [[environments-65](#environments-65)]. Inspection reports the installed version, source and placement status [[environments-64](#environments-64)].
- Preview reports the captured files, checksum and publishing status without uploading [[environments-59](#environments-59)] [[environments-47](#environments-47)]. Neither preview nor upload includes Git metadata, `.DS_Store`, `node_modules/` with linked engines or the excluded compiler outputs [[environments-1](#environments-1)].
- Reject a binary tag and a nested custom tag before publication, including when supplying an org and license, while ordinary folder reads and a core string tag still work [[environments-95](#environments-95)]. Refuse a 257-byte version and publish a 256-byte version [[environments-96](#environments-96)], leaving the source unchanged [[environments-59](#environments-59)].
- Preview and upload refuse malformed translations and absent same-file items in either language or a self-address, naming each file and missing item, while an enclosed section link succeeds [[environments-94](#environments-94)]. Check the same files still read and install successfully [[environments-1](#environments-1)] [[environments-7](#environments-7)].
- Publish original and translated specs with leading UTF-8 byte order marks, retaining their captured bytes [[environments-1](#environments-1)] and placing either chosen language without its mark [[environments-41](#environments-41)]. Build a release from a marked project spec and check the mark is omitted [[environments-42](#environments-42)].
- Build a release citing a missing item in an available development or placed peer. Check the warning names the citing item and target, the address stays and no dependency or lookup is added [[environments-42](#environments-42)].
- Check publishing authority afresh for preview and upload. A signed-out preview is unchecked, a signed-in authorized preview is checked, and neither permits upload after losing access. Distinguish an absent org from a malformed or unavailable list and a rejected grant, with no upload on any refusal [[environments-47](#environments-47)].
- Publication sends one gzip `PUT` to the package version URL. Check the archive root, captured bytes and digest, the upload holding the same release bytes it validated [[environments-93](#environments-93)], and a supplied org and license changing only their own text in `meta.yaml` [[environments-101](#environments-101)]. Only a `201` receipt matching the org, package, version and checksum succeeds [[environments-83](#environments-83)].
- In separate runs return another success status, malformed JSON and a missing or changed value for each receipt field in turn. Each fails without a second upload or changes to the source, requests or lock [[environments-83](#environments-83)] [[environments-59](#environments-59)].

#### environments-56

When `spex verify` checks installs into a project in which several packages provide a spec of one name and no other file of that name stands under `specs/`, it shall find that the code keeps the rule that a standing copy keeps its path [[environments-55](#environments-55)] at every step it tries, reading the rule by these cases:

- permitted — a later arrival is blocked: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, both releases providing a `kit` spec; `zeta/kit`'s copy still stands and `acme/kit` alone is reported blocked;
- forbidden — a later arrival takes the path: the same two installs, ending with `acme/kit`'s copy standing and `zeta/kit` reported blocked;
- forbidden — the standing package is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and both packages reported blocked;
- forbidden — a package not selected is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and `acme/kit` and `mid/kit` reported blocked;
- permitted — a copy no longer selected leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` alone, each release providing a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked;
- permitted — a copy no longer provided leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, when only `acme/kit`'s release still provides a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked.

#### environments-58

When `spex verify` checks installs into a project whose lock holds `acme/kit`, from a folder of the project, at one version or another, its release providing a `kit` spec or not, or holds no such package, between which the reader writes the file at `specs/packages/kit.md`, as a copy placed from 1.0.0 that they edited below its first line or as a file wholly their own, and the placement record goes, it shall find that the code keeps the rule that an edited spec stands [[environments-57](#environments-57)] at every step it tries, reading the rule by these cases:

- permitted — an edit survives an update: an install places the `kit` spec of `acme/kit` 1.0.0, the reader edits the file, and an install runs with the lock at 2.0.0; the reader's text still stands;
- forbidden — an update overwrites an edit: the same three steps, ending with 2.0.0's spec standing at the path;
- forbidden — an update removes an edit: the same three steps, ending with no file at the path;
- forbidden — an update changes an edit: the same three steps, ending with a file at the path that is neither the reader's text nor a release's spec;
- permitted — an edit survives its package's removal: an install places 1.0.0's spec, the reader edits the file, and an install runs whose lock no longer holds `acme/kit`; the reader's text still stands;
- forbidden — a removal takes an edit with it: the same three steps, ending with no file at the path;
- permitted — an edit survives its release dropping the spec: an install places 1.0.0's spec, the reader edits the file, and an install runs with the lock at 2.0.0, whose release provides no `kit` spec; the reader's text still stands;
- forbidden — a dropped spec takes an edit with it: the same three steps, ending with no file at the path;
- permitted — a clone's edit survives a reinstall: an install places 1.0.0's spec, the reader edits the file, the placement record goes, as in a fresh clone, and an install runs with the lock still at 1.0.0; the reader's text still stands;
- permitted — a clone's edit survives an update: the same first three steps, and an install runs with the lock at 2.0.0; the reader's text still stands;
- forbidden — an edit is lost without the placement record: the same four steps, ending with 2.0.0's spec standing at the path;
- permitted — a clone's older copy is kept: an install places 1.0.0's spec, the placement record goes, as in a fresh clone, and an install runs with the lock at 2.0.0; 1.0.0's spec still stands;
- permitted — a reader's own file blocks the placement: before any install the reader writes a file wholly their own at the path, and an install runs with the lock at 1.0.0; the reader's file still stands;
- permitted — an untouched copy follows its release: an install places 1.0.0's spec and an install runs with the lock at 2.0.0; 2.0.0's spec stands at the path;
- permitted — an untouched copy leaves with its package: an install places 1.0.0's spec and an install runs whose lock no longer holds `acme/kit`; no file stands at the path;
- permitted — an untouched copy leaves when its release drops the spec: an install places 1.0.0's spec and an install runs with the lock at 2.0.0, whose release provides no `kit` spec; no file stands at the path.

#### environments-69

When `spex verify` checks calls to registries, it shall find that each request goes only to its selected origin with credentials allowed there [[environments-68](#environments-68)] at every step it tries, reading the rule by these cases:

- permitted — anonymous search: with no grants, a search at the first registry contacts only that registry;
- forbidden — misdirected search: the same search contacts a different registry instead;
- permitted — anonymous redirect refused: with no grants, a search reaches the first registry, which redirects it to a second port on the same host. The second registry receives nothing;
- forbidden — a query follows a redirect: the same search also reaches the second registry without a credential;
- permitted — discovery stays at home: with no grants, a public descriptor request reaches the selected registry, which redirects to a second port. Only the selected registry receives a request;
- forbidden — discovery follows a redirect: the same request also reaches the second registry;
- permitted — a Space sign-in alone: with only a Space grant at a registry's origin, a package read there carries no credential;
- forbidden — a Space grant goes to the registry: the same read carries the Space grant;
- permitted — two accounts at one origin: with both grants there, a package read carries only the registry token;
- permitted — public discovery: with both grants there, a request for the registry's public description carries no credential;
- permitted — two registries on one host: with a registry token for each of two ports on one host, a package read at the first port and then one at the second each carry only that port's token;
- forbidden — the first token follows the reader: the same two reads each carry the first registry's token;
- permitted — a different registry in the lock: with only the first registry's token, a read there carries that token and a read from an older lock naming the second port carries no credential;
- forbidden — the locked registry gets another token: the same two reads each carry the first registry's token;
- permitted — a refused grant: with both grants at one origin, a read carries only the registry token, the registry revokes it and the next read there carries no credential.

#### environments-71

When `spex verify` checks an install in a project whose `spex.yaml` names one of two origins, `acme.test` or `zeta.test`, as its registry and its Space, and whose lock records the private package `team/kit` 1.0.0 from the registry at one of them, both registries holding that release and each serving it only to its own registry sign-in, the install run by `spex install`, which trusts no origin in another's place, by a host of the library that trusts one of the two origins in the place of the lock's registry, or by a host of the library that hands the install no registries, only the project's registry as its default, before and after the person signs in at either origin to its registry, its Space or both, it shall find that the code keeps the rule that an install asks about a package only the registry its lock records or an origin its host trusts in that registry's place [[environments-70](#environments-70)] at every step it tries, reading the rule by these cases:

- permitted — the locked registry serves the install: the person signs in to the registry at `acme.test`, and `spex install` runs in a project naming `acme.test` whose lock records `acme.test`; it asks `acme.test` alone and installs the package;
- permitted — the project's registry is not asked: the person signs in to the registries at `acme.test` and `zeta.test`, and `spex install` runs in a project naming `zeta.test` whose lock records `acme.test`; it asks `acme.test` alone and installs the package;
- forbidden — the project's registry serves in the lock's place: the same sign-ins and install, the install asking `zeta.test` alone;
- permitted — a refused install asks no other: the person signs in to the registry at `zeta.test` alone, and `spex install` runs in a project naming `zeta.test` whose lock records `acme.test`; it asks `acme.test` alone and installs nothing;
- forbidden — a refused install falls back to another registry: the same sign-in and install, the install asking `acme.test` and `zeta.test` and installing the package;
- permitted — a signed-in Space is not asked: the person signs in to the Space at `zeta.test` alone, and `spex install` runs in a project naming `acme.test` whose lock records `acme.test`; it asks `acme.test` alone and installs nothing;
- forbidden — a signed-in Space is asked: the same sign-in and install, the install asking `acme.test` and `zeta.test`;
- permitted — stored files ask no one: the person signs in to the registry at `acme.test`, and two runs of `spex install` follow in a project naming `acme.test`, the first's lock recording `acme.test` and the second's `zeta.test`; the second asks no origin and installs the package;
- permitted — a trusted origin serves in the lock's place: the person signs in to the registry at `zeta.test` alone, and a host trusting `zeta.test` installs in a project naming `acme.test` whose lock records `acme.test`; it asks `acme.test` and `zeta.test` and installs the package;
- permitted — a trusted origin opens no other: the person signs in to the registry at `acme.test` alone, and a host trusting `zeta.test` installs in a project naming `acme.test` whose lock records `zeta.test`; it asks `zeta.test` alone and installs nothing;
- forbidden — the project's registry is asked beside the trusted one: the same sign-in and install, the install asking `zeta.test` and `acme.test`;
- permitted — a host's default serves its own lock: the person signs in to the registry at `acme.test` alone, and a host handing no registries installs in a project naming `acme.test` whose lock records `acme.test`; it asks `acme.test` alone and installs the package;
- permitted — a host's default is not asked about another's lock: the person signs in to the registry at `zeta.test` alone, and a host handing no registries installs in a project naming `zeta.test` whose lock records `acme.test`; it asks no origin and installs nothing;
- forbidden — a host's default serves in the lock's place: the same sign-in and install, the install asking `zeta.test` and installing the package.

#### environments-73

When `spex verify` checks `spex install` of a lock recording `team/kit` 1.0.0, a release of one skill and one playbook, from a registry, each install running in a fresh clone of the project once the home's `cache/` is emptied, each download carrying the skill's or the playbook's file arriving as the registry holds it or altered, and other bytes written at the store's file of either file's digest between installs, it shall find that the code keeps the rule that an install installs no file whose bytes differ from the lock's digest [[environments-72](#environments-72)] at every step it tries, reading the rule by these cases:

- permitted — downloads as the lock records them are installed: an install runs, every download arriving as the registry holds it; it installs the skill's and the playbook's files;
- forbidden — an install stores other bytes: the same install, ending with other bytes stored for the skill's and the playbook's files;
- permitted — an altered download fails the install: an install runs, the skill's file arriving altered; it fails naming that file, installs no file and leaves no altered bytes in the store;
- forbidden — an altered download is installed: the same install, ending with the altered file installed;
- permitted — an altered playbook download fails the install: an install runs, the playbook's file arriving altered; it fails naming that file, installs no file and leaves no altered bytes in the store;
- permitted — a stored file needs no download: an install runs, every download arriving as the registry holds it, and a second runs, any download of the skill's file arriving altered; the second installs both files;
- permitted — an altered stored file fails the install: an install runs, every download arriving as the registry holds it, other bytes are written over the skill's stored file, and a second install runs alike; it fails naming that file, installs no file and leaves no altered bytes in the store;
- forbidden — an altered stored file is installed: the same three steps, ending with the altered file installed;
- forbidden — an altered stored file is replaced unreported: the same three steps, ending with the second install succeeding and both files installed;
- forbidden — an altered stored file stays in the store: the same three steps, ending with the second install failing naming that file and its altered bytes still in the store;
- permitted — the next install fetches it again: the same three steps and a third install alike; it installs both files;
- permitted — an altered stored playbook fails the install: an install runs, every download arriving as the registry holds it, other bytes are written over the playbook's stored file, and a second install runs alike; it fails naming that file, installs no file and leaves no altered bytes in the store;
- permitted — two altered stored files fail one install each: an install runs, every download arriving as the registry holds it, other bytes are written over the playbook's and then the skill's stored files, and three more installs run alike; the second fails naming the playbook's file, installs no file and leaves the skill's altered bytes stored, which it never copied, the third fails naming the skill's file, installs no file and leaves no altered bytes in the store, and the fourth installs both files.

#### environments-75

When `spex verify` checks `spex publish` in a project developing `acme/kit`, `acme/tool` and `zeta/kit`, each built by `spex export` into its own folder under `spex-packages/`, on a device signed in for publishing at the project's registry as an account that may publish to every org, the person rewriting a folder's `meta.yaml` to name one of these packages between publications or while a publication waits for the registry's answer to which orgs that account may publish to, it shall find that the code keeps the rule that a publication uploads no release whose manifest names another package [[environments-74](#environments-74)] at every step it tries, reading the rule by these cases:

- permitted — a package is published as itself: `spex publish acme/kit` runs; it uploads a release naming `acme/kit`;
- permitted — a folder naming another org's package is refused: the person rewrites the `meta.yaml` of `acme/kit`'s folder to name `zeta/kit`, and `spex publish acme/kit` runs; it uploads nothing;
- forbidden — another org's package goes up under the name: the same two steps, ending with a release naming `zeta/kit` uploaded;
- permitted — a folder naming another package of the org is refused: the person rewrites the `meta.yaml` of `acme/kit`'s folder to name `acme/tool`, and `spex publish acme/kit` runs; it uploads nothing;
- forbidden — another package of the org goes up under the name: the same two steps, ending with a release naming `acme/tool` uploaded;
- permitted — a rename during a publication uploads nothing: `spex publish acme/kit` runs, and while it waits for the registry's answer the person rewrites the `meta.yaml` of `acme/kit`'s folder to name `zeta/kit`; it uploads nothing;
- forbidden — a rename during a publication goes up: the same publication and rewrite, ending with a release naming `zeta/kit` uploaded;
- permitted — a name another folder claims is published as itself: the person rewrites the `meta.yaml` of `acme/kit`'s folder to name `zeta/kit`, and `spex publish zeta/kit` runs; it uploads a release naming `zeta/kit`.

#### environments-102

When `spex verify` checks `spex publish acme/kit` in a project developing `acme/kit`, built by `spex export` into `spex-packages/acme/kit/` with its `meta.yaml`, its `README.md` and one skill, on a device signed in for publishing at the project's registry as an account that may publish to `acme`, the person rewriting the description in that `meta.yaml`, the body of the skill's `SKILL.md` or `README.md`, or taking the license out of that `meta.yaml`, before a publication, while it waits for the registry's answer or while it captures the folder, it shall find that the code keeps the rule that a publication uploads only the release it checked, each file with the bytes its capture read, and nothing where a file it had read has changed since [[environments-93](#environments-93)] at every step it tries, reading the rule by these cases:

- permitted — a release goes up as captured: a publication runs and nobody changes the folder; it uploads every file as the folder held it when the publication began;
- permitted — a change while the registry answers goes up: while a publication waits for the registry's answer, the person rewrites the description in `meta.yaml`; it uploads that file as rewritten and every other as it was when the publication began;
- forbidden — a manifest read before the answer goes up: the same publication and rewrite, ending with an upload holding `meta.yaml` as it was before the rewrite;
- permitted — a license gone while the registry answers uploads nothing: while a publication waits for the registry's answer, the person takes the license out of `meta.yaml`; it uploads nothing;
- forbidden — a release that fails its check goes up: the same publication and change, ending with an upload;
- permitted — a change before a file is read goes up: once a publication has read `meta.yaml` and before it reads `SKILL.md`, the person rewrites `SKILL.md`; it uploads that file as rewritten and every other as it was when the publication began;
- permitted — changes to files on both sides of the capture upload nothing: once a publication has read `meta.yaml` and before it reads `SKILL.md`, the person rewrites `meta.yaml` and then `SKILL.md`; it uploads nothing;
- forbidden — files that never stood together go up: the same publication and rewrites, ending with an upload holding `meta.yaml` as it was before its rewrite beside `SKILL.md` as it is after its own;
- permitted — a manifest rewritten once read uploads nothing: once a publication has read `meta.yaml` and before it reads `SKILL.md`, the person rewrites the description in `meta.yaml`; it uploads nothing;
- forbidden — a manifest rewritten once read goes up: the same publication and rewrite, ending with an upload;
- permitted — a change after the capture uploads nothing: once a publication has read every file, the person rewrites `SKILL.md`; it uploads nothing;
- forbidden — bytes nobody checked go up: the same publication and rewrite, ending with an upload holding `SKILL.md` as rewritten;
- forbidden — a release goes up over a change: the same publication and rewrite, ending with an upload holding `SKILL.md` as it was before the rewrite;
- permitted — a change to the readme after the capture uploads nothing: once a publication has read every file, the person rewrites `README.md`; it uploads nothing;
- forbidden — a release goes up over a changed readme: the same publication and rewrite, ending with an upload;
- permitted — a change to the manifest after the capture uploads nothing: once a publication has read every file, the person rewrites the description in `meta.yaml`; it uploads nothing;
- forbidden — a manifest nobody checked goes up: the same publication and rewrite, ending with an upload holding `meta.yaml` as rewritten.

#### environments-77

When `spex verify` checks installs into a project that is also the user's home, of the project's environment or of the global one, each installing a release of the same package providing `skills/kit`, `skills/tool`, both skills or only `applets/page` through `main`, and the removal of the project's placed skills, around which the reader puts a skill folder of their own in `.claude/skills/` or `.agents/skills/`, changes a file in a folder there or removes one, or puts a folder there while an install is placing a skill, it shall find that the code keeps the rule that the package manager changes and removes no skill folder the reader put there [[environments-76](#environments-76)] at every step it tries, reading the rule by these cases, in each of which, where it names neither, the installs are of the project's environment and the reader acts in `.claude/skills/`:

- permitted — a legacy name alone: the reader puts an unmarked `kit` folder where the old format 1 manifest lists `kit`, and an install provides `kit`. The reader's folder stays as written;
- forbidden — a legacy name authorizes replacement: the same install replaces the reader's folder;
- permitted — removal leaves an unmarked folder: with the same unmarked folder and old manifest, the project's placed skills are removed. The reader's folder stays as written;
- forbidden — a legacy name authorizes removal: the same removal takes the reader's folder away;
- permitted — your folder under a placed name: the reader puts a `kit` folder of their own, and an install provides `kit`; the reader's folder still stands as they wrote it, and `kit` is not placed there;
- forbidden — your folder written over: the same two steps, ending with the reader's `kit` folder no longer as they wrote it;
- permitted — your folder beside the placed skills: the reader puts a `tool` folder of their own, and an install provides `kit`; `kit` is placed and the reader's `tool` folder still stands as they wrote it;
- forbidden — your folder cleared away: the same two steps, ending with the reader's `tool` folder no longer as they wrote it;
- permitted — your folder where a skill was placed: an install provides `kit` and places it, the reader removes that folder and puts a `kit` folder of their own there, and an install provides `kit` again; the reader's folder still stands as they wrote it;
- forbidden — a placed name taken back: the same four steps, ending with the reader's `kit` folder no longer as they wrote it;
- forbidden — your folder removed with the skill: an install provides `kit` and places it, the reader removes that folder and puts a `kit` folder of their own there, and an install provides neither skill; the reader's folder no longer stands as they wrote it;
- permitted — your edit kept: the reader puts a `kit` folder of their own and changes a file in it, and an install provides `kit`; the reader's folder still stands as they last wrote it;
- permitted — an edit to a placed skill written over: an install provides `kit` and places it, the reader changes a file in that folder, and an install provides `kit` again; `kit` stands as placed;
- permitted — a placed skill no longer selected leaves: an install provides both skills and places them, and an install provides `kit` alone; `kit` alone is placed;
- permitted — the reader takes back a folder during replacement: an install is replacing an edited placed `kit`. After its last ownership check and just before it moves the old folder aside, the reader replaces it with their own unmarked folder. The reader's folder stays as written;
- forbidden — the reader's replacement is lost: the same install moves the reader's folder aside and leaves the package's copy in its place;
- permitted — a late arrival: an install provides `kit` where nothing stands under that name, and the reader puts a `kit` folder of their own there while the install is placing `kit`; the reader's folder still stands as they wrote it, and `kit` is not placed there;
- forbidden — a late arrival lost: the same install, ending with the reader's `kit` folder no longer as they wrote it;
- permitted — placed skills removed: an install provides `kit` and places it, and the project's placed skills are removed; `kit` is no longer placed;
- permitted — your folder kept at removal: an install provides `kit` and places it, the reader removes that folder and puts a `kit` folder of their own there, and the project's placed skills are removed; the reader's folder still stands as they wrote it;
- forbidden — your folder removed with the placed skills: the same four steps, ending with the reader's `kit` folder no longer as they wrote it;
- permitted — your folder at the user level: the reader puts a `kit` folder of their own in `.agents/skills/`, and an install of the global environment provides `kit`; the reader's folder still stands as they wrote it, and `kit` is placed in `.claude/skills/`;
- forbidden — your folder at the user level written over: the same two steps, ending with the reader's `kit` folder in `.agents/skills/` no longer as they wrote it.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
[2]: https://semver.org/spec/v2.0.0.html "Semantic Versioning 2.0.0"
[3]: https://www.rfc-editor.org/rfc/rfc5646 "BCP 47: Tags for Identifying Languages (RFC 5646)"
[4]: https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file "Naming Files, Paths, and Namespaces"
[5]: https://github.com/sublang-ai/cligent/blob/v0.36.0/specs/packages/skills.md#skills-11 "Cligent skills-11: native-skill support per adapter"
