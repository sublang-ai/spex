<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# environments: Spec Packages and Environments

## Intent

The IDE applies the installed package manager to the working folder or the global records clone and presents the result over its environment protocol. Its core owns live operations, session integration and the built-in playbooks.

## External Behavior

### Requests and the Lock

#### environments-32

When the core reads a request by path in the global environment — before writing it [[environments-15](#environments-15)], at each resolution [[6]] and at each install [[7]] — it shall accept only a folder below its clone's root that lies outside Spex's own paths, is reached through no link, lies in no Git repository of its own, and holds nothing the clone's sync drops or refuses, refusing any other with the path and its reason, so the folder syncs with the clone ([DR-125](../decisions/125-your-own-groups-path-sources-live-in-its-clone.md), [DR-128](../decisions/128-a-spex-repository-placed-at-several-instances.md)):

| Refused | Reason |
| --- | --- |
| the clone's root, or a path leading out of it | not below the clone's root |
| a path whose first segment — compared without case after Unicode compatibility normalization (NFKC) — is `config`, `sessions`, `intents`, `authoring`, `placements`, `.spex`, `packages`, `skills`, `local`, `.git`, `.spex-uploads`, `spex.yaml`, `spex.lock`, `project.json`, `.gitignore`, `.gitattributes`, `.spex-apply.json` or a name beginning `.lock` | a path Spex keeps [[storage-1](storage.md#storage-1)] |
| a path the clone's Git rules ignore, such as one under a folder named `*.tmp` [[storage-17](storage.md#storage-17)] | not synced |
| a folder that is a link, or lies under one | reached through a link |
| a folder that is, or lies under, a Git repository of its own — a folder below the root holding `.git` | a repository the sync does not carry, named |
| a folder holding a file of its release [[8]] the clone's Git rules ignore, or one of an ignored family of the catalog [[storage-1](storage.md#storage-1)], which a sync refuses to share [[space-15](space.md#space-15)] | a file not synced, named |
| a folder holding at any depth, where the clone's Git rules do not ignore it, a Git repository of its own, a link, or an entry that is no regular file or folder | an entry the sync does not carry, named |
| an existing subtree the clone's Git rules do not ignore whose entries cannot be inspected | confinement cannot be established, the unreadable path named |

- the clone's Git rules are Git's own reading of its `.gitignore` files and this device's excludes, under which a file Git tracks is never ignored, so a rule of one device's excludes refuses no file another device committed;
- a request is checked against what stands at its path when it arrives, so a folder not made yet is refused only by the first five rows, and the last three read it at the first resolution or install finding it;
- an install finding a folder refused fails before anything is installed or linked, its cause naming the path and the reason, the last files and placements staying [[7]].

### Installing

#### environments-52

When the core starts, once it has installed every environment, it shall collect the store [[7]], removing every file that no lock of an environment the home knows [[9]] selects and no seeded built-in release [[environments-11](#environments-11)] holds, read-only as it is, and the former `store/x/` once each copy there of a file it keeps is taken as the stored file where the store lacks it [[7]], a copy that does not match its digest removed untaken and one the store cannot take for another reason left standing in `store/x/` for a later collection, the files it keeps left as they are ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-251](../decisions/251-installs-copy-from-the-store.md)):

- a lock that does not read stops the collection, removing nothing;
- while the environment migration [[storage-24](storage.md#storage-24)] stands stopped part way, nothing is collected;
- collecting is garbage collection: its failure records a diagnostic naming its cause, and each `store/x/` copy left standing, and fails no start; a failure with `store/x/` leaves every other file collected.

### Placement

#### environments-31

When a working folder is paired with a spex repository [[storage-6](storage.md#storage-6)], the core shall read the folder's environment as a use [[9]], installing [[7]] and placing [[10]] as that read requires, so the folder's agents have its tools once it is opened in the app ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-124](../decisions/124-skills-reach-every-agent.md)).

#### environments-60

When the core starts or pairs a folder, starts a session, places an environment or answers `environment.get`, it shall read the environment at that use through the package manager [[9]]:

- it supplies the project's working folder on this device, or the global records clone; global path requests are confined under that clone [[environments-32](#environments-32)];
- `environment.resolve` and an absent lock invoke the resolver [[6]]; `environment.install`, a resolve or a global sync that changed the lock, and a use that reads a different lock invoke the installer [[7]];
- each app install and each use that hands the launcher playbook module locations prepares the locked artifacts, including path sources and already installed packages, on the app's engine [[environments-9](#environments-9)]; the former clone-level `packages/` and `skills/` are removed after the installed tree stands;
- the state records an operation's success, stale report or failure only while its input manifest and lock still hold the bytes it read or wrote; a newer operation keeps its outcome, and an overtaken caller receives a conflict identifying the changed input;
- the Playbooks tab lists both project and global placements with their origins [[playbook-library-1](playbook-library.md#playbook-library-1)].

#### environments-9

When a session starts in a working folder, the core shall hand the launcher the module location of each playbook its composed configuration runs [[core-service-2](core-service.md#core-service-2)] — every playbook the project or global environment places, less those standing aside — the installed playbook artifact's module under the project environment’s `.spex/`, else the global environment’s `.spex/`, else, for a path source, the module where its path resolves [[11]], each prepared to run on the app's engine at this use [[playbook-library-46](playbook-library.md#playbook-library-46)] — and shall write no path into a shared file ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- a written entry naming a playbook no environment of the session places stands aside [[core-service-2](core-service.md#core-service-2)], reported naming the playbook and the spex repository whose environment lacks it, and blocks no session;
- a registry or Git source supplies a module only while its package is installed as the current lock records it — the install record naming the same source, files and artifacts, every selected file there [[environments-14](#environments-14)]; retained files from another lock are unavailable and are not imported during configuration loading, including after a failed install [[7]], while a path source is used in place;
- a playbook an environment places and no written entry binds launches on its default binding [[core-service-2](core-service.md#core-service-2)].

### Authoring and Publishing

#### environments-10

When an authoring session [[storage-23](storage.md#storage-23)] writes a spec package under development, the core shall keep it as a folder in the package manager's publishing layout [[12]], compile its playbooks there with the compiler in the playbook's artifact folder [[playbook-library-57](playbook-library.md#playbook-library-57)], and offer to request it from the environment by `path` and to publish it by name ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md)):

- an authoring publication may identify its session and recorded instance to select its package folder before or after adding it, refusing a replaced session or a session outside the named environment [[storage-23](storage.md#storage-23)];
- a confirmation supplying the preview's archive checksum is refused as a conflict before upload when its current snapshot differs [[12]];
- to share before publishing, the folder is requested by `git` at a commit, or published as a prerelease to a private namespace at the registry; to use it yourself on every device, it is kept in the global records repository and requested by path there [[11]];

### The Built-In Spec Package

#### environments-11

When the core starts, it shall seed the app's built-in spec package — the playbooks Playbook ships, as one spec package named `sublang/playbooks` at Playbook's version, each playbook an artifact in `en` with `code` and `decide` requiring `review` — into the store, and shall request it with a caret requirement in the global environment once, when the home is made [[13]], a later removal standing and no project's environment requesting it at its pairing [[storage-6](storage.md#storage-6)], the `spex.yaml` written with `space` naming the instance the global records repository's remote names [[11]] and `registry` naming the public registry [[14]], and shall advance its existing global registry request to the app's shipped release as follows, so the built-in playbooks work offline from the first start and follow the app's verified release ([DR-176](../decisions/176-global-playbooks-and-a-placed-playbook-runs.md), [DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-165](../decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md), [DR-241](../decisions/241-reviewable-builtin-gears.md)):

- an older global registry selection advances to the shipped release, rewriting only the built-in request's version requirement to a caret on that release, selecting its files from the seed and installing them [[7]] with their placements [[10]]; an absent lock uses normal first resolution [[6]];
- the automatic selection uses only the shipped release, keeps an equal or newer locked release and a request whose minimum version is newer, and preserves the registry selection, artifact selections, aliases, all other package requests and their locked resolutions;
- the retained dependency graph and selected exports must remain compatible [[6]] [[15]]; a stale or invalid input, an external dependency the shipped release adds, or an incompatible retained graph refuses the upgrade, leaving normal resolution to recover it; version-checked writes [[6]] never mark changed requests or a partially written pair current;
- a path or Git request in the global environment, and every other environment's selection, stays explicit; the older release remains seeded while a lock selects it;
- the built-in release's resolution, made from the seed offline, records the environment's independently selected registry [[14]] as the one it was resolved at [[6]]; a pick recording a local-only clone's first placement at an instance [[storage-35](storage.md#storage-35)] writes `space` naming that instance without changing its registry selection or locked package provenance ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md));
- the seeded release's checksum is that of the release archive this device packs from its seed;
- outside the global environment, while a lock selects an older release than the one this app ships and the version requirement its `spex.yaml` requests the built-in spec package at admits the shipped one [[16]], its state [[environments-14](#environments-14)] names both releases, the lock unchanged until the reader resolves again [[6]];
- the seeded artifacts carry the playbook text and the module as the app's Playbook ships them, the module's engine resolved through the engine links provisioned in each installed playbook artifact's folder as a compile provisions them [[playbook-library-46](playbook-library.md#playbook-library-46)].

### Listing

#### environments-14

When a client sends `environment.get` for a spex repository, the core shall reply with the environment as the project's Packages tab lists it, using the package manager's current file inspection [[17]] and the files installed under its root's `.spex/`: the environment's instance for collaboration and Git-source brokerage, or none while `spex.yaml` does not read [[11]], its independently selected registry as `{origin, legacy: false}`, the retained compatibility field selecting no Space fallback, and an absent manifest selecting the public registry [[14]], every request with its source, every resolved spec package with its version, source, who required it, its selected artifacts with their chosen language and fallback mark, its placements, and for a provided spec its placement under `specs/` — placed at its path, edited in place with the newer release's version where one waits under `.spex/`, blocked by a file of its name, or waiting for `specs/` — with each package its links wait for and their count [[18]], whether its files are installed as the lock locks them — recorded by the install that placed them, with the same source, files and artifacts, every file there — a path source missing on this device, the environment's path root on this device or none [[11]], what the core's last placement of the environment left out where that placement went into the environment's root, or into none while this device holds none [[10]] — each skill a folder the reader put under its name kept out of an agent folder, with that folder as the agent table names it [[19]], and each spec package a provided artifact of which it did not find — the lock's staleness, the step of the latest operation still running — one begun before the clone moved counted, and its end announced, at the new address — the failure the last failing operation recorded, cleared by a later success and never recorded by an operation overtaken by a change of its files [[6]] [[7]], while that failure stands the registry spec packages its registry refused as it refuses one for want of a grant — not found, unauthenticated or forbidden [[20]] — the conflict report while `spex.yaml` still holds the bytes the failed resolution read, and, for a project, whether its two files are committed with the code, both in the code's `HEAD`, or not and so this device's alone, or unknown while this device holds no working folder for it [[9]] ([DR-104](../decisions/104-spec-package-format-and-client-environments.md), [DR-111](../decisions/111-the-core-coordinates-as-git-does.md)).

#### environments-29

The core shall present generated environment source labels, conflict requirements and operation failures using the instance's naming boundary ([DR-120](../decisions/120-the-instance-is-the-space.md)):

- a Git request is a display summary, distinct from the command that authors its transport locator; a local path or file URL stays as given, while a network repository reads as the display name of an instance under whose reported Git origin its remote lies — the environment's own where it is one, else the earliest in the home's list —, as the external remote with any embedded HTTP(S) user removed when under none, and as an unnamed remote while the home's default instance or a listed instance lacks a current or saved report of its Git origin [[git-host-5](git-host.md#git-host-5)] ([DR-127](../decisions/127-a-home-signed-in-to-several-instances.md)); the same rule governs a locked package's source detail;
- generated failures and conflict requirements follow that source rule, including failures returned by an awaited operation and those reported through state; a transport failure for an instance source, or one whose origin is not known, carries no raw transport output;
- source labels and conflict requirements use the latest known origin without requesting another host read; a recorded failure keeps the safe explanation generated from its operation's source and the origin known when it failed, independent of later request edits;
- presentation changes no request, lock or installed file, and never substitutes a displayed label for the locator Git fetches [[21]].

#### environments-15

When a client sends `environment.request` for a spex repository with a spec package name and a request [[11]], or `environment.remove` with a name, the core shall write `spex.yaml` where the environment lives [[9]], through the revision-checked request edit [[22]], then resolve [[6]] and install [[7]], and announce the environment changed:

- a request naming a path and no package name takes the name and version the folder's `meta.yaml` gives, refused as naming no package where none reads ([DR-172](../decisions/172-surfaces-a-fresh-user-reads.md));
- a dry run makes the same refusals and writes nothing, replying the name the request takes and the version its folder's `meta.yaml` gives, each null where none reads;
- a request naming a path while its environment has no path root on this device, a path outside that root [[11]] or one the global records repository refuses [[environments-32](#environments-32)], a malformed requirement, or a name that is not `<org>/<pkg>` is refused before any write;
- an environment with no root on this device when the command arrives is refused `not_found` before any write;
- the candidate is prepared from the bytes read and written under their version, so a file changed meanwhile, or a root gone after the command read it, is refused `conflict` — changed meanwhile, retry — with the newer file kept and no folder made ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md));
- every command starts at once, beside any operation still running on the environment, and none waits for or refuses another;
- once the core stops, no operation starts, and a request or install its caller awaits is refused before any write.

#### environments-35

When an environment mutation requests `wait: true`, the core shall send that request's correlated reply only after its own operation settles, without changing concurrent-operation admission or the default immediate replies [[environments-15](#environments-15)] [[environments-17](#environments-17)]:

- Success returns `{ completed: true }`; publication adds `published: { instance: { origin, name }, name, version, url }` from its actual upload destination and result [[environments-10](#environments-10)].
- A refusal uses the existing error envelope and code, preserving `conflict` for changed inputs and `invalid_request` for resolution, stale-lock, install or registry failures, with `aborted` when the manager has stopped and the existing safe error explanations [[6]] [[7]].
- Completion is captured from the invocation, never inferred from aggregate state or another operation's `published` value.
- A dry run remains an immediate preview and uploads nothing even when `wait` is supplied [[environments-17](#environments-17)].
- Disconnect ends delivery only: the core neither replays nor cancels or rolls back work already dispatched.

## Internal Behavior

#### environments-17

The core shall expose environments through these commands and one message, each reply validated against the command schema, `repository` naming a spex repository by its key and so the environment of the working folder it pairs with, or the global environment [[9]]:

| Command | Input | Result | Errors |
| --- | --- | --- | --- |
| `environment.get` | `{ repository }` | `EnvironmentState` [[environments-14](#environments-14)] | `not_found` |
| `environment.request` | `{ repository, name?, request, wait?, dryRun? }`, `name` left out only for a path request [[environments-15](#environments-15)] | `{ accepted: true }`, a dry run adding `preview: { name, version }` [[environments-15](#environments-15)], or terminal reply with `wait: true` [[environments-35](#environments-35)] | `invalid_request`, `not_found`, `conflict`; terminal wait also `aborted` |
| `environment.remove` | `{ repository, name, wait? }` | `{ accepted: true }`, or terminal reply with `wait: true` [[environments-35](#environments-35)] | `invalid_request`, `not_found`, `conflict`; terminal wait also `aborted` |
| `environment.resolve` | `{ repository, wait? }` | `{ accepted: true }`, or terminal reply with `wait: true` [[environments-35](#environments-35)] | `not_found`; terminal wait also `invalid_request`, `conflict`, `aborted` |
| `environment.install` | `{ repository, wait? }` | `{ accepted: true }`, or terminal reply with `wait: true` [[environments-35](#environments-35)] | `not_found`; terminal wait also `invalid_request`, `conflict`, `aborted` |
| `environment.search` | `{ repository, query }`, searching the registry of `repository`'s environment ([DR-127](../decisions/127-a-home-signed-in-to-several-instances.md)) | `{ packages: [{ name, description, versions }] }` | `invalid_request` (signed out of that registry's instance and the registry refusing), `not_found` |
| `environment.publish` | `{ repository, name, publication?: { org, license }, draft?: { id, instance }, expectedChecksum?, dryRun?, wait? }`, `name` naming the local spec package under development and optional publication fields naming its release snapshot, whose folder [[environments-10](#environments-10)] lies inside the environment's path root [[11]] | `{ accepted: true }`, a dry run uploading nothing and adding `preview: { instance: { origin, name }, name, version, license?, checksum, files, orgVerified }`, where `instance` is the server-resolved publication destination; `wait: true` returns its terminal receipt [[environments-35](#environments-35)] | `invalid_request` (no path root on this device; no folder for the name; its manifest naming another spec package; not a release; no `description` or `license`; not signed in for an upload; unauthorized org or unreadable authorization [[23]]), `conflict` (stale authoring instance or reviewed checksum differs from the current snapshot), `not_found`, `aborted` |

- `environment.state { repository, state: EnvironmentState }` is broadcast after every resolve, install, publish, sync-applied lock and pairing's placement [[environments-31](#environments-31)]; a long command without `wait: true` replies `accepted` at once and reports through state ([DR-010](../decisions/010-interface-craft.md) §5).

- explicit registry-org selection waits up to thirty seconds for authorized orgs [[24]]; the authoring-default suggestion treats an invalid, failed or missing answer after two seconds as no suggestion.

## Verification

#### environments-61

When the integration suite installs through a real core, it shall verify the installation lifecycle [[environments-60](#environments-60)]:

- through a real core with an install's download held at the registry: a lock replaced meanwhile, or a `spex.yaml` changed meanwhile, publishes nothing, the files standing stay, and the state records no failure while reading the current lock's standing [[7]] [[environments-14](#environments-14)]; an install awaited by the Add path whose `spex.lock` is rewritten, or whose install record is removed, after its swap and before its placements is refused `conflict` naming that change, to retry, the placements standing byte for byte on the same inodes, the swapped-in files staying and no failure recorded [[7]]; a download held and failing once released, after `spex.yaml` changed and a later install succeeded, records no failure, the later installed state standing [[7]]; an install succeeding after an earlier failure was recorded, whose `spex.yaml` changes after its files are installed and before its placements, is refused `conflict` naming `spex.yaml` once its placements are written, the placements standing and the earlier failure still recorded, and an install of a lock a path-source manifest change made stale, whose `spex.yaml` changes before its report is recorded, is refused `conflict` naming `spex.yaml`, not with its stale reasons [[7]]; a root removed meanwhile is not made again, no staged tree outlives the refusal, `environment.request` and `environment.remove` on it are refused `not_found`, and a request or install then awaited on it is refused [[environments-15](#environments-15)]; an install of the lock left stale then installs and places nothing and reports its stale reasons alone, and with `spex.yaml` gone beside an installed lock an install awaited by the Add path is refused, resolving again needed; and `environment.get` reports a package installed only where the install record matches the lock, never for files of another lock under the same names [[7]] [[environments-14](#environments-14)];
- a project's `spex.yaml` and `spex.lock` stand at its working folder's root and its installed files under that root's `.spex/`, nothing of either in its clone, the core having staged, committed and ignored nothing outside `.spex/` [[9]]; a working folder paired while holding a committed environment installs from it with nothing but `.spex/` written [[9]] [[7]]; a project's clone holding a former `packages/` and `skills/` loses them at the next install [[7]]; an environment the command line installed in a folder the app then pairs is read installed with its install record, nothing rewritten, and one the app installed is read by the command line the same way [[9]] [[environments-14](#environments-14)]; a lock changed by a Git checkout in the folder is installed at the next use [[7]]; and the environment is listed as this device's while the files are untracked, still after `git add` alone, and as committed once a commit holds both [[environments-14](#environments-14)];

#### environments-53

When the integration suite starts a real core on a scratch home and installs locked environments there, on every platform and on Windows on the Node the app ships, it shall assert:

- a read-only file the store holds that no lock selects, and a former `store/x/` holding read-only files, are removed at the next start, which succeeds, while a file a lock selects stays with its bytes, one made writable before the start writable after it and one read-only still read-only [[environments-52](#environments-52)];
- a file that a stale lock selects, which the start installs nothing of, whose only copy stood under `store/x/`, is the stored file after the start, `store/x/` removed, while such a copy that does not match its digest is removed with `store/x/` and is no stored file [[environments-52](#environments-52)];
- on POSIX, where the store's folder takes no new file, such a copy stands with its bytes after the start, a copy no lock selects beside it removed and a diagnostic naming the copy kept and the cause, and the next start, the folder writable, takes it and removes `store/x/`; where `store/x/` itself refuses removals, the stored file no lock selects is removed all the same and a diagnostic names the cause [[environments-52](#environments-52)];
- where the store's folder refuses removals on POSIX, the start succeeds, the file stays and a diagnostic names the cause [[environments-52](#environments-52)];
- an install over an installed tree leaves no obsolete tree, also where that tree's install record does not read, a failed install leaves no staged tree, an install whose staged tree reaches `.spex/packages/` by a copy, as across volumes, leaves no staged tree, also where that copy's move into place fails, the last files then standing, an install of an emptied lock leaves no installed tree of the package, and the environment migration deleting a clone's former `packages/` of read-only hard links beside a working folder holding its own environment leaves none, the stored files and a second environment's installed files holding their bytes after each [[7]];
- a former tree — read-only hard links into the store under an install record of `format: 1`, an executable file's stored copy under `store/x/` alone — reads installed, and an install over it with the registry unreachable replaces it with copies under a record of `format: 2`, leaving no obsolete tree, a second former tree holding its bytes until its own install replaces it and the stored files holding theirs; a former copy under `store/x/` that does not match its digest is not taken, the install fetching that file from the registry [[7]];
- an install over an installed tree holding links, as a playbook artifact's engine links are, removes those links with the obsolete tree and leaves the folders they point to whole [[7]].

#### environments-62

When the core integration suite applies package placements to a working folder and launches a session there, it shall verify how the core uses and reports the placements [[environments-60](#environments-60)]:

- the table names every agent Spex drives, each with the project-level and user-level folders Cligent's native-skill support publishes for it, the two read from Cligent in the test and compared with the library's data, and with no home folder of a reader in the scratch user home, no user-level `.agents/skills/` and no agent home folder is made, while the working folder still receives both project-level folders [[19]];
- a session started in the folder hands the launcher the module location of every playbook either environment places — the project's installed module, the global environment's where the project lacks it, the path source's in the folder for a path request — a playbook no written entry binds launching on its default binding, and a written entry naming a playbook no environment places stands aside, reported naming the playbook and the spex repository whose environment lacks it, while the session starts [[environments-9](#environments-9)];
- through a real core, a failed startup restoration leaves another lock's files unavailable without importing them; one successful resolve installs and prepares the selected release and makes the same process's configuration valid without a restart or a session; a Git source absent from the install record does not import retained files [[environments-9](#environments-9)] [[7]];
- through a real core, a spec-only spec package requested from the stand-in registry by `environment.request` in a project whose working folder holds `specs/` places its spec at `specs/packages/<pkg>.md`, opening with the marker line, and into no agent folder [[10]] [[18]]; requested in the global environment, it stands as a generated skill in the scratch user home's `.claude/skills/<org>-<pkg>/`, its `<pkg>.md` byte-equal to the release's spec file [[10]]; and after `environment.remove` and its install, the placed file, the skill and its copy in the user home are gone [[10]] [[environments-15](#environments-15)];
- through a real core, a project whose environment requests two skills from the stand-in registry and a path source in its working folder, once installed and rebound to a second working folder, broadcasts its state [[environments-17](#environments-17)] and has both skills in the second folder's `.claude/skills/` and the one the reader did not shadow in its `.agents/skills/`, each listed in its `.git/info/exclude`, with no environment command sent [[environments-31](#environments-31)]; the reader's folder under the other skill's name in `.agents/skills/` stays byte for byte [[10]], the path source the second folder lacks has its skill in neither agent folder there [[10]], and `environment.get` names that skill with `.agents/skills`, and that path source, as left out [[environments-14](#environments-14)]; once the reader's folder is moved away and the path source copied in, `environment.install` places both there and the state names nothing left out [[10]] [[environments-14](#environments-14)]; rebound to a third working folder while the registry spec package's installed files are gone, it installs them [[7]] and places both skills there with no environment command sent [[environments-31](#environments-31)], the state naming the path source the third folder lacks as left out [[environments-14](#environments-14)]; and rebound to a fourth whose path source states another version, so the lock is stale there, the state names nothing left out [[environments-14](#environments-14)].

#### environments-33

When an integration suite, through real cores on two scratch homes whose personal global records sync through the stand-in host, requests by path in the global environment a spec package kept in its clone, it shall assert:

- `environment.request` with a path below the clone's root resolves the folder's manifest, the lock holding the path and no files, and `environment.get` names the clone as the path root and the package installed [[11]] [[6]] [[environments-14](#environments-14)];
- the package's skill stands in the first home's user `.claude/skills/` and `.agents/skills/`, and an edit to its `SKILL.md` in the clone stands there after `environment.install` [[7]] [[10]]; a dry run of `environment.publish` with the same path previews that folder's release [[environments-17](#environments-17)];
- a file named `*.bak` then added to the folder fails the next `environment.install`, the state naming the path, the file and its reason and neither user folder's skill holding the file, and once it is removed an install clears the failure [[environments-32](#environments-32)] [[environments-14](#environments-14)];
- with the global records repository paired with a Git working folder holding another release at the same path, `environment.get` still names the clone as the path root and the folder's `.claude/skills/` holds the skill with the clone's bytes [[11]] [[10]] [[environments-14](#environments-14)];
- the clone's root, a path leading out of it, a path under each first segment Spex keeps, `placements` among them [[environments-32](#environments-32)], a first segment `Sessions`, a folder named `*.tmp`, a folder reached through a link, a folder that is a Git repository of its own, a folder holding a file named `*.tmp`, one holding a `*.tmp` file Git was forced to track, one holding a Git repository of its own and one holding a link under `node_modules/` are each refused naming its reason, `spex.yaml` keeping its bytes [[environments-32](#environments-32)] [[environments-15](#environments-15)]; a folder holding a file Git tracks that this device's excludes match is accepted [[environments-32](#environments-32)];
- a path requested before its folder exists is accepted, and once the folder stands holding a file named `*.tmp`, `environment.resolve` fails, the state naming the path, the file and its reason, `spex.lock` keeping its bytes [[environments-32](#environments-32)] [[6]];
- an otherwise valid folder holding a nonignored `node_modules/` that is a Git repository is refused while readable and while unreadable, the unreadable path named by `environment.request`, resolution and install, with the request, lock and previous placements unchanged; ignoring that subtree permits the same folder, while a genuinely absent source retains its missing-folder behavior [[environments-32](#environments-32)] [[environments-15](#environments-15)] [[6]] [[7]];
- once the second home’s global clone syncs from the host, the folder, `spex.yaml` and `spex.lock` stand there, `environment.get` there names the package installed, and the skill stands in that home's user `.claude/skills/` and `.agents/skills/` with the bytes of the first home's edit [[7]] [[10]].

#### environments-23

When an integration suite starts real cores on scratch homes with no registry reachable, it shall verify the built-in package's startup selection and installation in this case matrix:

- a fresh home requests the seeded package in the global environment, its `spex.yaml` naming `space` after the own repository's remote where signed in, while a new project's environment requests nothing and every built-in playbook launches [[environments-11](#environments-11)];
- a newer app advances an older global registry selection across a major version, including an exact request for the older release, to a caret on the shipped version, installing that version and serving its shipped GEARS through the artifact API, while retaining the selected registry, selected artifacts, aliases and unrelated package requests and resolutions [[environments-11](#environments-11)];
- an equal or newer locked release and a request for a newer minimum version remain unchanged, as do global path and Git requests; a removed global request is not recreated [[environments-11](#environments-11)];
- stale inputs, a concurrent edit, conflicting retained dependency requirements, colliding exports and a shipped release adding external dependencies cannot leave an invalid upgrade recorded as a current lock, with ordinary resolution remaining the recovery [[environments-11](#environments-11)];
- a project's older selection remains locked, its state naming the newer shipped release only when the request admits it, until an explicit resolution advances it [[environments-11](#environments-11)];
- the seeded release's checksum matches the archive the seed packs, a lock with another archive checksum but the same files' digests installs from the seed, and a changed file digest fails naming the package [[environments-11](#environments-11)] [[7]].

#### environments-24

When an integration suite runs an authoring session that writes a spec package at `spex-packages/<org>/<pkg>/` in a working folder, compiles its playbook, requests it by path, adds it and starts a session with it, then publishes it by name to the stand-in registry and requests the published version from a second scratch home, it shall assert each step's outcome, that a publish naming a package whose folder's manifest names another is refused naming both, and that the published release equals the folder's declared files [[environments-10](#environments-10)] [[environments-15](#environments-15)] [[20]], its compiler-owned paths absent from the preview, the registry and the second home's installed tree while its source, module, rebuild inputs and editable intermediates remain [[8]], its manifest carrying a `description` and a `license`, while a dry run of the folder with `license` taken out of its `meta.yaml` was refused naming the field with nothing reaching the registry [[environments-10](#environments-10)] [[environments-17](#environments-17)].

#### environments-25

When an integration suite drives the environment commands over the protocol, it shall assert each command's reply and refusal of the table, the `environment.state` broadcast after resolve, install and a sync-applied lock, and `environment.get` carrying every field the surface lists [[environments-17](#environments-17)] [[environments-14](#environments-14)] [[environments-15](#environments-15)]:

- with a resolution held at the registry, a second request is admitted and written beside the first, the final lock resolves both, the state reads busy until the last operation ends, and the overtaken resolution, once released after the second installed both, writes no lock and records no failure, the state reading both installed with no error [[environments-15](#environments-15)] [[6]] [[environments-14](#environments-14)];
- with `environment.resolve` held at the registry and `spex.lock` rewritten by hand, `spex.yaml` unchanged, the rewritten lock stands and no failure is recorded, while a resolution the Add path awaits, held and overtaken the same way, is refused `conflict` naming `spex.lock` [[6]];
- a resolution held at the registry while `spex.yaml` changes, and failing there once released after a later resolution succeeded, records no failure, the later outcome standing; and one finding no solution once released after a later request's resolution failed leaves that later failure standing [[6]];
- an environment whose lock and installed files are removed, sent `environment.resolve`, resolves from its current files and installs again [[6]];
- an operation held while its clone is renamed and the store and environment follow the move reads busy at the new address, and its end is announced there with busy cleared and no failure recorded, nothing written at the old [[environments-14](#environments-14)] [[6]];
- once the core stops, a request and an install awaited by the Add path are refused `aborted` with `spex.yaml` unchanged [[environments-15](#environments-15)];
- a conflict report reads while `spex.yaml` holds the bytes its resolution read and no longer after the file changes, listing no package as refused [[environments-14](#environments-14)];
- a path request naming no package takes the name its folder's `meta.yaml` gives, a dry run of it, and of one naming a package, replying the name taken and that version with `spex.yaml` unchanged, and a folder whose `meta.yaml` names none previewing nulls and refused as naming no package [[environments-15](#environments-15)];
- a request of a private spec package the stand-in registry hides from a signed-out home lists that package as refused while its failure stands, and no longer once it is removed [[environments-14](#environments-14)];
- with Git sources inside and outside the stand-in instance, replies and broadcasts carry display summaries with an origin unknown, known from the current run, or saved before restart, with no backing storage locator and no embedded HTTP(S) user, and no extra host read for presentation [[environments-29](#environments-29)]; an actual instance-source install fetches the locked commit while the authored request, lock and installed bytes retain their transport and content [[21]] [[environments-29](#environments-29)]; missing revisions, invalid releases, conflicting requirements and refused transports read safely both in state and through an awaited operation [[environments-29](#environments-29)].

#### environments-34

When an integration suite, through a real core on a scratch home signed in to two stand-in instances over one stand-in Git backend, each answered by a stand-in registry of its own [[25]], the first the home's default instance, and on a second scratch home signed in only to a third stand-in instance that the first's registry also answers, drives the environments of a project at the second instance and of a local-only project, it shall assert:

- the second's project, its `spex.yaml` naming the second as `space`, resolves at the second's registry with the second's token, its lock recording the second's origin, and installs from it, the local-only project resolves at the first's, and a `space` or `registry` that is no canonical service origin is refused naming it [[6]] [[20]] [[11]] [[26]] [[7]];
- a lock recording the first's origin for a release the second's registry also holds at that version and checksum, resolved again in the second's project, keeps the first's origin [[6]];
- a new project paired at the second instance has `space` naming the second in its `spex.yaml`, requesting nothing, and a local-only project requesting the built-in spec package alone, picked there, has `space` naming the second and the built-in spec package locked at the second's origin; one paired at the first, the default, or such a local-only project picked there, has `space` naming the first, and a local-only project has none [[environments-11](#environments-11)] [[11]] [[26]];
- the second's project installs a public release its lock records at the first's origin, which the second's registry lacks, from the first's [[7]]; and on the second home, a local-only project whose lock records a private release at the first's origin installs it through the third instance with its token, the first's registry refusing it without one, and with the third signed out fails naming the spec package [[7]] [[20]];
- `environment.search` for the second's project lists the second's registry's spec packages and not the first's [[environments-17](#environments-17)];
- a Git source at the shared Git backend's origin, requested in the second's project, is fetched with the credential the second instance brokers, and its source reads as the second's display name [[21]] [[environments-29](#environments-29)];
- the orgs asked of the second's registry are read with the second's token [[24]];
- a publish from the second's project lands at the second's registry and one from the local-only project at the first's, and once the second is signed out, a publish from its project is refused as not signed in there [[environments-10](#environments-10)] [[environments-17](#environments-17)];
- with the first's registry answering `token_revoked` to the first's tokens, a resolution in the local-only project signs the first instance alone out, the second staying signed in and its project's resolution and install succeeding [[20]];
- with the first signed out and the global records repository following the second by its remote, a start finding the global environment's `spex.yaml` and `spex.lock` gone writes neither again, the removal standing [[environments-11](#environments-11)];
- the first then forgotten, the global environment, whose own repository was created at the first and now syncs with the second, resolves at the second's registry, its lock recording the second's origin, and a publish from it lands there [[6]] [[environments-10](#environments-10)].

- an authoring-default lookup returns no suggestion on a refused, missing or failed grant, or after a two-second deadline [[environments-17](#environments-17)].

#### environments-36

When real protocol clients run delayed and overlapping environment mutations in immediate and terminal-wait modes, the integration suite shall assert unchanged immediate acceptance, request-specific success and failure, conflict/stale-lock refusal and continued execution without replay after disconnect, and shutdown refusing post-preflight writes/uploads [[environments-15](#environments-15)] [[environments-35](#environments-35)].

#### environments-37

When a real protocol client previews and publishes to a controlled registry in terminal-wait mode, the integration suite shall assert actual instance/name/version/files in the upload-free preview, the actual publication receipt on success and a later failure despite a preceding successful `published` state [[environments-17](#environments-17)] [[environments-35](#environments-35)].

#### environments-48

When a real core previews and publishes a local package against a stand-in registry, the integration suite shall verify the publishing-rights cases:

- unsigned previews report unchecked rights and upload nothing [[23]];
- an authorized org produces a checked preview [[23]];
- an org absent from the answer, an empty answer, a name matching only a namespace's path, a malformed answer and an unavailable registry each refuse without uploading [[23]];
- rights removed after a successful preview refuse the later upload, and restored rights permit retry [[23]];
- an id-only authoring session publishes a snapshot under its explicitly selected org and license, before and after adding its local path request, with source files, request and lock unchanged, and its preview uploading and writing nothing [[environments-10](#environments-10)];
- an unauthorized snapshot org, missing release description, stale session instance, wrong owning environment and confirmation checksum mismatch refuse without uploading [[environments-10](#environments-10)] [[23]].

#### environments-51

When a real core's environment migration moves a project's environment into its working folder and rewrites the project and global manifests and locks on POSIX, the integration suite shall assert that each rewritten `spex.yaml` and `spex.lock` keeps the mode a reader set, `0664` or `0600`, and each moved file is new at `0644` [[environments-60](#environments-60)] [[27]].

## References

[6]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-5 "Spex environments-5"
[7]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-7 "Spex environments-7"
[8]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-1 "Spex environments-1"
[9]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-26 "Spex environments-26"
[10]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-8 "Spex environments-8"
[11]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-2 "Spex environments-2"
[12]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-59 "Spex environments-59"
[13]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/storage.md#storage-2 "Spex storage-2"
[14]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-38 "Spex environments-38"
[15]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-6 "Spex environments-6"
[16]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-4 "Spex environments-4"
[17]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-64 "Spex environments-64"
[18]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-41 "Spex environments-41"
[19]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-16 "Spex environments-16"
[20]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-12 "Spex environments-12"
[21]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-13 "Spex environments-13"
[22]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-65 "Spex environments-65"
[23]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-47 "Spex environments-47"
[24]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-27 "Spex environments-27"
[25]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-18 "Spex environments-18"
[26]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-3 "Spex environments-3"
[27]: https://github.com/sublang-ai/spex/blob/cli-v7.0.0-beta.1/specs/packages/environments.md#environments-49 "Spex environments-49"
