<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# environments: Spec Packages and Environments

## Intent

The published package manager defines a release's format, the files of an environment, resolution, installation, registry operations and placement of its specs and skills.
The command line runs it on the selected folder [[cli-1](cli.md#cli-1)].

## External Behavior

### The Format

#### environments-1

When the package manager reads a release — from the registry, a Git commit, a path source's folder [[environments-2](#environments-2)], or the app's own built-in spec package — it shall accept it only as a folder in the release layout with a `meta.yaml` manifest of `format: 2`, refusing any other with its reasons ([DR-104](../decisions/104-spec-package-format-and-client-environments.md)):

| Path in a release | Content |
| --- | --- |
| `meta.yaml` | the manifest |
| `README.md`, `LICENSE` | optional description and license |
| `sources/<language>/<id>/` | source material entered at `SOURCE.md`, attachments beside it |
| `specs/<language>/<pkg>.md` | the one spec file, with its sections, item ids and citations kept whole |
| `skills/<language>/<id>/` | an Agent Skills folder [[1]] whose `SKILL.md` name is `<id>` |
| `playbooks/<language>/<id>/` | a playbook in Playbook's native layout: the text the compiler reads, its compiled module and what the compiler wrote beside them, except the compiler-owned paths below, which a folder read as a release leaves out |
| `applets/<id>/` | a static web application entered at `index.html`, a regular file at the folder's root, every file beside it served as it is ([DR-161](../decisions/161-an-applet-is-a-page-the-ide-serves.md)); a folder without that entry is refused naming the applet |

| Compiler-owned path under `playbooks/<language>/<id>/` | Purpose |
| --- | --- |
| `.slc/` and `.slc-verify/` at any depth | build history and verifier support |
| `<id>.fsm.bundle.mjs` at that folder's root | compile-time machine introspection |
| `<id>.playbook/<id>.<check>.test.ts`, where `<check>` is `fsm.coverage`, `fsm.introspect`, `gears-fsm` or `prompt-contract` | generated verification tests |

| `meta.yaml` field | Content |
| --- | --- |
| `format` | `2` |
| `org`, `name`, `version` | lowercase kebab-case names of at most 64 characters, and a Semantic Versioning 2.0.0 version [[2]] |
| `description`, `license`, `repository` | a description and the license, both required to publish [[environments-59](#environments-59)], and an optional repository URL |
| `dependencies` | optional: `<org>/<pkg>` to a version requirement [[environments-4](#environments-4)] |
| `provides` | optional: the artifact kinds an environment is offered, a list; absent, every kind the release holds ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)) |
| `artifacts` | artifact id to `{kind, language, from, requires, generated-by}` |

- `kind` is one of the five kinds; `language` is a BCP 47 tag [[3]] naming the artifact's original folder, absent for an applet, the artifact's other language folders being its translations; `from` and `requires` name artifact ids of the same release; `generated-by` is an optional `{agent, model}`; an `x-` prefixed field is ignored and any other unknown field refused;
- a release provides an artifact when `provides` is absent or lists its kind, no sibling names it in `from`, and no sibling of another kind names it in `requires` — such an artifact is its sibling's support, whatever `provides` lists; a `provides` that is not a nonempty list of the five kinds is refused ([DR-174](../decisions/174-what-a-package-provides-is-placed.md));
- the manifest and the folders name the same artifacts and languages; every file lies under one artifact or is one of the three root files; a release has at most one spec, whose id is `<pkg>`; a skill's id is its Agent Skills name [[1]], a playbook's id its Playbook id and an Agent Skills name as well, and no skill and playbook share an id; a translated spec keeps the original's item ids;
- a path is portable: components of at most 255 bytes, no control characters, none of `/ \ : * ? " < > |`, no trailing dot or space, no Windows device name [[4]], unique after NFC and case folding; a link or special file is refused;
- a release keeps, per file, its path, its bytes and one executable flag.

### Requests and the Lock

#### environments-26

The package manager shall keep an environment at its root as `spex.yaml` and `spex.lock` at the root and the installed files, the generated skills, the install record and the placement record under `<root>/.spex/`, reading them at each use and writing them there, never staging, committing or ignoring the two files or a spec an install placed [[environments-41](#environments-41)] in a working folder's Git ([DR-113](../decisions/113-a-projects-environment-lives-in-its-working-folder.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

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

The package manager shall read an environment's `spex.yaml` [[environments-26](#environments-26)] as exactly `{format: 1, language?, space?, registry?, packages}` — an optional preferred language, the optional origin of the environment's instance [[storage-2](storage.md#storage-2)], and `<org>/<pkg>` to one request — refusing a `format` it does not know and a `space` or `registry` that is no canonical service origin ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

| Source | Fields | Meaning |
| --- | --- | --- |
| registry | `version` | a version requirement [[environments-4](#environments-4)], met from the registry |
| path | `path` | a folder inside the environment's path root, by a path relative to it, used in place |
| Git | `git`, `rev`, optional `path` | a repository an instance or this device's Git can read, at a branch, tag or commit, with an optional folder inside |

- a request names exactly one source and may add `select`, a list of `{artifact, language}`, and `alias`, the id of a skill, playbook or spec to the Agent Skills name its skill is placed under;
- an environment's path root is its root [[environments-26](#environments-26)];
- a spec package under development lives at `spex-packages/<org>/<pkg>/` under the root and is requested by that path [[environments-59](#environments-59)];
- a direct request fixes the source of that spec package for everything that requires it; every other spec package comes from the registry.

#### environments-3

The package manager shall write and read an environment's `spex.lock` [[environments-26](#environments-26)] as exactly `{format: 1, requests, packages}` — a SHA-256 digest of the `spex.yaml` it resolved, and `<org>/<pkg>` to one resolution — refusing a `format` it does not know ([DR-104](../decisions/104-spec-package-format-and-client-environments.md)):

| Resolution field | Content |
| --- | --- |
| `source` | the exact source: `{registry, version, checksum}`, `registry` naming the package service by its origin [[environments-5](#environments-5)]; `{path, version, dependencies, requires}` as the path's manifest states them; or `{git, commit, path?}` |
| `required-by` | the spec packages that required it, `[]` for a direct request alone |
| `artifacts` | each selected artifact id to `{language, fallback}`: its chosen language and whether that was a fallback |
| `files` | every selected file as `{path, sha256, executable}`; empty for a path source |
| `exports` | placed Agent Skills name to artifact id |

- installing an existing lock resolves nothing and preserves its bytes; a resolution writes the lock under the version it read [[environments-5](#environments-5)].

#### environments-4

When the package manager matches a version requirement, it shall accept exactly the three forms below and no other, ignoring build metadata and admitting a prerelease only where the requirement itself names a prerelease of the same `major.minor.patch` [[2]]:

| Form | Example | Satisfied by |
| --- | --- | --- |
| exact | `1.2.3` | that version only |
| caret | `^1.2.3` | that version up to the next major; for major zero, the next minor; for major and minor zero, the next patch |
| tilde | `~1.2.3` | that version up to the next minor |

### Resolution

#### environments-5

When asked to resolve an environment's requests, the package manager shall resolve the requested spec packages and everything they require at any depth into one solution — every spec package at one version and every selected artifact in one language, so that every version requirement and `select` entry holds — and write the lock [[environments-3](#environments-3)] ([DR-104](../decisions/104-spec-package-format-and-client-environments.md)):

- a cycle in the dependency graph is allowed and adds nothing;
- caret and tilde never pick a version its publisher yanked; an exact requirement, or installing from the lock, may; nothing picks a version the registry's operator suppressed;
- among solutions the package manager takes the highest, comparing the requested spec packages' versions first, then the rest, each in name order; a newer release lacking a selected artifact never blocks an older solution;
- the environment's registry is asked as [[environments-12](#environments-12)] states, and each spec package resolved from it records it in its resolution, keeping instead the registry the lock records, by its canonical origin, where that names an origin and it resolves to the version and checksum recorded there ([DR-127](../decisions/127-a-home-signed-in-to-several-instances.md));
- a path source resolves to the manifest in its folder [[environments-2](#environments-2)], a Git source to the named commit's manifest, with their dependencies from the registry;
- when no solution exists, the package manager refuses the resolution naming the version requirements in conflict, before anything is installed or run, save that a spec package the registry lists to no reader of it — absent, or private to others — ends the resolution with the registry's answer naming it [[environments-12](#environments-12)];
- the lock is written only while `spex.yaml` still holds the bytes resolved and `spex.lock` the bytes read before resolving, each checked at the instant of the write; a resolution overtaken meanwhile writes nothing, the caller receives a conflict naming the changed file and can retry ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md));
- a resolution that fails, or finds no solution, once either file no longer holds the bytes it read is overtaken in the same way, leaving the current files untouched.

#### environments-6

When a solution stands, the package manager shall select, within it, in this order ([DR-104](../decisions/104-spec-package-format-and-client-environments.md)):

1. artifacts: those a request selects, or all of them by default, plus everything any requiring spec package needs, together with everything they `requires`;
2. languages: for each selected artifact, the language its `select` entry names; else the environment's `language` when the artifact has it; else its original text, recorded as a fallback when another language was wanted;
3. files: the root files and every file of each selected artifact in its chosen language;
4. placements: each provided playbook [[environments-1](#environments-1)] under its id, one skill for each provided skill and each provided playbook under the artifact's id, and for a provided spec the name its generated skill takes where it is placed as one [[environments-8](#environments-8)], `<org>-<pkg>`, or `<pkg>` where that is longer than an Agent Skills name may be [[1]] — each skill under its alias where the request names one ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

- two playbooks with one id, or two placed skill names alike, in one environment are refused naming both, until one is aliased;
- a selected artifact its release does not provide [[environments-1](#environments-1)] is installed with the rest and placed nowhere.

### Installing

#### environments-7

When asked to install an environment, the package manager shall install the lock's selected files under `<root>/.spex/packages/<org>/<pkg>/` at their release paths as copies from the store under the home, atomically ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-251](../decisions/251-installs-copy-from-the-store.md)):

- the store is a cache of verified bytes [[environments-72](#environments-72)]: it keeps each distinct file once under `store/<sha256>`, written once and read-only, and keeps a file while a lock of an environment the home knows [[environments-26](#environments-26)] selects it; an install fetches only the selected files the store lacks, a file's former copy under `store/x/<sha256>`, where an earlier release kept an executable file's bytes, taken first as the stored file where the store lacks it and the copy matches its digest, and copies each selected file out of the store, verified again [[environments-72](#environments-72)], as an ordinary writable file of mode `0755` where the lock marks it executable and `0644` otherwise, sharing nothing with the store or another environment, so a file leaving the store, or an edit in one environment, breaks no other installed tree; `cache/` holds fetched archives and metadata and may be deleted at any time;
- a spec package from a registry is fetched only from the registry its lock records, or one trusted in its place [[environments-70](#environments-70)], at the locked version and checksum, with that registry's credential or anonymously [[environments-68](#environments-68)], a missing source address or unavailable release refusing the install — except the built-in spec package `sublang/playbooks`, which is served first from this device's seed at the locked version where the seed's files carry the digests the lock records for them, its archive's checksum aside, and, where no seed and no registry serves it, is left out of the install as not installed while the rest installs, until a host supplies its matching seed ([DR-127](../decisions/127-a-home-signed-in-to-several-instances.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md));
- a file is fetched by any transport the registry serving it offers — the release archive, or raw files — or from the Git source at the locked commit, and verified against the lock's `files` [[environments-72](#environments-72)]; the portable-path rules [[environments-1](#environments-1)] are re-checked; no code runs;
- a path source copies nothing: its files are used where its path resolves [[environments-2](#environments-2)] — in a working folder, each running its own, or in the global records repository, each device running the copy its clone syncs —; a device lacking the folder reports it missing, and the environment stays otherwise installed;
- the new installed files are complete, prepared privately, before they replace the old ones; a failure before that replacement commits leaves the last files in place and reports its cause;
- removing a staged, obsolete or installed tree, a clone's former tree, or a file from the store, removes the read-only files it holds on every platform, Windows included, where a read-only file is made writable before it is removed, and follows no link: a link or Windows junction it holds, a playbook artifact's engine links among them, is removed itself, what it points to left as it stands; a staged tree's removal failing after a failed install records a diagnostic, the install's own cause reported;
- the replacement commits when the complete new tree stands at `.spex/packages/`; removing the obsolete tree afterward, its install record read or not, is garbage collection, whose failure leaves the new files installed, does not prevent their placement, and records a diagnostic naming the retained tree and cause;
- the install record of a tree of copies holds `format: 2`; a tree whose record holds the former `format: 1`, its files read-only hard links into the store as an earlier release installed them, reads installed [[environments-64](#environments-64)] and runs until the next install replaces it whole with copies;
- the replacement happens only while the root stands, the environment's `spex.lock` [[environments-26](#environments-26)] still holds the bytes installed, and the lock still matches `spex.yaml` and its path sources, checked at the instant before the swap; an install overtaken meanwhile publishes nothing, the last files staying, the caller receives a conflict identifying the changed file, and a root gone meanwhile is never made again ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md));
- the placements of an install are written only while the lock and the installed files still stand as it left them, so no placement mixes two locks; where either changed after the swap, the placements standing are not rewritten, the swapped-in files stay, and the install is overtaken as above;
- a stale lock — its `requests` digest no longer matching `spex.yaml`, or a path source's manifest no longer stating the version, dependencies and `requires` the lock recorded, or lacking an artifact the lock selected — installs and places nothing new: the last files stay, and the package manager reports that resolving again is needed.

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

#### environments-76

When the package manager changes the skills it places in an agent folder, by a placement of an environment's skills [[environments-8](#environments-8)] or the removal of those it placed, it shall change and remove no skill folder the reader put there, whatever its name, even one the reader put in place of a placed skill or while a placement was under way ([DR-124](../decisions/124-skills-reach-every-agent.md), [DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

#### environments-41

When an install runs in a project's environment, the package manager shall place each provided spec as `specs/packages/<pkg>.md` under a root holding `specs/` — one comment line `<!-- Placed by Spex from <org>/<pkg> <version>; an edit makes this file yours. -->`, a blank line, then the release's spec file in its chosen language, written with LF line endings, with its citations rewritten for the tree — recording in the placement record, `<root>/.spex/placed.json` beside the install record, the path written, the release's `<org>/<pkg>` and version and the written bytes' SHA-256, and leave the file the reader's to commit with the code [[environments-26](#environments-26)] ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

- an address `spex:<org>/<pkg>#<id>` [[environments-42](#environments-42)] whose package's spec stands in this `specs/` becomes the relative link to that file's anchor; one whose package's spec does not is removed with its brackets, the phrase it annotated kept, and the install reports each such package with the count of links waiting for it; a same-file citation and a relative link to `meta.md` stay; the placed files are derived again whenever the set of placed specs changes, so a package added later makes its links appear;
- the file at that path is this package's copy where its marker line names this package, and also where the placement record names this package for it and its marker line names no other selected package whose release provides this spec; a file of that basename elsewhere under `specs/` whose marker line names this package neither stands nor blocks; a folder or a link at that path, or a file where that path needs a folder, is no copy and blocks the placement, and a folder or a link elsewhere under `specs/` neither stands nor blocks;
- a file at that path whose bytes equal the derivation is recorded as this package's copy with or without an earlier record, so a fresh clone installs to no diff; one whose bytes equal the hash the placement record last recorded for this package there is rewritten by the derivation; any other that is this package's copy is edited and stands [[environments-57](#environments-57)], its entry in the placement record kept as it was and none made where it has none, reported edited, with the release's version reported waiting under `.spex/` where its marker line, if that names this package, else the record, names another version;
- a file at a path the placement record names that is still the copy of the package named there, where that package is no longer selected or its release no longer provides the spec, leaves while its bytes equal the hash recorded, and otherwise stands [[environments-57](#environments-57)], reported edited, its entry going from the placement record; an entry whose path no longer holds that package's copy goes, no edit reported for it;
- a file at that path that is not this package's copy, or a file of that basename elsewhere under `specs/` whose marker line does not name this package, blocks the placement, judged once the copies leaving in this install have left, the package reported blocked and nothing else, naming the file, and this package's copy standing at the path is then neither rewritten nor removed and keeps its entry in the placement record as it was; of the selected packages whose releases provide a `<pkg>` spec, where no copy of theirs stands there, the first by `<org>` is placed and each other reported blocked, and where one's copy stands there and no such file blocks it the standing copy's rule decides [[environments-55](#environments-55)];
- a root holding no `specs/` places no spec, reported naming `spex scaffold`;
- `specs/` holds no address: a placed file's links are relative or absent, as the project's own files' are.

#### environments-55

While a package's copy stands at `specs/packages/<pkg>.md` [[environments-41](#environments-41)], with that package still selected, its release still providing the spec and no file blocking its placement [[environments-41](#environments-41)], when an install runs in a project's environment, the package manager shall leave that copy in place as that package's and report exactly the other selected packages whose releases provide a `<pkg>` spec as blocked at that path ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

#### environments-57

While the bytes of a file at `specs/packages/<pkg>.md` do not match the derivation this install would place there and its SHA-256 does not match the hash last saved for that path in the placement record [[environments-41](#environments-41)], when an install runs in the project's environment, the package manager shall leave the file in place and unchanged, whether or not the lock includes the package, its release provides the spec, or a placement record exists ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

#### environments-67

While the placement record, a file at a path a provided spec takes, a selected package whose files are not here would take [[environments-8](#environments-8)] or the placement record names, a file of a provided spec's basename under `specs/`, or `specs/` or a folder under it searched for one [[environments-41](#environments-41)] stands and cannot be read, when an install runs in the project's environment under a root holding `specs/`, the package manager shall fail the install naming such a file or folder, placing and reporting no spec whatever else is required of an install [[environments-41](#environments-41)] [[environments-55](#environments-55)], before it writes or removes any placed spec or the placement record, so the next install that can read it places as though the failed one had not run ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

#### environments-42

When the library builds a release's spec from a project's spec file [[cli-23](cli.md#cli-23)], it shall write the file with LF line endings and each citation rewritten for the release, where an address `spex:<org>/<pkg>#<id>` cites another release's spec item and stands only inside a release — `spex-packages/`, the registry, `.spex/` ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

- a relative citation into the same file becomes a same-file citation, `[[<id>](#<id>)]`;
- a relative citation whose target file is `<pkg>.md` of exactly one package under development at `spex-packages/`, or the placed spec of a package installed by this environment by the placement record [[environments-41](#environments-41)], becomes `[[<id>](spex:<org>/<pkg>#<id>)]`, that package's; one `<pkg>.md` two packages under development claim is removed as below, the warning naming both;
- a relative citation whose target is a spec of no package is removed with its brackets, the phrase kept, and reported as a warning naming the citing item and the target;
- a relative citation whose target is `meta.md` at the specs root is kept, written as the link from `specs/packages/`, where the placed spec stands [[environments-41](#environments-41)], since the scaffold puts that file in every tree;
- a decision record's link keeps its text and loses its link, reported as a warning naming the citing item and the record;
- nothing else in the file changes, and the project's own file is not written.

#### environments-44

When an install runs in a project's environment, the package manager shall keep `spex.yaml`, `spex.lock` and `specs/packages/*.md` at LF line endings on every checkout by appending to the root's `.gitattributes` each of the lines `spex.yaml text eol=lf`, `spex.lock text eol=lf` and `specs/packages/*.md text eol=lf` it lacks, the rest of the file kept and the file left the reader's to commit [[environments-26](#environments-26)] ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)):

- a checkout whose Git converts line endings — Git for Windows by default — then holds the bytes the lock's `requests` digest [[environments-3](#environments-3)] and the placement record [[environments-41](#environments-41)] were taken over, so a fresh clone installs to no diff;
- the global environment, whose spex repository carries its own rules, writes none.

### Authoring and Publishing

#### environments-59

When given a package name for preview or publication, the package manager shall capture the named release from the environment's development folder and validate the bytes before upload ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- a publish names a spec package `<org>/<pkg>` and uploads the declared release files of its folder — the folder of the environment's path request for that name where it has one, else `spex-packages/<org>/<pkg>/` — only, after the same checks the library makes on a release [[environments-1](#environments-1)], to the selected registry [[environments-38](#environments-38)] as the account holding a registry-scoped grant at that unchanged origin [[environments-68](#environments-68)] ([DR-127](../decisions/127-a-home-signed-in-to-several-instances.md)); a folder whose manifest names another spec package is refused naming both [[environments-74](#environments-74)];
- publication may explicitly supply an org and a nonempty trimmed single-line license for a release snapshot, its preview naming both; the snapshot changes only its captured `meta.yaml`, leaving the source package, its folder, environment requests and lock unchanged;
- a publication validates and uploads the same captured release bytes, refusing a source changed while capturing; a preview returns the archive checksum, uploads nothing and writes no source or environment file;
- a manifest without a `description` or a `license` after any explicit publication fields, which the registry requires, is refused naming each missing field before any upload, its preview included;
- a root may hold any number of spec packages under development, two orgs' packages of one name apart.

#### environments-74

When the package manager is given a spec package name `<org>/<pkg>` for publication, `<org>` being the org that publication explicitly supplies where it supplies one [[environments-59](#environments-59)], the package manager shall upload no release whose manifest names another spec package, whatever the folder's `meta.yaml` names as the publication begins or comes to name while it runs ([DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)).

#### environments-47

When a publication or its preview is requested, the package manager shall establish the org's publishing status before offering a checked preview or uploading, using the selected registry's current authorized namespaces [[environments-27](#environments-27)] and its registry grant [[environments-38](#environments-38)] ([DR-200](../decisions/200-publishing-names-need-registry-authority.md)):

| Registry grant and answer | Outcome |
| --- | --- |
| signed in, the publication's org is a listed `name` | checked preview reports `orgVerified: true`; an upload proceeds to the registry's final authorization |
| signed in, the org is absent, including a valid empty list | refuse with `<origin>/account/orgs?scope=registry` as the claim destination, uploading nothing ([DR-202](../decisions/202-registry-guidance-keeps-account-scope.md)) |
| signed in, the registry rejects an expired or revoked grant | refuse with the existing sign-in failure and grant-refusal handling [[environments-12](#environments-12)], uploading nothing |
| signed in, authorization cannot be read or is malformed | refuse as unable to check, never as an empty authorization list, uploading nothing |
| signed out, preview requested | validate the local release [[environments-59](#environments-59)] and report `orgVerified: false`, uploading nothing |
| signed out, upload requested | refuse as needing registry sign-in, uploading nothing |

- Every signed-in preview and upload reads authorization afresh, so a prior successful preview grants no right to a later upload.
- A namespace's `path` or provider name grants no permission to an org absent from the listed `name` values.

#### environments-27

While the home holds the selected registry credential, when the package manager asks the registry for the orgs its account may publish to, it shall send one `GET /api/v1/account/orgs` to that registry presenting its registry-purpose app token [[environments-68](#environments-68)], and take a `200` whose `orgs` lists each org's `name`, its provider namespace `path`, the account's `role` and optional identity `provider`, independent of Space affiliation, sorted by name, as the answer ([DR-120](../decisions/120-the-instance-is-the-space.md), [DR-127](../decisions/127-a-home-signed-in-to-several-instances.md)):

- the library’s org lookup defaults to a two-second timeout, accepts a caller-supplied timeout, and returns no answer on failure or timeout, distinct from an empty list returned by the registry;
- publishing-rights checks [[environments-47](#environments-47)] wait up to thirty seconds and refuse with a readable error when the registry grant is missing or the registry gives no valid answer, preserving a valid empty `orgs` list as a successful empty answer.

### Sources

#### environments-12

When the package manager resolves or installs from a registry, it shall read the registry's version index for every spec package of the graph, read a version resource only for each version it picks, fetch files by the raw-file URLs or the release archive, and use the registry credential [[environments-68](#environments-68)] when held, including for an older lock [[environments-70](#environments-70)] ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-127](../decisions/127-a-home-signed-in-to-several-instances.md)):

- the access secret is kept current before each call [[git-host-31](git-host.md#git-host-31)], and an answer that it expired is reported as a failure of that operation; a private namespace the account may read installs and a public one needs no credential;
- the registry answering `invalid_token`, `token_revoked` or `reauth_required` removes only the credential its call presented [[git-host-31](git-host.md#git-host-31)], while it is still the pair stored [[storage-66](storage.md#storage-66)], and fails that call;
- a release whose `format` the package manager does not know is refused naming it; a registry answer the package manager cannot read, or a digest that does not match [[environments-72](#environments-72)], installs nothing and is reported;
- the Git host controls who reads a spex repository and the registry who downloads; neither grants the other, so a person lacking the registry's permission is told which spec package they cannot fetch.

#### environments-68

When the package manager calls a registry, it shall send either no credential or only a registry-purpose credential issued by the receiving origin, never a Space grant even at the same origin or a token from another origin ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)).

#### environments-13

When the package manager resolves or installs a Git source, it shall fetch the repository at the named `rev` with the credential the caller supplies for that repository, using this device's Git credentials where none is supplied, record the commit, read the manifest at the optional `path`, digest every file at resolution and install from those bytes ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-127](../decisions/127-a-home-signed-in-to-several-instances.md)):

- a `rev` naming a branch or tag resolves to its commit at resolution and the lock holds the commit alone;
- where no credential is supplied, a public repository still installs and a private one reports Git's refusal;
- A repository is mirrored once under `cache/`, cloned beside its mirror and renamed into place, a fetch of the same process finding the mirror made meanwhile keeping that one; a clone so staged and left over, or a mirror without `HEAD` it replaces, is removed on every platform, Windows included, Git's read-only objects among its files, a staged clone's removal failing recording a diagnostic, the fetch's own outcome reported.
- On Windows, Git-source commands select Git's `core.longpaths=true` for that command only, so the mirror's pack and reference files remain usable below long cache roots without changing system, user or repository configuration ([DR-180](../decisions/180-windows-git-source-long-paths.md)).
- A Git-source archive disables ambient automatic line-ending conversion for that command only, so a device's checkout preference does not rewrite the release bytes ([DR-180](../decisions/180-windows-git-source-long-paths.md)).

#### environments-45

When the package manager reads a Git source's files at resolution or install, it shall read them as the repository's own content and attributes alone determine them, with no line-ending conversion this device's Git is set to apply, so a lock resolved on one device installs on every other ([DR-104](../decisions/104-spec-package-format-and-client-environments.md)).

### Listing

#### environments-64

When inspecting an environment for a caller, the package manager shall derive its requests, exact locked sources and selected versions, placements, missing path sources, and lock staleness from the root as it currently stands [[environments-26](#environments-26)]:

- a registry or Git package reads installed only when the install record matches its locked source, files and artifacts and each selected file exists [[environments-7](#environments-7)];
- a provided spec reads placed, edited with the release awaiting placement where known, blocked, or waiting for `specs/`, with the counts of links waiting for other packages [[environments-41](#environments-41)], and the inspection fails naming the path where an install would [[environments-67](#environments-67)];
- a read of a missing manifest or installed tree creates neither.

#### environments-65

When adding or removing a package request, the package manager shall edit the environment's `spex.yaml` [[environments-2](#environments-2)] under the revision it read, preserving other keys, their order and comments, and refusing a changed file before replacing it ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)).

#### environments-38

The package manager shall select the package service independently from Space, using the canonical `registry` origin in `spex.yaml`, else `https://spex.sublang.ai`, for resolution, search, default publishing and account context, with credentials scoped to that registry [[environments-68](#environments-68)] for private reads, publishing and authorized namespaces ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)):

- new manifests explicitly name the public registry as `registry`; existing manifests without that field select it without being rewritten by a read;
- `space`, the home's default or signed-in instances, account names, project keys and placement changes select no registry or publishing namespace;
- exact installs ask only the lock's recorded registry, or one trusted in its place [[environments-70](#environments-70)], verifying the locked version, checksum and file digests without rewriting source origins;
- an explicit registry choice remains unchanged across Space placement and execution-place changes; changing that choice preserves existing lock provenance, and package resolution retains exact source identity as [[environments-5](#environments-5)] states;
- existing credentials remain assigned to their original purpose, never promoted or copied between purposes, and a registry refusal signs out no Space [[git-host-31](git-host.md#git-host-31)];
- selecting a registry does not change the credential used to fetch a Git source: the package manager uses the credential its caller supplies for that repository or falls back to this device’s Git [[environments-13](#environments-13)].

#### environments-39

When a host discovers package services, the shared registry client shall read the public registry descriptor from `GET /api/v1/registry` as `{origin, display_name, providers}` and its public Space directory from `GET /api/v1/spaces` as `{spaces: [{origin, display_name, sign_in}]}`, validating canonical origins and string lists, presenting no credential and conferring no credential trust from a directory entry ([DR-168](../decisions/168-independent-package-registry.md)).

## Internal Behavior

#### environments-16

The library shall keep the agent folder table that placements read [[environments-8](#environments-8)] as one data file naming, per agent Spex drives, the home folder that shows the device has it, whether playbook skills go there, and that agent's project-level folder relative to a working folder and user-level folder relative to the user's home as Cligent's published native-skill support states them [[5]] ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-124](../decisions/124-skills-reach-every-agent.md), [DR-130](../decisions/130-playbook-17-11-0-cligent-0-36-0-slc-0-19-0-adoption.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

| Agent | Home folder | Project-level | User-level | Playbook skills |
| --- | --- | --- | --- | --- |
| `claude` | `~/.claude` | `.claude/skills` | `~/.claude/skills` | yes |
| `codex` | `~/.codex` | `.agents/skills` | `~/.agents/skills` | no |
| `gemini` | `~/.gemini` | `.agents/skills` | `~/.agents/skills` | no |
| `kimi` | `~/.kimi-code` | `.agents/skills` | `~/.agents/skills` | no |
| `opencode` | `~/.config/opencode` or `~/.local/share/opencode` | `.agents/skills` | `~/.agents/skills` | no |

- a project's root receives each project-level folder, whatever agents the device has, and two folders a link makes one are written once, taking playbook skills where either does; a user-level folder is written only where the home folder of an agent reading it exists on this device, so Spex never creates an agent's own home folder, and the global user-level placement runs only for the default home or one the shell names as the person's, never for a scratch home;
- the generated skill for a playbook is a `SKILL.md` whose `name` is a YAML string and whose `description`, within the Agent Skills limit of 1024 characters [[1]], says that it starts the playbook, naming its id and spec package, through Spex in the working folder and that it is not for an agent already playing a role in a playbook, and whose body tells the agent to run the playbook's command through Spex in the working folder, naming the spec package, version and playbook id, then tells an agent already inside a Spex session as a player of a playbook, given a role and a step, that the skill does not apply and to do that step, and nothing else;
- the generated skill for a spec is a `SKILL.md` whose `name` is a YAML string and whose `description`, within the Agent Skills limit of 1024 characters [[1]], names the spec package, its version and the manifest's `description` where it has one, and whose body names the org, name, version and that description and tells the agent the spec is the `<pkg>.md` beside it, and nothing else.

#### environments-30

When a placement mirrors a skill into an agent folder [[environments-8](#environments-8)], the package manager shall leave a folder whose files already match as it is and replace a changed one whole, renaming a complete copy staged beside the agent folder into place and restoring the replaced one where that rename fails, so a run reading the folder meanwhile never finds a skill half-written, a changed one being absent only between two renames ([DR-124](../decisions/124-skills-reach-every-agent.md)).

#### environments-78

When a placement writes a skill folder into an agent folder [[environments-8](#environments-8)], the package manager shall write in it, beside the skill's files, a file `.spex-placed` saying that Spex placed it, and take a folder there as one it placed only where that file stands in it and the agent folder's `.spex-exports.json` names it, so a folder the reader put where a skill was placed stays the reader's [[environments-76](#environments-76)] ([DR-124](../decisions/124-skills-reach-every-agent.md)):

- each placement records in `.spex-exports.json`, with `format: 2`, the names it wrote there;
- a placed folder whose other files the reader changed is still one it placed, written again whole [[environments-30](#environments-30)] where the skill is still placed there, and removed where it no longer is;
- a folder named by a `.spex-exports.json` of `format: 1`, which a version marking no folder wrote, is taken as placed without the file, so the next placement there writes it again with the file.

#### environments-18

The library shall ship a stand-in registry in its public testing export: an in-process HTTP server serving the registry's version index, version resources, raw files and release archives from a directory of releases, answering at each stand-in instance set to relay to it, so one registry may stand behind several instances, with scripted yank, suppression, private namespaces honouring registry-purpose tokens alone, a scripted `token_revoked` answer to one registry grant, the orgs listed for a registry-purpose app token — any other token, or none, refused `401` — answered after a scripted delay, and a publish endpoint that checks the release archive against the package format [[environments-1](#environments-1)], requires the published name and version to match its manifest, and stores the archive only when its publishing fields are valid [[environments-59](#environments-59)].

## Verification

#### environments-19

When an integration suite reads releases from a fixture directory, it shall assert the format's acceptance and refusals [[environments-1](#environments-1)]: a release with every kind and two languages accepted whole; a playbook's compiler-owned paths omitted while its source, module, rebuild inputs, editable intermediates and unrelated test and bundle files remain; a manifest without `format: 2`, an unknown field, a file under no artifact, a folder without a manifest entry, a skill whose `SKILL.md` name differs from its id, a skill and a playbook sharing an id, a translation whose item ids differ, a `provides` that is not a nonempty list of the five kinds, an applet without `index.html` at its folder's root, a non-portable path and a link each refused naming the reason.

#### environments-20

When an integration suite resolves fixture requests against the stand-in registry [[environments-18](#environments-18)], it shall assert:

- exact, caret and tilde requirements admit and refuse the versions of the table, prereleases only when named [[environments-4](#environments-4)];
- a two-level graph resolves to the highest solution reading the version index alone, a yanked version is skipped by caret and taken by exact, a suppressed one never, and a cycle resolves [[environments-5](#environments-5)];
- conflicting requirements are reported by name before anything is installed [[environments-5](#environments-5)];
- a `select` entry, the environment's `language` and the original text choose the language in that order with the fallback recorded; what a playbook `requires` is selected with it; two skills of one name are refused until one is aliased; a spec's skill name is `<org>-<pkg>`, `<pkg>` where `<org>-<pkg>` is longer than 64 characters, and its alias [[environments-6](#environments-6)];
- a lock recording a release's registry by another spelling of an origin, resolved again where that release reproduces its version and checksum, keeps the origin in its canonical form, and one recording a path, a file URL, a user or no URL records the registry asked [[environments-5](#environments-5)] [[environments-3](#environments-3)];
- the lock written is exactly the encoding of [[environments-3](#environments-3)] and installing from it on a second scratch home resolves nothing and yields byte-identical `.spex/packages/` [[environments-3](#environments-3)] [[environments-7](#environments-7)].

#### environments-21

When an integration suite installs locked environments on a scratch home, it shall assert:

- every selected file lands under the root's `.spex/packages/` with its bytes and executable flag, `.spex/.gitignore` holding `*`, the store holds each distinct file once, read-only, whichever paths and executable flags select it, each installed file an ordinary writable file sharing nothing with the store, a wrong digest installs nothing and is reported, a file of the release archive at the locked checksum among them [[environments-72](#environments-72)], `cache/` deleted mid-way is rebuilt, and an installed tree reads whole after its store files are removed [[environments-7](#environments-7)] [[environments-26](#environments-26)];
- two environments installing one file hold independent copies: an edit of one's, and its tree's removal, leave the other's file and the stored file as they were [[environments-7](#environments-7)]; a stored file changed behind the store installs nothing, is removed and reported, and the next install fetches it again [[environments-72](#environments-72)]; a lock updated to a newer release fetches only the files the store lacks [[environments-7](#environments-7)];
- the replacement is atomic: a failure between fetch and replace leaves the previous files whole and retains its primary cause; where a readable but nonwritable old tree prevents its removal after replacement, the new files stay installed and are placed in the working folder, the obsolete tree retained with its cause reported [[environments-7](#environments-7)];
- a changed `spex.yaml`, a changed path-source manifest and a path source lacking a selected artifact each mark the lock stale, install nothing new and report resolving again [[environments-7](#environments-7)];
- a path source is used in place, a second working folder of the same project runs its own copy, and a device whose working folder lacks it reports it missing [[environments-7](#environments-7)];
- a Git source at a branch resolves to its commit, installs from that commit through the stand-in host's credential, and the lock holds the commit alone [[environments-13](#environments-13)];
- an existing Git lock selecting compiler-owned files installs those files at their locked digests without changing the lock, and a registry archive holding them is read and installed whole [[environments-3](#environments-3)] [[environments-7](#environments-7)];
- a Git source resolved with this device's Git set to convert line endings to CRLF locks each file at the digest of the bytes the repository holds, and a second home installs that lock from the repository with those bytes [[environments-45](#environments-45)];
- a private namespace at the stand-in registry installs with its registry-purpose app token and refuses without one, including where only a Space token is held [[environments-68](#environments-68)], naming the spec package, a resolution with no token ending in the registry's answer, not a conflict [[environments-12](#environments-12)] [[environments-5](#environments-5)].

#### environments-54

When the CLI integration suite fetches one real Git source twice concurrently into a scratch cache on Linux, macOS and Windows, it shall verify that both fetches resolve the same commit and leave one mirror with Git’s read-only objects and no staged clone [[environments-13](#environments-13)].

#### environments-22

When an integration suite places an installed environment's skills into a working folder with the library's agent table, it shall assert:

- each selected skill stands in the root's `.spex/skills/<name>/` and in the folder's `.claude/skills/<name>/` and `.agents/skills/<name>/`, an aliased one with its `name` rewritten as a YAML string even where YAML would read the alias as another type, the folder's `.git/info/exclude` listing them, and the global skills in the scratch user home's `.claude/skills/` and, once an agent reading it has a home folder there, `.agents/skills/` [[environments-8](#environments-8)] [[environments-16](#environments-16)];
- where the working folder's `.agents/skills` links to its `.claude/skills` before that folder exists, a placement, and a second one, leaves every skill and the playbook's generated skill standing there [[environments-16](#environments-16)];
- a generated skill per playbook stands in `.claude/skills/` and not in `.agents/skills/`, and a generated playbook's or spec's `name` stays the string it is placed under even where YAML would read it as another type [[environments-16](#environments-16)]; it names the spec package, version and id and runs that playbook in the working folder [[environments-8](#environments-8)] [[environments-16](#environments-16)], its `description` within 1024 characters and saying it is not for an agent already playing a role in a playbook, and its body ending by sending such a player back to the step it was given [[environments-16](#environments-16)]; the project's and the global skill of one name both stand [[environments-8](#environments-8)] [[environments-16](#environments-16)];
- a path source's spec requested in the global environment stands as a generated skill under `<org>-<pkg>` in the scratch user home's `.claude/skills/`, its `<pkg>.md` byte-equal to the clone's spec file and its `SKILL.md` naming the org, name, version and description [[environments-8](#environments-8)] [[environments-16](#environments-16)];
- a folder the reader put under a placed name in the working folder's `.agents/skills/`, and one in the user home's `.agents/skills/`, stands byte for byte while the skill stands in each other agent folder, and a placement into a working folder whose `.agents/skills` links to its `.claude/skills` leaves such a folder there as it is [[environments-8](#environments-8)];
- each folder a placement writes into an agent folder holds `.spex-placed` [[environments-78](#environments-78)]; a folder the reader put where a skill was placed stands byte for byte through a later placement of that skill, reported left out of that agent folder alone, through one that no longer selects it and through the removal of the placed skills, and one the reader puts under a free name while a placement copies that skill stands byte for byte, reported left out of that agent folder alone [[environments-76](#environments-76)]; a placed folder the reader edited is written again, and one a manifest of `format: 1` names is written again with the file [[environments-78](#environments-78)];
- a later placement removes a skill the lock no longer selects and leaves a reader-placed skill beside it [[environments-8](#environments-8)], leaves an unchanged skill's files as they were, stands a changed skill whole with no staging copy left behind, and, where the changed skill cannot be moved or renaming its new copy in fails, leaves the previous one standing whole [[environments-30](#environments-30)];

#### environments-28

When the CLI integration suite requests authorized orgs from the stand-in registry [[environments-18](#environments-18)], it shall verify that the library makes one request, returns a valid list sorted by name, and returns no answer for an absent or refused grant, an unavailable registry or a response delayed beyond the default two-second timeout [[environments-27](#environments-27)].

#### environments-40

When a real package-library integration uses an HTTP fixture with separate grants, it shall verify explicit and missing-registry manifests selecting the independent registry, public reads without a grant, private reads with a registry grant alone [[environments-68](#environments-68)], no package request to an unrelated default registry or signed-in Space during an exact install [[environments-70](#environments-70)], exact legacy locked-source preservation, and no credential fallback to signed-in Spaces or source rehoming on placement [[environments-38](#environments-38)], and unauthenticated descriptor and directory reads [[environments-39](#environments-39)].

#### environments-43

When an integration suite installs, into a scratch project holding a scaffolded `specs/`, a stand-in registry package providing a spec whose release cites a second package's spec and a third's by address, it shall assert: the spec placed at `specs/packages/<pkg>.md` with the second's citation as a relative link once the second is installed too, and the third's removed with the install reporting the third and one link waiting [[environments-41](#environments-41)]; a hand-edited copy left standing [[environments-57](#environments-57)] and reported edited across an update to a newer release, whose file stands under `.spex/` [[environments-41](#environments-41)]; a project file of the same basename blocking the placement, reported, the links of other placed specs to an untouched copy standing through such a block kept, and that copy following its release once that file is gone [[environments-41](#environments-41)]; a copy whose marker line names one selected package and whose record another read as the copy of the package its marker line names, the links to it resolving and the other reported blocked [[environments-41](#environments-41)]; a file whose marker line names a selected package standing where the record names a package the lock no longer holds read as the selected package's alone, nothing reported edited [[environments-41](#environments-41)]; one standing where the record names a selected package whose files are not here read as the copy of the package its marker line names, the path not held for the other and the links to the other waiting [[environments-41](#environments-41)]; one whose marker line names a selected package whose files are not here and whose lock entry selects no such spec read as the copy of the package the record names, its entry kept [[environments-41](#environments-41)]; an install and an inspection going on where a file at the path of such a package's skill cannot be read [[environments-67](#environments-67)] [[environments-64](#environments-64)]; a folder or a link standing where a recorded copy stood read as no copy, the links to it waiting, its entry gone and nothing reported edited once its package leaves, one at a provided spec's path blocking its placement and one of its basename elsewhere not [[environments-41](#environments-41)]; an install [[environments-67](#environments-67)] and an inspection [[environments-64](#environments-64)] each failing naming the path where a placed copy, a file of its basename, a folder under `specs/` or the placement record cannot be read, no file and no record changed, a copy that would have left still standing, and the untouched copy following its release once it can be read [[environments-67](#environments-67)]; a removal taking an unedited copy and keeping an edited one [[environments-57](#environments-57)], reported [[environments-41](#environments-41)]; a root without `specs/` reporting `spex scaffold` and placing no spec [[environments-41](#environments-41)]; two selected packages of one `<pkg>`, neither's copy standing there, the first by `<org>` placed and the second reported blocked [[environments-41](#environments-41)]; the placed file opening with the marker line naming the package and version [[environments-41](#environments-41)]; the project's `.gitattributes` holding the three LF rules [[environments-44](#environments-44)]; a second scratch clone holding the committed copy, `spex.yaml` and `spex.lock`, whose first install rewrites nothing and records the copy as the package's, and a copy committed at a newer release's version read as the package's, not edited, on a device whose record held the older hash [[environments-41](#environments-41)]; a citation of `meta.md` kept as it is in both directions [[environments-41](#environments-41)] [[environments-42](#environments-42)]; a release listing `provides: [skill]`, and one whose playbook is `from` its spec, placing no spec and no support skill [[environments-1](#environments-1)] [[environments-6](#environments-6)]; the global environment writing the generated skill instead [[environments-8](#environments-8)]; and a project's spec file built into a release with its same-file citation kept, an installed package's spec cited by address, a local spec's citation removed and a decision record's link reduced to its text, each reported, the project's file unchanged [[environments-42](#environments-42)].

#### environments-46

When the Windows integration suite fetches and reuses a real Git source below a cache root whose mirror pack paths exceed the legacy Windows path bound, it shall assert the expected commit and exported file bytes, with the source repository's configuration unchanged [[environments-13](#environments-13)].

#### environments-50

When the command line adds and installs a stand-in registry package in a project folder that grants another principal access, the integration suite shall assert that `spex.yaml`, `spex.lock`, the installed files and the placement record are written [[environments-49](#environments-49)]:

- on Windows, a root granting built-in Users read and execute access, inherited by what it holds, and the new files carrying that inherited grant [[environments-49](#environments-49)];
- on POSIX, a root of mode `0755`, a new `spex.lock` and placement record of mode `0644`, and an existing `spex.yaml` of mode `0664` keeping it across the add [[environments-49](#environments-49)].

#### environments-63

When the integration suite uses the packed package library to add, inspect and publish a project package against a stand-in registry, it shall verify that request edits preserve the reader's comments and unrelated keys and refuse stale revisions [[environments-65](#environments-65)], the resulting lock and placement files give the installed version, source and placement status [[environments-64](#environments-64)], the preview records the captured files, checksum and publishing status with no upload, and publication uploads the same release bytes it validated [[environments-59](#environments-59)] [[environments-47](#environments-47)].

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

When `spex verify` checks calls to registries, it shall find that each request carries only credentials allowed for its destination [[environments-68](#environments-68)] at every step it tries, reading the rule by these cases:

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

When `spex verify` checks an install in a project whose `spex.yaml` names one of two origins, `acme.test` or `zeta.test`, as its registry and its Space, and whose lock records the private package `team/kit` 1.0.0 from the registry at one of them, both registries holding that release and each serving it only to its own registry sign-in, the install run either by `spex install`, which trusts no origin in another's place, or by a host of the library that trusts one of the two origins in the place of the lock's registry, before and after the person signs in at either origin to its registry, its Space or both, it shall find that the code keeps the rule that an install asks about a package only the registry its lock records or an origin its host trusts in that registry's place [[environments-70](#environments-70)] at every step it tries, reading the rule by these cases:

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
- forbidden — the project's registry is asked beside the trusted one: the same sign-in and install, the install asking `zeta.test` and `acme.test`.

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

#### environments-77

When `spex verify` checks installs into a project that is also the user's home, of the project's environment or of the global one, each with a lock selecting the `kit` skill, the `tool` skill, both or neither, of one package, and the removal of the project's placed skills, around which the reader puts a skill folder of their own in `.claude/skills/` or `.agents/skills/`, changes a file in a folder there or removes one, or puts a folder there while an install is placing a skill, it shall find that the code keeps the rule that the package manager changes and removes no skill folder the reader put there [[environments-76](#environments-76)] at every step it tries, reading the rule by these cases, in each of which, where it names neither, the installs are of the project's environment and the reader acts in `.claude/skills/`:

- permitted — your folder under a placed name: the reader puts a `kit` folder of their own, and an install selects `kit`; the reader's folder still stands as they wrote it, and `kit` is not placed there;
- forbidden — your folder written over: the same two steps, ending with the reader's `kit` folder no longer as they wrote it;
- permitted — your folder beside the placed skills: the reader puts a `tool` folder of their own, and an install selects `kit`; `kit` is placed and the reader's `tool` folder still stands as they wrote it;
- forbidden — your folder cleared away: the same two steps, ending with the reader's `tool` folder no longer as they wrote it;
- permitted — your folder where a skill was placed: an install selects `kit` and places it, the reader removes that folder and puts a `kit` folder of their own there, and an install selects `kit` again; the reader's folder still stands as they wrote it;
- forbidden — a placed name taken back: the same four steps, ending with the reader's `kit` folder no longer as they wrote it;
- forbidden — your folder removed with the skill: an install selects `kit` and places it, the reader removes that folder and puts a `kit` folder of their own there, and an install selects neither skill; the reader's folder no longer stands as they wrote it;
- permitted — your edit kept: the reader puts a `kit` folder of their own and changes a file in it, and an install selects `kit`; the reader's folder still stands as they last wrote it;
- permitted — an edit to a placed skill written over: an install selects `kit` and places it, the reader changes a file in that folder, and an install selects `kit` again; `kit` stands as placed;
- permitted — a placed skill no longer selected leaves: an install selects both skills and places them, and an install selects `kit` alone; `kit` alone is placed;
- permitted — a late arrival: an install selects `kit` where nothing stands under that name, and the reader puts a `kit` folder of their own there while the install is placing `kit`; the reader's folder still stands as they wrote it, and `kit` is not placed there;
- forbidden — a late arrival lost: the same install, ending with the reader's `kit` folder no longer as they wrote it;
- permitted — placed skills removed: an install selects `kit` and places it, and the project's placed skills are removed; `kit` is no longer placed;
- permitted — your folder kept at removal: an install selects `kit` and places it, the reader removes that folder and puts a `kit` folder of their own there, and the project's placed skills are removed; the reader's folder still stands as they wrote it;
- forbidden — your folder removed with the placed skills: the same four steps, ending with the reader's `kit` folder no longer as they wrote it;
- permitted — your folder at the user level: the reader puts a `kit` folder of their own in `.agents/skills/`, and an install of the global environment selects `kit`; the reader's folder still stands as they wrote it, and `kit` is placed in `.claude/skills/`;
- forbidden — your folder at the user level written over: the same two steps, ending with the reader's `kit` folder in `.agents/skills/` no longer as they wrote it.

## References

[1]: https://agentskills.io/specification "Agent Skills specification"
[2]: https://semver.org/spec/v2.0.0.html "Semantic Versioning 2.0.0"
[3]: https://www.rfc-editor.org/rfc/rfc5646 "BCP 47: Tags for Identifying Languages (RFC 5646)"
[4]: https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file "Naming Files, Paths, and Namespaces"
[5]: https://github.com/sublang-ai/cligent/blob/v0.36.0/specs/packages/skills.md#skills-11 "Cligent skills-11: native-skill support per adapter"
