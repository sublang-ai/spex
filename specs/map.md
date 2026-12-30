<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Spec Map

Quick-reference index for locating decisions and spec packages.
Spec items are the source of truth.
Code can be inconsistent with specs during development.

## Authoring and reviewing specs and documentation

Know the rules in [`meta.md`](meta.md) before authoring, modifying, or reviewing a DR, IR, or item.
Update and review user documentation in the same pull request as the behavior it describes ([DR-263](decisions/263-documentation-follows-the-source.md)).

## Layout

```text
decisions/    Decision records (DRs)
intents/      Intent records (IRs)
packages/     Spec packages (one file per package)
map.md        This index
meta.md       The spec of specs
```

## Decisions

| ID | File | Summary |
| --- | --- | --- |
| [DR-000](decisions/000-spec-structure-format.md) | 000-spec-structure-format.md | Spec structure, format, and naming conventions |
| [DR-001](decisions/001-scaffold-localization.md) | 001-scaffold-localization.md | Authoring language in `meta.md`, complete Chinese coverage, English fallback, source pins for maintainers and language-aware updates |
| [DR-012](decisions/012-spec-package-files.md) | 012-spec-package-files.md | One file per package, a lint gate for Spex’s specs, repair of moved citations even in historical intent records and published item IDs permanently bound to their concerns |
| [DR-017](decisions/017-intent-records.md) | 017-intent-records.md | Disposable records in `specs/intents/` for prior tracking or multi-commit work, bare IDs in commits, no incoming spec references and shared numbering with `iterations/` |
| [DR-018](decisions/018-one-contract-per-item.md) | 018-one-contract-per-item.md | One citable requirement per GEARS item with cases or steps for that claim alone, an advisory sentence count and clean fresh scaffolds |
| [DR-022](decisions/022-prompt-based-migration.md) | 022-prompt-based-migration.md | Legacy scaffold updates refresh the framework and print a migration prompt for an agent, with `spex lint` as the sole mechanical gate and human review to finish |
| [DR-046](decisions/046-decision-record-evolution.md) | 046-decision-record-evolution.md | Decisions in force, one successor for a retired record, all references redirected and retired DR IDs never reused |
| [DR-056](decisions/056-release-naming.md) | 056-release-naming.md | CLI tags `cli-v<version>`, titles `Spex CLI v<version>` and npm name `@sublang/spex`, with published tags and URLs preserved |
| [DR-104](decisions/104-spec-package-format-and-client-environments.md) | 104-spec-package-format-and-client-environments.md | Portable releases, format compatibility, version requirements, highest solution without a default trial limit, reported fallback only for a missing or hidden dependency index (`404 not_found`), stale-lock refusal and verified whole-package installs with only public entries placed |
| [DR-111](decisions/111-the-core-coordinates-as-git-does.md) | 111-the-core-coordinates-as-git-does.md | Read shared files at use, check inputs and replace them atomically under a brief lock never taken from a running local process, serialize updates that must preserve other changes and exchanges that spend a one-time secret, and surface conflicts for retry. The core owns the running IDE. |
| [DR-124](decisions/124-skills-reach-every-agent.md) | 124-skills-reach-every-agent.md | Review Spex’s folder table against Cligent’s published contract without a runtime dependency. Place project skills for every supported agent, global skills for local agents and playbook launchers only for Claude Code. |
| [DR-127](decisions/127-a-home-signed-in-to-several-instances.md) | 127-a-home-signed-in-to-several-instances.md | Identify the Spaces an existing home lists by canonical origin, use instance-relative paths, read home formats 2 and 3 and retain the origin recorded at creation. |
| [DR-145](decisions/145-merge-on-green.md) | 145-merge-on-green.md | Signed commits and merge on green with CI and artifact checks on the pull request head, cancellation of superseded runs, independent metadata checks allowing attribution footers in descriptions, retained base branches, pre-push checks, deterministic tests and local Linux parity |
| [DR-161](decisions/161-an-applet-is-a-page-the-ide-serves.md) | 161-an-applet-is-a-page-the-ide-serves.md | Applets are static web applications served as supplied without a build or package server, with a required regular `applets/<id>/index.html` entry. |
| [DR-165](decisions/165-one-package-manager-hosted-by-the-cli-and-the-app.md) | 165-one-package-manager-hosted-by-the-cli-and-the-app.md | One SDK-free package manager for the CLI and IDE, shared commands including offline migration, committed environment inputs and placed specs, checkout-local installs and removable built-ins |
| [DR-168](decisions/168-independent-package-registry.md) | 168-independent-package-registry.md | Keep registry services independent of project records, allow anonymous discovery and public reads, and fetch locked releases only from their recorded origin or an explicitly trusted equivalent. |
| [DR-174](decisions/174-what-a-package-provides-is-placed.md) | 174-what-a-package-provides-is-placed.md | Place public entries, protect project edits, lint marked specs without map entries, export by identity without placement markers, leave what a link out of the project leads to alone, require a choice between differing sources and warn about lost links when rewriting citations. |
| [DR-180](decisions/180-windows-git-source-long-paths.md) | 180-windows-git-source-long-paths.md | Command-scoped `core.longpaths=true` for Windows Git sources and `core.autocrlf=false` on archive on every host, without changing user configuration |
| [DR-199](decisions/199-release-gated-full-validation.md) | 199-release-gated-full-validation.md | Minimal `checks` on every pull request, with the CLI tests and the guards it affects, everything else in the full checks of a release or a manual request, and a release started by hand that builds once and tags and publishes only what passed |
| [DR-200](decisions/200-publishing-names-need-registry-authority.md) | 200-publishing-names-need-registry-authority.md | Suggest exactly the selected registry account’s authorized names, preserve explicit choices, check rights afresh on signed-in previews and uploads, and use `/account/orgs?scope=registry` for claim guidance. |
| [DR-216](decisions/216-registry-and-space-accounts-stay-apart.md) | 216-registry-and-space-accounts-stay-apart.md | Key registry grants by purpose and origin apart from stored Space grants, act on the registry account in the CLI and choose the publish or preview destination by command override, project registry, then public default. |
| [DR-220](decisions/220-tags-own-release-versions.md) | 220-tags-own-release-versions.md | CLI version given when a release is started and prepared before installation, its tag created once the full checks pass, and generated stable notes spanning intervening betas |
| [DR-223](decisions/223-windows-storage-checks-what-macos-checks.md) | 223-windows-storage-checks-what-macos-checks.md | Protect private entries at creation, check existing permissions only where a spec item calls for the private-storage check and write environment files as ordinary files on Windows and POSIX. |
| [DR-228](decisions/228-ci-keeps-its-downloads.md) | 228-ci-keeps-its-downloads.md | Seed npm and TLC downloads on `main` without validation, save npm caches only from installs and verify the pinned jar by digest on restore |
| [DR-242](decisions/242-skills-shipped-from-the-repository-and-an-atlas-of-them.md) | 242-skills-shipped-from-the-repository-and-an-atlas-of-them.md | Ship installable, versioned skills in `skills/`. Keep `code`, `review` and `decide` apart from launchers of the same name. Skill Atlas maps skills, steps and dependencies by pipeline, call depth or source. Read `workflows.json` only if `pipelines.json` is absent and save only to `pipelines.json`. |
| [DR-243](decisions/243-guards-protect-critical-behavior-on-every-change.md) | 243-guards-protect-critical-behavior-on-every-change.md | A guard protects one rule with approved cases, agreeing translations, proof on the model, validation on the code and kept faults that reproduce every forbidden case |
| [DR-244](decisions/244-a-guard-is-checked-on-the-implementation.md) | 244-a-guard-is-checked-on-the-implementation.md | Check TLA+ models, prove the rule and agreement, replay records with TLC, credit a kept fault only for a violation the code did not also give and distinguish catching a fault from reproducing a case |
| [DR-245](decisions/245-skills-and-the-atlas-in-the-readers-language.md) | 245-skills-and-the-atlas-in-the-readers-language.md | Ship `zh-CN` translations beside sources with digests. Translate others' skills in the state folder. Show one language from `en-US` and the catalogs. Choose the tag first, then the skill's translation unless it is behind and the state copy records the current source digest. |
| [DR-248](decisions/248-the-atlas-shows-dependencies-and-differing-versions.md) | 248-the-atlas-shows-dependencies-and-differing-versions.md | Show calls as dependencies and keep exports read-only. Note differing versions without ranking them. Only problems mark cards and count on Insights. The page's controls say only what they mean. |
| [DR-249](decisions/249-a-skills-version-rises-with-its-content.md) | 249-a-skills-version-rises-with-its-content.md | Each shipped skill's semantic version in `metadata.version`, the same in its translations, raised once per change merged into `main` and checked against the merge base |
| [DR-251](decisions/251-installs-copy-from-the-store.md) | 251-installs-copy-from-the-store.md | Keep one verified store file per SHA-256, verify it again on copy, install independent writable files with per-path modes and replace earlier installation trees whole on the next successful install. |
| [DR-252](decisions/252-a-guard-is-kept-beside-the-code.md) | 252-a-guard-is-kept-beside-the-code.md | Keep guards beside the code, isolate copies and limit drafting authority. The agent models, Spex judges, and a guard is finished whatever Spex finds of the code. Use pinned TLC 2.19 and a rolling proof build, neither bundled, the `guard` skill checking tools before drafting, Java and the proof system through `spex guard tools`, and installing Java or the proof build only with the person's agreement. Run `spex verify` before a push, on a pull request for the guards it affects, and `--full` for releases and on request |
| [DR-253](decisions/253-a-test-file-that-outlives-its-tests-fails-by-name.md) | 253-a-test-file-that-outlives-its-tests-fails-by-name.md | Preserve queued test results and use the published exit guard to fail files still running 60 seconds after their tests, naming the file and open resource types |
| [DR-255](decisions/255-two-repositories-spex-and-spex-ide.md) | 255-two-repositories-spex-and-spex-ide.md | The IDE adopts the published CLI and library with no dependency back on the core. Separate checks and releases, a new major for a breaking CLI release with no wait on IDE adoption, shared history and stable IDs across divided packages, with one-way spec references pinned to release tags. |
| [DR-256](decisions/256-what-a-guard-models-and-observes.md) | 256-what-a-guard-models-and-observes.md | Model the smallest distinctions that expose a breach, choose a module, probes or both, document blind spots and strengthen an existing guard in place |
| [DR-257](decisions/257-the-model-follows-the-code.md) | 257-the-model-follows-the-code.md | Read the code for the model and the item for the rule, settle disagreements and allow at most one redraft on unchanged facts |
| [DR-258](decisions/258-a-guard-keeps-in-step-with-the-code.md) | 258-a-guard-keeps-in-step-with-the-code.md | A person approves the items and any guard removal. An agent a person asks may bring a guard in step within strict limits, its revision committed apart from the change to the code |
| [DR-259](decisions/259-guard-relationships-are-read-not-marked.md) | 259-guard-relationships-are-read-not-marked.md | Infer guard relationships from folders and citations and expose them through `readGuards`, which `spex guard read` prints, without running checks |
| [DR-260](decisions/260-a-guard-keeps-a-record-of-what-was-checked.md) | 260-a-guard-keeps-a-record-of-what-was-checked.md | Use committed digests to select checks, reuse matching model evidence across compatible Spex versions and always validate the code, trying each kept fault unless its recorded inputs match |
| [DR-261](decisions/261-a-skill-proposes-the-rules-to-guard.md) | 261-a-skill-proposes-the-rules-to-guard.md | One `guard-candidates` skill, writing nothing but a defect ledger on request, reads what each guard's binding leaves open, asks who else could have written what the program trusts, pools unguarded rules from specs and independent evidence, ranks by loss, spreads across harms, lets past defects decide between comparable losses, and challenges the cutoff before recommending up to n rules (default 10) |
| [DR-262](decisions/262-mining-rules-from-project-evidence.md) | 262-mining-rules-from-project-evidence.md | `guard-candidates` infers outcomes from operations, tests, documentation and changes whatever the specs cover, with a ledger of repaired defects and their introducing commits wherever history exists |
| [DR-263](decisions/263-documentation-follows-the-source.md) | 263-documentation-follows-the-source.md | Keep user documentation in sync with its source revision, update it in the same PR and point readers to a compatible build for unreleased features |
| [DR-264](decisions/264-checks-for-skills-and-documentation.md) | 264-checks-for-skills-and-documentation.md | Before a push, and never in CI, reduce checks for known skill and documentation changes |
| [DR-265](decisions/265-checks-follow-what-a-change-can-affect.md) | 265-checks-follow-what-a-change-can-affect.md | Skip kept faults whose recorded inputs match, refuse a guard while a file of its binding's `files` outside its code, probes, `guards/` and `apart` holds a declared sink, and on a pull request verify each guard whose own files or scope of code differ from the base's |
| [DR-266](decisions/266-spec-package-format-3.md) | 266-spec-package-format-3.md | Format 3 keeps `meta.yaml`, places explicit `main` paths, installs packages whole and selects a supplied spec translation. Use format 2 requests and locks, migrate old releases into new folders and review old requests before updating, except that a host or an explicit update brings an environment with no package to format 2 as it stands. |
| [DR-267](decisions/267-a-guard-is-checked-against-past-defects.md) | 267-a-guard-is-checked-against-past-defects.md | One `guard-history` skill replays a guard with `spex verify` on the exported tree of the commit that introduced a repaired defect and of a commit without it, reporting defects stopped at their commit, before their fix or when restored. `guard-candidates` ranks a rule that past defects prove before one of comparable loss with none found |
| [DR-268](decisions/268-a-program-reads-a-guards-report-as-data.md) | 268-a-program-reads-a-guards-report-as-data.md | `spex verify --output <folder>` leaves each guard's report as data in `report.json`, a numbered form that grows by adding keys, and no program reads the wording of the printed report |
| [DR-269](decisions/269-a-release-holds-nothing-of-the-compiling-machine.md) | 269-a-release-holds-nothing-of-the-compiling-machine.md | Folder capture omits the compiler's build record and the engine's marked environment manifest whole, keeps an author's own `package.json`, and where a host links a path source's playbooks lists the compiler's history under that source in local Git excludes |
| [DR-270](decisions/270-spex-gives-the-agents-what-it-derives.md) | 270-spex-gives-the-agents-what-it-derives.md | Spex gives the `guard` skill what it derives by rule. Commands under `spex guard` check and judge nothing and write nothing in the project. `spex guard bundle` writes the drafters' inputs with one digest of their facts, declared values left out, or the provers' statements without a run, into a new or empty folder outside the project. `spex guard read` prints what `readGuards` returns, as JSON. `spex guard tools` says how a run would find Java, TLC and the proof system, fetching nothing |
| [DR-272](decisions/272-the-guard-skill-brings-a-guard-in-step.md) | 272-the-guard-skill-brings-a-guard-in-step.md | `spex verify` calls no agent. A person asks their agent to bring a guard in step with the `guard` skill, and the report says so where only the code changed and the checks fall short for it |
| [DR-273](decisions/273-accounts-are-registry-accounts.md) | 273-accounts-are-registry-accounts.md | The CLI and library sign in to a registry alone. A stored Space credential, the Spaces `home.yaml` lists and `space` in `spex.yaml` are left as they stand and never used |
| [DR-274](decisions/274-package-kinds-belong-to-no-single-tool.md) | 274-package-kinds-belong-to-no-single-tool.md | A package kind names a way an entry is used, never a part of one tool. A tool's part others run is published as an existing kind, a workflow others call as a playbook. Files a tool reads for itself travel as companion files of a skill, playbook or applet, with no manifest field for a tool. A new kind needs a new way of use. |
| [DR-275](decisions/275-the-model-accounts-for-the-behavior-around-its-rule.md) | 275-the-model-accounts-for-the-behavior-around-its-rule.md | Before a guard's declaration a separate reader describes the code and the promises it relies on in a binding's folder. This account imposes no requirement. The lead places every entry in the model, left out or open, forgets a difference between paths that share an operation only where it cannot change an outcome the rule tells apart, and validates each difference kept. An existing guard is compared first and may be strengthened in parts, the differences left named as outstanding. What a guard teaches about its rule goes into the rule's wording and the guard item's cases, and a package holds nothing else for guards. Spex checks none of it |
| [DR-277](decisions/277-a-rule-names-the-outcome-to-protect.md) | 277-a-rule-names-the-outcome-to-protect.md | `guard-candidates` compares independently inferred outcomes with the words that promise them. `guard` settles disputed cases with the person before modeling. Both distinguish the project's obligations from outside contracts and check where those contracts apply. |

## Packages

| File | Summary |
| --- | --- |
| [cli.md](packages/cli.md) | Lets a person add, update, export, migrate and publish a folder's spec packages and sign in to a registry with the `spex` executable. |
| [guards.md](packages/guards.md) | Lets a project guard a rule, so that `spex verify` checks the code against it on every change. |
| [agent-skills.md](packages/agent-skills.md) | Defines the Agent Skills the repository ships from `skills/`, except what the atlas does. |
| [git.md](packages/git.md) | Sets the format of commit messages and their AI co-authorship trailers, and checks them and the GitHub sources of a release. |
| [documentation.md](packages/documentation.md) | Keeps the README and guides in step with the revision they describe. |
| [licensing.md](packages/licensing.md) | Sets which files carry SPDX headers and checks them. |
| [lint.md](packages/lint.md) | Defines `spex lint`, which checks the structure of a specs tree. |
| [environments.md](packages/environments.md) | Defines the release format of spec packages and how they are resolved, installed, placed and published. |
| [git-host.md](packages/git-host.md) | Signs the command line and library in to a package registry and keeps the credential current. |
| [release.md](packages/release.md) | Sets how the CLI is versioned, checked before a push, on pull requests and for a release, and published. |
| [scaffold.md](packages/scaffold.md) | Defines `spex scaffold`, which creates and updates a project's specs tree. |
| [storage.md](packages/storage.md) | Owns the shared Spex home and the private file operations on it. |
| [skill-atlas.md](packages/skill-atlas.md) | Defines the `skill-atlas` skill, which maps installed skills and arranges them in pipelines. |

## Reusable contracts for outside systems

| Contract | Use in this project |
| --- | --- |
| [sublang/posix-file-publication](../spex-packages/sublang/posix-file-publication/spec/posix-file-publication.md) | [File writes](../src/lib/files.ts) claim a temporary name and rename the prepared file over its destination on POSIX. |
| [sublang/undici-manual-redirects](../spex-packages/sublang/undici-manual-redirects/spec/undici-manual-redirects.md) | The [registry](../src/lib/environment/registry.ts) and [account](../src/lib/git-host.ts) clients request manual redirects when sending credentials or package bytes. |
